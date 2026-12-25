"""Cars lofted from side-profile curves: MPV, kei-style van, sedan, microbus.

Panels are real curved surfaces with cut wheel arches; glass, trim, lamps,
plates, seams and wheels are separate parts. Faces -Y."""
import math
import bpy
import kit
from bikes import disc, ring
from klx import kit_rr
from kit import R, Surface, V, ball, frame, loft, mat, plate, rot, tube
from mathutils import Matrix

N = {}


def curve(pts, y):
    """Piecewise smooth interpolation through (y, value)."""
    if y <= pts[0][0]:
        return pts[0][1]
    for (a, p), (b, q) in zip(pts, pts[1:]):
        if y <= b:
            t = (y - a) / (b - a)
            return p + (q - p) * t
    return pts[-1][1]


SPEC = {
    # belt: hood / window sill height; roof: top line; plan: half width; win: side windows; ws/rs: windscreen and rear glass y-range
    "mpv": dict(L=4.2, belt=[(-2.1, .62), (-2.02, .78), (-1.75, .90), (-1.15, .985), (1.6, 1.03), (2.0, 1.02), (2.1, .96)], roof=[(-2.1, .62), (-2.02, .79), (-1.75, .92), (-1.15, 1.00), (-.42, 1.56), (-.1, 1.655), (.7, 1.69), (1.62, 1.64), (1.86, 1.52), (2.06, 1.04), (2.1, .96)],
                plan=[(-2.1, .60), (-2.02, .74), (-1.85, .81), (-1.5, .835), (1.5, .84), (1.9, .80), (2.04, .74), (2.1, .66)], win=[(-.78, -.02), (.04, .86), (.92, 1.62)], ws=(-1.12, -.44), rs=(1.70, 2.04), wheels=(-1.32, 1.30), r=.315, rw=.80),
    "van": dict(L=3.7, belt=[(-1.85, .70), (-1.80, .86), (-1.55, .96), (-1.32, 1.00), (1.7, 1.04), (1.85, 1.0)], roof=[(-1.85, .70), (-1.80, .87), (-1.55, .98), (-1.32, 1.05), (-.74, 1.70), (-.45, 1.80), (.6, 1.845), (1.62, 1.81), (1.76, 1.72), (1.84, 1.04), (1.85, 1.0)],
                plan=[(-1.85, .60), (-1.78, .70), (-1.55, .735), (1.55, .745), (1.76, .72), (1.85, .66)], win=[(-.98, -.24), (-.18, .66), (.72, 1.46)], ws=(-1.30, -.76), rs=(1.735, 1.83), wheels=(-1.16, 1.16), r=.285, rw=.86),
    "sedan": dict(L=4.4, belt=[(-2.2, .58), (-2.1, .72), (-1.8, .82), (-1.0, .90), (1.3, .94), (2.05, .92), (2.2, .80)], roof=[(-2.2, .58), (-2.1, .73), (-1.8, .84), (-1.0, .915), (-.18, 1.36), (.15, 1.425), (.75, 1.42), (1.1, 1.36), (1.62, .955), (2.05, .935), (2.2, .80)],
                  plan=[(-2.2, .58), (-2.1, .74), (-1.9, .81), (-1.4, .845), (1.4, .85), (1.95, .82), (2.12, .74), (2.2, .62)], win=[(-.56, .22), (.28, 1.02)], ws=(-.98, -.20), rs=(1.12, 1.60), wheels=(-1.38, 1.30), r=.31, rw=.76),
    "bus": dict(L=6.4, belt=[(-3.2, .80), (-3.14, 1.00), (-2.95, 1.12), (3.0, 1.18), (3.2, 1.10)], roof=[(-3.2, .80), (-3.14, 1.02), (-2.95, 1.20), (-2.62, 2.20), (-2.35, 2.42), (0, 2.50), (2.8, 2.46), (3.1, 2.30), (3.2, 1.10)],
                plan=[(-3.2, .80), (-3.1, .94), (-2.8, 1.0), (2.9, 1.0), (3.12, .95), (3.2, .86)], win=[(-2.42, -1.62), (-1.54, -.58), (-.50, .46), (.54, 1.50), (1.58, 2.54)], ws=(-2.93, -2.62), rs=(3.12, 3.18), wheels=(-1.95, 1.85), r=.40, rw=.90),
}


def build(kind):
    q = SPEC[kind]
    paint, glass, blk, plast = mat("carpaint", "#FFFFFF", .25), mat("carglass", "#0B0E12", .06, .5), mat("cartrim", "#101113", .6), mat("carplastic", "#26282B", .7)
    chrome, red, lamp, amb = mat("carchrome", "#B9BDC0", .2, .95), mat("carred", "#B0141A", .25, emit=1.9), mat("carlamp", "#FFF3DC", .15, emit=5), mat("caramber", "#C8741A", .3)
    ys = set()
    Y0, Y1, rad = -q["L"] / 2, q["L"] / 2, q["r"] + .055
    for c in (q["belt"], q["roof"], q["plan"]):
        ys |= {round(y, 4) for y, _ in c}
    for a, b in q["win"]:
        ys |= {a, b}
    ys |= set(q["ws"]) | set(q["rs"])
    for w in q["wheels"]:
        ys |= {round(w - rad * math.cos(math.pi * i / 12), 4) for i in range(13)}
    y = Y0
    while y < Y1:
        if min(abs(y - k) for k in ys) > .05:
            ys.add(round(y, 4))
        y += .16
    ys = sorted(ys)
    ys = [a for i, a in enumerate(ys) if i == 0 or a - ys[i - 1] > .004]
    base = .20 if kind != "bus" else .30

    def arch(y):
        for w in q["wheels"]:
            if abs(y - w) < rad:
                return q["r"] + math.sqrt(max(0, rad * rad - (y - w) ** 2))
        return 0

    rows = []
    for y in ys:
        w, b, r = curve(q["plan"], y), curve(q["belt"], y), max(curve(q["roof"], y), curve(q["belt"], y))
        a = arch(y)
        up = r - b
        lift = max(0, 1 - abs(y - Y0) / .25, 1 - abs(y - Y1) / .30) * .10
        z = [base + lift, base + lift + .015, base + lift + .10, .30 * b + .12, .62 * b, .86 * b, b - .02]
        x = [0, w * .90, w * .975, w * .995, w, w * .99, w * .975]
        z = [max(k, a) if i else max(k, a if a > .5 else k) for i, k in enumerate(z)]
        rw = w * (q["rw"] + (1 - q["rw"]) * max(0, 1 - up / .35))
        g = [(w * .955, b + .012), (w * .955 + (rw - w * .955) * .06, b + .05 * min(1, up / .3)), (w * .955 + (rw - w * .955) * .88, b + up * .86), (rw * .965, r - .035 * min(1, up / .3)), (rw * .82, r + .004), (rw * .42, r + .022), (0, r + .028)]
        rows.append([(X, y, Z) for X, Z in zip(x, z)] + [(X, y, Z) for X, Z in g])
    nseg = len(rows[0])
    vs, fs, fm = [], [], []
    mats = [paint, glass, blk, plast]
    for s in (1, -1):
        b0 = len(vs)
        vs += [(X * s, Y, Z) for r in rows for X, Y, Z in r]
        for i in range(len(rows) - 1):
            ym = (ys[i] + ys[i + 1]) / 2
            for k in range(nseg - 1):
                f = [b0 + i * nseg + k, b0 + (i + 1) * nseg + k, b0 + (i + 1) * nseg + k + 1, b0 + i * nseg + k + 1]
                if s < 0:
                    f = f[::-1]
                m = 0
                if k == 0:
                    m = 3
                elif k in (1, 2):
                    m = 3 if k == 1 else 0
                if k == 8 and any(a <= ym <= b for a, b in q["win"]):
                    m = 1
                elif k in (8,) and q["win"][0][0] - .05 < ym < q["win"][-1][1] + .05:
                    m = 2
                if k >= 9 and q["ws"][0] < ym < q["ws"][1]:
                    m = 1 if k > 9 else 2
                if k >= 9 and q["rs"][0] < ym < q["rs"][1]:
                    m = 1 if k > 9 else 0
                fs.append(f)
                fm.append(m)
        for i, fl in ((0, False), (len(rows) - 1, True)):  # nose and tail caps
            for k in range(1, nseg // 2):
                pass
    ob = kit.make("shell", vs, fs, mats, fm, None, True)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0008)
    for f in bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)["faces"]:
        f.material_index = 0
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for e in bm.edges:
        if len(e.link_faces) == 2 and (e.calc_face_angle(0) > .62 or e.link_faces[0].material_index != e.link_faces[1].material_index):
            e.smooth = False
    bm.to_mesh(ob.data)
    bm.free()
    P = [ob]
    sf = Surface(ob)
    W = lambda y: curve(q["plan"], y)
    B = lambda y: curve(q["belt"], y)
    front, back = Y0, Y1
    # wheels and wells
    for w in q["wheels"]:
        for s in (1, -1):
            x = s * (W(w) - .105)
            c = V((x, w, q["r"]))
            P.append(ring("tyre", c, q["r"] - .055, .058, mat("cartyre", "#131314", .95), 1.55, 5, 22, 10))
            P.append(disc("rim", c + V((s * .045, 0, 0)), q["r"] * .64, .018, mat("carrim", "#8D9194", .3, .85), 26, .008))
            for i in range(7):
                a = 2 * math.pi * i / 7
                d = V((0, math.cos(a), math.sin(a)))
                P.append(tube("hole", [c + V((s * .0645, 0, 0)) + d * q["r"] * .30, c + V((s * .0645, 0, 0)) + d * q["r"] * .52], q["r"] * .068, blk, N, seg=8, sub=1, ref=(1, 0, 0), flat=1))
            P.append(disc("cap", c + V((s * .066, 0, 0)), q["r"] * .15, .006, chrome, 14, .002))
            P.append(disc("well", c - V((s * .13, 0, 0)), rad * .99, .004, blk, 22, .001))
    # seams, handles, sills
    for a, b in q["win"]:
        for yy in (a - .03, b + .03):
            if yy < q["win"][0][0] or yy > q["win"][-1][1] + .02 or any(abs(yy - w) < rad + .02 for w in q["wheels"]):
                continue
            for s in (1, -1):
                pts = [sf.hit((0, yy, z), (s, 0, 0), .0006)[0] for z in (base + .12, .45, .65, B(yy) - .03)]
                P.append(tube("seam", pts, .0045, blk, N, seg=4, sub=2, ref=(0, 1, 0)))
        for s in (1, -1):
            h = sf.hit((0, b - .10, B(b) - .11), (s, 0, 0), .010)[0]
            P.append(tube("handle", [h + V((0, -.065, 0)), h + V((s * .008, 0, 0)), h + V((0, .065, 0))], .010, chrome if kind == "sedan" else paint, N, seg=7, sub=2, ref=(0, 0, 1)))
    for s in (1, -1):
        y0 = q["win"][0][0] + .06
        c = V((s * (W(y0) + .085), y0 - .02, B(y0) + .085))
        P.append(ball("mirror", c, (.075, .055, .055), paint, N, 14, 9))
        P.append(plate("mirglass", kit_rr(.10, .07, .3), .003, chrome, N, _M(c + V((0, .052, 0)))))
        P.append(tube("mirarm", [c, V((s * W(y0) * .95, y0, B(y0) + .03))], .014, blk, N, seg=6, sub=1, ref=(0, 1, 0)))
    # rear: lamps, plate, bumper, handle, wiper
    top = max(curve(q["roof"], back - .02), curve(q["roof"], back - .10)) - .05
    zb = .58 * B(back)
    for s in (1, -1):
        for z0, z1, m in ((zb + .10, min(top, B(back) + (.24 if kind in ("van", "bus") else -.04)), red), (zb + .02, zb + .10, amb)):
            pts = []
            for i in range(4):
                z = z0 + (z1 - z0) * i / 3
                try:
                    p = sf.hit((s * W(back - .02) * .90, back * .5, z), (0, 1, 0), .004)[0]
                    if p.y > back - .45:
                        pts.append(p)
                except ValueError:
                    pass
            if len(pts) > 1:
                P.append(tube("rlamp", pts, .052 if kind != "sedan" else .075, m, N, seg=8, sub=2, ref=(1, 0, 0), flat=.45, n=4))
        try:
            c, n = sf.hit((s * W(front) * .84, front * .5, .84 * B(front)), (0, -1, 0), .004)
            P.append(ball("hlamp", c, (.125, .040, .070), chrome, N, 18, 10, frame(n)))
            P.append(ball("hlens", c + n * .012, (.085, .034, .050), lamp, N, 16, 9, frame(n)))
            P.append(ball("hsig", c + V((s * .11, .06, 0)), (.045, .035, .050), amb, N, 12, 8))
        except ValueError:
            pass
    for yd, y, z in ((1, back, zb - .02), (-1, front, base + .22)):
        try:
            c = sf.hit((0, y * .5, z), (0, yd, 0), .014)[0]
        except ValueError:
            continue
        P.append(plate("plate", kit_rr(.38, .13, .08), .008, mat("plate_white2", "#D9DAD6", .5), N, _M(c), .001))
        P.append(kit.text_on(Surface(P[-1]), "AB 1912 KD", V((0, c.y - yd * .4, c.z)), (0, yd, 0), .060, mat("ink", "#17110E", .35), N, .002))
    for yd, y in ((-1, front), (1, back)):  # bumpers follow the body
        pts = []
        for x in (-.97, -.8, -.45, 0, .45, .8, .97):
            try:
                pts.append(sf.hit((x * W(y), y * .5, base + .20), (0, yd, 0), .010)[0])
            except ValueError:
                pass
        P.append(tube("bumper", pts, .062, plast if kind in ("van", "bus") else paint, N, seg=8, sub=3, ref=(0, 0, 1), flat=.45, n=4))
    g = [(-.30, -.045), (.30, -.045), (.34, .045), (-.34, .045)]
    try:
        c = sf.hit((0, front * .5, .84 * B(front)), (0, -1, 0), .006)[0]
        P.append(plate("grille", g, .012, blk, N, _M(c), .004))
        for i in range(4):
            P.append(tube("bar", [c + V((-.29, -.008, -.030 + .02 * i)), c + V((.29, -.008, -.030 + .02 * i))], .0035, chrome, N, seg=4, sub=1, ref=(0, 0, 1)))
    except ValueError:
        pass
    P.append(tube("aerial", [(.0, q["rs"][0] - .25, curve(q["roof"], q["rs"][0] - .25) + .02), (0, q["rs"][0] - .05, curve(q["roof"], q["rs"][0] - .25) + .22)], .004, blk, N, seg=5, sub=1, ref=(1, 0, 0)))
    return P


def _M(pos):
    m = Matrix.Identity(4)
    m.translation = V(pos)
    return m
