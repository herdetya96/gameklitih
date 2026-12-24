"""Motorbikes. Each builder returns {"root", "body", "front", "wheelF", "wheelR"}.

Same axes as the characters (faces -Y), wheels touch z=0. "front" pivots on the
steering head and carries wheelF; wheels spin about their local X axis.
SEATS holds the contact points the riding poses solve against."""
import math
import bpy
from mathutils import Matrix, Vector
from characters import M4, rrect
import kit
from kit import R, Surface, V, ball, frame, loft, mat, plate, rot, stitch, text_on, tube

N = {}  # bikes are not skinned
AX_F, AX_R, WR = V((0, -.66, .265)), V((0, .56, .265)), .265
HEAD = V((0, -.44, .86))

# hip = hip joint, feet = ankle joints, grip = handlebar grip centres (left side; right is mirrored)
SEATS = {
    "bebek": {"hip": (0, .10, .775), "foot": (.150, -.13, .375), "grip": (.265, -.335, .985)},
    "matic": {"hip": (0, .02, .780), "foot": (.105, -.27, .415), "grip": (.265, -.345, .975)},
    "matic_pillion": {"hip": (0, .375, .835), "foot": (.170, .16, .430)},
}


def join(name, parts, origin=(0, 0, 0)):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    o = parts[0]
    o.vertex_groups.clear()
    o.name = o.data.name = name
    o.data.transform(Matrix.Translation(-V(origin)))
    o.location = origin
    return o


def ring(name, c, r, thick, m, wide=1.0, n=2.0, k=20, seg=12):
    """Torus around the X axis."""
    c = V(c)
    pts = [c + V((0, math.cos(a) * r, math.sin(a) * r)) for a in (2 * math.pi * i / k for i in range(k))]
    return tube(name, pts, thick, m, N, seg=seg, sub=3, ref=(1, 0, 0), flat=1 / wide, n=n, closed=True)


def disc(name, c, r, half, m, seg=24, bevel=.006):
    c = V(c)
    x = V((1, 0, 0))
    return loft(name, [R(c - x * half, r - bevel), R(c - x * (half - bevel), r), R(c + x * (half - bevel), r), R(c + x * half, r - bevel)],
                m, N, seg=seg, sub=1, ref=(0, 1, 0))


def wheel(name, c, rim, wire, hub):
    c = V(c)
    P = [ring("tyre", c, WR - .046, .046, mat("tyre", "#17181A", .9), 1.0, 2.3, 24, 14),
         ring("rim", c, WR - .092, .017, rim, 1.7, 3, 24, 10), disc("hub", c, .040, .055, hub, 16), disc("axle", c, .014, .085, hub, 10)]
    tread(P, c, mat("tyre", "#17181A", .9))
    r = WR - .088
    if wire:
        for i in range(20):
            a, b = 2 * math.pi * i / 20, 2 * math.pi * (i + (1.6 if i % 2 else -1.6)) / 20
            s = .034 * (1 if i % 4 < 2 else -1)
            P.append(tube("spoke", [c + V((s, .036 * math.cos(b), .036 * math.sin(b))), c + V((0, r * math.cos(a), r * math.sin(a)))],
                          .0032, rim, N, seg=5, sub=1, ref="auto"))
    else:
        for i in range(5):
            a = 2 * math.pi * i / 5
            for d in (-.17, .17):
                P.append(tube("spoke", [c + V((0, .030 * math.cos(a), .030 * math.sin(a))), c + V((0, r * math.cos(a + d), r * math.sin(a + d)))],
                              [.016, .011], rim, N, seg=8, sub=1, ref=(1, 0, 0)))
        P.append(disc("brake", c + V((.050, 0, 0)), .098, .003, mat("steel", "#AEB4BA", .35, .85), 28, .001))
        dk = mat("steel_dark", "#565C63", .4, .8)
        for i in range(24):
            a, q = 2 * math.pi * i / 24, (.070, .080, .089)[i % 3]
            P.append(disc("hole", c + V((.0535, q * math.cos(a), q * math.sin(a))), .0042, .0008, dk, 8, .0001))
    bolts(P, [c + V((s * .055, .026 * math.cos(a), .026 * math.sin(a))) for s in (1,) for a in (0, 1.57, 3.14, 4.71)], (1, 0, 0), .006, mat("steel", "#AEB4BA", .35, .85))
    P.append(tube("valve", [c + V((.012, 0, WR - .080)), c + V((.020, 0, WR - .112))], .004, mat("rubber", "#1B1C1E", .9), N, seg=6, sub=1, ref=(0, 1, 0)))
    return join(name, P, c)


def tread(P, c, m):
    """Chevron blocks around the tyre crown plus sidewall lettering ridges."""
    if kit.LITE:
        return
    for i in range(44):
        a = 2 * math.pi * i / 44
        for s in (1, -1):
            b = a + (.035 if s > 0 else 0)
            q = [c + V((s * x, math.cos(b + s * 0 + x * 2.2) * r, math.sin(b + x * 2.2) * r)) for x, r in ((.004, WR + .0015), (.018, WR - .001), (.033, WR - .012))]
            P.append(tube("block", q, [.0042, .0046, .0036], m, N, seg=5, sub=1, ref=(1, 0, 0)))


def bolts(P, pts, n, r, m):
    n = V(n)
    for p in pts:
        p = V(p)
        P.append(loft("bolt", [R(p, r), R(p + n * r * .9, r), R(p + n * r * 1.1, r * .7)], m, N, seg=6, sub=1, ref=(0, 1, 0) if abs(n.y) < .8 else (1, 0, 0)))


def cable(P, pts, m, r=.0045):
    P.append(tube("cable", pts, r, m, N, seg=6, sub=5, ref="auto"))


def bars(P, y, z, grip_y, grip_z, m, rubber, mirrors=None):
    for s in (1, -1):
        g = V((s * .265, grip_y, grip_z))
        P.append(tube("bar", [(0, y, z), (s * .10, y, z + .008), (s * .19, grip_y - .012, grip_z), g + V((s * .07, .006, 0))], .0115, m, N,
                      seg=10, sub=4, ref=(0, 0, 1)))
        P.append(tube("grip", [g - V((s * .062, 0, 0)), g + V((s * .066, .004, 0))], .0165, rubber, N, seg=12, sub=1, ref=(0, 0, 1)))
        P.append(ball("gripend", g + V((s * .070, .004, 0)), (.008, .019, .019), rubber, N, 12, 8))
        P.append(tube("lever", [g + V((-s * .085, -.018, -.004)), g + V((-s * .05, -.050, -.010)), g + V((s * .045, -.060, -.012))], .0055, m, N, seg=8,
                      ref=(0, 0, 1)))
        if mirrors:
            q = g + V((s * .035, -.055, .155))
            P.append(tube("mstem", [g + V((-s * .072, -.01, .012)), g + V((-s * .055, -.035, .08)), q], .006, m, N, seg=8, ref=(1, 0, 0)))
            P.append(ball("mirror", q, (.052, .016, .036), mirrors, N, 18, 10))
            P.append(ball("glass", q + V((0, .009, 0)), (.044, .010, .029), mat("mirror_glass", "#C9D8E2", .06, .9), N, 18, 8))


def fender(c, m, a0, a1, wide=.062, gap=.022):
    """Open channel hugging the tyre between two angles (deg, 0 = back, 90 = top)."""
    c, r = V(c), WR + gap
    pts = [c + V((0, math.cos(a) * r, math.sin(a) * r)) for a in (math.radians(a0 + (a1 - a0) * i / 8) for i in range(9))]
    return tube("fender", pts, [wide * .82] + [wide] * 7 + [wide * .82], m, N, seg=16, sub=3, ref=(1, 0, 0), flat=.30, n=2.6)


def assemble(name, body, front, wf, wr):
    root = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(root)
    b, f = join(name + "_body", body), join(name + "_front", front, HEAD)
    w1, w2 = wf, wr
    b.parent = root
    f.parent = root
    w2.parent = root
    w1.parent = f
    w1.location = AX_F - HEAD
    return {"root": root, "body": b, "front": f, "wheelF": w1, "wheelR": w2}


def _get(P, n, k=0):
    return [o for o in P if o.name.split(".")[0] == n][k]


def bebek_details(B, F):
    chrome, dark, rubber = mat("chrome", "#D5DADD", .16, .95), mat("bike_dark", "#26282C", .6), mat("rubber", "#1B1C1E", .9)
    cream, teal, steel = mat("bebek_cream", "#F2E7CC", .4), mat("bebek_teal", "#1F7F78", .32), mat("steel_dark", "#565C63", .4, .8)
    gold, white, red = mat("brass", "#D8A63A", .3, .85), mat("paper", "#F6F3EA", .7), mat("badge_red", "#B8322A", .6)
    fr, seat = Surface(_get(B, "frame")), Surface(_get(B, "seat"))
    # seat piping, quilting, buttons
    pip = [seat.hit((0, y, .672), (s, 0, -.12), .002)[0] for s, ys in ((1, (-.03, .1, .25, .38, .46)), (-1, (.46, .38, .25, .1, -.03))) for y in ys]
    B.append(tube("piping", pip, .0055, cream, N, seg=7, sub=4, ref=(0, 0, 1), closed=True))
    for y in (.06, .14, .22, .30, .38):
        B.append(tube("quilt", [seat.hit((x, y, .67), (x * 3, 0, 1), .0005)[0] for x in (-.085, -.04, 0, .04, .085)], .0028, mat("seat_seam", "#4A2614", .8), N, seg=6, sub=3, ref=(0, 1, 0)))
    # side-cover badges, pinstripes, bolts
    for s in (1, -1):
        cov = Surface(_get(B, "sidecover", 0 if s > 0 else 1))
        B.append(text_on(cov, "RONDA", (0, .17, .545), (s, 0, 0), .040, red, N, .0015))
        B.append(text_on(cov, "70", (0, .17, .508), (s, 0, 0), .030, dark, N, .0015))
        bolts(B, [cov.hit((0, y, .535), (s, 0, 0), .0)[0] for y in (.085, .255)], (s, 0, 0), .006, chrome)
        for dz in (0, .012):
            q = [fr.hit((0, y, z + dz), (s, 0, .1), .0015)[0] for y, z in ((.30, .585), (.42, .597), (.55, .607), (.66, .612))]
            B.append(tube("pin", q, .0026, cream, N, seg=5, sub=3, ref=(0, 0, 1)))
        sh = Surface(_get(B, "shield", 0 if s > 0 else 1))
        q = [sh.hit((s * x, -.4, z), (0, -1, 0), .002)[0] for x, z in ((.090, .77), (.130, .70), (.165, .60), (.170, .48), (.150, .38))]
        B.append(tube("trimline", q, .0045, teal, N, seg=6, sub=4, ref=(0, 0, 1)))
        bolts(B, [sh.hit((s * x, -.4, z), (0, -1, 0), 0)[0] for x, z in ((.075, .74), (.085, .40))], (0, -1, 0), .0075, chrome)
        for k in range(9):  # shock springs
            f = k / 8
            c = V((s * .0985, .455 + .070 * f, .53 - .20 * f))
            B.append(ring("coil", c, .001, .001, chrome, k=3, seg=3) if False else loft("coil", [R(c, .021), R(c + V((0, .002, -.006)), .029), R(c + V((0, .004, -.012)), .021)], chrome, N, seg=12, sub=1, ref=(1, 0, 0)))
        for i in range(4):
            B.append(ring("pegrib", (s * (.10 + .032 * i), -.115, .278), .0185, .003, rubber, 1.2, 2, 10, 5))
        # rear mirrors of the crate: rack ties
        B.append(tube("tie", [(s * .075, .665, .69), (s * .075, .720, .74), (s * .075, .665, .786), (s * .075, .610, .74), (s * .075, .665, .69)], .0035, red, N, seg=5, sub=3, ref=(1, 0, 0)))
    # engine: cover, bolts, carb, plug lead, kick starter, gear lever, stand
    B.append(disc("cover", (.088, .01, .345), .070, .012, chrome, 28, .004))
    B.append(disc("cover", (-.088, .01, .345), .064, .012, chrome, 28, .004))
    for s in (1, -1):
        bolts(B, [(s * .100, .01 + .055 * math.cos(a), .345 + .055 * math.sin(a)) for a in (i * math.pi / 3 for i in range(6))], (s, 0, 0), .0055, steel)
    B.append(ball("carb", (0, -.10, .435), (.034, .030, .030), steel, N, 14, 8))
    cable(B, [(.012, -.262, .372), (.03, -.27, .42), (.02, -.20, .47), (0, -.12, .48)], rubber, .0055)
    B.append(tube("kick", [(-.095, .06, .33), (-.150, .08, .36), (-.155, .16, .47)], .0085, chrome, N, seg=8, sub=4, ref="auto"))
    B.append(tube("kickpad", [(-.150, .160, .47), (-.205, .160, .472)], .012, rubber, N, seg=10, sub=1, ref=(0, 0, 1)))
    B.append(tube("gear", [(.10, -.02, .30), (.125, -.10, .305), (.130, -.20, .335), (.175, -.20, .335)], .007, chrome, N, seg=8, sub=4, ref="auto"))
    B.append(tube("stand", [(.06, .10, .30), (.13, .20, .22), (.15, .34, .20)], .010, dark, N, seg=8, sub=3, ref="auto"))
    for i in range(9):  # muffler heat shield slots
        B.append(tube("slot", [(-.176, .24 + .035 * i, .200 + .0040 * i), (-.180, .24 + .035 * i, .240 + .0040 * i)], .004, steel, N, seg=5, sub=1, ref=(0, 1, 0)))
    B.append(plate("flap", rrect(.125, .110, .15), .006, rubber, N, M4((0, .800, .200), rot("X", -8)), .001))
    B.append(tube("taillead", [(0, .60, .53), (.02, .70, .53), (0, .78, .54)], .004, rubber, N, seg=5, ref="auto"))
    # front: cables, switchgear, speedo face, headlight ring, fender badge
    cable(F, [(-.19, -.345, .985), (-.17, -.47, 1.03), (-.07, -.52, .99), (-.045, -.50, .86), (-.05, -.44, .72)], rubber)
    cable(F, [(.20, -.345, .985), (.18, -.48, 1.02), (.08, -.53, .98), (.05, -.51, .84), (.04, -.44, .70)], rubber)
    cable(F, [(.17, -.40, .985), (.13, -.60, .96), (.09, -.68, .60), (.075, -.66, .33)], rubber)
    for s in (1, -1):
        F.append(ball("switch", (s * .185, -.345, .986), (.020, .022, .022), dark, N, 14, 8))
        F.append(ball("btn", (s * .185, -.324, .992), (.006, .005, .006), red if s > 0 else gold, N, 8, 6))
        for i in range(7):
            F.append(ring("griprib", (s * (.216 + .015 * i), -.335, .985), .0165, .0022, rubber, 1, 2, 12, 5))
    F.append(ball("speedface", (0, -.402, 1.013), (.034, .030, .010), white, N, 18, 8))
    F.append(tube("needle", [(0, -.402, 1.0235), (.016, -.386, 1.0235)], .0018, red, N, seg=5, sub=1, ref=(0, 0, 1)))
    F.append(loft("rim2", [R((0, -.569, .949), .072), R((0, -.578, .949), .072), R((0, -.580, .949), .064)], chrome, N, seg=26, sub=1, ref=(1, 0, 0), caps=(False, False)))
    F.append(tube("feather", [(0, -.93, .43), (0, -.90, .50), (0, -.84, .555)], [.004, .010, .004], chrome, N, seg=8, sub=4, ref=(1, 0, 0), flat=.5))
    F.append(plate("sign", rrect(.150, .060, .2), .006, mat("vest_lime", "#C6E32B"), N, M4((0, -.838, .800)), .001))
    F.append(text_on(Surface(F[-1]), "JAGA WARGA", (0, -.84, .800), (0, -1, 0), .021, mat("ink", "#17110E", .35), N, .0015))


def matic_details(B, F):
    red, white, dark = mat("joki_red", "#D7263D", .5), mat("joki_white", "#ECE9E2", .6), mat("bike_dark", "#26282C", .6)
    rubber, chrome, steel = mat("rubber", "#1B1C1E", .9), mat("chrome", "#D5DADD", .16, .95), mat("steel_dark", "#565C63", .4, .8)
    body, seat, ap = Surface(_get(B, "tailbody")), Surface(_get(B, "seat")), Surface(_get(B, "apron"))
    pip = [seat.hit((0, y, z), (s, 0, -.15), .0015)[0] for s, ys in ((1, ((-.05, .652), (.10, .663), (.24, .695), (.44, .728), (.58, .746))), (-1, ((.58, .746), (.44, .728), (.24, .695), (.10, .663), (-.05, .652)))) for y, z in ys]
    B.append(tube("piping", pip, .0048, red, N, seg=7, sub=4, ref=(0, 0, 1), closed=True))
    for y in (.02, .08, .14, .33, .39, .45):
        B.append(tube("quilt", [seat.hit((x, y, .69), (x * 3, 0, 1), .0005)[0] for x in (-.08, -.04, 0, .04, .08)], .0024, red, N, seg=5, sub=3, ref=(0, 1, 0)))
    for s in (1, -1):
        B.append(text_on(body, "BRONG", (0, .20, .565), (s, 0, .05), .062, white, N, .002))
        o = [(-.02, .010), (.10, .026), (.09, .012), (.17, .020), (.03, -.016), (.05, -.002)]
        q = [body.hit((0, .44 + s * 0 + u, .610 + z), (s, 0, 0), .002)[0] for u, z in o]
        B.append(kit.make("flash", q, [tuple(range(6))[::s]], white, None, None))
        bolts(B, [body.hit((0, y, z), (s, 0, 0), 0)[0] for y, z in ((.02, .40), (.02, .56), (.58, .645))], (s, 0, 0), .006, steel)
        for k in range(8):
            f = k / 7
            c = V((.112, .455 + .09 * f, .565 - .20 * f))
            if s > 0:
                B.append(loft("coil", [R(c, .022), R(c + V((0, .002, -.007)), .031), R(c + V((0, .005, -.014)), .022)], red, N, seg=12, sub=1, ref=(1, 0, 0)))
        for i in range(4):
            B.append(ring("pegrib", (s * (.13 + .026 * i), .175, .33), .0165, .003, rubber, 1.2, 2, 10, 5))
        # apron vents and shut lines
        for i in range(3):
            q = [ap.hit((s * x, -.4, z - .024 * i), (0, -1, 0), .001)[0] for x, z in ((.050, .520), (.110, .535))]
            B.append(tube("vent", q, .006, dark, N, seg=6, sub=1, ref=(0, 0, 1)))
    B.append(text_on(ap, "13", (0, -.4, .845), (0, -1, 0), .050, white, N, .002))
    B.append(tube("hook", [(0, -.375, .70), (0, -.335, .69), (0, -.330, .72)], .006, red, N, seg=7, ref=(1, 0, 0)))
    B.append(ball("ignition", (.045, -.395, .80), (.014, .012, .014), chrome, N, 12, 8))
    # crankcase fins, bolts, kick lever, stand, exposed wiring where the covers were removed
    bolts(B, [(.128, .36 + .052 * math.cos(a), .292 + .046 * math.sin(a)) for a in (i * math.pi / 3 for i in range(6))], (1, 0, 0), .0055, steel)
    B.append(tube("kick", [(.128, .30, .27), (.155, .36, .26), (.160, .50, .245)], .008, steel, N, seg=8, sub=3, ref="auto"))
    B.append(tube("stand", [(.05, .06, .26), (.14, .10, .20), (.16, .22, .18)], .009, dark, N, seg=8, sub=3, ref="auto"))
    for k, c in enumerate((red, mat("wire_yellow", "#E8C22C", .5), mat("wire_blue", "#2C6FC9", .5))):
        cable(B, [(-.10 - .006 * k, .10, .42), (-.13, .20 + .02 * k, .39), (-.11, .32, .43 + .01 * k), (-.09, .42, .47)], c, .0032)
    a, b = V((-.152, .28, .262)), V((-.180, .800, .480))
    ax = (b - a).normalized()
    for i in range(3):  # exhaust clamps and rivets
        c = a.lerp(b, .22 + .28 * i)
        B.append(loft("clamp", [R(c, .053), R(c + ax * .001, .0585), R(c + ax * .013, .0585), R(c + ax * .014, .053)], steel, N, seg=20, sub=1, ref=(1, 0, 0)))
    B.append(plate("exlabel", rrect(.075, .030, .2), .004, red, N, M4(a.lerp(b, .62) + V((-.056, 0, 0)), rot("X", 23) @ rot("Z", 90)), .0005))
    cable(F, [(-.19, -.36, .975), (-.17, -.48, 1.00), (-.06, -.52, .93), (-.04, -.50, .80)], rubber)
    cable(F, [(.19, -.36, .975), (.17, -.49, 1.00), (.10, -.60, .80), (.085, -.64, .34)], rubber)
    F.append(plate("caliper", rrect(.055, .085, .3), .030, red, N, M4((.055, -.575, .300), rot("X", 20) @ rot("Z", 90)), .004))
    for s in (1, -1):
        F.append(ball("switch", (s * .182, -.352, .975), (.019, .021, .020), dark, N, 14, 8))
        F.append(ball("btn", (s * .182, -.331, .982), (.005, .005, .005), white, N, 8, 6))
        for i in range(7):
            F.append(ring("griprib", (s * (.216 + .015 * i), -.345, .975), .0165, .0022, dark, 1, 2, 12, 5))
        F.append(tube("forkcap", [(s * .076, -.585, .455), (s * .0755, -.572, .475)], .029, chrome, N, seg=12, sub=1, ref=(1, 0, 0)))
        # stubs where the mirrors were cut off
        F.append(tube("stub", [(s * .195, -.355, .985), (s * .195, -.360, 1.015)], .006, steel, N, seg=7, sub=1, ref=(1, 0, 0)))


# =========================================================== hero's underbone
def build_bebek():
    """Old step-through 'bebek': teal and cream, leg shield, basket, kentongan, beacon."""
    teal, cream = mat("bebek_teal", "#1F7F78", .32, coat=.5), mat("bebek_cream", "#F2E7CC", .4, coat=.3)
    chrome, dark = mat("chrome", "#D5DADD", .16, .95), mat("bike_dark", "#26282C", .6)
    seat, rubber = mat("seat_brown", "#6A3A22", .7), mat("rubber", "#1B1C1E", .9)
    amber = mat("beacon", "#FF9A1F", .3, emit=3.5)
    B, F = [], []
    X = (1, 0, 0)
    # spine: steering head down through the step and up under the seat
    B.append(loft("frame", [R((0, -.425, .84), .046, .050), R((0, -.375, .68), .050, .058), R((0, -.285, .515), .060, .066), R((0, -.130, .455), .072, .070),
                            R((0, .04, .500), .098, .088, 2.3), R((0, .20, .560), .118, .100, 2.4), R((0, .42, .575), .110, .088, 2.4),
                            R((0, .66, .600), .070, .052, 2.2), R((0, .74, .612), .030, .024, 2.2)], teal, N, seg=26, sub=4, ref=X))
    for s in (1, -1):  # leg shields
        B.append(loft("shield", [R((s * .070, -.452, .815), .040, .013, 3), R((s * .105, -.440, .72), .068, .015, 3), R((s * .135, -.415, .56), .082, .016, 3),
                                 R((s * .140, -.375, .40), .076, .016, 3), R((s * .130, -.335, .315), .050, .012, 3)], cream, N, seg=22, sub=4, ref=X))
        B.append(ball("sidecover", (s * .098, .17, .535), (.030, .105, .072), cream, N, 20, 12))
        B.append(tube("shock", [(s * .098, .45, .55), (s * .100, .53, .30)], .021, chrome, N, seg=12, sub=6, ref=(0, 1, 0)))
        B.append(tube("swing", [(s * .078, .14, .33), (s * .080, .56, .265)], .016, dark, N, seg=10, ref=(0, 0, 1)))
        B.append(tube("peg", [(s * .07, -.115, .278), (s * .215, -.115, .278)], .017, rubber, N, seg=10, ref=(0, 0, 1)))
        B.append(tube("rackside", [(s * .075, .46, .665), (s * .090, .60, .690), (s * .085, .80, .695), (0, .835, .695)], .0085, chrome, N, seg=8, sub=4,
                      ref=(0, 0, 1)))
        B.append(ball("winkR", (s * .115, .765, .575), (.026, .024, .026), amber, N, 14, 10))
    for y in (.60, .67, .74):
        B.append(tube("rackbar", [(-.086, y, .694), (.086, y, .694)], .006, chrome, N, seg=8, ref=(0, 0, 1)))
    # engine
    B.append(ball("crank", (0, -.02, .345), (.098, .115, .082), mat("engine", "#9DA3A8", .45, .7), N, 22, 14))
    for i in range(5):
        c = V((0, -.135 - .024 * i, .355))
        B.append(loft("fin", [R(c, .062, .056, 3), R(c + V((0, -.012, 0)), .062, .056, 3)], mat("engine", "#9DA3A8", .45, .7), N, seg=16, sub=1, ref=X))
    B.append(tube("pipe", [(-.05, -.23, .33), (-.075, -.25, .24), (-.115, -.12, .19), (-.135, .12, .205)], .016, chrome, N, seg=12, sub=5, ref="auto"))
    B.append(loft("muffler", [R((-.135, .10, .204), .018), R((-.140, .18, .212), .036), R((-.150, .62, .262), .036), R((-.151, .66, .267), .022)], chrome, N, seg=18,
                  ref=X))
    B.append(tube("chain", [(.092, .02, .36), (.097, .30, .315), (.092, .58, .265)], .042, teal, N, seg=16, sub=4, ref=(0, 0, 1), flat=.28, n=3))
    # seat
    B.append(loft("seat", [R((0, -.075, .655), .050, .018, 2.4), R((0, -.03, .665), .092, .036, 2.5), R((0, .10, .672), .118, .043, 2.6),
                           R((0, .30, .680), .124, .046, 2.6), R((0, .44, .690), .112, .042, 2.5), R((0, .485, .690), .070, .022, 2.3)], seat, N, seg=26, sub=4,
                  ref=X))
    B.append(fender(AX_R, teal, 12, 118, .070, .030))
    # tail light + plate (AB = Yogyakarta; 1755 = the year the sultanate was founded)
    B.append(ball("tail", (0, .800, .555), (.044, .026, .030), mat("tail_red", "#FF2A2A", .25, emit=2.5), N, 18, 10))
    B.append(plate("plate", rrect(.170, .068, .15), .007, mat("plate_white", "#F3F3EF", .5), N, M4((0, .842, .470), rot("X", -14)), .001))
    B.append(text_on(Surface(B[-1]), "AB 1755", (0, .85, .470), (0, 1, 0), .046, mat("ink", "#17110E", .35), N, .002))
    # kentongan (bamboo slit drum) strapped to the rack
    bam, bam2 = mat("bamboo", "#C9A050", .6), mat("bamboo_dark", "#6B4A1E", .7)
    a, b = V((-.150, .665, .735)), V((.150, .665, .735))
    B.append(loft("kentong", [R(a, .034), R(a.lerp(b, .02), .045), R(a.lerp(b, .30), .042), R(a.lerp(b, .33), .047), R(a.lerp(b, .36), .042), R(a.lerp(b, .66), .042),
                              R(a.lerp(b, .69), .047), R(a.lerp(b, .72), .042), R(a.lerp(b, .98), .045), R(b, .034)], bam, N, seg=20, sub=2, ref=(0, 1, 0)))
    B.append(plate("slit", rrect(.150, .018, .5), .010, bam2, N, M4((0, .665, .776), rot("X", 90))))
    for x in (-.075, .075):
        B.append(ring("strap", (x, .665, .735), .047, .006, rubber, 1.8, 2, 14, 8))
    # beacon on a short pole
    B.append(tube("pole", [(.0, .815, .69), (.0, .825, .96)], .008, chrome, N, seg=8, ref=X))
    B.append(loft("beacon", [R((0, .825, .955), .034), R((0, .825, .975), .036), R((0, .825, .978), .030), R((0, .825, 1.020), .027), R((0, .825, 1.035), .012)],
                  [dark, amber], N, seg=18, sub=2, fmat=lambda v, u, i, j: int(i >= 3), axis=(0, 0, 1)))
    # front end
    F.append(loft("cowl", [R((0, -.455, .845), .050, .050), R((0, -.455, .90), .070, .075), R((0, -.450, .955), .090, .092, 2.3), R((0, -.435, .995), .078, .076, 2.3),
                           R((0, -.425, 1.012), .030, .030)], teal, N, seg=24, sub=4, axis=(0, 0, 1)))
    F.append(loft("lamp", [R((0, -.49, .945), .070), R((0, -.55, .948), .075), R((0, -.566, .949), .073), R((0, -.572, .949), .060)], chrome, N, seg=24, ref=X))
    F.append(ball("lens", (0, -.566, .949), (.061, .024, .061), mat("headlight", "#FFF4CF", .15, emit=5), N, 22, 10))
    F.append(ball("speedo", (0, -.412, 1.004), (.044, .040, .016), dark, N, 18, 8))
    bars(F, -.43, .985, -.335, .985, chrome, rubber, mirrors=chrome)
    for s in (1, -1):
        F.append(tube("fork", [(s * .052, -.455, .85), (s * .070, -.545, .62), (s * .074, -.625, .36), (s * .074, -.66, .265)], [.024, .026, .024, .020], teal, N, seg=12,
                      sub=4, ref=X))
        F.append(ball("winkF", (s * .115, -.500, .905), (.026, .028, .026), amber, N, 14, 10))
    F.append(fender(AX_F, cream, 28, 190, .066, .026))
    # wire basket
    wire = mat("basket", "#E9ECEC", .35, .6)
    top, bot = [], []
    for i in range(16):
        q = 2 * math.pi * i / 16
        c, s = math.cos(q), math.sin(q)
        e = lambda v: math.copysign(abs(v) ** .55, v)
        top.append(V((.150 * e(c), -.725 + .105 * e(s), .900)))
        bot.append(V((.115 * e(c), -.705 + .080 * e(s), .710)))
    F.append(tube("btop", top, .0075, wire, N, seg=8, sub=2, ref=(0, 0, 1), closed=True))
    F.append(tube("bbot", bot, .006, wire, N, seg=8, sub=2, ref=(0, 0, 1), closed=True))
    F.append(tube("bmid", [t.lerp(b, .5) for t, b in zip(top, bot)], .004, wire, N, seg=6, sub=2, ref=(0, 0, 1), closed=True))
    for t, b in zip(top, bot):
        F.append(tube("bw", [t, b], .004, wire, N, seg=6, sub=1, ref=X))
    for x in (-.07, -.025, .025, .07):
        F.append(tube("bb", [(x, -.782, .710), (x, -.628, .710)], .004, wire, N, seg=6, sub=1, ref=X))
    F.append(tube("bstay", [(0, -.62, .74), (0, -.50, .80)], .009, wire, N, seg=8, ref=X))
    # rolled sarong and thermos: night-watch supplies
    F.append(loft("termos", [R((.045, -.705, .712), .036), R((.045, -.705, .90), .038), R((.045, -.705, .915), .028), R((.045, -.705, .965), .027), R((.045, -.705, .970), .018)],
                  [mat("termos_red", "#C8372D", .35), cream], N, seg=18, sub=2, fmat=lambda v, u, i, j: int(i >= 3), axis=(0, 0, 1)))
    F.append(ball("bundle", (-.055, -.705, .775), (.060, .060, .062), mat("sarung_base", "#7C1F2E", .95), N, 16, 10))
    bebek_details(B, F)
    return assemble("motor_bebek", B, F, wheel("motor_bebek_wheelF", AX_F, chrome, True, chrome), wheel("motor_bebek_wheelR", AX_R, chrome, True, chrome))


# ========================================================= klitih's scooter
def build_matic():
    """Stripped automatic scooter: no plate, no mirrors, loud 'brong' exhaust."""
    black, red = mat("matic_black", "#1A1B20", .28, coat=.5), mat("joki_red", "#D7263D", .5)
    grey, white = mat("matic_grey", "#3B3E46", .55), mat("joki_white", "#ECE9E2", .6)
    dark, rubber = mat("bike_dark", "#26282C", .6), mat("rubber", "#1B1C1E", .9)
    chrome, steel = mat("chrome", "#D5DADD", .16, .95), mat("engine", "#9DA3A8", .45, .7)
    X = (1, 0, 0)
    B, F = [], []
    B.append(loft("apron", [R((0, -.455, .90), .070, .040, 2.4), R((0, -.462, .80), .125, .056, 2.6), R((0, -.440, .66), .165, .062, 2.8), R((0, -.405, .48), .160, .056, 2.8),
                            R((0, -.365, .34), .130, .045, 2.6), R((0, -.330, .285), .100, .030, 2.4)], black, N, seg=30, sub=4, ref=X))
    ap = Surface(B[-1])
    for s in (1, -1):  # apron slashes and slim headlights
        o = [ap.hit((s * x, -.4, z), (0, -1, 0), .003)[0] for x, z in ((.018, .690), (.052, .755), (.108, .785), (.106, .735), (.055, .675), (.022, .630))]

        B.append(kit.make("slash", o, [tuple(range(6))[::s]], red, None, None))
        q = [ap.hit((s * x, -.4, z), (0, -1, 0), .006)[0] for x, z in ((.034, .600), (.080, .632), (.132, .650), (.130, .622), (.080, .592), (.040, .568))]
        B.append(kit.make("drl", q, [tuple(range(6))[::s]], mat("matic_light", "#FFE3C2", .2, emit=5), None, None))
        # pillion peg
        B.append(tube("peg2", [(s * .09, .175, .33), (s * .225, .175, .33)], .015, rubber, N, seg=10, ref=(0, 0, 1)))
    B.append(loft("floor", [R((0, -.40, .315), .120, .030, 3), R((0, -.33, .305), .165, .030, 3.4), R((0, -.10, .305), .170, .030, 3.4), R((0, -.02, .320), .150, .036, 3)],
                  grey, N, seg=26, sub=3, ref=X))
    for x in (-.09, -.045, 0, .045, .09):
        B.append(tube("rib", [(x, -.30, .335), (x, -.09, .335)], .007, rubber, N, seg=6, sub=1, ref=X))
    band = lambda v, u, i, j: 1 if j in (0, 13, 14, 27) and .22 < v < .86 else 0
    B.append(loft("tailbody", [R((0, -.075, .425), .105, .110, 2.8), R((0, -.04, .470), .142, .150, 2.8), R((0, .12, .515), .150, .128, 2.6), R((0, .34, .565), .142, .098, 2.5),
                               R((0, .56, .625), .108, .070, 2.4), R((0, .72, .675), .066, .040, 2.3), R((0, .790, .700), .024, .014, 2.2)], [black, red], N, seg=28, sub=4, ref=X,
                  fmat=band))
    B.append(loft("seat", [R((0, -.105, .640), .050, .020, 2.4), R((0, -.06, .652), .098, .038, 2.5), R((0, .06, .660), .124, .044, 2.6), R((0, .19, .672), .126, .046, 2.6),
                           R((0, .26, .705), .122, .046, 2.6), R((0, .46, .730), .108, .042, 2.5), R((0, .60, .748), .082, .030, 2.4), R((0, .64, .748), .040, .012, 2.3)], dark, N,
                  seg=26, sub=4, ref=X))
    B.append(tube("rail", [(.105, .46, .690), (.092, .66, .740), (0, .745, .765), (-.092, .66, .740), (-.105, .46, .690)], .011, red, N, seg=10, sub=5, ref=(0, 0, 1)))
    B.append(ball("tail", (0, .765, .665), (.058, .028, .020), mat("tail_red", "#FF2A2A", .25, emit=2.5), N, 18, 10))
    # empty plate bracket: the plate has been taken off
    B.append(tube("bracket", [(0, .72, .645), (0, .800, .545), (0, .815, .480)], .010, dark, N, seg=8, ref=X))
    B.append(plate("holder", rrect(.120, .012, .4), .008, dark, N, M4((0, .815, .480))))
    B.append(fender(AX_R, dark, 40, 105, .056, .020))
    # swing-arm engine
    B.append(tube("cvt", [(.098, .16, .300), (.105, .36, .295), (.100, .58, .268)], [.068, .066, .058], steel, N, seg=20, sub=5, ref=(0, 0, 1), flat=.42, n=2.4))
    B.append(ball("engine", (0, .13, .315), (.092, .120, .078), steel, N, 20, 12))
    B.append(tube("shock", [(.112, .44, .60), (.112, .56, .33)], .024, red, N, seg=12, sub=6, ref=(0, 1, 0)))
    # brong exhaust: fat open can kicked up at the back
    B.append(tube("header", [(-.05, .02, .30), (-.10, .02, .215), (-.140, .16, .200), (-.150, .30, .270)], .019, chrome, N, seg=12, sub=5, ref="auto"))
    a, b = V((-.152, .28, .262)), V((-.180, .800, .480))
    B.append(loft("brong", [R(a, .022), R(a.lerp(b, .10), .040), R(a.lerp(b, .16), .052), R(a.lerp(b, .86), .056), R(a.lerp(b, .88), .061), R(a.lerp(b, .96), .061), R(b, .058),
                            R(a.lerp(b, .99), .044), R(a.lerp(b, .80), .040)], [chrome, red, dark], N, seg=22, sub=2, ref=X,
                  fmat=lambda v, u, i, j: 1 if 8 <= i < 12 else 2 if i >= 13 else 0))
    # front end
    F.append(loft("cowl", [R((0, -.46, .895), .060, .046, 2.3), R((0, -.475, .945), .098, .064, 2.5), R((0, -.455, .985), .092, .058, 2.5), R((0, -.435, 1.005), .040, .024, 2.3)],
                  black, N, seg=26, sub=4, axis=(0, 0, 1)))
    F.append(ball("lens", (0, -.530, .950), (.062, .020, .024), mat("matic_light", "#FFE3C2", .2, emit=5), N, 20, 10))
    F.append(plate("dash", rrect(.085, .036, .3), .006, mat("dash_glow", "#FF5A3C", .3, emit=1.2), N, M4((0, -.425, .998), rot("X", -62))))
    bars(F, -.44, .972, -.345, .975, dark, red)
    for s in (1, -1):
        F.append(tube("fork", [(s * .055, -.50, .60), (s * .076, -.585, .44), (s * .078, -.66, .265)], [.024, .026, .021], red, N, seg=12, sub=4, ref=X))
    F.append(fender(AX_F, black, 55, 178, .062, .024))
    matic_details(B, F)
    return assemble("motor_matic", B, F, wheel("motor_matic_wheelF", AX_F, red, False, dark), wheel("motor_matic_wheelR", AX_R, red, False, dark))


BIKES = {"motor_bebek": build_bebek, "motor_matic": build_matic}
