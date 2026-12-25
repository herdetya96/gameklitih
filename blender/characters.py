"""The three launch characters. Each build_* returns (armature, mesh)."""
import math
import details
from mathutils import Matrix, Vector
from kit import (ARM_ANGLE, R, Rig, Surface, V, ball, creases, frame, loft, make, mat, plate, rot, stitch,
                 text_on, tube)

CH, HD = {"chest": 1.0}, {"head": 1.0}


def M4(pos, basis=None):
    m = (basis or Matrix.Identity(3)).to_4x4()
    m.translation = V(pos)
    return m


def rrect(w, h, r=0.3, k=4):
    """Rounded-rectangle outline; r is a fraction of the short side."""
    r *= min(w, h)
    pts = []
    for cx, cz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(k + 1):
            a = math.radians(a0 + 90 * i / k)
            pts.append((cx * (w / 2 - r) + r * math.cos(a), cz * (h / 2 - r) + r * math.sin(a)))
    return pts


# ------------------------------------------------------------- shared body
def torso(rig, m, rings, seg=36, fmat=None, name="torso", sub=4):
    return loft(name, rings, m, seg=seg, sub=sub, axis=(0, 0, 1), fmat=fmat)


def pelvis(m, belt=None):
    H = {"hips": 1.0}
    return loft("pelvis", [R((0, 0.004, 0.675), .10, .075, 2.3, H), R((0, 0.004, .71), .158, .108, 2.4, H),
                           R((0, 0.002, .77), .168, .116, 2.4, H), R((0, 0, .85), .155, .108, 2.3, H),
                           R((0, 0, .89), .146, .102, 2.2, {"hips": .5, "spine": .5})],
                m, seg=28, axis=(0, 0, 1))


def leg(rig, t, m, bottom=None, fmat=None, k=1.0, hem=None, seg=22, flare=.054):
    J = rig.J
    h, kn, an = J["leg." + t], J["knee." + t], J["ankle." + t]
    H, T, S = "hips", "thigh." + t, "shin." + t
    z = lambda f: kn + (an - kn) * f
    rs = [R(h + V((0, .002, .035)), .080 * k, .092 * k, 2.2, {H: .7, T: .3}),
          R(h + V((0, .002, -.04)), .086 * k, .094 * k, 2.2, {H: .25, T: .75}),
          R(h.lerp(kn, .45), .077 * k, .083 * k, 2.1, {T: 1}),
          R(h.lerp(kn, .82), .066 * k, .069 * k, 2.1, {T: .92, S: .08}),
          R(kn, .063 * k, .066 * k, 2.1, {T: .5, S: .5}),
          R(z(.18), .063 * k, .066 * k, 2.1, {T: .08, S: .92})]
    end = 1.0 if bottom is None else bottom
    for f in (.55, 1.0):
        if f < end - .05:
            rs.append(R(z(f), .058 * k, .062 * k, 2.1, {S: 1}))
    rs.append(R(z(end), flare * k, (flare + .004) * k, 2.1, {S: 1}))
    x = h.x
    fold = creases([(kn, .085, .8), (z(end), .11, 1.1), ((x * .3, -.06, h.z - .02), .10, .7)], .0100 * k, .0025, 24, seed=1 + (t == "R"))
    out = [loft("leg", rs, m, seg=seg, sub=6, fmat=fmat, folds=lambda q, v, a: fold(q, v, a) * min(1, v * 9))]
    if hem:
        p = z(end)
        out.append(loft("hem", [R(p + V((0, 0, .022)), (flare + .004) * k, (flare + .008) * k, 2.1),
                                R(p + V((0, 0, .018)), (flare + .009) * k, (flare + .013) * k, 2.1),
                                R(p + V((0, 0, -.012)), (flare + .008) * k, (flare + .012) * k, 2.1),
                                R(p + V((0, 0, -.016)), (flare + .0) * k, (flare + .004) * k, 2.1)],
                        hem, {S: 1}, seg=seg, sub=2))
    return out


def arm(rig, t, m, cuff, fmat=None, end=1.0, k=1.0, seg=24, skin=None):
    J, d = rig.J, rig.arm_dir(t)
    s = 1 if t == "L" else -1
    a, e, w = J["arm." + t], J["elbow." + t], J["wrist." + t]
    U, F = "upperarm." + t, "forearm." + t
    f = lambda q: e.lerp(w, q)
    rs = [R(a + V((-s * .055, 0, .008)), .050 * k, .058 * k, 2.1, {"chest": 1}),
          R(a + V((-s * .012, 0, .004)), .064 * k, .068 * k, 2.1, {"chest": .65, U: .35}),
          R(a + d * .045, .065 * k, .068 * k, 2.1, {"chest": .15, U: .85}),
          R(a.lerp(e, .55), .057 * k, .059 * k, 2.0, {U: 1}),
          R(a.lerp(e, .85), .052 * k, .053 * k, 2.0, {U: .85, F: .15}),
          R(e, .050 * k, .051 * k, 2.0, {U: .5, F: .5}),
          R(f(.2), .050 * k, .051 * k, 2.0, {U: .1, F: .9})]
    if end > .6:
        rs.append(R(f(.6), .047 * k, .048 * k, 2.0, {F: 1}))
    r = .041 if end > .6 else .048
    rs.append(R(f(end), r * k, r * k, 2.0, {F: 1}))
    p = f(end)
    fold = creases([(e, .085, 1.0), (p, .09, .9), (a + d * .05, .07, .5)], .0100 * k, .0025, 27, seed=3 + (t == "R"), axis=d)
    out = [loft("sleeve", rs, m, seg=seg, sub=6, ref=(0, -1, 0), fmat=fmat, folds=lambda q, v, a: fold(q, v, a) * min(1, v * 7)),
           loft("cuff", [R(p - d * .022, r * k, r * k), R(p - d * .018, (r + .006) * k, (r + .006) * k),
                         R(p + d * .008, (r + .005) * k, (r + .005) * k), R(p + d * .012, (r - .006) * k, (r - .006) * k)],
                cuff, {F: 1}, seg=seg, sub=2, ref=(0, -1, 0))]
    if skin:
        out.append(loft("forearm", [R(f(max(0, end - .15)), .036), R(f((end + 1) / 2), .035, .036), R(w, .025, .029),
                                    R(w + d * .012, .024, .029)],
                        skin, {F: 1}, seg=16, ref=(0, -1, 0)))
    return out


def hand(rig, t, m, grip=False, k=1.12):
    """Returns parts plus the grip frame (centre, forward axis)."""
    s = 1 if t == "L" else -1
    a = math.radians(ARM_ANGLE)
    d, p, F = rig.arm_dir(t), V((-s * math.cos(a), 0, -math.sin(a))), V((0, -1, 0))
    o, W = rig.J["wrist." + t] - d * .004, {"hand." + t: 1.0}
    at = lambda x, y, z: o + (F * x + p * y + d * z) * k
    parts = [loft("palm", [R(at(0, 0, -.006), .024 * k, .021 * k), R(at(0, 0, .018), .031 * k, .022 * k, 2.3),
                           R(at(0, 0, .055), .039 * k, .021 * k, 2.6), R(at(0, .002, .078), .037 * k, .017 * k, 2.6),
                           R(at(0, .003, .084), .028 * k, .010 * k, 2.4)], m, W, seg=16, ref=F)]
    for i, (x, L) in enumerate(((.0285, .9), (.0095, 1.0), (-.0095, .95), (-.0275, .8))):
        if grip:
            path = [(x, .002, .070), (x, .004, .092), (x, .018, .108), (x, .036, .100), (x, .040, .080), (x, .032, .070)]
        else:
            path = [(x, .002, .070), (x, .004, .070 + .024 * L), (x, .012, .070 + .044 * L), (x, .023, .070 + .058 * L)]
        r = [.0112 * k] * (len(path) - 1) + [.0085 * k]
        parts.append(tube("finger", [at(*q) for q in path], r, m, W, seg=10, sub=3, ref=F))
        parts.append(ball("tip", at(*path[-1]), .0088 * k, m, W, 10, 6))
    th = ([(.024, .0, .022), (.042, .012, .044), (.040, .034, .066), (.022, .048, .078)] if grip
          else [(.024, .0, .020), (.043, .006, .042), (.050, .014, .064), (.047, .022, .080)])
    parts.append(tube("thumb", [at(*q) for q in th], [.015 * k, .0135 * k, .0118 * k, .009 * k], m, W, seg=10, ref=p))
    parts.append(ball("tip", at(*th[-1]), .0093 * k, m, W, 10, 6))
    return parts, at(0, .019, .088), F, d, p


def sneaker(rig, t, upper, sole, accent, lace):
    x = rig.J["ankle." + t].x
    W, S = {"foot." + t: 1}, {"foot." + t: .5, "shin." + t: .5}
    at = lambda y, z: (x, y, z)
    toe = lambda v, u, i, j: 1 if (v < .42 and 17 <= j <= 24) else 0
    parts = [loft("sole", [R(at(-.036, 0), .046, .112, 2.4), R(at(-.036, .006), .055, .122, 2.4),
                           R(at(-.036, .030), .056, .123, 2.4), R(at(-.036, .037), .050, .117, 2.4)], sole, W,
                  seg=28, sub=2, axis=(0, 0, 1)),
             loft("upper", [R(at(-.036, .030), .051, .118, 2.4, W), R(at(-.034, .055), .051, .112, 2.3, W),
                            R(at(-.018, .078), .047, .088, 2.2, W), R(at(.004, .100), .044, .062, 2.1, W),
                            R(at(.012, .125), .046, .056, 2.0, S), R(at(.012, .140), .043, .053, 2.0, S)],
                  [upper, accent], seg=28, sub=3, axis=(0, 0, 1), fmat=toe),
             loft("collar", [R(at(.012, .128), .046, .056), R(at(.012, .134), .052, .062), R(at(.012, .146), .052, .062),
                             R(at(.012, .150), .044, .054)], accent, S, seg=24, sub=2, axis=(0, 0, 1))]
    sf = Surface(parts[1])
    for y in (-.062, -.078, -.095):
        pts = [sf.hit((x + dx, y, .03), (0, -.25, 1), .003)[0] for dx in (-.026, -.013, 0, .013, .026)]
        parts.append(tube("lace", pts, .0042, lace, W, seg=6, sub=2, ref="auto"))
    return parts


def sandal(rig, t, skin, sole, strap):
    """Sandal jepit: two-tone slab, V strap, bare foot."""
    x = rig.J["ankle." + t].x
    s = 1 if t == "L" else -1
    W, S = {"foot." + t: 1}, {"foot." + t: .5, "shin." + t: .5}
    at = lambda y, z: (x, y, z)
    parts = [loft("slab", [R(at(-.040, 0), .050, .122, 2.3), R(at(-.040, .012), .051, .124, 2.3)], strap, W, seg=26,
                  sub=2, axis=(0, 0, 1)),
             loft("slab2", [R(at(-.040, .012), .051, .124, 2.3), R(at(-.040, .024), .050, .123, 2.3)], sole, W, seg=26,
                  sub=2, axis=(0, 0, 1)),
             loft("foot", [R(at(-.024, .023), .038, .090, 2.3, W), R(at(-.022, .045), .041, .090, 2.2, W),
                           R(at(-.008, .064), .037, .066, 2.1, W), R(at(.010, .088), .034, .042, 2.0, W),
                           R(at(.013, .130), .035, .038, 2.0, S), R(at(.012, .19), .042, .046, 2.0, {"shin." + t: 1})],
                  skin, seg=22, axis=(0, 0, 1))]
    for i, (dx, r, y) in enumerate(((-.027, .0155, -.118), (-.006, .0115, -.121), (.010, .0108, -.116),
                                    (.024, .0100, -.107), (.036, .0092, -.095))):
        parts.append(ball("toe", (x + s * dx, y, .034), (r, r * 1.75, r * .95), skin, W, 10, 8))
    sf = Surface(parts[2])
    knot = V((x - s * .016, -.106, .046))
    for sd in (-1, 1):
        mid = sf.hit((x + sd * .022, -.055, .03), (sd * .35, 0, 1), .004)[0]
        parts.append(tube("strap", [knot, mid, (x + sd * .047, -.012, .024)], [.006, .0085, .0085], strap, W, seg=8,
                          sub=5, ref="auto"))
    parts.append(ball("knot", knot, .009, strap, W, 10, 6))
    return parts


# ------------------------------------------------------------------- heads
HEAD_RINGS = [(1.258, .050, .055, -.030), (1.278, .096, .098, -.028), (1.325, .136, .138, -.016),
              (1.390, .160, .163, -.006), (1.460, .171, .175, 0), (1.530, .167, .174, .003),
              (1.600, .140, .150, .005), (1.645, .086, .095, .005), (1.664, .020, .024, .005)]


def skull(skin):
    W = lambda z: {"head": 1.0}
    h = loft("head", [R((0, y, z), a, b, 2.15, W(z)) for z, a, b, y in HEAD_RINGS], skin, seg=36, sub=3, axis=(0, 0, 1))
    n = loft("neck", [R((0, .012, 1.17), .072, .068, 2, {"chest": 1}), R((0, .008, 1.225), .060, .060, 2, {"neck": 1}),
                      R((0, .002, 1.30), .062, .064, 2, {"head": 1})], skin, seg=18, axis=(0, 0, 1))
    return [h, n]


def eyes(sf, iris, lid, brow, z=1.425, x=.064, size=1.0, slant=0, brow_z=.058, brow_r=.0095, open_=1.0):
    white, black = mat("eye_white", "#F7F4EC", .3), mat("ink", "#17110E", .35)
    glint = mat("glint", "#FFFFFF", .2, emit=.6)
    P = []
    for s in (1, -1):
        c, n = sf.hit((s * x, 0, z), (s * .22, -1, 0), -.004)
        B = frame(n)
        go = lambda u, w, out=0: c + B @ V((u * size, -out, w * size * open_))
        P.append(ball("sclera", c, (.031 * size, .013, .036 * size * open_), white, HD, 18, 12, B))
        P.append(ball("iris", go(-s * .003, 0, .0065), (.0195 * size, .009, .025 * size * open_), iris, HD, 16, 10, B))
        P.append(ball("pupil", go(-s * .003, 0, .0105), (.0125 * size, .0065, .017 * size * open_), black, HD, 14, 8, B))
        P.append(ball("glint", go(.006, .011, .0150), (.0058 * size, .003, .0072 * size), glint, HD, 10, 6, B))
        arc = []
        for a in (170, 140, 90, 40, 10):
            q = math.radians(a)
            arc.append(go(.032 * math.cos(q), .037 * math.sin(q), .0065))
        P.append(tube("lash", arc, [.003, .0055, .0065, .0055, .003], lid, HD, seg=8, sub=4, ref=n))
        b = []
        for u, w in ((-.036, -.006), (-.014, .006), (.012, .006), (.036, -.008)):
            u2, w2 = s * u, w - slant * u  # slant > 0 lowers the inner end
            w2 = w + slant * u
            b.append(sf.hit((s * x + u2 * size, 0, z + brow_z + w2), (s * .22, -1, 0), .004)[0])
        P.append(tube("brow", b, [.006, brow_r, brow_r, .005], brow, HD, seg=8, sub=4, ref=n, flat=.7))
    return P


def ears(skin, inner, z=1.405):
    P = []
    for s in (1, -1):
        B = rot("Z", s * 18) @ rot("Y", s * 8)
        P.append(ball("ear", (s * .170, .008, z), (.016, .031, .043), skin, HD, 14, 10, B))
        P.append(ball("earin", (s * .179, .000, z + .002), (.010, .018, .027), inner, HD, 12, 8, B))
    return P


def blangkon_parts(P):
    """Yogyakarta blangkon sized for a head centred on (0, 0, 1.46)."""
    # blangkon, Yogyakarta style: tilted cap, front pleats, round mondolan at the back
    batik, sogan = mat("batik_white", "#EFE3CB", .85), mat("batik_sogan", "#5B3218", .85)
    ink = mat("batik_ink", "#2B1A14", .85)
    tilt = lambda q, v, a: q + V((0, 0, -.27 * q.y * (1 - .55 * v)))
    cap = loft("blangkon", [R((0, .002, 1.478), .172, .177), R((0, .002, 1.482), .184, .189), R((0, .002, 1.515), .189, .195),
                            R((0, .003, 1.575), .183, .189), R((0, .005, 1.630), .152, .160), R((0, .006, 1.662), .095, .102),
                            R((0, .006, 1.672), .020, .022)], [batik, sogan], HD, seg=44, sub=4, axis=(0, 0, 1),
               deform=tilt, fmat=lambda v, u, i, j: int(i < 7))
    P.append(cap)
    cs = Surface(cap)
    B4 = lambda c, n: (c, frame(n))
    def motif(o, dr, sc, m):
        try:
            c, n = cs.hit(o, dr, .0012)
        except ValueError:
            return
        F, vs_, fs_ = frame(n), [], []
        for q in range(4):
            a0 = math.radians(45 + 90 * q)
            ax, up = V((math.cos(a0), 0, math.sin(a0))), V((-math.sin(a0), 0, math.cos(a0)))
            b = len(vs_)
            for h in range(8):
                h2 = 2 * math.pi * h / 8
                w = ax * (.0135 + .0098 * math.cos(h2)) * sc + up * .0056 * sc * math.sin(h2)
                vs_.append(cs.hit(c + F @ w - n * .05, n, .0014)[0])
            fs_.append(tuple(range(b, b + 8)))
        P.append(make("motif", vs_, fs_, m, None, [HD] * len(vs_)))
    for row, (z, cnt, sc) in enumerate(((1.556, 22, 1.0), (1.594, 20, .95), (1.632, 15, .9))):
        for k in range(cnt):
            a = 2 * math.pi * (k + .5 * (row % 2)) / cnt
            dr = V((math.cos(a), math.sin(a), .0))
            if dr.y < -.72 and row < 2:
                continue  # keep the pleat area clean
            motif((0, .004, z - .24 * .18 * dr.y), dr + V((0, 0, .25 * row)), sc, sogan if (k + row) % 2 else ink)
    motif((0, .006, 1.60), (0, 0, 1), 1.1, ink)
    for s in (1, -1):  # crossed front folds (wiron)
        for q in range(4):
            pts = []
            for f in (0, .33, .66, 1):
                a = math.radians(-90 + s * (-10 + 74 * f))
                z = 1.548 + .019 * q + (.052 - .010 * q) * math.sin(f * math.pi * .62) - .012 * f
                pts.append(cs.hit((0, .003, z), (math.cos(a), math.sin(a), .12 * q), .002)[0])
            P.append(tube("wiron", pts, [.010, .0095, .008, .004], [sogan, batik][q % 2], HD, seg=8, sub=5, ref=(0, 0, 1),
                          flat=.42))
    c = V((0, .190, 1.462))
    P.append(ball("mondolan", c, (.056, .044, .047), batik, HD, 20, 14))
    P.append(tube("mband", [c + V((x, .006 + .037 * math.cos(x * 22), .030 - abs(x) * .15)) for x in (-.052, -.026, 0, .026, .052)],
                  .008, sogan, HD, seg=8, sub=3, ref=(0, 0, 1)))
    for s in (1, -1):
        P.append(loft("ujung", [R(c + V((s * .012, .010, -.034)), .012, .006), R(c + V((s * .026, .018, -.060)), .017, .005),
                                R(c + V((s * .036, .020, -.082)), .006, .003)], batik, HD, seg=12, ref=(1, 0, 0)))


# ================================================================== HERO
def build_hero():
    """Mas Jaga: night-watch volunteer. Blangkon helmet, lurik, hi-vis vest, torch, sandals."""
    rig = Rig()
    J = rig.J
    skin = mat("skin_hero", "#B97A50", .55)
    skin2 = mat("skin_hero_shade", "#9C5F3C", .6)
    hair = mat("hair", "#1C1614", .6)
    lurik = [mat("lurik_navy", "#27364F", .9), mat("lurik_cream", "#E2CDA0", .9), mat("lurik_rust", "#A3502F", .9)]
    lime, silver = mat("vest_lime", "#C6E32B", .7), mat("vest_reflective", "#DDE3E6", .28, .55)
    trim = mat("vest_trim", "#1E2A2F", .7)
    pants, stripe = mat("pants_hero", "#3A3F47", .85), mat("pants_stripe", "#F1EDE2", .8)
    pat = [0, 0, 1, 0, 2, 0]
    stripes = lambda v, u, i, j: pat[j % 6]
    P = []
    # legs
    P.append(pelvis(pants))
    for t in "LR":
        side = 0 if t == "L" else 11
        P += leg(rig, t, [pants, stripe], fmat=lambda v, u, i, j, s=side: int((j - s) % 22 in (0, 21)), hem=pants,
                 bottom=.86, flare=.056)
        P += sandal(rig, t, skin, mat("sandal_white", "#F4F1E8", .7), mat("sandal_blue", "#2C6FC9", .55))
    # torso: lurik shirt
    H, S, C = {"hips": 1}, {"spine": 1}, {"chest": 1}
    body = [R((0, .002, .795), .172, .124, 2.4, H), R((0, .002, .83), .168, .121, 2.4, {"hips": .7, "spine": .3}),
            R((0, 0, .90), .156, .114, 2.3, {"spine": .9, "hips": .1}), R((0, 0, .98), .165, .119, 2.3, {"spine": .6, "chest": .4}),
            R((0, .002, 1.07), .182, .127, 2.4, C), R((0, .006, 1.14), .180, .120, 2.4, C),
            R((0, .010, 1.185), .140, .100, 2.2, C), R((0, .010, 1.21), .085, .080, 2.0, C)]
    fold = creases([((0, -.12, .90), .15, 1), ((0, -.12, 1.08), .12, .5)], .0035, .001, 20, 2)
    tor = loft("torso", body, lurik, seg=48, sub=5, axis=(0, 0, 1), fmat=stripes, folds=fold)
    P.append(tor)
    collar = loft("collar", [R((0, .008, 1.196), .082, .080), R((0, .006, 1.205), .078, .077), R((0, .004, 1.232), .070, .071),
                             R((0, .004, 1.236), .064, .065)], lurik[0], C, seg=24, sub=2, axis=(0, 0, 1))
    P.append(collar)
    # vest (key rings sit on the reflective band edges)
    g = 24
    def grow(z, extra=.014):
        lo = max((b for b in body if b["p"].z <= z), key=lambda b: b["p"].z)
        hi = min((b for b in body if b["p"].z > z), key=lambda b: b["p"].z)
        f = (z - lo["p"].z) / (hi["p"].z - lo["p"].z)
        w = {k: lo["w"].get(k, 0) * (1 - f) + hi["w"].get(k, 0) * f for k in {*lo["w"], *hi["w"]}}
        return R(lo["p"].lerp(hi["p"], f), lo["rx"] * (1 - f) + hi["rx"] * f + extra,
                 lo["ry"] * (1 - f) + hi["ry"] * f + extra, 2.4, w)
    zs = [.815, .826, .87, .905, .965, 1.0, 1.06, 1.12, 1.16, 1.188, 1.200]
    band = {0: 2, 2: 1, 4: 1, 9: 2}
    vest = loft("vest", [grow(z) for z in zs], [lime, silver, trim], seg=44, sub=3, axis=(0, 0, 1),
                arc=(-90 + g, 270 - g), solid=.008,
                fmat=lambda v, u, i, j: 2 if j in (0, 43) else band.get(i // 3, 0))
    P.append(vest)
    vs = Surface(vest)
    for t, s in (("L", 1), ("R", -1)):
        P += arm(rig, t, lurik, lurik[0], fmat=stripes, end=.38, skin=skin)
        # thin armhole piping hides the vest/sleeve seam
        a, sl = J["arm." + t], Surface(P[-3])
        q = V((s * .92, 0, -.39))
        e1, e2 = V((0, -1, 0)), q.cross(V((0, -1, 0)))
        o = a + V((s * .004, 0, .002))
        hole = [sl.hit(o, e1 * math.cos(h) + e2 * math.sin(h), .001)[0] for h in (2 * math.pi * k / 16 for k in range(16))]
        P.append(tube("armhole", hole, .0085, trim, {"chest": .6, "upperarm." + t: .4}, seg=8, sub=3, ref=q, closed=True))
        # vertical reflective braces, front and back
        for y, dy in ((-1, -.2), (1, -.2)):
            pts = [vs.hit((s * .103, 0, z), (s * .25, y, 0), .0015)[0] for z in (1.003, 1.05, 1.10, 1.135, 1.160)]
            P.append(tube("brace", pts, .016, silver, C, seg=8, sub=2, ref=(1, 0, 0), flat=.16, n=4))
    P.append(text_on(vs, "JAGA", (0, .1, 1.105), (0, 1, 0), .066, trim, C, .0025))
    P.append(text_on(vs, "WARGA", (0, .1, 1.040), (0, 1, 0), .058, trim, C, .0025))
    # walkie-talkie clipped to the vest
    c, n = vs.hit((.088, 0, 1.055), (.35, -1, 0), .018)
    B = frame(n)
    ht, ht2 = mat("ht_body", "#22262B", .5), mat("ht_screen", "#FF9D2E", .4, emit=1.2)
    P.append(plate("ht", rrect(.046, .082, .22), .030, ht, C, M4(c, B), .004))
    P.append(plate("scr", rrect(.030, .018, .2), .004, ht2, C, M4(c + B @ V((0, -.016, .020)), B)))
    for k in range(3):
        P.append(plate("slot", rrect(.028, .004, .4), .003, mat("ht_grill", "#4B535C", .5), C,
                       M4(c + B @ V((0, -.016, -.004 - .009 * k)), B)))
    P.append(tube("ant", [c + B @ V((.014, 0, .038)), c + B @ V((.014, 0, .06)), c + B @ V((.014, 0, .115))],
                  [.0065, .0055, .0045], ht, C, seg=8, ref=(1, 0, 0)))
    P.append(ball("anttip", c + B @ V((.014, 0, .116)), .0062, ht2, C, 10, 6))
    # sarong worn as a neck scarf
    plaid = [mat("sarung_base", "#7C1F2E", .95), mat("sarung_line", "#EBD9B4", .95), mat("sarung_dark", "#33161F", .95)]
    pl = lambda v, u, i, j: 1 if i % 8 == 0 or j % 7 == 0 else (2 if (i % 8 > 4) or (j % 7 > 4) else 0)
    ring = []
    for k in range(14):
        a = 2 * math.pi * k / 14
        x, y = math.cos(a), math.sin(a)
        ring.append((.112 * x, .008 + .100 * y - (.020 if y < -.7 else 0), 1.216 + .014 * y - .018 * max(0, -y)))
    P.append(tube("sarung", ring, .037, plaid, C, seg=15, sub=6, ref=(0, 0, 1), closed=True))
    P[-1].data.polygons.foreach_set("material_index", [pl(0, 0, i // 15, i % 15) for i in range(len(P[-1].data.polygons))])
    front = Surface(vest, tor)
    for s, L in ((-1.05, .235), (-.30, .175)):
        x0 = s * .062 - .012
        pts = [front.hit((x0 * (1 + .25 * f), 0, 1.185 - L * f), (0, -1, 0), .014)[0] for f in (.10, .4, .7, 1.0)]
        pts = [V((x0, -.118, 1.205))] + pts
        P.append(loft("tail", [R(p, .034 + .008 * i / 4, .010, 3) for i, p in enumerate(pts)], plaid, C, seg=20, sub=6,
                      ref=(1, 0, 0), fmat=pl))
    # head
    hd = skull(skin)
    P += hd
    sf = Surface(hd[0])
    P += ears(skin, skin2)
    P += eyes(sf, mat("iris_brown", "#5A3018", .3), hair, hair, slant=.10, brow_r=.0115)
    nose, _ = sf.hit((0, 0, 1.372), (0, -1, 0))
    P.append(ball("nose", nose + V((0, -.006, 0)), (.0265, .024, .020), skin, HD, 16, 10))
    P.append(tube("bridge", [sf.hit((0, 0, z), (0, -1, 0), o)[0] for z, o in ((1.43, -.006), (1.40, .002), (1.375, .010))],
                  [.009, .012, .015], skin, HD, seg=10, ref=(1, 0, 0)))
    for s in (1, -1):
        P.append(ball("nostril", nose + V((s * .021, .002, -.004)), (.0125, .013, .0115), skin, HD, 10, 8))
        m = [sf.hit((s * x, 0, z), (0, -1, 0), o)[0] for x, z, o in
             ((-.004, 1.348, .008), (.028, 1.345, .010), (.058, 1.331, .008), (.084, 1.342, .004))]
        P.append(tube("mous", m, [.0125, .0135, .0095, .003], hair, HD, seg=10, sub=5, ref=(0, 0, 1)))
    lip = [sf.hit((x, 0, z), (x * 2, -1, 0), .001)[0] for x, z in
           ((-.036, 1.318), (-.018, 1.309), (0, 1.306), (.018, 1.309), (.036, 1.318))]
    P.append(tube("mouth", lip, [.002, .0045, .005, .0045, .002], mat("lip", "#7A3B2C", .5), HD, seg=8, sub=4, ref=(0, 0, 1)))
    P.append(loft("hairback", [R((0, .002, z), a + .004, b + .004, 2.15) for z, a, b in
                               ((1.352, .146, .149), (1.39, .160, .163), (1.43, .167, .170), (1.47, .160, .164))],
                  hair, HD, seg=30, axis=(0, 0, 1), arc=(4, 176), solid=.004))
    blangkon_parts(P)
    # chin strap: the blangkon is a shell over a riding helmet
    hs2 = Surface(hd[0])
    web = mat("chin_strap", "#2A2D31", .7)
    for s in (1, -1):
        q = [hs2.hit((0, y, z), (s, dy, dz), .003)[0] for y, z, dy, dz in
             ((-.030, 1.455, -.1, 0), (-.035, 1.400, -.12, 0), (-.036, 1.340, -.1, 0), (-.034, 1.300, 0, -.35), (-.030, 1.290, 0, -1.2))]
        q.append(hs2.hit((0, -.030, 1.30), (0, 0, -1), .004)[0])
        P.append(tube("strap", q, .0095, web, HD, seg=8, sub=4, ref=(0, 1, 0), flat=.4, n=3))
    # hands + torch
    P += hand(rig, "R", skin, True)[0]
    hp, gc, F, d, p = hand(rig, "L", skin, True)
    P += hp
    W = {"hand.L": 1}
    tm, tm2 = mat("torch_body", "#E5432D", .4), mat("torch_ring", "#2A2D31", .4)
    ax = lambda x: gc + F * x
    P.append(loft("torch", [R(ax(-.075), .016), R(ax(-.070), .0175), R(ax(.055), .0175), R(ax(.066), .020), R(ax(.085), .031),
                            R(ax(.112), .034), R(ax(.116), .032)], tm, W, seg=18, sub=2, ref=(1, 0, 0)))
    for x, r in ((.108, .0365), (-.066, .0195), (.060, .0215)):
        P.append(loft("tring", [R(ax(x - .005), r - .003), R(ax(x - .004), r), R(ax(x + .004), r), R(ax(x + .005), r - .003)],
                      tm2, W, seg=18, sub=1, ref=(1, 0, 0)))
    P.append(ball("lens", ax(.114), (.029, .008, .029), mat("torch_light", "#FFF2B8", .2, emit=6), W, 18, 8))
    details.hero(rig, P)
    return rig.build("mas_jaga", P)


# =============================================================== KLITIH 1
def hoodie(rig, P, main, rib, dark, cord, k=1.0, emblem=None):
    H, C = {"hips": 1}, {"chest": 1}
    body = [R((0, .002, .775), .160 * k, .118 * k, 2.4, H), R((0, .002, .800), .168 * k, .124 * k, 2.4, H),
            R((0, .002, .825), .184 * k, .139 * k, 2.4, {"hips": .8, "spine": .2}),
            R((0, .002, .90), .181 * k, .137 * k, 2.4, {"spine": .85, "hips": .15}),
            R((0, 0, .98), .181 * k, .134 * k, 2.4, {"spine": .6, "chest": .4}),
            R((0, .002, 1.07), .190 * k, .137 * k, 2.4, C), R((0, .006, 1.14), .184 * k, .127 * k, 2.4, C),
            R((0, .010, 1.19), .142 * k, .108 * k, 2.2, C), R((0, .010, 1.22), .090, .085, 2.0, C)]
    fold = creases([((s * .13, -.06, .88), .12, 1) for s in (1, -1)] + [((0, 0, .85), .16, .5), ((.15, -.05, 1.08), .09, .7), ((-.15, -.05, 1.08), .09, .7)],
                   .0125, .003, 15, seed=k * 9)
    b = loft("torso", body, [main, rib], seg=48, sub=6, axis=(0, 0, 1), fmat=lambda v, u, i, j: int(i < 8),
             folds=lambda q, v, a: fold(q, v, a) * min(1, max(0, (q.z - .83) * 25)) * min(1, max(0, (1.2 - q.z) * 12)))
    P.append(b)
    sf = Surface(b)
    # kangaroo pocket: a raised patch projected on to the belly
    vs, fs, n = [], [], 12
    for lift in (.012, 0.0):
        for r in range(7):
            f = r / 6
            half = .118 if f < .35 else .118 - .048 * (f - .35) / .65
            for c in range(n + 1):
                e = -half + 2 * half * c / n
                edge = lift if 0 < c < n and 0 < r < 6 else 0
                vs.append(sf.hit((e * k, 0, .845 + .112 * f), (0, -1, 0), edge + .0015)[0])
        break
    for r in range(6):
        for c in range(n):
            q = r * (n + 1) + c
            fs.append((q, q + 1, q + n + 2, q + n + 1))
    P.append(make("pocket", vs, fs, dark, None, [{"spine": .9, "hips": .1}] * len(vs)))
    for s in (1, -1):
        a = [sf.hit((s * x, 0, z), (0, -1, 0), o)[0] for x, z, o in
             ((.036, 1.170, .010), (.040, 1.135, .008), (.043, 1.09, .008), (.042, 1.055 + .018 * s, .008))]
        P.append(tube("cord", a, .0052, cord, C, seg=8, sub=3, ref=(1, 0, 0)))
        P.append(ball("cordtip", a[-1], (.0075, .0075, .012), cord, C, 10, 6))
    return b, sf


def jeans(rig, P, m, rip_leg, skin, thread, end=.93, k=1.03, hem=None):
    P.append(pelvis(m))
    for t in "LR":
        L = leg(rig, t, m, k=k, hem=hem or m, bottom=end, flare=.064)
        P += L
        if t in rip_leg:
            sf = Surface(L[0])
            kn = rig.J["knee." + t]
            for dz, w, h in ((.045, .034, .017), (.002, .040, .020)):
                o = [(w * math.cos(a) * (1 + .12 * (i % 2)), h * math.sin(a) * (1 - .15 * (i % 2)))
                     for i, a in enumerate(2 * math.pi * q / 14 for q in range(14))]
                pts = [sf.hit((kn.x + x, 0, kn.z + dz + z), (0, -1, 0), .0018)[0] for x, z in o]
                wt = {"thigh." + t: .75, "shin." + t: .25} if dz > .02 else {"thigh." + t: .5, "shin." + t: .5}
                P.append(make("rip", pts, [tuple(range(14))], skin, None, [wt] * 14))
                for q in (-.35, .3):
                    s2 = [sf.hit((kn.x + x, 0, kn.z + dz + h * q), (0, -1, 0), .003)[0] for x in (-w, 0, w)]
                    P.append(tube("thread", s2, .0016, thread, wt, seg=5, sub=2, ref=(0, 0, 1)))


def helmet_parts(P, red=None, white=None):
    """Full-face helmet around the head centre (0, 0, 1.46)."""
    red, white = red or mat("joki_red", "#D7263D", .5), white or mat("joki_white", "#ECE9E2", .6)
    # helmet
    shell, chrome = mat("helm_shell", "#1B1C21", .22, coat=.6), mat("helm_visor", "#0B0E14", .05, .3, coat=1)
    HR = [(1.262, .128, .142, -.014), (1.268, .150, .170, -.016), (1.305, .180, .206, -.020), (1.365, .197, .224, -.016),
          (1.450, .205, .222, -.006), (1.535, .201, .214, .002), (1.615, .169, .180, .007), (1.675, .105, .114, .010),
          (1.700, .024, .026, .011)]
    # red/white racing stripes front to back
    sm = lambda v, u, i, j: ({34: 2, 35: 1, 36: 1, 37: 2, 10: 2, 11: 1, 12: 1, 13: 2}.get(j, 0) if i > 14 else (1 if i in (5, 6) else 0))
    hel = loft("helmet", [R((0, y, z), a, c, 2.1) for z, a, c, y in HR], [shell, red, white], HD, seg=48, sub=4,
               axis=(0, 0, 1), fmat=sm)
    P.append(hel)
    at = lambda z, e: next(R((0, a[3] + (c[3] - a[3]) * f, z), a[1] + (c[1] - a[1]) * f + e, a[2] + (c[2] - a[2]) * f + e, 2.1)
                           for a, c in zip(HR, HR[1:]) if a[0] <= z <= c[0] for f in [(z - a[0]) / (c[0] - a[0])])
    vz = (1.388, 1.42, 1.46, 1.50, 1.530)
    P.append(loft("visorframe", [at(z, .003) for z in (1.374, 1.40, 1.46, 1.51, 1.546)], mat("helm_trim", "#30323A", .5), HD,
                  seg=30, sub=3, axis=(0, 0, 1), arc=(-90 - 76, -90 + 76), solid=.005))
    P.append(loft("visor", [at(z, .007) for z in vz], chrome, HD, seg=30, sub=3, axis=(0, 0, 1), arc=(-90 - 70, -90 + 70),
                  solid=.006))
    vis = Surface(P[-1])
    # angry glare streaks read as "eyes" while the face stays hidden
    glare = mat("visor_glare", "#FF4B3A", .3, emit=1.6)
    for s in (1, -1):
        o = [(.022, -.014), (.050, -.013), (.092, .006), (.098, .024), (.060, .010)]
        q = [vis.hit((s * x, 0, 1.462 + z), (0, -1, 0), .005)[0] for x, z in o]
        P.append(make("glare", q, [tuple(range(5))[::s]], glare, None, [HD] * 5))
        c, n = Surface(hel).hit((0, -.01, 1.462), (s, -.10, 0), .010)
        P.append(loft("hinge", [R(c - n * .006, .026), R(c + n * .004, .026), R(c + n * .008, .020)], red, HD, seg=20, sub=1,
                      ref=(0, 0, 1)))
    hs = Surface(hel)
    for k in range(5):
        x = (k - 2) * .023
        c, n = hs.hit((x, 0, 1.322), (x * 3, -1, 0), .002)
        P.append(plate("vent", rrect(.010, .030, .45), .008, chrome, HD, M4(c, frame(n))))
    for s in (1, -1):
        c, n = hs.hit((s * .062, 0, 1.612), (s * .3, -1, .75), .003)
        P.append(plate("scoop", rrect(.030, .042, .4), .012, mat("helm_trim", "#30323A", .5), HD, M4(c, frame(n)), .003))
    P.append(loft("spoiler", [R((0, .150, 1.632), .062, .006, 3), R((0, .196, 1.640), .074, .009, 3), R((0, .232, 1.650), .066, .004, 3)],
                  red, HD, seg=16, sub=3, ref=(1, 0, 0)))


def build_joki():
    """Si Joki: the rider. Full-face helmet, black hoodie, ripped jeans, red accents."""
    rig = Rig()
    skin = mat("skin_klitih", "#A87350", .6)
    black, rib = mat("joki_hoodie", "#25262C", .92), mat("joki_rib", "#17181C", .95)
    panel, red = mat("joki_panel", "#34363E", .92), mat("joki_red", "#D7263D", .5)
    white = mat("joki_white", "#ECE9E2", .6)
    P, C = [], {"chest": 1}
    jeans(rig, P, mat("jeans", "#5F7596", .9), "L", skin, white)
    for t in "LR":
        P += sneaker(rig, t, mat("shoe_black", "#1E1F24", .6), white, red, white)
        P += arm(rig, t, [black, red], rib, k=1.1, fmat=lambda v, u, i, j: int(.30 < v < .37))
        P += hand(rig, t, mat("glove", "#2D2F36", .7), True)[0]
    b, sf = hoodie(rig, P, black, rib, panel, white)
    # hood bunched behind the neck
    pts = [(math.cos(a) * .118, .020 + math.sin(a) * .105, 1.205 + .022 * math.sin(a))
           for a in (math.radians(q) for q in (-62, -30, 10, 50, 90, 130, 170, 210, 242))]
    P.append(tube("hooddown", pts, [.016, .028, .036, .043, .050, .043, .036, .028, .016], black, C, seg=14, sub=4, ref=(0, 0, 1)))
    P.append(loft("hoodsag", [R((0, .125, 1.235), .070, .030, 2.2), R((0, .142, 1.200), .102, .046, 2.2), R((0, .150, 1.140), .100, .044, 2.2), R((0, .142, 1.085), .060, .030, 2.1),
                              R((0, .134, 1.066), .016, .012, 2)], black, C, seg=30, sub=6, axis=(0, 0, 1), folds=creases([((0, .15, 1.15), .12, 1)], .007, .002, 24, 4)))
    P += [loft("neck", [R((0, .012, 1.17), .072, .068, 2, C), R((0, .006, 1.225), .088, .088, 2, {"neck": 1}),
                        R((0, .000, 1.31), .112, .118, 2, HD)], rib, seg=18, axis=(0, 0, 1))]
    # back print: a generic lightning bolt, no real gang marks
    bolt = [(.012, .075), (-.040, -.008), (-.006, -.004), (-.022, -.075), (.042, .016), (.006, .012), (.034, .075)]
    P.append(make("bolt", [sf.hit((x * 1.7, 0, .965 + z * 1.35), (0, 1, 0), .004)[0] for x, z in bolt],
                  [(0, 1, 2, 5, 6), (2, 3, 4, 5)], red, None, [C] * 7))
    helmet_parts(P, red, white)
    details.joki(rig, P)
    return rig.build("si_joki", P)


# =============================================================== KLITIH 2
def build_boncenger():
    """Si Boncenger: the pillion. Hood up, masked, long shorts, sprocket on a belt."""
    rig = Rig()
    skin = mat("skin_klitih", "#A87350", .6)
    pur, rib = mat("bonc_hoodie", "#4B2E5E", .92), mat("bonc_rib", "#33203F", .95)
    panel, mus = mat("bonc_panel", "#5C3B72", .92), mat("bonc_mustard", "#E8A92C", .8)
    bone, ink = mat("bonc_print", "#F3EBD8", .8), mat("ink", "#17110E", .35)
    P, C = [], {"chest": 1}
    J = rig.J
    khaki = mat("shorts", "#5B5A48", .92)
    P.append(pelvis(khaki))
    for t, s in (("L", 1), ("R", -1)):
        L = leg(rig, t, khaki, k=1.10, bottom=.24, flare=.068, hem=mat("shorts_hem", "#474637", .92))
        P += L
        c, n = Surface(L[0]).hit((J["knee." + t].x, .0, .53), (s, .1, 0), .006)
        P.append(plate("cargo", rrect(.082, .090, .15), .016, mat("shorts_hem", "#474637", .92), {"thigh." + t: 1},
                       M4(c, frame(n)), .004))
        P.append(plate("flap", rrect(.088, .028, .2), .020, khaki, {"thigh." + t: 1}, M4(c + V((0, 0, .036)), frame(n)), .003))
        kn, an, S = J["knee." + t], J["ankle." + t], {"shin." + t: 1}
        P.append(loft("shin", [R(kn + V((0, 0, .02)), .048, .050, 2, {"thigh." + t: .5, "shin." + t: .5}), R(kn.lerp(an, .25), .046, .050, 2, S),
                               R(kn.lerp(an, .5) + V((0, .006, 0)), .046, .052, 2, S), R(kn.lerp(an, .9), .035, .038, 2, S),
                               R(an, .034, .036, 2, S)], skin, seg=18))
        P.append(loft("sock", [R((s * .085, .012, z), r, r + .004) for z, r in ((.12, .044), (.17, .049), (.188, .053), (.206, .054), (.212, .046))],
                      bone, S, seg=20, sub=2, axis=(0, 0, 1)))
        P += sneaker(rig, t, mus, bone, rib, ink)
        P += arm(rig, t, pur, rib, k=1.12, seg=22)
    b, sf = hoodie(rig, P, pur, rib, panel, mus)
    # head in the hood: only the eyes show
    hd = skull(skin)
    P += hd
    hs = Surface(hd[0])
    P += eyes(hs, mat("iris_dark", "#33211A", .3), ink, ink, z=1.440, slant=.42, brow_z=.044, brow_r=.011, open_=.78)
    # messy fringe under the hood
    hr = mat("hair", "#1C1614", .6)
    P.append(loft("haircap", [R((0, y, z), a + .004, c + .004, 2.15) for z, a, c, y in HEAD_RINGS[4:]], hr, HD, seg=32,
                  axis=(0, 0, 1), deform=lambda q, v, a: q + V((0, 0, (.085 if q.y < 0 else 0) * (1 - v) * min(1, -q.y / .08)))))
    for x0, x1, z1 in ((-.115, -.128, 1.500), (-.075, -.092, 1.492), (-.030, -.052, 1.484), (.018, -.004, 1.496), (.062, .046, 1.486), (.105, .100, 1.498)):
        lk = [hs.hit((x0 + (x1 - x0) * f, 0, 1.590 + (z1 - 1.590) * f), (x0 * 2, -1, 0), .010 - .004 * f)[0] for f in (0, .4, .75, 1)]
        P.append(tube("fringe", lk, [.026, .025, .017, .003], hr, HD, seg=10, sub=4, ref=(1, 0, 0), flat=.42))
    P.append(ball("nosebump", hs.hit((0, 0, 1.378), (0, -1, 0))[0], (.024, .022, .022), mus, HD, 14, 10))
    buff = loft("buff", [R((0, .004, 1.205), .092, .092, 2.1), R((0, -.004, 1.245), .092, .096, 2.1), R((0, -.020, 1.285), .118, .122, 2.1),
                      R((0, -.014, 1.335), .149, .152, 2.15), R((0, -.006, 1.385), .1665, .1700, 2.15),
                      R((0, -.005, 1.402), .1680, .1715, 2.15), R((0, -.005, 1.406), .162, .165, 2.15)],
             mus, HD, seg=36, sub=3, axis=(0, 0, 1))
    P.append(buff)
    bs = Surface(buff)
    # cartoon stitched grin on the mask
    grin = [bs.hit((x, 0, 1.325 + 1.9 * x * x), (x * 2, -1, 0), .002)[0] for x in (-.085, -.055, -.028, 0, .028, .055, .085)]
    P.append(tube("grin", grin, .0048, ink, HD, seg=8, sub=4, ref=(0, 0, 1)))
    for x in (-.072, -.048, -.024, 0, .024, .048, .072):
        z = 1.325 + 1.9 * x * x
        q = [bs.hit((x, 0, z + h), (x * 2, -1, 0), .003)[0] for h in (-.014, 0, .014)]
        P.append(tube("stitch", q, .0040, ink, HD, seg=6, sub=2, ref=(1, 0, 0)))
    # hood: swept front to back so the opening has a clean rim
    hw = [HD] * 9
    Y = [(-.140, .162, .186, 1.468), (-.110, .185, .210, 1.470), (-.050, .198, .220, 1.470), (.020, .200, .218, 1.468),
         (.090, .191, .206, 1.466), (.150, .152, .172, 1.462), (.205, .096, .118, 1.468), (.245, .045, .060, 1.480), (.262, .010, .012, 1.486)]
    hood = loft("hood", [R((0, y, z), a, c, 2.2, HD) for y, a, c, z in Y], [pur, rib], seg=36, sub=3, axis=(0, 1, 0),
                caps=(False, True), solid=.010, folds=creases([((0, .20, 1.40), .13, 1)], .006, .0035, 14, 8, (0, 1, 0)))
    P.append(hood)
    rim = [(.164 * math.cos(a), -.142 - .012 * math.sin(a), 1.468 + .188 * math.sin(a)) for a in (2 * math.pi * k / 20 for k in range(20))]
    P.append(tube("rim", rim, .0125, rib, HD, seg=10, sub=3, ref=(0, 1, 0), closed=True))
    P.append(loft("cowl", [R((0, .012, 1.165), .150, .118, 2.2, C), R((0, .008, 1.205), .140, .122, 2.1, C),
                           R((0, .000, 1.250), .134, .128, 2.1, {"chest": .4, "head": .6}), R((0, .000, 1.300), .142, .134, 2.1, HD)],
                  pur, seg=36, sub=6, axis=(0, 0, 1), caps=(False, False), folds=creases([((0, -.1, 1.22), .16, 1)], .006, .002, 26, 6)))
    # hands and the sprocket on a belt
    P += hand(rig, "L", skin)[0]
    hp, gc, F, d, p = hand(rig, "R", skin, True)
    P += hp
    W = {"hand.R": 1}
    belt, steel = mat("belt", "#6B4A2B", .7), mat("steel", "#AEB4BA", .35, .85)
    path = [gc - F * .050 + d * .006, gc, gc + F * .046, gc + F * .078 + V((0, 0, -.035)), gc + F * .080 + V((0, 0, -.12)),
            gc + F * .066 + V((0, 0, -.20))]
    P.append(tube("belt", path, [.013] * 6, belt, W, seg=10, sub=5, ref=p, flat=.32, n=4))
    ends = path[-1]
    N, r0, r1 = 14, .074, .091
    out, hole = [], []
    for i in range(N):
        for q, r in ((-.32, r0), (-.16, r1), (.16, r1), (.32, r0)):
            a = 2 * math.pi * (i + q) / N
            out.append((r * math.cos(a), r * math.sin(a)))
            hole.append((.030 * math.cos(a), .030 * math.sin(a)))
    B = rot("Z", -40)  # angled so the teeth read from the front and the side
    gcen = ends + V((0, 0, -.068))
    P.append(plate("gir", out, .012, steel, W, M4(gcen, B), hole=hole))
    for i in range(5):
        a = 2 * math.pi * (i + .5) / 5
        c = gcen + B @ V((.052 * math.cos(a), 0, .052 * math.sin(a)))
        P.append(ball("bolt", c, (.0095, .0075, .0075), mat("steel_dark", "#565C63", .4, .8), W, 10, 6))
    P.append(tube("loop", [ends + V((.006, 0, .02)), ends + V((.013, 0, -.018)), ends + V((0, 0, -.046)), ends + V((-.013, 0, -.018)),
                           ends + V((-.006, 0, .02))], .011, belt, W, seg=8, sub=4, ref=(0, 1, 0), flat=.4))
    details.boncenger(rig, P)
    return rig.build("si_boncenger", P)


BUILDERS = {"mas_jaga": build_hero, "si_joki": build_joki, "si_boncenger": build_boncenger}
