"""City building kit: prototypes for buildings, landmarks, street furniture and traffic.

Every prototype is one mesh with one material. Colour lives in the vertex
colour RGB; alpha carries a surface type / 16 that the game's shader turns into
roof tiles, bricks, shutters, lit windows and so on. UVs are in metres.
Buildings face -Y with their front wall on y=0 and extend towards +Y."""
import math
import random
import bpy

PLAIN, WALL, TILE, WOOD, BRICK, SHUTTER, LEAF, PAVE, WINDOW, GLOW, METAL, STONE, GRASS, ASPHALT, WATER, CLOTH = range(16)


def hexc(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


class G:
    def __init__(self, name):
        self.name, self.v, self.f, self.c, self.uv, self.sm = name, [], [], [], [], []
        self.signs, self.meta = [], {}

    # -- primitives
    def face(self, pts, col, t=PLAIN, uv=None, smooth=False):
        b = len(self.v)
        self.v += [tuple(p) for p in pts]
        self.f.append(tuple(range(b, b + len(pts))))
        # windows carry a random value in red so the shader can light some of them
        if t == GLOW and len(pts) == 4:  # big lit shopfronts become rooms with fake depth
            zs, L = [p[2] for p in pts], math.dist(pts[0][:2], pts[1][:2]) + math.dist(pts[1][:2], pts[2][:2])
            if max(zs) - min(zs) > 1.7 and L > 2.6 and min(hexc(col)) > .5:
                self.c.append((random.random(), 1, 0, WINDOW / 16))
                t = -1
        if t >= 0:
            self.c.append((random.random(), 0, 0, t / 16) if t == WINDOW else (*hexc(col), t / 16))
        self.sm.append(smooth)
        if uv is None:
            (ax, ay, az), (bx, by, bz), (cx, cy, cz) = pts[:3]
            u, w = (bx - ax, by - ay, bz - az), (cx - ax, cy - ay, cz - az)
            n = [abs(u[1] * w[2] - u[2] * w[1]), abs(u[2] * w[0] - u[0] * w[2]), abs(u[0] * w[1] - u[1] * w[0])]
            k = n.index(max(n))
            a, b2 = ((1, 2), (0, 2), (0, 1))[k]
            uv = [(p[a], p[b2]) for p in pts]
        self.uv += uv

    def box(self, x, y, z, w, d, h, col, t=PLAIN, skip="", top=None, tt=None):
        """x,y centre, z base. skip: any of n(-y) s(+y) e(+x) w(-x) t b."""
        a, b, c, e, f = x - w / 2, x + w / 2, y - d / 2, y + d / 2, z + h
        q = {"n": ((a, c, z), (b, c, z), (b, c, f), (a, c, f)), "s": ((b, e, z), (a, e, z), (a, e, f), (b, e, f)),
             "e": ((b, c, z), (b, e, z), (b, e, f), (b, c, f)), "w": ((a, e, z), (a, c, z), (a, c, f), (a, e, f)),
             "t": ((a, c, f), (b, c, f), (b, e, f), (a, e, f)), "b": ((a, e, z), (b, e, z), (b, c, z), (a, c, z))}
        for k, p in q.items():
            if k not in skip:
                self.face(p, (top or col) if k == "t" else col, (tt if tt is not None else t) if k == "t" else t)

    def frustum(self, x, y, z, w0, d0, w1, d1, h, col, t=PLAIN, cap=True):
        """Tapered box: hip roofs, plinths, pyramids."""
        lo = [(x - w0 / 2, y - d0 / 2, z), (x + w0 / 2, y - d0 / 2, z), (x + w0 / 2, y + d0 / 2, z), (x - w0 / 2, y + d0 / 2, z)]
        hi = [(x - w1 / 2, y - d1 / 2, z + h), (x + w1 / 2, y - d1 / 2, z + h), (x + w1 / 2, y + d1 / 2, z + h), (x - w1 / 2, y + d1 / 2, z + h)]
        for i in range(4):
            k = (i + 1) % 4
            L = math.dist(lo[i], lo[k])
            T = math.dist(hi[i], hi[k])
            s = math.hypot(h, abs((d0 - d1) if i % 2 == 0 else (w0 - w1)) / 2)
            m = (L - T) / 2
            p, u = [lo[i], lo[k], hi[k], hi[i]], [(0, 0), (L, 0), (L - m, s), (m, s)]
            if T < 1e-4:
                p, u = p[:3], u[:3]
            self.face(p, col, t, u)
        if cap and w1 > 1e-3 and d1 > 1e-3:
            self.face(hi, col, t)

    def hip(self, x, y, z, w, d, h, col="#9C4A2C", over=.6, eave="#5A3A28"):
        """Limasan roof with ridge caps and a fascia."""
        W, D = w + 2 * over, d + 2 * over
        r = max(W, D) - min(W, D) * .82
        self.box(x, y, z - .16, W, D, .16, eave, WOOD, "t")
        a = (r, .02) if W >= D else (.02, r)
        self.frustum(x, y, z, W, D, a[0], a[1], h, col, TILE)
        ridge = ((x - a[0] / 2, y - a[1] / 2, z + h), (x + a[0] / 2, y + a[1] / 2, z + h))
        self.rod(ridge[0], ridge[1], .11, "#7E3A22", 5)
        for sx in (-1, 1):
            for sy in (-1, 1):
                e = (x + sx * a[0] / 2, y + sy * a[1] / 2, z + h)
                self.rod((x + sx * W / 2, y + sy * D / 2, z + .03), e, .09, "#7E3A22", 4)

    def gable(self, x, y, z, w, d, h, col="#9C4A2C", over=.5, wall="#FFFFFF", along="x", t=TILE):
        """Pitched roof; the ridge runs along x or y."""
        W, D = w + 2 * over, d + 2 * over
        if along == "x":
            s = math.hypot(D / 2, h)
            for k in (-1, 1):
                p = [(x - W / 2, y + k * D / 2, z), (x + W / 2, y + k * D / 2, z), (x + W / 2, y, z + h), (x - W / 2, y, z + h)]
                self.face(p if k < 0 else p[::-1], col, t, [(0, 0), (W, 0), (W, s), (0, s)] if k < 0 else [(0, s), (W, s), (W, 0), (0, 0)])
            for k in (-1, 1):
                p = [(x + k * w / 2, y - d / 2, z), (x + k * w / 2, y + d / 2, z), (x + k * w / 2, y, z + h * d / D)]
                self.face(p if k > 0 else p[::-1], wall, WALL)
            self.rod((x - W / 2, y, z + h), (x + W / 2, y, z + h), .10, "#7E3A22", 5)
        else:
            s = math.hypot(W / 2, h)
            for k in (-1, 1):
                p = [(x + k * W / 2, y - D / 2, z), (x + k * W / 2, y + D / 2, z), (x, y + D / 2, z + h), (x, y - D / 2, z + h)]
                self.face(p if k > 0 else p[::-1], col, t, [(0, 0), (D, 0), (D, s), (0, s)] if k > 0 else [(0, s), (D, s), (D, 0), (0, 0)])
            for k in (-1, 1):
                p = [(x - w / 2, y + k * d / 2, z), (x + w / 2, y + k * d / 2, z), (x, y + k * d / 2, z + h * w / W)]
                self.face(p if k < 0 else p[::-1], wall, WALL)
            self.rod((x, y - D / 2, z + h), (x, y + D / 2, z + h), .10, "#7E3A22", 5)

    def lathe(self, x, y, prof, col, t=PLAIN, n=10, smooth=True):
        """prof: [(z, r)] bottom to top."""
        for (z0, r0), (z1, r1) in zip(prof, prof[1:]):
            for i in range(n):
                a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
                p = [(x + r0 * math.cos(a), y + r0 * math.sin(a), z0), (x + r0 * math.cos(b), y + r0 * math.sin(b), z0),
                     (x + r1 * math.cos(b), y + r1 * math.sin(b), z1), (x + r1 * math.cos(a), y + r1 * math.sin(a), z1)]
                u = [(a * r0, z0), (b * r0, z0), (b * r0, z1), (a * r0, z1)]
                if r1 < 1e-4:
                    p, u = p[:3], u[:3]
                elif r0 < 1e-4:
                    p, u = [p[0], p[2], p[3]], [u[0], u[2], u[3]]
                self.face(p, col, t, u, smooth)

    def ball(self, x, y, z, r, col, t=PLAIN, n=8, m=5, sz=1.0):
        self.lathe(x, y, [(z - r * sz * math.cos(math.pi * i / m), r * math.sin(math.pi * i / m)) for i in range(m + 1)], col, t, n)

    def rod(self, a, b, r, col, n=5, t=PLAIN, r1=None):
        r1 = r if r1 is None else r1
        d = [q - p for p, q in zip(a, b)]
        L = math.sqrt(sum(q * q for q in d)) or 1
        d = [q / L for q in d]
        up = (0, 0, 1) if abs(d[2]) < .9 else (1, 0, 0)
        u = (d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0])
        k = math.sqrt(sum(q * q for q in u))
        u = [q / k for q in u]
        w = (d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0])
        P = lambda o, R, g: tuple(o[i] + R * (math.cos(g) * u[i] + math.sin(g) * w[i]) for i in range(3))
        for i in range(n):
            g, h = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            self.face([P(a, r, h), P(a, r, g), P(b, r1, g), P(b, r1, h)][::-1], col, t, [(h, L), (g, L), (g, 0), (h, 0)][::-1], n > 4)

    def path(self, pts, r, col, n=5, t=PLAIN):
        for a, b in zip(pts, pts[1:]):
            self.rod(a, b, r, col, n, t)

    def sign(self, x, y, z, w, h, kind="shop", rot=0):
        """Slot for lettering, filled by the game. rot is yaw in degrees."""
        self.signs.append([round(q, 3) for q in (x, y, z, w, h, rot)] + [kind])

    # -- building parts
    def window(self, x, z, w, h, y=0.0, frame="#F2EBDD", sill=True, bars=1, shutter=None, d=.07):
        self.box(x, y - .015, z, w, .03, h, "#FFFFFF", WINDOW, "sb")
        for sx in (-1, 1):
            self.box(x + sx * (w / 2 + .04), y - d / 2, z - .04, .08, d, h + .08, frame, PLAIN, "sb")
        self.box(x, y - d / 2, z + h, w + .16, d, .08, frame, PLAIN, "sb")
        self.box(x, y - d * .9 if sill else y - d / 2, z - .09, w + (.24 if sill else .16), d * (1.8 if sill else 1), .09, frame, PLAIN, "s")
        for i in range(bars):
            self.box(x - w / 2 + w * (i + 1) / (bars + 1), y - .035, z, .045, .04, h, frame, PLAIN, "stb")
        self.box(x, y - .035, z + h * .62, w, .04, .045, frame, PLAIN, "s")
        if shutter:
            for sx in (-1, 1):
                self.box(x + sx * (w * .75 + .10), y - .04, z - .02, w * .48, .06, h + .04, shutter, SHUTTER, "s")

    def door(self, x, w, h, y=0.0, col="#6B4226", frame="#F2EBDD", z=0.0, t=WOOD):
        self.box(x, y - .03, z, w, .06, h, col, t, "sb")
        for sx in (-1, 1):
            self.box(x + sx * (w / 2 + .05), y - .05, z, .10, .10, h + .10, frame, PLAIN, "sb")
        self.box(x, y - .05, z + h, w, .10, .10, frame, PLAIN, "s")
        self.ball(x + w * .36, y - .08, z + 1.0, .035, "#D8A63A", METAL, 6, 4)

    def ac(self, x, y, z):
        self.box(x, y - .16, z, .78, .30, .52, "#E6E6E0", PLAIN)
        self.lathe_y(x - .12, y - .32, z + .26, .19, "#3B3E44")
        for sx in (-.3, .3):
            self.box(x + sx, y - .16, z - .05, .04, .34, .05, "#5B5F66", METAL)
        self.path([(x + .36, y - .05, z + .1), (x + .46, y - .03, z - .6), (x + .46, y - .03, z - 1.6)], .018, "#CFCBC0", 4)

    def lathe_y(self, x, y, z, r, col, n=10, t=PLAIN):
        """Disc facing -Y."""
        self.face([(x + r * math.cos(2 * math.pi * i / n), y, z + r * math.sin(2 * math.pi * i / n)) for i in range(n)][::-1][::-1], col, t)

    def toren(self, x, y, z):
        for a in (-1, 1):
            for b in (-1, 1):
                self.rod((x + a * .5, y + b * .5, z), (x + a * .5, y + b * .5, z + 1.1), .035, "#6A6F76", 4, METAL)
        self.box(x, y, z + 1.1, 1.25, 1.25, .06, "#6A6F76", METAL)
        o = "#E8641B" if (int(x * 7 + y * 3) % 2) else "#2C6FC9"
        self.lathe(x, y, [(z + 1.16, .52), (z + 1.35, .56), (z + 1.4, .53), (z + 1.65, .56), (z + 1.7, .53), (z + 1.95, .56), (z + 2.0, .53), (z + 2.2, .40), (z + 2.3, .16), (z + 2.36, .001)], o, PLAIN, 12)

    def pot(self, x, y, z=0.0, s=1.0, col="#B5562F"):
        self.lathe(x, y, [(z, .14 * s), (z + .26 * s, .20 * s), (z + .30 * s, .22 * s), (z + .30 * s, .001)], col, PLAIN, 8)
        r = random.Random(int(x * 100) + int(y * 77))
        for i in range(6):
            a = r.random() * 6.28
            L = (.35 + .3 * r.random()) * s
            q = (x + math.cos(a) * L * .7, y + math.sin(a) * L * .7, z + .3 * s + L)
            m = (x + math.cos(a) * L * .2, y + math.sin(a) * L * .2, z + .3 * s + L * .7)
            n = (-math.sin(a) * .07 * s, math.cos(a) * .07 * s)
            b = (x, y, z + .28 * s)
            self.face([b, (m[0] + n[0], m[1] + n[1], m[2]), q, (m[0] - n[0], m[1] - n[1], m[2])], "#4F8A3A", LEAF)
            self.face([b, (m[0] - n[0], m[1] - n[1], m[2]), q, (m[0] + n[0], m[1] + n[1], m[2])], "#3F7430", LEAF)

    def fence(self, x0, x1, y, h=1.1, col="#2A2D31", post="#E8E0CF", gap=None):
        n = max(1, round((x1 - x0) / 2.2))
        for i in range(n + 1):
            x = x0 + (x1 - x0) * i / n
            self.box(x, y, 0, .22, .22, h + .15, post, WALL)
            self.box(x, y, h + .15, .30, .30, .07, post, PLAIN)
        for i in range(n):
            a, b = x0 + (x1 - x0) * i / n + .11, x0 + (x1 - x0) * (i + 1) / n - .11
            if gap and a < gap < b:
                continue
            self.box((a + b) / 2, y, 0, b - a, .14, .35, post, WALL)
            self.box((a + b) / 2, y, h - .04, b - a, .04, .04, col, METAL)
            k = int((b - a) / .16)
            for j in range(k):
                self.box(a + (j + .5) * (b - a) / k, y, .35, .025, .025, h - .3, col, METAL, "b")

    def build(self):
        me = bpy.data.meshes.new(self.name)
        me.from_pydata(self.v, [], self.f)
        uv = me.uv_layers.new(name="UVMap")
        uv.data.foreach_set("uv", [q for p in self.uv for q in p])
        ca = me.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="CORNER")
        lin = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
        flat = []
        for p, c in zip(me.polygons, self.c):
            flat += [lin(c[0]), lin(c[1]), lin(c[2]), c[3]] * len(p.vertices)
        ca.data.foreach_set("color", flat)
        me.color_attributes.active_color = ca
        me.color_attributes.render_color_index = 0
        me.polygons.foreach_set("use_smooth", self.sm)
        if any(self.sm):  # weld smooth parts so normals interpolate
            import bmesh
            bm = bmesh.new()
            bm.from_mesh(me)
            vs = {v for f in bm.faces if f.smooth for v in f.verts}
            bmesh.ops.remove_doubles(bm, verts=list(vs), dist=1e-4)
            bm.to_mesh(me)
            bm.free()
        m = bpy.data.materials.get("city") or bpy.data.materials.new("city")
        me.materials.append(m)
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.collection.objects.link(ob)
        ob["signs"] = __import__("json").dumps(self.signs)
        for k, v in self.meta.items():
            ob[k] = v
        return ob


REG = {}


def asset(w=0, d=0, **meta):
    def deco(fn):
        def run():
            random.seed(fn.__name__)
            g = G(fn.__name__)
            g.meta = {"w": w, "d": d, **meta}
            fn(g)
            return g
        REG[fn.__name__] = run
        return fn
    return deco


# ====================================================== shophouses (ruko)
def dish(g, x, y, z):
    """Satellite dish on a stub mast."""
    g.rod((x, y, z), (x, y, z + .9), .03, "#8B9097", 5, METAL)
    c, n = (x, y - .1, z + 1.15), 10
    for i in range(n):
        a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        P = lambda q, r, k: (c[0] + r * math.cos(q), c[1] - k + r * math.sin(q) * .5, c[2] + r * math.sin(q) * .87)
        f = [(c[0], c[1] + .12, c[2] - .08), P(a, .62, .1), P(b, .62, .1)]
        g.face(f, "#C9CDD1", METAL)
        g.face(f[::-1], "#8B9097", METAL)
    g.rod((x, y, z + 1.05), (x, y - .55, z + 1.45), .015, "#5B636B", 3, METAL)


def bucket(g, x, y, c, h=.32, r=.16, z=0):
    g.lathe(x, y, [(z, r * .8), (z + h, r), (z + h, r * .85), (z + h * .7, .001)], c, PLAIN, 8)


def crate(g, x, y, z=0, c="#C8372D"):
    g.box(x, y, z, .46, .34, .28, c, PLAIN, "t")
    for i in range(3):
        for j in range(2):
            g.lathe(x - .14 + .14 * i, y - .08 + .16 * j, [(z + .05, .045), (z + .26, .045), (z + .33, .018), (z + .38, .018)], random.choice(("#3E6E3A", "#7A3B1E", "#C9D8E2")), METAL, 5)


def stool(g, x, y, c="#C8372D", h=.42):
    g.frustum(x, y, 0, .34, .34, .26, .26, h, c)
    g.box(x, y, h, .30, .30, .03, c)


def clutter(g, w, shop):
    """What piles up in front of a shop: meters, crates, gas bottles, sandwich boards."""
    side = random.choice((-1, 1))
    x = side * (w / 2 - .32)
    g.box(x, -.08, 1.45, .26, .14, .36, "#D8D2C4", PLAIN)
    g.lathe_y(x, -.156, 1.66, .08, "#2A2D31")
    g.path([(x, -.05, 1.8), (x, -.05, 2.85)], .02, "#17181A", 3)
    g.box(-side * (w / 2 - .3), -.07, 1.9, .30, .03, .18, "#1F4E9A")
    for k in range(4):
        q = random.random()
        X = -w / 2 + .5 + k * (w - 1) / 3
        if shop == "open" and abs(X) < w * .30:
            continue
        if q < .2:
            crate(g, X, -.45)
            crate(g, X, -.45, .30, "#2C6FC9")
        elif q < .38:
            g.lathe(X, -.4, [(0, .15), (.05, .17), (.42, .17), (.52, .08), (.6, .09)], "#5AA63C", METAL, 9)
            g.lathe(X + .38, -.4, [(0, .13), (.5, .14), (.56, .06), (.62, .06)], "#7FB6D8", METAL, 9)
        elif q < .55:
            g.pot(X, -.5, 0, 1.25, random.choice(("#B5562F", "#D8D2C4", "#2A2D31")))
        elif q < .7:
            stool(g, X, -.6, random.choice(("#C8372D", "#2C6FC9", "#3E8E5A")))
            stool(g, X + .45, -.75, random.choice(("#C8372D", "#2C6FC9", "#3E8E5A")))
        elif q < .82:
            bucket(g, X, -.45, "#2C6FC9")
            g.rod((X + .3, -.1, 0), (X + .12, -.02, 1.5), .015, "#8A5A34", 4, WOOD)
            g.box(X + .32, -.16, 0, .30, .08, .16, "#C9A050")
    if random.random() < .7:  # sandwich board
        X = random.uniform(-w * .3, w * .3)
        for s2 in (-1, 1):
            p = [(X - .32, -1.45 + s2 * .24, 0), (X + .32, -1.45 + s2 * .24, 0), (X + .32, -1.45, .95), (X - .32, -1.45, .95)]
            g.face(p if s2 < 0 else p[::-1], "#2A2D31", WOOD)
        g.sign(X, -1.60, .50, .56, .70, "menu", 0)
    for i in range(int(w / .8)):  # little lights and packets under the canopy
        X = -w / 2 + .5 + i * .8
        if random.random() < .45:
            g.rod((X, -1.35, 2.65), (X, -1.35, 2.3), .06, random.choice(("#B8322A", "#E8A92C", "#2C6FC9", "#F2EBDD", "#3E8E5A")), 4)
    if shop == "open":
        g.box(0, -.9, 2.72, .9, .08, .05, "#EAF4FF", GLOW)


def ruko(g, w, d, floors, style, shop="closed", roof="flat"):
    fh, gh = 3.1, 3.6
    H = gh + fh * (floors - 1)
    trim = "#EFE6D2"
    g.box(0, d / 2, 0, w, d, H, "#FFFFFF", WALL, "bt")
    # ground floor
    if shop == "open":
        g.box(0, -.01, 0, w - .5, .02, 2.75, "#FFDFA6", GLOW, "sb")
        for i in range(5):  # stock on shelves, silhouetted against the light
            for z in (.05, .75, 1.45):
                x = -w / 2 + .75 + i * (w - 1.5) / 4
                g.box(x, -.10, z, (w - 1.2) / 5.6, .16, random.uniform(.28, .52), random.choice(("#B8322A", "#2C6FC9", "#E8A92C", "#3E8E5A", "#F2EBDD", "#7A4FA0")), PLAIN, "sb")
        for z in (.68, 1.38):
            g.box(0, -.11, z, w - .9, .22, .05, "#6B4226", WOOD, "s")
        g.box(0, -.75, 0, w * .5, .55, .95, "#8A5A34", WOOD)
        g.box(0, -.75, .95, w * .54, .62, .05, "#F2EBDD", PLAIN)
        for sx in (-1, 1):
            g.box(sx * (w / 2 - .14), -.04, 0, .28, .08, 2.9, trim, WALL, "sb")
    else:
        n = 2 if w > 5 else 1
        for i in range(n):
            ww = (w - .5) / n - .15
            x = (i - (n - 1) / 2) * (w - .3) / n
            g.box(x, -.02, 0, ww, .05, 2.65, random.choice(("#7C8791", "#8E6A4A", "#5F7C74", "#9A9A92")), SHUTTER, "sb")
            g.box(x, -.12, 2.65, ww + .1, .24, .28, "#8B9097", METAL, "s")
            g.box(x, -.06, .5, .30, .04, .06, "#3B3E44", METAL)
        for sx in range(n + 1):
            g.box(-w / 2 + .14 + sx * (w - .28) / n, -.05, 0, .26, .10, 2.95, trim, WALL, "sb")
    # canopy with struts, signboard
    cz = 2.95
    can = random.choice(("#7A3B25", "#3E6E63", "#5B636B", "#9A7B3A"))
    g.face([(-w / 2, -1.5, cz - .18), (w / 2, -1.5, cz - .18), (w / 2, 0, cz + .12), (-w / 2, 0, cz + .12)], can, SHUTTER, [(0, 0), (0, w), (1.5, w), (1.5, 0)])
    g.face([(-w / 2, 0, cz + .08), (w / 2, 0, cz + .08), (w / 2, -1.5, cz - .22), (-w / 2, -1.5, cz - .22)], "#4B4F55", PLAIN)
    g.box(0, -1.5, cz - .28, w, .05, .14, "#3B3E44", METAL)
    for sx in (-1, 1):
        g.rod((sx * (w / 2 - .2), -1.45, cz - .2), (sx * (w / 2 - .2), -.05, cz - .75), .025, "#3B3E44", 4, METAL)
    g.box(0, -.26, gh - .28, w * .88, .16, .82, "#2A2D31", PLAIN)
    g.sign(0, -.345, gh + .13, w * .86, .76)
    if random.random() < .55:  # blade sign
        s = random.choice((-1, 1))
        g.box(s * (w / 2 - .25), -.62, gh + 1.2, .12, .74, 1.3, "#2A2D31", PLAIN)
        for k in (-1, 1):
            g.sign(s * (w / 2 - .25) + k * .066, -.62, gh + 1.85, .70, 1.24, "blade", 90 * k)
    # upper floors
    for f in range(1, floors):
        z = gh + fh * (f - 1)
        g.box(0, -.05, z + (.62 if f == 1 else 0) - .06, w, .14, .12, trim, PLAIN, "s")
        base = z + .95 + (.15 if f == 1 else 0)
        if style == "lama":  # tall louvred windows and balustrade
            for x in (-w / 4, w / 4):
                g.window(x, base - .25, w * .19, 1.75, shutter=random.choice(("#3F6B57", "#6B4226", "#35546B")), frame=trim)
                g.box(x, -.12, base + 1.60, w * .30, .22, .10, trim, PLAIN, "s")
            for sx in (-1, 0, 1):
                g.box(sx * (w / 2 - .12), -.06, z + .1, .22, .12, fh - .1, trim, WALL, "sb")
        elif style == "modern":
            g.window(0, base, w * .74, 1.35, frame="#3B3E44", bars=3)
            for i in range(6):
                g.box(-w * .37 + i * w * .148, -.20, base - .3, .07, .36, 2.0, "#D8D2C4", PLAIN, "s")
            g.box(0, -.22, base + 1.62, w * .82, .42, .10, "#D8D2C4", PLAIN, "s")
        elif style == "balkon":
            g.box(0, -.55, z + (.45 if f == 1 else 0), w * .9, 1.1, .14, trim, PLAIN)
            zz = z + (.59 if f == 1 else .14)
            g.box(0, -1.05, zz + .88, w * .9, .06, .06, "#3B3E44", METAL)
            for i in range(18):
                g.box(-w * .45 + .05 + i * (w * .9 - .1) / 17, -1.05, zz, .03, .03, .9, "#3B3E44", METAL, "tb")
            g.door(-w * .2, .85, 2.0, z=zz)
            g.window(w * .16, zz + .85, w * .30, 1.15, frame=trim)
            g.pot(w * .36, -.85, zz)
            if random.random() < .7:  # washing line
                g.rod((-w * .42, -.80, zz + 1.75), (w * .42, -.80, zz + 1.75), .012, "#E6E6E0", 3)
                for i in range(5):
                    c = random.choice(("#F2EBDD", "#B8322A", "#2C6FC9", "#E8A92C", "#7A4FA0", "#3E8E5A"))
                    x, ww = -w * .36 + i * w * .17, random.uniform(.32, .5)
                    q = [(x, -.81, zz + 1.05), (x + ww, -.81, zz + 1.05), (x + ww, -.80, zz + 1.75), (x, -.80, zz + 1.75)]
                    g.face(q, c, CLOTH)
                    g.face(q[::-1], c, CLOTH)
        elif style == "roster":  # breeze-block screen
            g.box(0, -.10, base - .35, w * .84, .12, 1.95, "#4B3F38", PLAIN, "s")
            nx = int(w * .84 / .34)
            for i in range(nx + 1):
                g.box(-w * .42 + i * w * .84 / nx, -.18, base - .35, .07, .10, 1.95, "#D9C7A6", PLAIN, "sb")
            for j in range(7):
                g.box(0, -.18, base - .35 + j * .31, w * .84, .10, .07, "#D9C7A6", PLAIN, "s")
        else:  # plain pair
            for x in (-w * .25, w * .25):
                g.window(x, base, w * .28, 1.3, frame=trim)
                g.box(x, -.28, base + 1.45, w * .36, .5, .07, can, SHUTTER, "s")
        if random.random() < .75 and style != "roster":
            g.ac(random.choice((-1, 1)) * (w / 2 - .55), 0, z + (.7 if f == 1 else .25))
    # side walls: pipes, vents, bricked-up patches, painted adverts
    for s in (-1, 1):
        X = s * (w / 2 + .012)
        for k in range(2):
            y, z0 = random.uniform(2, d - 2), random.uniform(gh, H - 1.6)
            g.box(s * (w / 2 + .05), y, z0, .10, .9, .7, "#4B3F38", SHUTTER)
        g.path([(s * (w / 2 + .06), d * .8, 0), (s * (w / 2 + .06), d * .8, H)], .05, "#B9B3A4", 5)
        g.path([(s * (w / 2 + .05), d * .8, H * .55), (s * (w / 2 + .05), d * .45, H * .5)], .035, "#B9B3A4", 4)
        y, z0 = random.uniform(1.5, d - 3), random.uniform(.2, H * .5)
        q = [(X, y, z0), (X, y + 1.9, z0), (X, y + 1.5, z0 + 1.3), (X, y + .3, z0 + 1.6)]
        g.face(q if s > 0 else q[::-1], "#9A5A3C", BRICK)
        if floors > 1:
            g.sign(s * (w / 2 + .02), d * .42, H * .66, min(5.2, d * .52), 2.5, "mural", 90 * s)
    clutter(g, w, shop)
    # drainpipe, parapet and roof
    g.path([(w / 2 - .08, -.07, H), (w / 2 - .08, -.07, 3.1)], .05, "#C9C4B6", 5)
    if roof == "flat":
        g.box(0, d / 2, H, w, d, .02, "#6E6A64", PLAIN, "b")
        g.box(0, .08, H, w, .16, .75, "#FFFFFF", WALL, "b")
        g.box(0, .06, H + .75, w + .08, .28, .10, trim, PLAIN)
        for sx in (-1, 1):
            g.box(sx * (w / 2 - .07), d / 2, H, .14, d, .45, "#FFFFFF", WALL, "b")
        if style == "lama":  # stepped Indies gable
            g.box(0, .08, H + .85, w * .56, .18, .50, "#FFFFFF", WALL, "b")
            g.box(0, .08, H + 1.35, w * .60, .26, .08, trim, PLAIN)
            g.box(0, .08, H + 1.43, w * .26, .18, .36, "#FFFFFF", WALL, "b")
            g.ball(0, .08, H + 1.92, .16, trim, PLAIN, 8, 5)
            g.sign(0, -.03, H + 1.08, w * .30, .34, "year")
        g.toren(w * .22, d * .55, H)
        g.box(-w * .2, d * .7, H, 2.2, 2.6, 2.1, "#D8D2C4", WALL, "b")
        dish(g, w * .05, d * .30, H)
        g.path([(-w * .45, d * .4, H + .4), (0, d * .5, H + .9), (w * .22, d * .55, H + 1.0)], .02, "#17181A", 3)
        x = -w * .3
        g.rod((x, d * .25, H), (x, d * .25, H + 2.6), .02, "#8B9097", 4, METAL)
        for i in range(5):
            g.rod((x - .45 + .05 * i, d * .25 + .0, H + 1.7 + .2 * i), (x + .45 - .05 * i, d * .25, H + 1.7 + .2 * i), .010, "#8B9097", 3, METAL)
    else:
        g.gable(0, d / 2, H, w, d, 1.9, over=.35, along="x", col=random.choice(("#9C4A2C", "#8A4028", "#A65A35")))


for i, a in enumerate(((5.2, 10, 2, "lama", "open", "flat"), (4.6, 10, 2, "plain", "closed", "gable"), (5.6, 11, 3, "modern", "open", "flat"), (4.8, 10, 2, "balkon", "open", "gable"),
                       (5.0, 11, 3, "roster", "closed", "flat"), (6.0, 11, 3, "balkon", "closed", "flat"), (5.4, 10, 2, "lama", "closed", "gable"), (7.0, 12, 4, "modern", "open", "flat"),
                       (4.4, 10, 2, "balkon", "open", "flat"), (6.4, 11, 2, "roster", "open", "flat"), (5.0, 10, 3, "lama", "open", "flat"), (4.8, 11, 4, "balkon", "closed", "flat"),
                       (5.8, 10, 2, "modern", "closed", "flat"), (4.2, 9, 1, "plain", "open", "gable"))):
    def _f(g, a=a):
        ruko(g, *a)
    _f.__name__ = f"ruko{i}"
    asset(a[0], a[1], kind="ruko")(_f)


# =============================================================== houses
@asset(9, 9, kind="rumah")
def limasan(g):
    g.box(0, 5.2, 0, 8.4, 7.2, .45, "#8B8378", STONE)
    g.box(0, 6.2, .45, 7.6, 5.2, 2.9, "#FFFFFF", WALL, "bt")
    g.hip(0, 6.2, 3.35, 7.6, 5.2, 2.3)
    # veranda
    g.face([(-4.3, .9, 2.55), (4.3, .9, 2.55), (4.3, 3.7, 3.35), (-4.3, 3.7, 3.35)], "#9C4A2C", TILE, [(0, 0), (8.6, 0), (8.6, 2.9), (0, 2.9)])
    g.face([(-4.3, 3.7, 3.28), (4.3, 3.7, 3.28), (4.3, .9, 2.48), (-4.3, .9, 2.48)], "#6B4226", WOOD)
    g.box(0, 1.0, 2.40, 8.2, .14, .16, "#6B4226", WOOD)
    for x in (-3.7, -1.3, 1.3, 3.7):
        g.box(x, 1.8, .45, .34, .34, .22, "#8B8378", STONE)
        g.box(x, 1.8, .67, .17, .17, 2.0, "#6B4226", WOOD)
        g.rod((x, 1.8, 2.1), (x - .5, 1.8, 2.6), .05, "#6B4226", 4, WOOD)
        g.rod((x, 1.8, 2.1), (x + .5, 1.8, 2.6), .05, "#6B4226", 4, WOOD)
    g.door(-.52, .95, 2.15, 3.6, "#5C3A20", z=.45)
    g.door(.52, .95, 2.15, 3.6, "#5C3A20", z=.45)
    for x in (-2.5, 2.5):
        g.window(x, 1.15, 1.1, 1.35, 3.6, shutter="#3F6B57")
    g.box(0, 1.35, 0, 1.8, .5, .22, "#8B8378", STONE)
    g.ball(0, 2.5, 2.55, .13, "#FFD690", GLOW, 8, 5)
    for x in (-2.4, 2.4):  # veranda chairs
        g.box(x, 2.7, .85, .55, .5, .06, "#8A5A34", WOOD)
        g.box(x, 2.95, .9, .55, .06, .55, "#8A5A34", WOOD)
        for a in (-.22, .22):
            g.box(x + a, 2.5, .45, .05, .05, .42, "#8A5A34", WOOD)
    g.fence(-4.5, 4.5, .1, gap=0)
    for x in (-3.6, -2.6, 3.0, 3.8):
        g.pot(x, .75, 0, 1.1)
    g.toren(3.0, 8.3, 3.0)


@asset(7, 8, kind="rumah")
def kampung(g):
    g.box(0, 4.6, 0, 6.2, 6.4, 2.9, "#FFFFFF", WALL, "bt")
    g.box(0, 1.37, 0, 6.24, .06, .75, "#9A5A3C", BRICK, "sb")
    g.gable(0, 4.6, 2.9, 6.2, 6.4, 1.9, along="y")
    g.box(0, 1.30, 3.3, 1.0, .08, .7, "#4B3F38", SHUTTER)
    g.door(-1.4, .9, 2.05, 1.4, "#3F6B8A")
    g.window(1.2, .95, 1.5, 1.2, 1.4, bars=2)
    g.face([(-3.1, 0, 2.25), (3.1, 0, 2.25), (3.1, 1.4, 2.7), (-3.1, 1.4, 2.7)], "#8B9097", SHUTTER, [(0, 0), (0, 6.2), (1.5, 6.2), (1.5, 0)])
    g.face([(-3.1, 1.4, 2.66), (3.1, 1.4, 2.66), (3.1, 0, 2.21), (-3.1, 0, 2.21)], "#5B636B", SHUTTER)
    for x in (-2.95, 2.95):
        g.rod((x, .08, 0), (x, .08, 2.25), .05, "#6B4226", 5, WOOD)
    g.box(1.6, .9, .38, 1.6, .5, .07, "#8A5A34", WOOD)
    for x in (.95, 2.25):
        g.box(x, .9, 0, .08, .45, .38, "#8A5A34", WOOD)
    g.ball(-.5, .8, 2.3, .09, "#FFD690", GLOW, 6, 4)
    for x in (-2.7, -2.2):
        g.pot(x, .5)
    g.rod((-2.9, .1, 1.75), (-.4, .1, 1.75), .012, "#E6E6E0", 3)
    for i, c in enumerate(("#B8322A", "#F2EBDD", "#2C6FC9")):
        q = [(-2.6 + i * .7, .1, 1.15), (-2.1 + i * .7, .1, 1.15), (-2.1 + i * .7, .1, 1.75), (-2.6 + i * .7, .1, 1.75)]
        g.face(q, c, CLOTH)
        g.face(q[::-1], c, CLOTH)


@asset(8, 9, kind="rumah")
def minimalis(g):
    g.box(0, 5.4, 0, 7.2, 6.6, 6.2, "#FFFFFF", WALL, "bt")
    g.box(-1.6, 2.0, 0, 3.6, .3, 6.7, "#6E6A64", STONE, "b")
    g.box(1.8, 1.5, 3.1, 3.6, 1.3, .16, "#EFE6D2", PLAIN)
    g.box(1.8, .88, 3.26, 3.5, .05, .8, "#9FC3CF", METAL)
    g.window(1.8, 4.0, 2.2, 1.6, 2.1, frame="#3B3E44", bars=2)
    g.window(-1.6, 3.9, 1.1, 1.9, 1.85, frame="#3B3E44", bars=0)
    g.window(-1.6, .9, 1.5, 1.4, 1.85, frame="#3B3E44")
    g.box(1.8, 2.08, 0, 2.9, .06, 2.5, "#7C8791", SHUTTER, "sb")
    g.box(0, 5.4, 6.2, 7.6, 7.0, .25, "#D8D2C4", PLAIN)
    g.face([(-3.9, 1.8, 6.4), (3.9, 1.8, 6.4), (3.9, 9.0, 7.5), (-3.9, 9.0, 7.5)], "#4B4F55", TILE, [(0, 0), (7.8, 0), (7.8, 7.2), (0, 7.2)])
    g.face([(3.9, 1.8, 6.4), (3.9, 9, 6.4), (3.9, 9.0, 7.5)], "#FFFFFF", WALL)
    g.face([(-3.9, 9, 6.4), (-3.9, 1.8, 6.4), (-3.9, 9.0, 7.5)], "#FFFFFF", WALL)
    g.fence(-4, 4, .1, 1.3, gap=1.9)
    g.ac(3.0, 2.1, 5.4)
    for x in (-3.3, -2.6, -1.9):
        g.pot(x, .8, 0, 1.3, "#EFE6D2")
    g.ball(.1, 1.8, 2.7, .11, "#FFD690", GLOW, 6, 4)


@asset(13, 13, kind="rumah")
def joglo(g):
    g.box(0, 7, 0, 12, 10.5, .5, "#8B8378", STONE)
    for a, b, h, z in ((11.6, 10.2, 1.1, 2.9), (7.4, 6.2, 1.6, 4.0)):
        g.frustum(0, 7, z, a, b, 7.4 if a > 8 else 3.2, 6.2 if a > 8 else .7, h if a > 8 else 2.5, "#8A4028", TILE)
    g.box(0, 7, 2.74, 11.6, 10.2, .16, "#5A3A28", WOOD, "t")
    g.rod((-1.6, 7, 6.55), (1.6, 7, 6.55), .15, "#D9A32B", 6)
    for x in (-1.7, 1.7):
        g.lathe(x, 7, [(6.5, .18), (6.9, .10), (7.2, .001)], "#D9A32B", METAL, 6)
    for x in (-5.0, -1.8, 1.8, 5.0):
        for y in (2.5, 11.5):
            g.box(x, y, .5, .38, .38, .3, "#6E6A64", STONE)
            g.box(x, y, .8, .20, .20, 2.0, "#5C3A20", WOOD)
    g.box(0, 9.2, .5, 9.2, 4.0, 2.4, "#7A4B28", WOOD, "bt")
    for x in (-3.0, 0, 3.0):
        g.door(x, 1.8, 2.05, 7.2, "#4A2B16", "#D9A32B", .5)
    for x in (-3, 0, 3):
        g.ball(x, 4.0, 2.5, .15, "#FFD690", GLOW, 8, 5)
    g.box(0, 1.5, 0, 3, .6, .25, "#8B8378", STONE)
    g.fence(-6.4, 6.4, .1, .8, "#5C3A20", "#EFE6D2", 0)


@asset(15, 15, kind="indis")
def indis(g):
    """Kotabaru-style Dutch Indies villa."""
    g.box(-2, 9, 0, 9, 9, 4.0, "#FFFFFF", WALL, "bt")
    g.box(4.2, 7.6, 0, 4.4, 7.4, 4.0, "#FFFFFF", WALL, "bt")
    for x, w, d, y in ((-2, 9, 9, 9), (4.2, 4.4, 7.4, 7.6)):
        g.box(x, y, 0, w + .1, d + .1, .9, "#6E6A64", STONE, "bt")
    g.hip(-2, 9, 4.0, 9, 9, 3.6, "#8A4028", .8)
    g.gable(4.2, 7.6, 4.0, 4.4, 7.4, 2.7, "#8A4028", .5, along="y")
    g.window(4.2, 1.3, 2.2, 1.9, 3.9, bars=3)
    g.box(4.2, 3.85, 4.5, .9, .08, .9, "#4B3F38", SHUTTER)
    for x in (-4.6, -.2):
        g.window(x, 1.2, 1.4, 2.0, 4.5, shutter="#3F6B57")
    g.door(-2.4, 1.3, 2.6, 4.5, "#5C3A20")
    g.box(-2.4, 3.6, 3.0, 4.2, 2.0, .16, "#EFE6D2", PLAIN)
    for x in (-4.2, -.6):
        g.lathe(x, 2.8, [(0, .22), (.2, .22), (.3, .14), (2.8, .12), (3.0, .2)], "#F2EBDD", PLAIN, 8)
    g.ball(-2.4, 3.6, 2.8, .14, "#FFD690", GLOW, 8, 5)
    g.fence(-7.4, 7.4, .1, 1.0, "#F2EBDD", "#EFE6D2", -2.4)
    for i in range(9):
        g.ball(-6.8 + 1.7 * i if abs(-6.8 + 1.7 * i + 2.4) > 1.2 else 6.9, .8, .4, .5, "#3F7430", LEAF, 7, 4)


@asset(10, 9, kind="rumah")
def kos(g):
    g.box(0, 5.2, 0, 9.6, 6.4, 6.0, "#FFFFFF", WALL, "bt")
    for f in (0, 1):
        z = 3.0 * f
        if f:
            g.box(0, 1.35, z - .1, 9.6, 1.5, .16, "#D8D2C4", PLAIN)
            g.box(0, .65, z + .95, 9.6, .05, .06, "#3B3E44", METAL)
            for i in range(30):
                g.box(-4.75 + i * .327, .65, z, .025, .025, .95, "#3B3E44", METAL, "tb")
        for i in range(4):
            x = -3.6 + 2.4 * i
            g.door(x - .5, .8, 2.0, 2.0, ("#3F6B8A", "#8A5A34")[i % 2], z=z + .05)
            g.window(x + .55, z + .95, .75, 1.0, 2.0, bars=0)
        for x in (-4.7, -1.6, 1.6, 4.7):
            g.box(x, .7, z, .18, .18, 3.0, "#EFE6D2", PLAIN, "tb")
        g.ball(0, 1.4, z + 2.75, .09, "#EAF4FF", GLOW, 6, 4)
    g.gable(0, 4.6, 6.0, 9.6, 7.8, 1.7, over=.4)
    g.sign(0, .58, 5.65, 2.6, .5, "kos")
    for i in range(5):
        x = -4.2 + i * 1.3
        g.box(x, .1, 1.5 + 1.6, .55, .02, .7, random.choice(("#B8322A", "#2C6FC9", "#F2EBDD", "#E8A92C")), CLOTH) if False else None
    g.toren(3.4, 6.6, 6.6)


@asset(12, 11, kind="toko")
def minimarket(g):
    g.box(0, 5.6, 0, 11.4, 9.6, 4.2, "#F2EFE6", PLAIN, "bt")
    g.box(0, 5.6, 4.2, 11.4, 9.6, .1, "#6E6A64", PLAIN, "b")
    g.box(0, .66, 3.0, 11.8, .5, 1.25, "#C8372D", PLAIN)
    g.box(0, .40, 3.05, 11.82, .06, .16, "#F5C531", GLOW)
    g.box(0, .40, 4.05, 11.82, .06, .16, "#2C6FC9", GLOW)
    g.sign(0, .40, 3.63, 6.0, .75, "mart")
    g.box(0, .76, .3, 10.6, .06, 2.6, "#FFF3D6", GLOW, "sb")
    for i in range(6):
        g.box(-5.3 + i * 2.12, .70, 0, .10, .12, 2.95, "#8B9097", METAL, "sb")
    for i in range(4):
        x = -4.2 + i * 2.12 + (2.1 if i > 1 else 0)
        for z in (.35, .85, 1.35):
            for j in range(5):
                g.box(x - .75 + j * .36, .71, z, .28, .05, .36, random.choice(("#B8322A", "#2C6FC9", "#E8A92C", "#3E8E5A", "#7A4FA0")), PLAIN, "sbt")
    for x in (-3.2, 3.4):
        g.box(x, -.3, 0, 1.8, .7, .1, "#8B9097", PAVE)
    for x in (4.6, 5.2):
        g.box(x, .3, 0, .5, .5, 1.5, "#2C6FC9", PLAIN)


@asset(3.2, 3, kind="kaki")
def warung(g):
    g.box(0, 1.6, 0, 3.0, 2.4, 1.0, "#6E8E4A", WOOD, "t")
    g.box(0, 1.6, 1.0, 3.1, 2.5, .06, "#8A5A34", WOOD)
    g.box(0, 2.75, 1.0, 3.0, .08, 1.4, "#FFDFA6", GLOW)
    for i in range(9):
        g.box(-1.3 + i * .33, 2.60, 1.1 + .45 * (i % 3), .24, .1, .36, random.choice(("#B8322A", "#2C6FC9", "#E8A92C", "#F2EBDD")), PLAIN)
        g.rod((-1.35 + i * .33, .5, 2.2), (-1.35 + i * .33, .5, 1.75), .05, random.choice(("#B8322A", "#E8A92C", "#2C6FC9")), 4)
    for x in (-1.45, 1.45):
        for y in (.45, 2.75):
            g.rod((x, y, 0), (x, y, 2.4), .05, "#5C3A20", 5, WOOD)
    g.face([(-1.8, -.3, 2.15), (1.8, -.3, 2.15), (1.8, 3.1, 2.65), (-1.8, 3.1, 2.65)], "#8B9097", SHUTTER, [(0, 0), (0, 3.6), (3.4, 3.6), (3.4, 0)])
    g.face([(-1.8, 3.1, 2.6), (1.8, 3.1, 2.6), (1.8, -.3, 2.1), (-1.8, -.3, 2.1)], "#5B636B", PLAIN)
    g.ball(0, 1.2, 2.1, .09, "#FFF3D6", GLOW, 6, 4)
    g.box(0, .02, .45, 2.4, .32, .05, "#8A5A34", WOOD)
    for x in (-1, 1):
        g.box(x, .02, 0, .06, .3, .45, "#8A5A34", WOOD)


@asset(13, 14, kind="masjid")
def masjid(g):
    """Neighbourhood mosque with a Javanese tajug roof."""
    g.box(0, 7.5, 0, 12, 11, .6, "#D8D2C4", STONE)
    g.box(0, 8.2, .6, 10, 9, 3.6, "#FFFFFF", WALL, "bt")
    for z, w, h, t in ((4.2, 12.5, 1.5, 7.2), (6.2, 7.6, 1.4, 4.0), (8.0, 4.3, 2.4, .02)):
        g.box(0, 7.8, z - .5, t + .2 if False else w - 2.2, w - 2.8, .55, "#EFE6D2", WALL, "bt")
        g.frustum(0, 7.8, z, w, w - .6, t, max(.02, t - .4), h, "#7E3A22", TILE)
    g.lathe(0, 7.8, [(10.3, .22), (10.6, .30), (10.9, .12), (11.3, .16), (11.9, .001)], "#D9A32B", METAL, 8)
    for x in (-3.2, 0, 3.2):
        g.door(x, 1.5, 2.6, 3.7, "#3F6B57", "#D9A32B", .6)
    for x in (-5.4, -1.8, 1.8, 5.4):
        g.lathe(x, 2.5, [(.6, .22), (.9, .16), (3.7, .14), (3.9, .24)], "#F2EBDD", PLAIN, 8)
    g.box(0, 2.6, 3.9, 12, 2.6, .18, "#7E3A22", WOOD)
    for x in (-3.6, 0, 3.6):
        g.ball(x, 2.9, 3.6, .14, "#EAFBE6", GLOW, 8, 5)
    # minaret
    g.lathe(5.6, 12.0, [(0, .9), (9, .75), (9.1, 1.2), (9.5, 1.2), (9.6, .7), (11.6, .7), (11.7, 1.0), (12.3, .9), (13.0, .5), (13.5, .001)], "#EFE6D2", WALL, 10)
    g.ball(5.6, 12.0, 13.8, .22, "#D9A32B", METAL, 8, 5)
    for a in range(4):
        g.lathe(5.6 + .75 * math.cos(a * 1.57), 12 + .75 * math.sin(a * 1.57), [(10.4, .08), (10.45, .20), (10.9, .22)], "#8B9097", METAL, 7)


@asset(22, 18, kind="hotel", tall=1)
def hotel(g):
    H, W, D = 30, 20, 14
    g.box(0, 9, 0, W, D + 2, 4.5, "#E9DFC9", STONE, "bt")
    g.box(0, 9.6, 4.5, W - 2, D - 1, H - 4.5, "#FFFFFF", WALL, "bt")
    g.box(0, 9, 4.5, W + .6, D + 2.6, .35, "#EFE6D2", PLAIN)
    g.box(0, .96, .3, W - 3, .05, 3.6, "#FFE7B8", GLOW, "sb")
    for i in range(8):
        g.box(-8.4 + 2.4 * i, .85, 0, .3, .3, 4.4, "#6E5A3A", WOOD, "sb")
    for f in range(8):
        z = 5.4 + f * 3.0
        for i in range(6):
            x = -7.4 + i * 2.96
            g.window(x, z + .4, 1.7, 1.7, 3.1, frame="#D8D2C4", bars=1)
            g.box(x, 2.8, z + .1, 2.1, .7, .12, "#D8D2C4", PLAIN)
            g.window(x, z + .4, 1.7, 1.7, 3.6, frame="#D8D2C4", bars=0) if False else None
        for y in (6, 9.5, 13):
            for s in (-1, 1):
                g.face([(s * 9.02, y - s * .8, z + .4), (s * 9.02, y + s * .8, z + .4), (s * 9.02, y + s * .8, z + 2.0), (s * 9.02, y - s * .8, z + 2.0)], "#FFFFFF", WINDOW)
    for x in (-9.1, 0, 9.1):
        g.box(x, 2.9, 4.8, .5, .6, H - 4.6, "#8A5A34", WOOD, "b")
    g.box(0, 9.6, H, W - 1.6, D - .6, .6, "#6E5A3A", PLAIN)
    g.hip(0, 9.6, H + .6, 10, 7, 3.2, "#7E3A22", .8)
    g.box(0, 2.6, H - 1.6, 9, .3, 1.6, "#2A2D31", PLAIN)
    g.sign(0, 2.43, H - .8, 8.8, 1.5, "hotel")
    g.box(0, -.6, 3.4, 8, 3.2, .35, "#6E5A3A", WOOD)
    for x in (-3.6, 3.6):
        g.box(x, -1.9, 0, .4, .4, 3.4, "#6E5A3A", WOOD)


@asset(30, 20, kind="sekolah")
def sekolah(g):
    for x in (-10, 0, 10):
        for z in (0, 3.3):
            g.box(x, 12, z, 10, 8, 3.3, "#FFFFFF", WALL, "bt")
            g.door(x - 3.4, 1.1, 2.2, 8.0, "#3F6B8A", z=z + .05)
            for dx in (-.9, 1.4, 3.7):
                g.window(x + dx, z + 1.0, 1.7, 1.4, 8.0)
    g.box(0, 7.0, 3.2, 30, 2.0, .16, "#D8D2C4", PLAIN)
    g.box(0, 6.1, 4.2, 30, .06, .06, "#3B3E44", METAL)
    for i in range(11):
        g.box(-15 + 3 * i, 6.1, 0, .22, .22, 6.6, "#EFE6D2", PLAIN, "tb")
    g.hip(0, 11.2, 6.6, 30, 10, 3.0)
    g.box(0, 3.0, 0, 6, 1.0, .12, "#8B8378", STONE)
    g.rod((8, 2.5, 0), (8, 2.5, 7.5), .05, "#E6E6E0", 6, METAL)
    g.face([(8, 2.5, 7.4), (9.6, 2.5, 7.4), (9.6, 2.5, 6.9), (8, 2.5, 6.9)][::-1], "#D63A2E", CLOTH)
    g.face([(8, 2.5, 6.9), (9.6, 2.5, 6.9), (9.6, 2.5, 6.4), (8, 2.5, 6.4)][::-1], "#F6F3EA", CLOTH)
    g.fence(-15, 15, .1, 1.5, "#3F6B8A", gap=0)
    g.box(0, .1, 3.0, 5.5, .3, .9, "#3F6B8A", PLAIN)
    g.sign(0, -.06, 3.45, 5.3, .8, "sekolah")
    for x in (-2.6, 2.6):
        g.box(x, .1, 0, .5, .5, 3.9, "#EFE6D2", WALL)


# ============================================================= landmarks
WHITE, GOLD = "#F4F0E6", "#D9A32B"


@asset(6, 6, kind="landmark")
def tugu(g):
    for z, w, h in ((0, 6.0, .35), (.35, 4.9, .35), (.7, 3.9, .3)):
        g.box(0, 0, z, w, w, h, "#D8D2C4", STONE)
    g.frustum(0, 0, 1.0, 2.9, 2.9, 2.8, 2.8, 2.6, WHITE, PLAIN)
    for k in range(4):  # inscription panels
        c, s = math.cos(k * math.pi / 2), math.sin(k * math.pi / 2)
        p = [(-.85, -1.47, 1.5), (.85, -1.47, 1.5), (.85, -1.44, 3.1), (-.85, -1.44, 3.1)]
        g.face([(x * c - y * s, x * s + y * c, z) for x, y, z in p], "#8E9AA0", STONE)
        p = [(-.45, -1.24, 4.5), (.45, -1.24, 4.5), (.45, -1.20, 5.6), (-.45, -1.20, 5.6)]
        g.face([(x * c - y * s, x * s + y * c, z) for x, y, z in p], GOLD, METAL)
    g.box(0, 0, 3.6, 3.3, 3.3, .18, GOLD, METAL)
    g.box(0, 0, 3.78, 3.0, 3.0, .22, WHITE)
    g.frustum(0, 0, 4.0, 2.45, 2.45, 2.3, 2.3, 2.1, WHITE)
    g.box(0, 0, 6.1, 2.8, 2.8, .16, GOLD, METAL)
    g.box(0, 0, 6.26, 2.4, 2.4, .2, WHITE)
    g.frustum(0, 0, 6.46, 1.7, 1.7, 1.05, 1.05, 6.4, WHITE)
    for z in (7.4, 9.2, 11.0):
        g.box(0, 0, z, 1.75 - (z - 6.4) * .1, 1.75 - (z - 6.4) * .1, .09, GOLD, METAL)
    g.box(0, 0, 12.86, 1.5, 1.5, .16, GOLD, METAL)
    g.lathe(0, 0, [(13.02, .62), (13.3, .66), (13.9, .52), (14.5, .34), (15.0, .16), (15.4, .001)], GOLD, METAL, 12)
    for i in range(16):  # twisted flutes on the finial
        a = i / 16 * 6.28
        g.path([(.66 * math.cos(a + f * 1.5) * (1 - f * .85), .66 * math.sin(a + f * 1.5) * (1 - f * .85), 13.1 + 2.1 * f) for f in (0, .33, .66, 1)], .035, "#B9861C", 3, METAL)
    for a in range(4):
        x, y = 3.9 * math.cos(a * 1.57 + .785), 3.9 * math.sin(a * 1.57 + .785)
        g.box(x, y, 0, .4, .4, .25, "#3B3E44")
        g.box(x, y, .25, .3, .3, .06, "#FFE7B8", GLOW)


@asset(70, 22, kind="landmark")
def stasiun(g):
    g.box(0, 11, 0, 68, 14, 7, WHITE, WALL, "bt")
    g.gable(0, 11, 7, 68, 14, 4.2, "#7E3A22", .8)
    g.box(0, 9, 0, 16, 14, 11, WHITE, WALL, "bt")
    g.box(0, 1.9, 9.6, 17, .5, .5, "#EFE6D2")
    g.box(0, 9, 11, 16.8, 14.8, .4, "#EFE6D2", PLAIN)
    for x in (-5, 0, 5):
        g.box(x, 1.95, 0, 3.2, .06, 4.4, "#FFE7B8", GLOW, "sb")
        g.box(x, 1.9, 4.6, 3.4, .16, .22, "#8A5A34", WOOD)
        g.window(x, 5.6, 2.8, 2.4, 2.0, bars=3)
    for s in (-1, 1):
        for i in range(8):
            x = s * (11.5 + 3.1 * i)
            g.window(x, 1.4, 1.5, 3.0, 4.0, shutter="#6B4226")
        g.box(s * 21, 2.4, 4.8, 25, 3.4, .22, "#7E3A22", SHUTTER)
        for i in range(7):
            g.lathe(s * (10 + 3.8 * i), 1.0, [(0, .16), (4.8, .12)], "#EFE6D2", PLAIN, 7)
    g.box(0, 1.6, 8.35, 12, .25, 1.2, "#2A4A6B")
    g.sign(0, 1.46, 8.95, 11.6, 1.1, "stasiun")
    g.lathe_y(0, 1.9, 10.6, .0001, WHITE)


@asset(60, 14, kind="landmark")
def vredeburg(g):
    """Fort gate with moat wall."""
    for s in (-1, 1):
        g.box(s * 19, 6, 0, 24, 3, 4.6, "#E9E2D0", WALL, "b")
        g.box(s * 19, 6, 4.6, 24.4, 3.4, .35, "#D8D2C4")
        for i in range(10):
            g.box(s * (8.4 + 2.4 * i), 4.6, 4.95, 1.2, .5, .7, "#E9E2D0", WALL)
        g.box(s * 19, 2.2, .02, 24, 4, .04, "#2B4A55", WATER)
        g.box(s * 19, .1, 0, 24, .2, .6, "#D8D2C4", STONE)
        g.lathe(s * 30, 5.5, [(0, 2.3), (4.8, 2.0), (4.9, 2.4), (5.4, 2.4), (5.5, 2.0), (7.0, .001)], "#E9E2D0", WALL, 10)
    g.box(0, 6.5, 0, 13, 8, 7.0, WHITE, WALL, "b")
    g.box(0, 2.46, 0, 4.2, .1, 4.6, "#3A2A1C", WOOD, "sb")
    g.box(0, 2.40, 4.6, 4.8, .2, .4, "#D8D2C4")
    for x in (-5.2, -3.1, 3.1, 5.2):
        g.lathe(x, 1.9, [(0, .55), (.4, .55), (.5, .42), (5.4, .36), (5.8, .55)], WHITE, PLAIN, 10)
    g.box(0, 2.2, 5.8, 12.6, 1.6, .7, WHITE)
    g.face([(-6.6, 1.4, 6.5), (6.6, 1.4, 6.5), (0, 1.4, 9.4)], WHITE, WALL)
    g.face([(-6.8, 1.2, 6.5), (0, 1.2, 9.6), (0, 10.6, 9.6), (-6.8, 10.6, 6.5)][::-1], "#8A4028", TILE)
    g.face([(6.8, 1.2, 6.5), (6.8, 10.6, 6.5), (0, 10.6, 9.6), (0, 1.2, 9.6)][::-1][::-1], "#8A4028", TILE)
    g.sign(0, 1.34, 6.15, 9.5, .6, "vredeburg")
    for x in (-2.8, 2.8):
        g.ball(x, 1.6, 3.6, .22, "#FFE7B8", GLOW, 8, 5)


@asset(24, 24, kind="landmark")
def bni(g):
    """Art-deco corner building at Titik Nol."""
    g.box(0, 12, 0, 22, 20, 11, "#F1E9D4", WALL, "bt")
    g.box(0, 12, 11, 23, 21, .7, "#E3D8BC")
    g.hip(0, 12, 11.7, 19, 17, 4, "#8A4028", .3)
    for f in range(3):
        z = .8 + 3.5 * f
        for i in range(7):
            x = -9 + 3 * i
            g.window(x, z, 1.7, 2.2, 2.0, bars=2)
            for s in (-1, 1):
                y = 4 + 2.7 * i
                g.face([(s * 11.02, y - s * .85, z), (s * 11.02, y + s * .85, z), (s * 11.02, y + s * .85, z + 2.2), (s * 11.02, y - s * .85, z + 2.2)], "#FFFFFF", WINDOW)
        g.box(0, 1.85, z + 2.45, 21.6, .5, .14, "#E3D8BC", PLAIN)
    for i in range(8):
        g.box(-10.5 + 3 * i, 1.75, 0, .5, .5, 11, "#E3D8BC", PLAIN, "b")
    g.box(0, 1.4, 11.7, 7, 1.4, 2.6, "#F1E9D4", WALL)
    g.sign(0, .67, 13.0, 6.4, 1.6, "nol")


@asset(40, 20, kind="landmark")
def kantorpos(g):
    g.box(0, 11, 0, 38, 16, 9, "#F4EEDC", WALL, "bt")
    g.hip(0, 11, 9, 38, 16, 5, "#8A4028", .7)
    g.box(0, 3, 0, 9, 3, 11.4, "#F4EEDC", WALL, "b")
    g.box(0, 3, 11.4, 9.8, 3.8, .4, "#E3D8BC")
    for f in (0, 1):
        for i in range(12):
            x = (-17.4 + 2.4 * i) if i < 6 else (5.4 + 2.4 * (i - 6))
            g.window(x, 1.0 + 4.3 * f, 1.3, 2.5, 3.0, bars=1)
    for x in (-2.7, 0, 2.7):
        g.door(x, 1.8, 3.4, 1.5, "#5C3A20")
        g.window(x, 5.2, 1.6, 3.0, 1.5, bars=1)
    g.box(0, 1.2, 9.0, 8.4, .3, 1.2, "#D8641B")
    g.sign(0, 1.03, 9.6, 8.2, 1.1, "pos")
    g.box(0, .2, 0, 12, 2.4, .3, "#D8D2C4", STONE)


@asset(46, 26, kind="landmark")
def beringharjo(g):
    g.box(0, 14, 0, 44, 22, 8.5, "#F1E9D4", WALL, "bt")
    g.gable(0, 14, 8.5, 44, 22, 5, "#8A4028", .6)
    g.box(0, 2.4, 0, 14, 2.4, 12, "#F1E9D4", WALL, "b")
    for i, w in enumerate((11, 8, 5)):
        g.box(0, 2.4, 12 + i * .9, w, 2.0, .9, "#F1E9D4", WALL)
    g.box(0, 1.16, 0, 9, .1, 5.2, "#FFDFA6", GLOW, "sb")
    for x in (-3, 0, 3):
        g.box(x, 1.0, 0, .5, .4, 5.4, "#E3D8BC")
    g.sign(0, 1.12, 9.6, 12, 1.5, "beringharjo")
    for s in (-1, 1):
        for i in range(5):
            x = s * (9 + 3 * i)
            g.box(x, 2.96, 0, 2.5, .06, 3.0, random.choice(("#7C8791", "#8E6A4A")), SHUTTER, "sb")
            g.window(x, 4.6, 1.7, 2.0, 3.0, bars=2)
            c = random.choice(("#D63A2E", "#2C6FC9", "#E8A92C", "#3E8E5A"))
            g.face([(x - 1.4, .8, 2.7), (x + 1.4, .8, 2.7), (x + 1.4, 3, 3.4), (x - 1.4, 3, 3.4)], c, CLOTH)
            g.face([(x - 1.4, 3, 3.36), (x + 1.4, 3, 3.36), (x + 1.4, .8, 2.66), (x - 1.4, .8, 2.66)], c, CLOTH)


@asset(48, 34, kind="landmark")
def pagelaran(g):
    """Kraton front pavilion: a wide open hall on many columns."""
    g.box(0, 17, 0, 46, 32, .9, "#8B8378", STONE)
    for i in range(3):
        g.box(0, .8 - .4 * i, 0, 12, .5, .75 - .25 * i, "#8B8378", STONE)
    for i in range(10):
        for j in range(5):
            x, y = -20.7 + 4.6 * i, 3.5 + 6.6 * j
            g.lathe(x, y, [(.9, .34), (1.2, .34), (1.3, .20), (5.2, .17), (5.4, .30)], "#1F6B57", PLAIN, 7)
            g.box(x, y, 5.4, .8, .8, .2, GOLD, METAL)
    g.box(0, 17, 5.5, 46, 32, .35, "#5A3A28", WOOD)
    g.frustum(0, 17, 5.85, 48, 34, 30, 18, 2.8, "#7E3A22", TILE)
    g.box(0, 17, 8.6, 29, 17, .7, "#EFE6D2", WALL, "bt")
    g.frustum(0, 17, 9.2, 31, 19, 14, 1.0, 4.6, "#7E3A22", TILE)
    g.rod((-7, 17, 13.9), (7, 17, 13.9), .25, GOLD, 6, METAL)
    for x in (-7, 0, 7):
        g.lathe(x, 17, [(13.8, .3), (14.4, .42), (15, .12), (15.6, .001)], GOLD, METAL, 8)
    g.box(0, .9, 5.0, 46.4, .2, .9, "#1F6B57", WOOD)
    for i in range(23):
        g.box(-22 + 2 * i, .78, 5.15, .9, .05, .55, GOLD, METAL, "s")
    g.sign(0, .76, 6.4, 0.01, 0.01, "none") if False else None
    for i in range(4):
        g.ball(-13.8 + 9.2 * i, 6.8, 5.0, .28, "#FFE7B8", GLOW, 8, 5)


@asset(16, 8, kind="landmark")
def regol(g):
    """Kraton gate (regol) with wing walls."""
    for s in (-1, 1):
        g.box(s * 5.6, 4, 0, 4.2, 5, 5.6, WHITE, WALL, "b")
        g.box(s * 5.6, 4, 5.6, 4.6, 5.4, .3, "#1F6B57", WOOD)
        g.box(s * 5.6, 1.44, 1.2, 1.8, .1, 2.6, GOLD, METAL)
        g.box(s * 5.6, 1.38, 1.4, 1.4, .08, 2.2, "#B8322A")
    g.box(0, 4, 5.0, 15.4, 5.6, .7, "#1F6B57", WOOD)
    g.frustum(0, 4, 5.7, 17, 7.4, 9, 2.2, 1.6, "#7E3A22", TILE)
    g.frustum(0, 4, 7.3, 9, 2.2, 5.6, .05, 1.9, "#7E3A22", TILE)
    g.lathe(0, 4, [(9.1, .25), (9.6, .34), (10.0, .1), (10.5, .001)], GOLD, METAL, 8)
    for i in range(13):
        g.box(-6.6 + 1.1 * i, 1.16, 5.15, .5, .05, .4, GOLD, METAL, "s")


@asset(20, 14, kind="landmark")
def plengkung(g):
    """Plengkung Gading: the white arched gate in the kraton wall."""
    for s in (-1, 1):
        g.box(s * 6.6, 0, 0, 6.2, 9, 7.4, WHITE, WALL, "b")
        g.box(s * 8.6, -5.4, 0, 2.2, 2.2, 5.2, WHITE, WALL, "b")
        g.box(s * 8.6, -5.4, 5.2, 2.5, 2.5, .25, "#D8D2C4")
        g.box(s * 6.6, -4.56, 1.2, 3.0, .12, 3.4, "#E3D8BC")
    n = 10
    for y, k in ((-4.5, 1), (4.5, -1)):  # arch faces
        for i in range(n):
            a, b = math.pi * i / n, math.pi * (i + 1) / n
            p = [(3.5 * math.cos(a), y, 4.0 + 2.6 * math.sin(a)), (3.5 * math.cos(a), y, 7.4), (3.5 * math.cos(b), y, 7.4), (3.5 * math.cos(b), y, 4.0 + 2.6 * math.sin(b))]
            g.face(p if k < 0 else p[::-1], WHITE, WALL)
    for i in range(n):
        a, b = math.pi * i / n, math.pi * (i + 1) / n
        g.face([(3.5 * math.cos(b), -4.5, 4 + 2.6 * math.sin(b)), (3.5 * math.cos(b), 4.5, 4 + 2.6 * math.sin(b)), (3.5 * math.cos(a), 4.5, 4 + 2.6 * math.sin(a)), (3.5 * math.cos(a), -4.5, 4 + 2.6 * math.sin(a))][::-1], "#E9E2D0", WALL)
    g.box(0, 0, 7.4, 20, 9.6, .4, "#D8D2C4")
    for s in (-1, 1):
        for i in range(9):
            g.box(-8.8 + 2.2 * i, s * 4.4, 7.8, 1.3, .5, .9, WHITE, WALL)
    g.box(0, 0, 7.8, 5, 4, 2.0, WHITE, WALL, "b")
    g.hip(0, 0, 9.8, 5, 4, 1.8, "#7E3A22", .5)
    for x in (-3.9, 3.9):
        g.ball(x, -4.8, 4.2, .2, "#FFE7B8", GLOW, 7, 4)


@asset(18, 16, kind="landmark")
def krapyak(g):
    """Panggung Krapyak: the brick hunting stage at the south end of the axis."""
    for sx in (-1, 1):
        for sy in (-1, 1):
            g.box(sx * 6, sy * 5, 0, 5.6, 4.6, 10, "#A65A42", BRICK, "b")
    for y in (-6.8, 6.8):
        g.box(0, y, 4.2, 6.6, 1.0, 5.8, "#A65A42", BRICK)
    for x in (-8.3, 8.3):
        g.box(x, 0, 4.2, 1.0, 5.6, 5.8, "#A65A42", BRICK)
    g.box(0, 0, 9.2, 17.6, 14.6, .8, "#B8705A", BRICK)
    for i in range(8):
        for y in (-7.2, 7.2):
            g.box(-7.7 + 2.2 * i, y, 10, 1.2, .5, 1.0, "#A65A42", BRICK)
    for y in (-7.36, 7.36):
        for x in (-6, 6):
            g.box(x, y, 5.4, 1.5, .1, 2.4, "#3A2A1C", PLAIN)


@asset(60, 40, kind="landmark")
def balairung(g):
    """Campus hall: tall white columns under a broad joglo-like roof."""
    g.box(0, 22, 0, 58, 30, 1.2, "#D8D2C4", STONE)
    for i in range(4):
        g.box(0, 5.6 - .8 * i, 0, 24, .9, 1.0 - .25 * i, "#D8D2C4", STONE)
    g.box(0, 24, 1.2, 50, 22, 13, WHITE, WALL, "bt")
    for i in range(12):
        g.box(-26.4 + 4.8 * i, 9, 1.2, .9, .9, 13, WHITE)
        if i < 11:
            g.window(-24 + 4.8 * i, 2.6, 3.0, 4.2, 13, bars=2)
            g.window(-24 + 4.8 * i, 8.4, 3.0, 4.2, 13, bars=2)
    g.box(0, 22, 14.2, 60, 32, 1.2, "#EFE6D2")
    g.frustum(0, 22, 15.4, 58, 30, 36, 12, 3.4, "#7E3A22", TILE)
    g.frustum(0, 22, 18.8, 36, 12, 24, .1, 4.2, "#7E3A22", TILE)
    g.sign(0, 5.96, 14.8, 16, 1.0, "kampus")
    g.box(0, 6.02, 14.25, 17, .1, 1.1, "#2A4A6B")


@asset(90, 60, kind="landmark")
def stadion(g):
    n = 40
    for i in range(n):
        a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        P = lambda r, q, z: (r * 1.45 * math.cos(q), 30 + r * .96 * math.sin(q), z)
        g.face([P(30, a, 0), P(30, b, 0), P(30, b, 8), P(30, a, 8)], "#FFFFFF", WALL)
        for k in range(5):
            r0, z0 = 30 - k * 2, 8 - 1.5 * k
            g.face([P(r0, a, z0), P(r0, b, z0), P(r0 - 2, b, z0), P(r0 - 2, a, z0)], ("#C8372D", "#2C6FC9", "#E8A92C")[i // 4 % 3], PLAIN)
            g.face([P(r0 - 2, b, z0), P(r0 - 2, a, z0), P(r0 - 2, a, z0 - 1.5), P(r0 - 2, b, z0 - 1.5)][::-1], "#8B8378")
        if i % 2 == 0:
            g.box(*P(30.4, a, 0)[:2], 0, .6, .6, 9, "#D8D2C4")
    g.face([(26 * math.cos(2 * math.pi * i / 24), 30 + 17 * math.sin(2 * math.pi * i / 24), .06) for i in range(24)], "#3E7A35", GRASS)
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = sx * 38, 30 + sy * 26
            g.rod((x, y, 0), (x, y, 20), .35, "#8B9097", 6, METAL, .2)
            g.box(x, y, 20, 3.2, .5, 2.2, "#F6FBFF", GLOW)
    g.box(0, .6, 8, 16, .5, 1.8, "#2A2D31")
    g.sign(0, .32, 8.9, 15.4, 1.6, "stadion")


# ================================================================ nature
def crown(g, blobs, col, col2, rng):
    for x, y, z, r in blobs:
        n, m = 9, 6
        P = [[None] * n for _ in range(m + 1)]
        for i in range(m + 1):
            for j in range(n):
                a, b = 2 * math.pi * j / n, math.pi * i / m
                k = r * (1 + .22 * math.sin(3 * a + x * 5 + i) * math.sin(b) + rng.uniform(-.08, .08))
                P[i][j] = (x + k * math.sin(b) * math.cos(a), y + k * math.sin(b) * math.sin(a), z - k * .8 * math.cos(b))
        for i in range(m):
            for j in range(n):
                q = [P[i][j], P[i][(j + 1) % n], P[i + 1][(j + 1) % n], P[i + 1][j]]
                if i == 0:
                    q = q[1:]
                elif i == m - 1:
                    q = q[:3]
                g.face(q, col if i > m // 2 else col2, LEAF, smooth=False)


@asset(kind="pohon")
def pohon0(g):  # street tanjung/asem
    g.path([(0, 0, 0), (.05, .02, 1.4), (-.05, 0, 2.6)], .16, "#5B4432", 7, WOOD)
    for a in (0, 2.1, 4.2):
        g.rod((-.05, 0, 2.4), (.9 * math.cos(a), .9 * math.sin(a), 3.7), .08, "#5B4432", 5, WOOD, .04)
    crown(g, [(0, 0, 4.6, 1.5), (1.0, .3, 4.0, 1.1), (-.8, .8, 4.1, 1.15), (-.3, -1.0, 4.0, 1.1)], "#4F8A3A", "#36602B", random)


REG_RAW2 = {"pohon0": pohon0}


@asset(kind="pohon")
def pohon1(g):  # palm
    pts = [(0, 0, 0), (.1, 0, 2.2), (.25, 0, 4.4), (.5, 0, 6.6)]
    for (a, b), r in zip(zip(pts, pts[1:]), (.19, .16, .14)):
        g.rod(a, b, r, "#7B6650", 7, WOOD, r - .03)
    for i in range(11):
        a = 2 * math.pi * i / 11
        c, s = math.cos(a), math.sin(a)
        q = [(.5 + c * r, s * r, z) for r, z in ((0, 6.6), (.9, 7.15), (1.8, 6.95), (2.6, 6.1))]
        for k in range(3):
            for sd in (-1, 1):
                w0, w1 = (.05, .38, .34, .04)[k], (.05, .38, .34, .04)[k + 1]
                p = [q[k], q[k + 1], (q[k + 1][0] - s * w1 * sd, q[k + 1][1] + c * w1 * sd, q[k + 1][2] - .16), (q[k][0] - s * w0 * sd, q[k][1] + c * w0 * sd, q[k][2] - .16)]
                g.face(p, "#5A9440", LEAF)
                g.face(p[::-1], "#3E6E30", LEAF)
    for a in (0, 2, 4):
        g.ball(.5 + .2 * math.cos(a), .2 * math.sin(a), 6.4, .15, "#7A8A3A", PLAIN, 6, 4)


@asset(kind="pohon")
def pohon2(g):  # banana clump
    for bx, by, h in ((0, 0, 2.2), (.6, .3, 1.7), (-.5, .4, 1.4)):
        g.rod((bx, by, 0), (bx, by, h), .12, "#8FA05A", 6, PLAIN, .08)
        for i in range(6):
            a = i * 1.05 + bx * 3
            c, s = math.cos(a), math.sin(a)
            q = [(bx + c * r, by + s * r, z) for r, z in ((0, h), (.6, h + .75), (1.2, h + .7), (1.7, h + .1))]
            for k in range(3):
                w0, w1 = (.06, .30, .28, .05)[k], (.06, .30, .28, .05)[k + 1]
                for sd in (-1, 1):
                    p = [q[k], q[k + 1], (q[k + 1][0] - s * w1 * sd, q[k + 1][1] + c * w1 * sd, q[k + 1][2] - .06), (q[k][0] - s * w0 * sd, q[k][1] + c * w0 * sd, q[k][2] - .06)]
                    g.face(p, "#7DB548", LEAF)
                    g.face(p[::-1], "#5A8E36", LEAF)


@asset(kind="landmark")
def beringin(g):  # royal banyan inside its square fence
    for i in range(9):
        a = i * .7
        g.rod((1.1 * math.cos(a), 1.1 * math.sin(a), 0), (.35 * math.cos(a), .35 * math.sin(a), 4.0), .38, "#5B4432", 6, WOOD, .3)
        g.rod((2.8 * math.cos(a), 2.8 * math.sin(a), 1.2), (2.6 * math.cos(a), 2.6 * math.sin(a), 5.5), .05, "#6B533E", 4, WOOD)
    crown(g, [(0, 0, 8.4, 4.0)] + [(3.2 * math.cos(i * 1.05), 3.2 * math.sin(i * 1.05), 6.6 + .4 * (i % 2), 2.7) for i in range(6)], "#477D35", "#2F5526", random)
    for s in (-1, 1):
        for k in range(12):
            for x, y in ((-4.8 + .873 * k, s * 4.8), (s * 4.8, -4.8 + .873 * k)):
                g.box(x, y, 0, .22, .22, 1.3, WHITE)
        g.box(0, s * 4.8, .95, 9.8, .16, .2, WHITE)
        g.box(s * 4.8, 0, .95, .16, 9.8, .2, WHITE)


@asset(kind="pohon")
def semak(g):
    crown(g, [(0, 0, .35, .55), (.6, .1, .3, .42), (-.55, .05, .3, .45)], "#4F8A3A", "#36602B", random)


# ====================================================== street furniture
@asset(kind="lampu")
def lampu_malioboro(g):
    c = "#1E5A3C"
    g.lathe(0, 0, [(0, .24), (.3, .22), (.4, .12), (.9, .10), (1.0, .14), (1.1, .08), (3.3, .06), (3.4, .11), (3.5, .06), (3.7, .05)], c, METAL, 8)
    for s in (-1, 1):
        g.path([(0, 0, 3.1), (s * .3, 0, 3.4), (s * .6, 0, 3.35), (s * .62, 0, 3.15)], .035, c, 5, METAL)
        g.path([(0, 0, 2.7), (s * .25, 0, 2.95), (s * .42, 0, 3.3)], .02, GOLD, 4, METAL)
        g.ball(s * .62, 0, 2.95, .19, "#FFDC9A", GLOW, 9, 6)
        g.lathe(s * .62, 0, [(3.10, .16), (3.18, .08), (3.24, .001)], GOLD, METAL, 8)
    g.ball(0, 0, 3.92, .23, "#FFDC9A", GLOW, 9, 6)
    g.lathe(0, 0, [(4.10, .18), (4.2, .09), (4.4, .03), (4.5, .001)], GOLD, METAL, 8)


@asset(kind="lampu")
def lampu_jalan(g):
    g.lathe(0, 0, [(0, .20), (.5, .14), (.55, .09), (7.6, .06)], "#7C858D", METAL, 7)
    g.path([(0, 0, 7.5), (0, -.6, 8.0), (0, -1.9, 8.15)], .05, "#7C858D", 5, METAL)
    g.box(0, -2.2, 8.02, .34, .8, .14, "#5B636B", METAL)
    g.box(0, -2.2, 7.98, .26, .66, .05, "#FFD08A", GLOW)


@asset(kind="tiang")
def tiang_listrik(g):
    g.lathe(0, 0, [(0, .17), (8.6, .10)], "#8E8A82", STONE, 7)
    for z in (8.2, 7.5):
        g.box(0, 0, z, 2.0, .10, .12, "#5B4432", WOOD)
        for x in (-.85, -.4, .4, .85):
            g.lathe(x, 0, [(z + .12, .05), (z + .2, .07), (z + .28, .04)], "#E6E6E0", PLAIN, 6)
    g.lathe(.36, .02, [(6.0, .26), (6.05, .28), (6.9, .28), (6.95, .2), (7.0, .001)], "#8B9097", METAL, 9)
    g.box(0, -.16, 1.6, .34, .14, .5, "#8B9097", METAL)
    random.seed(3)
    for i in range(5):  # stapled flyers
        a = random.uniform(-.5, .5)
        g.box(a * .2, -.17, 1.0 + .28 * i, .18, .02, .24, random.choice(("#F6F3EA", "#F5C531", "#B8322A")))
    for i in range(3):  # coil of spare cable
        g.path([(.3 * math.cos(a), -.18, 5.2 + .3 * math.sin(a) + .03 * i) for a in (k * .785 for k in range(9))], .02, "#17181A", 3)


@asset(kind="apill")
def lampu_merah(g):
    g.lathe(0, 0, [(0, .16), (.4, .10), (5.6, .08)], "#F2C230", METAL, 7)
    g.path([(0, 0, 5.4), (0, -1.2, 5.75), (0, -3.6, 5.8)], .06, "#F2C230", 5, METAL)
    for y, z, r in ((0, 3.1, .2), (-3.5, 4.7, .24)):
        g.box(0, y, z, .42, .3, 1.15, "#17181A", PLAIN)
        for k, c in enumerate(("#38E07A", "#5A4A14", "#4A1414")):
            for s in (-1, 1):
                q = [(r * .62 * math.cos(t * .785), s * .16, z + .2 + .37 * k + r * .62 * math.sin(t * .785)) for t in range(8)]
                g.face([(x, y + yy, zz) for x, yy, zz in (q if s < 0 else q[::-1])], c, GLOW if k == 0 else PLAIN)


@asset(kind="kaki")
def angkringan(g):
    w, t = "#8A4B22", "#E8641B"
    g.box(0, 0, .35, 1.9, .8, .55, w, WOOD)
    g.box(0, 0, .9, 2.2, 1.1, .06, "#B06A34", WOOD)
    for sx in (-1, 1):
        for sy in (-1, 1):
            g.rod((sx * .95, sy * .42, 0), (sx * .95, sy * .42, 2.0), .03, w, 5, WOOD)
    for s in (-1, 1):
        p = [(-1.35, s * 1.35, 1.75), (1.35, s * 1.35, 1.75), (1.35, 0, 2.25), (-1.35, 0, 2.25)]
        g.face(p if s < 0 else p[::-1], t, CLOTH)
        g.face(p[::-1] if s < 0 else p, "#B84E14", CLOTH)
        g.box(0, s * 1.2, .42, 2.0, .28, .05, w, WOOD)
        for x in (-.85, .85):
            g.box(x, s * 1.2, 0, .06, .24, .42, w, WOOD)
    for i in range(3):  # kettles on the brazier
        g.lathe(-.65 + .32 * i, .15, [(.96, .10), (1.05, .14), (1.15, .13), (1.2, .06), (1.24, .001)], "#AEB4BA", METAL, 8)
    for i in range(12):
        g.box(.15 + .15 * (i % 6), -.25 + .2 * (i // 6), .96, .11, .13, .06, random.choice(("#C99A5A", "#8FA05A", "#F2EBDD", "#7A4A22")))
    g.ball(0, 0, 1.85, .08, "#FFE0A0", GLOW, 7, 5)
    g.box(0, -1.34, 1.52, 2.6, .02, .24, "#F6F3EA", CLOTH)
    g.box(0, 1.34, 1.52, 2.6, .02, .24, "#F6F3EA", CLOTH)
    g.sign(0, -1.36, 1.64, 1.6, .22, "angkringan")
    for x, y, c in ((-.6, -1.2, "#2C6FC9"), (.5, -1.2, "#7A4FA0"), (.1, 1.2, "#3E8E5A")):
        person(g, x, y, c, sit=True, face=1 if y < 0 else -1)
    person(g, 0, .55, "#F2EBDD", face=-1)


def person(g, x, y, shirt="#2C6FC9", pants="#2A2D31", skin="#B97A50", sit=False, face=1, hair="#1C1614", arm=0, z=0):
    """Low-poly pedestrian. face=1 looks +Y."""
    f = face
    if sit:
        g.box(x - .09, y + f * .2, z + .42, .13, .42, .14, pants, CLOTH)
        g.box(x + .09, y + f * .2, z + .42, .13, .42, .14, pants, CLOTH)
        for s in (-.09, .09):
            g.box(x + s, y + f * .38, z, .11, .12, .44, pants, CLOTH)
            g.box(x + s, y + f * .44, z, .11, .22, .07, "#17181A")
        b = z + .45
    else:
        for s, k in ((-.09, .05), (.09, -.05)):
            g.box(x + s, y + k, z, .13, .15, .78, pants, CLOTH)
            g.box(x + s, y + k + f * .05, z, .12, .26, .07, "#17181A")
        b = z + .75
    g.frustum(x, y, b, .32, .20, .40, .23, .48, shirt, CLOTH)
    g.frustum(x, y, b + .48, .40, .23, .16, .14, .07, shirt, CLOTH, True)
    for s in (-1, 1):
        g.rod((x + s * .23, y, b + .46), (x + s * .27, y + f * (.10 + arm * .1), b + .20), .055, shirt, 5, CLOTH)
        g.rod((x + s * .27, y + f * (.10 + arm * .1), b + .20), (x + s * .20, y + f * .24, b + (.12 if sit else .02)), .045, skin, 5)
    g.ball(x, y, b + .72, .155, skin, PLAIN, 8, 6, 1.12)
    g.ball(x, y - f * .025, b + .765, .162, hair, PLAIN, 8, 5, .95)


for i, (s, p, h) in enumerate((("#B8322A", "#2A3A55", "#1C1614"), ("#E8A92C", "#3B3E44", "#2A1A12"), ("#3E8E5A", "#6E5A3A", "#1C1614"), ("#F2EBDD", "#7A4FA0", "#7A4FA0"))):
    def _p(g, s=s, p=p, h=h):
        person(g, 0, 0, s, p, hair=h)
        if h == "#7A4FA0":  # hijab
            g.lathe(0, 0, [(1.10, .22), (1.25, .20), (1.35, .17)], h, CLOTH, 8)
    _p.__name__ = f"orang{i}"
    asset(kind="orang")(_p)


@asset(kind="kaki")
def lesehan(g):
    """Pecel lele tent with its painted banner."""
    g.box(0, 0, 0, 5.4, 3.4, .04, "#8A5A34", CLOTH)
    for sx in (-1, 1):
        for sy in (-1, 1):
            g.rod((sx * 2.8, sy * 1.7, 0), (sx * 2.8, sy * 1.7, 2.3), .035, "#8B9097", 5, METAL)
    for s in (-1, 1):
        p = [(-3.0, s * 1.9, 2.2), (3.0, s * 1.9, 2.2), (3.0, 0, 2.7), (-3.0, 0, 2.7)]
        g.face(p if s < 0 else p[::-1], "#2C6FC9", CLOTH)
        g.face(p[::-1] if s < 0 else p, "#1F4E9A", CLOTH)
    for y, k in ((-1.8, -1), (1.8, 1)):
        q = [(-2.8, y, .95), (2.8, y, .95), (2.8, y, 1.95), (-2.8, y, 1.95)]
        g.face(q, "#F6F3EA", CLOTH)
        g.face(q[::-1], "#F6F3EA", CLOTH)
    g.sign(0, -1.83, 1.45, 5.5, .96, "lele")
    for x in (-1.5, .2, 1.7):
        g.box(x, .3, .04, 1.1, .7, .32, "#B06A34", WOOD)
        for k in range(3):
            g.lathe(x - .3 + .3 * k, .3, [(.36, .06), (.42, .10)], "#F2EBDD", PLAIN, 7)
    g.ball(0, 0, 2.3, .10, "#EAF4FF", GLOW, 7, 5)
    g.box(-2.2, -1.2, 0, .9, .6, .85, "#8B9097", METAL)
    g.lathe(-2.2, -1.2, [(.85, .16), (1.0, .28), (1.02, .26)], "#2A2D31", METAL, 9)
    person(g, -1.5, 1.05, "#E8A92C", sit=True, face=-1, z=-.35)
    person(g, 1.6, 1.05, "#7A4FA0", sit=True, face=-1, z=-.35)
    person(g, -2.2, -.55, "#B8322A", face=-1)


@asset(kind="motorp")
def motor_parkir(g):
    c = "#FFFFFF"
    for y in (-.62, .58):
        for s in (-1, 1):
            g.face([(s * .05, y + .27 * math.cos(i * .628), .27 + .27 * math.sin(i * .628)) for i in range(10)][::-s], "#17181A")
        for i in range(10):
            a, b = i * .628, (i + 1) * .628
            g.face([(-.05, y + .27 * math.cos(a), .27 + .27 * math.sin(a)), (.05, y + .27 * math.cos(a), .27 + .27 * math.sin(a)), (.05, y + .27 * math.cos(b), .27 + .27 * math.sin(b)), (-.05, y + .27 * math.cos(b), .27 + .27 * math.sin(b))], "#17181A")
        g.lathe_y(0, y, .27, .001, "#8B9097")
    g.frustum(0, .30, .42, .26, .95, .16, .80, .22, c, WALL)
    g.box(0, .18, .64, .24, .75, .10, "#17181A", PLAIN)
    g.frustum(0, -.36, .32, .34, .10, .20, .10, .55, c, WALL)
    g.box(0, -.10, .28, .30, .45, .06, "#3B3E44")
    g.box(0, -.42, .86, .18, .16, .16, c, WALL)
    g.rod((-.30, -.33, .97), (.30, -.33, .97), .015, "#3B3E44", 4, METAL)
    g.box(0, -.52, .90, .12, .03, .08, "#E6EEF2", METAL)
    g.box(0, .80, .58, .14, .04, .06, "#B8322A")
    for s in (-1, 1):
        g.rod((s * .22, -.36, .97), (s * .30, -.42, 1.12), .008, "#17181A", 3)
        g.ball(s * .31, -.42, 1.15, .05, "#3B3E44", METAL, 6, 4)
        g.rod((s * .06, -.42, .72), (s * .06, -.62, .27), .02, "#8B9097", 4, METAL)
    g.rod((-.14, .15, .25), (-.16, .75, .34), .045, "#8B9097", 6, METAL)


def rider(g, jacket, helm, box=None):
    motor_parkir.__wrapped__(g) if hasattr(motor_parkir, "__wrapped__") else REG_RAW["motor_parkir"](g)
    for s in (-1, 1):
        g.rod((s * .10, .20, .78), (s * .16, -.15, .72), .075, "#2A3A55", 6, CLOTH)
        g.rod((s * .16, -.15, .72), (s * .13, -.12, .36), .06, "#2A3A55", 6, CLOTH)
        g.box(s * .13, -.18, .33, .10, .26, .08, "#17181A")
        g.rod((s * .20, .10, 1.20), (s * .28, -.10, 1.04), .06, jacket, 6, CLOTH)
        g.rod((s * .28, -.10, 1.04), (s * .27, -.31, 1.0), .05, jacket, 6, CLOTH)
        g.ball(s * .27, -.33, .99, .05, "#17181A", PLAIN, 6, 4)
    g.frustum(0, .19, .74, .32, .24, .40, .24, .48, jacket, CLOTH)
    g.ball(0, .12, 1.42, .165, helm, METAL, 10, 7, 1.05)
    g.box(0, -.02, 1.38, .22, .06, .10, "#17181A", METAL)
    if box:
        g.box(0, .62, .76, .44, .42, .42, box)


REG_RAW = {"motor_parkir": motor_parkir}
for i, a in enumerate((("#2E9E4F", "#2E9E4F", "#2E9E4F"), ("#3B4A6B", "#E6E6E0", None), ("#D8641B", "#17181A", "#D8641B"), ("#7A4FA0", "#F5C531", None))):
    def _r(g, a=a):
        rider(g, *a)
    _r.__name__ = f"pemotor{i}"
    asset(kind="lalin", r=.9)(_r)


def wheel_x(g, x, y, z, r, w):
    for s in (-1, 1):
        g.face([(x + s * w / 2, y + r * math.cos(i * .5236), z + r * math.sin(i * .5236)) for i in range(12)][::1 if s > 0 else -1], "#17181A")
        g.face([(x + s * (w / 2 + .005), y + r * .6 * math.cos(i * .7854), z + r * .6 * math.sin(i * .7854)) for i in range(8)][::1 if s > 0 else -1], "#AEB4BA", METAL)
    for i in range(12):
        a, b = i * .5236, (i + 1) * .5236
        g.face([(x + w / 2, y + r * math.cos(a), z + r * math.sin(a)), (x + w / 2, y + r * math.cos(b), z + r * math.sin(b)), (x - w / 2, y + r * math.cos(b), z + r * math.sin(b)), (x - w / 2, y + r * math.cos(a), z + r * math.sin(a))][::-1], "#17181A")


def slab(g, prof, w, col, t=PLAIN, w1=None, z1=None):
    """Extrude a (y, z) outline across x; points above z1 narrow to w1."""
    k = lambda z: (w1 if (w1 and z >= z1) else w) / 2
    for s in (-1, 1):
        g.face([(s * k(z), y, z) for y, z in prof][::-s], col, t)
    for (ya, za), (yb, zb) in zip(prof, prof[1:] + prof[:1]):
        g.face([(-k(za), ya, za), (k(za), ya, za), (k(zb), yb, zb), (-k(zb), yb, zb)][::-1], col, t)


@asset(kind="lalin", r=2.2)
def mobil(g):
    slab(g, [(-2.1, .35), (-2.15, .62), (-2.0, .88), (-1.05, 1.0), (1.95, 1.02), (2.05, .75), (2.02, .35)][::-1], 1.70, "#FFFFFF", WALL)
    slab(g, [(-1.05, 1.0), (-.35, 1.58), (1.55, 1.62), (1.95, 1.02)][::-1], 1.62, "#17202B", METAL, 1.36, 1.3)
    slab(g, [(-.36, 1.575), (-.30, 1.64), (1.50, 1.68), (1.56, 1.60)][::-1], 1.38, "#FFFFFF", WALL)
    for s in (-1, 1):
        for y in (-1.35, 1.35):
            wheel_x(g, s * .76, y, .32, .32, .22)
        for y in (.02, .85):
            g.rod((s * .815, y, 1.0), (s * .69, y + .03, 1.60), .035, "#FFFFFF", 4, WALL)
        g.box(s * .62, -2.12, .64, .36, .10, .16, "#FFF6DC", GLOW)
        g.box(s * .70, 2.03, .70, .22, .08, .30, "#FF2A2A", GLOW)
        g.box(s * .92, -.75, 1.02, .16, .10, .12, "#FFFFFF", WALL)
        g.box(s * .855, .3, .80, .02, .16, .03, "#AEB4BA", METAL)
    g.box(0, -2.15, .52, .9, .06, .16, "#2A2D31", METAL)
    g.box(0, 2.06, .55, .46, .03, .14, "#F6F3EA")
    g.box(0, -2.17, .38, .46, .03, .14, "#F6F3EA")


@asset(kind="lalin", r=3.4)
def bus(g):
    """City bus."""
    g.box(0, 0, .45, 2.3, 8.0, .75, "#1E8A5A", PLAIN)
    g.box(0, 0, 1.2, 2.3, 8.0, 1.05, "#FFE9BE", GLOW, "tb")
    g.box(0, 0, 2.25, 2.3, 8.0, .6, "#F5C531", PLAIN)
    g.box(0, 0, 2.85, 2.1, 7.7, .12, "#E6E6E0")
    g.box(0, .8, 2.97, 1.5, 2.4, .2, "#D8D2C4")
    for s in (-1, 1):
        for i in range(8):
            g.box(s * 1.155, -3.95 + 1.128 * i, 1.2, .03, .10, 1.05, "#17181A")
        for y in (-2.6, 2.4):
            wheel_x(g, s * 1.05, y, .45, .45, .26)
        g.box(s * .85, -4.02, .65, .36, .06, .2, "#FFF6DC", GLOW)
        g.box(s * .95, 4.02, .8, .2, .06, .4, "#FF2A2A", GLOW)
        g.sign(s * 1.162, 0, 2.55, 5.2, .44, "bus", 90 * s)
        for i in range(5):  # heads against the windows
            g.ball(s * .8, -2.6 + 1.25 * i, 1.52, .13, "#3A2A20", PLAIN, 6, 4)
    g.box(0, -4.02, 1.15, 2.1, .05, 1.1, "#1B2733", METAL)
    g.sign(0, -4.03, 2.55, 1.8, .4, "busno")


@asset(kind="lalin", r=1.4)
def becak(g):
    red, blue = "#C8372D", "#2C6FC9"
    for s in (-1, 1):
        wheel_x(g, s * .46, -.55, .33, .33, .05)
        g.box(s * .40, -.55, .45, .06, .9, .5, blue, PLAIN)
        g.rod((s * .42, -.95, .9), (s * .42, -.9, 1.75), .02, "#AEB4BA", 4, METAL)
    wheel_x(g, 0, .95, .33, .33, .05)
    g.box(0, -.55, .42, .78, .85, .10, red)
    g.box(0, -.50, .60, .74, .62, .12, "#2A2D31", CLOTH)
    g.box(0, -.16, .60, .76, .10, .62, "#2A2D31", CLOTH)
    g.box(0, -1.02, .36, .72, .30, .05, red)
    for a, b in (((-.95, 1.55), (-.75, 1.80)), ((-.75, 1.80), (-.25, 1.88)), ((-.25, 1.88), (.05, 1.70))):
        p = [(-.46, a[0], a[1]), (.46, a[0], a[1]), (.46, b[0], b[1]), (-.46, b[0], b[1])]
        g.face(p, "#E8A92C", CLOTH)
        g.face(p[::-1], "#B8832A", CLOTH)
    g.path([(0, .95, .33), (0, .60, .72), (0, -.1, .62)], .028, blue, 5, METAL)
    g.path([(0, .60, .72), (0, .66, 1.0)], .024, blue, 5, METAL)
    g.box(0, .68, 1.0, .18, .28, .07, "#17181A")
    g.rod((-.34, .05, 1.12), (.34, .05, 1.12), .018, "#AEB4BA", 4, METAL)
    person(g, 0, .66, "#F2EBDD", "#3B3E44", sit=True, face=-1, z=.58)
    g.frustum(0, .66, 1.86, .62, .62, .02, .02, .2, "#C9A050", WOOD)
    g.ball(0, -1.0, .85, .06, "#FFDC9A", GLOW, 6, 4)


@asset(kind="lalin", r=2.6)
def andong(g):
    """Horse-drawn carriage."""
    h = "#6B4226"
    for sx in (-1, 1):
        for y, k in ((-2.0, .12), (-1.0, -.12)):
            g.path([(sx * .16, y, 1.0), (sx * .16, y + k, .55), (sx * .16, y + k * .3, .06)], .065, h, 5)
            g.box(sx * .16, y + k * .3 - .03, 0, .12, .16, .09, "#17181A")
    g.lathe_y(0, 0, 0, .0001, h)
    for y0, y1, r0, r1 in ((-2.25, -1.9, .10, .27), (-1.9, -1.1, .27, .29), (-1.1, -.75, .29, .12)):
        g.rod((0, y0, 1.18), (0, y1, 1.18), r0, h, 9, PLAIN, r1)
    g.rod((0, -2.1, 1.3), (0, -2.5, 1.85), .17, h, 7, PLAIN, .12)
    g.rod((0, -2.45, 1.9), (0, -2.85, 1.68), .12, h, 7, PLAIN, .07)
    for i in range(5):
        g.box(0, -2.1 - .09 * i, 1.48 + .11 * i, .04, .12, .16, "#17110E")
    g.path([(0, -.78, 1.3), (0, -.62, 1.1), (0, -.62, .7)], .05, "#17110E", 5)
    for s in (-1, 1):
        g.rod((s * .34, -2.2, 1.0), (s * .34, .1, .95), .03, "#5C3A20", 4, WOOD)
        wheel_x(g, s * .72, .45, .42, .42, .06)
        wheel_x(g, s * .76, 1.75, .55, .55, .06)
        for y in (.35, 1.95):
            g.rod((s * .58, y, 1.2), (s * .58, y, 2.2), .025, GOLD, 4, METAL)
        g.ball(s * .68, .2, 1.45, .10, "#FFDC9A", GLOW, 7, 5)
    g.box(0, 1.15, .62, 1.25, 1.9, .12, "#5C3A20", WOOD)
    g.box(0, 1.9, .74, 1.2, .12, .75, "#1F6B57")
    g.box(0, 1.6, .74, 1.1, .5, .34, "#B8322A", CLOTH)
    g.box(0, .35, .74, 1.1, .4, .40, "#1F6B57")
    for s in (-1, 1):
        g.box(s * .62, 1.3, .74, .06, 1.2, .42, "#1F6B57")
        g.box(s * .655, 1.3, .90, .01, 1.0, .06, GOLD, METAL)
    g.box(0, 1.15, 2.2, 1.4, 2.0, .07, "#1F6B57")
    g.box(0, 1.15, 2.12, 1.44, 2.04, .08, GOLD, METAL)
    person(g, 0, .35, "#3B4A6B", "#5C3A20", sit=True, face=-1, z=.70)
    person(g, -.25, 1.6, "#E8A92C", sit=True, face=-1, z=.62)
    person(g, .27, 1.6, "#B8322A", sit=True, face=-1, z=.62)


@asset(kind="kaki")
def gerobak(g):  # food cart
    g.box(0, 0, .45, 1.7, .75, .75, "#2C6FC9", PLAIN)
    g.box(0, 0, 1.2, 1.8, .85, .05, "#E6E6E0", METAL)
    g.box(0, 0, 1.25, 1.5, .55, .62, "#FFE7B8", GLOW, "tb")
    for sx in (-.76, .76):
        for sy in (-.29, .29):
            g.box(sx, sy, 1.25, .05, .05, .65, "#8B9097", METAL)
    g.box(0, 0, 1.9, 1.9, 1.0, .08, "#C8372D")
    for s in (-1, 1):
        g.sign(0, s * -.38, .82, 1.6, .5, "bakso", 0 if s > 0 else 180)
        wheel_x(g, s * .80, .1, .33, .33, .06)
    g.rod((-.85, 0, 1.0), (-1.45, 0, 1.05), .03, "#8B9097", 5, METAL)
    person(g, -1.5, 0, "#3E8E5A", face=1)


@asset(kind="kaki")
def bangku(g):
    for x in (-.65, .65):
        g.path([(x, .22, 0), (x, .20, .42), (x, .30, .85)], .03, "#1E5A3C", 5, METAL)
        g.path([(x, -.22, 0), (x, -.20, .42)], .03, "#1E5A3C", 5, METAL)
    for k in range(4):
        g.box(0, -.18 + .12 * k, .42, 1.6, .09, .04, "#8A5A34", WOOD)
    for k in range(3):
        g.box(0, .27 + .015 * k, .55 + .13 * k, 1.6, .03, .09, "#8A5A34", WOOD)


@asset(kind="kaki")
def tong(g):
    for x, c in ((-.32, "#3E8E5A"), (.32, "#F5C531")):
        g.lathe(x, 0, [(.15, .16), (.75, .21), (.78, .23), (.85, .2), (.95, .001)], c, PLAIN, 9)
    g.rod((-.65, 0, .7), (.65, 0, .7), .025, "#5B636B", 5, METAL)
    for x in (-.65, .65):
        g.rod((x, 0, 0), (x, 0, .9), .025, "#5B636B", 5, METAL)


@asset(kind="kaki")
def pot_besar(g):
    g.lathe(0, 0, [(0, .42), (.1, .46), (.55, .58), (.62, .62), (.62, .52), (.55, .001)], "#D8D2C4", STONE, 10)
    crown(g, [(0, 0, .95, .5)], "#4F8A3A", "#36602B", random)
    for i in range(7):
        a = i * .9
        g.ball(.4 * math.cos(a), .4 * math.sin(a), 1.0 + .12 * (i % 3), .06, "#E0457B", PLAIN, 5, 3)


@asset(kind="papan")
def baliho(g):
    for x in (-2.2, 2.2):
        g.rod((x, 0, 0), (x, 0, 5), .12, "#7C858D", 6, METAL)
        g.rod((x, .9, 0), (x, .05, 4), .06, "#7C858D", 5, METAL)
    g.box(0, 0, 3.6, 6.4, .22, 3.4, "#2A2D31")
    g.sign(0, -.125, 5.3, 6.2, 3.2, "baliho")
    for x in (-2, 0, 2):
        g.path([(x, -.1, 7.0), (x, -.9, 7.3)], .03, "#7C858D", 4, METAL)
        g.box(x, -.95, 7.22, .4, .2, .1, "#FFF6DC", GLOW)


@asset(kind="papan")
def papan_jalan(g):
    g.rod((0, 0, 0), (0, 0, 2.9), .045, "#8B9097", 6, METAL)
    g.box(0, 0, 2.45, 1.9, .05, .42, "#17603C")
    for s in (0, 180):
        g.sign(0, -.03 if s == 0 else .03, 2.66, 1.84, .38, "jalan", s)
    g.ball(0, 0, 2.95, .07, GOLD, METAL, 6, 4)


@asset(3.4, 3.4, kind="kaki")
def pos_ronda(g):
    g.box(0, 1.7, .0, 3.0, 2.6, .55, "#8A5A34", WOOD)
    for x in (-1.4, 1.4):
        for y in (.5, 2.9):
            g.rod((x, y, .5), (x, y, 2.6), .07, "#C9A050", 6, WOOD)
    g.box(0, 2.92, .55, 2.9, .06, 1.1, "#C9A050", WOOD)
    g.hip(0, 1.7, 2.65, 3.0, 2.6, 1.0, over=.45)
    g.ball(0, 1.7, 2.4, .10, "#FFDC9A", GLOW, 7, 5)
    g.rod((1.4, .25, 1.35), (1.4, .25, 2.1), .10, "#C9A050", 8, WOOD)
    g.box(0, .32, 2.35, 1.9, .05, .34, "#17603C")
    g.sign(0, .29, 2.52, 1.8, .3, "ronda")
    person(g, -.7, 1.4, "#C6E32B", sit=True, face=-1, z=.12)
    person(g, .5, 1.6, "#3B4A6B", sit=True, face=-1, z=.12)
    g.box(-.1, 1.2, .55, .6, .4, .04, "#F2EBDD")


@asset(5, 1, kind="gapura")
def gapura(g):
    """Alley gateway."""
    for s in (-1, 1):
        g.box(s * 2.6, 0, 0, .7, .7, 3.4, "#FFFFFF", WALL)
        g.box(s * 2.6, 0, 0, .8, .8, .7, "#A65A42", BRICK)
        g.box(s * 2.6, 0, 3.4, .95, .95, .16, "#EFE6D2")
        g.frustum(s * 2.6, 0, 3.56, .8, .8, .05, .05, .7, "#7E3A22", TILE)
        g.ball(s * 2.6, -.45, 2.7, .10, "#FFDC9A", GLOW, 7, 5)
        for z in (1.2, 1.7, 2.2):
            g.box(s * 2.6, 0, z, .76, .76, .06, GOLD, METAL)
    g.box(0, 0, 3.55, 4.6, .28, .72, "#1F6B57")
    g.box(0, 0, 4.27, 4.8, .40, .10, GOLD, METAL)
    for s in (0, 180):
        g.sign(0, -.15 if s == 0 else .15, 3.91, 4.4, .64, "gang", s)


@asset(kind="kaki")
def halte(g):
    g.box(0, 0, 0, 5.0, 2.0, .8, "#8B8378", STONE)
    g.box(0, .92, .8, 5.0, .06, 2.1, "#FFE7B8", GLOW)
    for x in (-2.4, 0, 2.4):
        for y in (-.9, .9):
            g.box(x, y, .8, .10, .10, 2.2, "#1E8A5A", METAL)
    g.box(0, 0, 3.0, 5.5, 2.5, .18, "#1E8A5A")
    g.box(0, -1.27, 3.0, 5.5, .06, .4, "#F5C531")
    g.sign(0, -1.31, 3.2, 4.4, .34, "halte")
    g.box(0, .55, 1.2, 3.6, .4, .06, "#AEB4BA", METAL)
    person(g, -1.0, .4, "#2C6FC9", sit=True, face=-1, z=.8)
    person(g, 1.7, -.2, "#B8322A", face=-1, z=.8)


@asset(kind="kereta")
def lokomotif(g):
    slab(g, [(-7.2, 1.0), (-7.4, 1.9), (-6.6, 3.5), (7, 3.6), (7.2, 1.0)][::-1], 2.7, "#E8E4DA", PLAIN, 2.4, 3.0)
    g.box(0, 0, 1.0, 2.74, 14, .55, "#D8641B")
    g.box(0, 0, 1.55, 2.75, 14, .22, "#2A4A8B")
    g.box(0, 0, .35, 2.2, 13, .65, "#2A2D31", METAL)
    for y in (-5, -3.4, 3.4, 5):
        for s in (-1, 1):
            wheel_x(g, s * .75, y, .46, .46, .14)
    g.box(0, -7.02, 2.55, 2.0, .1, .75, "#17202B", METAL)
    for s in (-1, 1):
        g.box(s * .8, -7.36, 1.45, .35, .1, .25, "#FFF6DC", GLOW)


@asset(kind="kereta")
def gerbong(g):
    g.box(0, 0, 1.0, 2.7, 17.4, 2.5, "#E8E4DA", PLAIN)
    g.box(0, 0, 1.05, 2.74, 17.4, .4, "#D8641B")
    g.box(0, 0, 1.45, 2.75, 17.4, .15, "#2A4A8B")
    g.box(0, 0, 3.5, 2.4, 17.2, .3, "#AEB4BA", METAL)
    g.box(0, 0, .4, 2.1, 16, .6, "#2A2D31", METAL)
    for s in (-1, 1):
        for i in range(9):
            g.box(s * 1.352, -7.2 + 1.8 * i, 2.0, .02, 1.2, .85, "#FFE3A8", GLOW)
        for y in (-6.6, -5, 5, 6.6):
            wheel_x(g, s * .75, y, .46, .46, .14)


@asset(kind="kaki")
def penjor(g):
    pts = [(0, 0, 0), (0, 0, 3), (0, -.15, 5), (0, -.7, 6.4), (0, -1.5, 6.9), (0, -2.1, 6.6)]
    g.path(pts, .05, "#C9A050", 5, WOOD)
    for i, (a, b) in enumerate(zip(pts[1:], pts[2:])):
        for f in (.2, .7):
            p = [a[k] + (b[k] - a[k]) * f for k in range(3)]
            q = [(p[0], p[1], p[2]), (p[0] + .12, p[1], p[2] - .5), (p[0], p[1], p[2] - .9), (p[0] - .12, p[1], p[2] - .5)]
            g.face(q, "#E8D27A", CLOTH)
            g.face(q[::-1], "#E8D27A", CLOTH)
    g.ball(0, -2.1, 6.3, .16, "#FFDC9A", GLOW, 7, 5)


@asset(kind="kali")
def rumah_kali(g):
    """Bright riverside houses stacked on the bank (Kali Code)."""
    random.seed(4)
    cols = ("#E0457B", "#2C9FC9", "#F5C531", "#3E8E5A", "#E8641B", "#7A4FA0")
    for i in range(3):
        for k in range(2):
            x, y, z = -4 + 4 * i, 2 + 4 * k, 2.4 * k
            c = cols[(i * 2 + k) % 6]
            g.box(x, y, z - (2 if k else 0), 3.9, 4, 2.8 + (2 if k else 0), c, PLAIN, "bt")
            g.gable(x, y, z + 2.8, 3.9, 4, 1.2, over=.25, wall=c, along="x")
            g.window(x + .8, z + 1.0, 1.0, 1.1, y - 2.0)
            g.door(x - .9, .8, 1.95, y - 2.0, "#5C3A20", z=z)
            g.box(x - .9, y - 2.1, z + 2.1, 1.6, .7, .06, "#8B9097", SHUTTER)


import cityassets2  # noqa: E402,F401  registers more prototypes


def build_all(names=None):
    return [REG[n]().build() for n in (names or REG)]
