"""Write assets/city/city.glb from the city kit, the cars and a light KLX.

Ambient occlusion is baked per prototype with Cycles into the vertex colours."""
import os
import sys
import time
import bpy
import bmesh
import addon_utils
import numpy as np
import cars
import cityassets as C
import kit
import klx
from convert import to_city

OUT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "city"))
NOAO = ("umbul", "padi", "jalan0")


def split_big(o, step=2.6):
    """Cut long wall edges so baked shading has somewhere to live."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    ca = bm.loops.layers.float_color["Col"]
    for _ in range(2):
        es = set()
        for f in bm.faces:
            t = round(f.loops[0][ca][3] * 16)
            if t in (C.WALL, C.BRICK, C.STONE, C.TILE) and f.calc_area() > 5:
                es |= {e for e in f.edges if e.calc_length() > step}
        if not es:
            break
        bmesh.ops.subdivide_edges(bm, edges=list(es), cuts=1, use_grid_fill=True)
    bm.to_mesh(o.data)
    bm.free()


def bake_ao(o):
    me = o.data
    a = me.color_attributes.new(name="AO", type="FLOAT_COLOR", domain="CORNER")
    me.color_attributes.active_color = a
    for q in bpy.context.selected_objects:
        q.select_set(False)
    o.hide_render = False
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    n = len(me.loops)
    ao, col = np.empty(n * 4, np.float32), np.empty(n * 4, np.float32)
    me.color_attributes["AO"].data.foreach_get("color", ao)
    c = me.color_attributes["Col"]
    c.data.foreach_get("color", col)
    ao, col = ao.reshape(-1, 4)[:, 0], col.reshape(-1, 4)
    t = np.round(col[:, 3] * 32) / 2
    k = np.clip(ao, 0, 1) ** 1.15
    k = np.where(t == C.CARD, .42 + .58 * k, .16 + .84 * k)
    skip = (t == C.WINDOW) | (t == C.GLOW)
    col[~skip, :3] *= k[~skip, None]
    c.data.foreach_set("color", col.ravel())
    me.color_attributes.remove(me.color_attributes["AO"])
    me.color_attributes.active_color = me.color_attributes["Col"]
    o.hide_render = True


kit.reset()
s = bpy.context.scene
addon_utils.enable("cycles")
s.render.engine = "CYCLES"
s.cycles.samples, s.cycles.device = 24, "CPU"
s.world = bpy.data.worlds.new("w")
s.world.light_settings.distance = 3.0
obs = []
for k, keep, r in (("mpv", .36, 2.1), ("van", .36, 1.85), ("sedan", .36, 2.2), ("bus", .40, 3.2)):
    parts = cars.build(k)
    for q in parts:
        if not q.name.startswith("shell") and len(q.data.polygons) > 60:
            d = q.modifiers.new("d", "DECIMATE")
            d.ratio = keep * .8
            kit.apply_mods(q)
    obs.append(to_city("mobil_" + k, parts, 1.0, axles=[(w, cars.SPEC[k]["r"]) for w in cars.SPEC[k]["wheels"]], kind="lalin", r=r))
kit.LITE = True
b = klx.build("klxl", "putih", False, "AB 3321 YK", "5")
root = b["root"]
bpy.context.view_layer.update()  # wheels are placed by object location, so matrices must be current
parts = [q for q in bpy.data.objects if q.type == "MESH" and q.name.startswith("klxl")]
for q in parts:
    d = q.modifiers.new("d", "DECIMATE")
    d.ratio = .15 if "wheel" in q.name else .105
    kit.apply_mods(q)
bpy.context.view_layer.update()
obs.append(to_city("klx", parts, 1.0, kind="motorp", r=1.0))
bpy.data.objects.remove(root)
obs += C.build_all(sys.argv[1:] or None)
g = bpy.data.meshes.new("ground")
g.from_pydata([(-60, -60, -.01), (60, -60, -.01), (60, 80, -.01), (-60, 80, -.01)], [], [(0, 1, 2, 3)])
g.materials.append(bpy.data.materials["city"])
go = bpy.data.objects.new("ground", g)
s.collection.objects.link(go)
for o in obs:
    o.hide_render = True
t0 = time.time()
for o in obs:
    if o["kind"] in NOAO:
        continue
    if o["kind"] in ("ruko", "rumah", "indis", "toko", "masjid", "hotel", "sekolah", "landmark", "kali"):
        split_big(o)
    go.hide_render = o["kind"] == "kali"
    bake_ao(o)
bpy.data.objects.remove(go)
tot = 0
for o in obs:
    o.hide_render = False
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    tot += n
    print(f"{o.name:16} {n}")
print("TOTAL", len(obs), tot, f"AO {time.time() - t0:.0f}s")
os.makedirs(OUT, exist_ok=True)
bpy.context.preferences.filepaths.save_version = 0
addon_utils.enable("io_scene_gltf2")
bpy.ops.export_scene.gltf(filepath=OUT + "/city.glb", export_format="GLB", export_yup=True, export_extras=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_animations=False, export_materials="NONE", export_attributes=True)
for i, o in enumerate(obs):  # spread out so the .blend is browsable
    o.location = ((i % 10) * 40, (i // 10) * 50, 0)
bpy.ops.wm.save_as_mainfile(filepath=OUT + "/city.blend", compress=True)
print("KB", os.path.getsize(OUT + "/city.glb") // 1024)
