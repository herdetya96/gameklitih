"""Model surfaces in Blender and render them to tileable textures.

Each surface is real geometry (roof tiles, bricks, slats, grass blades) or a
procedural material, seen straight down by an orthographic camera exactly one
tile wide. Two images per surface go to assets/tex:
  <name>_c.jpg  colour x cavity, normalised to a fixed mean so it can be tinted
  <name>_n.jpg  normal x, normal y, roughness
python maketex.py [name ...]"""
import math
import os
import random
import sys
import bpy
import numpy as np
from PIL import Image

OUT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "tex"))
TMP = os.environ.get("TEXTMP", "/tmp")
PX = int(os.environ.get("TEXPX", 1024))
TAU = 2 * math.pi
FLAT = dict.fromkeys(("plaster", "asphalt", "concrete", "paint", "cloth"), True)  # no relief to occlude


class Mat:
    """Tiny node-graph builder. Noise is sampled on a 4D torus, so it repeats exactly."""

    def __init__(self, name, S):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.t = self.m.node_tree
        self.t.nodes.clear()
        self.S = S
        self.out = self.t.nodes.new("ShaderNodeOutputMaterial")
        self.em = self.t.nodes.new("ShaderNodeEmission")
        self.t.links.new(self.em.outputs[0], self.out.inputs[0])
        g = self.t.nodes.new("ShaderNodeNewGeometry")
        self.pos, self.nor = g.outputs["Position"], g.outputs["Normal"]
        self.rand = self.t.nodes.new("ShaderNodeObjectInfo").outputs["Random"]
        x = self.t.nodes.new("ShaderNodeSeparateXYZ")
        self.t.links.new(self.pos, x.inputs[0])
        self.x, self.y, self.z = x.outputs
        at = self.t.nodes.new("ShaderNodeVertexColor")
        at.layer_name = "id"
        s2 = self.t.nodes.new("ShaderNodeSeparateColor")
        self.t.links.new(at.outputs[0], s2.inputs[0])
        self.id, self.id2, self.id3 = s2.outputs[:3]

    def math(self, op, *a, clamp=False):
        n = self.t.nodes.new("ShaderNodeMath")
        n.operation, n.use_clamp = op, clamp
        for i, v in enumerate(a):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                self.t.links.new(v, n.inputs[i])
        return n.outputs[0]

    def torus(self, cx, cy, seed):
        ax, ay = self.math("MULTIPLY", self.x, TAU / self.S), self.math("MULTIPLY", self.y, TAU / self.S)
        rx, ry = cx / TAU, cy / TAU
        c = self.t.nodes.new("ShaderNodeCombineXYZ")
        for i, (f, a, r) in enumerate((("COSINE", ax, rx), ("SINE", ax, rx), ("COSINE", ay, ry))):
            self.t.links.new(self.math("ADD", self.math("MULTIPLY", self.math(f, a), r), seed * 7.13 + i), c.inputs[i])
        return c.outputs[0], self.math("ADD", self.math("MULTIPLY", self.math("SINE", ay), ry), seed * 3.7)

    def noise(self, cx, cy=None, seed=0, detail=4, rough=.55):
        n = self.t.nodes.new("ShaderNodeTexNoise")
        n.noise_dimensions = "4D"
        v, w = self.torus(cx, cy or cx, seed)
        self.t.links.new(v, n.inputs["Vector"])
        self.t.links.new(w, n.inputs["W"])
        n.inputs["Scale"].default_value, n.inputs["Detail"].default_value, n.inputs["Roughness"].default_value = 1, detail, rough
        return next(o for o in n.outputs if o.enabled and o.type == "VALUE")

    def voro(self, c, feature="F1", seed=0, out="Distance"):
        n = self.t.nodes.new("ShaderNodeTexVoronoi")
        n.voronoi_dimensions, n.feature = "4D", feature
        v, w = self.torus(c, c, seed)
        self.t.links.new(v, n.inputs["Vector"])
        self.t.links.new(w, n.inputs["W"])
        n.inputs["Scale"].default_value = 1
        return n.outputs[out]

    def step(self, v, a, b):
        n = self.t.nodes.new("ShaderNodeMapRange")
        n.interpolation_type = "SMOOTHSTEP"
        self.t.links.new(v, n.inputs[0])
        n.inputs[1].default_value, n.inputs[2].default_value, n.inputs[3].default_value, n.inputs[4].default_value = min(a, b), max(a, b), (0 if a < b else 1), (1 if a < b else 0)
        return n.outputs[0]

    def mix(self, f, a, b, mode="MIX"):
        n = self.t.nodes.new("ShaderNodeMix")
        n.data_type, n.blend_type = "RGBA", mode
        fi = next(s for s in n.inputs if s.type == "VALUE")
        cs = [s for s in n.inputs if s.type == "RGBA"]
        for s, v in ((fi, f), (cs[0], a), (cs[1], b)):
            if isinstance(v, (int, float)):
                s.default_value = v if s.type == "VALUE" else (v, v, v, 1)
            elif isinstance(v, tuple):
                s.default_value = (*v, 1)
            else:
                self.t.links.new(v, s)
        return next(o for o in n.outputs if o.type == "RGBA")

    def grey(self, v, lo=0.0, hi=1.0):
        return self.math("ADD", self.math("MULTIPLY", v, hi - lo), lo)

    def bump(self, h, dist, normal=None):
        n = self.t.nodes.new("ShaderNodeBump")
        n.inputs["Distance"].default_value, n.inputs["Strength"].default_value = dist, 1
        self.t.links.new(h, n.inputs["Height"])
        if normal:
            self.t.links.new(normal, n.inputs["Normal"])
        return n.outputs[0]

    def done(self, colour, rough, normal=None, flat=False):
        ao = self.t.nodes.new("ShaderNodeAmbientOcclusion")
        ao.samples, ao.inputs["Distance"].default_value = 4, self.S * .035
        a = self.math("POWER", ao.outputs["AO"], 1.3)
        v = self.t.nodes.new("ShaderNodeVectorMath")
        v.operation = "MULTIPLY_ADD"
        self.t.links.new(normal or self.nor, v.inputs[0])
        v.inputs[1].default_value, v.inputs[2].default_value = (.5, .5, .5), (.5, .5, .5)
        r = self.mix(0.0, rough if not isinstance(rough, float) else (rough,) * 3, 0.0)
        self.modes = {"c": colour if FLAT.get(self.m.name) else self.mix(1.0, colour, self.mix(0.0, a, 0.0), "MULTIPLY"), "n": v.outputs[0], "r": r}
        return self

    def use(self, mode):
        self.t.links.new(self.modes[mode], self.em.inputs[0])


def mesh(name, verts, faces, m, ids=None, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.materials.append(m.m)
    if ids is not None:
        ca = me.color_attributes.new(name="id", type="FLOAT_COLOR", domain="CORNER")
        flat = []
        for p in me.polygons:
            c = ids[p.index]
            flat += [c[0], c[1], c[2], 1] * len(p.vertices)
        ca.data.foreach_set("color", flat)
    me.polygons.foreach_set("use_smooth", [smooth] * len(me.polygons))
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o


def plane(m, S, z=0.0):
    a, b = -.2 * S, 1.2 * S
    return mesh("base", [(a, a, z), (b, a, z), (b, b, z), (a, b, z)], [(0, 1, 2, 3)], m)


def rid(*k):
    r = random.Random(hash(k))
    return r.random(), r.random(), r.random()


def boxes(name, items, m, bevel, seg=2):
    """items: (cx, cy, z0, w, d, h, rot, tilt x, tilt y, id)."""
    vs, fs, ids = [], [], []
    for cx, cy, z, w, d, h, rot, tx, ty, i in items:
        b = len(vs)
        c, s = math.cos(rot), math.sin(rot)
        for k in (0, 1):
            for x, y in ((-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)):
                vs.append((cx + x * c - y * s, cy + x * s + y * c, z + h * k + x * tx + y * ty))
        for f in ((4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            fs.append(tuple(b + q for q in f))
            ids.append(i)
    o = mesh(name, vs, fs, m, ids, True)
    q = o.modifiers.new("b", "BEVEL")
    q.width, q.segments, q.limit_method = bevel, seg, "ANGLE"
    return o


# ---------------------------------------------------------------- surfaces
def plaster(S=2.4):
    m = Mat("plaster", S)
    big, mid, fine = m.noise(3, seed=1, detail=6), m.noise(14, seed=2), m.noise(110, seed=3, detail=2)
    drip = m.noise(26, 1.3, seed=4, detail=5)
    crack = m.math("MULTIPLY", m.step(m.voro(5, "DISTANCE_TO_EDGE", 5), .012, .0), m.step(m.noise(3, seed=6), .50, .58))
    peel = m.step(m.math("ADD", m.noise(4, seed=7, detail=8, rough=.65), m.grey(fine, -.02, .02)), .655, .665)
    c = m.mix(m.step(big, .35, .7), (.86, .85, .82), (.66, .65, .60))
    c = m.mix(m.math("MULTIPLY", m.step(drip, .52, .75), .55), c, (.30, .29, .25))
    c = m.mix(m.math("MULTIPLY", m.step(mid, .55, .8), .30), c, (.46, .45, .38))
    c = m.mix(peel, c, m.mix(m.step(mid, .4, .6), (.40, .37, .33), (.52, .49, .44)))
    c = m.mix(m.math("MULTIPLY", crack, .85), c, (.10, .09, .08))
    h = m.math("SUBTRACT", m.math("ADD", m.grey(fine, 0, .22), m.grey(mid, 0, .5)), m.math("ADD", m.math("MULTIPLY", peel, .9), m.math("MULTIPLY", crack, 1.2)))
    plane(m.done(c, m.grey(mid, .78, .95), m.bump(h, .010)), S)
    return [m], S


def genteng(S=1.4):
    """Clay S-profile roof tiles, 6 x 5, each laid slightly out of true."""
    m = Mat("genteng", S)
    n1, n2, n3 = m.noise(5, seed=1, detail=6), m.noise(24, seed=2), m.noise(90, seed=3, detail=2)
    c = m.mix(m.id, (.42, .17, .085), (.62, .29, .15))
    c = m.mix(m.math("MULTIPLY", m.step(m.id2, .75, .95), .65), c, (.20, .10, .07))
    c = m.mix(m.math("MULTIPLY", m.step(n1, .48, .68), .75), c, (.10, .085, .065))
    c = m.mix(m.math("MULTIPLY", m.step(n2, .60, .74), .6), c, (.26, .27, .15))
    c = m.mix(m.math("MULTIPLY", m.step(n3, .58, .8), .35), c, (.62, .52, .42))
    m.done(c, .86, m.bump(m.math("ADD", m.grey(n3, 0, .4), n2), .006, m.nor))
    cols, rows, vs, fs, ids = 6, 5, [], [], []
    w, d = S / cols, S / rows
    U, W = 16, 5
    for r in range(-1, rows + 2):
        for k in range(-1, cols + 1):
            i = rid("g", r % rows, k % cols)
            b, dz, sk = len(vs), (i[0] - .5) * .012, (i[1] - .5) * .035
            for v in range(W):
                for u in range(U):
                    a = u / (U - 1) * 1.12
                    z = .030 * math.sin(a * TAU * .98 + .5) + .010 * math.sin(a * TAU * 2)
                    fv = v / (W - 1)
                    z += .052 * (1 - fv) + dz + (.004 if v == 0 else 0)
                    vs.append(((k + a) * w + sk * (fv - .5) * d, (r - 1 + fv * 1.32) * d, z + .0004 * u))
            for v in range(W - 1):
                for u in range(U - 1):
                    q = b + v * U + u
                    fs.append((q, q + 1, q + U + 1, q + U))
                    ids.append(i)
            e = len(vs)  # front lip
            for u in range(U):
                x, y, z = vs[b + u]
                vs.append((x, y, z - .022))
            for u in range(U - 1):
                fs.append((e + u, e + u + 1, b + u + 1, b + u))
                ids.append(i)
    mesh("tiles", vs, fs, m, ids, True)
    k = Mat("under", S)
    plane(k.done((.03, .02, .015), .95), S, -.06)
    return [m, k], S


def bata(S=1.2):
    m, k = Mat("brick", S), Mat("mortar", S)
    n1, n2 = m.noise(9, seed=1, detail=6), m.noise(70, seed=2, detail=3)
    c = m.mix(m.id, (.36, .13, .075), (.58, .27, .16))
    c = m.mix(m.math("MULTIPLY", m.step(m.id2, .8, .95), .7), c, (.17, .085, .07))
    c = m.mix(m.math("MULTIPLY", m.step(n1, .52, .72), .55), c, (.55, .47, .39))
    m.done(c, m.grey(n2, .80, .96), m.bump(m.math("ADD", n2, m.math("MULTIPLY", n1, .8)), .008, m.nor))
    kn = k.noise(60, seed=4, detail=5)
    plane(k.done(k.mix(k.step(k.noise(5, seed=5), .4, .65), (.50, .47, .42), (.32, .30, .26)), .95, k.bump(kn, .012)), S, .012)
    it, R, C = [], 14, 5
    h, w = S / R, S / C
    for r in range(-1, R + 1):
        for q in range(-1, C + 1):
            i = rid("b", r % R, q % C)
            it.append(((q + .5 * (r % 2) + .25) * w, (r + .5) * h, -.03, w - .016, h - .015, .055 + .010 * i[2], (i[0] - .5) * .018, (i[1] - .5) * .05, (i[2] - .5) * .08, i))
    boxes("bricks", it, m, .005)
    return [m, k], S


def kayu(S=1.6):
    m = Mat("wood", S)
    g = m.noise(70, 1.6, seed=1, detail=8, rough=.65)
    g2, n = m.noise(18, 1.0, seed=2, detail=4), m.noise(5, seed=3)
    c = m.mix(m.step(g, .32, .68), (.17, .085, .04), (.46, .27, .14))
    c = m.mix(m.math("MULTIPLY", m.id, .55), c, (.26, .15, .08))
    c = m.mix(m.math("MULTIPLY", m.step(n, .55, .75), .5), c, (.33, .29, .24))
    c = m.mix(m.math("MULTIPLY", m.step(g2, .62, .72), .6), c, (.10, .055, .03))
    m.done(c, m.grey(g, .62, .85), m.bump(g, .007, m.nor))
    k = Mat("gap", S)
    plane(k.done((.012, .008, .006), .95), S, -.01)
    it = []
    for q in range(-1, 9):
        i = rid("w", q % 8)
        it.append(((q + .5) * S / 8, S / 2, 0, S / 8 - .008, S * 1.6, .022 + .006 * i[2], 0, (i[0] - .5) * .03, 0, i))
    boxes("planks", it, m, .004)
    return [m, k], S


def rolling(S=1.0):
    """Steel roller shutter."""
    m = Mat("shutter", S)
    n, v, f = m.noise(6, seed=1, detail=6), m.noise(40, 2, seed=2, detail=4), m.noise(90, seed=3, detail=2)
    c = m.mix(m.step(n, .4, .7), (.60, .61, .61), (.44, .44, .43))
    c = m.mix(m.math("MULTIPLY", m.step(v, .55, .75), .55), c, (.24, .21, .18))
    c = m.mix(m.math("MULTIPLY", m.step(m.math("ADD", n, m.grey(f, -.08, .08)), .66, .70), .85), c, (.30, .13, .06))
    m.done(c, m.grey(n, .38, .72), m.bump(m.math("ADD", m.math("MULTIPLY", f, .3), n), .004, m.nor))
    N, vs, fs = 10, [], []
    for r in range(-1, N + 1):
        for i in range(12):
            a = i / 11
            z = .020 * math.sin(math.pi * min(1, a * 1.12)) ** .7 if a < .89 else -.004
            for x in (-.2, 1.2):
                vs.append((x * S, (r + a) * S / N, z))
    for i in range(len(vs) // 2 - 1):
        fs.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
    mesh("slats", vs, fs, m, None, True)
    return [m], S


def paving(S=2.4):
    """Honed andesite slabs, 40 cm."""
    m, k = Mat("slab", S), Mat("joint", S)
    sp, n1, n2 = m.voro(150, "F1", 1, "Color"), m.noise(4, seed=2, detail=6), m.noise(60, seed=3, detail=3)
    bw = m.t.nodes.new("ShaderNodeRGBToBW")
    m.t.links.new(sp, bw.inputs[0])
    c = m.mix(m.id, (.30, .29, .275), (.46, .44, .41))
    c = m.mix(m.grey(bw.outputs[0], 0, .35), c, (.62, .60, .56))
    c = m.mix(m.math("MULTIPLY", m.step(n1, .50, .72), .6), c, (.16, .15, .135))
    c = m.mix(m.math("MULTIPLY", m.step(m.voro(22, "F1", 8), .13, .09), .8), c, (.09, .085, .08))
    m.done(c, m.grey(n1, .40, .78), m.bump(m.math("ADD", n2, m.math("MULTIPLY", bw.outputs[0], .5)), .0035, m.nor))
    plane(k.done(k.mix(k.noise(30, seed=5), (.10, .09, .075), (.24, .21, .17)), .95, k.bump(k.noise(80, seed=6), .01)), S, .012)
    it, N = [], 6
    for r in range(-1, N + 1):
        for q in range(-1, N + 1):
            i = rid("p", r % N, q % N)
            it.append(((q + .5) * S / N, (r + .5) * S / N, -.03, S / N - .010, S / N - .010, .052 + .005 * i[2], (i[0] - .5) * .006, (i[1] - .5) * .012, (i[2] - .5) * .012, i))
    boxes("slabs", it, m, .004)
    return [m, k], S


def aspal(S=2.4):
    m = Mat("asphalt", S)
    st, sc = m.voro(120, "F1", 1), m.voro(120, "F1", 1, "Color")
    bw = m.t.nodes.new("ShaderNodeRGBToBW")
    m.t.links.new(sc, bw.inputs[0])
    n1, n2 = m.noise(3, seed=2, detail=7), m.noise(16, seed=3, detail=5)
    crack = m.math("MULTIPLY", m.step(m.math("ADD", m.voro(4, "DISTANCE_TO_EDGE", 5), m.grey(m.noise(40, seed=9), -.012, .012)), .010, .0), m.step(n1, .50, .60))
    stone = m.math("MULTIPLY", m.step(st, .62, .38), m.step(bw.outputs[0], .35, .6))
    c = m.mix(m.step(n1, .35, .68), (.085, .085, .088), (.135, .132, .128))
    c = m.mix(m.math("MULTIPLY", stone, .62), c, m.mix(bw.outputs[0], (.18, .175, .17), (.40, .385, .36)))
    c = m.mix(m.math("MULTIPLY", m.step(n2, .60, .72), .55), c, (.045, .045, .048))
    c = m.mix(crack, c, (.012, .012, .012))
    h = m.math("SUBTRACT", m.math("ADD", m.math("MULTIPLY", stone, .8), m.math("MULTIPLY", n2, .5)), m.math("MULTIPLY", crack, 2.2))
    plane(m.done(c, m.grey(m.step(n2, .45, .7), .92, .55), m.bump(h, .007)), S)
    return [m], S


def beton(S=2.4):
    m = Mat("concrete", S)
    n1, n2, f = m.noise(4, seed=1, detail=8, rough=.6), m.noise(20, seed=2, detail=5), m.noise(120, seed=3, detail=2)
    pit = m.step(m.voro(60, "F1", 4), .16, .08)
    crack = m.math("MULTIPLY", m.step(m.voro(4, "DISTANCE_TO_EDGE", 5), .010, .0), m.step(m.noise(3, seed=6), .52, .60))
    c = m.mix(m.step(n1, .32, .70), (.52, .505, .475), (.32, .31, .285))
    c = m.mix(m.math("MULTIPLY", m.step(n2, .55, .75), .5), c, (.20, .20, .165))
    c = m.mix(m.math("MULTIPLY", m.math("MAXIMUM", pit, crack), .8), c, (.10, .095, .09))
    h = m.math("SUBTRACT", m.math("ADD", m.math("MULTIPLY", f, .3), n2), m.math("MULTIPLY", m.math("MAXIMUM", pit, crack), 1.5))
    plane(m.done(c, m.grey(n1, .72, .95), m.bump(h, .010)), S)
    return [m], S


def rumput(S=2.4):
    """Mown grass over bare earth: 26,000 modelled blades."""
    m, k = Mat("blade", S), Mat("earth", S)
    c = m.mix(m.id, (.055, .10, .022), (.17, .23, .06))
    c = m.mix(m.math("MULTIPLY", m.step(m.id2, .72, .95), .8), c, (.36, .30, .14))
    m.done(c, .9)
    e = k.noise(12, seed=2, detail=7)
    plane(k.done(k.mix(e, (.085, .06, .036), (.22, .16, .10)), .95, k.bump(k.noise(40, seed=3, detail=6), .03)), S, 0)
    rng, vs, fs, ids = random.Random(4), [], [], []
    bare = [(rng.uniform(0, S), rng.uniform(0, S), rng.uniform(.12, .30)) for _ in range(7)]
    for _ in range(26000):
        x, y = rng.uniform(0, S), rng.uniform(0, S)
        if any(min(abs(x - a), S - abs(x - a)) ** 2 + min(abs(y - b), S - abs(y - b)) ** 2 < r * r * rng.uniform(.3, 1.1) for a, b, r in bare):
            continue
        a, L, w, i = rng.uniform(0, TAU), rng.uniform(.03, .085), rng.uniform(.0022, .0042), (rng.random(), rng.random(), 0)
        dx, dy = math.cos(a), math.sin(a)
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                X, Y = x + ox, y + oy
                if not (-.1 < X < S + .1 and -.1 < Y < S + .1):
                    continue
                b = len(vs)
                h = L * .55
                vs += [(X - dy * w, Y + dx * w, 0), (X + dy * w, Y - dx * w, 0), (X + dx * L * .5 + dy * w * .8, Y + dy * L * .5 - dx * w * .8, h), (X + dx * L * .5 - dy * w * .8, Y + dy * L * .5 + dx * w * .8, h), (X + dx * L, Y + dy * L, h * 1.15)]
                fs += [(b, b + 1, b + 2, b + 3), (b + 3, b + 2, b + 4)]
                ids += [i, i]
    mesh("blades", vs, fs, m, ids)
    return [m, k], S


def cat(S=1.2):
    """Painted steel: chips, scratches, rust."""
    m = Mat("paint", S)
    n, f, s = m.noise(7, seed=1, detail=8, rough=.65), m.noise(80, seed=2, detail=3), m.noise(3, 90, seed=3, detail=3)
    rust = m.step(m.math("ADD", n, m.grey(f, -.05, .05)), .655, .675)
    c = m.mix(m.step(n, .3, .65), (.62, .62, .62), (.50, .50, .49))
    c = m.mix(m.math("MULTIPLY", m.step(s, .66, .74), .4), c, (.75, .75, .74))
    c = m.mix(rust, c, m.mix(f, (.13, .055, .03), (.34, .15, .06)))
    plane(m.done(c, m.mix(rust, m.mix(0.0, m.grey(n, .30, .55), 0.0), .92), m.bump(m.math("SUBTRACT", m.math("MULTIPLY", f, .25), rust), .004)), S)
    return [m], S


def kain(S=.8):
    m = Mat("cloth", S)
    wx = m.math("SINE", m.math("MULTIPLY", m.x, TAU * 90 / S))
    wy = m.math("SINE", m.math("MULTIPLY", m.y, TAU * 90 / S))
    fold = m.noise(5, 2.4, seed=2, detail=3)
    c = m.mix(m.step(m.noise(6, seed=3, detail=6), .4, .75), (.60, .60, .60), (.42, .42, .41))
    c = m.mix(m.grey(m.math("MULTIPLY", wx, wy), 0, .18), c, (.30, .30, .30))
    plane(m.done(c, .92, m.bump(m.math("ADD", m.math("MULTIPLY", m.math("MAXIMUM", wx, wy), .03), m.math("MULTIPLY", fold, 1.6)), .05)), S)
    return [m], S


SURF = {f.__name__: f for f in (plaster, genteng, bata, kayu, rolling, paving, aspal, beton, rumput, cat, kain)}


# ----------------------------------------------------------------- foliage
def leaves():
    """2x2 atlas of leaf sprays with alpha: broadleaf twig, palm frond, banana leaf, frangipani/bamboo spray."""
    S = 2.0
    m = Mat("leaf", S)
    vein = m.math("ABSOLUTE", m.math("SUBTRACT", m.id3, .5))
    c = m.mix(m.id, (.045, .115, .022), (.15, .27, .055))
    c = m.mix(m.math("MULTIPLY", m.step(m.id2, .82, .97), .7), c, (.34, .30, .07))
    c = m.mix(m.math("MULTIPLY", m.step(vein, .10, .0), .35), c, (.32, .40, .16))
    m.done(c, .6)
    b = Mat("twig", S)
    b.done((.12, .08, .05), .9)
    vs, fs, ids = [], [], []
    rng = random.Random(8)

    def leaf(x, y, a, L, w, z, i, n=7, curl=.12):
        b0 = len(vs)
        c0, s0 = math.cos(a), math.sin(a)
        for k in range(n):
            t = k / (n - 1)
            q = w * math.sin(math.pi * min(1, t * .94 + .03)) ** .75 * (1 - .25 * t)
            for sd in (-1, 0, 1):
                lx, ly = L * t, sd * q
                vs.append((x + lx * c0 - ly * s0, y + lx * s0 + ly * c0, z + curl * L * math.sin(math.pi * t) + (abs(sd) * .22 * q)))
        for k in range(n - 1):
            for sd in (0, 1):
                q = b0 + k * 3 + sd
                fs.append((q, q + 3, q + 4, q + 1))
                ids.append((*i[:2], .5 if False else (.25 if sd == 0 else .75)))

    tw_v, tw_f = [], []

    def twig(pts, r):
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            d = math.atan2(y1 - y0, x1 - x0)
            s, c1 = math.sin(d) * r, math.cos(d) * r
            k = len(tw_v)
            tw_v.extend([(x0 - s, y0 + c1, .01), (x0 + s, y0 - c1, .01), (x1 + s * .7, y1 - c1 * .7, .01), (x1 - s * .7, y1 + c1 * .7, .01)])
            tw_f.append((k, k + 1, k + 2, k + 3))

    # broadleaf spray, bottom-left cell
    for br in range(9):
        a0 = math.pi / 2 + (br - 4) * .33
        L = .84 - .05 * abs(br - 4)
        P = [(.5 + math.cos(a0 + .12 * t) * L * t, .05 + math.sin(a0 + .12 * t) * L * t) for t in (0, .25, .5, .75, 1)]
        twig(P, .006)
        for k in range(17):
            t = .16 + .82 * k / 16
            x, y = .5 + math.cos(a0 + .12 * t) * L * t, .05 + math.sin(a0 + .12 * t) * L * t
            aa = a0 + (1 if k % 2 else -1) * rng.uniform(.5, 1.25)
            ll = rng.uniform(.095, .15)
            if .03 < x + math.cos(aa) * ll < .97 and .03 < y + math.sin(aa) * ll < .97:
                leaf(x, y, aa, ll, ll * .30, rng.uniform(.02, .12), rid("l", br, k))
    # palm frond, bottom-right: stem along x
    twig([(1.03, .5), (1.97, .5)], .010)
    for k in range(46):
        t = k / 45
        x = 1.05 + .90 * t
        for sd in (-1, 1):
            L = .42 * math.sin(math.pi * (.12 + .84 * t)) ** .7
            leaf(x, .5, sd * (1.18 - .62 * t) + rng.uniform(-.05, .05), L, .017, .03 + .02 * rng.random(), rid("p", k, sd), 5, .05)
    # banana leaf, top-left
    twig([(.02, 1.5), (.97, 1.5)], .012)
    for k in range(30):
        t = k / 29
        x = .05 + .88 * t
        for sd in (-1, 1):
            if rng.random() < .10:
                continue
            leaf(x, 1.5, sd * 1.30, .40 * math.sin(math.pi * (.06 + .90 * t)) ** .55, .028, .02, rid("n", k // 4, sd), 5, .06)
    # slender leaves radiating, top-right
    for k in range(64):
        a = rng.uniform(0, TAU)
        r0 = rng.uniform(.0, .20)
        L = rng.uniform(.20, .27)
        leaf(1.5 + math.cos(a) * r0, 1.5 + math.sin(a) * r0, a + rng.uniform(-.4, .4), L, L * .13, rng.uniform(.01, .1), rid("f", k), 6)
    mesh("leaves", vs, fs, m, ids, True)
    mesh("twigs", tw_v, tw_f, b)
    return [m, b], S


def setup(S, px, transparent=False):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device, s.cycles.samples, s.cycles.use_denoising = "CPU", 6, False
    s.cycles.pixel_filter_type = "BOX" if not transparent else "GAUSSIAN"
    s.render.film_transparent = transparent
    s.render.resolution_x = s.render.resolution_y = px
    s.render.image_settings.file_format = "PNG"
    s.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    c = bpy.data.cameras.new("c")
    c.type, c.ortho_scale, c.clip_end = "ORTHO", S, 50
    o = bpy.data.objects.new("c", c)
    o.location = (S / 2, S / 2, 10)
    s.collection.objects.link(o)
    s.camera = o


def shoot(mats, mode, f):
    for m in mats:
        m.use(mode)
    s = bpy.context.scene
    s.view_settings.view_transform = "Standard" if mode == "c" else "Raw"
    s.render.filepath = f
    bpy.ops.render.render(write_still=True)
    return np.asarray(Image.open(f)).astype(np.float32) / 255


def main():
    import addon_utils
    os.makedirs(OUT, exist_ok=True)
    for name in sys.argv[1:] or [*SURF, "daun"]:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        addon_utils.enable("cycles")
        random.seed(name)
        if name == "daun":
            mats, S = leaves()
            setup(S, PX, True)
            c = shoot(mats, "c", f"{TMP}/{name}_c.png")
            Image.fromarray((c * 255).astype(np.uint8), "RGBA").save(f"{OUT}/daun.png", optimize=True)
            continue
        mats, S = SURF[name]()
        setup(S, PX)
        if os.environ.get("REUSE"):
            c, n, r = (np.asarray(Image.open(f"{TMP}/{name}_{k}.png")).astype(np.float32)[..., :3] / 255 for k in "cnr")
        else:
            c, n, r = (shoot(mats, k, f"{TMP}/{name}_{k}.png")[..., :3] for k in "cnr")
        lin = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
        lum = float((lin * (.2126, .7152, .0722)).sum(-1).mean())
        lin *= .30 / max(lum, 1e-4)  # fixed mean brightness: the city mesh supplies tint and tone
        lin = lin.clip(0, 1)
        out = np.where(lin <= .0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - .055)
        Image.fromarray((out * 255).astype(np.uint8)).save(f"{OUT}/{name}_c.jpg", quality=86)
        n[..., 2] = r[..., 0]
        Image.fromarray((n * 255).astype(np.uint8)).save(f"{OUT}/{name}_n.jpg", quality=90)
        print("OK", name, S)


main()
