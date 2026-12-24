"""Write assets/city/city.glb (+ .blend) from the city kit."""
import os
import bpy
import addon_utils
import cityassets as C

OUT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "city"))
bpy.ops.wm.read_factory_settings(use_empty=True)
os.makedirs(OUT, exist_ok=True)
obs = C.build_all()
tot = 0
for o in obs:
    o.data.calc_loop_triangles()
    n = len(o.data.loop_triangles)
    tot += n
    print(f"{o.name:16} {n}")
print("TOTAL", len(obs), tot)
bpy.context.preferences.filepaths.save_version = 0
addon_utils.enable("io_scene_gltf2")
bpy.ops.export_scene.gltf(filepath=OUT + "/city.glb", export_format="GLB", export_yup=True, export_extras=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False,
                          export_animations=False)
x = 0  # spread the kit out so the .blend is browsable
for i, o in enumerate(obs):
    o.location = ((i % 9) * 40, (i // 9) * 50, 0)
bpy.ops.wm.save_as_mainfile(filepath=OUT + "/city.blend", compress=True)
print("KB", os.path.getsize(OUT + "/city.glb") // 1024)
