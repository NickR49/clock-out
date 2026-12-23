"""The metro station: a tiled vault with green ironwork, two live tracks and a ticket hall upstairs."""
import math

import numpy as np

from build_map import sign

BOX = ((-45.2, -1.05, -15.9), (45.2, 9.3, 15.9))
STEEL, DARK, IRON, BRASS = ('steel', '#c9c6bf'), ('enamel', '#2f3638'), ('steel', '#5c5a57'), ('steel', '#d8a84a')
GREEN, DEEP, CREAM, YELLOW = ('enamel', '#35705f'), ('enamel', '#214a40'), ('enamel', '#d9d0b4'), ('enamel', '#d9a02c')
TILE, STONE, TERR = ('subway', '#ffffff'), ('concrete', '#c9c0ae'), ('terrazzo', '#ffffff')
TRIM = {0xb8432f: ('enamel', '#a83a28'), 0x3d73ad: ('enamel', '#33659b')}
VIEWS = [((-12, 1.7, 2.6), (12, 3.4, 5)), ((25, 6.2, 5), (-10, 2, -4)), ((3, 1.7, 13.6), (14, 1.6, 2)), ((-14, 1.7, 13), (2, 3, 16)), ((31, 1.7, -3), (18, 1.5, 6)), ((2, .4, 6.5), (36, 1.0, 6.5)), ((44, 6.2, 3), (36, 6, -4))]


def vault(z):
    return 9.38 - 1.75 * (abs(z) / 16) ** 3


def ceiling(k):
    zs = np.linspace(-16.1, 16.1, 29)
    x0 = -48
    prof = np.array([[z, vault(z)] for z in zs])
    for i in range(0, 96, 7):   # one bay at a time so the light map stays fine
        a, b = x0 + i, min(48, x0 + i + 7)
        V, N, F, L, d = [], [], [], [], 0
        for j, (z, y) in enumerate(prof):
            s = 3 * 1.75 * z * abs(z) / 16 ** 3
            n = np.array([0, -1, -s]) / math.hypot(1, s)
            d += 0 if j == 0 else math.dist(prof[j], prof[j - 1])
            V += [(a, y, z), (b, y, z)]
            N += [n, n]
            L += [(0, d), (b - a, d)]
        for j in range(len(prof) - 1):
            F.append([j * 2, j * 2 + 1, j * 2 + 3, j * 2 + 2])
        k.chart(TILE, V, N, F, L)
    for x in [s * (2 + 7 * i) for s in (1, -1) for i in range(7)]:   # ribs, riveted
        for w, h, m in ((.62, .3, GREEN), (.24, .46, DEEP)):
            p = [np.array([x, vault(z) - h / 2, z]) for z in zs]
            k.sweep(np.array(p), np.array([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]), m, smooth=False)
        for z in np.arange(-15.5, 15.6, 1.0):
            for q in (-.23, .23):
                k.bolt(x + q, vault(z) - .31, z, 'y', .03, GREEN)
        for sz in (1, -1):
            k.box(x, 6.9, sz * 15.75, .8, .95, .5, GREEN, b=.05)
            k.box(x, 6.75, sz * 15.72, .62, .16, .44, BRASS, b=.03)


def lamp_bar(k, x, z, y=8.35, n=4.2):
    """Twin tube light on rods."""
    k.box(x, y, z, n, .1, .34, CREAM, b=.03, whole=False)
    k.box(x, y + .1, z, n * .96, .08, .16, DARK, b=.02)
    for s in (-.09, .09):
        k.box(x, y - .055, z + s, n * .94, .055, .06, ('glow', '#ffe9c4', 9), b=0)
    for s in (-1, 1):
        k.box(x + s * n * .49, y - .07, z, .05, .15, .3, DARK, b=.01)
        k.tube(x + s * n * .36, (y + .18 + vault(z)) / 2, z, .016, vault(z) - y - .18, IRON, 'y', 6, b=0)


def globe(k, x, y, z, s=1.0):
    with k.at(x, y, z):
        k.lathe([(0, -.19 * s), (.12 * s, -.16 * s), (.19 * s, -.06 * s), (.2 * s, .03 * s), (.14 * s, .14 * s), (.07 * s, .19 * s)], ('glow', '#ffdca0', 7), 18)
        k.tube(0, .22 * s, 0, .085 * s, .09 * s, BRASS, 'y', 14)


def bench(k, x, z, face):
    with k.at(x, 0, z, ry=0 if face > 0 else math.pi):
        for i in range(5):
            k.box(0, .44, -.32 + i * .15, 2.36, .05, .125, ('planks', '#c99a6c'), b=.014)
        for i in range(3):
            with k.at(0, .62 + i * .165, .37 + i * .035, rx=.2):
                k.box(0, 0, 0, 2.36, .13, .045, ('planks', '#c99a6c'), b=.014)
        for q in (-1.05, 0, 1.05):
            k.box(q, .38, .02, .06, .06, .78, DEEP, b=.015)
            for zz in (-.3, .36):
                k.box(q, 0, zz, .07, .4, .07, DEEP, b=.015)
            with k.at(q, .72, .44, rx=.2):
                k.box(0, 0, 0, .06, .7, .05, DEEP, b=.015, base=False)
            k.pipe([(q, .44, -.34), (q, .7, -.3), (q, .72, .36)], .022, DEEP, seg=8) if q else None


def poster(k, name, x, y, z, ry, w=1.15, h=1.6):
    with k.at(x, y, z, ry=ry):
        k.box(0, -h / 2 - .07, .03, w + .16, h + .14, .06, BRASS, b=.015, skip='-z')
        k.box(0, -h / 2 - .02, .055, w + .05, h + .04, .03, DARK, b=0, skip='-z')
        sign(k, name, 0, 0, .074, w, h)


def stair(k, p, m=('concrete', '#c6beae'), nose=YELLOW, low=None):
    fr = -1 if p.x > 0 else 1
    k.box(p.x, p.y, p.z, p.w, p.h, p.d, m, b=.012, skip='-y')
    k.box(p.x + fr * (p.w / 2 - .035), p.y + p.h - .012, p.z, .06, .018, p.d - .1, nose, b=.004, skip='-y')


def handrail(k, a, b, m=BRASS, posts=5, h=.95):
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    e = np.array([np.sign(d[0]) * .3, 0, 0])
    k.pipe([a + [0, h, 0] - e, a + [0, h, 0], b + [0, h, 0], b + [0, h, 0] + e], .032, m, seg=10)
    k.pipe([a + [0, h * .55, 0], b + [0, h * .55, 0]], .02, DEEP, seg=8)
    for i in range(posts):
        q = a + d * i / (posts - 1)
        k.tube(q[0], q[1] + h / 2, q[2], .024, h, DEEP, 'y', 8, b=0)


def build(k, parts, generic):
    for p in parts:
        x, y, z = p.x, p.y, p.z
        s, sz = (1 if p.flip > 0 else -1), (1 if (p.z or 0) > 0 else -1)
        trim = TRIM.get(p.c)
        if p.t == 'pane':
            continue
        if p.t != 'box':
            generic(k, p)
        elif p.k == 'gravel':
            for sg in (1, -1):
                for i in range(-5, 5):
                    k.box(i * 13 + 6.5, -2.2, sg * 6.5, 13, 1.03, 5.2, ('gravel', '#ffffff'), b=0, skip='-y+x-x+z-z')
        elif p.k == 'tile':
            k.scale = 1.3
            k.box(x, y, z, p.w, 1.2, p.d, TERR, b=0, skip='-y+z-z')
            k.scale = 1
            for e in ((1, -1) if p.d == 8 else (-sz,)):   # coping, tactile strip and the brick face under it
                zz = z + e * p.d / 2
                k.box(0, -.16, zz - e * .16, 73, .165, .42, STONE, b=.03)
                k.box(0, -1.2, zz - e * .13, 73, 1.05, .26, ('brick', '#a89a90'), b=0, skip='-y+y')
                k.box(0, 0, zz - e * .62, 72.4, .012, .42, ('enamel', '#d9a02c'), b=.004, skip='-y')
                for i in range(181):
                    for j in (-.12, 0, .12):
                        k.box(-36 + i * .4, .011, zz - e * .62 + j, .3, .008, .05, ('enamel', '#e3b03c'), b=.003, skip='-y')
                k.pipe([(-37, -.45, zz + e * .03), (37, -.45, zz + e * .03)], .035, DARK, seg=8)
                k.pipe([(-37, -.56, zz + e * .03), (37, -.56, zz + e * .03)], .025, ('enamel', '#7a3a2c'), seg=8)
        elif p.is_('slab', 100):
            ceiling(k)
        elif p.is_('plain', 7, .03):
            k.box(0, 0, 0, 7, .03, 7, YELLOW, b=.01, skip='-y')
        elif p.is_('panel', 6.3, .04):
            k.box(0, .012, 0, 6.3, .045, 6.3, ('tread', '#ffffff'), b=.01, skip='-y')
        elif p.is_('subway', 96):
            for i in range(-7, 7):
                k.box(i * 7 + 3.5, -.0, z, 7, 9.4, 1, TILE, b=0, skip='-y+y+x-x')
            zz = sz * 16.08
            k.box(0, 0, zz, 96, .28, .12, DEEP, b=.02, skip='-y')
            k.box(0, 1.32, zz, 96, .09, .12, BRASS, b=.02)
            for i in range(-32, 32):   # panelled dado
                k.box(i * 1.5 + .75, .3, zz + sz * .02, 1.44, 1.0, .1, GREEN, b=.03)
        elif p.is_('plain', 96, .5):
            pass
        elif p.is_('plain', 96, .3):
            k.box(0, 6.45, sz * 16.02, 96, .4, .16, GREEN, b=.03)
            k.box(0, 6.85, sz * 15.98, 96, .07, .24, BRASS, b=.02)
        elif p.is_('plain', 72.6):
            pass
        elif p.is_('panel', 130):
            for w, h, yy in ((.16, .03, -1.17), (.035, .12, -1.14), (.08, .05, -1.03)):
                k.box(0, yy, z, 130, h, w, IRON if h > .04 else ('rust', '#b8aaa0'), b=.008)
        elif p.k == 'planks' and p.w == .35:
            c = k.rng.choice(['#6b5a4c', '#5b4d42', '#7a6858'])
            k.box(x, -1.27, z, .3, .13, 2.6, ('planks', c), b=.02, skip='-y')
            for q in (-.8, .8):
                k.box(x, -1.14, z + q, .22, .02, .32, ('rust', '#ffffff'), b=.005)
        elif p.is_('subway', .8, 4.3):
            k.box(x, 0, z, .8, 4.3, p.d, TILE, b=.02, skip='-y')
            for e in (1, -1):
                k.box(x, 0, z + e * p.d / 2, .92, 4.3, .22, GREEN, b=.05, skip='-y')
        elif p.k == 'plain' and p.w == .5 and p.d == 5:   # tunnel portal in the team colour
            k.box(x, 3.25, z, .7, 1.1, 5.1, trim, b=.05)
            k.box(x - s * .33, 3.62, z, .1, .4, 2.2, CREAM, b=.02)
            for q in (-1.9, 1.9):
                for yy in (3.4, 4.1):
                    k.bolt(x - s * .36, yy, z + q, 'x', .05, BRASS)
        elif p.is_('panel', 30, 5.5):   # tunnel walls: rings of cast iron
            k.box(x, y, z, 30, 5.5, .5, ('concrete', '#8d877c'), b=0, skip='-y+y')
            q = 1 if (abs(z) < 6.5) else -1
            q *= sz
            for i in range(11):
                k.box(x - 14 + i * 2.8, -1.2, z + q * .3, .3, 5.4, .16, ('rust', '#9a8c82'), b=.03, skip='-y')
            for yy, r in ((.2, .05), (.4, .04), (.58, .03), (2.6, .09)):
                k.pipe([(x - 15, yy, z + q * .4), (x + 15, yy, z + q * .4)], r, DARK, seg=8)
            if abs(z) < 6.5:   # one roof per tunnel, with a string of work lights
                k.box(x, 4.25, sz * 6.5, 30, .4, 5.4, ('concrete', '#8d877c'), b=0, skip='+y')
                for i in range(4):
                    k.box(x - 12 + i * 7, 4.1, sz * 6.5, .5, .1, .16, ('glow', '#ffbe72', 6), b=0)
        elif p.k == 'glow' and p.w == .5 and p.h == 5.5:
            k.box(x, y, z, .5, 5.5, 6, ('enamel', '#0b0c0d'), b=0)
        elif p.k == 'glow' and p.w == .15:   # signals
            with k.at(x - s * .02, 0, z, ry=-s * math.pi / 2):
                k.box(0, 1.9, 0, .34, .98, .18, DARK, b=.03)
                for i, (c, on) in enumerate((('#ff3b20', 9), ('#4a3a16', .3), ('#173a22', .3))):
                    k.tube(0, 2.7 - i * .29, .1, .095, .03, ('glow', c, on), 'z', 16, b=0)
                    k.box(0, 2.8 - i * .29, .16, .24, .025, .16, DARK, b=.008)
                k.pipe([(0, 1.9, 0), (0, -1.1, 0)], .035, IRON, seg=8)
        elif p.is_('slab', 14.8):   # mezzanine
            k.box(x, 4.2, z, 14.8, .3, 32.4, TERR, b=0, skip='-y')
            k.box(x, 4.12, z, 14.6, .12, 32.2, CREAM, b=0, skip='+y')
            for i in range(9):
                k.ibeam((x - 7.2, 4.0, -14.4 + i * 3.6), (x + 7.2, 4.0, -14.4 + i * 3.6), .3, .2, GREEN)
            for q in (-3.6, 3.6):
                k.ibeam((x + q, 3.98, -16), (x + q, 3.98, 16), .34, .24, DEEP)
        elif p.is_('plain', .3, .5):
            k.box(x, 4.02, z, .34, .52, 32.4, trim, b=.05)
            k.box(x - s * .15, 4.18, z, .08, .06, 32.4, BRASS, b=.015)
        elif p.k == 'slab' and p.w == .45:
            stair(k, p)
        elif p.is_('panel', .2, .95):   # balustrade
            k.box(x, 4.5, z, .16, .14, 10, DEEP, b=.03, skip='-y')
            for i in range(41):
                zz = z - 4.9 + i * .245
                k.box(x, 4.62, zz, .045, .72, .045, GREEN, b=.01)
                if i % 4 == 2:
                    k.wheel(x, 5.0, zz, .11, BRASS, 'x', 4, .02)
            for i in range(6):
                k.box(x, 4.5, z - 5 + i * 2, .18, .92, .18, GREEN, b=.03)
        elif p.is_('plain', .3, .1, 10):
            k.box(x, 5.38, z, .26, .09, 10.1, ('planks', '#8a5a3a'), b=.035)
        elif p.is_('panel', 1.7, 1.1, .5):   # turnstiles
            with k.at(x, 4.5, z, ry=0 if s > 0 else math.pi):
                k.box(0, 0, 0, 1.7, 1.02, .42, ('steel', '#b9b6ae'), b=.05, skip='-y')
                k.box(0, .98, 0, 1.74, .1, .5, trim or DARK, b=.035)
                k.box(0, 0, 0, 1.76, .12, .48, DARK, b=.02, skip='-y')
                for e in (.215, -.215):
                    k.box(0, .3, e, 1.2, .5, .02, ('panel', '#8a8f8e'), b=.008)
                k.box(-.72, 1.07, 0, .22, .05, .3, DARK, b=.015)
                k.box(-.72, 1.115, 0, .16, .012, .22, ('glow', '#7dff9a', 4), b=0)
                k.tube(.2, .82, .29, .07, .16, STEEL, 'z', 14)
                for i in range(3):
                    a = i * 2.094 + .5
                    k.pipe([(.2, .82, .36), (.2 + math.cos(a) * .3, .82 + math.sin(a) * .3, .42)], .02, STEEL, seg=8)
        elif p.is_('plain', 1.7, .1, .55) or p.k == 'glow' and p.w == .06 and p.h == .2:
            pass
        elif p.is_('slab', 10, .3):
            k.box(x, 4.2, z, 10, .3, 19, TERR, b=0)
        elif p.is_('plain', .7, 2.1, 1.7):
            import map_factory
            with k.at(0, p.y, 0):
                map_factory.lockers(k, p, trim)
        elif p.k == 'planks' and p.w == 1:
            k.box(x, y + .42, z, 1, .08, 5, ('planks', '#ffffff'), b=.02)
            for q in (-2, 0, 2):
                k.box(x, y, z + q, .8, .42, .1, DARK, b=.02)
        elif p.k == 'subway' and p.w == .9:   # great columns
            k.box(x, .5, z, .9, 7.3, .9, TILE, b=.1, skip='-y')
            for yy in (1.7, 6.2):
                k.box(x, yy, z, .95, .16, .95, BRASS, b=.03)
        elif p.is_('plain', 1.1, .5, 1.1):
            k.box(x, 0, z, 1.12, .42, 1.12, DEEP, b=.06, skip='-y')
            k.box(x, .4, z, 1.0, .14, 1.0, GREEN, b=.05)
        elif p.is_('plain', 1.5, .8, 1.5):
            for i, w in enumerate((1.0, 1.2, 1.46)):
                k.box(x, 7.75 + i * .42, z, w, .44, w, (GREEN, DEEP, GREEN)[i], b=.06)
            for e in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                globe(k, x + e[0] * .72, 5.6, z + e[1] * .72)
                k.pipe([(x + e[0] * .45, 5.35, z + e[1] * .45), (x + e[0] * .72, 5.35, z + e[1] * .72), (x + e[0] * .72, 5.45, z + e[1] * .72)], .025, BRASS, seg=8)
        elif p.k == 'plain' and p.w in (.7, .8) and p.h > 4:   # riveted iron columns
            w = p.w
            for e in (1, -1):
                k.box(x + e * w * .43, 0, z, w * .14, p.h, w, GREEN, b=.02, skip='-y')
            k.box(x, 0, z, w * .8, p.h, w * .3, DEEP, b=0, skip='-y')
            for yy in np.arange(.5, p.h - .3, .32):
                for e in (1, -1):
                    for q in (-.3, .3):
                        k.bolt(x + e * w * .5, yy, z + q * w, 'x', .026, GREEN)
            for i in range(int(p.h / .8)):
                with k.at(x, .7 + i * .8, z):
                    for e in (1, -1):
                        k.angle((-w * .36, -.3, e * w * .47), (w * .36, .3, e * w * .47), .06, GREEN)
            k.box(x, 0, z, w + .22, .16, w + .22, DEEP, b=.03, skip='-y')
            k.box(x, .16, z, w + .1, .14, w + .1, GREEN, b=.03)
            k.box(x, p.h - .28 if p.h < 5 else 8.0, z, w + .3, .26, w + .3, DEEP, b=.04)
        elif p.k == 'slab' and p.w == 1.8:
            k.box(x, y, z, 1.8, p.h, p.d, STONE, b=.03, skip='-y')
        elif p.is_('plain', 3.4, 2.7):   # newspaper kiosk
            with k.at(x, 0, z, ry=0 if s > 0 else math.pi):
                k.box(0, 0, 0, 3.4, .95, 2.6, trim, b=.06, skip='-y')
                k.box(0, 0, 0, 3.5, .14, 2.7, DARK, b=.03, skip='-y')
                for i in range(6):
                    k.box(-1.4 + i * .56, .24, -1.31, .48, .58, .04, CREAM if i % 2 else trim, b=.015)
                k.box(0, .95, .15, 3.3, 1.75, 2.2, ('planks', '#7a5a42'), b=0)
                for e in (1, -1):
                    k.box(e * 1.6, .95, -1.1, .16, 1.75, .3, trim, b=.03)
                k.box(0, .95, -1.12, 3.5, .1, .55, ('planks', '#a87a52'), b=.03)
                k.box(0, 2.6, 0, 3.6, .14, 2.8, trim, b=.04)
                for i in range(12):   # striped awning
                    with k.at(-1.76 + i * .32, 2.62, -1.3, rx=-.55):
                        k.box(0, -.03, -.36, .315, .04, .85, CREAM if i % 2 else trim, b=.01)
                for r in range(3):
                    k.box(0, 1.32 + r * .4, -1.0, 3.0, .03, .16, ('planks', '#a87a52'), b=.008)
                    for i in range(9):
                        c = k.rng.choice(['#b8432f', '#2f6b8a', '#d8b04a', '#e8dcc0', '#4a7a4c', '#6a4a7a'])
                        with k.at(-1.32 + i * .33, 1.35 + r * .4, -1.03, rx=.12):
                            k.box(0, 0, 0, .25, .31, .015, ('enamel', c), b=.003)
                k.box(0, 2.42, -1.0, 2.7, .06, .08, ('glow', '#ffdca0', 9), b=0)
        elif p.is_('plain', 3.9) or p.k == 'glow' and p.w == 2.6:
            pass
        elif p.k in ('plain', 'panel') and p.is_(None, 1.4, 2.2, 1.1):   # vending and ticket machines
            m = trim or ('steel', '#a9a69e')
            with k.at(x, 0, z, ry=0 if s > 0 else math.pi):
                k.box(0, .08, 0, 1.4, 2.12, 1.05, m, b=.07)
                k.box(0, 0, 0, 1.3, .1, 1.0, DARK, b=0)
                if trim:
                    k.box(-.16, .72, -.52, .95, 1.3, .05, DARK, b=.02)
                    k.box(-.16, .78, -.53, .85, 1.18, .02, ('glow', '#bdf3ff', 1.6), b=0)
                    for r in range(4):
                        k.box(-.16, .8 + r * .29, -.55, .84, .02, .05, STEEL, b=.004)
                        for i in range(5):
                            k.tube(-.5 + i * .17, .91 + r * .29, -.57, .05, .19, ('enamel', ['#c22a1c', '#2f8a5a', '#e3a82e', '#e8dcc0'][(i + r) % 4]), 'y', 12, b=.012)
                    k.box(.5, 1.2, -.53, .24, .5, .04, STEEL, b=.01)
                    k.box(-.16, .3, -.53, .7, .24, .05, DARK, b=.02)
                else:
                    with k.at(0, 1.55, -.535, ry=math.pi):
                        sign(k, 'screen', 0, 0, .0, .8, .46)
                    k.box(0, .95, -.55, 1.1, .1, .2, DARK, b=.02)
                    for i in range(6):
                        k.box(-.35 + i * .14, 1.17, -.535, .09, .07, .04, BRASS, b=.01)
                    k.box(0, .45, -.53, .8, .2, .04, DARK, b=.02)
                k.box(0, 2.0, -.5, 1.3, .16, .1, BRASS, b=.03)
        elif p.k == 'planks' and p.w == 2.4:
            if p.h == .5:
                bench(k, x, z, s)
        elif p.is_('panel', .5, 2.3, 2.6):   # lit map board
            k.box(x, 0, z, .3, .3, 2.6, DEEP, b=.03, skip='-y')
            k.box(x, .3, z, .34, 1.95, 2.5, GREEN, b=.04)
            k.box(x, 2.2, z, .5, .12, 2.7, BRASS, b=.04)
            for e in (1, -1):
                with k.at(x + e * .172, 1.28, z, ry=e * math.pi / 2):
                    k.box(0, -.82, .0, 2.3, 1.64, .02, BRASS, b=.008)
                    sign(k, 'map', 0, 0, .014, 2.2, 1.5)
                k.box(x + e * .24, 2.13, z, .06, .05, 2.2, ('glow', '#ffe6b8', 8), b=0)
        elif p.k == 'glow' and p.w == .06:
            pass
        elif p.is_('panel', .6, .7, 33):
            pass
        elif p.k == 'glow' and p.w == 4.4:
            lamp_bar(k, x, z, 8.3 if abs(z) < 1 else 7.6)
        else:
            generic(k, p)
    dress(k)


def dress(k):
    r = k.rng
    for s in (1, -1):
        with k.at(ry=0 if s > 0 else math.pi):
            for z in (13.6, -13.6):
                for e in (1.68, -1.68):
                    if abs(z + e) < 15.4:
                        handrail(k, (15.4, .15, z + e), (21.9, 4.5, z + e))
            for e in (1.58, -1.58):
                handrail(k, (15.4, .15, e), (21.9, 4.5, e))
            # posters, clocks and cable runs along the side wall
            for x, n in ((-30, 'p4'), (-26.5, 'p1'), (-23, 'p2' if s > 0 else 'p3'), (-4.2, 'p4'), (11.4, 'p5'), (31, 'p1'), (33.4, 'p4')):
                poster(k, n, x, 2.75, 15.99, math.pi)
            for x in (-18.5, 4.8, 22.6):
                with k.at(x, 5.2, 15.6, ry=math.pi):
                    k.tube(0, 0, 0, .52, .16, DEEP, 'z', 30)
                    k.tube(0, 0, .085, .47, .02, BRASS, 'z', 30)
                    sign(k, 'clock', 0, 0, .1, .8, .8)
                k.box(x, 5.0, 15.85, .1, .1, .5, DEEP, b=.02)
            for x in np.arange(-33, 36, 7.5):
                globe(k, float(x), 3.9, 15.55, .9)
                k.pipe([(x, 3.62, 16.0), (x, 3.62, 15.55), (x, 3.72, 15.55)], .03, BRASS, seg=8)
            for yy, q in ((7.25, .07), (7.42, .05), (7.55, .035)):
                k.pipe([(-47, yy, 15.8), (47, yy, 15.8)], q, ('enamel', '#8a5a3a') if q == .05 else DEEP, seg=10, flange=IRON if q > .06 else None, every=5)
            # hanging direction signs over the island platform
            for x, n in ((-10, 'WAY OUT'), (9.8, 'LINE 9')):
                k.box(x, 3.62, 0, .2, .78, 3.0, DEEP, b=.04)
                for e in (1, -1):
                    with k.at(x + e * .105, 4.01, 0, ry=e * math.pi / 2):
                        sign(k, n, 0, 0, 0, 2.4, .72)
                    k.tube(x, 6.6, e * 1.2, .02, 4.6, IRON, 'y', 6, b=0)
            # bins, fire points and a cleaning cart
            for x, z in ((-3.4, 15.3), (15.0, 11.2), (30.5, 15.4)):
                with k.at(x, 0, z):
                    k.lathe([(0, 0), (.24, 0), (.26, .05), (.28, .7), (.3, .72), (.3, .78), (.2, .86), (0, .88)], GREEN, 20)
                    for a in range(12):
                        with k.at(ry=a * math.pi / 6):
                            k.box(0, .1, .275, .05, .56, .02, DEEP, b=.006)
            for x in (-16.4, 20.5):
                k.box(x, 1.45, 15.95, .8, .95, .22, ('enamel', '#a83a28'), b=.03)
                k.box(x, 1.52, 15.83, .66, .8, .02, STEEL, b=.008)
                k.wheel(x, 1.92, 15.8, .2, ('enamel', '#d8482f'), 'z', 6, .025)
            for x in (28.3, 34.6):   # luggage on the mezzanine
                for i in range(2):
                    c = r.choice(['#6a4630', '#3f4f5a', '#7a3a2c'])
                    with k.at(x + i * .75, 4.5, -15.3, ry=r.random() - .5):
                        k.box(0, .03, 0, .62, .42 + .14 * i, .24, ('enamel', c), b=.05)
                        for q in (-.2, .2):
                            k.box(q, .02, 0, .05, .44 + .14 * i, .255, ('planks', '#8a6a4a'), b=.01)
                        k.box(0, .46 + .14 * i, 0, .16, .05, .03, BRASS, b=.012)
            for x in (25, 29.4, 33.8):   # lights under and over the mezzanine
                k.box(x, 3.66, 0, 1.6, .08, .3, CREAM, b=.02)
                k.box(x, 3.63, 0, 1.5, .035, .2, ('glow', '#ffd9a0', 9), b=0)
                for z in (-12.6, 12.6):
                    k.box(x, 3.66, z, 1.6, .08, .3, CREAM, b=.02)
                    k.box(x, 3.63, z, 1.5, .035, .2, ('glow', '#ffd9a0', 9), b=0)
            for z in (-4, 4):   # the locker room
                k.box(41, 8.55, z, 2.6, .1, .34, CREAM, b=.02)
                k.box(41, 8.5, z, 2.5, .055, .2, ('glow', '#ffe9c4', 9), b=0)
            k.box(41, 9.0, 0, 9.4, .3, 19, CREAM, b=0, skip='+y')
            sign_y = 6.3
            with k.at(45.33, sign_y, 0, ry=-math.pi / 2):
                sign(k, 'p2' if s > 0 else 'p3', 0, 0, .01, .95, 1.33)
            # rubbish and puddled newspapers on the track
            for i in range(26):
                a = r.random(3)
                with k.at(-36 + a[0] * 72, -1.15, 5.0 + a[1] * 3, ry=a[2] * 6):
                    k.box(0, 0, 0, .22, .006, .3, ('enamel', r.choice(['#cfc6ac', '#b8ae94', '#8a3a2c'])), b=0, skip='-y')


def train(k):
    """The train, 32 m of it, centred on the origin with the platform at y = 0."""
    W, H = 1.42, 2.42
    red, cream, roof = ('enamel', '#a5382a'), ('enamel', '#e0d5b8'), ('enamel', '#7b8283')
    for c in (-8.05, 8.05):
        with k.at(c, 0, 0):
            prof = [(-W, -.35), (-W, .85), (-W, .85), (-W, 1.9)] + [(-W + .5 - .5 * math.cos(a), 1.9 + .55 * math.sin(a)) for a in np.linspace(.2, math.pi / 2, 6)]
            prof += [(-x, y) for x, y in prof[::-1]]
            L = 15.6
            for i in range(len(prof) - 1):
                (z0, y0), (z1, y1) = prof[i], prof[i + 1]
                if math.dist((z0, y0), (z1, y1)) < 1e-6:
                    continue
                n = np.array([0, z1 - z0, -(y1 - y0)])
                n = -n / np.linalg.norm(n) if (n @ np.array([0, (y0 + y1) / 2 - .9, (z0 + z1) / 2])) < 0 else n / np.linalg.norm(n)
                m = red if max(y0, y1) < .9 else roof if min(y0, y1) > 1.95 or abs(z0 + z1) < .1 else cream
                q = [(-L / 2, y0, z0), (L / 2, y0, z0), (L / 2, y1, z1), (-L / 2, y1, z1)]
                front = np.cross(np.subtract(q[1], q[0]), np.subtract(q[2], q[0])) @ n > 0
                k.plane(q if front else q[::-1], m)
            for e in (1, -1):
                z = e * (W + .012)
                k.box(0, .84, z, L, .07, .05, BRASS, b=.012)
                k.box(0, -.38, z, L, .1, .06, DARK, b=.015)
                for i in range(-3, 4):
                    if i % 3 == 0 and i:   # doors
                        for q in (-.42, .42):
                            k.box(i * 2.05 + q, -.32, z, .82, 2.12, .05, red, b=.02)
                            k.box(i * 2.05 + q, .95, z + e * .012, .56, .72, .05, ('glow', '#ffd89c', .8), b=0)
                            k.box(i * 2.05 + q, .9, z + e * .004, .66, .82, .05, DARK, b=.02)
                    else:
                        k.box(i * 2.05, .92, z, 1.5, .88, .05, DARK, b=.03)
                        k.box(i * 2.05, .98, z + e * .012, 1.38, .76, .05, ('glow', '#ffd89c', .8), b=0)
                        k.box(i * 2.05, 1.52, z + e * .02, 1.4, .025, .05, DARK, b=0)
                for q in (-5.4, 5.4):
                    k.box(q, -.95, e * .95, 2.9, .42, .18, DARK, b=.04)
                    for w in (-.85, .85):
                        k.tube(q + w, -.72, e * .78, .4, .12, IRON, 'z', 22)
                        k.tube(q + w, -.72, e * .98, .13, .2, STEEL, 'z', 12)
            k.box(0, -.75, 0, 6, .5, 2.2, DARK, b=.05)
            for i in range(-2, 3):
                k.box(i * 3, 2.42, 0, 1.4, .16, 1.2, ('steel', '#8d8b86'), b=.05)
            for e in (1, -1):   # end faces
                x = e * L / 2
                k.box(x, -.38, 0, .16, 2.4, W * 2 - .06, red, b=.05)
                cap = [(x, y, z) for z, y in prof if y > 1.89]   # the arch over the cab
                k.plane(cap if e > 0 else cap[::-1], roof)
                k.box(x + e * .1, 1.98, 0, .06, .1, 1.0, ('glow', '#ffe2ac', 3), b=.01)
                k.box(x + e * .05, 1.02, 0, .12, .86, 2.3, DARK, b=.04)
                k.box(x + e * .065, 1.08, 0, .12, .74, 2.18, ('steel', '#22303a'), b=.02)
                k.box(x + e * .06, .5, 0, .12, .34, 2.3, cream, b=.03)
                for q in (-.95, .95):
                    k.tube(x + e * .1, .16, q, .19, .14, STEEL, 'x', 20)
                    k.tube(x + e * .175, .16, q, .15, .02, ('glow', '#fff3d0', 15) if e * c > 0 else ('glow', '#5a1008', 1), 'x', 20, b=0)
                k.box(x + e * .2, -.55, 0, .3, .22, 1.7, IRON, b=.05)
                with k.at(x + e * .125, .67, 0, ry=e * math.pi / 2):
                    sign(k, 'LINE 9', 0, 0, 0, 1.1, .3)


def light(G, lay, part):
    G.sky(.05, None, '#5a6266')
    for s in (1, -1):
        for x in (5.5, 12.5, 19.5, 26.5, 33.5):
            for z in (0, 12.6):
                y = 8.2 if z == 0 else 7.5
                if x < 21 or z == 0:
                    G.lamp('AREA', (x * s, y, z * s), '#fff0dc', 1000, (4, .3), rot=(0, -1, 0))
                    G.lamp('AREA', (x * s, y + .3, z * s), '#ffe8cc', 420, (4, .3), rot=(0, 1, 0))
        for z in (-12.6, 12.6):
            G.lamp('AREA', (29 * s, 3.5, z), '#ffdcae', 320, (9, 2), rot=(0, -1, 0))
        G.lamp('AREA', (29 * s, 3.5, 0), '#ffdcae', 260, (9, 2), rot=(0, -1, 0))
        G.lamp('AREA', (41 * s, 8.4, 0), '#fff0dc', 260, (5, 9), rot=(0, -1, 0))


PROPS = {'train': train}
