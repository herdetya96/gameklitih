"""Realistic people from MakeHuman's CC0 base mesh, targets and system clothes.

Set MHDATA to a folder with base.obj, default.mhskel, default_weights.mhw,
targets/, skins/ and the clothing folders. Everything is refitted to the
morphed body, skinned to a small game skeleton and packed in one 1024 atlas."""
import json
import math
import os
import bpy
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image, ImageDraw, ImageFilter, ImageFont

MH = os.environ.get("MHDATA", "mh")
V = Vector
AT = 1024
CELL = {"skin": (0, 0, 512), "cloth": (512, 0, 512), "hair": (0, 512, 384), "vest": (384, 512, 384), "shoes": (768, 512, 256), "eyes": (768, 768, 128), "pal": (896, 768, 128), "brow": (768, 896, 128)}

BONES = [("hips", None), ("spine", "hips"), ("chest", "spine"), ("neck", "chest"), ("head", "neck")] + [
    b for t in "LR" for b in ((f"clav.{t}", "chest"), (f"upperarm.{t}", f"clav.{t}"), (f"forearm.{t}", f"upperarm.{t}"), (f"twist.{t}", f"forearm.{t}"), (f"hand.{t}", f"forearm.{t}"),
                              (f"thigh.{t}", "hips"), (f"shin.{t}", f"thigh.{t}"), (f"foot.{t}", f"shin.{t}"))]


def bone_of(b):
    """MakeHuman bone -> game bone."""
    n, _, s = b.partition(".")
    t = "." + s if s else ""
    for k, v in (("lowerarm02", "twist"), ("lowerarm", "forearm"), ("upperarm", "upperarm"), ("shoulder", "clav"), ("clavicle", "clav"), ("wrist", "hand"), ("metacarpal", "hand"), ("finger", "hand"),
                 ("upperleg", "thigh"), ("lowerleg", "shin"), ("foot", "foot"), ("toe", "foot")):
        if n.startswith(k):
            return v + t
    if n in ("root",) or n.startswith("pelvis"):
        return "hips"
    if n in ("spine05", "spine04"):
        return "hips" if n == "spine05" else "spine"
    if n == "spine03":
        return "spine"
    if n in ("spine02", "spine01") or n.startswith("breast"):
        return "chest"
    return "neck" if n in ("neck01", "neck02") else "head"


# emblem rectangle in the 512 px clothing textures, and where to copy plain cloth from
LOGO = {"male_casualsuit02": (252, 53, 322, 119, 0, 68), "male_casualsuit04": (252, 53, 322, 119, 0, 68), "female_casualsuit01": (364, 80, 446, 156, -84, 0)}


class Base:
    """Parsed base mesh; loaded once."""
    _it = None

    def __new__(cls):
        if cls._it is None:
            cls._it = o = super().__new__(cls)
            o.load()
        return cls._it

    def load(self):
        v, vt, f, ft, grp, joints, cur = [], [], [], [], [], {}, None
        for line in open(f"{MH}/base.obj"):
            p = line.split()
            if not p:
                continue
            if p[0] == "v":
                v.append([float(q) for q in p[1:4]])
            elif p[0] == "vt":
                vt.append([float(q) for q in p[1:3]])
            elif p[0] == "g":
                cur = p[1]
            elif p[0] == "f":
                a = [q.split("/") for q in p[1:]]
                ids = [int(q[0]) - 1 for q in a]
                if cur == "body":
                    f.append(ids)
                    ft.append([int(q[1]) - 1 for q in a])
        self.v, self.vt, self.f, self.ft = np.array(v), np.array(vt), f, ft
        self.skel = json.load(open(f"{MH}/default.mhskel"))
        w = json.load(open(f"{MH}/default_weights.mhw"))["weights"]
        self.fine = {b: [(i, x) for i, x in q] for b, q in w.items()}
        n = len(self.v)
        self.names = [b for b, _ in BONES]
        self.w = np.zeros((n, len(self.names)))
        for b, q in w.items():
            k = self.names.index(bone_of(b))
            for i, x in q:
                self.w[i, k] += x
        s = self.w.sum(1, keepdims=True)
        self.w = np.divide(self.w, s, out=np.zeros_like(self.w), where=s > 0)
        self.w[s[:, 0] == 0, 0] = 1

    def target(self, name):
        d = np.zeros_like(self.v)
        for line in open(f"{MH}/targets/{name}.target"):
            p = line.split()
            if len(p) == 4 and p[0][0] != "#":
                d[int(p[0])] = [float(q) for q in p[1:]]
        return d


def rotm(axis, a):
    return np.array(Matrix.Rotation(a, 3, V(axis)))


class Human:
    def __init__(self, name, height=1.68, sex="male", mus="averagemuscle", wt="averageweight", extra=(), curl=(1.12, 1.50, .85), hands=("grip", "grip"), hd=1):
        self.name, B, self.hd = name, Base(), hd  # hd: atlas scale, 2 for the leads
        self.B = B
        v = B.v + B.target(f"universal-{sex}-young-{mus}-{wt}") + B.target(f"asian-{sex}-young")
        for t, k in extra:
            v = v + B.target(t) * k
        self.raw = v
        self.parts, self.tags = [], []  # (verts, faces, uvs(list per face corner), weights array)
        self.img = Image.new("RGBA", (AT * hd, AT * hd), (90, 90, 90, 255))
        self.pal = {}
        joint = {k: v[q].mean(0) for k, q in B.skel["joints"].items()}
        body = v[: max(max(q) for q in B.f) + 1]
        self.k = height / (body[:, 1].max() - body[:, 1].min())
        self.y0 = body[:, 1].min()
        self.curl(joint, curl, hands)
        self.jt = {k: self.tr(q[None])[0] for k, q in joint.items()}
        self.landmarks()

    def tr(self, p):
        """MakeHuman decimetres, Y up, facing +Z -> metres, Z up, facing -Y."""
        return np.stack([p[:, 0] * self.k, -p[:, 2] * self.k, (p[:, 1] - self.y0) * self.k], 1)

    def curl(self, joint, amt, hands):
        """Bend the fingers in the rest mesh, so the game needs no finger bones."""
        v = self.raw
        for s, mode in zip("LR", hands):
            amtk = {"grip": 1.0, "relax": .38, "open": .12}[mode]
            J = lambda f, k: joint[f"finger{f}-{k}.{s}____head"]
            base, d = J(3, 1), J(3, 2) - J(3, 1)
            d /= np.linalg.norm(d)
            tip = joint[f"finger3-3.{s}____tail"] - base
            pn = tip - d * tip.dot(d)
            side = J(2, 1) - J(5, 1)
            n = np.cross(d, side)
            n /= np.linalg.norm(n)
            pn = n if n.dot(pn) > 0 else -n
            for f in range(1, 6):
                T = np.eye(4)
                for k in range(1, 4):
                    h, t = joint[f"finger{f}-{k}.{s}____head"].copy(), joint[f"finger{f}-{k}.{s}____tail"].copy()
                    dd = (t - h) / np.linalg.norm(t - h)
                    ax = np.cross(dd, pn if f > 1 else pn * .55 - side / np.linalg.norm(side) * .8)
                    ax /= np.linalg.norm(ax)
                    a = amt[k - 1] * amtk * (1 if f > 1 else (.48, .62, .85)[k - 1])
                    L = np.eye(4)
                    L[:3, :3] = rotm(ax, a)
                    L[:3, 3] = h - L[:3, :3] @ h
                    T = T @ L
                    for i, x in self.B.fine.get(f"finger{f}-{k}.{s}", []):
                        self._acc(i, x, T)
                    joint[f"_f{f}{k}.{s}"] = (T @ np.append(t, 1))[:3]
            joint[f"_grip.{s}"] = np.mean([joint[f"_f{f}{k}.{s}"] for f in (2, 3, 4) for k in (1, 2, 3)] + [J(f, 1) for f in (2, 3, 4)] * 2, 0)
            joint[f"_pn.{s}"], joint[f"_side.{s}"], joint[f"_d.{s}"] = pn, side, d
        if hasattr(self, "_a"):
            for i, (wsum, P) in self._a.items():
                v[i] = P + v[i] * (1 - min(1, wsum))
            del self._a

    def _acc(self, i, x, T):
        if not hasattr(self, "_a"):
            self._a = {}
        w, P = self._a.get(i, (0.0, np.zeros(3)))
        self._a[i] = (w + x, P + x * (T @ np.append(self.raw[i], 1))[:3])

    def landmarks(self):
        j = self.jt
        H = lambda b, e="head": V(j[f"{b}____{e}"])
        J = self.J = {"hips": H("root") if False else V((0, H("upperleg01.L").y, H("upperleg01.L").z + .06)), "spine": H("spine04"), "chest": H("spine02"), "neck": H("neck01"), "head": H("neck03", "tail")}
        J["top"] = J["head"] + V((0, 0, .17))
        for s in "LR":
            J["clav." + s] = H("clavicle." + s)
            J["upperarm." + s], J["forearm." + s], J["hand." + s] = H("upperarm01." + s), H("lowerarm01." + s), H("wrist." + s)
            J["twist." + s] = H("lowerarm02." + s)
            J["thigh." + s], J["shin." + s], J["foot." + s] = H("upperleg01." + s), H("lowerleg01." + s), H("foot." + s)
            J["toe." + s] = H("toe1-1." + s)
            J["knuckle." + s] = H("finger3-1." + s)
            q = lambda n: V((n[0], -n[2], n[1])).normalized()
            J["grip." + s] = V(j["_grip." + s])
        self.axes = {}
        # directions stored through tr() are points; recover vectors from the raw frame
        for s in "LR":
            a = self.jt["_grip." + s]
            o = self.tr(np.zeros((1, 3)))[0]
            vec = lambda k: V(self.jt[f"{k}.{s}"] - o).normalized()
            self.axes[s] = (vec("_d"), vec("_side"), vec("_pn"))
            del a

    # -- parts
    def paste(self, cell, im, tint=None):
        x, y, n = (q * self.hd for q in CELL[cell])
        im = im.convert("RGBA").resize((n, n), Image.LANCZOS)
        if tint is not None:
            a = np.asarray(im).astype(np.float32)
            a[..., :3] = tint(a[..., :3] / 255).clip(0, 1) * 255
            im = Image.fromarray(a.astype(np.uint8), "RGBA")
        if self.hd > 1 and cell in ("cloth", "vest"):  # weave and lint the source is too small to hold
            a, rng = np.asarray(im).astype(np.float32), np.random.default_rng(n)
            i, j = np.mgrid[0:n, 0:n]
            k = 1 + .055 * np.sin((i + j) * 1.57) + .04 * np.sin((i - j) * 1.57) + rng.normal(0, .035, (n, n))
            a[..., :3] *= k[..., None]
            im = Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")
        self.img.paste(im, (x, y))

    def uv(self, cell, u, v):
        x, y, n = CELL[cell]
        e = 1.5 / n
        u, v = min(max(u, e), 1 - e), min(max(v, e), 1 - e)
        return (x + u * n) / AT, 1 - (y + (1 - v) * n) / AT

    def swatch(self, hexcol):
        """UV of a flat colour in the palette cell."""
        if hexcol not in self.pal:
            k = len(self.pal)
            x, y, n = CELL["pal"]
            ImageDraw.Draw(self.img).rectangle([q * self.hd for q in (x + k % 8 * 16, y + k // 8 * 16, x + k % 8 * 16 + 15.5, y + k // 8 * 16 + 15.5)], fill=hexcol)
            self.pal[hexcol] = ((x + k % 8 * 16 + 8) / AT, 1 - (y + k // 8 * 16 + 8) / AT)
        return self.pal[hexcol]

    def body(self, regions, skin, tint):
        """Keep only the skin that shows: head always, arms by sleeve length."""
        B = self.B
        w = B.w
        nm = B.names
        dom = w.argmax(1)
        ok = {nm.index(r) for r in regions if r in nm}
        zc = (self.J["neck"].z - .085) / self.k + self.y0
        rim = {nm.index(b) for b in ("chest", "clav.L", "clav.R")}  # skin inside an open collar
        keep = [i for i, f in enumerate(B.f) if all(dom[q] in ok or (dom[q] in rim and self.raw[q, 1] > zc and abs(self.raw[q, 0]) * self.k < .075) for q in f)]
        up = {nm.index("upperarm." + t): t for t in "LR"}

        def hidden(f):  # upper arm under a short sleeve; leaving it in pokes through the shirt
            t = up.get(int(dom[f[0]]))
            if not t:
                return False
            a, b = self.J["upperarm." + t], self.J["forearm." + t]
            return (V(self.tr(self.raw[f[:1]])[0]) - a).dot(b - a) / (b - a).length_squared < .34
        keep = [i for i in keep if not hidden(B.f[i])]
        used = sorted({q for i in keep for q in B.f[i]})
        m = {q: k for k, q in enumerate(used)}
        self.paste("skin", Image.open(skin), tint)
        self.tags.append("skin")
        self.parts.append((self.tr(self.raw[used]), [[m[q] for q in B.f[i]] for i in keep], [[self.uv("skin", *B.vt[q]) for q in B.ft[i]] for i in keep], w[used]))

    def wear(self, folder, cell, tex=None, tint=None, inflate=0.0, pick=None):
        d = json.load(open(f"{MH}/{folder}/{[f for f in os.listdir(f'{MH}/{folder}') if f.endswith('.json')][0]}"))
        ref, wt, off = np.array(d["ref_vIdxs"]), np.array(d["weights"]), np.array(d["offsets"])
        p = (self.raw[ref] * wt[..., None]).sum(1) + off
        w = (self.B.w[ref] * wt[..., None]).sum(1)
        w = np.clip(w, 0, None)
        w /= w.sum(1, keepdims=True)
        a, k, faces, fuv = d["faces"], 0, [], []
        uvs = np.array(d["uvs"][0]).reshape(-1, 2)
        while k < len(a):
            t = a[k]
            n = 4 if t & 1 else 3
            faces.append(a[k + 1:k + 1 + n])
            q = k + 1 + n + (1 if t & 2 else 0) + (1 if t & 4 else 0)
            fuv.append(a[q:q + n] if t & 8 else [0] * n)
            q += n if t & 8 else 0
            q += (1 if t & 16 else 0) + (n if t & 32 else 0) + (1 if t & 64 else 0) + (n if t & 128 else 0)
            k = q
        if tex is None:
            tx = f"{MH}/{folder}/textures"
            tex = f"{tx}/{next(f for f in sorted(os.listdir(tx)) if 'diffuse' in f or 'brown' in f)}"
        im = Image.open(tex).convert("RGBA")
        if cell == "brow":  # the game cuts at a hard alpha, so thicken the fine hairs
            im.putalpha(im.getchannel("A").filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(2)).point(lambda q: min(255, int(q * 2.2))))
        box = LOGO.get(os.path.basename(folder))
        if box:
            x0, y0, x1, y1, dx, dy = box
            im.paste(im.crop((x0 + dx, y0 + dy, x1 + dx, y1 + dy)), (x0, y0))
        self.paste(cell, im, tint)
        P = self.tr(p)
        self.tags.append(cell)
        self.parts.append((P, faces, [[self.uv(cell, *uvs[q]) for q in f] for f in fuv], w))
        return P, faces, w

    def shell(self, P, faces, w, zlo, zhi, grow, art, sleeveless=True, open_front=.055):
        """Copy the torso faces of a garment outwards: vests, hoodies' second layer."""
        nm = self.B.names
        arm = w[:, [nm.index(b) for b in nm if b.startswith(("upperarm", "forearm", "hand"))]].sum(1)
        nor = np.zeros_like(P)
        for f in faces:
            a, b, c = P[f[0]], P[f[1]], P[f[2]]
            n = np.cross(b - a, c - a)
            for q in f:
                nor[q] += n
        nor /= np.linalg.norm(nor, axis=1, keepdims=True) + 1e-9
        keep = []
        for f in faces:
            c = P[f].mean(0)
            if zlo < c[2] < zhi and arm[f].max() < .42 and not (c[1] < self.J["chest"].y - .02 and abs(c[0]) < open_front):
                keep.append(f)
        used = sorted({q for f in keep for q in f})
        m = {q: k for k, q in enumerate(used)}
        Q = P[used] + nor[used] * grow
        # settle on the outer surface: only faces pointing away from the spine
        x0, x1 = Q[:, 0].min(), Q[:, 0].max()
        fs, uv = [], []
        cy = self.J["chest"].y
        for f in keep:
            g = [m[q] for q in f]
            c, n = Q[g].mean(0), nor[f].mean(0)
            if n.dot(c - np.array([0, cy, c[2]])) < 0:
                continue
            back = c[1] > cy
            fs.append(g)
            uv.append([self.uv("vest", (.5 + .5 * (x1 - Q[i, 0]) / (x1 - x0) if back else .5 * (Q[i, 0] - x0) / (x1 - x0)), (Q[i, 2] - zlo) / (zhi - zlo)) for i in g])
        self.paste("vest", art)
        self.tags.append("vest")
        self.parts.append((Q, fs, uv, w[used]))

    def add_kit(self, obs, bone, M):
        """Bring in parts made with kit.py; material colours go to the palette."""
        k = self.B.names.index(bone)
        for o in obs:
            me = o.data
            P = np.array([tuple(M @ v.co) for v in me.vertices])
            cols = []
            for m in me.materials:
                c = [int(255 * min(1, (q * 12.92 if q <= .0031308 else 1.055 * q ** (1 / 2.4) - .055))) for q in m.diffuse_color[:3]]
                cols.append("#%02X%02X%02X" % tuple(c))
            w = np.zeros((len(P), len(self.B.names)))
            w[:, k] = 1
            self.tags.append("kit")
            self.parts.append((P, [list(p.vertices) for p in me.polygons], [[self.swatch(cols[p.material_index])] * len(p.vertices) for p in me.polygons], w))
            bpy.data.objects.remove(o)

    # -- output
    def build(self, keep=1.0, tex=None):
        """keep: one ratio, or {tag: ratio} so faces, cloth and shoes thin out separately."""
        import kit
        obs = []
        for (P, F, U, W), tag in zip(self.parts, self.tags):
            me = bpy.data.meshes.new(self.name)
            me.from_pydata(np.asarray(P).tolist(), [], F)
            me.uv_layers.new(name="UVMap").data.foreach_set("uv", [q for f in U for c in f for q in c])
            me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
            o = bpy.data.objects.new(self.name, me)
            bpy.context.collection.objects.link(o)
            idx = np.argsort(-W, 1)[:, :4]
            gs = [o.vertex_groups.new(name=b) for b in self.B.names]
            for i in range(len(W)):
                t = W[i, idx[i]].sum()
                for b in idx[i]:
                    if W[i, b] > .01:
                        gs[b].add([i], float(W[i, b] / t), "REPLACE")
            k = keep.get(tag, 1) if isinstance(keep, dict) else keep
            if k < 1 and len(F) > 40:
                d = o.modifiers.new("d", "DECIMATE")
                d.ratio = k
                kit.apply_mods(o)
            obs.append(o)
        for o in bpy.context.selected_objects:
            o.select_set(False)
        for o in obs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = ob = obs[0]
        bpy.ops.object.join()
        me = ob.data
        m = bpy.data.materials.new("p_" + self.name)
        m.use_nodes = True
        b = next(q for q in m.node_tree.nodes if q.type == "BSDF_PRINCIPLED")
        b.inputs["Roughness"].default_value = .8
        if tex:
            self.img.save(tex + ".webp", quality=84, method=6)
            self.img.save(tex + ".png")
            t = m.node_tree.nodes.new("ShaderNodeTexImage")
            t.image = bpy.data.images.load(tex + ".png")
            m.node_tree.links.new(t.outputs[0], b.inputs["Base Color"])
            m.node_tree.links.new(t.outputs[1], b.inputs["Alpha"])
        me.materials.append(m)
        ad = bpy.data.armatures.new(self.name + "_rig")
        arm = bpy.data.objects.new(self.name + "_rig", ad)
        bpy.context.collection.objects.link(arm)
        bpy.context.view_layer.objects.active = arm
        bpy.ops.object.mode_set(mode="EDIT")
        tail = {"hips": "spine", "spine": "chest", "chest": "neck", "neck": "head", "head": "top"}
        for t in "LR":
            tail.update({f"clav.{t}": f"upperarm.{t}", f"upperarm.{t}": f"forearm.{t}", f"forearm.{t}": f"hand.{t}", f"twist.{t}": f"hand.{t}", f"hand.{t}": f"knuckle.{t}", f"thigh.{t}": f"shin.{t}", f"shin.{t}": f"foot.{t}", f"foot.{t}": f"toe.{t}"})
        for b2, p in BONES:
            e = ad.edit_bones.new(b2)
            e.head, e.tail = self.J[b2], self.J[tail[b2]]
            if p:
                e.parent = ad.edit_bones[p]
        bpy.ops.object.mode_set(mode="OBJECT")
        ob.parent = arm
        ob.modifiers.new("Armature", "ARMATURE").object = arm
        for q in arm.pose.bones:
            q.rotation_mode = "QUATERNION"
        self.arm, self.ob = arm, ob
        return arm, ob

    # -- posing: spec -> global rotation per bone
    def pose(self, spec, frame=None):
        """spec: hip (point), hips/spine/chest/neck/head (pitch, yaw, roll) in degrees,
        foot.X (ankle, knee pole, pitch), grip.X (point, bar direction towards thumb, fingers, elbow pole),
        wrist.X (wrist point, fingers, palm normal, elbow pole)."""
        J = self.J
        R = lambda a: Matrix.Rotation(math.radians(a[1]), 3, "Z") @ Matrix.Rotation(math.radians(a[2]), 3, "Y") @ Matrix.Rotation(math.radians(a[0]), 3, "X")
        self.turn = {}
        D, P = {}, {"hips": V(spec.get("hip", J["hips"]))}
        par = dict(BONES)
        for b in ("hips", "spine", "chest", "neck", "head", "clav.L", "clav.R"):
            q = par[b]
            r = R(spec.get(b, (0, 0, 0)))
            D[b] = D[q] @ r if q else r
            if q:
                P[b] = P[q] + D[q] @ (J[b] - J[q])
        fr = lambda d, h: _fr(d, h)
        for t in "LR":
            s = 1 if t == "L" else -1
            for leg in (False, True):
                u, l, e, pb = (("thigh.", "shin.", "foot.") if leg else ("upperarm.", "forearm.", "hand.")) + (("hips" if leg else "clav." + t),)
                u, l, e = u + t, l + t, e + t
                root = P[pb] + D[pb] @ (J[u] - J[pb])
                r1, r2 = (J[l] - J[u]), (J[e] - J[l])
                l1, l2 = r1.length, r2.length
                h0 = r1.cross(r2)
                if h0.length < .004:
                    h0 = V((1, 0, 0)) if leg else V((0, 0, s))
                if leg:
                    k = spec.get("foot." + t)
                    if k is None:
                        D[u], D[l], D[e] = D[pb], D[pb], D[pb]
                        continue
                    tgt, pole = V(k[0]), V(k[1])
                    De = Matrix.Rotation(math.radians(k[2]), 3, "X") if len(k) > 2 else Matrix.Identity(3)
                    if len(k) > 3:
                        De = Matrix.Rotation(math.radians(k[3] * s), 3, "Z") @ De
                else:
                    d0, side0, pn0 = self.axes[t]
                    k = spec.get("grip." + t)
                    if k:
                        De = fr(k[2], k[1]) @ fr(d0, side0).transposed()
                        tgt = V(k[0]) - De @ (J["grip." + t] - J["hand." + t])
                        pole = V(k[3])
                    else:
                        k = spec["wrist." + t]
                        De = fr(k[1], k[2]) @ fr(d0, pn0).transposed()
                        tgt, pole = V(k[0]), V(k[3])
                v = tgt - root
                dist = min(v.length, (l1 + l2) * .998)
                if v.length > l1 + l2 + .004:
                    print(f"REACH {self.name} {e} {v.length - l1 - l2:.3f}")
                n = v.normalized()
                c = max(-1, min(1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)))
                sd = (pole - n * pole.dot(n)).normalized()
                mid = root + n * l1 * c + sd * l1 * math.sqrt(1 - c * c)
                d1, d2 = (mid - root).normalized(), (root + n * dist - mid).normalized()
                h = d1.cross(d2)
                if h.length < 1e-3:
                    h = d1.cross(-sd)
                D[u] = fr(d1, h) @ fr(r1, h0).transposed()
                D[l] = fr(d2, h) @ fr(r2, h0).transposed()
                if not leg:  # turn of the hand is shared along the forearm, as real wrists do
                    q = (De @ D[l].transposed()).to_quaternion()
                    a = 2 * math.atan2(V((q.x, q.y, q.z)).dot(d2), q.w)
                    a = (a + math.pi) % (2 * math.pi) - math.pi
                    self.turn[t] = math.degrees(a)
                    base = D[l]
                    D["twist." + t] = Matrix.Rotation(a * .72, 3, d2) @ base
                    D[l] = Matrix.Rotation(a * .30, 3, d2) @ base
                D[e] = De
        for b, q in BONES:
            pb = self.arm.pose.bones[b]
            m = pb.bone.matrix_local.to_3x3()
            loc = (D[q].transposed() @ D[b]) if q else D[b]
            z = (m.inverted() @ loc @ m).to_quaternion()
            if frame is not None and pb.rotation_quaternion.dot(z) < 0:
                z.negate()
            pb.rotation_quaternion = z
            if frame is not None:
                pb.keyframe_insert("rotation_quaternion", frame=frame)
        pb = self.arm.pose.bones["hips"]
        pb.location = pb.bone.matrix_local.to_3x3().inverted() @ (P["hips"] - J["hips"])
        if frame is not None:
            pb.keyframe_insert("location", frame=frame)
        bpy.context.view_layer.update()


def _fr(d, h):
    d = V(d).normalized()
    h = (V(h) - d * V(h).dot(d)).normalized()
    return Matrix((d, h, d.cross(h))).transposed()


# ------------------------------------------------------------------ wardrobe
def lum(a):
    return (a * (.3, .59, .11)).sum(-1, keepdims=True)


TAN = lambda a: a * (.80, .66, .55)  # medium-brown skin from the light base map
def dye(col, k=1.0, sat=0.0):
    c = np.array(col)
    return lambda a: (lum(a) * (1 - sat) + a * sat) * c * k


HEADNECK = ["neck", "head"]
HANDS = ["hand.L", "hand.R", "twist.L", "twist.R"]
FORE = HANDS + ["forearm.L", "forearm.R"]


def cloth_noise(im, seed, a=.04):
    n = im.size[0]
    q = np.asarray(im).astype(np.float32) * (1 + np.random.default_rng(seed).normal(0, a, (n, n, 1)))
    return Image.fromarray(q.clip(0, 255).astype(np.uint8))


def stitch(d, a, b, col, w=2, gap=9):
    L = math.dist(a, b)
    for k in range(int(L / gap)):
        t, u = k * gap / L, (k * gap + gap * .55) / L
        d.line([(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q) for q in (t, u)], fill=col, width=w)


def vest_art(n=768):
    im = Image.new("RGB", (n, n), "#A9C21E")
    a = np.asarray(im).astype(np.float32)
    a[::4] *= .90
    a[:, ::4] *= .92
    d = ImageDraw.Draw(im := cloth_noise(Image.fromarray(a.astype(np.uint8)), 1))
    k = n / 384
    for y in (.52, .74):  # reflective tape: orange binding, honeycomb, stitching
        d.rectangle((0, n * (y - .016), n, n * (y + .101)), fill="#C8641A")
        d.rectangle((0, n * y, n, n * (y + .085)), fill="#C9CED0")
        for i in range(0, n, 10):
            for q in range(5):
                d.point((i + 5 * (q % 2), n * y + 6 + q * n * .017), fill="#8E979B")
        for e in (.006, .079):
            stitch(d, (0, n * (y + e)), (n, n * (y + e)), "#7E8486")
    for x in (.09, .40, .60, .90):
        d.rectangle((n * (x - .008), 0, n * (x + .043), n * .505), fill="#C8641A")
        d.rectangle((n * x, 0, n * (x + .035), n * .505), fill="#C9CED0")
        stitch(d, (n * (x + .004), 0), (n * (x + .004), n * .5), "#7E8486")
    for x, w in ((.155, .10), (.305, .075)):  # pockets on the front
        d.rectangle((n * x, n * .27, n * (x + w), n * .43), outline="#7C9012", width=int(3 * k))
        d.rectangle((n * x, n * .27, n * (x + w), n * .315), fill="#97AE18", outline="#7C9012", width=int(2 * k))
        stitch(d, (n * x + 6, n * .425), (n * (x + w) - 6, n * .425), "#E4EFA0")
    d.rectangle((n * .165, n * .335, n * .245, n * .375), fill="#F2EFE4", outline="#15201C", width=2)
    f = lambda z: ImageFont.load_default(size=int(n * z))
    d.text((n * .205, n * .355), "SLAMET", font=f(.022), fill="#15201C", anchor="mm")
    for t, y, z in (("JAGA", .175, .118), ("WARGA", .315, .118), ("RONDA MALAM", .435, .046)):
        d.text((n * .757, n * y), t, font=f(z), fill="#15201C", anchor="mm", stroke_width=int(1.4 * k), stroke_fill="#15201C")
    d.line((n * .25, 0, n * .25, n), fill="#17181A", width=int(3 * k))
    return im


def denim_art(n=768):
    """Sleeveless denim jacket: fades, seams, buttons, patches, a painted back."""
    im = Image.new("RGB", (n, n), "#33465E")
    a = np.asarray(im).astype(np.float32)
    i, j = np.mgrid[0:n, 0:n]
    a *= (1 + .10 * np.sin((i + j) * .9) + .10 * np.sin(j / 37.0) * np.sin(i / 51.0))[..., None]
    d = ImageDraw.Draw(im := cloth_noise(Image.fromarray(a.clip(0, 255).astype(np.uint8)), 3, .07))
    th = "#C98A3A"
    for x in (.02, .10, .235, .265, .40, .48, .53, .985):
        d.line((n * x, 0, n * x, n), fill="#22303F", width=3)
        stitch(d, (n * x + 6, 0), (n * x + 6, n), th)
    for y in (.20, .93):
        d.line((0, n * y, n, n * y), fill="#22303F", width=3)
        stitch(d, (0, n * y + 6), (n, n * y + 6), th)
        stitch(d, (0, n * y + 12), (n, n * y + 12), th)
    for x in (.12, .30):
        d.rectangle((n * x, n * .22, n * (x + .10), n * .40), outline="#22303F", width=4)
        d.polygon([(n * x, n * .22), (n * (x + .10), n * .22), (n * (x + .10), n * .27), (n * (x + .05), n * .30), (n * x, n * .27)], fill="#3D536E", outline="#22303F")
        d.ellipse((n * (x + .044), n * .275, n * (x + .056), n * .290), fill="#B8842E")
    for k in range(6):
        for x in (.243, .257):
            d.ellipse((n * x - 6, n * (.10 + k * .15) - 6, n * x + 6, n * (.10 + k * .15) + 6), fill="#B8842E")
    f = lambda z: ImageFont.load_default(size=int(n * z))
    d.ellipse((n * .635, n * .29, n * .885, n * .60), fill="#14161A", outline="#C9C2AE", width=6)  # painted lightning wheel
    c, q = (n * .76, n * .445), n * .10
    for k in range(12):
        t = k * math.pi / 6
        d.polygon([(c[0] + q * math.cos(t - .12), c[1] + q * 1.22 * math.sin(t - .12)), (c[0] + q * 1.18 * math.cos(t), c[1] + q * 1.42 * math.sin(t)), (c[0] + q * math.cos(t + .12), c[1] + q * 1.22 * math.sin(t + .12))], fill="#B8281E")
    d.ellipse((c[0] - q, c[1] - q * 1.22, c[0] + q, c[1] + q * 1.22), outline="#B8281E", width=12)
    d.polygon([(c[0] + 8, c[1] - 66), (c[0] - 34, c[1] + 10), (c[0] - 4, c[1] + 6), (c[0] - 12, c[1] + 66), (c[0] + 36, c[1] - 14), (c[0] + 6, c[1] - 8)], fill="#E0B43A")
    d.text((n * .76, n * .245), "BRONG", font=f(.085), fill="#C9C2AE", anchor="mm", stroke_width=2, stroke_fill="#C9C2AE")
    d.text((n * .76, n * .665), "TANPA PELAT", font=f(.040), fill="#C9C2AE", anchor="mm")
    for x, y, c2, t in ((.325, .46, "#8E1F26", "13"), (.135, .50, "#C9A03A", "TB"), (.66, .80, "#2E5E3E", "2T"), (.86, .79, "#8E1F26", "150")):
        d.rounded_rectangle((n * x, n * y, n * (x + .07), n * (y + .07)), 8, fill=c2, outline="#17181A", width=3)
        d.text((n * (x + .035), n * (y + .035)), t, font=f(.034), fill="#E9E2CE", anchor="mm")
    return im


# ------------------------------------------------------------------ things people wear
def reach(h, x, z, back=False, r=.030, tags=("cloth", "vest")):
    """Outermost clothing point at height z, in front or behind."""
    P = np.concatenate([p[0] for p, t in zip(h.parts, h.tags) if t in tags])
    q = P[(abs(P[:, 0] - x) < r) & (abs(P[:, 2] - z) < r)]
    return float(q[:, 1].max() if back else q[:, 1].min())


def belt_ring(h, z, grow=.008, n=22):
    P = np.concatenate([p[0] for p, t in zip(h.parts, h.tags) if t == "cloth"])
    q = P[(abs(P[:, 2] - z) < .03) & (abs(P[:, 0]) < .30)]
    c = np.array([0, (q[:, 1].min() + q[:, 1].max()) / 2])
    a = np.arctan2(q[:, 1] - c[1], q[:, 0])
    out = []
    for k in range(n):
        t = 2 * math.pi * k / n - math.pi
        m = np.abs(np.angle(np.exp(1j * (a - t)))) < .30
        d = np.hypot(q[m, 0], q[m, 1] - c[1]).max() + grow
        out.append(V((d * math.cos(t), c[1] + d * math.sin(t), z)))
    return out


def moustache(h, col="#1A130F"):
    """Full Javanese moustache: two tapered halves that sweep past the corners of the mouth."""
    from kit import R, loft, mat
    P = h.parts[0][0]
    mid = P[(abs(P[:, 0]) < .006) & (P[:, 2] > h.J["head"].z - .05) & (P[:, 2] < h.J["head"].z + .09)]
    nz, o = mid[mid[:, 1].argmin()][2], []
    face = P[(abs(P[:, 0]) < .06) & (P[:, 2] < nz - .004) & (P[:, 2] > nz - .055)]
    front = lambda x, z: float(face[np.hypot(face[:, 0] - x, face[:, 2] - z) < .009, 1].min())  # outermost, not the inside of the mouth
    for s in (1, -1):
        rows = [(.001, -.0225, .0050), (.008, -.0205, .0072), (.017, -.0215, .0070), (.026, -.0265, .0056), (.034, -.0345, .0038), (.040, -.0430, .0012)]
        o.append(loft("mous", [R((s * x, front(s * x, nz + z) - .0012, nz + z), q, q * .62) for x, z, q in rows], mat("mous" + h.name, col, .9), {}, seg=8, sub=2, ref=(0, 0, 1)))
    return o


def scalp(h, col):
    """Paint the skin that sits under hair, so thin strands never show bare scalp."""
    k = h.tags.index("skin")
    P, F, U, W = h.parts[k]
    H = next(p[0] for p, t in zip(h.parts, h.tags) if t == "hair")
    q = P[P[:, 2] > h.J["head"].z - .02]
    zt, y0, y1, u = q[:, 2].max(), q[:, 1].min() + .02, q[:, 1].max(), h.swatch(col)
    for i, f in enumerate(F):
        c = P[f].mean(0)
        t = (c[1] - y0) / (y1 - y0)  # 0 at the brow, 1 at the back of the head
        if zt - c[2] < np.interp(t, (0, .25, .45, .62, 1), (.030, .046, .075, .13, .17)) and np.sqrt(((H - c) ** 2).sum(1)).min() < .02:
            U[i] = [u] * len(f)


def gloves(h, col, cuff):
    """Second skin over the hands, a little larger, plus a cuff band."""
    from kit import mat, tube
    P, F, U, W = h.parts[0]
    for t in "LR":
        k = h.B.names.index("hand." + t)
        fs = [f for f in F if W[f][:, k].min() > .42]
        used = sorted({q for f in fs for q in f})
        m = {q: i for i, q in enumerate(used)}
        N = np.zeros_like(P)
        for f in fs:
            n = np.cross(P[f[1]] - P[f[0]], P[f[2]] - P[f[0]])
            for q in f:
                N[q] += n
        N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
        h.tags.append("skin")
        h.parts.append((P[used] + N[used] * .0028, [[m[q] for q in f] for f in fs], [[h.swatch(col)] * len(f) for f in fs], W[used]))
        a, b = h.J["forearm." + t], h.J["hand." + t]
        d = (b - a).normalized()
        u = d.orthogonal().normalized()
        w = d.cross(u)
        c = b - d * .012
        h.add_kit([tube("cuff", [c + (u * math.cos(q) + w * math.sin(q)) * .037 for q in [2 * math.pi * i / 12 for i in range(12)]], .010, mat("cuff" + h.name, cuff, .8), {}, seg=6, sub=1, closed=True)], "twist." + t, Matrix.Identity(4))


def ronda_kit(h):
    """Handy-talkie, name tag, watch and belt bag."""
    from kit import R, ball, loft, mat, plate, tube
    from klx import M, kit_rr
    bk, gy, rd, or_ = mat("rk_black", "#17181B", .5), mat("rk_grey", "#4A4E54", .5), mat("rk_red", "#C8202A", .5), mat("rk_tan", "#6B4A2C", .8)
    z = h.J["chest"].z + .075
    y = reach(h, .10, z) - .018
    o = [plate("ht", kit_rr(.052, .098, .18), .034, bk, {}, M((.10, y, z)), .006), plate("htg", kit_rr(.040, .034, .2), .004, gy, {}, M((.10, y - .019, z - .018)), .001), plate("hts", kit_rr(.036, .018, .2), .004, mat("rk_lcd", "#8FC7B8", .3), {}, M((.10, y - .019, z + .022)), .001),
         tube("hta", [(.116, y, z + .045), (.117, y, z + .09), (.119, y + .004, z + .185)], .0055, bk, {}, seg=7, sub=2, ref=(1, 0, 0)), loft("htk", [R((.088, y, z + .048), .008), R((.088, y, z + .062), .008)], gy, {}, seg=8, sub=1, axis=(0, 0, 1)), ball("htl", (.103, y - .002, z + .052), (.004, .004, .004), rd, {}, 6, 4)]
    o.append(tube("htc", [(.10, y, z - .05), (.085, y - .004, z - .11), (.055, y + .004, z - .10), (.045, y + .012, z + .02)], .0035, bk, {}, seg=5, sub=4, ref="auto"))
    h.add_kit(o, "chest", Matrix.Identity(4))
    a, b = h.J["forearm.L"], h.J["hand.L"]
    d = (b - a).normalized()
    u = V((0, 0, 1)) - d * d.z
    u.normalize()
    w, c = d.cross(u), b - d * .030
    ring = [c + (u * math.cos(q) + w * math.sin(q)) * .036 for q in [2 * math.pi * i / 14 for i in range(14)]]
    h.add_kit([tube("strap", ring, .006, bk, {}, seg=6, sub=1, closed=True, flat=1.6), loft("face", [R(c + u * .036, .017), R(c + u * .044, .016)], gy, {}, seg=14, sub=1, axis=u), loft("dial", [R(c + u * .0445, .013), R(c + u * .0455, .013)], mat("rk_dial", "#DCE8D0", .3), {}, seg=14, sub=1, axis=u)], "twist.L", Matrix.Identity(4))
    zb = h.J["hips"].z + .045
    k = [tube("belt", belt_ring(h, zb), .010, or_, {}, seg=6, sub=1, closed=True, flat=1.8)]
    yb = reach(h, -.10, zb, True, tags=("cloth",)) + .035
    k += [plate("bag", kit_rr(.15, .105, .25), .06, or_, {}, M((-.09, yb, zb - .01)), .014), plate("flap", kit_rr(.152, .055, .25), .066, mat("rk_tan2", "#543820", .8), {}, M((-.09, yb, zb + .020)), .012), ball("snap", (-.09, yb + .036, zb + .002), (.007, .004, .007), mat("rk_brass", "#C9A03A", .3, .8), {}, 8, 5)]
    h.add_kit(k, "hips", Matrix.Identity(4))


def backpack(h, col="#3A3F36"):
    from kit import R, ball, loft, mat, plate, tube
    from klx import M, kit_rr
    a, b, g = mat("bp_a", col, .85), mat("bp_b", "#22251F", .85), mat("bp_g", "#C9CED0", .4)
    z = h.J["chest"].z + .01
    y = reach(h, 0, z, True, .05) + .055
    o = [plate("pack", kit_rr(.27, .36, .35), .12, a, {}, M((0, y, z)), .035), plate("pocket", kit_rr(.21, .16, .3), .05, b, {}, M((0, y + .075, z - .075)), .018), plate("tape", kit_rr(.19, .022, .3), .004, g, {}, M((0, y + .102, z - .03)), .001)]
    o.append(tube("zip", [(-.12, y + .045, z + .02), (-.11, y + .055, z + .13), (0, y + .058, z + .165), (.11, y + .055, z + .13), (.12, y + .045, z + .02)], .004, b, {}, seg=5, sub=4, ref="auto"))
    o.append(tube("grab", [(-.03, y - .03, z + .175), (0, y - .02, z + .215), (.03, y - .03, z + .175)], .007, b, {}, seg=6, sub=3, ref=(1, 0, 0)))
    for s in (1, -1):
        P = []
        for zz, x in ((z + .15, .085), (z + .13, .098), (z + .06, .112), (z - .02, .122), (z - .10, .130)):
            P.append((s * x, reach(h, s * x, zz) - .007, zz))
        sh = max(p[2] for p in [(0, 0, h.J["upperarm.L"].z + .045)])
        o.append(tube("strapb", [(s * .075, y - .05, z + .15), (s * .080, y - .10, sh + .012), (s * .082, P[0][1] + .04, sh + .010)] + P, .011, b, {}, seg=6, sub=3, ref="auto", flat=2.0))
    h.add_kit(o, "chest", Matrix.Identity(4))


def kit_parts(fn, *a):
    P = []
    fn(P, *a)
    return P


def torch_parts(c, f):
    """Torch, centred on c and pointing along f."""
    from kit import R, loft, mat, ball
    c, f = V(c), V(f).normalized()
    b, k = mat("ht_torch", "#1B1D20", .35), mat("ht_ring", "#8E9296", .3)
    at = lambda x: c + f * x
    return [loft("t", [R(at(-.075), .013), R(at(.055), .0145), R(at(.075), .024), R(at(.112), .027)], b, {}, seg=14, sub=1, ref=(0, 0, 1)), loft("r", [R(at(.104), .0285), R(at(.114), .0285)], k, {}, seg=14, sub=1, ref=(0, 0, 1)),
            ball("l", at(.112), (.022, .022, .022), mat("ht_lens", "#FFFFFF", .2), {}, 12, 6)]


def gear_parts(c=None):
    """Motorcycle sprocket on a belt, hanging from a fist at the origin."""
    from kit import mat, plate, tube
    from mathutils import Matrix as Mx
    c = c or V((0, 0, 0))
    st, be = mat("hg_steel", "#8C9196", .35), mat("hg_belt", "#3B2A1C", .8)
    out, hole, n = [], [], 15
    for i in range(n):
        for q, r in ((-.32, .058), (-.15, .070), (.15, .070), (.32, .058)):
            a = 2 * math.pi * (i + q) / n
            out.append((r * math.cos(a), r * math.sin(a)))
            hole.append((.024 * math.cos(a), .024 * math.sin(a)))
    g = c + V((0, 0, -.33))
    return [tube("b", [c + V((0, .05, .01)), c, c + V((0, -.045, -.02)), c + V((0, -.03, -.14)), g + V((0, 0, .03))], .012, be, {}, seg=6, sub=3, ref=(1, 0, 0), flat=.3, n=4), plate("g", out, .008, st, {}, Mx.Translation(g) @ Mx.Rotation(.9, 4, "Z"), hole=hole)]


def baton_parts():
    """Night-watch rattan stick, gripped at the origin and pointing up."""
    from kit import mat, tube
    wd, tp, st = mat("hg_wood", "#8A5A2B", .5), mat("hg_tape", "#17181B", .8), mat("hg_cap", "#A9ADB2", .35)
    return [tube("w", [V((0, 0, -.10)), V((0, 0, .25)), V((0, 0, .60))], .019, wd, {}, seg=10, sub=2, n=5), tube("t", [V((0, 0, -.09)), V((0, 0, 0)), V((0, 0, .09))], .0225, tp, {}, seg=10, sub=2, n=4), tube("c", [V((0, 0, .57)), V((0, 0, .59)), V((0, 0, .615))], .0225, st, {}, seg=10, sub=2, n=3)]


def head_matrix(h, s, up=0.0, fwd=0.0):
    """Map the old chibi head centre (0, 0, 1.46) on to this head."""
    c = V((0, h.J["head"].y - .005 - fwd, h.J["head"].z + .078 + up))
    return Matrix.Translation(c) @ Matrix.Scale(s, 4) @ Matrix.Translation(V((0, 0, -1.46)))


def skinned(h, face="young_asian_male", tex="young_lightskinned_male_diffuse3.png", regions=None, tint=TAN, brow="001"):
    d = f"{MH}/skins/{face}/textures"
    f = next((q for q in os.listdir(d) if "diffuse" in q), os.listdir(d)[0])
    h.body(regions or HEADNECK + HANDS, f"{d}/{f}", tint)
    h.wear("eyes", "eyes", f"{MH}/eyes/textures/brown_eye.png")
    h.wear(f"eyebrow{brow}", "brow", f"{MH}/eyebrow{brow}/textures/eyebrow{brow}.png", tint=lambda a: a * 0 + np.array((.055, .038, .03)))


def hero(tex=None, keep=1.0, mate=False):
    """mate: a neighbour riding along, same vest, no moustache, white helmet."""
    import characters
    h = Human("warga" if mate else "mas_jaga", 1.71 if mate else 1.69, wt="averageweight", mus="averagemuscle", hands=("grip", "grip"), hd=2)
    skinned(h, "middleage_asian_male", brow="006")
    g = h.wear("male_casualsuit03", "cloth", tint=lambda a: a * (1.05, 1.0, .95))
    h.wear("shoes04", "shoes")
    h.wear("short04", "hair")
    scalp(h, "#241C18")
    h.shell(*g, h.J["hips"].z + .02, h.J["neck"].z + .02, .014, vest_art())
    if mate:
        from kit import mat
        h.add_kit(kit_parts(characters.helmet_parts, mat("hw1", "#E9E6DC", .4), mat("hw2", "#EA6A12", .4)), "head", head_matrix(h, .60, .0, .008))
        return h, h.build(keep, tex)
    ronda_kit(h)
    h.add_kit(moustache(h), "head", Matrix.Identity(4))
    h.add_kit(kit_parts(characters.blangkon_parts), "head", head_matrix(h, .515, .012, .012))
    return h, h.build(keep, tex)


def rider(name, suit, cloth, helm, tex=None, keep=1.0, shoes="shoes06", hands=("grip", "grip"), colors=("#8E1A22", "#D8D4CA"), mask=None, height=1.68):
    import characters
    from kit import mat
    lead = name in ("si_joki", "si_boncenger")
    h = Human(name, height, hands=hands, wt="averageweight" if helm else "minweight", hd=2 if lead else 1)
    skinned(h, regions=HEADNECK + (FORE if suit in ("male_casualsuit04", "male_casualsuit06") else HANDS))
    g = h.wear(suit, "cloth", tint=cloth)
    h.wear(shoes, "shoes")
    if lead:
        gloves(h, "#1C1D20" if helm else "#4A3A2A", "#8E1F26" if helm else "#2A2C30")
        if helm:
            h.shell(*g, h.J["hips"].z + .05, h.J["neck"].z + .01, .013, denim_art(), open_front=.045)
        else:
            backpack(h)
    if helm:
        a, b = mat("hc1" + name, colors[0], .4), mat("hc2" + name, colors[1], .4)
        h.add_kit(kit_parts(characters.helmet_parts, a, b), "head", head_matrix(h, .60, .0, .008))
    else:
        h.wear("short02", "hair", tint=lambda q: q * .55)
        scalp(h, "#1C1714")
        if mask:
            h.add_kit(mask_parts(h, mask), "head", Matrix.Identity(4))
    return h, h.build(keep, tex)


def mask_parts(h, col):
    """Cloth mask pulled over nose and mouth, following the face."""
    from kit import mat, Surface, make
    P, F, U, W = h.parts[0]
    k = h.B.names.index("head")
    z0, z1, cy = h.J["head"].z - .045, h.J["head"].z + .045, h.J["head"].y
    fs = [f for f in F if z0 < P[f][:, 2].mean() < z1 and P[f][:, 1].mean() < cy + .03 and W[f][:, k].min() > .5]
    used = sorted({q for f in fs for q in f})
    m = {q: i for i, q in enumerate(used)}
    c = np.array([0, cy, 0])
    Q = []
    for q in used:
        d = (P[q] - c) * (1, 1, 0)
        Q.append(tuple(P[q] + d / (np.linalg.norm(d) + 1e-6) * .008))
    return [make("mask", Q, [[m[q] for q in f] for f in fs], mat("mask" + h.name, col, .9))]


PEDS = [("p_kemeja", "male", "male_casualsuit03", None, "shoes01", "short01"), ("p_jaket", "male", "male_casualsuit05", None, "shoes02", "short04"), ("p_kaus", "male", "male_casualsuit04", dye((.75, .72, .66), 1.5), "shoes06", "short02"),
        ("p_polo", "male", "male_casualsuit06", None, "shoes05", "short04"), ("p_denim", "male", "male_casualsuit01", None, "shoes03", "short01"), ("p_jas", "male", "male_elegantsuit01", None, "shoes03", "short04"),
        ("p_kerja", "male", "male_worksuit01", None, "shoes02", "short02"), ("p_mbak", "female", "female_casualsuit01", None, "shoes06", "ponytail01"), ("p_ibu", "female", "female_elegantsuit01", None, "shoes03", "bob01")]


def ped(i, tex=None, keep=.3):
    n, sex, suit, tint, shoes, hair = PEDS[i]
    h = Human(n, 1.68 if sex == "male" else 1.57, sex, wt="averageweight", hands=("relax", "relax"))
    bare = suit in ("male_casualsuit04", "male_casualsuit06", "female_casualsuit01", "male_worksuit01")
    reg = HEADNECK + (FORE + ["upperarm.L", "upperarm.R"] if bare else HANDS) + (["shin.L", "shin.R", "thigh.L", "thigh.R"] if suit == "female_elegantsuit01" else [])
    skinned(h, "young_asian_female" if sex == "female" else ("middleage_asian_male" if i % 3 == 0 else "young_asian_male"), regions=reg, brow=("001", "006", "010", "012")[i % 4] if sex == "male" else "012")
    h.wear(suit, "cloth", tint=tint)
    h.wear(shoes, "shoes")
    h.wear(hair, "hair", tint=lambda a: a * (.5, .42, .38))
    scalp(h, "#17110E")
    return h, h.build(keep, tex)
