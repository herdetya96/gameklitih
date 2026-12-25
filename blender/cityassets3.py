"""Street food and street life, close-up versions. Same names as the first
drafts in cityassets*.py, so they replace them; front is -Y."""
import math
import random
import sys

K = sys.modules.get("cityassets") or sys.modules["__main__"]
CLOTH, GLOW, METAL, PLAIN, WOOD, asset, person, spoked = K.CLOTH, K.GLOW, K.METAL, K.PLAIN, K.WOOD, K.asset, K.person, K.spoked

C, S = math.cos, math.sin


# ------------------------------------------------------------------ tableware
def glass(g, x, y, z, tea="#8A3E12"):
    g.lathe(x, y, [(z, .001), (z, .026), (z + .085, .032)], tea, METAL, 7)
    g.lathe(x, y, [(z + .085, .032), (z + .112, .034)], "#C9D6DA", METAL, 7)


def plate(g, x, y, z, food=None, r=.095):
    g.lathe(x, y, [(z, .05), (z + .012, r), (z + .016, r - .008), (z + .008, .05), (z + .008, .001)], "#E9E6DC", METAL, 10)
    for i in range(3 if food else 0):
        a = i * 2.1 + x * 9
        g.ball(x + .03 * C(a), y + .03 * S(a), z + .022, random.uniform(.022, .032), random.choice(food), PLAIN, 6, 4, .7)


def bowl(g, x, y, z, soup="#B8743A"):
    g.lathe(x, y, [(z, .04), (z + .02, .055), (z + .075, .088), (z + .072, .080)], "#E9E6DC", METAL, 10)
    g.lathe(x, y, [(z + .062, .078), (z + .062, .001)], soup, PLAIN, 10)
    for i in range(3):
        g.ball(x + .035 * C(i * 2.1), y + .035 * S(i * 2.1), z + .064, .021, "#8A6A52", PLAIN, 6, 4)


def bottle(g, x, y, z, col, cap="#C8202A", h=.22, r=.03):
    g.lathe(x, y, [(z, r), (z + h * .6, r), (z + h * .8, r * .4), (z + h * .92, r * .4)], col, METAL, 7)
    g.lathe(x, y, [(z + h * .92, r * .45), (z + h, r * .45), (z + h, .001)], cap, PLAIN, 7)
    g.lathe(x, y, [(z + h * .2, r * 1.04), (z + h * .5, r * 1.04)], "#F2EBDD", PLAIN, 7)


def jar(g, x, y, z, fill, r=.085, h=.24, lid="#C8202A"):
    g.lathe(x, y, [(z, r * .92), (z + .02, r), (z + h * .85, r)], fill, METAL, 9)
    g.lathe(x, y, [(z + h * .85, r * 1.05), (z + h, r * 1.05), (z + h, .001)], lid, PLAIN, 9)


def kettle(g, x, y, z, s=1.0, a=.6):
    g.lathe(x, y, [(z, .11 * s), (z + .03 * s, .145 * s), (z + .10 * s, .15 * s), (z + .19 * s, .10 * s), (z + .21 * s, .055 * s), (z + .24 * s, .05 * s), (z + .255 * s, .001)], "#A9AEB2", METAL, 12)
    g.ball(x, y, z + .265 * s, .016 * s, "#17181A", PLAIN, 6, 4)
    dx, dy = C(a), S(a)
    g.path([(x + dx * .13 * s, y + dy * .13 * s, z + .08 * s), (x + dx * .20 * s, y + dy * .20 * s, z + .15 * s), (x + dx * .25 * s, y + dy * .25 * s, z + .22 * s)], .018 * s, "#A9AEB2", 6, METAL)
    P = [(x + dy * .13 * s * C(t), y - dx * .13 * s * C(t), z + .17 * s + .17 * s * S(t)) for t in (0, .5, 1.05, 1.57, 2.1, 2.64, 3.14)]
    g.path(P, .008 * s, "#5A5F64", 5, METAL)


def sachets(g, x0, x1, y, z, rows=2):
    n = int((x1 - x0) / .085)
    g.rod((x0, y, z + .01), (x1, y, z + .01), .004, "#5A5F64", 3, METAL)
    for i in range(n):
        c = random.choice(["#C8202A", "#E8B21E", "#1E5FB4", "#1F8A4A", "#E8E4D8", "#D9601A", "#7A2E8E", "#5A2A12"])
        for r in range(rows):
            g.box(x0 + .045 + i * .085, y, z - .115 * (r + 1), .068, .010, .10, c, PLAIN)
            g.box(x0 + .045 + i * .085, y - .007, z - .115 * (r + 1) + .035, .046, .004, .03, "#F2EBDD", PLAIN, "s")


def bulb(g, x, y, z, drop=.18):
    g.rod((x, y, z), (x, y, z + drop), .005, "#17181A", 3)
    g.lathe(x, y, [(z - .02, .035), (z + .03, .02), (z + .04, .001)], "#2A2D31", PLAIN, 7)
    g.ball(x, y, z - .055, .045, "#FFE7B4", GLOW, 8, 6)


def stool(g, x, y, c, h=.42):
    g.frustum(x, y, 0, .30, .30, .25, .25, h, c, PLAIN)
    g.box(x, y, h, .28, .28, .025, c)
    for s in (-1, 1):
        g.box(x + s * .143, y, .08, .01, .13, h * .45, "#17181A", PLAIN)


def bucket(g, x, y, c, water=True):
    g.lathe(x, y, [(0, .12), (.24, .16), (.25, .172), (.24, .15)], c, PLAIN, 10)
    if water:
        g.lathe(x, y, [(.19, .148), (.19, .001)], "#5E7A86", METAL, 10)


def gas(g, x, y):
    g.lathe(x, y, [(0, .13), (.05, .15), (.28, .15), (.36, .08), (.38, .05)], "#3E9A52", PLAIN, 10)
    g.lathe(x, y, [(.38, .09), (.46, .09)], "#3E9A52", PLAIN, 8)
    g.path([(x, y, .43), (x + .1, y, .6), (x + .05, y, .85)], .010, "#17181A", 5)


def awning(g, x0, x1, y0, z0, y1, z1, c, c2, drop=.16, sag=.05, n=8, stripes=True):
    """Tarpaulin with sag between poles and a scalloped hem."""
    for i in range(n):
        a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
        k = lambda t: -sag * 4 * t * (1 - t)
        ka, kb = k(i / n), k((i + 1) / n)
        ym, zm = (y0 + y1) / 2, (z0 + z1) / 2
        col = c2 if stripes and i % 2 else c
        for (ya, za, yb, zb, fa, fb) in ((y0, z0, ym, zm, .3, 1), (ym, zm, y1, z1, 1, .3)):
            q = [(a, ya, za + ka * fa), (b, ya, za + kb * fa), (b, yb, zb + kb * fb), (a, yb, zb + ka * fb)]
            g.face(q, col, CLOTH, smooth=False)
            g.face(q[::-1], col, CLOTH)
        q = [(a, y0, z0 + ka * .3 - drop * .72), ((a + b) / 2, y0 - .01, z0 + (ka + kb) * .15 - drop), (b, y0, z0 + kb * .3 - drop * .72), (b, y0, z0 + kb * .3), (a, y0, z0 + ka * .3)]
        g.face(q, col, CLOTH)
        g.face(q[::-1], col, CLOTH)


def planks(g, x, y, z, w, d, h, col, n=6, axis="x"):
    """Boarded side: planks with gaps, frame on the edges."""
    for i in range(n):
        if axis == "x":
            g.box(x - w / 2 + w * (i + .5) / n, y, z, w / n - .012, d, h, col, WOOD)
        else:
            g.box(x, y, z + h * i / n, w, d, h / n - .012, col, WOOD)


# ------------------------------------------------------------------ stalls
@asset(kind="kaki")
def angkringan(g):
    w, w2, t, t2 = "#6B3A1C", "#8A4F28", "#C8541A", "#A8420F"
    g.box(0, 0, .34, 1.86, .76, .05, w, WOOD)
    for s in (-1, 1):
        planks(g, 0, s * .385, .39, 1.86, .025, .50, w2, 11)
        planks(g, s * .93, 0, .39, .025, .74, .50, w2, 5, "y") if False else g.box(s * .93, 0, .39, .025, .74, .50, w2, WOOD)
        g.box(0, s * .40, .84, 1.92, .03, .05, w, WOOD)
        g.box(0, s * .40, .36, 1.92, .03, .05, w, WOOD)
    g.box(0, 0, .89, 2.24, 1.12, .035, "#9A5C30", WOOD)
    for s in (-1, 1):
        g.box(0, s * .56, .87, 2.28, .03, .075, w, WOOD)
        g.box(s * 1.12, 0, .87, .03, 1.12, .075, w, WOOD)
        for sy in (-1, 1):
            g.rod((s * .95, sy * .46, 0), (s * .95, sy * .46, 2.05), .028, w, 7, WOOD)
            g.rod((s * .95, sy * .46, 1.72), (s * .62, sy * .46, 2.02), .014, w, 5, WOOD)
    spoked(g, -1.02, 0, .30, True, .045)
    g.rod((1.12, -.3, .80), (1.62, -.3, .86), .022, w, 6, WOOD)
    g.rod((1.12, .3, .80), (1.62, .3, .86), .022, w, 6, WOOD)
    # tarpaulin: two slopes with printed hem
    awning(g, -1.42, 1.42, -1.38, 1.80, 0, 2.30, t, t2, .20)
    awning(g, -1.42, 1.42, 1.38, 1.80, 0, 2.30, t2, t, .20)
    for x in (-1.4, 0, 1.4):
        for s in (-1, 1):
            g.rod((x, s * 1.36, 1.80), (x, 0, 2.30), .014, "#A8823C", 5, WOOD)
    for s in (-1, 1):
        for x in (-1.38, 1.38):
            g.rod((x, s * 1.34, 0), (x, s * 1.34, 1.82), .016, "#A8823C", 6, WOOD)
        g.box(0, s * 1.395, 1.50, 1.7, .012, .26, "#E9E2CE", CLOTH)
        g.sign(0, s * 1.405, 1.63, 1.62, .22, "angkringan", 0 if s < 0 else 180)
        # benches
        for k in range(3):
            g.box(0, s * 1.12 + (k - 1) * .10, .42, 2.05, .085, .032, w2, WOOD)
        for x in (-.86, .86):
            g.box(x, s * 1.12, 0, .05, .26, .42, w, WOOD)
        g.box(0, s * 1.12, .16, 1.7, .03, .05, w, WOOD)
    # brazier with three kettles
    g.box(-.68, .12, .925, .86, .36, .10, "#3A2A20", PLAIN)
    g.box(-.68, .12, 1.026, .80, .30, .004, "#FF5A18", GLOW, "nsewb")
    for i in range(3):
        kettle(g, -.96 + .28 * i, .12, 1.03, .86, -1.2 + i * .25)
    # food: banana-leaf rice, skewers, fritters, crackers
    for i in range(4):
        for j in range(3):
            x, y = .02 + .105 * i, -.40 + .115 * j
            g.frustum(x, y, .925, .085, .095, .03, .05, .05 + .014 * ((i + j) % 2), "#5E7A34" if (i * j) % 3 else "#C9B07A", PLAIN)
            g.box(x, y, .945, .09, .014, .032, "#E9E2CE")
    g.box(.72, -.30, .925, .46, .34, .012, "#A9AEB2", METAL)
    for i in range(9):
        x = .53 + .046 * i
        g.rod((x, -.46, .95), (x, -.16, .965), .004, "#D8B47A", 3)
        for k in range(3):
            g.ball(x, -.30 + .045 * k, .962, .020, ("#8A4A22", "#C98A4A", "#6B2E16")[i // 3], PLAIN, 6, 4)
    g.box(.72, .12, .925, .46, .34, .012, "#A9AEB2", METAL)
    for i in range(12):
        g.box(.54 + .075 * (i % 6), .03 + .13 * (i // 6), .94, .06, .10, .03, random.choice(("#C98A3A", "#D8A04A", "#B8742E")), PLAIN)
    for i in range(2):
        jar(g, .20 + .20 * i, .34, .925, ("#E8D8A8", "#C98A3A")[i], .078, .23)
    for x, y in ((-.30, -.36), (-.50, -.42), (-.84, -.36), (-.18, .42), (.60, .46)):
        glass(g, x, y, .925, random.choice(("#8A3E12", "#3A1A0C", "#C98A3A")))
    plate(g, -.66, -.38, .925, ("#C98A3A", "#5E7A34"))
    bottle(g, -.10, .14, .925, "#2A120A", h=.20)
    bottle(g, -.02, .14, .925, "#B8201A", "#1F8A4A", h=.20)
    sachets(g, -.9, .9, -.46, 1.70)
    bulb(g, -.35, 0, 1.92, .30)
    bulb(g, .45, 0, 1.92, .30)
    bucket(g, 1.34, .34, "#2C5FA8")
    for i in range(3):
        g.box(1.34, -.40, .02 + .13 * i, .34, .30, .12, ("#4A6B8A", "#8A4A3A", "#5A7A4A")[i])
    for x, y, c in ((-.6, -1.12, "#2C6FC9"), (.5, -1.12, "#7A4FA0"), (.1, 1.12, "#3E8E5A")):
        person(g, x, y, c, sit=True, face=1 if y < 0 else -1)
    person(g, .15, .68, "#F2EBDD", face=-1)


@asset(kind="kaki")
def gerobak(g):
    """Noodle and meatball cart: glass case, stock pot, bowls, sauces, stools."""
    b, d, al = "#2B5C9C", "#1D3F6E", "#A9AEB2"
    g.box(0, 0, .42, 1.70, .74, .04, d)
    for s in (-1, 1):
        g.box(0, s * .36, .46, 1.70, .022, .72, b)
        g.box(0, s * .374, .46, 1.72, .012, .045, "#E8B21E")
        g.box(0, s * .374, 1.125, 1.72, .012, .045, "#E8B21E")
        for x in (-.83, .83):
            g.box(x, s * .374, .46, .045, .014, .72, "#E8B21E")
        g.box(s * .84, 0, .46, .022, .74, .72, b)
        g.sign(0, s * .386, .82, 1.50, .50, "bakso", 0 if s < 0 else 180)
        spoked(g, s * .90, .05, .34, False, .05)
        g.rod((-.85, s * .28, .98), (-1.42, s * .28, 1.04), .020, al, 7, METAL)
    g.rod((-1.42, -.28, 1.04), (-1.42, .28, 1.04), .022, "#17181A", 7)
    g.rod((.62, 0, .42), (.62, 0, 0), .025, al, 6, METAL)
    g.box(0, 0, 1.18, 1.82, .86, .035, al, METAL)
    # glass case: frame, shelf, stock inside, lamp behind
    x0, x1 = -.12, .84
    for x in (x0, x1):
        for y in (-.32, .30):
            g.box(x, y, 1.215, .028, .028, .62, al, METAL)
    for z in (1.215, 1.52, 1.81):
        for y in (-.32, .30):
            g.box((x0 + x1) / 2, y, z, x1 - x0, .028, .028, al, METAL)
        g.box((x0 + x1) / 2, 0, z, x1 - x0, .60, .010, "#C9D2D6", METAL)
    g.box((x0 + x1) / 2, .285, 1.24, x1 - x0 - .05, .012, .55, "#E8DCC0")
    g.rod((x0 + .08, .0, 1.79), (x1 - .08, .0, 1.79), .014, "#FFF3D6", 6, GLOW)
    for i in range(9):
        for j in range(3):
            g.ball(x0 + .10 + .058 * i, -.22 + .062 * j, 1.262, .031, random.choice(("#8A7462", "#9A8470", "#7A6654")), PLAIN, 7, 5)
    for i in range(5):
        g.ball(x1 - .32 + .066 * i, -.12, 1.255, .045, "#E0C070", CLOTH, 7, 5, .7)
        g.ball(x1 - .32 + .066 * i, -.02, 1.255, .045, "#D8B45E", CLOTH, 7, 5, .7)
    for i in range(6):
        g.frustum(x0 + .10 + .075 * i, -.14, 1.532, .06, .07, .02, .05, .05, "#D8A04A")
    for i in range(3):
        g.lathe(x1 - .30 + .11 * i, -.08, [(1.532, .045), (1.60, .05), (1.62, .012)], ("#3E7A2E", "#5E9A3E", "#C8202A")[i], PLAIN, 7)
    # pot with ladle, steam source at 1.3
    g.lathe(-.52, .02, [(1.215, .21), (1.50, .215), (1.51, .235), (1.52, .20), (1.47, .20), (1.47, .001)], al, METAL, 14)
    g.lathe(-.52, .02, [(1.475, .195), (1.475, .001)], "#B8843A", PLAIN, 12)
    for a in (0, 3.14):
        g.path([(-.52 + .22 * C(a), .02 - .05, 1.44), (-.52 + .27 * C(a), .02, 1.44), (-.52 + .22 * C(a), .07, 1.44)], .010, "#17181A", 5)
    g.rod((-.44, -.02, 1.47), (-.30, -.16, 1.74), .008, al, 5, METAL)
    for i in range(5):
        bowl(g, -.24, -.30, 1.215 + .026 * i) if i == 4 else g.lathe(-.24, -.30, [(1.215 + .026 * i, .045), (1.235 + .026 * i, .085)], "#E9E6DC", METAL, 9)
    for i, (c, k) in enumerate((("#2A120A", "#C8202A"), ("#B8201A", "#1F8A4A"), ("#C98A3A", "#C8202A"), ("#E9E6DC", "#1E5FB4"))):
        bottle(g, -.86 + .075 * i, -.33, 1.215, c, k, .20, .028)
    # canopy
    for x in (-.86, .86):
        for y in (-.36, .36):
            g.rod((x, y, 1.215), (x, y, 2.06), .016, al, 6, METAL)
    awning(g, -1.05, 1.05, -.70, 1.98, .50, 2.20, "#B5281E", "#E4DCC8", .15, .03)
    g.sign(0, -.715, 2.03, 1.3, .17, "bakso")
    sachets(g, -.84, -.16, -.38, 1.98, 1)
    bulb(g, -.5, 0, 1.92, .16)
    gas(g, .30, .58)
    bucket(g, -.35, .60, "#C8372D")
    for x, y, c in ((.45, -1.05, "#B5281E"), (.95, -.95, "#2B5C9C"), (-.15, -1.10, "#2B5C9C")):
        stool(g, x, y, c, .40)
    person(g, -.55, .78, "#3E8E5A", face=-1)


@asset(kind="kaki")
def sate(g):
    r, w, al = "#8E2A1E", "#7A4722", "#A9AEB2"
    for s in (-1, 1):
        planks(g, 0, s * .34, .48, 1.5, .022, .50, r, 10)
        g.box(s * .75, 0, .48, .022, .70, .50, r, WOOD)
        g.box(0, s * .355, .96, 1.54, .02, .05, "#E8B21E")
        spoked(g, s * .82, .05, .32, True, .05)
        for sy in (-1, 1):
            g.rod((s * .70, sy * .31, .98), (s * .70, sy * .31, 2.02), .022, w, 6, WOOD)
        g.rod((s * .3, .36, .92), (s * .3, 1.0, .98), .02, w, 6, WOOD)
    g.box(0, 0, .46, 1.5, .70, .03, w, WOOD)
    g.box(0, 0, 1.0, 1.72, .88, .035, "#9A5C30", WOOD)
    # charcoal trough on legs, coals, skewers mid-turn
    for s in (-1, 1):
        g.box(0, -.62 + s * .12, .90, 1.24, .012, .16, "#3B3E44", METAL)
        g.box(s * .62, -.62, .90, .012, .25, .16, "#3B3E44", METAL)
        for y in (-.70, -.54):
            g.rod((s * .56, y, 0), (s * .56, y, .90), .012, "#3B3E44", 5, METAL)
    g.box(0, -.62, .90, 1.24, .25, .012, "#2A2C30", METAL)
    for i in range(34):
        g.box(-.57 + .036 * i, -.62 + random.uniform(-.09, .09), .912, .035, .04, random.uniform(.03, .055), random.choice(("#FF6A1F", "#FF4A12", "#3A2420", "#2A1C18")), GLOW if i % 3 else PLAIN)
    for i in range(18):
        x = -.54 + .063 * i
        g.rod((x, -.86, 1.075), (x, -.42, 1.065), .0035, "#D8B47A", 3)
        for k in range(4):
            g.ball(x, -.69 + .036 * k, 1.072, .017, random.choice(("#6B3216", "#8A4522", "#A85C2C")), PLAIN, 6, 4, .8)
    g.box(.42, -.45, 1.10, .20, .26, .008, "#C9A050", WOOD)  # fan
    g.rod((.42, -.33, 1.104), (.42, -.18, 1.12), .010, w, 5, WOOD)
    # worktop
    plate(g, -.62, -.18, 1.035, ("#6B3216", "#8A4522"), .11)
    plate(g, -.36, -.22, 1.035, ("#E9E2CE", "#D8CBA0"), .11)
    g.lathe(-.05, -.10, [(1.035, .10), (1.12, .15), (1.115, .13), (1.10, .001)], "#8A4A1C", PLAIN, 10)
    for i in range(4):
        for j in range(2):
            g.rod((.18 + .10 * j, -.02 + .085 * i, 1.06), (.36 + .10 * j, -.02 + .085 * i, 1.06), .032, "#5E7A34", 7)
    for i, (c, k) in enumerate((("#2A120A", "#C8202A"), ("#2A120A", "#C8202A"), ("#B8201A", "#1F8A4A"))):
        bottle(g, .64, -.24 + .10 * i, 1.035, c, k)
    jar(g, -.62, .22, 1.035, "#E8D8A8")
    jar(g, -.40, .24, 1.035, "#B8743A")
    g.gable(0, 0, 2.02, 1.72, .98, .34, "#6B3216", .15, along="x", t=WOOD)
    g.box(0, -.60, 1.86, 1.7, .012, .24, "#8E2A1E", CLOTH)
    g.sign(0, -.612, 1.98, 1.5, .20, "sate")
    g.sign(0, -.358, .73, 1.3, .38, "sate")
    bulb(g, -.35, -.1, 1.88, .18)
    bulb(g, .40, -.1, 1.88, .18)
    g.box(-1.05, .45, 0, .38, .30, .36, "#4A3426", WOOD)
    for i in range(7):
        g.ball(-1.05 + .05 * (i % 3) - .05, .40 + .05 * (i // 3), .38, .04, "#1C1816", PLAIN, 6, 4)
    stool(g, .85, -1.25, "#2B5C9C", .40)
    stool(g, .30, -1.40, "#B5281E", .40)
    person(g, -.1, .75, "#F2EBDD", face=-1)


@asset(kind="kaki")
def martabak(g):
    y, r, al = "#D9A81E", "#B5281E", "#A9AEB2"
    g.box(0, 0, .06, 1.9, .86, .86, y)
    g.box(0, 0, 0, 1.8, .76, .06, "#2A2D31")
    for k in range(6):
        g.box(-.79 + .316 * k, -.436, .08, .15, .008, .82, r)
    g.box(0, -.44, .84, 1.94, .02, .07, r)
    g.box(0, 0, .92, 2.02, 1.0, .035, al, METAL)
    # griddle with one folded, one round pan of terang bulan
    g.lathe(-.58, -.12, [(.955, .27), (.985, .33), (1.0, .335), (.985, .30), (.975, .001)], "#26282C", METAL, 16)
    g.frustum(-.58, -.12, .985, .26, .24, .23, .21, .045, "#C98A3A")
    for i in range(4):
        g.box(-.67 + .06 * i, -.12, 1.03, .012, .20, .004, "#7A4418")
    g.lathe(.02, -.14, [(.955, .19), (1.03, .22), (1.035, .205), (1.0, .20)], "#26282C", METAL, 14)
    g.lathe(.02, -.14, [(1.01, .198), (1.02, .195), (1.02, .001)], "#E0B04A", PLAIN, 14)
    for i in range(16):
        a = i * 2.4
        g.box(.02 + .16 * (i / 16) ** .5 * C(a), -.14 + .16 * (i / 16) ** .5 * S(a), 1.02, .018, .012, .010, ("#4A2412", "#C9A25A", "#F2EBDD")[i % 3])
    # topping case, lit from its own tube
    for x in (.36, .92):
        for yy in (-.22, .28):
            g.box(x, yy, .955, .022, .022, .56, al, METAL)
    for z in (.955, 1.24, 1.50):
        g.box(.64, .03, z, .58, .52, .010, "#C9D2D6", METAL)
    g.rod((.42, .03, 1.48), (.86, .03, 1.48), .013, "#FFF3D6", 6, GLOW)
    for i in range(4):
        for j in range(2):
            jar(g, .43 + .135 * i, -.10 + .20 * j, .965, random.choice(("#4A2412", "#C9A25A", "#E8D890", "#8E2A1E", "#E9E2CE")), .055, .17, random.choice((r, "#1F8A4A", "#1E5FB4")))
    for i in range(6):
        g.ball(.44 + .075 * i, -.02, 1.285, .040, "#D8B48A", PLAIN, 7, 5, 1.2)
    for i in range(3):
        g.box(.46 + .16 * i, .16, 1.25, .13, .16, .09, ("#E8D23E", "#C8202A", "#E9E2CE")[i])
    for i in range(5):
        g.box(-.10, .30, .955 + .038 * i, .24, .24, .036, "#E9E2CE")
    bottle(g, -.86, .28, .955, "#D8B25A", "#C8202A", .28, .042)
    g.rod((-.40, -.30, .985), (-.16, -.40, 1.0), .010, al, 5, METAL)
    for x in (-.95, .95):
        g.rod((x, .42, .955), (x, .42, 2.42), .022, al, 6, METAL)
        g.rod((x, -.46, .955), (x, -.46, 2.20), .022, al, 6, METAL)
    awning(g, -1.22, 1.22, -.78, 2.12, .60, 2.44, r, y, .18, .05, 10)
    g.rod((-.85, -.46, 2.02), (.85, -.46, 2.02), .018, "#FFF6DC", 6, GLOW)
    g.sign(0, -.45, .48, 1.8, .60, "martabak")
    g.sign(0, -.80, 2.04, 1.7, .18, "martabak")
    gas(g, -.70, .62)
    for x, c in ((-.6, "#2B5C9C"), (.1, r), (.8, "#2B5C9C")):
        stool(g, x, -1.15, c, .42)
    person(g, 0, .75, "#C8372D", face=-1)


@asset(kind="kaki")
def kios(g):
    """Cigarette, phone credit and magazine kiosk."""
    b, d = "#25548F", "#173A66"
    g.box(0, 0, .04, 1.8, 1.3, .92, b)
    g.box(0, 0, 0, 1.74, 1.24, .05, "#17181A")
    for i in range(7):
        g.box(-.78 + .26 * i, -.656, .06, .02, .012, .88, d)
    g.box(0, -.05, .96, 1.92, 1.42, .04, "#A9AEB2", METAL)
    g.box(0, .60, 1.0, 1.76, .06, 1.34, "#C9BFA4")
    for s in (-1, 1):
        g.box(s * .87, .05, 1.0, .06, 1.12, 1.34, b)
    # stock on the back wall
    for z in (1.12, 1.38, 1.64, 1.90):
        g.box(0, .48, z, 1.66, .20, .018, "#8A5A34", WOOD)
        x = -.78
        while x < .76:
            c = random.choice(("#C8202A", "#E9E6DC", "#1F8A4A", "#D9A81E", "#1E3F7A", "#17181A", "#8A2E5A"))
            for i in range(random.randint(2, 4)):
                if x > .76:
                    break
                g.box(x, .42, z + .018, .058, .05, .095, c)
                g.box(x, .393, z + .058, .050, .006, .022, "#E9E2CE", PLAIN, "s")
                x += .066
            x += .03
    # counter: glass display, sweets, lighter board
    for x in (-.80, -.05):
        for y in (-.70, -.40):
            g.box(x, y, 1.0, .020, .020, .26, "#A9AEB2", METAL)
    g.box(-.425, -.55, 1.26, .78, .33, .012, "#C9D2D6", METAL)
    for i in range(16):
        g.box(-.75 + .085 * (i % 8), -.62 + .13 * (i // 8), 1.0, .068, .10, random.choice((.05, .09, .13)), random.choice(("#C8202A", "#E8B21E", "#1E5FB4", "#1F8A4A", "#D9601A")))
    for i in range(5):
        jar(g, .10 + .165 * i, -.56, 1.0, random.choice(("#D9601A", "#C8202A", "#5E9A3E", "#E8D23E", "#8A2E8A")), .070, .22, "#C8202A")
    for i in range(6):
        g.box(-.66 + .265 * i, -.72 + .012, 1.62, .20, .012, .27, random.choice(("#8E2A1E", "#25548F", "#D9A81E", "#3E7A4A", "#E9E2CE", "#6B2E6E")))
        g.box(-.66 + .265 * i, -.722, 1.80, .17, .006, .055, "#E9E2CE")
        g.box(-.66 + .265 * i, -.722, 1.66, .13, .006, .10, random.choice(("#C98A5A", "#5A7A9A", "#8A5A3A")))
    g.rod((-.88, -.70, 1.90), (.88, -.70, 1.90), .008, "#A9AEB2", 4, METAL)
    sachets(g, -.86, .86, -.66, 2.26, 3)
    g.rod((-.60, -.1, 2.24), (.60, -.1, 2.24), .018, "#F4F8FF", 6, GLOW)
    g.box(0, -.05, 2.34, 2.12, 1.66, .07, d)
    g.box(0, -.86, 2.41, 2.04, .05, .40, d)
    g.sign(0, -.89, 2.61, 1.94, .36, "kios")
    g.sign(0, -.664, .50, 1.5, .5, "kios")
    awning(g, -1.02, 1.02, -1.35, 2.10, -.86, 2.36, "#25548F", "#E4DCC8", .14, .02)
    stool(g, -.70, -1.15, "#B5281E", .40)
    person(g, .1, .05, "#3E8E5A", face=-1, z=.12)


@asset(kind="kaki")
def lesehan(g):
    """Pecel lele tent: painted cloth, mats, low tables laid for supper, kitchen at the end."""
    al, w = "#8B9097", "#7A4722"
    for i in range(9):
        g.box(-2.4 + .6 * i, 0, .0, .585, 3.3, .018, ("#A8322A", "#C9A25A", "#3E6A4A")[i % 3], CLOTH)
        for k in range(5):
            g.box(-2.4 + .6 * i, -1.3 + .65 * k, .018, .30, .10, .003, ("#C9A25A", "#8E2A1E", "#E4DCC8")[i % 3], CLOTH)
    for sx in (-1, 1):
        for sy in (-1, 1):
            g.rod((sx * 2.8, sy * 1.7, 0), (sx * 2.8, sy * 1.7, 2.3), .028, al, 7, METAL)
            g.rod((sx * 2.8, sy * 1.7, 2.2), (sx * 3.3, sy * 2.2, 0), .005, "#E4DCC8", 3)
        g.rod((sx * 2.8, -1.7, 2.3), (sx * 2.8, 1.7, 2.3), .02, al, 5, METAL)
    awning(g, -3.05, 3.05, -1.95, 2.24, 0, 2.78, "#2B5C9C", "#234E86", .18, .10, 14)
    awning(g, -3.05, 3.05, 1.95, 2.24, 0, 2.78, "#234E86", "#2B5C9C", .18, .10, 14)
    for y, k in ((-1.8, -1), (1.8, 1)):
        n = 12
        for i in range(n):  # hanging cloth with folds
            a, b = -2.8 + 5.6 * i / n, -2.8 + 5.6 * (i + 1) / n
            q = [(a, y + .03 * (i % 2), .95), (b, y + .03 * ((i + 1) % 2), .95), (b, y, 1.98), (a, y, 1.98)]
            g.face(q, "#E4DCC0", CLOTH)
            g.face(q[::-1], "#D2C8A6", CLOTH)
        g.rod((-2.8, y, 1.98), (2.8, y, 1.98), .012, al, 5, METAL)
        g.sign(0, y + k * .045, 1.45, 5.4, .96, "lele", 0 if k < 0 else 180)
    for x in (-1.0, .55, 2.0):
        for k in range(4):
            g.box(x - .42 + .28 * k, .3, .29, .265, .72, .028, w, WOOD)
        for sx in (-1, 1):
            for sy in (-1, 1):
                g.box(x + sx * .48, .3 + sy * .30, .018, .05, .05, .275, w, WOOD)
        plate(g, x - .30, .10, .318, ("#8A4A1C", "#C98A3A"), .11)
        plate(g, x + .26, .08, .318, ("#8A4A1C", "#5E9A3E"), .11)
        plate(g, x - .05, .50, .318, ("#E9E2CE", "#E4DCC8"), .11)
        for dx, dy in ((-.12, .16), (.42, .26), (-.44, .42)):
            glass(g, x + dx, dy + .05, .318, random.choice(("#8A3E12", "#D9A03A")))
        g.lathe(x + .08, .28, [(.318, .035), (.35, .055), (.345, .045)], "#5A4A42", PLAIN, 8)
        g.lathe(x + .08, .28, [(.340, .044), (.340, .001)], "#B8281A", PLAIN, 8)
        jar(g, x + .24, .52, .318, "#E8D8A8", .06, .16)
        g.box(x - .22, .32, .318, .11, .09, .07, "#E9E6DC")
    # kitchen corner
    g.box(-2.25, -1.15, 0, 1.0, .62, .80, al, METAL)
    g.box(-2.25, -1.15, .80, 1.06, .68, .03, "#C9D2D6", METAL)
    g.lathe(-2.45, -1.15, [(.86, .10), (.92, .23), (1.0, .30), (1.0, .285), (.93, .20)], "#26282C", METAL, 14)
    g.lathe(-2.45, -1.15, [(.955, .235), (.955, .001)], "#8A5A1E", METAL, 12)
    for i in range(4):
        g.ball(-2.53 + .06 * i, -1.18 + .05 * (i % 2), .97, .035, "#8A4A1C", PLAIN, 6, 4, .6)
    g.lathe(-2.45, -1.15, [(.83, .11), (.86, .09)], "#3A6BFF", GLOW, 10)
    g.box(-1.93, -1.15, .83, .34, .40, .02, w, WOOD)
    for i in range(3):
        g.frustum(-2.02 + .09 * i, -1.10, .85, .05, .16, .02, .10, .035, "#6B6A62")
    for i in range(3):
        bottle(g, -1.80, -1.32 + .08 * i, .83, ("#2A120A", "#B8201A", "#C98A3A")[i])
    gas(g, -2.70, -.62)
    bucket(g, -1.55, -1.25, "#C8372D")
    bucket(g, -1.20, -1.30, "#2B5C9C")
    for x in (-1.4, 1.2):
        bulb(g, x, 0, 2.28, .40)
    person(g, -2.2, -.55, "#F2EBDD", face=-1)
    for x, y, f in ((-1.0, .98, -1), (.55, .98, -1), (.75, -.38, 1), (2.0, .98, -1)):
        g.people.append([x, y, .02, 180 if f > 0 else 0, "sila"])


# ------------------------------------------------------------------ street life
@asset(kind="kaki")
def pengamen(g):
    """Malioboro angklung buskers: frame of bamboo angklung, drums, donation box."""
    bm, bd = "#C9A050", "#8A6424"
    for x in (-1.25, 1.25):
        g.rod((x, -.35, 0), (x, -.35, 1.45), .025, bd, 6, WOOD)
        g.rod((x, -.65, 0), (x, -.35, .7), .018, bd, 5, WOOD)
    for z in (1.42, .82):
        g.rod((-1.32, -.35, z), (1.32, -.35, z), .022, bd, 6, WOOD)
    for row, z0 in ((0, .86), (1, .26)):
        for i in range(9):
            x, h = -1.12 + .28 * i, .50 - .022 * i
            g.rod((x - .09, -.36, z0 + .03), (x + .09, -.36, z0 + .03), .016, bm, 6, WOOD)
            for dx, k in ((-.045, 1), (.04, .72)):
                g.rod((x + dx, -.36, z0 + .05), (x + dx, -.36, z0 + .05 + h * k), .020, bm, 7, WOOD)
                g.box(x + dx, -.382, z0 + .05 + h * k * .55, .026, .006, h * k * .42, "#5A3E16", PLAIN)
            g.rod((x - .09, -.36, z0), (x - .09, -.36, z0 + h + .06), .006, bd, 4, WOOD)
            g.rod((x + .09, -.36, z0), (x + .09, -.36, z0 + h * .8), .006, bd, 4, WOOD)
    for x, r, h, c in ((-1.0, .24, .42, "#8E2A1E"), (-.45, .20, .36, "#8E2A1E"), (.95, .30, .55, "#25548F")):
        g.lathe(x, .95, [(.12, r), (.12 + h, r)], c, METAL, 14)
        g.lathe(x, .95, [(.12 + h, r * 1.03), (.15 + h, r * 1.03), (.15 + h, .001)], "#E9E2CE", CLOTH, 14)
        g.lathe(x, .95, [(.11, r * 1.03), (.15, r * 1.03)], "#A9AEB2", METAL, 14)
        for k in range(3):
            a = k * 2.09
            g.rod((x + r * C(a), .95 + r * S(a), .3), (x + 1.2 * r * C(a), .95 + 1.2 * r * S(a), 0), .012, "#A9AEB2", 4, METAL)
    for x in (.30, 1.35):
        g.rod((x, 1.05, 0), (x, 1.05, 1.05), .010, "#A9AEB2", 5, METAL)
        g.lathe(x, 1.05, [(1.04, .18), (1.06, .10), (1.08, .02)], "#C9A03A", METAL, 14)
    g.box(0, -1.05, 0, .34, .26, .24, "#D9A81E")
    g.box(0, -1.05, .24, .16, .02, .004, "#17181A")
    g.sign(0, -1.182, .13, .30, .18, "seni")
    g.box(1.75, .2, 0, .42, .36, .62, "#17181A")
    g.lathe_y(1.75, .015, .20, .13, "#3A3D42", 12, METAL)
    g.lathe_y(1.75, .015, .46, .07, "#3A3D42", 10, METAL)
    for x, y, f in ((-.7, .10, -1), (.35, .10, -1), (-.72, 1.45, -1), (.95, 1.50, -1)):
        person(g, x, y, "#2C6FC9", face=f)


@asset(kind="kaki")
def ronde(g):
    """Wedang ronde cart: small, brass, lit by one lantern."""
    w, br = "#5A3418", "#C9963A"
    g.box(0, 0, .40, 1.05, .56, .46, w, WOOD)
    for s in (-1, 1):
        g.box(0, s * .285, .46, .90, .012, .32, "#7A4A24", WOOD)
        g.box(0, s * .292, .60, .62, .008, .14, br, METAL)
        spoked(g, s * .58, 0, .28, True, .04)
        g.rod((-.52, s * .2, .78), (-1.0, s * .2, .86), .018, w, 6, WOOD)
        for x in (-.46, .46):
            g.rod((x, s * .23, .86), (x, s * .23, 1.72), .014, w, 6, WOOD)
        g.sign(0, s * .30, .66, .80, .24, "ronde", 0 if s < 0 else 180)
    g.box(0, 0, .86, 1.15, .66, .03, "#8A5A30", WOOD)
    g.lathe(-.28, .02, [(.89, .15), (1.08, .17), (1.20, .12), (1.24, .16), (1.25, .001)], br, METAL, 14)
    g.lathe(.10, .10, [(.89, .10), (1.02, .12), (1.09, .08), (1.13, .001)], br, METAL, 12)
    for i in range(3):
        bowl(g, .02 + .19 * i, -.18, .89, "#C98A3A")
    for i in range(3):
        jar(g, .32, .02 + .11 * i, .89, ("#E9A0B0", "#E9E2CE", "#C98A3A")[i], .045, .13, br)
    for x, y in ((-.05, .26), (.05, .26), (-.42, -.22)):
        glass(g, x, y, .89, "#C98A3A")
    g.gable(0, 0, 1.72, 1.10, .62, .20, "#6B3216", .10, along="x", t=WOOD)
    bulb(g, .15, 0, 1.62, .12)
    stool(g, .75, -.75, "#B5281E", .34)
    stool(g, .15, -.95, "#25548F", .34)
    person(g, -.35, .62, "#F2EBDD", face=-1)
    person(g, .15, -.95, "#2C6FC9", sit=True, face=1, z=-.08)


@asset(kind="kaki")
def barikade(g):
    """Roadworks nobody finished: water barriers, cones, a heap of paving."""
    for i, x in enumerate((-1.15, .15)):
        c = ("#D9541A", "#E4DCC8")[i]
        P = [(-.24, 0), (-.24, .10), (-.13, .42), (-.09, .92), (.09, .92), (.13, .42), (.24, .10), (.24, 0)]
        for (ya, za), (yb, zb) in zip(P, P[1:]):
            g.face([(x - .6, ya, za), (x + .6, ya, za), (x + .6, yb, zb), (x - .6, yb, zb)][::-1], c)
        for s in (-1, 1):
            g.face([(x + s * .6, y, z) for y, z in P][::s], c)
        g.box(x, -.135, .55, .8, .01, .12, "#E9E6DC", METAL)
    for x, y in ((1.15, -.35), (1.45, .30), (-2.05, -.10)):
        g.box(x, y, 0, .36, .36, .03, "#17181A")
        g.lathe(x, y, [(.03, .14), (.25, .095)], "#D9541A", PLAIN, 10)
        g.lathe(x, y, [(.25, .095), (.42, .06)], "#E9E6DC", METAL, 10)
        g.lathe(x, y, [(.42, .06), (.62, .025), (.62, .001)], "#D9541A", PLAIN, 10)
    for i in range(16):
        g.box(.9 + .22 * (i % 4) + random.uniform(-.03, .03), .85 + .22 * (i // 4 % 2), .065 * (i // 8), .20, .20, .06, "#8A8478", PLAIN)
    g.ball(-1.15, 0, .99, .06, "#FFA01E", GLOW, 8, 6)
    g.sign(.15, -.150, .72, 1.0, .22, "hati")
