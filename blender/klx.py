"""KLX-style 150 cc trail bike. Real-world metres, faces -Y, wheels on z=0.

build(name, colours) returns {"root","body","front","wheelF","wheelR"}, laid
out like the older bikes: "front" pivots at the steering head."""
import math
import bpy
import kit
from bikes import bolts, cable, disc, join, ring, tube as _t  # noqa: F401
from kit import R, Surface, V, ball, frame, loft, mat, plate, rot, text_on, tube

N = {}
RF, RR = .345, .322
AF, AR = V((0, -.715, RF)), V((0, .655, RR))
HEAD = V((0, -.395, .945))
SEAT = {"hip": (0, .175, .965), "hip2": (0, .47, .985), "peg": (.205, .085, .375), "peg2": (.20, .36, .455), "grip": (.375, -.285, 1.115)}
X = (1, 0, 0)
UP = (0, 0, 1)
SCHEMES = {"putih": ("#FFFFFF", "#17191B", "#DADCD8"), "hijau": ("#5FA21C", "#17191B", "#E9EBE6"), "hitam": ("#1B1C1F", "#9E1B22", "#C9CCCE"), "merah": ("#A81C20", "#17191B", "#E6E6E2"), "biru": ("#1D4E93", "#17191B", "#E6E6E2"), "oranye": ("#C95A14", "#17191B", "#E6E6E2")}


def M(pos, b=None):
    m = (b or rot("Z", 0)).to_4x4()
    m.translation = V(pos)
    return m


def side(P, name, outline, x, thick, m, bevel=.004, tilt=0.0, smooth=True):
    """Panel drawn in side view as (y, z), extruded across x."""
    b = rot("Z", 90) @ rot("X", tilt)
    P.append(plate(name, outline, thick, m, N, M((x, 0, 0), b), bevel, smooth=smooth))
    return P[-1]


def wheel(name, c, r, w, disc_r, sprocket):
    al, st, rub, hubm = mat("alloy", "#8E9296", .35, .9), mat("spoke", "#C4C8CB", .25, .95), mat("tyre_k", "#141416", .95), mat("hub", "#3A3D41", .45, .7)
    P = [ring("tyre", c, r - w * .55, w * .52, rub, 1.0, 2.6, 28, 12), ring("rim", c, r - w * 1.12, .0165, al, 1.15, 3.5, 28, 8), disc("hub", c, .043, .062, hubm, 16), disc("flange", c + V((.050, 0, 0)), .055, .004, hubm, 16),
         disc("flange", c - V((.050, 0, 0)), .055, .004, hubm, 16), disc("axle", c, .011, .105, st, 8)]
    q = r - w * 1.12
    for i in range(32):
        a = 2 * math.pi * i / 32
        s = 1 if i % 2 else -1
        b = a + (.62 if i % 4 < 2 else -.62)
        P.append(tube("spoke", [c + V((s * .050, .052 * math.cos(b), .052 * math.sin(b))), c + V((s * .004, q * math.cos(a), q * math.sin(a)))], .0021, st, N, seg=4, sub=1, ref="auto"))
    if not kit.LITE:  # knobs: alternating centre pairs and shoulder blocks
        n = 46
        for i in range(n):
            a = 2 * math.pi * i / n
            for x, h, bw in (((-.016, .0, .013), (.016, .0, .013)) if i % 2 else ((-.036, -.010, .012), (.036, -.010, .012), (0, 0, .012))):
                k = c + V((x, math.cos(a) * (r + h - .006), math.sin(a) * (r + h - .006)))
                o = V((0, math.cos(a), math.sin(a)))
                P.append(loft("knob", [R(k, bw, .013, 6), R(k + o * .013, bw * .85, .011, 6)], rub, N, seg=4, sub=1, ref=X))
    P.append(disc("rotor", c + V((-.062 if not sprocket else -.058, 0, 0)), disc_r, .002, st, 30, .0005))
    P.append(disc("rotorin", c + V((-.0625 if not sprocket else -.0585, 0, 0)), disc_r * .62, .0024, hubm, 20, .0005))
    if sprocket:
        P.append(disc("sprocket", c + V((.066, 0, 0)), .098, .003, al, 40, .001))
        P.append(disc("sprocketin", c + V((.066, 0, 0)), .066, .0035, hubm, 24, .001))
    return join(name, P, c)


def build(name="klx", scheme="hijau", hero=False, plate_txt="AB 1755 JG", number="17"):
    main, dark, white = SCHEMES[scheme]
    paint, blk, wht = mat("klx_" + scheme, main, .28, coat=.6), mat("klx_black", dark if scheme != "hitam" else "#141517", .45), mat("klx_white" + scheme, white, .35)
    acc = mat("klx_acc" + scheme, dark if scheme == "hitam" else "#17191B", .35)
    fr, eng, al, st = mat("klx_frame", "#202225", .4), mat("klx_engine", "#4C5054", .5, .65), mat("alloy", "#8E9296", .35, .9), mat("spoke", "#C4C8CB", .25, .95)
    rub, seatm, exh = mat("klx_rubber", "#1A1B1C", .92), mat("klx_seat", "#1C1D1F", .85), mat("klx_exhaust", "#2A2B2D", .45, .5)
    red, amb, lamp = mat("tail_red2", "#C8141A", .3, emit=2.2), mat("klx_amber", "#D87A14", .35), mat("klx_lamp", "#FFF1CF", .15, emit=5)
    B, F = [], []
    # ---- frame
    for s in (1, -1):
        B.append(tube("frame", [(0, -.375, .90), (s * .085, -.22, .80), (s * .118, .06, .60), (s * .112, .14, .42), (s * .085, .10, .30)], .0165, fr, N, seg=10, sub=5, ref=X))
        B.append(tube("cradle", [(0, -.36, .80), (s * .06, -.30, .56), (s * .085, -.22, .30), (s * .085, .10, .285)], .0135, fr, N, seg=9, sub=5, ref=X))
        B.append(tube("sub", [(s * .115, .10, .62), (s * .10, .42, .74), (s * .075, .74, .84)], .0115, fr, N, seg=8, sub=4, ref=X))
        B.append(tube("sub2", [(s * .112, .13, .46), (s * .10, .44, .72)], .0100, fr, N, seg=8, sub=2, ref=X))
        # swingarm, footpegs
        B.append(tube("swing", [(s * .088, .13, .375), (s * .092, .40, .345), (s * .094, .69, .322)], [.030, .028, .024], al, N, seg=12, sub=4, ref=UP, flat=.62, n=4))
        B.append(tube("peg", [(s * .115, .085, .320), (s * .245, .085, .325)], .0165, st, N, seg=8, sub=1, ref=UP, flat=1.5, n=5))
        for i in range(5):
            B.append(tube("tooth", [(s * (.135 + .024 * i), .068, .340), (s * (.135 + .024 * i), .102, .340)], .0040, st, N, seg=5, sub=1, ref=UP))
        B.append(tube("peg2", [(s * .10, .36, .43), (s * .215, .36, .425)], .013, rub, N, seg=8, sub=1, ref=UP))
        B.append(tube("peg2arm", [(s * .10, .30, .60), (s * .108, .36, .43)], .009, fr, N, seg=7, sub=1, ref=X))
    # ---- engine
    B.append(ball("crank", (0, -.01, .345), (.105, .155, .105), eng, N, 22, 14))
    for s in (1, -1):
        B.append(disc("cover", (s * .098, .015, .345), .088, .016, eng, 26, .006))
        B.append(disc("cover2", (s * .100, -.085, .335), .052, .014, eng, 20, .005))
        bolts(B, [(s * .114, .015 + .076 * math.cos(a), .345 + .076 * math.sin(a)) for a in (i * math.pi / 4 for i in range(8))], (s, 0, 0), .0055, st)
    for i in range(9):  # cooling fins
        z = .455 + .0165 * i
        y = -.075 - .0042 * i
        B.append(loft("fin", [R((0, y, z), .074, .070, 5), R((0, y, z + .0065), .074, .070, 5)], eng, N, seg=16, sub=1, ref=X))
    B.append(loft("cyl", [R((0, -.07, .43), .058, .056, 4), R((0, -.112, .60), .058, .056, 4)], mat("klx_cyl", "#303336", .6, .4), N, seg=16, ref=X))
    B.append(loft("headc", [R((0, -.112, .600), .070, .066, 4), R((0, -.120, .655), .066, .060, 4), R((0, -.122, .668), .045, .040, 3)], eng, N, seg=16, ref=X))
    B.append(ball("carb", (0, .015, .555), (.036, .052, .040), al, N, 14, 8))
    B.append(loft("airbox", [R((0, .09, .56), .062, .050, 3), R((0, .20, .60), .088, .085, 4), R((0, .30, .64), .070, .070, 4)], blk, N, seg=16, ref=X))
    # exhaust: header round the cylinder, high silencer on the right
    B.append(tube("header", [(-.02, -.175, .625), (-.055, -.255, .56), (-.098, -.235, .45), (-.118, -.10, .43), (-.128, .06, .505), (-.138, .20, .60)], .0175, exh, N, seg=12, sub=6, ref="auto"))
    B.append(loft("silencer", [R((-.140, .20, .600), .020), R((-.145, .24, .622), .041, .046), R((-.150, .30, .655), .046, .052), R((-.158, .60, .800), .046, .052), R((-.160, .625, .812), .036, .040), R((-.161, .645, .822), .020)], exh, N, seg=18, sub=3, ref=X))
    B.append(tube("tip", [(-.161, .64, .820), (-.162, .672, .826)], .015, st, N, seg=10, sub=1, ref=X))
    B.append(plate("shield", [(-.10, -.026), (.10, -.022), (.11, .020), (-.09, .024)], .004, al, N, M((-.206, .42, .712), rot("X", 25.6) @ rot("Z", 90)), .002))
    # chain, guard, levers, stand, shock
    for z0, z1 in ((.392, .402), (.300, .240)):
        B.append(tube("chain", [(.108, .03, z0), (.112, .655, z1 if z1 > .3 else .236)], .0085, mat("klx_chain", "#55504A", .5, .7), N, seg=6, sub=1, ref=UP, flat=.7))
    B.append(tube("guard", [(.116, .20, .425), (.118, .44, .425), (.118, .60, .418)], .016, blk, N, seg=8, sub=3, ref=UP, flat=.35, n=4))
    B.append(tube("gear", [(.112, .02, .315), (.135, -.07, .305), (.165, -.105, .310)], .0065, st, N, seg=7, sub=3, ref="auto"))
    B.append(tube("brake", [(-.118, .06, .290), (-.140, -.06, .285), (-.170, -.10, .300)], .0065, st, N, seg=7, sub=3, ref="auto"))
    B.append(tube("stand", [(.10, .12, .30), (.150, .26, .25), (.165, .42, .235)], .010, fr, N, seg=8, sub=2, ref="auto"))
    B.append(tube("shock", [(0, .11, .66), (0, .19, .42)], .017, st, N, seg=10, sub=1, ref=X))
    for i in range(9):
        c = V((0, .118 + .0075 * i, .635 - .0225 * i))
        B.append(loft("coil", [R(c, .026), R(c + V((0, .002, -.006)), .034), R(c + V((0, .004, -.012)), .026)], paint if scheme != "hitam" else red, N, seg=12, sub=1, ref=X))
    # ---- bodywork
    B.append(loft("tank", [R((0, -.335, .905), .040, .040, 2.4), R((0, -.28, .905), .085, .070, 2.6), R((0, -.16, .895), .118, .092, 2.8), R((0, -.02, .872), .112, .086, 2.8), R((0, .08, .848), .080, .055, 2.6), R((0, .11, .842), .050, .030, 2.4)], paint, N,
                  seg=28, sub=4, ref=X))
    B.append(disc("cap", (0, -.165, .990), .001, .001, st, 3) if False else loft("cap", [R((0, -.165, .982), .030), R((0, -.163, .996), .030), R((0, -.163, .999), .024)], blk, N, seg=16, sub=1, axis=UP))
    for s in (1, -1):
        # radiator shroud: the bike's signature forward-swept wedge
        o = [(-.470, .800), (-.440, .865), (-.330, .905), (-.120, .885), (-.020, .820), (-.090, .765), (-.200, .700), (-.290, .590), (-.350, .575), (-.385, .650)]
        P = side(B, "shroud", o, s * .148, .010, paint, .006, s * 9)
        o2 = [(-.425, .785), (-.400, .838), (-.300, .868), (-.215, .800), (-.290, .690), (-.335, .640), (-.365, .690)]
        side(B, "shroud2", o2, s * .1545, .006, acc if scheme != "hitam" else mat("klx_redacc", "#9E1B22", .3), .003, s * 9)
        B.append(tube("vent", [(s * .158, -.255, .845), (s * .162, -.165, .822)], .006, blk, N, seg=6, sub=1, ref=UP))
        # side panel / number board
        o3 = [(.045, .800), (.300, .815), (.420, .775), (.330, .665), (.190, .585), (.080, .610)]
        side(B, "panel", o3, s * .128, .010, wht, .006, s * 4)
        sf = Surface(B[-1])
        B.append(text_on(sf, number, (0, .205, .705), (s, 0, 0), .115, blk, N, .0015))
        side(B, "stripe", [(.300, .806), (.408, .772), (.352, .700), (.318, .700)], s * .1345, .003, paint, .001, s * 4)
        t = Surface(P)
        B.append(text_on(t, "KLX", (0, -.165, .815), (s, 0, 0), .075, wht, N, .0060))
        # tail
        side(B, "tail", [(.36, .795), (.60, .875), (.86, .930), (.88, .905), (.64, .820), (.44, .745)], s * .082, .012, paint, .005, s * 3)
    B.append(loft("seat", [R((0, -.075, .885), .045, .020, 2.6), R((0, -.02, .880), .072, .034, 2.8), R((0, .12, .862), .095, .036, 3.0), R((0, .30, .868), .108, .038, 3.2), R((0, .52, .892), .100, .034, 3.0), R((0, .66, .912), .074, .024, 2.8), R((0, .69, .915), .040, .012, 2.6)],
                  seatm, N, seg=24, sub=4, ref=X))
    B.append(loft("fenderR", [R((0, .56, .850), .090, .010, 4), R((0, .76, .888), .094, .010, 4), R((0, .96, .905), .080, .009, 4), R((0, 1.04, .900), .060, .007, 4)], blk, N, seg=18, sub=3, ref=X))
    B.append(tube("mud", [(0, .92, .885), (0, 1.00, .76), (0, 1.03, .66)], .062, blk, N, seg=10, sub=3, ref=X, flat=.10, n=5))
    B.append(loft("tailamp", [R((0, .985, .888), .050, .020, 3), R((0, 1.045, .888), .046, .018, 3), R((0, 1.052, .888), .038, .012, 3)], red, N, seg=16, sub=1, ref=X))
    B.append(plate("plate", kit_rr(.25, .095, .12), .004, mat("plate_white2", "#D9DAD6", .5), N, M((0, 1.045, .765), rot("X", -16)), .001))
    B.append(text_on(Surface(B[-1]), plate_txt, (0, 1.05, .765), (0, 1, 0), .042, mat("ink", "#17110E", .35), N, .0015) if plate_txt else B.pop() and tube("bracket", [(0, 1.0, .84), (0, 1.03, .74)], .008, fr, N, seg=6, ref=X))
    for s in (1, -1):
        B.append(tube("sigstem", [(s * .05, .97, .86), (s * .125, .985, .855)], .006, blk, N, seg=6, sub=1, ref=UP))
        B.append(ball("sig", (s * .145, .985, .855), (.026, .018, .017), amb, N, 12, 8))
    # ---- front end
    ax = (HEAD - AF).normalized()
    for s in (1, -1):
        a = AF + V((s * .092, 0, 0))
        F.append(tube("slider", [a - ax * .03, a + ax * .02, a + ax * .28], [.021, .027, .026], al, N, seg=14, sub=2, ref=X))
        for i in range(9):
            c = a + ax * (.285 + .020 * i)
            F.append(loft("gaiter", [R(c, .024), R(c + ax * .010, .033), R(c + ax * .020, .024)], rub, N, seg=12, sub=1, ref=X))
        F.append(tube("stanchion", [a + ax * .46, a + ax * .74], .0205, st, N, seg=12, sub=1, ref=X))
        F.append(tube("cap", [a + ax * .735, a + ax * .755], .024, blk, N, seg=12, sub=1, ref=X))
    for k in (.575, .700):
        c = AF + ax * k
        F.append(tube("clamp", [c + V((-.118, 0, 0)), c + V((0, .018, 0)), c + V((.118, 0, 0))], .024, fr, N, seg=10, sub=3, ref=UP, n=4))
    # high beak fender
    F.append(loft("beak", [R((0, -1.115, .775), .022, .005, 3), R((0, -1.06, .800), .052, .008, 3), R((0, -.90, .838), .078, .012, 3.4), R((0, -.70, .838), .082, .014, 3.4), R((0, -.54, .800), .066, .012, 3), R((0, -.45, .765), .040, .008, 3)], paint if scheme != "hitam" else blk, N,
                  seg=20, sub=4, ref=X))
    # headlight mask
    msk = [(-.105, -.085), (.105, -.085), (.125, .02), (.085, .115), (-.085, .115), (-.125, .02)]
    F.append(plate("mask", msk, .045, wht, N, M((0, -.545, .985), rot("X", 14)), .014, smooth=True))
    F.append(loft("lens", [R((0, -.566, .972), .070, .052, 3), R((0, -.582, .970), .066, .048, 3), R((0, -.588, .969), .050, .034, 3)], lamp, N, seg=20, sub=1, ref=X))
    F.append(text_on(Surface(F[-2]), number, (0, -.56, 1.062), (0, -1, 0), .052, blk, N, .002))
    F.append(ball("dash", (0, -.455, 1.085), (.055, .030, .034), blk, N, 16, 10))
    F.append(plate("lcd", kit_rr(.070, .032, .2), .003, mat("klx_lcd", "#8FC7B8", .3, emit=.8), N, M((0, -.432, 1.098), rot("X", -50))))
    # handlebar with crossbar and pad, grips, guards, levers, cables
    g = V(SEAT["grip"])
    bar = [(-g.x - .06, g.y + .02, g.z), (-.29, g.y - .012, g.z - .002), (-.17, -.355, 1.045), (0, -.372, 1.030), (.17, -.355, 1.045), (.29, g.y - .012, g.z - .002), (g.x + .06, g.y + .02, g.z)]
    F.append(tube("bar", bar, .0112, blk, N, seg=10, sub=5, ref=UP))
    F.append(tube("cross", [(-.165, -.345, 1.062), (.165, -.345, 1.062)], .0085, blk, N, seg=8, sub=1, ref=UP))
    F.append(tube("pad", [(-.095, -.345, 1.064), (.095, -.345, 1.064)], .026, paint, N, seg=10, sub=1, ref=UP))
    for s in (1, -1):
        F.append(tube("grip", [(s * (g.x - .062), g.y - .006, g.z), (s * (g.x + .066), g.y + .021, g.z)], .0165, rub, N, seg=12, sub=1, ref=UP))
        F.append(tube("lever", [(s * (g.x - .085), g.y - .030, g.z - .004), (s * (g.x - .03), g.y - .072, g.z - .012), (s * (g.x + .070), g.y - .066, g.z - .014)], .0058, st, N, seg=7, sub=3, ref=UP))
        F.append(ball("perch", (s * (g.x - .090), g.y - .022, g.z), (.020, .022, .018), blk, N, 12, 8))
        F.append(tube("sigstemF", [(s * .075, -.50, .90), (s * .165, -.51, .90)], .006, blk, N, seg=6, sub=1, ref=UP))
        F.append(ball("sigF", (s * .185, -.51, .90), (.026, .018, .017), amb, N, 12, 8))
        if hero:
            F.append(tube("mstem", [(s * (g.x - .09), g.y - .02, g.z + .01), (s * (g.x - .06), g.y - .05, g.z + .13), (s * (g.x - .01), g.y - .06, g.z + .19)], .0055, blk, N, seg=7, sub=3, ref=X))
            F.append(ball("mirror", (s * (g.x + .015), g.y - .06, g.z + .215), (.062, .012, .038), blk, N, 16, 9))
            F.append(ball("mglass", (s * (g.x + .015), g.y - .052, g.z + .215), (.055, .008, .032), mat("mirror_glass", "#C9D8E2", .06, .9), N, 16, 8))
        cable(F, [(s * (g.x - .09), g.y - .03, g.z - .002), (s * .20, -.47, 1.10), (s * .07, -.52, 1.05), (s * .03, -.47, .88)], rub, .0038)
    cable(F, [(-.285, -.31, 1.11), (-.20, -.50, 1.05), (-.115, -.62, .80), (-.10, -.70, .42)], rub, .0038)
    F.append(plate("caliper", kit_rr(.045, .085, .3), .032, blk, N, M((-.068, -.625, .425), rot("X", 30) @ rot("Z", 90)), .006))
    if hero:  # night-watch kit: beacon on a small rack
        import human
        F += human.torch_parts((.205, -.375, 1.095), (0, -1, -.10))
        F.append(tube("clamp", [(.205, -.352, 1.045), (.205, -.352, 1.095)], .013, blk, N, seg=8, sub=1, ref=X))
        for s in (1, -1):
            B.append(tube("rack", [(s * .075, .62, .925), (s * .085, .74, .955), (s * .080, .98, .965), (0, 1.01, .965)], .008, st, N, seg=8, sub=4, ref=UP))
        B.append(tube("pole", [(-.05, .985, .965), (-.05, .99, 1.17)], .007, st, N, seg=7, ref=X))
        B.append(loft("beaconbase", [R((-.05, .99, 1.165), .030), R((-.05, .99, 1.182), .030)], blk, N, seg=14, sub=1, axis=UP))
        B.append(loft("beacon", [R((-.05, .99, 1.182), .027), R((-.05, .99, 1.225), .024), R((-.05, .99, 1.236), .010)], mat("beacon", "#FF9A1F", .3, emit=3.5), N, seg=14, sub=2, axis=UP))
    root = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(root)
    b, f = join(name + "_body", B), join(name + "_front", F, HEAD)
    w1, w2 = wheel(name + "_wheelF", AF, RF, .078, .125, False), wheel(name + "_wheelR", AR, RR, .092, .110, True)
    b.parent = f.parent = w2.parent = root
    w1.parent = f
    w1.location = AF - HEAD
    return {"root": root, "body": b, "front": f, "wheelF": w1, "wheelR": w2}


def kit_rr(w, h, r=.3, k=3):
    r *= min(w, h)
    o = []
    for cx, cz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(k + 1):
            a = math.radians(a0 + 90 * i / k)
            o.append((cx * (w / 2 - r) + r * math.cos(a), cz * (h / 2 - r) + r * math.sin(a)))
    return o


# ------------------------------------------------------------------ riding
def ride(h, b=0.0):
    """Pose spec for the rider in control."""
    s = {"hip": (0, .175, .965 + .002 * b), "hips": (6, 0, 0), "spine": (9 + b, 0, 0), "chest": (10 + b * .6, 0, 0), "neck": (-9, 0, 0), "head": (-9 - b, 2 * b, 0)}
    for t, k in (("L", 1), ("R", -1)):
        s["foot." + t] = ((k * .190, .115, .418), (k * .55, -1, .5), 6, 8)
        s["grip." + t] = ((k * .372, -.282, 1.118), (-k, .10, 0), (0, -1, -.30), (k * .80, .60, -.75))
    return s


def pillion(h, b=0.0, swing=0.0):
    s = {"hip": (0, .49, 1.005 + .002 * b), "hips": (2, 0, 0), "spine": (5 + b, -10 * swing, 4), "chest": (6 + b, -6 - 22 * swing, 4), "neck": (-4, 10, 0), "head": (-4, 14 + 4 * b, 0)}
    for t, k in (("L", 1), ("R", -1)):
        s["foot." + t] = ((k * .185, .385, .500), (k * .6, -1, .5), 8, 10)
    s["wrist.L"] = ((.215, .330, 1.140), (-.30, -1, -.10), (-1, .15, -.10), (1, .7, -.5))
    a = math.radians(-25 + 125 * swing)
    s["grip.R"] = ((-.33 - .19 * math.sin(max(0, a)), .36 + .02 * swing, 1.06 + .64 * swing), (0, -1, .1), (-.35 - .5 * swing, 0, -1 + 1.7 * swing), (-1, .5, -.4))
    return s


def stand(h, b=0.0):
    J = h.J
    s = {"hip": (0, J["hips"].y, J["hips"].z - .012), "spine": (1 + b, 0, 0), "chest": (1 + b, 0, 0), "head": (-2, 8 * b, 0)}
    for t, k in (("L", 1), ("R", -1)):
        f = J["foot." + t]
        s["foot." + t] = ((k * .105, f.y - (.02 if k > 0 else -.04), f.z), (k * .15, -1, 0), 0, 8)
        s["wrist." + t] = ((k * .245, J["upperarm.L"].y - .05, J["hips"].z - .035), (-k * .04, -.16, -1), (-k, .35, 0), (k * .30, 1, 0))
    return s


def walk(h, p):
    """Walk cycle, phase 0..1."""
    J = h.J
    f = 2 * math.pi * p
    s = {"hip": (0, J["hips"].y, J["hips"].z - .030 + .018 * math.cos(2 * f)), "hips": (2, 6 * math.cos(f), 0), "spine": (2, -4 * math.cos(f), 0), "chest": (2, -7 * math.cos(f), 0), "head": (-2, 4 * math.cos(f), 0)}
    for t, k, o in (("L", 1, 0), ("R", -1, math.pi)):
        g = (f + o) % (2 * math.pi)
        a = J["foot." + t]
        if g < math.pi:  # stance: slides back under the body
            y, z, pit = -.27 + .56 * g / math.pi, 0, (-14 * max(0, 1 - g * 2.2) + 26 * max(0, g - 2.35))
        else:
            u = (g - math.pi) / math.pi
            y, z, pit = .29 - .56 * (.5 - .5 * math.cos(math.pi * u)), .115 * math.sin(math.pi * u), 38 * (1 - u) ** 1.5 - 14 * u
        s["foot." + t] = ((k * .085, a.y + y, a.z + z + .05 * max(0, pit) / 40), (k * .08, -1, 0), pit, 5)
        w = -math.cos(g)
        s["wrist." + t] = ((k * .240, J["upperarm.L"].y - .05 - .24 * w, J["hips"].z + .01 + .06 * abs(w)), (k * .04, -.25 - .35 * w, -1), (-k, .3, 0), (k * .25, 1, 0))
    return s


def sit(h):
    s = {"hip": (0, .0, .47), "spine": (6, 0, 0), "chest": (8, 0, 0), "head": (-4, 6, 0)}
    for t, k in (("L", 1), ("R", -1)):
        s["foot." + t] = ((k * .11, -.42, .085), (k * .2, -1, .6), 0, 6)
        s["wrist." + t] = ((k * .13, -.33, .62), (-k * .2, -1, -.1), (0, 0, -1), (k, .4, -.3))
    return s


def sila(h):
    """Cross-legged on a mat, forearms resting towards a low table."""
    s = {"hip": (0, .02, .125), "hips": (-4, 0, 0), "spine": (10, 0, 0), "chest": (9, 0, 0), "neck": (4, 0, 0), "head": (6, 8, 0)}
    for t, k in (("L", 1), ("R", -1)):
        s["foot." + t] = ((-k * .13, -.20 - (.07 if k > 0 else 0), .075), (k * 1.0, -.55, .10), 60, 60)
        s["wrist." + t] = ((k * .17, -.36, .34 + (.03 if k < 0 else 0)), (-k * .25, -1, -.05), (0, 0, -1), (k * .9, .35, -.5))
    return s


# ------------------------------------------------------------------ fighting
# side: "L" or "R". Each returns a list of (frame, pose spec).
def halt(h, b=0.0):
    """Standing still: left boot on the tarmac, hip slid over, trunk upright. The game leans the bike."""
    s = dict(ride(h, b))
    s.update({"hip": (.060, .150, .940), "hips": (3, 0, 8), "spine": (5 + b, 0, -6), "chest": (6 + b * .6, 0, -4), "neck": (-5, 0, 0), "head": (-5 - b, 6 * b, -2),
              "foot.L": ((.345, .010, .118), (.45, -1, .25), 20, 16)})
    return s


def paddle(h, p):
    """Walking the bike backwards, one boot after the other, looking over the shoulder."""
    f = 2 * math.pi * p
    s = dict(ride(h, 0))
    s.update({"hip": (.030 * math.sin(f), .130, .935), "hips": (3, 0, 5 * math.sin(f)), "spine": (5, 14, -3 * math.sin(f)), "chest": (5, 20, 0), "neck": (-3, 22, 0), "head": (-2, 34, 0)})
    for t, k, o in (("L", 1, 0), ("R", -1, math.pi)):
        g = (f + o) % (2 * math.pi)
        y, z = (.14 - .34 * g / math.pi, 0) if g < math.pi else (-.20 + .34 * (g - math.pi) / math.pi, .11 * math.sin(g - math.pi))
        s["foot." + t] = ((k * .325, y, .118 + z), (k * .45, -1, .25), 18, 14)
    return s


def _with(base, **k):
    s = dict(base)
    for n, v in k.items():
        s[n.replace("_", ".")] = v
    return s


def _k(t):
    return 1 if t == "L" else -1


def _fight(b, k, hip=0.0, hips=(6, 0, 0), spine=(9, 0, 0), chest=(10, 0, 0), look=0.0, tilt=0.0, **limb):
    """Riding pose with the weight moved: hip slides sideways, trunk turns and leans, eyes on the rival."""
    x, y, z = b["hip"]
    return _with(b, hip=(x + k * hip, y, z), hips=(hips[0], k * hips[1], k * hips[2]), spine=(spine[0], k * spine[1], k * spine[2]), chest=(chest[0], k * chest[1], k * chest[2]),
                 neck=(-7, k * look * .38, k * tilt * .5), head=(-7, k * look * .62, k * tilt), **limb)


def punch(h, t):
    """Straight punch sideways: chamber by the ribs, hips and shoulders turn in, arm snaps back."""
    k, b, g = _k(t), ride(h), "grip_" + t
    wind = _fight(b, k, -.030, (6, -4, -4), (10, -10, -4), (10, -20, -5), 46, 0, **{g: ((k * .27, .060, 1.300), (0, .25, 1), (k * .45, -1, .05), (k * .7, 1, -.35))})
    load = _fight(b, k, .010, (6, 4, 1), (9, 4, 3), (9, 2, 4), 54, -3, **{g: ((k * .48, -.040, 1.385), (0, .10, 1), (k * .95, -.4, .10), (k * .5, 1, -.5))})
    hit = _fight(b, k, .055, (6, 8, 5), (8, 13, 9), (7, 24, 13), 58, -8, **{g: ((k * .910, -.085, 1.455), (0, -.10, 1), (k, -.10, .04), (k * .1, 1, -.7))})
    past = _fight(b, k, .060, (6, 9, 6), (8, 15, 10), (7, 28, 14), 56, -8, **{g: ((k * .930, -.115, 1.440), (0, -.15, 1), (k, -.16, 0), (k * .1, 1, -.7))})
    back = _fight(b, k, .015, (6, 2, 1), (9, 3, 2), (9, 4, 3), 34, -2, **{g: ((k * .42, -.080, 1.330), (0, 0, 1), (k * .6, -1, .1), (k * .8, 1, -.4))})
    return [(1, b), (5, wind), (7, load), (9, hit), (11, past), (15, back), (21, b)]


def hammer(h, t):
    """Overhand blow: fist goes up behind the ear and comes down on helmet or shoulder."""
    k, b, g = _k(t), ride(h), "grip_" + t
    wind = _fight(b, k, -.035, (4, -4, -5), (4, -8, -6), (2, -18, -7), 44, 2, **{g: ((k * .36, .130, 1.690), (k * .15, .75, .55), (k * .25, -.35, 1), (k * 1, .7, .2))})
    top = _fight(b, k, .010, (6, 2, 1), (7, 4, 4), (5, 4, 5), 52, -4, **{g: ((k * .62, .000, 1.745), (k * .1, .35, .9), (k * .8, -.45, .55), (k * .7, 1, -.1))})
    hit = _fight(b, k, .055, (7, 8, 6), (11, 12, 10), (12, 20, 14), 56, -8, **{g: ((k * .880, -.120, 1.440), (0, -.55, .8), (k * .95, -.25, -.40), (k * .3, 1, -.3))})
    past = _fight(b, k, .055, (7, 9, 6), (13, 14, 10), (14, 24, 14), 52, -6, **{g: ((k * .840, -.230, 1.215), (0, -.75, .6), (k * .8, -.4, -.75), (k * .5, 1, -.2))})
    back = _fight(b, k, .015, (6, 2, 1), (10, 3, 2), (10, 4, 3), 30, 0, **{g: ((k * .44, -.160, 1.230), (-k * .5, -.2, .6), (k * .2, -1, 0), (k * .8, 1, -.5))})
    return [(1, b), (5, wind), (7, top), (9, hit), (11, past), (16, back), (22, b)]


def bat(h, t):
    """Same overhand path, wrist cocked back so the stick whips through."""
    k, b, g = _k(t), ride(h), "grip_" + t
    wind = _fight(b, k, -.040, (4, -4, -6), (3, -9, -7), (1, -22, -8), 44, 2, **{g: ((k * .36, .170, 1.700), (-k * .10, .95, .25), (k * .30, -.2, 1), (k * 1, .7, .2))})
    top = _fight(b, k, .010, (6, 2, 1), (7, 4, 4), (5, 4, 5), 52, -4, **{g: ((k * .60, .010, 1.720), (k * .20, .55, .85), (k * .8, -.5, .4), (k * .7, 1, -.1))})
    hit = _fight(b, k, .050, (7, 8, 6), (11, 12, 9), (12, 20, 13), 56, -8, **{g: ((k * .800, -.110, 1.420), (k * .92, -.30, .28), (k * .35, -.75, -.55), (k * .4, 1, -.3))})
    past = _fight(b, k, .055, (7, 9, 6), (14, 14, 10), (15, 25, 14), 50, -6, **{g: ((k * .780, -.240, 1.190), (k * .75, -.62, -.30), (-k * .05, -.6, -.8), (k * .5, 1, -.2))})
    back = _fight(b, k, .015, (6, 2, 1), (10, 3, 2), (10, 4, 3), 30, 0, **{g: ((k * .46, -.120, 1.260), (k * .1, -.4, .9), (k * .2, -1, .1), (k * .8, 1, -.5))})
    return [(1, b), (5, wind), (7, top), (9, hit), (11, past), (16, back), (23, b)]


def kick(h, t):
    """Side stomp: knee comes up to the chest, trunk counterbalances over the bike, heel drives out."""
    k, b, f = _k(t), ride(h), "foot_" + t
    lift = _fight(b, k, -.030, (6, 0, -5), (9, 0, -4), (10, 2, -3), 34, 0, **{f: ((k * .235, .000, .640), (k * .45, -1, .7), 4, 20)})
    chamber = _fight(b, k, -.060, (4, 4, -11), (8, 2, -7), (9, 6, -4), 50, 4, **{f: ((k * .390, -.060, .800), (k * .35, -.8, 1.0), -10, 48)})
    hit = _fight(b, k, -.070, (4, 10, -17), (8, 4, -10), (9, 8, -3), 56, 6, **{f: ((k * .935, .030, .790), (k * .10, -.5, 1.0), -14, 80)})
    hold = _fight(b, k, -.072, (4, 11, -18), (8, 4, -10), (9, 8, -3), 56, 6, **{f: ((k * .950, .040, .770), (k * .10, -.5, 1.0), -12, 82)})
    back = _fight(b, k, -.040, (5, 3, -8), (9, 2, -5), (10, 3, -3), 36, 2, **{f: ((k * .420, -.030, .690), (k * .4, -.9, .8), -4, 40)})
    return [(1, b), (4, lift), (7, chamber), (10, hit), (12, hold), (17, back), (24, b)]


def struck(h, base, t):
    """Blow lands on side t: head snaps away, trunk follows, near hand comes off the bar, then recovers."""
    k, g = _k(t), "grip_" + t
    own = "grip." + t in base
    lim = lambda *a: {g: a} if own else {}
    snap = _fight(base, -k, .020, (6, 0, 4), (6, 6, 8), (3, 10, 10), 34, 16)
    away = _fight(base, -k, .055, (7, 2, 8), (10, 8, 13), (12, 14, 15), 26, 18, **lim((k * .30, -.200, 1.330), (-k * .7, .1, .6), (0, -1, .5), (k, .4, -.4)))
    over = _fight(base, -k, .030, (6, 0, 3), (14, 2, 5), (17, 4, 5), 8, 8, **lim((k * .34, -.250, 1.200), (-k, .1, .2), (0, -1, 0), (k * .9, .5, -.6)))
    return [(1, base), (3, snap), (6, away), (11, over), (19, base)]


def idle(h, p):
    """Waiting at the kerb: weight shifts, head checks both ways."""
    a = math.sin(2 * math.pi * p)
    s = stand(h, a)
    x, y, z = s["hip"]
    s["hip"] = (.018 * a, y, z)
    s["hips"], s["chest"], s["neck"], s["head"] = (0, 0, 2 * a), (1, 6 * a, -2 * a), (0, 18 * a, 0), (-2, 34 * a, 0)
    return s


def run(h, p):
    """Hurrying run, phase 0..1."""
    J = h.J
    f = 2 * math.pi * p
    s = {"hip": (0, J["hips"].y - .02, J["hips"].z - .055 + .035 * math.cos(2 * f + .6)), "hips": (8, 9 * math.cos(f), 0), "spine": (7, -6 * math.cos(f), 0), "chest": (6, -12 * math.cos(f), 0), "head": (-12, 6 * math.cos(f), 0)}
    for t, k, o in (("L", 1, 0), ("R", -1, math.pi)):
        g = (f + o) % (2 * math.pi)
        a = J["foot." + t]
        if g < math.pi * .75:
            u = g / (math.pi * .75)
            y, z, pit = -.27 + .62 * u, 0, 34 * max(0, u - .55) / .45
        else:
            u = (g - math.pi * .75) / (math.pi * 1.25)
            y, z, pit = .35 - .62 * (.5 - .5 * math.cos(math.pi * u)), .34 * math.sin(math.pi * u) ** 1.2 + .05 * (1 - u), 60 * (1 - u) ** 1.3 - 10 * u
        s["foot." + t] = ((k * .075, a.y + y, a.z + z + .05 * max(0, pit) / 40), (k * .06, -1, .1), pit, 4)
        w = -math.cos(g)
        s["wrist." + t] = ((k * .225, J["upperarm.L"].y - .14 - .20 * w, J["hips"].z + .20 + .09 * w), (-k * .15, -1, .35 + .3 * w), (-k, 0, 0), (k * .35, 1, -.3))
    return s


def tumble(h):
    """Airborne sprawl, looped while the game throws the figure about."""
    out = []
    for f, a in ((1, 0), (7, 1), (13, 0)):
        s = {"hip": (0, 0, .92), "hips": (0, 0, 0), "spine": (14 + 10 * a, 0, 6 - 12 * a), "chest": (12, 8 - 16 * a, 0), "head": (14, 0, 0)}
        for t, k in (("L", 1), ("R", -1)):
            q = a if t == "L" else 1 - a
            s["foot." + t] = ((k * (.26 + .10 * q), -.30 + .52 * q, .34 + .16 * q), (k * .4, -1, .2), 25)
            s["wrist." + t] = ((k * (.52 + .06 * q), -.30 + .2 * q, 1.18 + .30 * q), (k, -.4, .3), (0, 0, -1), (k * .3, 1, -.4))
        out.append((f, s))
    return out


def surrender(h, armed=False):
    """Sat on the tarmac with hands up (or on the ground beside the dropped sprocket)."""
    out = []
    for f, b in ((1, 0), (20, 1), (40, 0)):
        s = {"hip": (0, 0, .125), "hips": (-12, 0, 0), "spine": (14 + b, 0, 0), "chest": (12 + b, 0, 0), "neck": (6, 0, 0), "head": (6 + 3 * b, 8 - 16 * b, 0)}
        for t, k in (("L", 1), ("R", -1)):
            s["foot." + t] = ((k * .20, -.52, .085), (k * .35, -1, 1.4), 0, 14)
            s["wrist." + t] = ((k * .33, -.10, .86 + .012 * b), (k * .15, -.1, 1), (0, -1, .1), (k * 1, .1, -.7))
        if armed:
            s["wrist.R"] = ((-.42, .02, .40), (-.3, -.3, -1), (0, 1, 0), (-1, .6, 0))
        out.append((f, s))
    return out
