"""Paints the sky panoramas: python art/sky.py"""
import numpy as np
from PIL import Image
from pathlib import Path
from scipy.ndimage import gaussian_filter, zoom

OUT = Path(__file__).resolve().parent.parent / 'assets' / 'tex'


def noise3(p, seed):
    """Smooth value noise on directions, so the panorama has no seam."""
    r = np.random.default_rng(seed).random((32, 32, 32))
    i = np.floor(p).astype(int)
    f = p - i
    f = f * f * (3 - 2 * f)
    g = lambda a, b, c: r[(i[..., 0] + a) % 32, (i[..., 1] + b) % 32, (i[..., 2] + c) % 32]  # noqa: E731
    m = lambda a, b, t: a * (1 - t) + b * t  # noqa: E731
    x, y, z = f[..., 0], f[..., 1], f[..., 2]
    return m(m(m(g(0, 0, 0), g(1, 0, 0), x), m(g(0, 1, 0), g(1, 1, 0), x), y), m(m(g(0, 0, 1), g(1, 0, 1), x), m(g(0, 1, 1), g(1, 1, 1), x), y), z)


def fbm(p, seed, o=6):
    return sum(noise3(p * 2 ** i + i * 7.3, seed + i) * .5 ** (i + 1) for i in range(o))


def evening(w=2048, sun=(.55, 1, .35)):
    h = w // 2
    # u runs like three.js equirectangular maps: direction = (cos(2pi(u-.5)) , y, sin(2pi(u-.5)))
    v, u = np.mgrid[0:h, 0:w] + .5
    th, ph = (.5 - v / h) * np.pi, (u / w - .5) * 2 * np.pi
    d = np.stack([np.cos(ph) * np.cos(th), np.sin(th), np.sin(ph) * np.cos(th)], -1)
    s = np.array(sun) / np.linalg.norm(sun)
    e, c = np.clip(d[..., 1], 0, 1), np.clip(d @ s, -1, 1)
    top, mid, low = np.array([.20, .37, .56]), np.array([.62, .66, .62]), np.array([1.0, .74, .47])
    col = low + (mid - low) * np.clip(e / .22, 0, 1)[..., None] ** .7
    col = col + (top - col) * np.clip((e - .08) / .7, 0, 1)[..., None] ** .8
    col += (np.array([1.0, .62, .3]) * (np.clip(c, 0, 1) ** 6 * .3)[..., None]) + np.array([1, .85, .6]) * (np.clip(c, 0, 1) ** 60 * .8)[..., None]
    q = d / (np.abs(d[..., 1:2]) + .22)
    q[..., 1] = 0
    a, b = fbm(q * np.array([1.1, 1, 1.5]) + 5, 11), fbm(q * np.array([1.1, 1, 1.5]) + 5 - s * .22, 11)
    cl = np.clip((a - .47) / .16, 0, 1) * np.clip(d[..., 1] / .07, 0, 1)
    shade = np.clip(.62 + (a - b) * -6, 0, 1)[..., None]
    cloud = np.array([.56, .47, .5]) + (np.array([1.12, .97, .8]) - np.array([.56, .47, .5])) * (1 - shade)
    col = col * (1 - cl[..., None] * .88) + cloud * cl[..., None] * .88
    # layered skyline of works and chimneys fading into haze
    r = np.random.default_rng(4)
    for far, base, tint in ((.8, .075, [.86, .67, .52]), (.5, .05, [.62, .48, .43]), (.2, .03, [.36, .3, .31])):
        line = np.zeros(w)
        x = 0
        while x < w:
            bw = int(r.integers(10, 46))
            hh = base * (.35 + r.random() * .9)
            line[x:x + bw] = np.maximum(line[x:x + bw], hh)
            if r.random() < .3:
                n = int(bw / 9) + 1
                for i in range(n):
                    seg = np.arange(9) / 9
                    line[x + i * 9:x + i * 9 + 9] = np.maximum(line[x + i * 9:x + i * 9 + 9], (hh + seg * .012)[:max(0, min(9, w - x - i * 9))])
            if r.random() < .28:
                cx = min(w - 5, x + bw // 2)
                line[cx:cx + 4] = hh + .05 + r.random() * .07
            x += bw
        inside = np.clip((line[None] - d[..., 1]) * h / 3, 0, 1)[..., None]
        col = col * (1 - inside) + np.array(tint) * inside
    col[d[..., 1] < 0] = [.45, .37, .31]
    Image.fromarray((np.clip(col, 0, 1) ** (1 / 1.0) * 255).astype('uint8')).save(OUT / 'sky.webp', quality=92)


def jungle(w=2048, sun=(.5, 1, -.42)):
    """Humid midday with towering clouds and hills of forest fading into mist."""
    h = w // 2
    v, u = np.mgrid[0:h, 0:w] + .5
    th, ph = (.5 - v / h) * np.pi, (u / w - .5) * 2 * np.pi
    d = np.stack([np.cos(ph) * np.cos(th), np.sin(th), np.sin(ph) * np.cos(th)], -1)
    s = np.array(sun) / np.linalg.norm(sun)
    e, c = np.clip(d[..., 1], 0, 1), np.clip(d @ s, 0, 1)
    top, mid, low = np.array([.17, .42, .66]), np.array([.52, .74, .82]), np.array([.88, .92, .84])
    col = low + (mid - low) * np.clip(e / .28, 0, 1)[..., None] ** .7
    col = col + (top - col) * np.clip((e - .1) / .75, 0, 1)[..., None] ** .8
    col += np.array([1, .9, .66]) * (c ** 8 * .16 + c ** 80 * .7)[..., None]
    q = d / (np.abs(d[..., 1:2]) + .3) * 1.2
    q[..., 1] = 0
    a, b = fbm(q + 15, 41), fbm(q + 15 - s * .25, 41)
    cl = np.clip((a - .5) / .12, 0, 1) * np.clip(d[..., 1] / .05, 0, 1)
    shade = np.clip(.55 + (a - b) * -6, 0, 1)[..., None]
    col = col * (1 - cl[..., None] * .92) + (np.array([1.05, 1.02, .95]) * (1 - shade) + np.array([.62, .7, .74]) * shade) * cl[..., None] * .92
    for k, (base, tint) in enumerate(((.17, [.66, .8, .76]), (.12, [.45, .62, .53]), (.075, [.26, .41, .28]))):
        ring = np.stack([np.cos(ph[0]), np.zeros(w), np.sin(ph[0])], -1)
        line = base * (.45 + fbm(ring * (2.2 + k) + 9 + k * 5, 60 + k) * 1.1) + fbm(ring * (26 + k * 14) + 40, 70 + k, 3) * .022 * (k + 1) ** .3
        inside = np.clip((line[None] - d[..., 1]) * h / 3, 0, 1)[..., None]
        fade = np.clip(d[..., 1] / base, 0, 1)[..., None]
        col = col * (1 - inside) + (np.array(tint) * fade + np.array([.7, .8, .72]) * (1 - fade) * (.5 - k * .12) + np.array(tint) * (1 - fade) * (.5 + k * .12)) * inside
    col[d[..., 1] < 0] = [.24, .32, .2]
    Image.fromarray((np.clip(col, 0, 1) * 255).astype('uint8')).save(OUT / 'sky_jungle.webp', quality=92)


if __name__ == '__main__':
    evening()
    jungle()
