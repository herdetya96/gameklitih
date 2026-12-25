"""More of the city kit: one-off shops, houses, street clutter."""
import math
import random
import sys

C = sys.modules.get("cityassets") or sys.modules["__main__"]
for _n in ("G asset person crown wheel_x slab PLAIN WALL TILE WOOD BRICK SHUTTER LEAF PAVE WINDOW GLOW METAL STONE GRASS ASPHALT WATER CLOTH WHITE GOLD dish bucket crate stool clutter").split():
    globals()[_n] = getattr(C, _n)
CLOTHS = ("#7A3216", "#1F4E9A", "#B8322A", "#E8A92C", "#3E6E3A", "#4B2E5E", "#5B3A1E", "#C23A78")


def bulbs(g, a, b, sag, n, col="#FFDC9A", r=.055):
    pts = [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, a[2] + (b[2] - a[2]) * i / n - math.sin(math.pi * i / n) * sag) for i in range(n + 1)]
    g.path(pts, .012, "#17181A", 3)
    for p in pts[1:-1]:
        g.ball(p[0], p[1], p[2] - .07, r, col, GLOW, 5, 4)


def lantern(g, x, y, z, col="#E0322A", s=1.0):
    g.rod((x, y, z + .32 * s), (x, y, z + .6 * s), .01, "#17181A", 3)
    g.lathe(x, y, [(z - .24 * s, .10 * s), (z - .12 * s, .24 * s), (z + .10 * s, .24 * s), (z + .24 * s, .10 * s)], col, GLOW, 8)
    for q in (-.27, .24):
        g.lathe(x, y, [(z + q * s, .11 * s), (z + (q + .05) * s, .11 * s)], GOLD, METAL, 8)
    g.rod((x, y, z - .27 * s), (x, y, z - .5 * s), .02 * s, GOLD, 4)


@asset(9, 12, kind="ruko", glow=1)
def batik(g):
    """Batik shop behind an arcade of white columns."""
    g.box(0, 7, 0, 8.8, 10, 4.2, "#FFFFFF", WALL, "bt")
    g.box(0, 6, 4.2, 8.8, 12, 3.6, "#FFFFFF", WALL, "b")
    g.box(0, .1, 4.0, 9.0, .5, .5, "#EFE6D2")
    g.box(0, 1.98, .3, 8.0, .04, 2.9, "#FFE0A8", GLOW, "sb")
    for i in range(5):
        x = -4.1 + 2.05 * i
        g.lathe(x, .35, [(0, .26), (.25, .26), (.35, .18), (3.5, .15), (3.8, .26), (4.0, .26)], WHITE, PLAIN, 9)
    for i in range(6):  # mannequins in the window
        x = -3.4 + 1.35 * i
        c = CLOTHS[i]
        g.lathe(x, 1.75, [(.35, .13), (.4, .02), (.95, .02), (1.0, .24), (1.45, .15), (1.75, .21), (1.95, .07), (2.05, .05)], c, CLOTH, 8)
    for i in range(9):  # lengths of cloth
        x = -3.9 + .95 * i
        q = [(x, .9, 1.9), (x + .7, .9, 1.9), (x + .7, .9, 3.6), (x, .9, 3.6)]
        if i in (3, 4, 5):
            continue
        g.face(q, CLOTHS[(i * 3) % 8], CLOTH)
        g.face(q[::-1], CLOTHS[(i * 3) % 8], CLOTH)
    g.box(0, -.22, 4.55, 7.6, .14, 1.0, "#3A2114")
    g.sign(0, -.30, 5.05, 7.4, .92, "batik")
    for x in (-3, -1, 1, 3):
        g.window(x, 6.0, 1.1, 1.4, 0, shutter="#3F6B57")
    g.hip(0, 6, 7.8, 8.8, 12, 2.6)
    g.box(0, .9, 0, 8.8, 2.0, .16, "#B9B3A4", PAVE)


@asset(9, 10, kind="rumah")
def jengki(g):
    """Mid-century 'jengki' house: raked gable, splayed columns, breeze blocks."""
    q = lambda x0, z0, x1, z1, y, c, t: g.face([(x0, y, 0), (x1, y, 0), (x1, y, z1), (x0, y, z0)], c, t)
    q(-4.2, 3.2, .8, 5.6, 2.5, "#FFFFFF", WALL)
    q(.8, 4.4, 4.2, 2.9, 2.5, "#8E9AA0", STONE)
    g.box(-1.7, 6.2, 0, 5.0, 7.3, 3.1, "#FFFFFF", WALL, "bt")
    g.box(2.5, 6.2, 0, 3.4, 7.3, 2.8, "#FFFFFF", WALL, "bt")
    for a, b, za, zb in ((-4.7, 1.0, 3.0, 5.75), (.6, 4.7, 4.75, 2.75)):
        L = math.hypot(b - a, zb - za)
        g.face([(a, 1.7, za), (b, 1.7, zb), (b, 10, zb), (a, 10, za)], "#9C4A2C", TILE, [(0, 0), (0, L), (8.3, L), (8.3, 0)])
        g.face([(a, 10, za - .1), (b, 10, zb - .1), (b, 1.7, zb - .1), (a, 1.7, za - .1)], "#EFE6D2")
        g.rod((a, 1.7, za), (b, 1.7, zb), .09, "#EFE6D2", 4)
    for i in range(6):
        for j in range(4):
            g.box(-3.3 + .42 * i, 2.44, 1.0 + .42 * j, .30, .10, .30, "#E8A92C" if (i + j) % 2 else "#D8D2C4")
    g.door(-.2, .95, 2.2, 2.5, "#C8372D")
    g.window(2.5, .9, 1.7, 1.3, 2.5)
    for x in (-1.2, .9):
        g.rod((x, 1.0, 0), (x + .5, .8, 2.7), .05, "#2A2D31", 5, METAL)
    g.box(-.1, 1.4, 2.7, 3.2, 2.2, .12, "#EFE6D2")
    g.fence(-4.5, 4.5, .1, .8, "#3F6B8A", gap=-.4)
    g.ball(-.1, 1.7, 2.55, .10, "#FFD690", GLOW, 6, 4)
    for x in (-3.6, 3.4):
        g.pot(x, .8, 0, 1.4)


@asset(8, 8, kind="toko")
def bengkel(g):
    """Motorbike workshop, open to the street."""
    for x in (-3.9, 3.9):
        g.box(x, 4, 0, .2, 8, 3.6, "#FFFFFF", WALL, "b")
    g.box(0, 7.9, 0, 7.8, .2, 3.6, "#C9C4B6", WALL, "b")
    g.box(0, 4, 0, 7.8, 8, .05, "#5B5852", STONE, "b")
    g.gable(0, 4, 3.6, 8, 8, 1.4, "#8B9097", .3, along="x", t=SHUTTER)
    g.box(0, -.1, 3.0, 8, .16, .9, "#E0681A")
    g.sign(0, -.19, 3.45, 7.8, .82, "bengkel")
    for i in range(5):  # tyre stacks and racks
        for k in range(3 + i % 3):
            x, z = -3.2, .12 + .2 * k
            g.lathe(x + (i % 2) * .62, 1.0 + i * .62, [(z - .09, .16), (z - .09, .29), (z + .09, .29), (z + .09, .16)], "#17181A", PLAIN, 10)
    for i in range(6):
        g.lathe_y(-2.5 + i * .75, 7.7, 2.5, .28, "#17181A", 12)
        g.lathe_y(-2.5 + i * .75, 7.69, 2.5, .15, "#C9C4B6", 10)
    g.box(2.9, 4, 0, 1.2, 3.4, .9, "#C8372D", METAL)
    for i in range(7):
        g.box(2.6 + .2 * (i % 3), 2.7 + .45 * i, .9, .2, .2, .2 + .06 * (i % 4), ("#2C6FC9", "#E8A92C", "#AEB4BA")[i % 3])
    g.lathe(3.2, 1.2, [(.2, .22), (.8, .22), (.9, .1)], "#2C6FC9", METAL, 9)
    g.box(0, 3.5, 3.1, 1.6, .1, .06, "#EAF4FF", GLOW)
    g.box(0, 6.5, 3.1, 1.6, .1, .06, "#EAF4FF", GLOW)
    g.box(0, 7.78, .3, 7.6, .02, 1.6, "#FFE7B8", GLOW, "sb") if False else None
    C.REG_RAW["motor_parkir"](g)
    person(g, .75, .3, "#2C6FC9", sit=True, face=1, z=-.2)
    person(g, 1.5, 2.6, "#E8A92C", face=-1)


@asset(8, 11, kind="ruko", glow=1)
def kafe(g):
    """Two-storey coffee house with string lights."""
    g.box(0, 7, 0, 7.8, 8, 6.6, "#5B3A28", WOOD, "bt")
    g.box(0, 2.97, .2, 7.0, .04, 2.6, "#FFD28A", GLOW, "sb")
    for i in range(6):
        g.box(-3.5 + 1.4 * i, 2.93, 0, .10, .10, 2.9, "#17181A", METAL)
    g.box(0, 2.93, 1.6, 7.0, .08, .08, "#17181A", METAL)
    g.box(0, 1.5, 3.1, 7.8, 3.2, .16, "#2A2D31")
    g.box(0, .0, 3.26, 7.8, .05, .06, "#17181A", METAL)
    for i in range(20):
        g.box(-3.85 + i * .405, .0, 3.26, .03, .03, .9, "#17181A", METAL, "tb")
    g.box(0, .0, 4.14, 7.8, .07, .06, "#17181A", METAL)
    for x in (-2.2, 0, 2.2):
        g.window(x, 4.0, 1.5, 1.8, 3.0, frame="#17181A", bars=1)
    g.box(0, 2.9, 5.95, 5.0, .14, .8, "#17181A")
    g.sign(0, 2.81, 6.35, 4.8, .72, "kafe")
    for k, x in enumerate((-2.6, 0, 2.6)):
        for z in (0, 3.26):
            g.lathe(x, 1.5, [(z, .18), (z + .03, .03), (z + .7, .03), (z + .72, .38), (z + .76, .38), (z + .76, .001)], "#8A5A34", WOOD, 9)
            person(g, x - .55, 1.5, CLOTHS[k + (z > 0) * 3], sit=True, face=1 if k % 2 else -1, z=z)
            person(g, x + .5, 1.7, CLOTHS[7 - k], sit=True, face=-1, z=z)
            g.lathe(x + .1, 1.45, [(z + .76, .04), (z + .86, .045)], WHITE, PLAIN, 6)
    for y in (.1, 1.5, 2.8):
        bulbs(g, (-3.8, y, 6.2), (3.8, y, 6.2), .5, 9)
    for s in (-1, 1):
        g.rod((s * 3.8, .1, 3.2), (s * 3.8, .1, 6.2), .03, "#17181A", 4, METAL)
        g.pot(s * 3.4, .35, 0, 1.6, "#2A2D31")
        g.pot(s * 3.3, .4, 3.26, 1.2, "#D8D2C4")
    g.box(0, 7, 6.6, 7.8, 8, .15, "#2A2D31", PLAIN, "b")


@asset(26, 20, kind="hotel", tall=1)
def mal(g):
    """City mall with a video wall."""
    g.box(0, 11, 0, 25, 18, 19, "#FFFFFF", WALL, "bt")
    g.box(0, 11, 19, 25.6, 18.6, .6, "#3B3E44")
    g.box(0, 1.94, .2, 15, .08, 5.2, "#FFF0D0", GLOW, "sb")
    for i in range(11):
        g.box(-7.5 + 1.5 * i, 1.86, 0, .14, .16, 5.6, "#3B3E44", METAL)
    g.box(0, 1.86, 2.7, 15, .16, .12, "#3B3E44", METAL)
    g.box(0, .2, 5.6, 17, 4, .5, "#C8372D")
    for x in (-7.6, 7.6):
        g.lathe(x, -1.4, [(0, .4), (.4, .4), (.5, .28), (5.6, .28)], "#D8D2C4", STONE, 10)
    g.box(0, 1.8, 6.6, 13, .5, 2.0, "#17202B")
    g.sign(0, 1.53, 7.6, 12.6, 1.8, "mal")
    g.box(0, 1.8, 9.4, 11.4, .5, 7.4, "#17202B")
    g.sign(0, 1.53, 13.1, 11.0, 7.0, "videotron")
    for s in (-1, 1):
        for f in range(4):
            g.window(s * 9.6, 6.4 + 3.1 * f, 3.6, 2.2, 2.0, frame="#3B3E44", bars=2)
        g.box(s * 9.4, 1.95, .3, 4.6, .1, 3.4, "#FFE0A8", GLOW, "sb")
        g.sign(s * 9.4, 1.86, 4.6, 4.6, 1.0, "shop")
        for i in range(5):
            person(g, s * (2 + 1.7 * i), -1.0 - .4 * (i % 3), CLOTHS[i], face=1 if i % 2 else -1)
    for i in range(6):
        g.pot(-9 + 3.6 * i, -2.0, 0, 1.8, "#D8D2C4")
    g.toren(8, 14, 19.6)
    for x in (-8, -4):
        g.box(x, 14, 19.6, 2.4, 2.4, 1.6, "#AEB4BA", METAL)


@asset(20, 18, kind="toko")
def spbu(g):
    """Petrol station."""
    g.box(0, 9, 0, 20, 18, .06, "#6E6E6A", ASPHALT, "b")
    g.box(0, 6.5, 5.2, 16, 9, .9, "#C8372D")
    g.box(0, 6.5, 5.15, 15.4, 8.4, .06, "#F6FBFF", GLOW, "nsewt")
    g.box(0, 1.94, 5.55, 16.05, .06, .22, "#F6F3EA", GLOW)
    g.sign(0, 1.9, 5.85, 5.0, .5, "spbu")
    for x in (-5.4, 5.4):
        for y in (3.8, 9.2):
            g.box(x, y, 0, .5, .5, 5.2, "#E6E6E0", METAL)
        g.box(x, 6.5, .06, 1.2, 7.2, .18, "#F2C230")
        for y in (5.2, 7.8):
            g.box(x, y, .24, .7, .5, 1.6, "#E6E6E0", METAL)
            g.box(x, y - .26, 1.2, .5, .02, .35, "#9BE8A0", GLOW)
            g.box(x, y, 1.84, .74, .54, .3, "#C8372D")
            g.path([(x + .36, y, 1.3), (x + .6, y, .7), (x + .36, y - .1, .9)], .025, "#17181A", 4)
        person(g, x + .9, 6.4, "#C8372D", face=-1)
    g.box(-1, 15.5, 0, 14, 4, 3.2, "#F2EFE6", WALL, "b")
    g.box(-1, 13.46, .3, 12.4, .06, 2.2, "#FFF0D0", GLOW, "sb")
    g.box(-1, 13.4, 2.6, 14, .3, .6, "#2C6FC9")
    g.sign(-1, 13.23, 2.9, 5, .5, "mart")
    g.box(8.6, .8, 0, 1.3, .35, 6.2, "#C8372D")
    g.sign(8.6, .61, 5.0, 1.2, 1.9, "harga")
    g.sign(8.6, .99, 5.0, 1.2, 1.9, "harga", 180)


@asset(8, 9, kind="masjid")
def langgar(g):
    g.box(0, 5, 0, 7.4, 7, .45, "#D8D2C4", STONE)
    g.box(0, 5.6, .45, 6.4, 5.4, 2.9, "#FFFFFF", WALL, "bt")
    g.frustum(0, 5, 3.35, 8.4, 8, 3.4, 3.0, 1.4, "#7E3A22", TILE)
    g.frustum(0, 5, 4.9, 3.8, 3.4, .02, .02, 1.7, "#7E3A22", TILE)
    g.box(0, 5, 4.6, 2.9, 2.6, .4, "#3F6B57", WOOD)
    g.lathe(0, 5, [(6.5, .10), (6.8, .16), (7.1, .001)], GOLD, METAL, 7)
    g.door(0, 1.3, 2.2, 2.9, "#3F6B57", GOLD, .45)
    for x in (-2.1, 2.1):
        g.window(x, 1.2, 1.0, 1.3, 2.9, frame="#3F6B57")
    for x in (-3.4, -1.2, 1.2, 3.4):
        g.box(x, 1.7, .45, .16, .16, 2.8, "#3F6B57", WOOD)
    g.ball(0, 2.0, 2.9, .12, "#EAFBE6", GLOW, 7, 5)
    g.box(0, 1.55, 3.0, 2.8, .06, .4, "#17603C")
    g.sign(0, 1.51, 3.2, 2.7, .36, "langgar")
    g.rod((3.6, 1.2, 0), (3.6, 1.2, 5.5), .04, "#8B9097", 5, METAL)
    for a in (0, 2.1, 4.2):
        g.lathe(3.6 + .2 * math.cos(a), 1.2 + .2 * math.sin(a), [(5.3, .05), (5.35, .2), (5.7, .22)], "#AEB4BA", METAL, 7)
    for i in range(4):
        g.box(-3.2 + .25 * i, 1.0, 0, .11, .26, .06, ("#2C6FC9", "#C8372D", "#17181A", "#3E8E5A")[i])


@asset(8, 9, kind="rumah")
def bata(g):
    """Half-finished brick house: bare walls, rebar, scaffolding."""
    g.box(0, 5, 0, 7.4, 7.4, 3.2, "#A65A42", BRICK, "bt")
    g.box(0, 5, 3.2, 7.8, 7.8, .25, "#8E8A82", STONE)
    g.box(-1.6, 6, 3.45, 4.2, 5.4, 2.0, "#A65A42", BRICK, "b")
    for x in (-3.6, 0, 3.6):
        g.box(x, 1.4, 0, .3, .3, 3.2, "#8E8A82", STONE)
        for a in (-.08, .08):
            g.rod((x + a, 1.4, 3.4), (x + a * 1.5, 1.4, 4.5), .015, "#7A4A2A", 3, METAL)
    g.door(-1.6, .9, 2.1, 1.3, "#8A5A34", "#A65A42")
    g.box(1.6, 1.28, 1.0, 1.4, .06, 1.2, "#17181A")
    for x in (.6, 2.0, 3.4):
        g.rod((x, .6, 0), (x, .6, 4.6), .04, "#C9A050", 5, WOOD)
    for z in (1.6, 3.2):
        g.rod((.4, .6, z), (3.7, .6, z), .035, "#C9A050", 5, WOOD)
        g.box(2.0, .85, z, 3.0, .5, .05, "#8A5A34", WOOD)
    g.frustum(-2.8, .6, 0, 1.8, 1.0, .3, .2, .6, "#B9A98A", STONE)
    for i in range(12):
        g.box(-3.2 + .25 * (i % 6), 1.0 + .0, .12 * (i // 6), .22, .11, .11, "#A65A42", BRICK) if False else None
    g.ball(-.4, 1.1, 2.6, .08, "#FFD690", GLOW, 6, 4)


@asset(10, 9, kind="rumah")
def gebyok(g):
    """Carved timber house."""
    g.box(0, 5, 0, 9.4, 7.6, .4, "#8B8378", STONE)
    g.box(0, 6, .4, 8.4, 5.2, 2.8, "#7A4B28", WOOD, "bt")
    g.hip(0, 5.2, 3.2, 8.8, 7.0, 2.6, "#8A4028", .5)
    for i in range(6):
        x = -3.5 + 1.4 * i
        g.box(x, 3.36, .5, 1.1, .08, 2.3, "#5C3A20", WOOD)
        g.box(x, 3.30, 1.6, .8, .06, .9, "#8A5A34", WOOD)
        for z in (1.75, 2.1):
            g.box(x, 3.26, z, .5, .04, .18, GOLD, METAL)
    for x in (-4.0, -1.4, 1.4, 4.0):
        g.box(x, 1.7, .4, .20, .20, 2.9, "#5C3A20", WOOD)
        g.box(x, 1.7, .4, .36, .36, .25, "#6E6A64", STONE)
    g.box(0, 1.7, 3.0, 8.4, .10, .3, "#5C3A20", WOOD)
    for x in (-2.7, 2.7):
        lantern(g, x, 1.7, 2.6, "#FFC873", .8)
    g.lathe(-3.2, 2.5, [(.4, .22), (.7, .30), (1.0, .18), (1.1, .22)], "#7A4A2A", PLAIN, 9)
    g.fence(-5, 5, .1, .7, "#5C3A20", "#8A5A34", 0)


@asset(14, 11, kind="toko")
def losmen(g):
    g.box(0, 6, 0, 13.4, 9.6, 6.4, "#FFFFFF", WALL, "bt")
    g.hip(0, 6, 6.4, 13.4, 9.6, 2.8)
    for f in (0, 1):
        for i in range(5):
            x = -5.2 + 2.6 * i
            if f == 0 and i == 2:
                g.box(x, 1.17, .1, 2.2, .04, 2.5, "#FFE0A8", GLOW, "sb")
                continue
            g.window(x, .9 + 3.2 * f, 1.3, 1.5, 1.2, shutter=("#3F6B57", "#6B4226")[f])
            g.ac(x + .9, 1.2, 2.3 + 3.2 * f) if i % 2 else None
    g.box(0, .3, 2.9, 4.4, 2.2, .2, "#7E3A22", WOOD)
    for x in (-2, 2):
        g.lathe(x, -.6, [(0, .18), (2.9, .13)], WHITE, PLAIN, 8)
        g.pot(x * 1.4, .2, 0, 1.6)
    g.box(0, -.78, 3.1, 4.2, .1, .7, "#12305A")
    g.sign(0, -.85, 3.45, 4.1, .62, "losmen")
    g.box(6.0, .4, 3.4, .16, 1.0, 2.6, "#12305A")
    for k in (-1, 1):
        g.sign(6.0 + k * .09, .4, 4.7, .9, 2.5, "blade", 90 * k)


@asset(7, 7, kind="toko")
def warteg(g):
    g.box(0, 4, 0, 6.6, 6, 3.0, "#FFFFFF", WALL, "bt")
    g.gable(0, 3.6, 3.0, 6.6, 7.0, 1.5, over=.3)
    g.box(0, .97, .9, 5.8, .04, 1.9, "#FFE0A8", GLOW, "sb")
    for i in range(12):
        for j in range(2):
            g.lathe(-2.6 + .47 * i, .88, [(1.0 + .5 * j, .10), (1.06 + .5 * j, .17)], ("#C99A5A", "#B8322A", "#4F8A3A", "#E8A92C")[(i + j) % 4], PLAIN, 6)
    g.box(0, .80, .85, 6.0, .5, .06, "#8A5A34", WOOD)
    for z in (1.45,):
        g.box(0, .9, z, 6.0, .3, .03, "#C9D8E2", METAL)
    q = [(-3.0, .5, 2.1), (3.0, .5, 2.1), (3.0, .5, 2.75), (-3.0, .5, 2.75)]
    g.face(q, "#2F8F5A", CLOTH)
    g.sign(0, .47, 2.42, 5.8, .56, "warteg")
    g.box(0, .1, .42, 5.2, .32, .05, "#8A5A34", WOOD)
    for i, x in enumerate((-1.9, -.7, 1.3)):
        person(g, x, .1, CLOTHS[i], sit=True, face=1)
    clutter(g, 6.6, "closed")


@asset(9, 3, kind="landmark")
def monumen(g):
    """Five bronze figures on a stepped plinth."""
    for z, w in ((0, 9), (.35, 7.6), (.7, 6.2)):
        g.box(0, 0, z, w, w * .55, .35, "#8B8378", STONE)
    g.box(0, 0, 1.05, 5.0, 2.0, 1.3, "#6E6A64", STONE)
    for i in range(5):
        x = -1.8 + .9 * i
        person(g, x, 0, "#7A5A34", "#6A4C2A", "#8A6A40", hair="#5B4226", face=-1, z=2.35, arm=i % 2)
    g.rod((0, .1, 2.35), (.3, -.2, 5.4), .04, "#8A6A40", 5, METAL)
    g.face([(.3, -.2, 5.3), (1.6, -.1, 5.1), (1.5, -.1, 4.4), (.26, -.15, 4.6)], "#7A5A34", METAL)
    g.face([(.3, -.2, 5.3), (1.6, -.1, 5.1), (1.5, -.1, 4.4), (.26, -.15, 4.6)][::-1], "#7A5A34", METAL)
    for x in (-3.4, 3.4):
        g.box(x, -1.6, .35, .3, .3, .15, "#FFE7B8", GLOW)


@asset(kind="landmark")
def airmancur(g):
    g.lathe(0, 0, [(0, 4.6), (.7, 4.6), (.75, 4.8), (.8, 4.8), (.8, 4.3), (.45, 4.2)], "#B9B3A4", STONE, 20)
    g.face([(4.25 * math.cos(i * .314), 4.25 * math.sin(i * .314), .55) for i in range(20)], "#1D5A6A", WATER)
    g.lathe(0, 0, [(.5, .7), (1.4, .4), (1.6, 1.6), (1.75, 1.7), (1.75, 1.3), (1.6, .3), (2.4, .25), (2.5, .8), (2.6, .85), (2.6, .001)], "#D8D2C4", STONE, 12)
    for i in range(12):
        a = i * .5236
        P = lambda r, z: (r * math.cos(a), r * math.sin(a), z)
        g.path([P(3.8, .6), P(3.2, 1.5), P(2.6, 1.7), P(2.0, 1.3)], .03, "#CFEFFF", 3, GLOW)
    g.path([(0, 0, 2.6), (0, 0, 4.0)], .07, "#CFEFFF", 5, GLOW)


# ---------------------------------------------------------- across the street
@asset(kind="umbul")
def umbul(g):
    """Bunting, flags and bulbs strung across an alley (5 m)."""
    random.seed(2)
    for y, z in ((-1.1, 4.3), (0, 4.5), (1.1, 4.3)):
        n = 14
        P = [(-2.6 + 5.2 * i / n, y, z - .35 * math.sin(math.pi * i / n)) for i in range(n + 1)]
        g.path(P, .008, "#E6E6E0", 3)
        for i, (a, b) in enumerate(zip(P, P[1:])):
            c = ("#D63A2E", "#F6F3EA")[i % 2] if y else ("#E8A92C", "#2C6FC9", "#3E8E5A", "#C23A78")[i % 4]
            q = [a, b, ((a[0] + b[0]) / 2, y, a[2] - .34)]
            g.face(q, c, CLOTH)
            g.face(q[::-1], c, CLOTH)
    bulbs(g, (-2.6, .5, 4.0), (2.6, .5, 4.0), .3, 8)


@asset(kind="umbul")
def lampion(g):
    """Lantern string across a main street (15 m)."""
    n = 14
    P = [(-7.6 + 15.2 * i / n, 0, 6.6 - 1.0 * math.sin(math.pi * i / n)) for i in range(n + 1)]
    g.path(P, .014, "#17181A", 3)
    for i, p in enumerate(P[1:-1]):
        lantern(g, p[0], p[1], p[2] - .6, ("#E0322A", "#FFB43A", "#E0322A", "#F2EBDD")[i % 4], 1.15)
    for s in (-1, 1):
        g.lathe(s * 7.6, 0, [(0, .12), (6.8, .07)], "#1E5A3C", METAL, 6)
        g.ball(s * 7.6, 0, 6.9, .1, GOLD, METAL, 6, 4)


@asset(kind="umbul")
def spanduk(g):
    """Cloth banner across a road (9 m)."""
    for s in (-1, 1):
        g.rod((s * 5.4, 0, 0), (s * 5.4, 0, 6.6), .06, "#C9A050", 6, WOOD)
        g.path([(s * 5.4, 0, 6.3), (s * 4.0, 0, 6.1)], .01, "#E6E6E0", 3)
        g.path([(s * 5.4, 0, 5.2), (s * 4.0, 0, 5.15)], .01, "#E6E6E0", 3)
    q = [(-4.0, 0, 5.1), (4.0, 0, 5.1), (4.0, 0, 6.15), (-4.0, 0, 6.15)]
    g.face(q, "#F6F3EA", CLOTH)
    g.face(q[::-1], "#F6F3EA", CLOTH)
    for r in (0, 180):
        g.sign(0, -.02 if r == 0 else .02, 5.62, 7.9, 1.0, "spanduk", r)


# ---------------------------------------------------------------- clutter
@asset(kind="kaki")
def atm(g):
    g.box(0, 0, 0, 1.9, 1.7, .12, "#8B8378", STONE)
    g.box(0, .05, .12, 1.7, 1.5, 2.3, "#DFF1FF", GLOW, "tb")
    for x in (-.85, 0, .85):
        g.box(x, -.72, .12, .07, .07, 2.3, "#8B9097", METAL)
    g.box(0, .3, .12, .8, .5, 1.5, "#1F4E9A")
    g.box(0, 0, 2.42, 2.0, 1.8, .45, "#1F4E9A")
    g.sign(0, -.91, 2.64, 1.5, .38, "atm")


@asset(kind="kaki")
def gardu(g):
    g.box(0, 0, 0, 1.3, .7, .2, "#8B8378", STONE)
    g.box(0, 0, .2, 1.2, .6, 1.5, "#7E8A80", METAL)
    g.box(0, 0, 1.7, 1.3, .7, .06, "#5B636B", METAL)
    for x in (-.3, .3):
        g.box(x, -.31, .3, .52, .02, 1.3, "#6F7B71", SHUTTER)
    g.face([(-.12, -.33, 1.1), (.12, -.33, 1.1), (0, -.33, 1.32)], "#F2C230")


@asset(kind="kaki")
def sampah(g):
    random.seed(9)
    g.box(0, .1, 0, 1.6, .8, .9, "#3E6E3A", METAL, "t")
    for i in range(7):
        g.ball(random.uniform(-.8, .8), random.uniform(-.4, .2), .22 + (.7 if i < 3 else 0), random.uniform(.18, .28), random.choice(("#17181A", "#2A2D31", "#D8D2C4", "#3B4A6B")), PLAIN, 7, 5, .85)


@asset(kind="kaki")
def warungmeja(g):
    """Plastic table with four stools and guests."""
    g.lathe(0, 0, [(0, .22), (.05, .05), (.66, .05), (.7, .48), (.74, .48), (.74, .001)], "#E6E6E0", PLAIN, 10)
    for i, (x, y, f) in enumerate(((-.75, 0, 0), (.75, 0, 0), (0, -.75, 1), (0, .75, -1))):
        stool(g, x, y, ("#C8372D", "#2C6FC9")[i % 2])
        if i > 1:
            person(g, x, y, CLOTHS[i], sit=True, face=f)
    for x, y in ((-.15, .1), (.2, -.1), (.05, .22)):
        g.lathe(x, y, [(.74, .035), (.86, .045)], "#C99A5A", GLOW if x > .1 else METAL, 6)


@asset(kind="kaki")
def sate(g):
    """Satay cart with a charcoal grill."""
    g.box(0, 0, .5, 1.5, .7, .5, "#C8372D")
    g.box(0, 0, 1.0, 1.7, .85, .05, "#8A5A34", WOOD)
    g.box(.0, -.55, .85, 1.1, .28, .18, "#3B3E44", METAL)
    g.box(.0, -.55, 1.03, 1.0, .2, .02, "#FF6A1F", GLOW)
    for i in range(9):
        g.rod((-.42 + .105 * i, -.78, 1.08), (-.42 + .105 * i, -.42, 1.08), .016, "#6B3A1E", 4)
    for x in (-.7, .7):
        for y in (-.3, .3):
            g.rod((x, y, 1.0), (x, y, 2.0), .025, "#8A5A34", 4, WOOD)
        wheel_x(g, x * 1.1, 0, .3, .3, .05)
    g.gable(0, 0, 2.0, 1.6, .9, .35, "#7A3216", .15, along="x", t=WOOD)
    lantern(g, .6, -.5, 1.75, "#FFC873", .5)
    g.sign(0, -.36, .75, 1.4, .42, "sate")
    person(g, -.1, .75, "#F2EBDD", face=-1)


@asset(kind="kaki")
def martabak(g):
    g.box(0, 0, 0, 1.9, .9, .95, "#F2C230")
    g.box(0, 0, .95, 2.0, 1.0, .05, "#AEB4BA", METAL)
    g.lathe(-.5, -.1, [(1.0, .30), (1.08, .34), (1.08, .28)], "#2A2D31", METAL, 10)
    g.box(.45, .1, 1.0, .8, .5, .7, "#FFF0D0", GLOW, "tb")
    for x in (-.95, .95):
        g.rod((x, .4, .95), (x, .4, 2.4), .03, "#8B9097", 5, METAL)
        g.rod((x, -.45, .95), (x, -.45, 2.2), .03, "#8B9097", 5, METAL)
    q = [(-1.2, -.7, 2.15), (1.2, -.7, 2.15), (1.2, .6, 2.45), (-1.2, .6, 2.45)]
    g.face(q, "#C8372D", CLOTH)
    g.face(q[::-1], "#F2C230", CLOTH)
    g.box(0, -.45, 2.05, 1.8, .05, .05, "#FFF6DC", GLOW)
    g.sign(0, -.46, .5, 1.8, .62, "martabak")
    person(g, 0, .75, "#C8372D", face=-1)


@asset(kind="kaki")
def kios(g):
    """News and cigarette kiosk."""
    g.box(0, 0, 0, 1.8, 1.3, 1.0, "#2C6FC9", WALL)
    g.box(0, .1, 1.0, 1.8, 1.1, 1.3, "#FFE0A8", GLOW, "tb")
    for i in range(6):
        for j in range(3):
            g.box(-.72 + .29 * i, -.47, 1.08 + .36 * j, .22, .03, .28, CLOTHS[(i * 2 + j) % 8])
    g.box(0, 0, 2.3, 2.1, 1.7, .1, "#1F4E9A")
    g.box(0, -.84, 2.4, 2.0, .05, .4, "#1F4E9A")
    g.sign(0, -.875, 2.6, 1.9, .36, "kios")
    person(g, .2, -.1, "#3E8E5A", face=-1, z=.25)


@asset(kind="kaki")
def onthel(g):
    """Parked roadster bicycle."""
    for y in (-.52, .52):
        for i in range(12):
            a, b = i * .5236, (i + 1) * .5236
            g.rod((0, y + .33 * math.cos(a), .35 + .33 * math.sin(a)), (0, y + .33 * math.cos(b), .35 + .33 * math.sin(b)), .018, "#17181A", 4)
            if i % 2:
                g.rod((0, y, .35), (0, y + .32 * math.cos(a), .35 + .32 * math.sin(a)), .005, "#AEB4BA", 3, METAL)
    k = "#1E5A3C"
    for a, b in (((0, -.52, .35), (0, -.40, .92)), ((0, -.42, .85), (0, .12, .38)), ((0, -.42, .88), (0, .20, .88)), ((0, .20, .88), (0, .12, .38)), ((0, .12, .38), (0, .52, .35)), ((0, .20, .84), (0, .52, .35))):
        g.rod(a, b, .018, k, 5, METAL)
    g.box(0, .24, .95, .16, .26, .07, "#5C3A20")
    g.path([(-.28, -.22, 1.02), (-.2, -.42, 1.02), (.2, -.42, 1.02), (.28, -.22, 1.02)], .014, "#AEB4BA", 4, METAL)
    g.box(0, .55, .74, .16, .36, .03, "#17181A", METAL)
    g.ball(0, -.50, .84, .06, "#FFF0D0", METAL, 6, 4)


@asset(kind="kaki")
def jemuran(g):
    for x in (-1.3, 1.3):
        g.rod((x, 0, 0), (x, 0, 1.8), .03, "#C9A050", 5, WOOD)
    for z in (1.75, 1.3):
        g.rod((-1.3, 0, z), (1.3, 0, z), .01, "#E6E6E0", 3)
    for i in range(7):
        z, w, h = (1.75, 1.3)[i % 2], .32, .55
        x = -1.15 + .36 * i
        q = [(x, 0, z - h), (x + w, 0, z - h), (x + w, 0, z), (x, 0, z)]
        g.face(q, CLOTHS[i], CLOTH)
        g.face(q[::-1], CLOTHS[i], CLOTH)


@asset(kind="kaki")
def kucing(g):
    for x, c in ((0, "#D8842A"), (.55, "#2A2D31")):
        g.ball(x, 0, .13, .12, c, PLAIN, 7, 5, 1.15)
        g.ball(x, -.13, .27, .075, c, PLAIN, 7, 5)
        for s in (-1, 1):
            g.face([(x + s * .055, -.13, .32), (x + s * .02, -.13, .34), (x + s * .05, -.13, .40)][::s], c)
            g.ball(x + s * .03, -.2, .285, .012, "#C6F05A", GLOW, 4, 3)
        g.path([(x, .1, .08), (x + .14, .18, .05), (x + .2, .06, .06)], .022, c, 4)


@asset(kind="kaki")
def tiangbendera(g):
    g.box(0, 0, 0, .5, .5, .3, "#EFE6D2", STONE)
    g.rod((0, 0, .3), (0, 0, 5.6), .035, "#E6E6E0", 6, METAL)
    for z, c in ((5.1, "#D63A2E"), (4.65, "#F6F3EA")):
        q = [(0, 0, z), (.7, -.08, z - .03), (1.35, .05, z), (1.35, .05, z + .45), (.7, -.08, z + .42), (0, 0, z + .45)]
        g.face(q, c, CLOTH)
        g.face(q[::-1], c, CLOTH)


@asset(kind="kaki")
def papannama(g):
    """The much-photographed street-name sign."""
    for x in (-1.1, 1.1):
        g.lathe(x, 0, [(0, .10), (.3, .06), (2.6, .05), (2.7, .09), (2.8, .001)], "#1E5A3C", METAL, 7)
    g.box(0, 0, 1.7, 2.3, .08, .62, "#17603C")
    for z in (1.66, 2.32):
        g.box(0, 0, z, 2.3, .12, .05, GOLD, METAL)
    for r in (0, 180):
        g.sign(0, -.05 if r == 0 else .05, 2.01, 2.2, .56, "jalan", r)
    person(g, -.5, -.8, "#E8A92C", face=-1)
    person(g, .1, -.8, "#C23A78", face=-1, arm=1)


@asset(kind="pohon")
def bambu(g):
    random.seed(12)
    for i in range(16):
        a, r = random.uniform(0, 6.28), random.uniform(0, .7)
        x, y, h = r * math.cos(a), r * math.sin(a), random.uniform(5, 8)
        lx, ly = x * 1.6 + math.cos(a) * 1.4, y * 1.6 + math.sin(a) * 1.4
        P = [(x, y, 0), (x + (lx - x) * .15, y + (ly - y) * .15, h * .5), (lx, ly, h)]
        g.path(P, .05, "#8FA05A", 5)
        for k in range(5):
            z = h * (.55 + .1 * k)
            b = random.uniform(0, 6.28)
            f = .15 + .85 * (z / h - .5) / .5
            c = (x + (lx - x) * f, y + (ly - y) * f, z)
            q = [c, (c[0] + .7 * math.cos(b), c[1] + .7 * math.sin(b), z + .1), (c[0] + 1.1 * math.cos(b + .3), c[1] + 1.1 * math.sin(b + .3), z - .5)]
            g.face(q, "#5A8E36", LEAF)
            g.face(q[::-1], "#477D35", LEAF)


@asset(kind="pohon")
def kamboja(g):
    """Frangipani."""
    ends = []
    g.rod((0, 0, 0), (.1, 0, 1.3), .13, "#8E8272", 7, WOOD, .10)
    for a in (0.3, 2.2, 4.4):
        m = (.1 + .7 * math.cos(a), .7 * math.sin(a), 2.0)
        g.rod((.1, 0, 1.25), m, .08, "#8E8272", 6, WOOD, .06)
        for b in (-.5, .6):
            e = (m[0] + .7 * math.cos(a + b), m[1] + .7 * math.sin(a + b), 2.75)
            g.rod(m, e, .055, "#8E8272", 5, WOOD, .04)
            ends.append(e)
    for x, y, z in ends:
        for k in range(8):
            t = k * .785
            c, s = math.cos(t), math.sin(t)
            q = [(x, y, z), (x + c * .35 - s * .1, y + s * .35 + c * .1, z + .16), (x + c * .7, y + s * .7, z + .02), (x + c * .35 + s * .1, y + s * .35 - c * .1, z + .16)]
            g.face(q, "#4F8A3A", LEAF)
            g.face(q[::-1], "#3F7430", LEAF)
        for k in range(3):
            g.ball(x + .12 * math.cos(k * 2.1), y + .12 * math.sin(k * 2.1), z + .18, .06, "#FFF3D6", PLAIN, 5, 3)


@asset(kind="pohon", glow=1)
def pohonlampu(g):
    """Street tree wound with fairy lights."""
    C_raw = C.REG_RAW2["pohon0"]
    C_raw(g)
    for k in range(22):
        a = k * .9
        g.ball(-.02 + .19 * math.cos(a), .19 * math.sin(a), .3 + .11 * k, .03, "#FFDC9A", GLOW, 4, 3)
    random.seed(5)
    for k in range(34):
        a, b = random.uniform(0, 6.28), random.uniform(-.5, 1.2)
        r = 1.75
        g.ball(r * math.cos(b) * math.cos(a), r * math.cos(b) * math.sin(a), 4.4 + 1.3 * math.sin(b), .035, ("#FFDC9A", "#FFB43A")[k % 2], GLOW, 4, 3)


@asset(6, 5, kind="kaki")
def saung(g):
    """Rice-field shelter."""
    for x in (-1.6, 1.6):
        for y in (.6, 3.4):
            g.rod((x, y, 0), (x, y, 2.6), .06, "#C9A050", 5, WOOD)
    g.box(0, 2, .7, 3.6, 3.2, .08, "#C9A050", WOOD)
    g.hip(0, 2, 2.6, 3.6, 3.2, 1.2, "#8A7440", .4)
    g.ball(0, 2, 2.3, .08, "#FFD690", GLOW, 6, 4)


@asset(kind="padi")
def padi(g):
    """A patch of rice, 6 x 6 m."""
    random.seed(1)
    for i in range(12):
        for j in range(12):
            x, y = -2.75 + .5 * i + random.uniform(-.08, .08), -2.75 + .5 * j + random.uniform(-.08, .08)
            for a in (.4, 2.5):
                c, s = math.cos(a + i), math.sin(a + i)
                q = [(x - c * .12, y - s * .12, 0), (x + c * .12, y + s * .12, 0), (x + c * .22, y + s * .22, .55), (x - c * .22, y - s * .22, .55)]
                g.face(q, "#7C9A3A", LEAF)
                g.face(q[::-1], "#6A8A32", LEAF)


@asset(kind="jalan0")
def pejalan(g):
    """Walking figure; the shader swings limbs."""
    person(g, 0, 0, "#FFFFFF", "#2A3A55")


@asset(kind="jalan0")
def pejalan2(g):
    person(g, 0, 0, "#FFFFFF", "#5B3A28", hair="#7A4FA0")
    g.lathe(0, 0, [(1.10, .22), (1.25, .20), (1.35, .17)], "#7A4FA0", CLOTH, 8)
    g.box(.26, .02, .72, .10, .24, .24, "#8A3A2A")
