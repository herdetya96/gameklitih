"""Turn the sport bike the owner supplied (a 2K .blend from BlenderKit) into the second bike
Mas Jaga can buy. The source and the result stay out of the repository.

python motorsport.py <bike.blend> [out dir]
Writes sport.glb (body, kaca, front > wheelF, wheelR, sirine) and, for the painted parts (b) and
the wheels (r): warna_* colour, normal_* and sifat_* (paint mask, roughness, metal). Makers' names
and badges are painted over: the game carries no real brands."""
import math
import os
import sys
import bpy
import addon_utils
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from mathutils import Matrix, Vector

SRC = os.path.abspath(sys.argv[1])
OUT = os.path.abspath(sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "moto"))
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=SRC, use_scripts=False, load_ui=False)
TURN = np.array([[0, -1, 0], [1, 0, 0], [0, 0, 1.0]])  # the model looks along -x, the game's bikes along -y
AF, AR = (0, -.700, .286), (0, .6565, .2965)


# ------------------------------------------------------------ textures
def pic(name):
    im = bpy.data.images[name + ".jpg"]
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(a)
    return (a.reshape(im.size[1], im.size[0], 4)[::-1, :, :3] * 255 + .5).clip(0, 255).astype(np.uint8)


def cover(a):
    """Paint over names and badges. Points are measured on a 1932 pixel view of the sheet."""
    im, k = Image.fromarray(a), a.shape[0] / 1932
    d = ImageDraw.Draw(im)
    blue, bare = (46, 36, 147), (204, 204, 204)
    za, zb, zc, zd = [lambda pts, o=o, s=s, t=t: [((x / s + o[0]) * k, (y / t + o[1]) * k) for x, y in pts] for o, s, t in (((900, 770), 4.412, 4.4), ((60, 1740), 3.261, 3.257), ((1660, 780), 5.357, 4.667), ((1660, 1070), 3.125, 3.123))]
    d.polygon(za([(402, 300), (562, 178), (603, 288), (424, 372)]), fill=blue)
    d.polygon(za([(415, 545), (630, 418), (662, 458), (450, 602)]), fill=bare)
    d.polygon(zb([(416, 264), (582, 276), (592, 360), (436, 326)]), fill=blue)
    d.polygon(zb([(372, 78), (562, 134), (552, 184), (366, 128)]), fill=bare)
    d.ellipse(zc([(290, 313), (436, 457)]), fill=blue)
    for r in ([(270, 28), (415, 150)], [(500, 36), (615, 118)], [(285, 640), (380, 715)], [(465, 655), (536, 740)]):
        d.rectangle(zc(r), fill=(68, 68, 68))
    d.ellipse(zd([(113, 66), (197, 150)]), fill=(30, 30, 30))
    d.rectangle(zd([(638, 285), (697, 370)]), fill=(120, 120, 120))
    return np.asarray(im)


for tag, stem, big, small in (("b", "Body", 2048, 1024), ("r", "Wheel_Base", 1024, 512)):
    c = pic(stem + "_albedo")
    c = cover(c) if tag == "b" else c
    f = c.astype(int)
    paint = ((f[:, :, 2] > f[:, :, 0] + 45) & (f[:, :, 2] > f[:, :, 1] + 45) & (f[:, :, 2] > 90)) * 255
    c = (c * (.45 + .55 * pic(stem + "_AO")[:, :, :1] / 255.)).astype(np.uint8)
    s = np.dstack([np.asarray(Image.fromarray(paint.astype(np.uint8)).filter(ImageFilter.GaussianBlur(.7))), pic(stem + "_roughness")[:, :, 0], pic(stem + "_metallic")[:, :, 0]])
    for n, a, z, q in (("warna", c, big, 88), ("normal", pic(stem + "_normal"), small, 90), ("sifat", s, small, 86)):
        Image.fromarray(a).resize((z, z), Image.LANCZOS).save(f"{OUT}/{n}_{tag}.webp", quality=q, method=6)

# ------------------------------------------------------------ geometry
clear = pic("Body_opacity")[::-1, :, 0]
dg = bpy.context.evaluated_depsgraph_get()
raw = {}
for n in ("Body.558", "Body.647", "Body.912", "Body.968", "Circle.001", *(f"Tire--Back.{i}" for i in ("074", "075", "076", "077", "105", "108", "131", "136"))):
    o = bpy.data.objects[n]
    e = o.evaluated_get(dg).data
    P = np.empty(len(e.vertices) * 3)
    e.vertices.foreach_get("co", P)
    P = (np.c_[P.reshape(-1, 3), np.ones(len(P) // 3)] @ np.array(o.matrix_world).T)[:, :3] @ TURN.T
    uv = np.empty(len(e.loops) * 2, np.float32)
    e.uv_layers["UVMap"].data.foreach_get("uv", uv)
    raw[n] = (P, [tuple(p.vertices) for p in e.polygons], [o.data.materials[p.material_index].name for p in e.polygons], uv.reshape(-1, 2), [p.loop_start for p in e.polygons])
bpy.ops.wm.read_factory_settings(use_empty=True)
addon_utils.enable("io_scene_gltf2")
G = {k: bpy.data.materials.new(k) for k in ("sport_b", "sport_r", "sport_kaca", "g_cloth", "g_glow")}


def part(name, keep, glass=None):
    P, F, M, uv, L = raw[name]
    if glass is not None:
        mid = np.array([uv[s:s + len(f)].mean(0) for f, s in zip(F, L)]) % 1
        see = (clear[(mid[:, 1] * 2047).astype(int), (mid[:, 0] * 2047).astype(int)] < 110) & np.array([m == "Body" for m in M])
        use = [i for i in range(len(F)) if bool(see[i]) == glass]
    else:
        use = range(len(F))
    ids = np.unique(np.concatenate([F[i] for i in use]))
    at = np.full(len(P), -1)
    at[ids] = np.arange(len(ids))
    me = bpy.data.meshes.new(name)
    me.from_pydata(P[ids].tolist(), [], [[int(at[v]) for v in F[i]] for i in use])
    slot = ["sport_kaca"] if glass else ["sport_b", "sport_r"]
    for s in slot:
        me.materials.append(G[s])
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.concatenate([uv[L[i]:L[i] + len(F[i])] for i in use]).ravel())
    if not glass:
        me.polygons.foreach_set("material_index", [int(M[i] != "Body") for i in use])
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.modifiers.new("w", "WELD").merge_threshold = 2e-5
    if keep < 1:
        o.modifiers.new("d", "DECIMATE").ratio = keep
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    o.data.shade_smooth()
    o.data.set_sharp_from_angle(angle=math.radians(38))
    return o


def fuse(name, obs, frame):
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1:
        bpy.ops.object.join()
    o = obs[0]
    o.name = o.data.name = name
    o.data.transform(frame.inverted())
    o.matrix_world = frame
    return o


# The fork leans back; both stanchions give its line.
leg = raw["Tire--Back.131"][0]
leg = leg[(np.abs(np.abs(leg[:, 0]) - .066) < .03) & (leg[:, 2] > .56) & (leg[:, 1] > -.60)]
top = raw["Body.647"][0]
top = top[(np.abs(np.abs(top[:, 0]) - .102) < .03) & (top[:, 2] > .88) & (top[:, 2] < .925) & (top[:, 1] > -.44)]
a, b = np.array([leg[:, 1].mean(), leg[:, 2].mean()]), np.array([top[:, 1].mean(), top[:, 2].mean()])
RAKE = math.radians(24)
HEAD = (0, float(b[0] + .03), float(b[1]))
print("garpu", a.round(3), b.round(3), "derajat", round(math.degrees(math.atan2(b[0] - a[0], b[1] - a[1])), 1))
I = Matrix.Identity(4)
tilt = Matrix.Translation(HEAD) @ Matrix.Rotation(-RAKE, 4, "X")
out = [fuse("body", [part("Body.558", .088, False), part("Tire--Back.136", .08), part("Circle.001", .05), part("Body.912", .25), part("Body.968", .4)], I),
       fuse("kaca", [part("Body.558", .5, True)], I), fuse("front", [part("Tire--Back.131", .16), part("Body.647", .28)], tilt),
       fuse("wheelF", [part("Tire--Back.077", .085), part("Tire--Back.075", .06), part("Tire--Back.076", .06)], Matrix.Translation(AF) @ Matrix.Rotation(-RAKE, 4, "X")),
       fuse("wheelR", [part("Tire--Back.074", .085), part("Tire--Back.105", .22), part("Tire--Back.108", .22)], Matrix.Translation(AR))]
bpy.context.view_layer.update()
w = out[3].matrix_world.copy()
out[3].parent = out[2]
out[3].matrix_parent_inverse.identity()
out[3].matrix_local = out[2].matrix_world.inverted() @ w


# The patrol's orange beacon, on a short mast behind the seat.
def can(name, r0, r1, z0, z1, mat, col, seg=16):
    bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r0, radius2=r1, depth=z1 - z0, location=(0, .665, (z0 + z1) / 2))
    o = bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.data.materials.append(G[mat])
    o.data.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER").data.foreach_set("color", list(col) * len(o.data.loops))
    o.data.shade_smooth()
    o.data.set_sharp_from_angle(angle=math.radians(40))
    return o


out.append(fuse("sirine", [can("a", .045, .040, .955, .985, "g_cloth", (.012, .012, .013, 1)), can("b", .008, .008, .98, 1.10, "g_cloth", (.30, .31, .32, 1), 8), can("c", .031, .031, 1.10, 1.118, "g_cloth", (.012, .012, .013, 1)), can("d", .028, .022, 1.118, 1.172, "g_glow", (1, .34, .02, 1))], I))
for o in bpy.context.scene.objects:
    o.select_set(o in out)
bpy.ops.export_scene.gltf(filepath=f"{OUT}/sport.glb", export_format="GLB", use_selection=True, export_yup=True, export_animations=False, export_vertex_color="ACTIVE", export_image_format="NONE")
for o in out:
    print("OK", o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), [round(v, 3) for v in o.matrix_world.translation])
print("KB", {f: os.path.getsize(f"{OUT}/{f}") // 1024 for f in sorted(os.listdir(OUT))})
