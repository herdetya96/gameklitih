"""Flatten kit.py objects into the city format: one mesh, RGB colour + surface type in alpha."""
import bpy
import kit

T = {"plain": 0, "paint": 1, "glow": 9, "metal": 10}


def kind(m):
    if m.name.startswith("carpaint") or m.name == "klx_putih":
        return T["paint"]
    if m["emit"] >= 1:
        return T["glow"]
    return T["metal"] if m["metal"] > .4 or m["rough"] < .32 else T["plain"]


def to_city(name, obs, keep=1.0, axles=(), **meta):
    """axles: (y, z) of each wheel centre, for vehicles built from loose wheel parts."""
    for o in bpy.context.selected_objects:
        o.select_set(False)
    obs = [o for o in obs if o.type == "MESH"]
    for o in obs:
        mw = o.matrix_world.copy()
        o.parent = None
        o.data = o.data.copy()
        o.data.transform(mw)
        o.matrix_world.identity()
        P = [v.co for v in o.data.vertices]
        on, c = "wheel" in o.name.lower() and len(P) > 0, (0, 0)
        if on:
            c = [(min(p[k] for p in P) + max(p[k] for p in P)) / 2 for k in (1, 2)]
        elif axles and P and o.name.split(".")[0] in ("tyre", "rim", "hole", "cap"):
            y = sum(p[1] for p in P) / len(P)
            on, c = True, min(axles, key=lambda a: abs(a[0] - y))
        o.data.attributes.new("_spin", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", [c[1], -c[0], 1.0 if on else 0.0] * len(P))
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1:
        bpy.ops.object.join()
    o = obs[0]
    o.vertex_groups.clear()
    if keep < 1:
        d = o.modifiers.new("d", "DECIMATE")
        d.ratio = keep
        kit.apply_mods(o)
    me = o.data
    cols = [(*m.diffuse_color[:3], kind(m) / 16) for m in me.materials]
    ca = me.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="CORNER")
    buf = []
    for p in me.polygons:
        buf += list(cols[p.material_index]) * len(p.vertices)
    ca.data.foreach_set("color", buf)
    me.color_attributes.active_color = ca
    me.color_attributes.render_color_index = 0
    uv = me.uv_layers.active
    n = [0.0] * (2 * len(uv.data))
    uv.data.foreach_get("uv", n)
    uv.data.foreach_set("uv", [q * kit.UV_UNIT for q in n])  # metres, as the city kit uses
    me.materials.clear()
    me.materials.append(bpy.data.materials.get("city") or bpy.data.materials.new("city"))
    me.polygons.foreach_set("material_index", [0] * len(me.polygons))
    o.name = me.name = name
    o["signs"] = "[]"
    for k, v in {"w": 0, "d": 0, **meta}.items():
        o[k] = v
    return o
