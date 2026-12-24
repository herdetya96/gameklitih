"""Build models and write assets/characters|bikes/<name>.blend and .glb.

python export.py [name ...]"""
import os
import sys
import bpy
import kit
from anim import clips
from bikes import BIKES
from characters import BUILDERS

ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets")

for name in sys.argv[1:] or [*BUILDERS, *BIKES]:
    kit.reset()
    bpy.context.scene.render.fps = 30
    if name in BUILDERS:
        arm, me = BUILDERS[name]()
        clips(arm, me, name)
        meshes, OUT = [me], os.path.join(ASSETS, "characters")
    else:
        BIKES[name]()
        meshes, OUT = [o for o in bpy.data.objects if o.type == "MESH"], os.path.join(ASSETS, "bikes")
    os.makedirs(OUT, exist_ok=True)
    base = os.path.abspath(os.path.join(OUT, name))
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=base + ".blend", compress=True)
    import addon_utils
    addon_utils.enable("io_scene_gltf2")
    bpy.ops.export_scene.gltf(filepath=base + ".glb", export_format="GLB", export_yup=True,
                              export_animations=True, export_animation_mode="NLA_TRACKS",
                              export_force_sampling=True, export_skins=True)
    tris = sum(len(p.vertices) - 2 for me in meshes for p in me.data.polygons)
    print(f"OK {name}: {tris} tris, {len({m.name for me in meshes for m in me.data.materials})} materials, {os.path.getsize(base + '.glb') // 1024} KB")
