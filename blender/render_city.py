"""Contact sheet of the city kit: python render_city.py out.png [names...]"""
import math, sys, bpy, addon_utils
import cityassets as C
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
addon_utils.enable("cycles")
obs = C.build_all(sys.argv[2:] or None)
m = bpy.data.materials["city"]; m.use_nodes = True
b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"); a = m.node_tree.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Col"
m.node_tree.links.new(a.outputs[0], b.inputs["Base Color"])
x = y = rowd = 0; W = 150
for o in obs:
    xs = [v.co.x for v in o.data.vertices]; ys = [v.co.y for v in o.data.vertices]
    w, d = max(xs) - min(xs) + 2.5, max(ys) - min(ys) + 3
    if x + w > W: x, y, rowd = 0, y + rowd, 0
    o.location = (x - min(xs), y - min(ys), 0); x += w; rowd = max(rowd, d)
D = y + rowd
s = bpy.context.scene
w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (.6, .7, .9, 1) if "Background" in w.node_tree.nodes else None
l = bpy.data.lights.new("s", "SUN"); l.energy = 3; o = bpy.data.objects.new("s", l); o.rotation_euler = (.7, .3, .4); s.collection.objects.link(o)
c = bpy.data.cameras.new("c"); c.type = "ORTHO"; c.ortho_scale = max(W, D * 1.1) * 1.04; c.clip_end = 2000; k = bpy.data.objects.new("c", c)
t = Vector((W / 2, D / 2, 0)); k.location = t + Vector((0, -300, 330)); k.rotation_euler = (t - k.location).to_track_quat("-Z", "Y").to_euler(); s.collection.objects.link(k); s.camera = k
s.render.engine = "CYCLES"; s.cycles.samples = 10; s.cycles.use_denoising = False; s.view_settings.view_transform = "Standard"
s.render.resolution_x, s.render.resolution_y = 1900, 1500; s.render.filepath = sys.argv[1]
bpy.ops.render.render(write_still=True)
