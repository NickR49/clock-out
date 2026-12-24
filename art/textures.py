"""Procedural PBR texture sets. Every set tiles, and comes as colour, normal and ORM (occlusion, roughness, metal).

    python art/textures.py [name ...]
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

N = 1024
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'tex'
WILD = {'soil', 'rock', 'bark', 'leaf', 'stone', 'bamboo', 'rope'}   # rough stuff that hides compression
Y, X = np.mgrid[0:N, 0:N] / N


def rnd(seed):
    return np.random.default_rng(seed)


def norm(a):
    return (a - a.min()) / (np.ptp(a) + 1e-9)


def fbm(seed, lo=2, hi=200, slope=1.6, stretch=(1, 1)):
    """Tiling noise built in frequency space. Bigger slope means smoother."""
    f = np.fft.fftfreq(N) * N
    fy, fx = np.meshgrid(f * stretch[0], f * stretch[1], indexing='ij')
    r = np.hypot(fx, fy)
    amp = np.where((r >= lo) & (r <= hi), np.maximum(r, 1) ** -slope, 0)
    a = np.fft.ifft2(np.fft.fft2(rnd(seed).standard_normal((N, N))) * amp).real
    a = (a - a.mean()) / a.std()
    return np.clip(a * .2 + .5, 0, 1)


def cells(seed, count):
    """Distance to nearest and second nearest scattered point, plus the id of the nearest."""
    p = rnd(seed).random((count, 2))
    d, i = cKDTree(p, boxsize=1).query(np.stack([Y, X], -1).reshape(-1, 2), k=2)
    return d[:, 0].reshape(N, N), d[:, 1].reshape(N, N), i[:, 0].reshape(N, N)


def blur(a, s):
    return gaussian_filter(a, s, mode='wrap')


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = t[..., None] if np.ndim(a) == 3 or np.ndim(b) == 3 or np.size(a) == 3 or np.size(b) == 3 else t
    return np.asarray(a) * (1 - t) + np.asarray(b) * t


def rgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def paint(base, seed, hue=.05, val=.16):
    """Broad brushy variation around a colour, warm in the light and cool in the dark."""
    a, b = fbm(seed, 2, 24, 1.3), fbm(seed + 1, 6, 90, 1.2, (1, 2.2))
    c = np.ones((N, N, 1)) * np.asarray(base) * (1 + (a - .5)[..., None] * val * 2.4 + (b - .5)[..., None] * val)
    return c * (1 + (a - .5)[..., None] * np.array([hue, 0, -hue]) * 1.6)


def grime(seed, amount=.5):
    """Irregular dirt: large patches broken up by finer noise."""
    a = fbm(seed, 2, 11, 1.3) * .62 + fbm(seed + 50, 12, 220, .9) * .38
    return ss(.68 - amount * .22, .86 - amount * .22, a)


def grid(nx, ny, stagger=0.0, gap=.04, seed=1, round_=.02):
    """Bricks or tiles: returns bevelled height 0..1, per piece random 0..1, and local coordinates."""
    row = np.floor(Y * ny)
    u = X * nx + (row % 2) * stagger
    col = np.floor(u) % nx
    lu, lv = u - np.floor(u), Y * ny - row
    asp = (1 / nx) / (1 / ny)
    e = np.minimum(np.minimum(lu, 1 - lu) * asp, np.minimum(lv, 1 - lv))
    r = rnd(seed).random((ny, nx))[row.astype(int), col.astype(int)]
    return ss(gap / 2, gap / 2 + round_, e), r, lu, lv, e


def save(name, color, height, rough, metal=0.0, depth=1.0, ao_r=12, size_m=2.0):
    """depth is how many centimetres the height map spans."""
    h = height * depth / 100 / size_m * N
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
    n = np.stack([-dx, dy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    ao = np.clip(1 - np.maximum(0, blur(h, ao_r) - h) * .22 - np.maximum(0, blur(h, 3) - h) * .2, .25, 1)
    orm = np.stack([ao, np.broadcast_to(np.clip(rough, .04, 1), (N, N)), np.broadcast_to(np.clip(metal, 0, 1), (N, N))], -1)
    keep = {'planks': .62, 'brick': .72, 'rust': .6}.get(name)
    if keep:   # calmer than the raw paint, the lights add warmth later
        g = color.mean(-1, keepdims=True)
        color = np.clip(g + (color - g) * keep, 0, 1) ** .92
    OUT.mkdir(parents=True, exist_ok=True)
    for part, a, q in (('c', color, 88), ('n', n * .5 + .5, 80 if name in WILD else 90), ('r', orm, 72 if name in WILD else 84)):
        Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('uint8')).save(OUT / f'{name}_{part}.webp', quality=q, method=5)
    print(name)


def scratches(seed, n=90, w=1.0):
    from PIL import ImageDraw
    im = Image.new('L', (N, N))
    d, r = ImageDraw.Draw(im), rnd(seed)
    for _ in range(n):
        x, y, a, l = r.random() * N, r.random() * N, r.normal(0, .5) + (np.pi / 2 if r.random() < .3 else 0), r.random() ** 2 * 260 + 12
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                d.line([x + ox, y + oy, x + ox + np.cos(a) * l, y + oy + np.sin(a) * l], fill=int(80 + r.random() * 170), width=1 if r.random() < .8 else 2)
    return blur(np.asarray(im) / 255, .6 * w)


def brick():
    m, r, lu, lv, e = grid(8, 24, .5, .13, 3, .12)
    rough_edge = fbm(5, 20, 220, .9)
    m = np.clip(m * 1.2 - (rough_edge < .34) * .35 * (e < .2), 0, 1)
    f, g = fbm(6, 10, 300, .8), fbm(7, 2, 10, 1.5)
    c = paint(rgb('#a4553a'), 10, .06, .2) * (.68 + r[..., None] * .55)
    c = np.where((r > .87)[..., None], c * np.array([.62, .6, .66]), c)
    c = np.where((r < .08)[..., None], c * np.array([1.25, 1.2, 1.05]), c)
    c *= (.86 + f * .28)[..., None]
    c = mix(paint(rgb('#9b8c78'), 20) * (.75 + f[..., None] * .4), c, ss(.15, .5, m))
    c = mix(c, c * .55, ss(.55, .8, g) * .55)
    save('brick', c, m * (.75 + r * .25) + f * .12 + rough_edge * .05, .78 + f * .16 - m * .08, 0, 1.3)


def concrete(name, base, joints, seed, polish):
    f, big, fine = fbm(seed, 6, 120, 1.0), fbm(seed + 1, 1, 8, 1.4), fbm(seed + 2, 90, 500, .3)
    d1, d2, _ = cells(seed + 3, 11)
    crack = ss(.0035, 0, np.abs(d2 - d1 + (f - .5) * .05)) * ss(.45, .62, fbm(seed + 4, 2, 9, 1.3))
    pits = ss(.0055, .003, cells(seed + 5, 420)[0]) * (fine > .4)
    e = np.minimum(np.minimum(X, 1 - X), np.minimum(Y, 1 - Y))
    j = ss(.0022, .005, e) if joints else np.ones_like(X)
    c = paint(rgb(base), seed + 6, .035, .1) * (.88 + f * .24)[..., None]
    stain = grime(seed + 1, .8) * .45 + ss(.6, .75, fbm(seed + 8, 3, 30, 1.6)) * .25
    c = mix(c, c * np.array([.6, .55, .5]), stain)
    c *= (1 - crack * .55 - pits * .4)[..., None] * (.45 + .55 * j)[..., None]
    if joints:
        c *= (1 + .1 * ss(.012, .006, e) * j)[..., None]
    s = scratches(seed + 9, 130)
    ro = (.42 if polish else .8) + f * .22 - stain * .12 + s * .15 + crack * .3 + (1 - j) * .4
    save(name, c * (1 + s * .08)[..., None], f * .1 + fine * .06 - crack * .5 - pits * .4 + j * .9, ro, 0, .5, size_m=4)


def painted(name, base, panels, seed, chip=.5, size=2, under='#6d6a66'):
    u, v = X * panels % 1, Y * panels % 1
    e = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)) if panels else np.ones_like(X)
    f, g, h = fbm(seed, 5, 160, 1.0), fbm(seed + 1, 2, 14, 1.4), fbm(seed + 2, 30, 420, .5)
    seam = ss(.006, .014, e) if panels else np.ones_like(X)
    lip = ss(.05, .03, e) * seam if panels else 0 * X
    bolt, shade = np.zeros_like(X), np.zeros_like(X)
    if panels:
        for a in (.075, .925):
            for b in (.075, .5, .925):
                d = np.hypot(u - a, v - b)
                bolt = np.maximum(bolt, ss(.021, .012, d))
                shade = np.maximum(shade, ss(.04, .018, d) * (d > .017))
                shade = np.maximum(shade, ss(.012, .002, np.abs(u - a)) * ss(.0, .03, v - b) * ss(.32, .02, v - b) * .4 * f)
    wear = (1 - ss(.0, .11, e)) * .55 + h * .5 + g * .38 + bolt * .2 if panels else h * .55 + g * .55
    chips = ss(1.02 - chip * .28, 1.05 - chip * .28, wear + scratches(seed + 5, 60) * .3)
    c = paint(rgb(base), seed + 6, .02, .09) * (.92 + f * .16)[..., None]
    c = mix(c, c * .68, ss(.55, .8, g) * .4)
    c *= (1 + lip * .1 - shade * .4)[..., None]
    c = mix(c, paint(rgb(under), seed + 9, .06, .25), chips)
    rim = np.clip(blur(chips, 2) - chips, 0, 1) * (1 - chips)
    c = mix(c, rgb('#6b4026'), np.clip(rim * 1.6, 0, .6) + shade * .12)
    c *= (.35 + .65 * seam)[..., None]
    save(name, c, seam * .55 + lip * .12 + bolt * .5 - chips * .07 + f * .02, .42 + f * .2 + h * .08 + chips * .1 + (1 - seam) * .4 + shade * .2, chips * .85, .7, size_m=size)


def clean():
    """Powder coated sheet as kept by people in white coats: faint orange peel, a few wipes and scuffs."""
    f, g, h = fbm(311, 3, 60, 1.2), fbm(312, 60, 500, .4), fbm(313, 2, 10, 1.3)
    s = np.clip(scratches(314, 50), 0, 1)
    c = np.ones((N, N, 3)) * rgb('#dcdcd8') * (.93 + f * .1 - s * .06)[..., None]
    c = mix(c, c * rgb('#cfcabc'), ss(.58, .85, h) * .5)
    save('clean', c, g * .06 + f * .03 - s * .04, .34 + f * .16 + s * .14 + g * .05, .02 * f, .5, size_m=2)


def rust():
    f, g, h = fbm(41, 4, 200, .9), fbm(42, 2, 12, 1.3), fbm(43, 40, 500, .3)
    t = np.clip(f * .7 + g * .5 - .1, 0, 1)
    c = mix(mix(np.ones((N, N, 3)) * rgb('#4a2c1f'), rgb('#9a4d22'), ss(.3, .6, t)), rgb('#c87a3a'), ss(.62, .85, t)) * (.8 + h * .4)[..., None]
    save('rust', c, f * .4 + h * .25, .74 + h * .2, .25 * ss(.45, .2, t), .4)


def steel():
    f, b, g = fbm(51, 4, 90, 1.2), fbm(52, 20, 480, .35, (.04, 1)), fbm(53, 2, 10, 1.4)
    s = scratches(55, 160)
    c = np.ones((N, N, 3)) * rgb('#9a9c9e') * (.86 + b * .16 + f * .1 + s * .15)[..., None]
    c = mix(c, c * np.array([.72, .62, .52]), grime(54) * .5)
    save('steel', c, b * .05 + s * -.05, .3 + b * .14 + f * .16 + grime(54) * .2, 1, .12)


def planks(name, base, n, seed, gap=.03):
    col = np.floor(X * n).astype(int)
    r = rnd(seed)
    per, off = r.random(n)[col], r.random(n)[col]
    u = X * n - col
    e = np.minimum(u, 1 - u)
    cut = np.abs(((Y + off) % 1) - .5)
    warp = fbm(seed + 1, 1, 7, 1.5)
    ring = np.sin((u * 7 + per * 40 + (warp - .5) * 9 + fbm(seed + 2, 2, 14, 1.6, (.2, 1)) * 1.6) * 2.4) * .5 + .5
    grain = fbm(seed + 3, 24, 480, .4, (.05, 1))
    kd, _, ki = cells(seed + 4, 13)
    knot = ss(.022, .008, kd) * (rnd(seed + 5).random(13)[ki] < .6)
    m = ss(gap / 2, gap / 2 + .05, e) * ss(.0015, .004, cut)
    c = paint(rgb(base), seed + 6, .06, .13) * (.72 + per * .5)[..., None] * (.8 + ring * .16 + grain * .3)[..., None]
    c = mix(c, rgb(base) * .34, knot * .8)
    c = mix(c, c * .5, ss(.6, .85, fbm(seed + 7, 2, 18, 1.4)) * .35)
    nail = np.zeros_like(X)
    for y in (.02, .98):
        for x in (.25, .75):
            nail = np.maximum(nail, ss(.03, .018, np.hypot(u - x, (((Y + off + .5) % 1) - y) * n)))
    c = mix(c * (.25 + .75 * m)[..., None], rgb('#4a4540'), nail)
    save(name, c, m * (.8 + per * .2) + ring * .06 + grain * .1 - knot * .06, .62 + grain * .22 - ring * .06, nail * .8, .7)


def subway():
    m, r, lu, lv, e = grid(8, 16, .5, .05, 61, .13)
    f, g = fbm(62, 5, 120, 1.1), fbm(63, 2, 9, 1.4)
    c = np.ones((N, N, 3)) * rgb('#dcdccb') * (.9 + r * .13 + f * .06)[..., None]
    c = np.where((r > .965)[..., None], c * np.array([.72, .8, .78]), c)
    craze = ss(.0012, 0, np.abs(cells(64, 900)[1] - cells(64, 900)[0])) * (r < .3) * .25
    c = mix(rgb('#6f6a5c') * np.ones((N, N, 3)) * (.7 + f * .5)[..., None], c * (1 - craze)[..., None], ss(.1, .4, m))
    c = mix(c, c * np.array([.72, .66, .52]), grime(63) * .7)
    save('subway', c, m + (r - .5) * .1, .12 + (1 - ss(.1, .5, m)) * .7 + f * .1 + grime(63) * .3, 0, .7)


def terrazzo():
    c = np.ones((N, N, 3)) * rgb('#b3aa97')
    f = fbm(71, 4, 60, 1.3)
    pal = [rgb(h) for h in ('#8a7a66', '#d8d0bf', '#5d5a55', '#a0644a', '#c5b89b', '#6f7f77')]
    for k, (cnt, w) in enumerate(((900, .33), (2600, .3), (5200, .26))):
        d1, d2, i = cells(72 + k, cnt)
        q = rnd(80 + k).random(cnt)
        chip = ss(.0, .0016, d2 - d1 - w * .012) * (q[i] < .42)
        c = mix(c, np.array(pal)[(q * 997).astype(int) % len(pal)][i] * (.85 + f[..., None] * .3), chip)
    m, r, *_ = grid(4, 4, 0, .016, 90, .012)
    c = c * (.93 + r * .12)[..., None] * (.55 + .45 * m)[..., None]
    g = fbm(91, 2, 12, 1.4)
    s = scratches(92, 200)
    c = mix(c, c * np.array([.72, .68, .62]), ss(.5, .85, g) * .5)
    save('terrazzo', c, m, .16 + f * .1 + ss(.5, .85, g) * .28 + s * .12 + (1 - m) * .5, 0, .22)


def labtile():
    m, r, lu, lv, e = grid(4, 4, 0, .018, 95, .014)
    f, g, s = fbm(96, 5, 140, 1.1), fbm(97, 2, 9, 1.4), scratches(98, 220)
    c = paint(rgb('#98a3a1'), 99, .02, .06) * (.93 + r * .1 + f * .08)[..., None]
    c = mix(c, c * .62, grime(97, .7) * .6)
    c *= (.4 + .6 * m)[..., None] * (1 + s * .1)[..., None]
    save('labtile', c, m + (r - .5) * .05, .2 + f * .14 + grime(97, .7) * .34 + s * .15 + (1 - m) * .5, 0, .3)


def gravel():
    h, c = np.zeros((N, N)), np.ones((N, N, 3)) * rgb('#2e2925')
    for k, (cnt, amp) in enumerate(((2600, .5), (900, .8), (420, 1.0))):
        d1, d2, i = cells(110 + k, cnt)
        q = rnd(120 + k).random((cnt, 3))
        dome = ss(0, .02 + .012 * k, d2 - d1) * amp * (.6 + .4 * q[i, 0]) * (q[i, 1] < (1, .55, .5)[k])
        up = dome > h
        col = mix(np.ones((N, N, 3)) * rgb('#6f675d'), rgb('#94796a'), q[i, 2]) * (.6 + .6 * q[i, 0])[..., None]
        c = np.where(up[..., None], col, c)
        h = np.maximum(h, dome)
    f = fbm(130, 20, 400, .6)
    save('gravel', c * (.45 + .6 * h + f * .2)[..., None], h + f * .06, .85 + f * .1, 0, 4)


def tread():
    n = 10
    u, v = X * n, Y * n
    odd = (np.floor(u) + np.floor(v)) % 2
    a, b = u % 1 - .5, v % 1 - .5
    p, q = np.where(odd > 0, (a + b) / 1.414, (a - b) / 1.414), np.where(odd > 0, (a - b) / 1.414, (a + b) / 1.414)
    bar = ss(1.05, .72, np.sqrt((p / .43) ** 2 + (q / .12) ** 2))
    f, g, s = fbm(141, 4, 120, 1.1), fbm(142, 2, 12, 1.4), scratches(143, 150)
    c = np.ones((N, N, 3)) * rgb('#7d8082') * (.7 + f * .2 + bar * .3 + s * .15)[..., None]
    c = mix(c, c * np.array([.6, .48, .38]), grime(142, .9) * .8 * (1 - bar * .7))
    save('tread', c, bar + f * .05, .5 - bar * .18 + f * .2 + ss(.5, .8, g) * .2, .9, .35, size_m=1)


def hazard():
    st = ((X + Y) * 4) % 1
    y = ss(.0, .012, st) * ss(.5, .488, st)
    f, g, h = fbm(151, 5, 160, 1.0), fbm(152, 2, 14, 1.4), fbm(153, 30, 420, .5)
    c = mix(paint(rgb('#26241f'), 155, .02, .1), paint(rgb('#e3a524'), 154, .03, .1), y) * (.88 + f * .22)[..., None]
    chips = ss(.79, .83, h * .55 + g * .55 + scratches(156, 120) * .35)
    c = mix(c, paint(rgb('#77736c'), 157, .04, .2), chips)
    c = mix(c, c * .6, ss(.55, .85, g) * .4)
    save('hazard', c, .5 - chips * .4 + f * .1, .45 + f * .22 + chips * .1, chips * .7, .15)


def cloth():
    w = np.sin(X * 2 * np.pi * 128) * np.sin(Y * 2 * np.pi * 128)
    f, g = fbm(161, 5, 90, 1.2), fbm(162, 2, 14, 1.5)
    c = np.ones((N, N, 3)) * .86 * (.9 + f * .14 + w * .05)[..., None]
    save('cloth', c, w * .12 + f * .5, .84 + f * .1, 0, .2, size_m=1)


def moss(seed, amount):
    a, b = fbm(seed, 2, 14, 1.3), fbm(seed + 1, 30, 420, .6)
    m = ss(.62 - amount * .3, .72 - amount * .3, a * .75 + b * .25)
    c = mix(np.ones((N, N, 3)) * rgb('#3d5228'), rgb('#78893f'), ss(.3, .75, b)) * (.75 + fbm(seed + 2, 60, 500, .3)[..., None] * .5)
    return m, c, b


def soil():
    """Damp forest floor: dark earth, pebbles and a scatter of fallen leaves."""
    from PIL import ImageDraw
    f, g, h = fbm(401, 4, 160, 1.0), fbm(402, 2, 12, 1.3), fbm(403, 40, 500, .4)
    c = mix(paint(rgb('#5e4a36'), 404, .03, .2), paint(rgb('#7c674c'), 406, .03, .2), ss(.35, .7, g)) * (.7 + f * .35 + h * .25)[..., None]
    m, mc, mb = moss(410, .42)
    c, z = mix(c, mc, m * .85), f * .35 + h * .2 + m * mb * .25
    r = rnd(415)
    pal = [rgb(q) for q in ('#8f5a2a', '#a9792f', '#6e4a26', '#7c7a30', '#54692a', '#b08a45')]
    for k in range(3):
        lay, hue = Image.new('L', (N, N)), Image.new('L', (N, N))
        d, e = ImageDraw.Draw(lay), ImageDraw.Draw(hue)
        for _ in range(85):
            x, y, a, l = r.random() * N, r.random() * N, r.random() * 6.3, 16 + r.random() * 22
            w, col = l * (.26 + r.random() * .14), int(r.integers(1, 7))
            t = np.linspace(-1, 1, 9)
            edge = np.concatenate([np.stack([t * l, (1 - t * t) * w], -1), np.stack([-t * l, -(1 - t * t) * w], -1)])
            q = edge @ np.array([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]])
            for ox in (-N, 0, N):
                for oy in (-N, 0, N):
                    p = [(x + ox + i, y + oy + j) for i, j in q]
                    d.polygon(p, fill=255)
                    e.polygon(p, fill=col)
        A, H = np.asarray(lay) / 255., np.asarray(hue)
        A = blur(A, .8)
        lc = np.array([rgb('#000000')] + pal)[H] * (.7 + h * .5)[..., None]
        c = mix(c * (1 - np.clip(blur(A, 5) - A, 0, 1) * .5)[..., None], lc, ss(.4, .7, A))
        z = np.where(A > .5, .55 + k * .12 + A * .1, z)
    save('soil', c, z, .82 + f * .14 - m * .05, 0, 3)


def rock():
    f, g, h = fbm(421, 3, 200, 1.05), fbm(422, 2, 9, 1.3), fbm(423, 50, 500, .3)
    lay = fbm(424, 2, 60, 1.2, (3.2, .8))
    d1, d2, i = cells(425, 60)
    crack = ss(.014, 0, d2 - d1 + (f - .5) * .03) * ss(.4, .6, g)
    c = mix(paint(rgb('#77736a'), 426, .03, .2), paint(rgb('#9c9482'), 428, .03, .16), ss(.35, .65, lay)) * (.72 + f * .3 + h * .16)[..., None]
    c *= (1 - crack * .5)[..., None] * (.9 + rnd(429).random(60)[i] * .2)[..., None]
    m, mc, mb = moss(430, .3)
    m = m * (1 - crack * .3)
    save('rock', mix(c, mc, m * .9), f * .6 + lay * .5 - crack * .45 + m * mb * .3, .74 + f * .2 + m * .1, 0, 6, size_m=3)


def bark():
    a, b, g = fbm(441, 3, 60, 1.2, (5, 1)), fbm(442, 12, 400, .6, (6, 1)), fbm(443, 2, 9, 1.3)
    rid = ss(.36, .6, np.abs(a - .5) * 3 + b * .25)
    c = mix(np.ones((N, N, 3)) * rgb('#4a3826'), rgb('#94795a'), rid) * (.72 + b * .5)[..., None]
    m, mc, mb = moss(445, .33)
    save('bark', mix(c, mc, m * .85), rid + b * .2 + m * .2, .8 + b * .15, 0, 4)


def leaf():
    """One leaf across the tile: u runs side to side, v from stalk to tip."""
    u = np.abs(X - .5) * 2
    ribs = ss(.16, .03, np.abs(((Y * 9 + u * 2.2) % 1) - .5))
    mid = ss(.07, .02, u)
    f, h = fbm(451, 3, 60, 1.1), fbm(452, 40, 500, .4)
    c = mix(np.ones((N, N, 3)) * rgb('#b9c98f'), rgb('#d9e2ac'), np.clip(ribs * .5 + mid, 0, 1)) * (.76 + f * .22 + h * .12 - u * .12)[..., None]
    save('leaf', c, 1 - ribs * .35 - mid * .5 + f * .1, .42 + f * .2 + h * .1, 0, .9, size_m=1)


def stone():
    """Old carved blocks, worn round and gone green."""
    m, r, lu, lv, e = grid(3, 6, .5, .05, 461, .05)
    f, h, g = fbm(462, 4, 180, 1.0), fbm(463, 40, 500, .3), fbm(464, 2, 10, 1.3)
    worn = np.clip(m * 1.15 - ss(.55, .8, f) * .3 * (e < .2), 0, 1)
    c = paint(rgb('#cfc6ae'), 465, .03, .14) * (.7 + r * .2 + f * .22 + h * .1)[..., None]
    c = mix(rgb('#4a4636') * np.ones((N, N, 3)), c, ss(.1, .5, worn))
    q, mc, mb = moss(466, .3)
    q = np.clip(q + ss(.5, .1, worn) * .5 * ss(.4, .6, g), 0, 1)
    save('stone', mix(c, mc, q * .85), worn + f * .22 + q * mb * .15 + r * .1, .72 + f * .2, 0, 3)


def bamboo():
    n = 10
    col, u = np.floor(X * n).astype(int), X * n % 1
    r, off = rnd(471).random(n), rnd(472).random(n)
    v = (Y * 3 + off[col]) % 1
    node = ss(.03, .008, np.abs(v - .5))
    f, b = fbm(473, 4, 90, 1.1), fbm(474, 20, 480, .4, (.05, 1))
    rnd_ = np.sqrt(np.clip(1 - (u * 2 - 1) ** 2, 0, 1))
    c = mix(np.ones((N, N, 3)) * rgb('#b9a262'), rgb('#e6d596'), r[col]) * (.62 + b * .25 + f * .2)[..., None] * (.4 + .6 * rnd_ ** .6)[..., None]
    c = mix(c, c * .5, node * .8)
    save('bamboo', c, rnd_ + node * .15 + b * .03, .42 + b * .2, 0, 3)


def rope():
    s = (X * 6 + Y * 12) % 1
    f, h = fbm(481, 4, 200, 1.0), fbm(482, 60, 500, .3)
    d = np.sqrt(np.clip(1 - (s * 2 - 1) ** 2, 0, 1))
    save('rope', mix(np.ones((N, N, 3)) * rgb('#5f4a2c'), rgb('#cdb27a'), d) * (.7 + h * .3 + f * .2)[..., None], d + h * .15, .9, 0, 1.2, size_m=1)


ALL = {
    'soil': soil, 'rock': rock, 'bark': bark, 'leaf': leaf, 'stone': stone, 'bamboo': bamboo, 'rope': rope,
    'brick': brick, 'floor': lambda: concrete('floor', '#8d877e', True, 200, True), 'concrete': lambda: concrete('concrete', '#8c8c88', False, 220, False),
    'clean': clean, 'panel': lambda: painted('panel', '#d2d2ce', 2, 240, .55), 'enamel': lambda: painted('enamel', '#d6d6d2', 0, 260, .35),
    'rust': rust, 'steel': steel, 'planks': lambda: planks('planks', '#9c7450', 8, 280), 'subway': subway, 'terrazzo': terrazzo, 'labtile': labtile,
    'gravel': gravel, 'tread': tread, 'hazard': hazard, 'cloth': cloth,
}
if __name__ == '__main__':
    for k in sys.argv[1:] or ALL:
        ALL[k]()
