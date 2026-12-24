"""Render previews: python render.py <char|lineup> <shot> <out.png> [size] [samples]

shots: front, q (three-quarter), side, back, face, hero, ride, ride_side, ride_back"""
import math
import sys
import bpy
from mathutils import Vector
import kit
from characters import BUILDERS
import street
from anim import POSES, RIDE, ground
from bikes import BIKES


def area(loc, target, size, power, col):
    l = bpy.data.lights.new("a", "AREA")
    l.size, l.energy, l.color = size, power, col
    o = bpy.data.objects.new("a", l)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(o)


def stage(bg="#2B3550"):
    m = kit.mat("stage", bg, .9)
    pts = [(-3.0, 0)] + [(1.6 + .9 * math.sin(a), .9 - .9 * math.cos(a)) for a in (i * math.pi / 20 for i in range(11))] + [(2.5, 6)]
    vs = [(x, y, z) for y, z in pts for x in (-9, 9)]
    kit.make("stage", vs, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(pts) - 1)], m)
    w = bpy.data.worlds.new("w")
    bpy.context.scene.world = w
    w.use_nodes = True
    n = next(x for x in w.node_tree.nodes if x.type == "BACKGROUND")
    n.inputs[0].default_value, n.inputs[1].default_value = (.35, .42, .6, 1), .55
    area((-2.2, -3.2, 3.2), (0, 0, .9), 1.8, 210, (1, .90, .78))
    area((2.8, -2.2, 1.8), (0, 0, .9), 2.2, 60, (.75, .85, 1))
    area((1.8, 2.0, 2.8), (0, 0, 1.1), 1.0, 190, (1, .62, .30))
    area((-2.0, 1.8, 2.4), (0, 0, 1.1), 1.0, 130, (.45, .65, 1))


def camera(az, target, dist, lens, height=.25):
    c = bpy.data.cameras.new("c")
    c.lens = lens
    o = bpy.data.objects.new("c", c)
    a = math.radians(az)
    o.location = Vector(target) + Vector((math.sin(a) * dist, -math.cos(a) * dist, height))
    o.rotation_euler = (Vector(target) - o.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(o)
    bpy.context.scene.camera = o


def shoot(out, w, h, samples):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device, s.cycles.samples = "CPU", samples
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 4
    s.view_settings.view_transform = "Standard"
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.resolution_percentage = 100
    s.render.filepath = out
    bpy.ops.render.render(write_still=True)


def main():
    who, shot, out = sys.argv[1:4]
    size = int(sys.argv[4]) if len(sys.argv) > 4 else 640
    samples = int(sys.argv[5]) if len(sys.argv) > 5 else 24
    kit.reset()
    import addon_utils
    addon_utils.enable("cycles")
    if who == "lineup":
        for name, x, y, yaw in (("mas_jaga", 0, -.25, 0), ("si_joki", -.92, .30, 16), ("si_boncenger", .92, .30, -16)):
            arm, me = BUILDERS[name]()
            kit.pose(arm, POSES[name]["hero"])
            ground(arm, me)
            arm.location.x, arm.location.y = x, y
            arm.rotation_euler.z = math.radians(yaw)
        stage()
        camera(0, (0, 0, .84), 7.6, 72, .30)
        return shoot(out, size * 16 // 9, size, samples)
    if who == "chase":
        def ride(bike, crew, x, y, lean, steer, yaw=0):
            b = BIKES[bike]()
            root = b["root"]
            b["front"].rotation_euler.z = math.radians(steer)
            for n in crew:
                arm, _ = BUILDERS[n]()
                kit.pose(arm, RIDE["si_boncenger"](0, .62) if n == "si_boncenger" else POSES[n]["ride"])
                arm.parent = root
            root.location = (x, y, 0)
            root.rotation_euler = (0, math.radians(lean), math.radians(yaw))
        street.build()
        ride("motor_matic", ["si_joki", "si_boncenger"], -.42, -.75, 7, 4, 7)
        ride("motor_bebek", ["mas_jaga"], 1.02, 1.55, -5, -3, -6)
        torch = (1.30, 1.02, 1.13)
        street.beam(torch, (-.25, -.45, 1.10), .42, 320, (1, .93, .72), .11)
        street.beam((.95, .80, .95), (.4, -6, .0), 1.5, 260, (1, .90, .70))
        street.beam((-.50, -1.45, .95), (-1.2, -8, .0), 1.4, 200, (1, .86, .70))
        area((3.0, -5.0, 3.2), (0, 0, .9), 2.5, 330, (.72, .82, 1))
        area((-3.2, -3.5, 2.2), (0, 0, .9), 2.0, 210, (1, .78, .55))
        cam = bpy.data.cameras.new("c")
        cam.lens = 38
        o = bpy.data.objects.new("c", cam)
        o.location = (2.15, -5.0, 1.02)
        o.rotation_euler = (Vector((.22, 1.0, 1.10)) - o.location).to_track_quat("-Z", "Y").to_euler()
        bpy.context.collection.objects.link(o)
        bpy.context.scene.camera = o
        return shoot(out, size * 16 // 9, size, samples)
    if shot.startswith("ride"):
        crew, bike = (["mas_jaga"], "motor_bebek") if who in ("mas_jaga", "motor_bebek") else (["si_joki", "si_boncenger"], "motor_matic")
        az = {"ride": 38, "ride_side": 90, "ride_back": 150, "ride_front": 4}[shot]
        turn = bpy.data.objects.new("turn", None)
        bpy.context.collection.objects.link(turn)
        BIKES[bike]()["root"].parent = turn
        for n in crew:
            arm, _ = BUILDERS[n]()
            kit.pose(arm, POSES[n]["ride"])
            arm.parent = turn
        turn.rotation_euler.z = -math.radians(az)
        stage()
        camera(0, (0, 0, .82), 6.4, 72, .5)
        return shoot(out, size, size, samples)
    arm, me = BUILDERS[who]()
    print("TRIS", who, sum(len(p.vertices) - 2 for p in me.data.polygons))
    kit.pose(arm, POSES[who]["hero" if shot == "hero" else "stand"])
    ground(arm, me)
    az = {"front": 0, "q": 32, "side": 90, "back": 180, "face": 18, "hero": 20}[shot]
    arm.rotation_euler.z = -math.radians(az)  # turn the character, keep the set lit from the camera side
    stage()
    if shot == "face":
        camera(0, (0, 0, 1.40), 2.4, 85, .08)
        shoot(out, size, size, samples)
    else:
        camera(0, (0, 0, .86), 5.2, 80, .30)
        shoot(out, size * 3 // 4, size, samples)


if __name__ == "__main__":
    main()
