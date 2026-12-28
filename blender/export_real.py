"""Export realistic riders, walkers and KLX bikes for the game.

python export_real.py mas_jaga|si_joki|si_boncenger|ped0..ped8|rider0..rider3|klx_hero|klx_klitih|klx_kid
Meshes go to assets/game/<name>.glb, figure atlases to assets/people/<name>.webp."""
import math
import os
import shutil
import sys
import bpy
import numpy as np
import addon_utils
import human
import kit
import klx
from export_game import flatten
from kit import mat

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets"))
TMP = os.environ.get("OUTTMP", "/tmp")


def clip(h, name, keys):
    arm = h.arm
    arm.animation_data_create()
    act = bpy.data.actions.new(name)
    arm.animation_data.action = act
    for f, spec in keys:
        h.pose(spec, f)
    slot = arm.animation_data.action_slot
    arm.animation_data.action = None
    t = arm.animation_data.nla_tracks.new()
    t.name = name
    s = t.strips.new(name, int(keys[0][0]), act)
    if slot and not s.action_slot:
        s.action_slot = slot
    t.mute = True


NEAR = {"skin": .32, "eyes": .8, "hair": .17, "cloth": .17, "shoes": .10, "vest": .5, "kit": .25}
FAR = {"skin": .17, "eyes": .5, "hair": .10, "cloth": .105, "shoes": .06, "vest": .3, "kit": .10}
MAIN = {"skin": .8, "eyes": 1, "hair": .7, "cloth": .8, "shoes": .5, "vest": 1, "kit": .5}


def frozen(h, name, spec):
    """Posed copy without a skeleton, for instancing."""
    h.pose(spec)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(h.ob.evaluated_get(dg), depsgraph=dg)
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    o.vertex_groups.clear()
    return o


def grips(h):
    """Where each fist holds things, in figure space, so the game can put a baton there."""
    import json
    h.arm["grip"] = json.dumps({t: [list(h.J["grip." + t]), list(h.axes[t][1])] for t in "LR"})


def drop(h):
    bpy.data.objects.remove(h.ob)
    bpy.data.objects.remove(h.arm)


def save(name, **k):
    addon_utils.enable("io_scene_gltf2")
    f = f"{ROOT}/game/{name}.glb"
    bpy.ops.export_scene.gltf(filepath=f, export_format="GLB", export_yup=True, export_animations=True, export_animation_mode="NLA_TRACKS", export_force_sampling=True, export_skins=True, **k)
    n = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == "MESH" for p in o.data.polygons)
    print(f"OK {name} {n} tris {os.path.getsize(f) // 1024} KB")


def wardrobe(tex, name):
    """Same atlas in other colours, so a pack does not look like one person four times."""
    from PIL import Image
    a0 = np.asarray(Image.open(tex + ".png")).astype(np.float32)
    z = a0.shape[0] // 1024
    (cx, cy, cn), (vx, vy, vn) = ([q * z for q in human.CELL[k]] for k in ("cloth", "vest"))
    for i, (c, v) in enumerate((((1.05, .92, .62), (1.5, .95, .55)), ((.62, .82, .60), (.75, 1.05, .62)), ((.86, .62, .95), (1.05, .60, 1.15)), ((1.25, 1.2, 1.1), (2.3, 1.9, 1.35))), 1):
        a = a0.copy()
        a[cy:cy + cn, cx:cx + cn, :3] *= c
        a[vy:vy + vn, vx:vx + vn, :3] *= v
        Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA").save(f"{ROOT}/people/{name}_{i}.webp", quality=82, method=6)


def main(name):
    kit.reset()
    bpy.context.scene.render.fps = 30
    os.makedirs(f"{ROOT}/game", exist_ok=True)
    os.makedirs(f"{ROOT}/people", exist_ok=True)
    if name.startswith("klx"):
        a = {"klx_hero": ("hijau", True, "AB 1755 JG", "17", .55), "klx_klitih": ("hitam", False, None, "13", .40), "klx_kid": ("biru", False, "AB 2207 SM", "22", .40)}[name]
        klx.build(name, a[0], a[1], a[2], a[3])
        for o in [o for o in bpy.data.objects if o.type == "MESH"]:
            flatten(o, a[4])
        return save(name, export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    if name == "senjata":
        for n, parts in (("gir", human.gear_parts()), ("pentung", human.baton_parts())):
            for o in bpy.context.selected_objects:
                o.select_set(False)
            for o in parts:
                o.select_set(True)
            bpy.context.view_layer.objects.active = parts[0]
            bpy.ops.object.join()
            parts[0].name = n
            flatten(parts[0], 1)
        return save(name, export_vertex_color="ACTIVE", export_all_vertex_colors=False)
    tex = f"{TMP}/{name}"
    sw = lambda i, n=8: 1.2 * math.sin(2 * math.pi * i / n)
    if name == "mas_jaga":
        h, _ = human.hero(tex, MAIN)
        clip(h, "ride", [(1 + 5 * i, klx.ride(h, sw(i))) for i in range(9)])
        for t in "LR":
            clip(h, "pukul_" + t, klx.punch(h, t))
            clip(h, "hantam_" + t, klx.hammer(h, t))
            clip(h, "pentung_" + t, klx.bat(h, t))
            clip(h, "kena_" + t, klx.struck(h, klx.ride(h), t))
            clip(h, "tendang_" + t, klx.kick(h, t))
        clip(h, "jatuh", klx.tumble(h))
        clip(h, "henti", [(1 + 8 * i, klx.halt(h, sw(i))) for i in range(9)])
        clip(h, "mundur", [(1 + 2 * i, klx.paddle(h, i / 16)) for i in range(17)])
        grips(h)
        clip(h, "idle", [(1 + 8 * i, klx.stand(h, sw(i))) for i in range(9)])
    elif name == "warga":
        h, _ = human.hero(tex, {k: v * .55 for k, v in MAIN.items()}, True)
        clip(h, "ride", [(1 + 5 * i, klx.ride(h, sw(i))) for i in range(9)])
        for t in "LR":
            clip(h, "pukul_" + t, klx.punch(h, t))
            clip(h, "tendang_" + t, klx.kick(h, t))
            clip(h, "kena_" + t, klx.struck(h, klx.ride(h), t))
        clip(h, "henti", [(1 + 8 * i, klx.halt(h, sw(i))) for i in range(9)])
        clip(h, "mundur", [(1 + 2 * i, klx.paddle(h, i / 16)) for i in range(17)])
        clip(h, "idle", [(1 + 8 * i, klx.stand(h, sw(i))) for i in range(9)])
    elif name == "si_joki":
        h, _ = human.rider(name, "male_casualsuit05", human.dye((.56, .56, .60), 1.15), True, tex, MAIN)
        clip(h, "ride", [(1 + 5 * i, klx.ride(h, sw(i))) for i in range(9)])
        for t in "LR":
            clip(h, "tendang_" + t, klx.kick(h, t))
            clip(h, "pukul_" + t, klx.punch(h, t))
            clip(h, "kena_" + t, klx.struck(h, klx.ride(h), t))
        clip(h, "jatuh", klx.tumble(h))
        clip(h, "nyerah", klx.surrender(h))
        clip(h, "henti", [(1 + 8 * i, klx.halt(h, sw(i))) for i in range(9)])
        clip(h, "idle", [(1 + 8 * i, klx.stand(h, sw(i))) for i in range(9)])
    elif name == "si_boncenger":
        h, _ = human.rider(name, "male_casualsuit02", human.dye((.46, .47, .50), 1.7), False, tex, MAIN, mask="#1C1D22")
        clip(h, "ride", [(1 + 5 * i, klx.pillion(h, sw(i))) for i in range(9)])
        for t in "LR":
            clip(h, "kena_" + t, klx.struck(h, klx.pillion(h), t))
        clip(h, "jatuh", klx.tumble(h))
        clip(h, "nyerah", klx.surrender(h, True))
        grips(h)
        clip(h, "ride_swing", [(1 + 2 * i, klx.pillion(h, 0, .5 - .5 * math.cos(2 * math.pi * i / 16))) for i in range(17)])
        clip(h, "idle", [(1 + 8 * i, klx.stand(h, sw(i))) for i in range(9)])
    elif name.startswith("ped"):
        f, _ = human.ped(int(name[3:]), tex, FAR)
        frozen(f, "stand", klx.stand(f))
        frozen(f, "sit", klx.sit(f))
        frozen(f, "sila", klx.sila(f))
        drop(f)
        h, _ = human.ped(int(name[3:]), tex, NEAR)
        clip(h, "walk", [(1 + 2 * i, klx.walk(h, i / 16)) for i in range(17)])
        clip(h, "diam", [(1 + 15 * i, klx.idle(h, i / 8)) for i in range(9)])
        clip(h, "lari", [(1 + i, klx.run(h, i / 18)) for i in range(19)])
    else:
        i = int(name[5:])
        suit, tint, cols = (("male_casualsuit05", None, ("#1E3A6B", "#D8D4CA")), ("male_casualsuit02", human.dye((.22, .42, .26), 1.8), ("#1F6B3A", "#101113")), ("male_casualsuit01", None, ("#B9BDC0", "#17191B")), ("male_casualsuit03", None, ("#17191B", "#C95A14")))[i]
        h, _ = human.rider(name, suit, tint, True, tex, FAR, shoes=("shoes02", "shoes05", "shoes03", "shoes01")[i], colors=cols)
        frozen(h, "ride", klx.ride(h))
        frozen(h, "henti", klx.halt(h))
        drop(h)
    shutil.copy(tex + ".webp", f"{ROOT}/people/{name}.webp")
    if name in ("si_joki", "si_boncenger"):
        wardrobe(tex, name)
    if not name.startswith("rider"):
        h.pose(klx.stand(h))
    save(name, export_materials="NONE", export_extras=True)


if __name__ == "__main__":
    main(sys.argv[1])
