"""Game versions of the riders and bikes: vertex colours, three materials, fewer triangles.

python export_game.py [name ...]  ->  assets/game/<name>.glb"""
import os
import sys
import bpy
import addon_utils
import kit
import textures
from anim import clips
from bikes import BIKES
from characters import BUILDERS

OUT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "game"))
KEEP = {"mas_jaga": .62, "si_joki": .55, "si_boncenger": .50, "motor_bebek": .70, "motor_matic": .65}


def base(m):
    return tuple(m.diffuse_color)[:3]


def flatten(ob, keep):
    """Decimate, then trade per-part materials for vertex colours."""
    arm = [(m.object, m.name) for m in ob.modifiers if m.type == "ARMATURE"]
    ob.modifiers.clear()
    d = ob.modifiers.new("d", "DECIMATE")
    d.ratio = keep
    kit.apply_mods(ob)
    me = ob.data
    src = list(me.materials)
    kind = [("glow" if m["emit"] >= 1 else "shiny" if m["metal"] > .4 or m["rough"] < .42 else "cloth") for m in src]
    order = [k for k in ("cloth", "shiny", "glow") if k in kind]
    ca = me.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
    buf, idx = [], []
    for p in me.polygons:
        c = base(src[p.material_index])
        buf += [*c, 1.0] * len(p.vertices)
        idx.append(order.index(kind[p.material_index]))
    ca.data.foreach_set("color", buf)
    me.color_attributes.active_color = ca
    me.materials.clear()
    for k in order:
        me.materials.append(bpy.data.materials.get("g_" + k) or bpy.data.materials.new("g_" + k))
    me.polygons.foreach_set("material_index", idx)
    for a, n in arm:
        ob.modifiers.new(n, "ARMATURE").object = a
    return sum(len(p.vertices) - 2 for p in me.polygons)


def main():
    for name in sys.argv[1:] or KEEP:
        kit.reset()
        kit.LITE = True
        bpy.context.scene.render.fps = 30
        if name in BUILDERS:
            arm, me = BUILDERS[name]()
            clips(arm, me, name)
            obs = [me]
        else:
            BIKES[name]()
            obs = [o for o in bpy.data.objects if o.type == "MESH"]
        n = sum(flatten(o, KEEP[name]) for o in obs)
        os.makedirs(OUT, exist_ok=True)
        addon_utils.enable("io_scene_gltf2")
        f = f"{OUT}/{name}.glb"
        bpy.ops.export_scene.gltf(filepath=f, export_format="GLB", export_yup=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_animations=True,
                                  export_animation_mode="NLA_TRACKS", export_force_sampling=True, export_skins=True)
        print(f"OK {name}: {n} tris, {os.path.getsize(f) // 1024} KB")


if __name__ == "__main__":
    main()
