"""Night street set for key art. Road runs along Y; traffic comes towards -Y."""
import math
import random
import bpy
from characters import M4, rrect
from kit import R, Surface, V, ball, loft, make, mat, plate, rot, text_on, tube

N = {}


def box(name, c, size, m):
    x, y, z = (s / 2 for s in size)
    vs = [V(c) + V((a * x, b * y, d * z)) for a in (-1, 1) for b in (-1, 1) for d in (-1, 1)]
    return make(name, vs, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], m, smooth=False)


def light(kind, loc, power, col, target=None, **kw):
    l = bpy.data.lights.new("l", kind)
    l.energy, l.color = power, col
    for k, v in kw.items():
        setattr(l, k, v)
    o = bpy.data.objects.new("l", l)
    o.location = loc
    if target is not None:
        o.rotation_euler = (V(target) - V(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(o)
    return o


def square(rings, m, name="sq", z0=0, c=(0, 0)):
    return loft(name, [R((c[0], c[1], z0 + z), r, r, 14) for z, r in rings], m, N, seg=48, sub=1, axis=(0, 0, 1), smooth=False)


def tugu(y, k=1.0):
    white, gold = mat("tugu_white", "#F4F0E6", .6), mat("tugu_gold", "#D9A32B", .35, .6)
    sc = lambda rs: [(z * k, r * k) for z, r in rs]
    square(sc([(0, 2.2), (.35, 2.2), (.351, 1.8), (.7, 1.8), (.701, 1.35), (2.6, 1.30)]), white, c=(0, y))
    square(sc([(2.6, 1.5), (2.8, 1.5), (2.801, 1.15), (4.2, 1.05)]), white, c=(0, y))
    square(sc([(4.2, 1.22), (4.36, 1.22), (4.361, .72), (9.0, .46)]), white, c=(0, y))
    for z, r in ((2.6, 1.53), (4.22, 1.26), (9.0, .56)):
        square(sc([(z, r), (z + .12, r)]), gold, c=(0, y))
    loft("puncak", [R((0, y, (9.1 + z) * k), r * k) for z, r in ((0, .5), (.5, .42), (1.0, .30), (1.5, .16), (1.9, .03))], gold, N, seg=20, axis=(0, 0, 1))
    light("AREA", (0, y - 5 * k, .4), 330 * k, (1, .82, .55), (0, y, 5 * k), size=3)


def lamp(x, y):
    green, gold = mat("lamp_green", "#1E5A3C", .45, .3), mat("tugu_gold", "#D9A32B", .35, .6)
    glow = mat("lamp_glow", "#FFD690", .3, emit=9)
    s = -1 if x > 0 else 1
    loft("post", [R((x, y, z), r) for z, r in ((0, .16), (.25, .15), (.32, .09), (1.0, .065), (1.05, .085), (1.1, .06), (3.3, .045), (3.35, .07), (3.4, .045))], green, N,
         seg=14, sub=1, axis=(0, 0, 1))
    for d in (-1, 1):
        tube("arm", [(x, y, 3.05), (x + d * .25, y, 3.22), (x + d * .48, y, 3.10)], .026, green, N, seg=8, ref=(0, 1, 0))
        ball("globe", (x + d * .48, y, 2.93), .15, glow, N, 18, 12)
        ball("cap", (x + d * .48, y, 3.07), (.10, .10, .045), gold, N, 14, 8)
    ball("globe", (x, y, 3.56), .17, glow, N, 18, 12)
    ball("cap", (x, y, 3.73), (.05, .05, .08), gold, N, 12, 8)
    light("POINT", (x + s * .5, y, 2.7), 95, (1, .72, .40), shadow_soft_size=.18)


def shop(side, y, w, h, wall, door, sign=None, sign_col="#C8372D", lit=True):
    x0, d = side * 6.4, 4.0
    c = x0 + side * d / 2
    f = V((-side, 0, 0))
    box("wall", (c, y, h / 2), (d, w - .06, h), mat("wall" + wall, wall, .9))
    box("eave", (x0 - side * .35, y, 2.75), (.9, w - .1, .10), mat("eave", "#7A3B25", .85))
    B = rot("Z", 90 if side < 0 else -90)
    at = lambda u, z, o=.02: V((x0, y + u, z)) + f * o
    P = door if lit else "#4C545C"
    m = mat("door" + P + str(lit), P, .5, emit=.75 if lit else 0)
    box("door", at(0, 1.2, .01), (.06, w * .66, 2.3), m)
    if not lit:
        for i in range(12):
            box("slat", at(0, .2 + .18 * i, .05), (.03, w * .66, .035), mat("slat", "#6B747C", .5, .4))
    else:
        for u in (-.33, 0, .33):
            box("mull", at(u * w, 1.2, .05), (.06, .07, 2.3), mat("mull", "#3A2A20", .8))
    for u in (-w * .25, w * .25):
        on = random.random() < .5
        box("win", at(u, h - 1.05, .01), (.05, w * .24, .95), mat("win" + str(on), "#FFC873" if on else "#1C2740", .3, emit=.9 if on else 0))
        box("sill", at(u, h - 1.58, .08), (.2, w * .30, .07), mat("trim", "#E8E0CF", .8))
    box("cornice", (x0 - side * .06, y, h + .05), (.3, w, .18), mat("trim", "#E8E0CF", .8))
    if sign:
        s = box("sign", at(0, 3.2, .20), (.10, w * .78, .58), mat("sign" + sign_col, sign_col, .5, emit=.5))
        text_on(Surface(s), sign, (x0, y, 3.2), tuple(f), .40, mat("sign_text", "#FFF6DC", .4, emit=2.5), N, .012)


def angkringan(x, y):
    wood, tarp = mat("cart", "#8A4B22", .8), mat("tarp", "#E8641B", .8)
    box("cart", (x, y, .62), (.8, 1.9, .55), wood)
    box("top", (x, y, .93), (1.0, 2.1, .06), mat("cart2", "#B06A34", .7))
    for a in (-1, 1):
        for b in (-1, 1):
            tube("leg", [(x + a * .42, y + b * .95, 0), (x + a * .42, y + b * .95, 1.95)], .025, wood, N, seg=6, ref=(1, 0, 0))
    vs = [(x + a * 1.0, y + b * 1.35, z) for a, z in ((-1, 1.80), (0, 2.2), (1, 1.80)) for b in (-1, 1)]
    make("tarp", vs, [(0, 1, 3, 2), (2, 3, 5, 4)], tarp, smooth=False)
    for i in range(3):
        ball("ceret", (x + .1, y - .55 + .5 * i, 1.08), (.13, .13, .12), mat("steel", "#AEB4BA", .35, .85), N, 16, 10)
    ball("bohlam", (x, y, 1.78), .06, mat("lamp_glow", "#FFD690", .3, emit=9), N, 12, 8)
    light("POINT", (x, y, 1.65), 45, (1, .68, .32), shadow_soft_size=.08)


def build(y0=-9, y1=62):
    random.seed(7)
    asphalt, paint = mat("asphalt", "#33363D", .55), mat("paint", "#E9E6DA", .7)
    box("road", (0, (y0 + y1) / 2, -.05), (7.4, y1 - y0, .1), asphalt)
    for y in range(y0, y1, 3):
        box("dash", (0, y + .7, .004), (.13, 1.5, .008), paint)
    for s in (-1, 1):
        box("edge", (s * 3.35, (y0 + y1) / 2, .004), (.10, y1 - y0, .008), paint)
        box("walk", (s * 5.4, (y0 + y1) / 2, .06), (3.0, y1 - y0, .16), mat("walk", "#7E7468", .9))
        for i in range(int(y1 - y0)):
            box("kerb", (s * 3.80, y0 + i + .5, .08), (.24, 1.0, .20), mat("kerb_w", "#EDEAE0", .7) if i % 2 else mat("kerb_b", "#1C1D21", .7))
    walls = ["#D9C08C", "#8FB3A6", "#C98B6B", "#B9BFD0", "#D8A0A0", "#A9B77E"]
    names = [("PECEL LELE", "#1E6F4A"), None, ("PULSA", "#C8372D"), ("GUDEG", "#7A3B1E"), None, ("BAKPIA", "#1F4E9A"), ("FOTOKOPI", "#C8372D"), None]
    for s in (-1, 1):
        y, i = -6.0, 0 if s < 0 else 3
        while y < y1 - 4:
            w, h = random.uniform(4.2, 5.6), random.uniform(4.6, 6.4)
            n = names[i % len(names)]
            shop(s, y + w / 2, w, h, walls[i % 6], "#FFD28A", *(n or (None, "#C8372D")), lit=bool(n))
            y, i = y + w, i + 1
        for y in range(-4, y1, 9):
            lamp(s * 4.35, y + (0 if s < 0 else 4.5))
    angkringan(-5.2, 5.5)
    tugu(70, 1.15)
    w = bpy.data.worlds.new("w")
    bpy.context.scene.world = w
    w.use_nodes = True
    n = next(x for x in w.node_tree.nodes if x.type == "BACKGROUND")
    n.inputs[0].default_value, n.inputs[1].default_value = (.035, .060, .16, 1), 1.0


def beam(a, b, r, power, col, haze=0.0):
    """Spot light plus a faint visible cone."""
    a, b = V(a), V(b)
    ang = 2 * math.atan(r / (b - a).length)
    light("SPOT", a, power, col, b, spot_size=ang * 1.15, spot_blend=.5, shadow_soft_size=.03)
    if not haze:
        return
    m = bpy.data.materials.new("haze")
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    e, tr, mx, out = (t.nodes.new(k) for k in ("ShaderNodeEmission", "ShaderNodeBsdfTransparent", "ShaderNodeMixShader", "ShaderNodeOutputMaterial"))
    e.inputs[0].default_value, e.inputs[1].default_value = (*col, 1), 1.0
    mx.inputs[0].default_value = haze
    for x, y in ((tr.outputs[0], mx.inputs[1]), (e.outputs[0], mx.inputs[2]), (mx.outputs[0], out.inputs[0])):
        t.links.new(x, y)
    o = loft("haze", [R(a, .03), R(a.lerp(b, .5), r * .5), R(b, r)], m, N, seg=32, caps=(False, False), ref=(1, 0, 0))
    o.visible_shadow = False
