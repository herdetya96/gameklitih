"""Modelling + rigging helpers shared by the character scripts.

Conventions: metres, Z up, characters face -Y, character's left is +X.
Every part is a "loft": a stack of superellipse rings with per-ring bone
weights, so meshes come out of the generator already skinned.
"""
import math
import bpy
import textures
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

V = Vector
UV_UNIT = .05  # metres per UV unit
LITE = False  # game LODs skip stitching and tyre blocks
_mats = {}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()
    textures.reset()


def mat(name, hexcol, rough=0.75, metal=0.0, emit=0.0, coat=0.0):
    if name in _mats:
        return _mats[name]
    h = hexcol.lstrip("#")
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*lin, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*lin, 1)
        b.inputs["Emission Strength"].default_value = emit
    if coat:
        b.inputs["Coat Weight"].default_value = coat
    if name.startswith("skin"):
        b.inputs["Subsurface Weight"].default_value = .12
        b.inputs["Subsurface Radius"].default_value = (.02, .008, .004)
    m.diffuse_color = (*lin, 1)
    m["emit"], m["metal"], m["rough"] = emit, metal, rough
    textures.dress(m, b, lin)
    _mats[name] = m
    return m


# ------------------------------------------------------------------ meshes
def make(name, verts, faces, mats, fmat=None, weights=None, smooth=True, uvs=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    if not isinstance(mats, (list, tuple)):
        mats = [mats]
    for m in mats:
        me.materials.append(m)
    for i, p in enumerate(me.polygons):
        p.use_smooth = smooth
        if fmat:
            p.material_index = fmat[i]
    uv = me.uv_layers.new(name="UVMap")
    if uvs is None:  # box projection
        uvs = []
        for p in me.polygons:
            k = max(range(3), key=lambda a: abs(p.normal[a]))
            a, b = ((1, 2), (0, 2), (0, 1))[k]
            for vi in p.vertices:
                c = me.vertices[vi].co
                uvs += (c[a] / UV_UNIT, c[b] / UV_UNIT)
    uv.data.foreach_set("uv", uvs)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    if weights:
        for i, w in enumerate(weights):
            for b, x in w.items():
                if x > 0.001:
                    g = ob.vertex_groups.get(b) or ob.vertex_groups.new(name=b)
                    g.add([i], x, "REPLACE")
    me.update()
    return ob


def R(pos, rx, ry=None, n=2.0, w=None):
    """One loft ring."""
    return dict(p=V(pos), rx=rx, ry=rx if ry is None else ry, n=n, w=w)


def _cr(a, b, c, d, t):
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t
                  + (3 * b - 3 * c + d - a) * t ** 3)


def _dense(rings, sub):
    out, last = [], len(rings) - 1
    for i in range(last):
        a, b, c, d = (rings[max(0, min(last, j))] for j in (i - 1, i, i + 1, i + 2))
        for s in range(sub):
            t = s / sub
            r = {k: _cr(a[k], b[k], c[k], d[k], t) for k in ("p", "rx", "ry", "n")}
            r["rx"], r["ry"] = max(r["rx"], 1e-4), max(r["ry"], 1e-4)
            r["n"] = max(r["n"], 1.2)
            keys = set(b["w"]) | set(c["w"])
            r["w"] = {k: b["w"].get(k, 0) * (1 - t) + c["w"].get(k, 0) * t for k in keys}
            out.append(r)
    out.append(dict(rings[-1]))
    return out


def loft(name, rings, mats, w=None, seg=20, sub=3, ref=(1, 0, 0), caps=(True, True),
         arc=None, fmat=None, solid=0.0, smooth=True, deform=None, axis=None, folds=None):
    """Sweep rings into a skinned tube. fmat(v01, u01, ringidx, segidx)->slot.

    folds(q, v01, angle) returns a height along the outward direction (cloth creases).
    arc=(a0, a1) in degrees leaves the tube open (0 = +ref, -90 = front)."""
    for r in rings:
        if r["w"] is None:
            r["w"] = w or {}
    rs = _dense(rings, sub)
    verts, weights, faces, fm = [], [], [], []
    n = len(rs)
    cols = seg + 1 if arc else seg
    for i, r in enumerate(rs):
        t = V(axis) if axis else (rs[min(i + 1, n - 1)]["p"] - rs[max(i - 1, 0)]["p"])
        t = t.normalized()
        u = V(ref) - t * V(ref).dot(t)
        u.normalize()
        v = t.cross(u)
        for j in range(cols):
            if arc:
                a = math.radians(arc[0] + (arc[1] - arc[0]) * j / seg)
            else:
                a = 2 * math.pi * j / seg
            c, s = math.cos(a), math.sin(a)
            e = 2 / r["n"]
            x = math.copysign(abs(c) ** e, c) * r["rx"]
            y = math.copysign(abs(s) ** e, s) * r["ry"]
            q = r["p"] + u * x + v * y
            if deform:
                q = deform(q, i / (n - 1), a)
            if folds:
                q = q + (q - r["p"]).normalized() * folds(q, i / (n - 1), a)
            verts.append(q)
            weights.append(r["w"])
    # metric UVs: whole tiles around the girth, true length along the sweep
    girth = sum(2 * math.pi * math.sqrt((r["rx"] ** 2 + r["ry"] ** 2) / 2) for r in rs) / n
    girth = max(1, round(girth / UV_UNIT)) if not arc else girth / UV_UNIT * (arc[1] - arc[0]) / 360
    ln, uvs = [0.0], []
    for i in range(1, n):
        ln.append(ln[-1] + (rs[i]["p"] - rs[i - 1]["p"]).length / UV_UNIT)
    for i in range(n - 1):
        for j in range(seg):
            k = (j + 1) % cols
            u0, u1 = girth * j / seg, girth * (j + 1) / seg
            uvs += (u0, ln[i], u1, ln[i], u1, ln[i + 1], u0, ln[i + 1])
            faces.append((i * cols + j, i * cols + k, (i + 1) * cols + k, (i + 1) * cols + j))
            fm.append(fmat(i / (n - 1), j / seg, i, j) if fmat else 0)
    if not arc:
        for end, on in ((0, caps[0]), (n - 1, caps[1])):
            if not on:
                continue
            c = sum((verts[end * cols + j] for j in range(cols)), V()) / cols
            verts.append(c)
            weights.append(rs[end]["w"])
            ci = len(verts) - 1
            for j in range(cols):
                a, b = end * cols + j, end * cols + (j + 1) % cols
                faces.append((ci, b, a) if end == 0 else (ci, a, b))
                qa, qb = (2 * math.pi * (j + o) / seg for o in ((1, 0) if end == 0 else (0, 1)))
                e = rs[end]["rx"] / UV_UNIT
                uvs += (0, 0, e * math.cos(qa), e * math.sin(qa), e * math.cos(qb), e * math.sin(qb))
                fm.append(fmat(end and 1.0, j / seg, min(end, n - 2), j) if fmat else 0)
    ob = make(name, verts, faces, mats, fm, weights, smooth, uvs)
    if solid:
        m = ob.modifiers.new("s", "SOLIDIFY")
        m.thickness, m.offset = solid, 1
        apply_mods(ob)
    return ob


def creases(spots, amp=.006, base=.0015, freq=26, seed=0, axis=(0, 0, 1)):
    """Cloth folds: ridges across the limb, strongest near `spots` [(point, radius, gain)]."""
    ax, off = V(axis).normalized(), V((seed * 7.3, seed * 3.1, seed * 5.7))
    spots = [(V(p), r, g) for p, r, g in spots]

    def f(q, v, a):
        m = sum(g * math.exp(-((q - p).length / r) ** 2) for p, r, g in spots)
        t = q.dot(ax)
        w = (q - ax * t) * 7 + ax * (t * freq) + off
        n = noise.noise(w)
        ridge = 1 - 2 * abs(n) ** .7
        return amp * m * ridge + base * noise.noise(w * .45)
    return f


def stitch(sf, pts, m, w, n=12, size=.0016, lift=.0012, duty=.55):
    """Dashed thread along a polyline of (origin, direction) projected on a surface."""
    if LITE:
        return []
    out, L = [], len(pts) - 1

    def at(t):
        i = min(int(t * L), L - 1)
        f = t * L - i
        o, d = V(pts[i][0]).lerp(V(pts[i + 1][0]), f), V(pts[i][1]).lerp(V(pts[i + 1][1]), f)
        return sf.hit(o, d, lift)[0]
    for k in range(n):
        try:
            a, b = at(k / n), at((k + duty) / n)
        except ValueError:
            continue
        if (a - b).length < .04:
            out.append(tube("stitch", [a, b], size, m, w, seg=5, sub=1, ref="auto"))
    return out


def tube(name, pts, rad, m, w, seg=8, sub=3, ref=(0, 0, 1), flat=1.0, n=2.0, closed=False):
    pts = [V(p) for p in pts]
    if closed:
        pts = pts + [pts[0]]
    if ref == "auto":
        d = (pts[-1] - pts[0]).normalized()
        ref = (0, 0, 1) if abs(d.z) < 0.8 else (0, 1, 0)
    rads = rad if isinstance(rad, (list, tuple)) else [rad] * len(pts)
    return loft(name, [R(p, r, r * flat, n) for p, r in zip(pts, rads)], m, w,
                seg=seg, sub=sub, ref=ref, caps=(not closed, not closed))


def ball(name, c, r, m, w, seg=16, rings=10, rot=None):
    """Ellipsoid; r is a radius or (rx, ry, rz)."""
    r = V((r, r, r)) if isinstance(r, (int, float)) else V(r)
    M = rot or Matrix.Identity(3)
    vs, fs = [V((0, 0, -1))], []
    for i in range(1, rings):
        p = -math.pi / 2 + math.pi * i / rings
        for j in range(seg):
            a = 2 * math.pi * j / seg
            vs.append(V((math.cos(p) * math.cos(a), math.cos(p) * math.sin(a), math.sin(p))))
    vs.append(V((0, 0, 1)))
    top = len(vs) - 1
    for j in range(seg):
        k = (j + 1) % seg
        fs.append((0, 1 + k, 1 + j))
        for i in range(rings - 2):
            a = 1 + i * seg
            fs.append((a + j, a + k, a + seg + k, a + seg + j))
        a = 1 + (rings - 2) * seg
        fs.append((a + j, a + k, top))
    vs = [V(c) + M @ V((v.x * r.x, v.y * r.y, v.z * r.z)) for v in vs]
    return make(name, vs, fs, m, None, [w] * len(vs))


def plate(name, outline, depth, m, w, M, bevel=0.0, hole=None, smooth=False):
    """Extrude a 2D outline (xz) by depth along local y, then transform by M."""
    n = len(outline)
    vs = [V((x, y, z)) for y in (-depth / 2, depth / 2) for x, z in outline]
    fs = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    if hole:
        h = len(vs)
        vs += [V((x, y, z)) for y in (-depth / 2, depth / 2) for x, z in hole]
        for i in range(n):
            k = (i + 1) % n
            fs += [(h + k, h + i, h + n + i, h + n + k),
                   (i, h + i, h + k, k), (n + k, h + n + k, h + n + i, n + i)]
    else:
        fs += [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    ob = make(name, [M @ v for v in vs], fs, m, None, [w] * len(vs), smooth)
    if bevel:
        b = ob.modifiers.new("b", "BEVEL")
        b.width, b.segments, b.limit_method = bevel, 2, "ANGLE"
        apply_mods(ob)
    fix_normals(ob)
    return ob


def apply_mods(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True,
                                         depsgraph=dg)
    ob.modifiers.clear()
    old, ob.data = ob.data, me
    bpy.data.meshes.remove(old)


def fix_normals(ob):
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()


# ---------------------------------------------------------------- surfaces
class Surface:
    """Raycast target used to stick details on top of already-built parts."""

    def __init__(self, *obs):
        vs, fs = [], []
        for o in obs:
            k = len(vs)
            vs += [v.co.copy() for v in o.data.vertices]
            fs += [tuple(k + i for i in p.vertices) for p in o.data.polygons]
        self.t = BVHTree.FromPolygons(vs, fs)

    def hit(self, origin, direction, lift=0.0):
        """Outermost hit when looking from far outside back towards origin."""
        d = V(direction).normalized()
        loc, nor, *_ = self.t.ray_cast(V(origin) + d * 2, -d)
        if loc is None:
            raise ValueError(f"no surface from {origin} along {direction}")
        if nor.dot(d) < 0:
            nor = -nor
        return loc + nor * lift, nor


def frame(normal, up=(0, 0, 1)):
    """3x3 whose -Y is the outward normal and Z is roughly up."""
    y = -V(normal).normalized()
    x = y.cross(V(up)).normalized()
    return Matrix((x, y, x.cross(y))).transposed()


def text_on(surface, txt, center, direction, size, m, w, lift=0.004, font_scale=1.0):
    """Flat lettering projected on to a surface."""
    cu = bpy.data.curves.new("t", "FONT")
    cu.body, cu.size, cu.align_x, cu.align_y = txt, size, "CENTER", "CENTER"
    cu.resolution_u, cu.offset = 2, size * 0.022
    ob = bpy.data.objects.new("t", cu)
    bpy.context.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bpy.data.objects.remove(ob)
    F = frame(direction)
    vs = []
    for v in me.vertices:
        p = V(center) + F @ V((v.co.x * font_scale, 0, v.co.y))
        vs.append(surface.hit(p, direction, lift)[0])
    return make("text", vs, [tuple(p.vertices) for p in me.polygons], m, None, [w] * len(vs))


# --------------------------------------------------------------------- rig
ARM_ANGLE = 38  # A-pose, degrees away from straight down


class Rig:
    """Humanoid skeleton. Joint positions double as modelling landmarks."""

    def __init__(self, hip=0.76, knee=0.43, ankle=0.09, waist=0.88, chest=1.02, shoulder=1.155,
                 neck=1.215, headtop=1.68, sx=0.175, lx=0.085, upper=0.235, fore=0.215):
        self.J = J = {}
        a = math.radians(ARM_ANGLE)
        J["hips"], J["spine"], J["chest"] = V((0, 0, hip)), V((0, 0, waist)), V((0, 0, chest))
        J["neck"], J["head"], J["top"] = V((0, 0, neck)), V((0, 0, neck + 0.05)), V((0, 0, headtop))
        for s, t in ((1, "L"), (-1, "R")):
            d = V((s * math.sin(a), 0, -math.cos(a)))
            J["arm." + t] = V((s * sx, 0.005, shoulder))
            J["elbow." + t] = J["arm." + t] + d * upper
            J["wrist." + t] = J["elbow." + t] + d * fore
            J["hand." + t] = J["wrist." + t] + d * 0.12
            J["leg." + t] = V((s * lx, 0, hip - 0.02))
            J["knee." + t] = V((s * lx, -0.006, knee))
            J["ankle." + t] = V((s * lx, 0.012, ankle))
            J["toe." + t] = V((s * lx, -0.13, 0.03))

    BONES = [("hips", "hips", "spine", None), ("spine", "spine", "chest", "hips"),
             ("chest", "chest", "neck", "spine"), ("neck", "neck", "head", "chest"),
             ("head", "head", "top", "neck")] + [
        b for t in "LR" for b in (
            (f"upperarm.{t}", f"arm.{t}", f"elbow.{t}", "chest"),
            (f"forearm.{t}", f"elbow.{t}", f"wrist.{t}", f"upperarm.{t}"),
            (f"hand.{t}", f"wrist.{t}", f"hand.{t}", f"forearm.{t}"),
            (f"thigh.{t}", f"leg.{t}", f"knee.{t}", "hips"),
            (f"shin.{t}", f"knee.{t}", f"ankle.{t}", f"thigh.{t}"),
            (f"foot.{t}", f"ankle.{t}", f"toe.{t}", f"shin.{t}"))]

    def arm_dir(self, t):
        return (self.J["wrist." + t] - self.J["arm." + t]).normalized()

    def build(self, name, parts):
        """Join parts into one skinned mesh and return (armature, mesh)."""
        ad = bpy.data.armatures.new(name + "_rig")
        arm = bpy.data.objects.new(name + "_rig", ad)
        bpy.context.collection.objects.link(arm)
        bpy.context.view_layer.objects.active = arm
        bpy.ops.object.mode_set(mode="EDIT")
        for b, h, t, p in self.BONES:
            e = ad.edit_bones.new(b)
            e.head, e.tail = self.J[h], self.J[t]
            if p:
                e.parent = ad.edit_bones[p]
        bpy.ops.object.mode_set(mode="OBJECT")
        for o in bpy.context.selected_objects:
            o.select_set(False)
        for o in parts:
            o.select_set(True)
        bpy.context.view_layer.objects.active = parts[0]
        bpy.ops.object.join()
        me = parts[0]
        me.name = me.data.name = name
        me.parent = arm
        me.modifiers.new("Armature", "ARMATURE").object = arm
        arm["klitih_char"] = name
        for b in arm.pose.bones:
            b.rotation_mode = "QUATERNION"
        return arm, me


def rot(axis, deg):
    return Matrix.Rotation(math.radians(deg), 3, V(axis) if not isinstance(axis, str) else axis)


def pose(arm, p, frame_no=None):
    """Pose from readable angles (degrees); any missing key means rest.

    hips/spine/chest/head: (pitch, yaw, roll).  leg.X: (swing, spread, knee, foot)
    arm.X: (swing, out, elbow, twist); swing forward is positive, out=0 hangs down.
    lift: hip offset in metres (x, y, z)."""
    out = {}
    for b in ("hips", "spine", "chest", "neck", "head"):
        x, z, y = p.get(b, (0, 0, 0))
        out[b] = rot("Z", z) @ rot("Y", y) @ rot("X", x)
    for t, s in (("L", 1), ("R", -1)):
        sw, sp, kn, ft = p.get("leg." + t, (0, 0, 0, 0))
        out["thigh." + t] = rot("Y", -s * sp) @ rot("X", -sw)
        out["shin." + t] = rot("X", kn)
        out["foot." + t] = rot("X", ft)
        sw, o, el, tw = p.get("arm." + t, (0, 8, 10, 0))
        a = math.radians(ARM_ANGLE)
        ax = (math.cos(a), 0, s * math.sin(a))
        d = (s * math.sin(a), 0, -math.cos(a))
        out["upperarm." + t] = rot("X", -sw) @ rot("Y", s * (ARM_ANGLE - o))
        out["upperarm." + t] = out["upperarm." + t] @ rot(d, s * tw)
        out["forearm." + t] = rot(ax, -el)
        hx, hz = p.get("hand." + t, (0, 0))
        out["hand." + t] = rot(ax, -hx) @ rot(d, s * hz)
    if "ik" in p:
        _solve_ik(arm, p, out)
    for b, r in out.items():
        pb = arm.pose.bones[b]
        m = pb.bone.matrix_local.to_3x3()
        q = (m.inverted() @ r @ m).to_quaternion()
        if frame_no is not None and pb.rotation_quaternion.dot(q) < 0:
            q.negate()
        pb.rotation_quaternion = q
        if frame_no is not None:
            pb.keyframe_insert("rotation_quaternion", frame=frame_no)
    pb = arm.pose.bones["hips"]
    m = pb.bone.matrix_local.to_3x3()
    pb.location = m.inverted() @ V(p.get("lift", (0, 0, 0)))
    if frame_no is not None:
        pb.keyframe_insert("location", frame=frame_no)


def _frames(d, h):
    """Orthonormal basis from a limb direction and a hinge axis."""
    d = V(d).normalized()
    h = (V(h) - d * V(h).dot(d)).normalized()
    return Matrix((d, h, d.cross(h))).transposed()


def _solve_ik(arm, p, out):
    """Two-bone IK for contacts given in armature space.

    p["ik"] = {"foot.L": (ankle, pole), "grip.L": (point, bar_axis_inward, fingers, pole),
               "palm.L": (wrist, fingers, palm_normal, pole)}"""
    J = {b.name: b.head_local.copy() for b in arm.data.bones}
    D, P = {}, {"hips": J["hips"] + V(p.get("lift", (0, 0, 0)))}
    D["hips"] = out["hips"]
    for b, q in (("spine", "hips"), ("chest", "spine"), ("neck", "chest"), ("head", "neck")):
        D[b], P[b] = D[q] @ out[b], P[q] + D[q] @ (J[b] - J[q])
    for key, spec in p["ik"].items():
        kind, t = key.split(".")
        s = 1 if t == "L" else -1
        a = math.radians(ARM_ANGLE)
        leg = kind == "foot"
        names = (("thigh.", "shin.", "foot.") if leg else ("upperarm.", "forearm.", "hand."))
        u, l, e = (n + t for n in names)
        par = "hips" if leg else "chest"
        root = P[par] + D[par] @ (J[u] - J[par])
        rd = (J[l] - J[u]).normalized()
        if leg:
            target, pole, hinge, De = V(spec[0]), V(spec[1]), V((1, 0, 0)), rot("X", spec[2] if len(spec) > 2 else 0)
        else:
            hinge, F, d = V((math.cos(a), 0, s * math.sin(a))), V((0, -1, 0)), (J[e] - J[l]).normalized()
            pn = V((-s * math.cos(a), 0, -math.sin(a)))
            pole = V(spec[-1])
            if kind == "grip":
                De = _frames(spec[2], spec[1]) @ _frames(d, F).transposed()
                target = V(spec[0]) - De @ (d * .0946 + pn * .0213)
            else:
                De = _frames(spec[1], spec[2]) @ _frames(d, pn).transposed()
                target = V(spec[0])
        l1, l2 = (J[l] - J[u]).length, (J[e] - J[l]).length
        v = target - root
        dist = min(v.length, (l1 + l2) * .995)
        if v.length > (l1 + l2):
            print(f"IKWARN {arm.name} {key}: {v.length - l1 - l2:.3f} m out of reach")
        n = v.normalized()
        c = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)
        side = (pole - n * pole.dot(n)).normalized()
        mid = root + n * (l1 * c) + side * (l1 * math.sqrt(max(0, 1 - c * c)))
        # hinge direction: rest hinge is +X for knees (bend back) and `hinge` for elbows (bend forward)
        h = n.cross(side) if leg else side.cross(n)
        h = -h if leg else h
        d1, d2 = (mid - root).normalized(), (root + n * dist - mid).normalized()
        Du = _frames(d1, h) @ _frames(rd, hinge).transposed()
        Dl = _frames(d2, h) @ _frames((J[e] - J[l]).normalized(), hinge).transposed()
        out[u], out[l], out[e] = D[par].transposed() @ Du, Du.transposed() @ Dl, Dl.transposed() @ De


def action(arm, name, keys):
    """keys: [(frame, pose dict)]. Stored on its own NLA track for glTF export."""
    arm.animation_data_create()
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm.animation_data.action = act
    for f, p in keys:
        pose(arm, p, f)
    slot = arm.animation_data.action_slot
    arm.animation_data.action = None
    tr = arm.animation_data.nla_tracks.new()
    tr.name = name
    st = tr.strips.new(name, int(keys[0][0]), act)
    if slot and not st.action_slot:
        st.action_slot = slot
    tr.mute = True
    return act
