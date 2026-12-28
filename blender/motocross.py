"""Turn the bought "MotoCross" model (Blendkit, AmirHossein felekori, royalty free) into
game bikes. The source and the result stay out of the repository.

python motocross.py <motocross.blend> [out dir]
Writes moto.glb (near_*, mid_*, lod plus Mas Jaga's fittings and plates) and three atlases:
warna.webp colour, normal.webp xy normal + roughness, sifat.webp metal; in the body tile
instead tail lamp, tyre-track graphic, triangle graphic: the zones the game repaints."""
import math
import os
import sys
import bpy
import addon_utils  # comes with bpy
import numpy as np
from PIL import Image, ImageFilter
from mathutils import Matrix

SRC = os.path.abspath(sys.argv[1])
OUT = os.path.abspath(sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "moto"))
os.makedirs(OUT, exist_ok=True)
AF, AR, HEAD, RAKE = (0, -.709, .356), (0, .634, .327), (0, -.289, 1.088), math.atan2(.320, .511)
GROUP = {"body": ("Body", "EngineGear", "ArmtSwing"), "front": ("Fork_Up", "Fork_Down", "FrontCable"), "wheelF": ("FrontRing", "Front_OffRoad_Tire"), "wheelR": ("BackRing", "Back_OffRoad_Tire")}
TILE = {"Motocross_Mat": 0, "MotoCross__Body_mat": 1, "Motocross_Tank_Mat": 2, "Motocross_Chassis_Mat": 2, "Motocross_Engine_Mat": 3}
MAPS = ["Motocross_Mat", "Motocross_Mat.001", "Motocross_Mat.002", "Motocross_Mat.003"]
N, PAD = 1024, 12

bpy.ops.wm.open_mainfile(filepath=SRC, use_scripts=False, load_ui=False)


# ------------------------------------------------------------ textures
def pic(stem, what):
    im = sorted((i for i in bpy.data.images if i.name.startswith(f"{stem}_{what}")), key=lambda i: len(i.name))[0]
    w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    a = Image.fromarray((a.reshape(h, w, 4)[:, :, :3] * 255 + .5).clip(0, 255).astype(np.uint8)).resize((N - 2 * PAD,) * 2, Image.LANCZOS)
    return np.pad(np.asarray(a), ((PAD, PAD), (PAD, PAD), (0, 0)), "edge")


sheets = {k: np.zeros((2 * N, 2 * N, 3), np.uint8) for k in ("warna", "normal", "sifat")}
for t, stem in enumerate(MAPS):
    c, n, r, m = (pic(stem, w) for w in ("BaseColor", "Normal", "Roughness", "Metallic"))
    at = (slice(t // 2 * N, t // 2 * N + N), slice(t % 2 * N, t % 2 * N + N))
    sheets["warna"][at] = c
    sheets["normal"][at] = np.dstack([n[:, :, 0], n[:, :, 1], r[:, :, 0]])
    if t != 1:
        sheets["sifat"][at] = np.dstack([m[:, :, 0]] + [m[:, :, 0] * 0] * 2)
        continue
    f = c.astype(int)
    red = (f[:, :, 0] > 170) & (f[:, :, 1] < 60) & (f[:, :, 2] < 60)
    # Which graphic a panel wears, told by its average colour: tracks are orange, black and
    # white, triangles purple and teal; bare plastic has little contrast either way.
    im = Image.fromarray(c)
    b = np.asarray(im.filter(ImageFilter.GaussianBlur(15))).astype(float)
    dev = np.asarray(Image.fromarray(np.abs(f - b).mean(2).clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9))).astype(float)
    vivid = np.asarray(Image.fromarray((f.max(2) - f.min(2)).astype(np.uint8)).filter(ImageFilter.GaussianBlur(11))).astype(float)
    tri = (b[:, :, 2] > b[:, :, 1] * 1.05) & (vivid > 48)
    tri = np.asarray(Image.fromarray((tri * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.MinFilter(15))) > 127
    seat = (vivid < 34) & (b[:, :, 2] > b[:, :, 0] + 3) & (b.mean(2) > 45)
    busy = (dev > 14) & ~seat
    z = [np.asarray(Image.fromarray((((busy | (q is tri)) & q & ~red) * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.GaussianBlur(1))) for q in (~tri, tri)]
    sheets["sifat"][at] = np.dstack([red * 255, *z])
for k, q in (("warna", 88), ("normal", 92), ("sifat", 84)):
    Image.fromarray(sheets[k][::-1]).save(f"{OUT}/{k}.webp", quality=q, method=6)


# ------------------------------------------------------------ geometry
def islands(n, edges):
    p = list(range(n))

    def f(a):
        while p[a] != a:
            p[a] = p[p[a]]
            a = p[a]
        return a
    for a, b in edges:
        a, b = f(a), f(b)
        if a != b:
            p[a] = b
    return np.array([f(i) for i in range(n)])


smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
dg = bpy.context.evaluated_depsgraph_get()
raw = {}
for g, names in GROUP.items():
    for o in (bpy.data.objects[n] for n in names):
        e = o.evaluated_get(dg).data
        P = np.array([o.matrix_world @ v.co for v in e.vertices], float)
        uv = e.uv_layers.get("Attribute")
        raw[o.name] = (P, [tuple(p.vertices) for p in e.polygons], [o.data.materials[p.material_index].name for p in e.polygons], [[tuple(uv.data[i].uv) if uv else (0, 0) for i in p.loop_indices] for p in e.polygons], [tuple(x.vertices) for x in e.edges])

# The bars sweep 10 cm further back than the riders reach. Straighten them, as anyone would
# with a new handlebar, so every riding and fighting animation still finds its grips.
P, F, M, U, E = raw["Fork_Up"]
lab = islands(len(P), E)
bar = [k for k in set(lab) if abs(np.abs(P[lab == k][:, 0]).max() - .394) < .004 and (lab == k).sum() > 300]
B = P[np.isin(lab, bar)]
xs = np.linspace(.15, .39, 13)
mid = np.array([(lambda q: (q.max(0) + q.min(0)) / 2)(B[np.abs(np.abs(B[:, 0]) - x) < .014][:, 1:]) if (np.abs(np.abs(B[:, 0]) - x) < .014).any() else (np.nan, np.nan) for x in xs])
ok = ~np.isnan(mid[:, 0])
goal = np.stack([-.292 + (xs - .28) * .10, 1.106 + (xs - .28) * .12], 1)


def straighten(P, w):
    a = np.abs(P[:, 0])
    for k in (0, 1):
        d = goal[:, k] - np.interp(xs, xs[ok], mid[ok, k])
        P[:, 1 + k] += np.interp(a, xs, d) * smooth(.15, .28, a) * w


straighten(P, (P[:, 2] > 1.04).astype(float))
C = raw["FrontCable"][0]
straighten(C, smooth(.95, 1.15, C[:, 2]))
Q = raw["Body"][0]  # a slightly higher pillion seat
Q[:, 2] += .025 * smooth(.30, .48, Q[:, 1]) * smooth(.84, .90, Q[:, 2])

import kit  # noqa: E402  (after the source file is open: kit works on the current scene)
from klx import M as at_, UP, X, kit_rr  # noqa: E402
from kit import R, Surface, ball, loft, mat, plate, rot, text_on, tube  # noqa: E402
import human  # noqa: E402
from export_game import flatten  # noqa: E402
kit.reset()
addon_utils.enable("io_scene_gltf2")
G = {k: bpy.data.materials.new(k) for k in ("moto", "g_cloth", "g_glow")}
FLAT = {"Cable": ("g_cloth", (.010, .010, .011, 1)), "HeadLightGlass": ("g_glow", (1, .88, .70, 1))}


def part(name, level):
    P, F, M, U, _ = raw[name]
    me = bpy.data.meshes.new(name)
    me.from_pydata(P.tolist(), [], F)
    slots = ["moto", "g_cloth", "g_glow"]
    for s in slots:
        me.materials.append(G[s])
    uv, ca = me.uv_layers.new(name="UVMap"), me.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
    us, cs = [], []
    for f, m, u in zip(F, M, U):
        t = TILE.get(m)
        for a in u:
            us += [((t % 2) + (PAD + a[0] * (N - 2 * PAD)) / N) / 2, ((t // 2) + (PAD + a[1] * (N - 2 * PAD)) / N) / 2] if t is not None else [0, 0]
        cs += list(FLAT[m][1] if t is None else (1, 1, 1, 1)) * len(f)
    uv.data.foreach_set("uv", us)
    ca.data.foreach_set("color", cs)
    me.color_attributes.active_color = ca
    me.polygons.foreach_set("material_index", [0 if m in TILE else slots.index(FLAT[m][0]) for m in M])
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    w = o.modifiers.new("w", "WELD")
    w.merge_threshold = 2e-5
    if level < 1:
        d = o.modifiers.new("d", "DECIMATE")
        d.ratio = level
    kit.apply_mods(o)
    o.data.shade_smooth()
    o.data.set_sharp_from_angle(angle=math.radians(38))
    return o


def fuse(name, obs, frame=None):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1:
        bpy.ops.object.join()
    o = obs[0]
    o.name = o.data.name = name
    if frame:
        o.data.transform(frame.inverted())
        o.matrix_world = frame
    return o


tilt = Matrix.Translation(HEAD) @ Matrix.Rotation(-RAKE, 4, "X")  # local z runs up the fork
WHEEL = {"wheelF": Matrix.Translation(AF) @ Matrix.Rotation(-RAKE, 4, "X"), "wheelR": Matrix.Translation(AR)}


def adopt(kid, dad):
    w = kid.matrix_world.copy()
    kid.parent = dad
    kid.matrix_parent_inverse.identity()
    kid.matrix_local = dad.matrix_world.inverted() @ w


out = []
KEEP = {"near": dict(Body=.62, EngineGear=.6, ArmtSwing=.34, Fork_Up=.62, Fork_Down=.5, FrontCable=.4, FrontRing=.17, Front_OffRoad_Tire=.62, BackRing=.17, Back_OffRoad_Tire=.62),
        "mid": dict(Body=.32, EngineGear=.3, ArmtSwing=.15, Fork_Up=.30, Fork_Down=.24, FrontCable=.25, FrontRing=.075, Front_OffRoad_Tire=.26, BackRing=.07, Back_OffRoad_Tire=.28)}
for lv, keep in KEEP.items():
    ob = {g: fuse(f"{lv}_{g}", [part(n, keep[n]) for n in names], tilt if g == "front" else WHEEL.get(g)) for g, names in GROUP.items()}
    bpy.context.view_layer.update()
    adopt(ob["wheelF"], ob["front"])
    out += ob.values()

# One light mesh for traffic and parked bikes. _spin: axle height, axle position, then
# 1 wheel, 4 headlight glass, 5 black cable.
low = dict(Body=.082, EngineGear=.2, ArmtSwing=.030, Fork_Up=.066, Fork_Down=.06, FrontCable=.10)
L = []


def texel(want, metal):
    """UV of a plain spot in the wheel tile with about this brightness."""
    a, b = sheets["warna"][PAD:N - PAD, PAD:N - PAD].astype(float).mean(2), sheets["sifat"][PAD:N - PAD, PAD:N - PAD, 0].astype(float)
    k = 16
    q = lambda z: z[:z.shape[0] // k * k, :z.shape[1] // k * k].reshape(z.shape[0] // k, k, -1, k)
    cost = np.abs(q(a).mean((1, 3)) - want) + 3 * q(a).std((1, 3)) + np.abs(q(b).mean((1, 3)) - metal * 255) * .3
    j, i = np.unravel_index(cost.argmin(), cost.shape)
    return (PAD + (i + .5) * k) / N / 2, (PAD + (j + .5) * k) / N / 2


def simple_wheel(g):
    """Tyre, rim, spokes and disc from scratch: decimating the real ones tears them apart."""
    from bikes import disc, ring
    c, r, w = (AF, .366, .056) if g == "wheelF" else (AR, .327, .064)
    c, m = kit.V(c), mat("lodw", "#808080", .5)
    P = [(ring("t", c, r - w * .62, w * .62, m, 1.0, 2.8, 26, 7), 0), (ring("i", c, r - w * 1.45, .014, m, 1.1, 3.0, 22, 4), 1), (disc("h", c, .036, .075, m, 10), 0), (disc("d", c - kit.V((.060, 0, 0)), .118, .003, m, 20), 1)]
    q = r - w * 1.45
    for i in range(18):
        a, s = 2 * math.pi * i / 18, 1 if i % 2 else -1
        b = a + (.5 if i % 4 < 2 else -.5)
        P.append((tube("s", [c + kit.V((s * .040, .040 * math.cos(b), .040 * math.sin(b))), c + kit.V((0, q * math.cos(a), q * math.sin(a)))], .0032, m, {}, seg=3, sub=1, ref="auto"), 1))
    tx = (texel(34, 0), texel(150, 1))
    for o, k in P:
        me = o.data
        while me.uv_layers:
            me.uv_layers.remove(me.uv_layers[0])
        me.uv_layers.new(name="UVMap").data.foreach_set("uv", list(tx[k]) * len(me.loops))
        me.materials.clear()
        me.materials.append(G["moto"])
        me.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(50))
    return [o for o, _ in P]


for g, names in GROUP.items():
    for o in simple_wheel(g) if g in WHEEL else [part(n, low[n]) for n in names]:
        me, c = o.data, AF if g == "wheelF" else AR
        v = np.tile([c[2], -c[1], 1.0 if g in WHEEL else 0.0], (len(me.vertices), 1))
        for p in me.polygons:
            if p.material_index:
                v[list(p.vertices)] = (0, 0, 5 if p.material_index == 1 else 4)
        me.polygons.foreach_set("material_index", [0] * len(me.polygons))
        me.attributes.new("_spin", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", v.ravel())
        while me.color_attributes:
            me.color_attributes.remove(me.color_attributes[0])
        L.append(o)
out.append(fuse("lod", L))

# ------------------------------------------------------------ fittings
NO = {}
blk, st, fr = mat("k_black", "#141517", .45), mat("k_steel", "#C4C8CB", .25, .95), mat("k_frame", "#202225", .4)


def fit(name, parts, frame=None):
    for o in parts:
        o.matrix_world = o.matrix_world
    o = fuse(name, parts)
    flatten(o, .6)
    if frame:
        o.data.transform(frame.inverted())
        o.matrix_world = frame
    out.append(o)


pegs = [tube("peg", [(s * .085, .345, .475), (s * .235, .355, .478)], .013, blk, NO, seg=8, sub=1, ref=UP) for s in (1, -1)] + [tube("pegarm", [(s * .10, .345, .475), (s * .10, .27, .60)], .010, fr, NO, seg=6, sub=1, ref=X) for s in (1, -1)]
fit("pijakan", pegs)
rack = [tube("rack", [(s * .070, .58, .945), (s * .080, .72, .985), (s * .075, .93, .992), (0, .965, .992)], .008, st, NO, seg=8, sub=4, ref=UP) for s in (1, -1)]
rack += [tube("pole", [(-.05, .945, .992), (-.05, .95, 1.19)], .007, st, NO, seg=7, ref=X), loft("bb", [R((-.05, .95, 1.185), .030), R((-.05, .95, 1.202), .030)], blk, NO, seg=14, sub=1, axis=UP),
         loft("beacon", [R((-.05, .95, 1.202), .027), R((-.05, .95, 1.245), .024), R((-.05, .95, 1.256), .010)], mat("beacon", "#FF9A1F", .3, emit=3.5), NO, seg=14, sub=2, axis=UP)]
fit("ronda_body", rack)
fit("ronda_front", human.torch_parts((.205, -.372, 1.118), (0, -1, -.10)) + [tube("clamp", [(.205, -.350, 1.085), (.205, -.350, 1.118)], .013, blk, NO, seg=8, sub=1, ref=X)], tilt)
for n, t in (("pelat_hero", "AB 1755 JG"), ("pelat_kid", "AB 2207 SM")):
    p = plate("plate", kit_rr(.23, .088, .12), .004, mat("plate_white2", "#D9DAD6", .5), NO, at_((0, .974, .800), rot("X", -18)), .001)
    fit(n, [p, text_on(Surface(p), t, (0, 1.0, .800), (0, 1, 0), .039, mat("ink", "#17110E", .35), NO, .0015)])

for o in bpy.context.scene.objects:
    o.select_set(o in out)
bpy.ops.export_scene.gltf(filepath=f"{OUT}/moto.glb", export_format="GLB", use_selection=True, export_yup=True, export_animations=False, export_attributes=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False)
for o in out:
    print("OK", o.name, sum(len(p.vertices) - 2 for p in o.data.polygons))
print("KB", {f: os.path.getsize(f"{OUT}/{f}") // 1024 for f in sorted(os.listdir(OUT))}, "setang", mid.round(3).tolist()[::4])
if os.environ.get("KEEPBLEND"):
    bpy.ops.wm.save_as_mainfile(filepath=os.environ["KEEPBLEND"])
