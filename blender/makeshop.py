"""Stocked shop walls, modelled and rendered for the fake-depth interiors.

Each sheet is 6.2 m wide and 3.1 m tall. Output: assets/tex/etalase.jpg, 2x2.
  python makeshop.py <0..3>   render one sheet to $TEXTMP
  python makeshop.py join"""
import math
import os
import random
import sys
import bpy

W, H = 6.2, 3.1
TMP = os.environ.get("TEXTMP", "/tmp")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "tex", "etalase.jpg")
M = {}


def mat(c, rough=.55, emit=0):
    k = (c, rough, emit)
    if k not in M:
        m = M[k] = bpy.data.materials.new(c)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        rgb = [((int(c[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5)]
        b.inputs["Base Color"].default_value = (*rgb, 1)
        b.inputs["Roughness"].default_value = rough
        if emit:
            b.inputs["Emission Color"].default_value = (*rgb, 1)
            b.inputs["Emission Strength"].default_value = emit
    return M[k]


class Batch:
    """Collect boxes, cylinders and quads per material, build once."""
    def __init__(self):
        self.d = {}

    def add(self, vs, fs, m):
        V, F = self.d.setdefault(m, ([], []))
        n = len(V)
        V += vs
        F += [[n + i for i in f] for f in fs]

    def box(self, x, y, z, w, d, h, m, yaw=0.0):
        c, s = math.cos(yaw), math.sin(yaw)
        P = []
        for dz in (0, h):
            for a, b in ((-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)):
                P.append((x + a * c - b * s, y + a * s + b * c, z + dz))
        self.add(P, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m)

    def cyl(self, x, y, z, r, h, m, r1=None, n=14):
        r1 = r if r1 is None else r1
        P = [(x + q * math.cos(2 * math.pi * i / n), y + q * math.sin(2 * math.pi * i / n), z + k) for q, k in ((r, 0), (r1, h)) for i in range(n)]
        self.add(P, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n, 2 * n))], m)

    def build(self):
        for m, (V, F) in self.d.items():
            me = bpy.data.meshes.new("m")
            me.from_pydata(V, [], F)
            me.materials.append(m)
            bpy.context.collection.objects.link(bpy.data.objects.new("m", me))


BRIGHT = ["#C8202A", "#E8B21E", "#1E5FB4", "#1F8A4A", "#E8E4D8", "#D9601A", "#7A2E8E", "#22242A", "#C9C2AE", "#2AA0B8", "#B81E5A", "#8A5A2B"]


def shelves(b, wood, rows, y0=.0, depth=.42, posts=1.24):
    x = -W / 2
    while x <= W / 2 + .01:
        b.box(x, y0 - depth / 2, 0, .045, depth, 2.45, wood)
        x += posts
    for z in rows:
        b.box(0, y0 - depth / 2, z - .03, W, depth, .03, wood)
        b.box(0, y0 - depth + .005, z - .045, W, .012, .045, mat("#E8E0C4"))
        for i in range(24):  # price tags
            b.box(-W / 2 + .13 + i * W / 24 + random.uniform(-.04, .04), y0 - depth - .004, z - .042, .07, .006, .036, mat(random.choice(("#F4E04A", "#FFFFFF", "#E8483A"))))


def pack(b, x, y, z, w, d, h, c):
    """Printed carton: body, band and logo patch."""
    b.box(x, y, z, w, d, h, mat(c, .4), random.uniform(-.05, .05))
    c2 = random.choice(BRIGHT)
    b.box(x, y - d / 2 - .002, z + h * random.uniform(.12, .5), w * .98, .004, h * random.uniform(.14, .3), mat(c2, .4))
    b.box(x + w * random.uniform(-.15, .15), y - d / 2 - .004, z + h * .55, w * .5, .004, h * .22, mat("#F2EEE2", .4))


def bottle(b, x, y, z, r, h, c, cap):
    b.cyl(x, y, z, r, h * .66, mat(c, .15))
    b.cyl(x, y, z + h * .66, r, h * .18, mat(c, .15), r * .38)
    b.cyl(x, y, z + h * .84, r * .4, h * .16, mat(cap, .4))
    b.cyl(x, y, z + h * .2, r * 1.02, h * .26, mat(random.choice(BRIGHT), .5))


def grocer(b):
    rows = (.16, .62, 1.06, 1.48, 1.90, 2.30)
    shelves(b, mat("#8C8F92", .4), rows)
    for k, z in enumerate(rows):
        gap = (rows + (2.75,))[k + 1] - z
        x = -W / 2 + .1
        while x < W / 2 - .12:
            kind, c, n = random.choice("ppbbct"), random.choice(BRIGHT), random.randint(2, 6)
            if kind == "p":
                w, h = random.uniform(.10, .19), min(gap - .07, random.uniform(.16, .33))
                for i in range(n):
                    if x + w > W / 2 - .08:
                        break
                    st = max(1, int((gap - .06) / h)) if h < .19 else 1
                    for s in range(st):
                        pack(b, x + w / 2, -.30, z + s * h, w * .95, .2, h * .97, c)
                    x += w
            elif kind == "b":
                r, h = random.uniform(.032, .05), min(gap - .06, random.uniform(.24, .34))
                cap = random.choice(BRIGHT)
                for i in range(n + 1):
                    if x + 2 * r > W / 2 - .08:
                        break
                    bottle(b, x + r, -.32, z, r, h, c, cap)
                    x += 2 * r + .008
            else:
                r, h = random.uniform(.036, .052), random.uniform(.10, .15)
                for i in range(n + 1):
                    if x + 2 * r > W / 2 - .08:
                        break
                    for s in range(max(1, int((gap - .07) / h))):
                        b.cyl(x + r, -.33, z + s * h, r, h * .96, mat(c, .3))
                        b.cyl(x + r, -.33, z + s * h + h * .25, r * 1.015, h * .4, mat(random.choice(BRIGHT[:6]), .4))
                    x += 2 * r + .006
            x += random.uniform(.01, .05)
    for i in range(26):  # sachets hanging from the top rail
        for s in range(5):
            b.box(-W / 2 + .2 + i * .235, -.50, 2.62 - s * .085, .09, .008, .078, mat(random.choice(BRIGHT), .3))


def clothes(b):
    rail, wood = mat("#A9ADB0", .3), mat("#6B4A2C")
    for z in (1.18, 2.42):
        b.box(0, -.28, z, W, .025, .025, rail)
        x = -W / 2 + .1
        while x < W / 2 - .1:
            c = random.choice(["#5B2B1C", "#2B1A12", "#7A4A22", "#1E2A4A", "#A8782E", "#8E1F26", "#E0D6BE", "#1F4A3A", "#3A3D44", "#6E2E5E"])
            for i in range(random.randint(2, 6)):
                h, w = random.uniform(.74, .92), random.uniform(.045, .07)
                if x + w > W / 2 - .08:
                    break
                b.box(x + w / 2, -.28, z - .06 - h, w * .86, .40, h, mat(c, .9), random.uniform(-.12, .12))
                for s in range(6):  # batik bands on the visible edge
                    b.box(x + w / 2, -.485, z - .14 - h * (.12 + s * .14), w * .8, .01, .03, mat(random.choice(["#C9A25A", "#E8DCC0", "#2A1810"]), .9))
                x += w + .006
            x += .03
    for x in (-2.1, 0, 2.1):
        b.box(x, -.12, 0, .05, .3, 2.6, wood)
    b.box(0, -.22, 2.56, W, .42, .03, wood)
    x = -W / 2 + .2
    while x < W / 2 - .2:
        for s in range(random.randint(2, 5)):
            b.box(x, -.24, 2.59 + s * .045, .28, .32, .043, mat(random.choice(BRIGHT + ["#5B2B1C", "#A8782E"]), .9), random.uniform(-.06, .06))
        x += .33
    for x in (-2.6, -1.0, 1.1, 2.55):  # shirts pinned flat
        c = mat(random.choice(BRIGHT), .9)
        b.box(x, -.52, 1.62, .44, .02, .60, c)
        for k in (-1, 1):
            b.box(x + k * .29, -.52, 1.98, .20, .02, .22, c)


def phones(b):
    wh, gl = mat("#D8DCE0", .3), mat("#B9D4E6", .1)
    b.box(0, -.02, 0, W, .03, 2.9, mat("#C4CBD4", .6))
    rows = (.10, .50, .90)
    for z in rows:
        b.box(0, -.25, z - .02, W, .46, .02, wh)
    x = -W / 2 + .12
    while x < W / 2 - .12:
        for z in rows:
            for s in range(random.randint(1, 3)):
                pack(b, x, -.28, z + s * .09, .17, .11, .085, random.choice(["#F4F4F2", "#22242A", "#1E5FB4", "#E8E4D8", "#C8202A"]))
        x += .20
    for r in range(8):  # pegboard of cases, cables and chargers
        for i in range(34):
            z = 1.30 + r * .17
            if z > 2.45 and 9 < i < 24:
                continue
            c = random.choice(BRIGHT + ["#22242A", "#F4F4F2"])
            b.box(-W / 2 + .14 + i * .18, -.06, z, .082, .02, .145, mat(c, .25))
            b.box(-W / 2 + .14 + i * .18, -.073, z + .10, .082, .008, .035, mat("#F2EEE2", .4))
    for x, c in ((-2.2, "#D21F2E"), (0, "#1660C8"), (2.2, "#F2A81C")):
        b.box(x, -.12, 2.66, 1.7, .05, .32, mat(c, .4, .9))
        for i in range(7):
            b.box(x - .55 + i * .18, -.15, 2.74, .10, .01, .16, mat("#FFFFFF", .4, 1.4))


def gifts(b):
    wood = mat("#9A6B3A", .6)
    rows = (.14, .58, 1.02, 1.46, 1.90, 2.32)
    shelves(b, wood, rows, depth=.40)
    for k, z in enumerate(rows):
        gap = (rows + (2.78,))[k + 1] - z
        for c0 in range(5):
            x0, kind = -W / 2 + .07 + c0 * 1.24, random.choice("jjxxbw")
            if kind == "j":  # snack jars
                for i in range(8):
                    x, c = x0 + .09 + i * .142, random.choice(["#C98A3A", "#8A4A1C", "#D8B25A", "#A8321C", "#E8D8A8", "#5E7A2E"])
                    b.cyl(x, -.27, z, .062, gap * .62, mat(c, .2))
                    b.cyl(x, -.27, z + gap * .62, .066, .035, mat(random.choice(["#C8202A", "#1F8A4A", "#1E5FB4"]), .4))
                    b.cyl(x, -.27, z + gap * .2, .0635, gap * .22, mat("#F2EEE2", .5))
            elif kind == "x":  # bakpia boxes
                c = random.choice(["#E8B21E", "#C8202A", "#1F8A4A", "#D9601A", "#7A2E8E"])
                for i in range(4):
                    for s in range(int((gap - .06) / .085)):
                        pack(b, x0 + .15 + i * .285, -.26, z + s * .085, .27, .25, .082, c)
            elif kind == "b":
                for i in range(9):
                    bottle(b, x0 + .08 + i * .13, -.29, z, .045, gap * .82, random.choice(["#5A2A12", "#C98A3A", "#2E5E2A"]), "#E8B21E")
            else:  # wayang and masks
                for i in range(4):
                    x = x0 + .16 + i * .29
                    b.cyl(x, -.24, z, .06, .02, mat("#3A2616"))
                    b.box(x, -.24, z + .02, .016, .016, gap * .75, mat("#C9A25A"))
                    b.box(x, -.25, z + gap * .35, .14, .02, gap * .42, mat(random.choice(["#8E1F26", "#C9A25A", "#1F4A3A"]), .6), .2)


def render(i):
    random.seed(40 + i)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    b = Batch()
    b.box(0, .06, 0, W + .4, .06, H + .3, mat(("#B9B4A6", "#C8BFA8", "#C9D0D6", "#C2A878")[i], .8))
    (grocer, clothes, phones, gifts)[i](b)
    b.build()
    sc = bpy.context.scene
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (.9, .95, 1, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = .22
    for x in (-2, 0, 2):  # ceiling tubes
        l = bpy.data.lights.new("l", "AREA")
        l.shape, l.size, l.size_y, l.energy, l.color = "RECTANGLE", 1.5, .12, 46, (1, .96, .9)
        o = bpy.data.objects.new("l", l)
        o.location, o.rotation_euler = (x, -1.7, 3.0), (math.radians(28), 0, 0)
        bpy.context.collection.objects.link(o)
    c = bpy.data.cameras.new("c")
    c.type, c.ortho_scale = "ORTHO", W
    co = bpy.data.objects.new("c", c)
    co.location, co.rotation_euler = (0, -6, H / 2), (math.pi / 2, 0, 0)
    bpy.context.collection.objects.link(co)
    sc.camera = co
    sc.render.engine = "CYCLES"
    sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.max_bounces = 40, True, 4
    sc.render.resolution_x, sc.render.resolution_y = 1024, 512
    sc.view_settings.view_transform = "Standard"
    sc.render.filepath = f"{TMP}/shop{i}.png"
    bpy.ops.render.render(write_still=True)
    print("OK shop", i)


def join():
    from PIL import Image
    o = Image.new("RGB", (2048, 1024))
    for i in range(4):
        o.paste(Image.open(f"{TMP}/shop{i}.png").convert("RGB"), (i % 2 * 1024, i // 2 * 512))
    o.save(OUT, quality=84)
    print("OK", os.path.getsize(OUT) // 1024, "KB")


if __name__ == "__main__":
    join() if sys.argv[1] == "join" else render(int(sys.argv[1]))
