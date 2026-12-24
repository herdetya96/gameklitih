"""Second-pass detail for the characters: trims, stitching, accessories, faces.

Each function takes the rig and the parts list and appends to it. Parts are
found by the names the base builders gave them."""
import math
from kit import (R, Surface, V, ball, frame, loft, make, mat, plate, rot, stitch, text_on, tube)
from mathutils import Matrix

HD, C = {"head": 1}, {"chest": 1}


def get(P, name, k=0):
    return [o for o in P if o.name.split(".")[0] == name][k]


def M4(pos, b=None):
    m = (b or Matrix.Identity(3)).to_4x4()
    m.translation = V(pos)
    return m


def rr(w, h, r=.3, k=3):
    r *= min(w, h)
    o = []
    for cx, cz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(k + 1):
            a = math.radians(a0 + 90 * i / k)
            o.append((cx * (w / 2 - r) + r * math.cos(a), cz * (h / 2 - r) + r * math.sin(a)))
    return o


def patch(sf, origin, d, outline, lift, m, w, name="patch"):
    """Outline (u, z) laid on a surface, fanned from its centre so it follows curvature."""
    F = frame(d)
    pts = [sf.hit(V(origin) + F @ V((u, 0, z)), d, lift)[0] for u, z in outline]
    mid = [sf.hit(V(origin) + F @ V((u * .5, 0, z * .5)), d, lift)[0] for u, z in outline]
    c = sf.hit(origin, d, lift)[0]
    n = len(pts)
    fs = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [(n + i, n + (i + 1) % n, 2 * n) for i in range(n)]
    ob = make(name, pts + mid + [c], fs, m, None, [w] * (2 * n + 1))
    if ob.data.polygons[0].normal.dot(V(d)) < 0:
        ob.data.flip_normals()
    return ob


def outline_stitch(P, sf, origin, d, w, h, m, wt, n=6, size=.0014):
    F = frame(d)
    q = [V(origin) + F @ V((x * w / 2, 0, z * h / 2)) for x, z in ((-1, 1), (1, 1), (1, -1), (-1, -1), (-1, 1))]
    for a, b in zip(q, q[1:]):
        P += stitch(sf, [(a, d), (b, d)], m, wt, n, size)


def face(P, skin, dark, z, x, lids=True, folds=True):
    sf = Surface(get(P, "head"))
    for s in (1, -1):
        c, n = sf.hit((s * x, 0, z), (s * .22, -1, 0), -.004)
        B = frame(n)
        if lids:  # upper eyelid and lower bag
            up = [c + B @ V((.036 * math.cos(a), -.0085 - .003 * math.sin(a), .040 * math.sin(a))) for a in (math.radians(q) for q in (178, 150, 120, 90, 60, 30, 2))]
            P.append(tube("lid", up, [.003, .006, .0075, .008, .0075, .006, .003], skin, HD, seg=8, sub=3, ref=n))
    if folds:
        for s in (1, -1):
            q = [sf.hit((s * u, 0, w), (0, -1, 0), -.0005)[0] for u, w in ((.040, 1.372), (.060, 1.352), (.092, 1.322), (.090, 1.300))]
            P.append(tube("smile", q, [.001, .0028, .0026, .001], dark, HD, seg=6, sub=4, ref=(0, -1, 0)))
        P.append(tube("chin", [sf.hit((u, 0, 1.289 + 5 * u * u), (0, -1, 0), 0)[0] for u in (-.022, 0, .022)], [.001, .0028, .001], dark, HD, seg=6, sub=3, ref=(0, -1, 0)))


def nails(P, rig, t, m, grip):
    """Small pale plates on the outer side of each fingertip."""
    W = {"hand." + t: 1}
    F = V((0, -1, 0))
    tips = [o for o in P if o.name.split(".")[0] == "tip"]
    side = 1 if t == "L" else -1
    d = rig.arm_dir(t)
    a = math.radians(38)
    p = V((-side * math.cos(a), 0, -math.sin(a)))
    for o in tips:
        c = sum((v.co for v in o.data.vertices), V()) / len(o.data.vertices)
        if c.x * side < 0:
            continue
        out = (p * .9 - d * .2) if grip else (d * .55 - p * .75)
        out.normalize()
        P.append(ball("nail", c + out * .0058, (.0058, .0045, .0068), m, W, 8, 6, frame(out, F)))


def hero(rig, P):
    skin, dark = mat("skin_hero", "#B97A50"), mat("skin_hero_shade", "#9C5F3C")
    trim, silver = mat("vest_trim", "#1E2A2F"), mat("vest_reflective", "#DDE3E6")
    thread, gold = mat("thread_cream", "#F1E6C8", .8), mat("brass", "#D8A63A", .3, .85)
    ink, white = mat("ink", "#17110E", .35), mat("paper", "#F6F3EA", .7)
    face(P, skin, dark, 1.425, .064)
    vest, tor, both = Surface(get(P, "vest")), Surface(get(P, "torso")), Surface(get(P, "vest"), get(P, "torso"))
    # hair strands in brows and moustache
    hs, hair, hair2 = Surface(get(P, "head")), mat("hair", "#1C1614"), mat("hair_light", "#4A3A31", .6)
    for s in (1, -1):
        for k in range(5):
            u = .012 + .013 * k
            a = [hs.hit((s * (u + du), 0, 1.3405 - .016 * (u + du) / .07 + dz), (0, -1, 0), .0215 - .10 * u)[0] for du, dz in ((0, .006), (.010, .001), (.018, -.004))]
            P.append(tube("strand", a, [.0012, .0022, .0008], hair2, HD, seg=5, sub=2, ref=(0, -1, 0)))
    # shirt placket with wooden buttons
    P.append(tube("placket", [tor.hit((0, 0, z), (0, -1, 0), .001)[0] for z in (.81, .88, .95, 1.02, 1.09, 1.15)], .013, mat("lurik_navy", "#27364F"), {"spine": .6, "chest": .4}, seg=8,
                  sub=3, ref=(1, 0, 0), flat=.18, n=4))
    for z in (.835, .895, .955, 1.015, 1.075):
        c, n = tor.hit((0, 0, z), (0, -1, 0), .005)
        w = {"spine": 1} if z < .98 else C
        P.append(loft("button", [R(c, .0085), R(c + n * .004, .0085), R(c + n * .0045, .006)], mat("wood_button", "#7B4A25", .5), w, seg=12, sub=1, ref=(1, 0, 0)))
    # vest: lower pockets, zip edges, stitching, badge, name tag
    lime = mat("vest_lime", "#C6E32B")
    for s in (1, -1):
        d, o = V((s * .55, -1, 0)), V((s * .070, .0, .925))
        w = {"spine": 1}
        P.append(patch(vest, o, d, rr(.082, .072, .15), .006, lime, w, "pocket"))
        P.append(patch(vest, o + V((0, 0, .034)), d, rr(.088, .022, .3), .010, trim, w, "flap"))
        outline_stitch(P, vest, o, d, .074, .062, thread, w, 6)
        for k in range(20):
            z = .835 + .0165 * k
            try:
                c, n = vest.hit((s * .083, 0, z), (0, -1, 0), .003)
            except ValueError:
                continue
            P.append(ball("zip", c, (.0045, .0025, .0035), mat("steel", "#AEB4BA", .35, .85), C if z > .98 else {"spine": 1}, 6, 4))
    for z in (.862, .911, .958, 1.006):
        ring = [((0, 0, z), (math.cos(a), math.sin(a), 0)) for a in (math.radians(q) for q in range(-40, 221, 20))]
        P += stitch(vest, ring, thread, {"spine": 1} if z < .98 else C, 40, .0014, .0014)
    c = V((-.115, 0, 1.098))
    P.append(patch(vest, c, V((-.6, -1, 0)), rr(.050, .034, .3), .004, mat("badge_red", "#B8322A", .6), C, "badge"))
    try:
        P.append(text_on(vest, "RONDA", c, tuple(V((-.6, -1, 0)).normalized()), .013, white, C, .006))
    except ValueError:
        pass
    P.append(text_on(vest, "SIAGA 24 JAM", (0, .1, .935), (0, 1, 0), .024, trim, {"spine": 1}, .0025))
    # whistle on a cord
    q = [both.hit((x, 0, z), (0, -1, 0), .010)[0] for x, z in ((.050, 1.165), (.056, 1.11), (.046, 1.055), (.040, 1.01))]
    P.append(tube("cord", q, .003, mat("cord_red", "#D63A2E", .7), C, seg=6, sub=4, ref=(1, 0, 0)))
    P.append(ball("whistle", q[-1] + V((0, -.004, -.012)), (.011, .012, .014), gold, C, 14, 8))
    P.append(tube("mouthpiece", [q[-1] + V((0, -.004, -.004)), q[-1] + V((.022, -.006, -.002))], .0055, gold, C, seg=8, sub=1, ref=(0, 0, 1), n=4))
    # coiled HT lead to a shoulder mic
    h = vest.hit((.088, 0, 1.055), (.35, -1, 0), .018)[0]
    top = vest.hit((.112, 0, 1.150), (.3, -1, .3), .012)[0]
    a = h + V((.020, 0, .038))
    coil = []
    for k in range(49):
        f = k / 48
        b = a.lerp(top, f) + V((.012 * math.sin(math.pi * f), -.018 * math.sin(math.pi * f), 0))
        g = 2 * math.pi * 8 * f
        coil.append(b + V((.0055 * math.cos(g), .0055 * math.sin(g), 0)))
    P.append(tube("coil", coil, .0020, trim, C, seg=5, sub=1, ref="auto"))
    P.append(ball("mic", top, (.017, .013, .021), trim, C, 14, 8))
    # trousers: drawstring, pockets, keys
    pel = Surface(get(P, "pelvis"))
    for s in (1, -1):
        P.append(tube("draw", [pel.hit((s * .008, 0, .79), (0, -1, 0), .004)[0], pel.hit((s * .020, 0, .765), (0, -1, 0), .008)[0], pel.hit((s * .016, 0, .725), (0, -1, 0), .006)[0]], .0036, white,
                      {"hips": 1}, seg=6, sub=3, ref=(1, 0, 0)))
        P.append(patch(pel, V((s * .070, 0, .775)), V((s * .15, 1, 0)), [(-.032, .032), (.032, .032), (.032, -.022), (0, -.036), (-.032, -.022)], .004, mat("pants_pocket", "#30353C", .85), {"hips": 1}, "backpocket"))
        outline_stitch(P, pel, V((s * .070, 0, .784)), V((s * .15, 1, 0)), .055, .040, thread, {"hips": 1}, 5)
    k0 = pel.hit((-.11, 0, .80), (-1, -.35, 0), .010)[0]
    P.append(tube("ring", [k0 + V((0, .012 * math.cos(a), -.012 + .012 * math.sin(a))) for a in (2 * math.pi * i / 10 for i in range(10))], .0022, gold, {"hips": 1}, seg=6, sub=2, ref=(1, 0, 0), closed=True))
    for dy, L in ((-.010, .040), (.004, .048), (.014, .036)):
        P.append(tube("key", [k0 + V((0, dy * .4, -.022)), k0 + V((0, dy, -.022 - L))], [.0055, .0032], gold if dy < 0 else mat("steel", "#AEB4BA"), {"hips": 1}, seg=6, sub=1, ref=(0, 1, 0), flat=.5))
    # watch, prayer beads, agate ring
    J, dl, dr = rig.J, rig.arm_dir("L"), rig.arm_dir("R")
    F = V((0, -1, 0))
    w0 = J["wrist.L"] - dl * .022
    P.append(loft("watchband", [R(w0 - dl * .009, .030, .034), R(w0 - dl * .008, .032, .036), R(w0 + dl * .008, .031, .035), R(w0 + dl * .009, .029, .033)], ink, {"forearm.L": 1}, seg=20, sub=1, ref=F))
    out = V((math.cos(math.radians(38)), 0, math.sin(math.radians(38))))
    wc = w0 + out * .031
    P.append(loft("watch", [R(wc, .017), R(wc + out * .006, .017), R(wc + out * .008, .014)], gold, {"forearm.L": 1}, seg=18, sub=1, ref=F))
    P.append(loft("dial", [R(wc + out * .0078, .0135), R(wc + out * .0088, .0132)], white, {"forearm.L": 1}, seg=18, sub=1, ref=F))
    for g, L in ((.6, .010), (2.4, .007)):
        P.append(tube("hand", [wc + out * .0092, wc + out * .0092 + (F * math.cos(g) + dl * math.sin(g)) * L], .0012, ink, {"forearm.L": 1}, seg=5, sub=1, ref=out))
    w1, o2 = J["wrist.R"] - dr * .016, V((-out.x, 0, out.z))
    for i in range(18):
        g = 2 * math.pi * i / 18
        P.append(ball("bead", w1 + (F * math.cos(g) * .032 + o2 * math.sin(g) * .030), .0062, mat("bead", "#4A2514", .3), {"forearm.R": 1}, 8, 6))
    g0 = J["wrist.R"] + dr * .094 + F * .0106 - V((-math.cos(math.radians(38)) * -1, 0, -math.sin(math.radians(38)))) * .008
    P.append(ball("agate", g0, (.0085, .0085, .0085), mat("agate", "#C4331F", .08, coat=1), {"hand.R": 1}, 12, 8))
    nails(P, rig, "L", mat("nail", "#E2AE8B", .35), True)
    nails(P, rig, "R", mat("nail", "#E2AE8B", .35), True)
    # torch grip knurling and switch
    b = get(P, "torch")
    c0 = sum((v.co for v in b.data.vertices), V()) / len(b.data.vertices)
    ax = [o for o in P if o.name.split(".")[0] == "tring"]
    y = c0
    for k in range(7):
        q = V((y.x, y.y + .045 - .011 * k + .02, y.z))
        P.append(loft("knurl", [R(q, .0170), R(q + F * .0015, .0190), R(q + F * .0045, .0190), R(q + F * .006, .0170)], mat("torch_ring", "#2A2D31"), {"hand.L": 1}, seg=14, sub=1, ref=(1, 0, 0)))
    # blangkon border: isen dots
    cap = Surface(get(P, "blangkon"))
    for i in range(64):
        a = 2 * math.pi * i / 64
        dr_ = V((math.cos(a), math.sin(a), 0))
        try:
            c, n = cap.hit((0, .002, 1.517 - .27 * .19 * dr_.y), dr_, .001)
        except ValueError:
            continue
        P.append(ball("isen", c, (.0036, .0016, .0036), mat("batik_ink", "#2B1A14") if i % 2 else gold, HD, 6, 4, frame(n)))


def dashes_down(P, sf, x, d, zs, m, w, n=22):
    P += stitch(sf, [((x, 0, z), d) for z in zs], m, w, n, .0015)


def jeans(rig, P, thread, legs):
    pel = Surface(get(P, "pelvis"))
    H = {"hips": 1}
    den = mat("jeans", "#5F7596")
    for s in (1, -1):
        o, d = V((s * .072, 0, .770)), V((s * .15, 1, 0))
        P.append(patch(pel, o, d, [(-.036, .034), (.036, .034), (.036, -.022), (0, -.038), (-.036, -.022)], .004, den, H, "backpocket"))
        outline_stitch(P, pel, o + V((0, 0, .006)), d, .062, .046, thread, H, 6)
        P += stitch(pel, [(o + V((-.028, 0, .004)), d), (o + V((0, 0, -.012)), d), (o + V((.028, 0, .004)), d)], thread, H, 9, .0014, .005)
        P += stitch(pel, [((s * .150, 0, .800), (s * .8, -1, 0)), ((s * .105, 0, .780), (s * .4, -1, 0)), ((s * .085, 0, .80), (s * .3, -1, 0))], thread, H, 10, .0014)
        P.append(ball("rivet", pel.hit((s * .135, 0, .79), (s * .6, -1, 0), .001)[0], .0042, mat("brass", "#D8A63A", .3, .85), H, 8, 5))
    P += stitch(pel, [((.018, 0, .80), (0, -1, 0)), ((.018, 0, .745), (0, -1, 0)), ((0, 0, .720), (0, -1, 0))], thread, H, 9, .0014)
    for t in legs:
        s = 1 if t == "L" else -1
        L = Surface(get(P, "leg", 0 if t == "L" else 1))
        x = rig.J["knee." + t].x
        for side in (1, -1):
            P += stitch(L, [((x, 0, z), (side, .12, 0)) for z in (.70, .60, .50)], thread, {"thigh." + t: 1}, 16, .0015)
            P += stitch(L, [((x, 0, z), (side, .12, 0)) for z in (.38, .28, .17)], thread, {"shin." + t: 1}, 16, .0015)


def hoodie(P, sf, thread, wt=None):
    """Seams, pocket edge stitching, eyelets."""
    for s in (1, -1):
        P += stitch(sf, [((s * .064, 0, .965), (0, -1, 0)), ((s * .084, 0, .915), (0, -1, 0)), ((s * .112, 0, .872), (0, -1, 0))], thread, {"spine": 1}, 10, .0015, .015)
        c, n = sf.hit((s * .036, 0, 1.172), (0, -1, 0), .004)
        P.append(loft("eyelet", [R(c - n * .002, .009), R(c + n * .003, .009), R(c + n * .004, .006)], mat("steel", "#AEB4BA", .35, .85), C, seg=12, sub=1, ref=(1, 0, 0)))
    P += stitch(sf, [((x, 0, .965), (0, -1, 0)) for x in (-.064, 0, .064)], thread, {"spine": 1}, 12, .0015, .015)
    for d in (-1, 1):
        ring = [((0, 0, .838), (math.cos(a), math.sin(a), 0)) for a in (math.radians(q) for q in range(0, 361, 24))]
    P += stitch(sf, ring, thread, {"hips": .6, "spine": .4}, 54, .0014)


def shoes(rig, P, m, metal, heel):
    for t, k in (("L", 0), ("R", 1)):
        x, W = rig.J["ankle." + t].x, {"foot." + t: 1}
        up = Surface(get(P, "upper", k))
        for y in (-.062, -.078, -.095):
            for dx in (-.029, .029):
                c, n = up.hit((x + dx, y, .03), (dx * 6, -.25, 1), .002)
                P.append(ball("eyelet", c, .0042, metal, W, 8, 5))
        P.append(tube("bow", [(x, -.052, .098), (x - .024, -.060, .104), (x - .030, -.072, .092), (x, -.056, .096), (x + .030, -.072, .092), (x + .024, -.060, .104), (x, -.052, .098)], .0033, m, W, seg=6, sub=3,
                      ref=(0, 0, 1)))
        for s in (1, -1):  # generic side flash
            q = [up.hit((x, y, z), (s, 0, .1), .002)[0] for y, z in ((-.075, .048), (-.035, .050), (-.005, .072), (.020, .088))]
            P.append(tube("flash", q, [.003, .008, .006, .002], m, W, seg=8, sub=3, ref=(0, 0, 1), flat=.3))
        P.append(plate("heel", rr(.030, .045, .3), .006, heel, W, M4((x, .078, .075), rot("X", 14)), .001))
        so = Surface(get(P, "sole", k))
        for i in range(26):  # sidewall ribs
            a = 2 * math.pi * i / 26
            c, n = so.hit((x, -.036, .018), (math.cos(a) * .6, math.sin(a), 0), .000)
            P.append(tube("rib", [c + V((0, 0, -.008)), c + V((0, 0, .008))], .0022, mat("sole_rib", "#CFCBC0", .7), W, seg=5, sub=1, ref=(1, 0, 0)))


def joki(rig, P):
    red, white, trim = mat("joki_red", "#D7263D"), mat("joki_white", "#ECE9E2"), mat("helm_trim", "#30323A", .5)
    steel, thread = mat("steel", "#AEB4BA", .35, .85), mat("thread_tan", "#D09A4E", .8)
    sf, hel = Surface(get(P, "torso")), Surface(get(P, "helmet"))
    jeans(rig, P, thread, "LR")
    hoodie(P, sf, mat("thread_grey", "#5A5E69", .8))
    shoes(rig, P, white, steel, red)
    P.append(text_on(sf, "NGEBUT", (0, 0, 1.012), (0, -1, 0), .042, white, C, .004))
    # wallet chain
    pel = Surface(get(P, "pelvis"))
    a, b = pel.hit((.10, 0, .800), (.7, -1, 0), .012)[0], pel.hit((.10, 0, .790), (.8, 1, 0), .012)[0]
    for i in range(17):
        f = i / 16
        c = a.lerp(b, f) + V((.062 * math.sin(math.pi * f), 0, -.085 * math.sin(math.pi * f)))
        g = 2 * math.pi * (i % 2) / 4
        P.append(ball("link", c, (.0035, .0085, .0060) if i % 2 else (.0065, .0085, .0032), steel, {"hips": .7, "thigh.L": .3}, 8, 5))
    # helmet: rim seal, sponsor-style stickers, screws, chin strap
    for s in (1, -1):
        P.append(text_on(hel, "JOKI", (0, -.02, 1.345), (s, -.25, 0), .042, white, HD, .003))
        P.append(patch(hel, V((0, .10, 1.52)), V((s, .5, 0)), [(-.045, .012), (.040, .030), (.020, .004), (.048, -.008), (-.030, -.026), (-.008, -.004)], .003, red, HD, "decal"))
        c, n = hel.hit((0, -.01, 1.462), (s, -.10, 0), .018)
        for q in (0, 90):
            u = frame(n) @ V((math.cos(math.radians(q)), 0, math.sin(math.radians(q))))
            P.append(tube("slot", [c - u * .011, c + u * .011], .0022, steel, HD, seg=5, sub=1, ref=n))
        P.append(tube("strap", [(s * .085, -.03, 1.285), (s * .075, -.055, 1.235), (s * .035, -.085, 1.215), (0, -.092, 1.212)], .010, trim, HD, seg=8, sub=4, ref=(0, 1, 0), flat=.3))
    P.append(plate("buckle", rr(.026, .018, .2), .008, red, HD, M4((0, -.096, 1.212)), .001))
    P.append(text_on(hel, "13", (0, .1, 1.355), (0, 1, 0), .075, white, HD, .003))
    # gloves: knuckle guard, cuff strap
    for t, s in (("L", 1), ("R", -1)):
        d, F = rig.arm_dir(t), V((0, -1, 0))
        o = V((s * math.cos(math.radians(38)), 0, math.sin(math.radians(38))))
        w, W = rig.J["wrist." + t], {"hand." + t: 1}
        P.append(ball("guard", w + d * .068 + o * .018, (.042, .012, .017), trim, W, 18, 10, frame(o, d)))
        for k in range(4):
            P.append(ball("stud", w + d * .070 + o * .028 + F * (.028 - .0185 * k), .0072, red, W, 10, 6))
        P.append(loft("velcro", [R(w + d * .012 - d * .008, .031, .029), R(w + d * .012 - d * .007, .034, .031), R(w + d * .012 + d * .007, .035, .031), R(w + d * .012 + d * .008, .032, .029)], red, W, seg=18, sub=1, ref=F))


def boncenger(rig, P):
    mus, bone, ink = mat("bonc_mustard", "#E8A92C"), mat("bonc_print", "#F3EBD8"), mat("ink", "#17110E")
    steel, skin, dark = mat("steel", "#AEB4BA", .35, .85), mat("skin_klitih", "#A87350"), mat("skin_klitih_shade", "#86563A", .6)
    sf = Surface(get(P, "torso"))
    face(P, skin, dark, 1.440, .064, folds=False)
    hoodie(P, sf, mat("thread_mustard", "#C99022", .8))
    shoes(rig, P, bone, steel, ink)
    # back print: grumpy sprocket
    c, n = V((0, 0, 1.045)), 12
    o = []
    for i in range(n):
        for q, r in ((-.32, .062), (-.16, .078), (.16, .078), (.32, .062)):
            a = 2 * math.pi * (i + q) / n
            o.append((r * math.cos(a), r * math.sin(a)))
    P.append(patch(sf, c, V((0, 1, 0)), o, .0025, mus, C, "print"))
    for s in (1, -1):
        P.append(patch(sf, c + V((s * .024, 0, .010)), V((0, 1, 0)), [(-.015, .004), (.015, .010), (.014, -.010), (-.012, -.010)][::1], .0045, ink, C, "print"))
    P.append(tube("frown", [sf.hit((x, 0, 1.020 - 9 * x * x), (0, 1, 0), .0045)[0] for x in (-.030, -.015, 0, .015, .030)], .0045, ink, C, seg=6, sub=3, ref=(0, 1, 0), flat=.4))
    # cross-body bag
    bag, strap = mat("bag_black", "#23242A", .8), mat("bag_strap", "#3A3C45", .8)
    loop = []
    for k in range(22):
        a = 2 * math.pi * k / 22
        d = V((math.cos(a) * .86, math.sin(a), -math.cos(a) * .92))
        loop.append(sf.hit((0, .0, 1.045), d, .008)[0])
    P.append(tube("strap", loop, .016, strap, {"chest": .7, "spine": .3}, seg=8, sub=4, ref=(.72, 0, .69), flat=.25, n=4, closed=True))
    b, nn = sf.hit((.030, 0, 1.010), (.25, -1, 0), .034)
    B = frame(nn) @ rot("Y", 38)
    P.append(plate("bag", rr(.150, .092, .25), .055, bag, {"chest": .6, "spine": .4}, M4(b, B), .010, smooth=True))
    P.append(tube("zip", [b + B @ V((x, -.029, .020)) for x in (-.055, 0, .055)], .0028, mus, {"chest": .6, "spine": .4}, seg=6, sub=1, ref="auto"))
    P.append(plate("tab", rr(.010, .024, .3), .004, mus, {"chest": .6, "spine": .4}, M4(b + B @ V((.052, -.032, .008)), B)))
    P.append(plate("label", rr(.045, .020, .2), .003, bone, {"chest": .6, "spine": .4}, M4(b + B @ V((-.02, -.029, -.016)), B)))
    # shorts drawstring, sock stripes, plaster on the shin, wristbands
    pel = Surface(get(P, "pelvis"))
    for s, t in ((1, "L"), (-1, "R")):
        P.append(tube("draw", [pel.hit((s * .008, 0, .79), (0, -1, 0), .004)[0], pel.hit((s * .022, 0, .755), (0, -1, 0), .008)[0], pel.hit((s * .018, 0, .715), (0, -1, 0), .006)[0]], .0036, bone, {"hips": 1}, seg=6, sub=3, ref=(1, 0, 0)))
        for z in (.180, .192):
            P.append(loft("sockline", [R((s * .085, .012, z + dz), r, r + .004) for dz, r in ((-.004, .0505), (-.003, .0545), (.003, .0555), (.004, .0515))], mat("sock_purple", "#6B3FA0", .8), {"shin." + t: 1}, seg=18, sub=1, axis=(0, 0, 1)))
    sh = Surface(get(P, "shin"))
    c, n = sh.hit((.085, 0, .285), (.25, -1, 0), .002)
    for q in (45, -45):
        P.append(plate("plester", rr(.050, .014, .45), .003, mat("plaster", "#E9C6A0", .7), {"shin.L": 1}, M4(c, frame(n) @ rot("Y", q))))
    for t, k in (("L", mus), ("R", ink)):
        d, w = rig.arm_dir(t), rig.J["wrist." + t]
        c = w + d * .010
        P.append(loft("band", [R(c - d * .009, .029, .031), R(c - d * .007, .033, .035), R(c + d * .007, .034, .036), R(c + d * .009, .030, .032)], k, {"hand." + t: 1}, seg=16, sub=1, ref=(0, -1, 0)))
    nails(P, rig, "L", mat("nail2", "#D09F7E", .35), False)
    nails(P, rig, "R", mat("nail2", "#D09F7E", .35), True)
    # belt holes and buckle, grease ring on the sprocket
    g = get(P, "gir")
    gc = sum((v.co for v in g.data.vertices), V()) / len(g.data.vertices)
    W = {"hand.R": 1}
    Bz = rot("Z", -40)
    for i in range(10):
        a = 2 * math.pi * i / 10
        for sd in (-1, 1):
            P.append(ball("hole", gc + Bz @ V((.066 * math.cos(a), sd * .0062, .066 * math.sin(a))), (.0042, .0012, .0042), mat("steel_dark", "#565C63", .4, .8), W, 8, 4, Bz))
