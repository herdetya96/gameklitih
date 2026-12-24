"""Poses and looping clips (30 fps). Riding poses share the bike's origin, so
dropping a character and its bike on the same transform seats the rider."""
import math
import bpy
from bikes import SEATS
from kit import V, action, pose

# foot angle = swing - knee keeps the sole flat on the ground
STAND = {"leg.L": (2, 3, 4, -2), "leg.R": (-2, 3, 4, -6), "arm.L": (4, 12, 18, 0), "arm.R": (4, 12, 18, 0)}
HIP = V((0, 0, .76))


def mir(p, s):
    return V((s * p[0], p[1], p[2]))


def seat(name, foot_pitch=0, knees=.35):
    q = SEATS[name]
    ik = {"foot." + t: (mir(q["foot"], s), (s * knees, -1, .55), foot_pitch) for t, s in (("L", 1), ("R", -1))}
    return {"lift": tuple(V(q["hip"]) - HIP), "ik": ik}


def grip(name, t):
    s = 1 if t == "L" else -1
    return (mir(SEATS[name]["grip"], s), (-s, 0, 0), (0, -1, -.25), (s * .9, .35, -.8))


def ride_hero(b=0.0):
    p = seat("bebek", 0)
    p.update({"hips": (4, 0, 0), "spine": (8 + b, 0, 0), "chest": (8 + b, -6, 0), "head": (-16 - 1.5 * b, 8 + 3 * b, 0)})
    # throttle hand on the bar, torch hand aimed at whoever is ahead
    p["ik"]["grip.R"] = grip("bebek", "R")
    p["ik"]["grip.L"] = ((.330, -.355, 1.105 + .008 * b), (.05, -1, .02), (-.55, -.25, .80), (1, .3, -.9))
    return p


def ride_joki(b=0.0):
    p = seat("matic")
    p.update({"hips": (8, 0, 0), "spine": (12 + b, 0, 0), "chest": (12 + b, 0, 0), "head": (-26 - 1.5 * b, 0, 0)})
    for t in "LR":
        p["ik"]["grip." + t] = grip("matic", t)
    return p


def ride_boncenger(b=0.0, swing=0.0):
    """swing 0..1 takes the sprocket from trailing low to raised overhead."""
    p = seat("matic_pillion", 0, .5)
    p.update({"hips": (2, 0, 0), "spine": (3 + b, -2 - 10 * swing, 7), "chest": (3 + b, -4 - 16 * swing, 8), "head": (-4, 24 + 3 * b, -6)})
    p["ik"]["palm.L"] = ((.165, .075, 1.225 + .004 * b), (-.25, -.95, -.35), (-.1, .30, -1), (1, .4, -.5))
    a = math.radians(28 + 100 * swing)
    p["arm.R"] = (-12 + 30 * swing, math.degrees(a), 34 - 10 * swing, 0)
    return p


RIDE = {"mas_jaga": ride_hero, "si_joki": ride_joki, "si_boncenger": ride_boncenger}

POSES = {
    "mas_jaga": {
        "stand": {**STAND, "arm.L": (6, 14, 30, 0), "hand.L": (-22, 0)},
        "hero": {"chest": (-3, -8, 0), "head": (2, 6, 0), "leg.R": (6, 8, 6, 0), "leg.L": (-6, 8, 4, -10),
                 "arm.L": (48, 22, 42, 0), "hand.L": (-76, 0), "arm.R": (-16, 50, 92, 78), "hand.R": (-25, 0)},
    },
    "si_joki": {
        "stand": STAND,
        "hero": {"spine": (5, 0, 0), "chest": (6, -8, 0), "head": (-4, 10, 4), "leg.L": (10, 12, 12, -2), "leg.R": (-8, 12, 10, -18),
                 "arm.L": (18, 34, 58, 0), "arm.R": (4, 36, 48, 0)},
    },
    "si_boncenger": {
        "stand": {**STAND, "arm.R": (6, 20, 12, 0)},
        "hero": {"spine": (8, 0, 0), "chest": (8, 10, 0), "head": (-10, -8, -6), "leg.L": (16, 10, 22, -6), "leg.R": (-10, 12, 16, -26),
                 "arm.L": (24, 28, 62, 0), "arm.R": (30, 44, 40, 0)},
    },
}
for _n, _f in RIDE.items():
    POSES[_n]["ride"] = _f()


def lowest(arm, me):
    bpy.context.view_layer.update()
    ev = me.evaluated_get(bpy.context.evaluated_depsgraph_get())
    feet = {i for i, g in enumerate(me.vertex_groups) if g.name.startswith("foot")}
    ids = [v.index for v in me.data.vertices if any(g.group in feet and g.weight > .4 for g in v.groups)]
    return min((ev.matrix_world @ ev.data.vertices[i].co).z for i in ids)


def ground(arm, me):
    arm.location.z -= lowest(arm, me)


def clips(arm, me, who):
    base, idle = POSES[who]["stand"], []
    for i in range(5):
        b = math.sin(2 * math.pi * i / 4)
        p = dict(base)
        p["chest"], p["head"] = (1.6 * b, 0, 0), (-1.2 * b, 5 * math.sin(2 * math.pi * i / 4 + .8), 0)
        for t in "LR":
            s, o, e, w = base["arm." + t]
            p["arm." + t] = (s + 1.5 * b, o + 1.5 * b, e + 2 * b, w)
        pose(arm, p)
        idle.append((1 + 15 * i, {**p, "lift": (0, 0, -lowest(arm, me))}))
    action(arm, "idle", idle)
    action(arm, "ride", [(1 + 5 * i, RIDE[who](1.2 * math.sin(2 * math.pi * i / 8))) for i in range(9)])
    if who == "si_boncenger":
        action(arm, "ride_swing", [(1 + 2 * i, ride_boncenger(0, .5 - .5 * math.cos(2 * math.pi * i / 16))) for i in range(17)])
    pose(arm, {"arm." + t: (0, 38, 0, 0) for t in "LR"})
