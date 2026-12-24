"""Small tileable textures generated with numpy, so the repo needs no image files.

One UV unit is 5 cm on every mesh. SURF maps a material-name prefix to
(normal map, strength, metres per tile, colour map, colour amount)."""
import bpy
import numpy as np

SZ = 256
_img = {}
SURF = {
    "lurik": ("weave", .55, .05, None, 0), "sarung": ("weave", .9, .06, None, 0), "vest_lime": ("mesh", .5, .05, None, 0),
    "pants_hero": ("twill", .45, .05, "cloud", .16), "pants_stripe": ("twill", .4, .05, None, 0), "batik": ("weave", .35, .04, None, 0),
    "joki_hoodie": ("knit", .55, .06, "cloud", .20), "joki_rib": ("rib", .9, .05, None, 0), "joki_panel": ("knit", .55, .06, None, 0),
    "bonc_hoodie": ("knit", .55, .06, "cloud", .20), "bonc_rib": ("rib", .9, .05, None, 0), "bonc_panel": ("knit", .55, .06, None, 0),
    "bonc_mustard": ("weave", .5, .05, None, 0), "jeans": ("twill", .8, .05, "denim", .38), "shorts": ("twill", .6, .05, "cloud", .22),
    "glove": ("leather", .6, .05, None, 0), "belt": ("leather", .7, .05, "cloud", .35), "bag": ("weave", .8, .05, "cloud", .15),
    "skin": ("noise", .10, .05, "cloud", .10), "shoe": ("weave", .5, .05, None, 0), "seat_brown": ("leather", .7, .08, "cloud", .3),
    "bike_dark": ("noise", .25, .04, None, 0), "seat_black": ("leather", .7, .08, None, 0), "rubber": ("noise", .4, .04, None, 0),
    "tyre": ("noise", .4, .05, "cloud", .2), "engine": ("noise", .35, .05, "cloud", .30), "bamboo": ("streak", .5, .10, "streak", .35),
    "asphalt": ("noise", 1.0, .22, "cloud", .40), "wall": ("noise", .5, .60, "cloud", .22), "walk": ("paver", 1.0, .80, "paver", .45),
    "kerb": ("noise", .5, .3, "cloud", .25), "cart": ("streak", .8, .5, "streak", .5), "eave": ("tile", 1.0, .6, "tile", .4), "tarp": ("weave", .4, .2, "cloud", .2),
    "trim": ("noise", .4, .5, "cloud", .15), "tugu_white": ("noise", .4, 1.2, "cloud", .12), "slat": ("noise", .3, .4, "cloud", .3),
}


def _blur(seed, r):
    """Periodic gaussian-filtered noise in 0..1."""
    f = np.fft.fft2(np.random.default_rng(seed).standard_normal((SZ, SZ)))
    k = np.fft.fftfreq(SZ)[:, None] ** 2 + np.fft.fftfreq(SZ)[None] ** 2
    a = np.fft.ifft2(f * np.exp(-2 * (np.pi * r) ** 2 * k)).real
    return (a - a.min()) / (a.max() - a.min())


def _height(kind):
    y, x = np.mgrid[0:SZ, 0:SZ] / SZ
    s, pi = np.sin, np.pi
    if kind == "weave":
        n = 10
        warp, weft = np.abs(s(pi * n * x)) ** .6, np.abs(s(pi * n * y)) ** .6
        over = (np.floor(n * x) + np.floor(n * y)) % 2
        return over * warp * (.6 + .4 * weft) + (1 - over) * weft * (.6 + .4 * warp)
    if kind == "knit":
        n = 10
        u = (n * x) % 1
        return np.abs(s(pi * n * x)) ** .7 * (.55 + .45 * s(2 * pi * (n * y + np.abs(u - .5) * 1.1)))
    if kind == "rib":
        return np.abs(s(pi * 7 * x)) ** .8
    if kind == "twill":
        return .75 * (.5 + .5 * s(2 * pi * (14 * x + 14 * y))) + .25 * _blur(3, 1.0)
    if kind == "mesh":
        n = 8
        return 1 - np.clip(1.5 - 3.2 * np.hypot((n * x) % 1 - .5, (n * y) % 1 - .5), 0, 1)
    if kind == "leather":
        p = np.random.default_rng(5).random((150, 2))
        d = np.full((2, SZ, SZ), 9.0)
        for a, b in p:
            q = np.hypot((x - a + .5) % 1 - .5, (y - b + .5) % 1 - .5)
            d[1] = np.where(q < d[0], d[0], np.minimum(d[1], q))
            d[0] = np.minimum(d[0], q)
        return np.clip((d[1] - d[0]) * 22, 0, 1)
    if kind == "streak":
        return (_blur(8, 1.2).mean(0)[None] * 0 + np.roll(_blur(8, 1.6)[:1].repeat(SZ, 0), 0)) * .7 + .3 * _blur(9, 2.5)
    if kind == "paver":
        n = 4
        row = np.floor(n * y)
        fx, fy = (n / 2 * x + .5 * (row % 2)) % 1, (n * y) % 1
        gap = np.minimum(np.minimum(fx, 1 - fx) * 2, np.minimum(fy, 1 - fy))
        return np.clip(gap * 14, 0, 1) * (.82 + .18 * _blur(4, 1.5))
    if kind == "tile":
        n = 4
        row = np.floor(n * y)
        return ((n * y) % 1) * .6 + .4 * np.abs(s(pi * (n * x + .5 * (row % 2))))
    return .6 * _blur(1, .8) + .4 * _blur(2, 3)


def _colour(kind):
    y, x = np.mgrid[0:SZ, 0:SZ] / SZ
    if kind == "denim":
        return .55 * _blur(11, 14) + .25 * (.5 + .5 * np.sin(2 * np.pi * (14 * x + 14 * y))) + .2 * _blur(12, .8)
    if kind == "paver":
        r = np.random.default_rng(2).random((4, 2))
        row = np.floor(4 * y).astype(int)
        col = np.floor((2 * x + .5 * (row % 2)) % 2).astype(int)
        return np.minimum(r[row, col] * .6 + .4, _height("paver")) * (.8 + .2 * _blur(4, 1.5))
    if kind in ("streak", "tile"):
        return _height(kind)
    return .6 * _blur(21, 16) + .4 * _blur(22, 4)


def _image(name, rgb, data):
    im = bpy.data.images.new(name, SZ, SZ, alpha=False, is_data=data)
    px = np.ones((SZ, SZ, 4), np.float32)
    px[..., :3] = rgb
    im.pixels.foreach_set(px.ravel())
    im.pack()
    return im


def normal_map(kind):
    key = "n_" + kind
    if key not in _img:
        h = _height(kind)
        k = 5.0
        dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
        n = np.stack([-dx, -dy, np.ones_like(h)], -1)
        _img[key] = _image(key, n / np.linalg.norm(n, axis=-1, keepdims=True) * .5 + .5, True)
    return _img[key]


def colour_map(kind, amount):
    key = f"c_{kind}_{int(amount * 100)}"
    if key not in _img:
        c = _colour(kind)
        c = (c - c.min()) / (c.max() - c.min())
        _img[key] = _image(key, (1 - amount + amount * c)[..., None].repeat(3, -1), False)
    return _img[key]


def dress(m, bsdf, lin):
    """Wire the maps for this material name, in a layout the glTF exporter understands."""
    spec = next((v for k, v in sorted(SURF.items(), key=lambda q: -len(q[0])) if m.name.startswith(k)), None)
    if not spec:
        return
    nm, strength, size, cm, amount = spec
    t = m.node_tree
    uv, mp = t.nodes.new("ShaderNodeUVMap"), t.nodes.new("ShaderNodeMapping")
    uv.uv_map = "UVMap"
    mp.inputs["Scale"].default_value = (.05 / size, .05 / size, 1)
    t.links.new(uv.outputs[0], mp.inputs[0])

    def image(im, f=1):
        n = t.nodes.new("ShaderNodeTexImage")
        n.image = im
        if f == 1:
            t.links.new(mp.outputs[0], n.inputs[0])
        else:
            m2 = t.nodes.new("ShaderNodeMapping")
            m2.inputs["Scale"].default_value = (.05 / size * f, .05 / size * f, 1)
            t.links.new(uv.outputs[0], m2.inputs[0])
            t.links.new(m2.outputs[0], n.inputs[0])
        return n

    q = t.nodes.new("ShaderNodeNormalMap")
    q.inputs["Strength"].default_value = strength
    t.links.new(image(normal_map(nm)).outputs[0], q.inputs["Color"])
    t.links.new(q.outputs[0], bsdf.inputs["Normal"])
    if cm:
        x = t.nodes.new("ShaderNodeMix")
        x.data_type, x.blend_type = "RGBA", "MULTIPLY"
        c = [s for s in x.inputs if s.type == "RGBA"]
        next(s for s in x.inputs if s.type == "VALUE").default_value = 1.0
        c[1].default_value = (*lin, 1)
        t.links.new(image(colour_map(cm, amount), .14 if cm == "cloud" else 1 if cm != "denim" else .35).outputs[0], c[0])
        t.links.new(next(s for s in x.outputs if s.type == "RGBA"), bsdf.inputs["Base Color"])


def reset():
    _img.clear()
