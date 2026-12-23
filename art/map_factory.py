"""Dressing for the factory. The layout says where things stand, this file says what they are."""
import math

import numpy as np

from build_map import sign

SUN = dict(dir=[.55, 1, .35], e=np.array([6.6, 4.75, 2.95]))
SKY = 1.5
BOX = ((-41.4, .25, -23.6), (41.4, 11, 23.6))
STEEL, DARK, IRON = ('steel', '#c9c6bf'), ('enamel', '#33383a'), ('steel', '#5c5a57')
GREEN, CREAM, BRASS = ('enamel', '#48604f'), ('enamel', '#c9bb98'), ('steel', '#d8a84a')
TRIM = {0xb8432f: ('enamel', '#a83a28'), 0x3d73ad: ('enamel', '#33659b')}
VIEWS = [((30, 1.7, 12), (10, 2.2, 5)), ((-3, 5.3, 18.6), (8, 1.5, 0)), ((17, 1.7, -14), (0, 2.5, 2)), ((2, 1.7, 14.5), (14, 2.4, 6)), ((-15, 1.7, 1), (0, 2, -3)), ((31, 1.7, 16), (38, 2, 18.5))]


def window(k, x, y, z, s, w=5, h=3):
    """Steel framed factory window in the long walls. s is +1 for the wall at positive z."""
    with k.at(x, y, z, ry=math.pi if s > 0 else 0):
        k.box(0, -.32, .12, w + .5, .2, .42, ('concrete', '#c9bfae'), b=.03)
        k.box(0, h + .02, .06, w + .4, .34, .24, ('concrete', '#c9bfae'), b=.03)
        for sx in (1, -1):
            k.box(sx * (w / 2 + .04), 0, .06, .12, h, .16, DARK, b=.01)
        k.box(0, -.08, .06, w, .1, .16, DARK, b=.01)
        k.box(0, h - .04, .06, w, .1, .16, DARK, b=.01)
        nx, ny = 8, 4
        for i in range(1, nx):
            k.box(-w / 2 + w * i / nx, 0, .05, .035 if i % 4 else .07, h, .05, DARK, b=0, skip='-z')
        for j in range(1, ny):
            k.box(0, h * j / ny - .017, .05, w, .035, .055, DARK, b=0, skip='-z')
        for i in range(nx):
            for j in range(ny):
                q = k.rng.random()
                x0, x1, y0, y1 = -w / 2 + w * i / nx, -w / 2 + w * (i + 1) / nx, h * j / ny, h * (j + 1) / ny
                g = ('glow', '#ffd9a0', 3.2) if q < .62 else ('glow', '#f0c489', 2.2) if q < .86 else ('glow', '#cfe0dc', 2.6) if q < .94 else ('glow', '#6b5a48', .7)
                k.plane([(x0, y0, .02), (x1, y0, .02), (x1, y1, .02), (x0, y1, .02)], g)


def truss(k, x):
    """Riveted roof truss spanning the hall."""
    top, bot = 10.75, 9.55
    k.ibeam((x, top, -24.4), (x, top, 24.4), .3, .24, DARK)
    k.ibeam((x, bot, -24.4), (x, bot, 24.4), .2, .2, DARK)
    n = 16
    for i in range(n):
        a, b = -24 + 48 * i / n, -24 + 48 * (i + 1) / n
        k.angle((x, bot + .08, a), (x, top - .12, (a + b) / 2), .09, DARK)
        k.angle((x, top - .12, (a + b) / 2), (x, bot + .08, b), .09, DARK)
        k.box(x, bot + .02, a, .05, .3, .42, DARK, b=0)
        for dz in (-.14, 0, .14):
            k.bolt(x + .035, bot + .24, a + dz, 'x', .022, DARK)


def timber(k, p, t):
    """Wooden partition: individual boards on a frame, or bolted steel sheet on the blue side."""
    red = p.k == 'planks'
    k.box(p.x, p.y, p.z, p.w * .5, p.h, p.d, ('planks', '#6d5a4c') if red else ('enamel', '#4d5d69'), b=0)
    n = max(1, round(p.d / (.24 if red else 1.2)))
    bw = p.d / n
    for s in (1, -1):
        for i in range(n):
            z = p.z - p.d / 2 + bw * (i + .5)
            if red:
                j = k.rng.random(3)
                tint = '#%02x%02x%02x' % tuple(int(v * (.72 + j[0] * .34)) for v in (214, 172, 138))
                top = 0 if p.h < 1.5 else j[1] * .02
                k.box(p.x + s * (p.w * .5 - .055 + j[2] * .016), p.y, z, .05, p.h - top, bw - .012, ('planks', tint), b=.006, skip='-y' + ('-x' if s > 0 else '+x'))
            else:
                k.box(p.x + s * (p.w * .5 - .05), p.y, z, .06, p.h, bw - .02, ('panel', '#7f95a6'), b=.02, skip='-y' + ('-x' if s > 0 else '+x'))
        rows = [.12, p.h - .16] if p.h < 4 else [.12, p.h / 2, p.h - .16]
        if p.h > 1.5:
            for y in rows:
                k.box(p.x + s * (p.w * .5 + .02), p.y + y - .1, p.z, .07, .2, p.d, ('planks', '#7e6654') if red else DARK, b=.015, skip='-x' if s > 0 else '+x')
                for i in range(max(2, int(p.d / .8))):
                    k.bolt(p.x + s * (p.w * .5 + .06), p.y + y, p.z - p.d / 2 + .3 + i * .8, 'x', .026)


def press(k, x, z, s):
    """Stamping press: cast frame, flywheel, ram and a control box."""
    M, D = ('enamel', '#4f6a63'), ('steel', '#77736b')
    with k.at(x, 0, z, ry=0 if s > 0 else math.pi):
        k.box(0, 0, 0, 5, .95, 3.6, M, b=.09, skip='-y')
        k.box(0, .0, 0, 5.1, .16, 3.7, ('hazard', '#ffffff'), b=.02, skip='-y')
        k.box(0, .95, 0, 4.9, .15, 3.5, D, b=.03)
        for i in range(-2, 3):
            k.box(i * .8, 1.09, -.3, .08, .025, 2.4, ('enamel', '#1f1f1e'), b=0)
        k.box(0, 1.1, 1.5, 5, 3.4, .7, M, b=.08)
        for sx in (1, -1):
            k.box(sx * 2.05, 1.1, .35, .8, 2.3, 1.7, M, b=.1)
            k.tube(sx * 2.05, 2.3, -.52, .17, 2.4, D, 'y', 18)
            for y in (1.35, 2.2, 3.0):
                for zz in (-.2, .4, .95):
                    k.bolt(sx * 2.46, y, zz, 'x', .045)
        k.box(0, 3.4, .15, 4.6, 1.15, 2.7, M, b=.12)
        k.box(0, 3.62, -1.22, 3.2, .62, .06, ('enamel', '#b8432f' if s > 0 else '#33659b'), b=.02)
        k.box(0, 2.35, -.2, 2.3, .55, 1.6, D, b=.05)
        k.box(0, 2.1, -.2, 1.7, .27, 1.2, ('steel', '#a9a59b'), b=.03)
        for sx in (-.7, .7):
            k.tube(sx, 3.05, -.2, .2, .9, ('steel', '#d5d2c9'), 'y', 20)
            k.tube(sx, 3.36, -.2, .28, .12, D, 'y', 20)
        k.wheel(2.62, 3.55, .5, .62, ('steel', '#8b4a38'), 'x', 6, .07)
        k.tube(2.4, 3.55, .5, .12, .5, D, 'x', 14)
        k.box(2.0, 1.4, -.62, .5, .75, .24, CREAM, b=.03)
        for i, c in enumerate(('#ff4a2a', '#ffb53a', '#6dff7a')):
            k.tube(1.86 + i * .14, 1.98, -.75, .035, .04, ('glow', c, 5), 'z', 10, b=.006)
        k.tube(2.0, 1.68, -.75, .08, .05, ('enamel', '#c22a1c'), 'z', 14)
        # drive side: guarded motor, louvres and service hatch
        k.box(-1.35, 1.35, 1.93, 1.5, 1.5, .12, ('panel', '#6b8078'), b=.03)
        for i in range(9):
            k.box(-1.35, 1.52 + i * .13, 2.0, 1.2, .05, .05, ('enamel', '#22282a'), b=.01)
        k.box(1.1, 1.2, 1.95, 2.0, 2.9, .16, ('enamel', '#c08a2a'), b=.06)
        for yy, rr in ((1.95, .62), (3.35, .42)):
            k.tube(1.1, yy, 2.05, rr, .07, ('steel', '#77736b'), 'z', 28)
            k.tube(1.1, yy, 2.1, rr * .3, .06, DARK, 'z', 16)
            for i in range(6):
                k.bolt(1.1 + math.cos(i * 1.047) * rr * .75, yy + math.sin(i * 1.047) * rr * .75, 2.1, 'z', .035)
        for xx in (-2.25, 2.3):
            for yy in (1.4, 2.4, 3.4, 4.2):
                k.bolt(xx, yy, 1.86, 'z', .04)
        sign(k, 'volt', -1.35, 3.5, 1.87, .55, .55)
        sign(k, 'num1' if s > 0 else 'num2', -2.0, 4.1, 1.87, .5, .5)
        k.pipe([(-1.6, 4.5, .6), (-1.6, 5.1, .6), (-1.6, 5.1, 1.6), (-1.6, 1.4, 1.75)], .07, BRASS)
        k.pipe([(-1.2, 4.5, .4), (-1.2, 5.4, .4), (1.4, 5.4, .4), (1.4, 4.5, .4)], .05, STEEL)


def boiler(k, x, z, s, trim):
    """Riveted boiler with a gauge, valve wheels and a ladder."""
    R, B = 2.0, ('panel', '#8d6a58')
    with k.at(x, 0, z, ry=0 if s > 0 else math.pi):
        k.lathe([(0, 0), (R + .14, 0), (R + .14, 0), (R + .14, .22), (R + .1, .26), (R + .1, .26), (R, .26)], ('concrete', '#ffffff'), 40)
        k.lathe([(R, .26), (R, 4.2), (R - .03, 4.4), (R * .86, 4.75), (R * .55, 5.05), (.42, 5.2), (.42, 5.2), (.42, 5.4)], B, 44)
        for y in (.75, 2.1, 3.5, 4.2):
            k.lathe([(R, y - .11), (R + .045, y - .1), (R + .045, y - .1), (R + .045, y + .1), (R + .045, y + .1), (R, y + .11)], DARK, 44)
            for i in range(30):
                a = i / 30 * 2 * math.pi
                for dy in (-.05, .05):
                    with k.at(math.cos(a) * (R + .05), y + dy, math.sin(a) * (R + .05), ry=-a):
                        k.tube(0, 0, 0, .026, .03, DARK, 'x', 6, b=.008)
        k.pipe([(0, 5.3, 0), (0, 10.9, 0)], .4, ('steel', '#a39d92'), seg=22, flange=DARK, every=2.2)
        # fire door, gauge and pipework on the side facing the hall
        with k.at(-R - .02, 1.35, .3, ry=-math.pi / 2):
            k.box(0, 0, 0, 1.15, .85, .22, DARK, b=.06, base=False)
            k.box(0, 0, .11, .95, .66, .07, ('steel', '#6d675f'), b=.05, base=False)
            for i in range(4):
                k.box(-.27 + i * .18, -.05, .15, .06, .26, .02, ('glow', '#ff8a30', 6), b=0, base=False)
            k.box(.38, .12, .19, .08, .26, .06, BRASS, b=.02, base=False)
        with k.at(-R - .1, 2.65, .3, ry=-math.pi / 2):
            k.tube(0, 0, 0, .25, .1, BRASS, 'z', 26)
            k.tube(0, 0, .052, .21, .01, ('enamel', '#f4ecd6'), 'z', 26, b=0)
            k.box(.05, .05, .062, .19, .018, .008, ('enamel', '#c22a1c'), b=0, base=False)
        k.pipe([(-R - .15, 0, -1.1), (-R - .15, 3.1, -1.1), (-R + .5, 3.1, -1.1)], .1, BRASS)
        k.wheel(-R - .4, 1.5, -1.1, .22, ('enamel', '#a83a28'), 'x', 5, .025)
        k.tube(-R - .27, 1.5, -1.1, .05, .25, STEEL, 'x', 10)
        # ladder
        for q in (-.24, .24):
            k.angle((.9 + q, .3, R + .22), (.9 + q, 4.5, R + .22), .05, trim)
        for i in range(12):
            k.tube(.9, .6 + i * .33, R + .22, .018, .48, trim, 'x', 8, b=0)


def furnace(k, x, z, s):
    with k.at(x, 0, z, ry=0 if s > 0 else math.pi):
        k.box(0, 0, 0, 4, 5, 6, ('brick', '#cdb8ac'), b=.05, skip='-y')
        k.box(-.05, 4.7, 0, 4.4, .4, 6.4, ('concrete', '#c9bfae'), b=.06)
        k.box(-.12, 0, 0, 4.1, .35, 6.2, ('concrete', '#c9bfae'), b=.05, skip='-y')
        with k.at(-2.02, 0, 0, ry=-math.pi / 2):
            # arched mouth with iron bars over hot coals
            o = [(-1.5, .7)] + [(math.cos(a) * 1.5, 1.7 + math.sin(a) * 1.0) for a in np.linspace(math.pi, 0, 15)] + [(1.5, .7)]
            k.extrude([(p[0] * .99, p[1]) for p in o], .06, ('glow', '#ff7a24', 7), both=False)
            for i in range(15):
                a = math.pi * (i + .5) / 15
                with k.at(math.cos(a) * 1.68, 1.7 + math.sin(a) * 1.16, .06, rz=a - math.pi / 2):
                    k.box(0, 0, 0, .33, .36, .24, ('brick', '#e8d4c8'), b=.03, base=False)
            for sx in (-1.68, 1.68):
                k.box(sx, .55, .06, .34, 1.2, .24, ('brick', '#e8d4c8'), b=.03)
            k.box(0, .5, .12, 3.7, .22, .4, IRON, b=.03)
            for i in range(9):
                k.tube(-1.3 + i * .325, 1.65, .1, .035, 2.1, IRON, 'y', 8, b=0)
            k.box(0, 1.55, .1, 3, .09, .09, IRON, b=.02)
            k.box(0, 3.45, .06, 2.2, .5, .1, ('enamel', '#2d2a28'), b=.03)
        k.pipe([(-1.2, 5, 1.8), (-1.2, 6.4, 1.8), (.6, 6.4, 1.8), (.6, 10.8, 1.8)], .28, ('steel', '#8a847b'), flange=DARK, every=2)
        k.lathe([(1.25, 5), (1.0, 11)], ('brick', '#bda79a'), 26)
        for y in (6.5, 8.5, 10.3):
            k.tube(0, y, 0, 1.25 - (y - 5) / 6 * .25 + .04, .14, DARK, 'y', 26)
        k.tube(-3.0, .35, -2.2, .33, .7, ('steel', '#6d675f'), 'y', 18)
        k.box(-3.0, 0, 2.5, 1, .5, 1.3, ('rust', '#ffffff'), b=.04)
        for i in range(26):
            a = k.rng.random(3)
            k.box(-3.0 + (a[0] - .5) * .8, .45 + a[2] * .12, 2.5 + (a[1] - .5) * 1.1, .16, .12, .16, ('enamel', '#1d1a19'), b=.03)


def conveyor(k, x, z, s):
    with k.at(x, 0, z, ry=0 if s > 0 else math.pi):
        for sz in (.88, -.88):
            k.box(0, .62, sz, 10, .3, .12, ('enamel', '#c08a2a'), b=.02)
            for i in range(21):
                k.tube(-4.9 + i * .49, .77, sz * 1.08, .05, .06, STEEL, 'z', 10)
        k.box(0, .93, 0, 9.9, .06, 1.56, ('enamel', '#24221f'), b=.02)
        for i in range(33):
            k.box(-4.8 + i * .3, .985, 0, .03, .012, 1.5, ('enamel', '#35312c'), b=0)
        for ex in (-4.92, 4.92):
            k.tube(ex, .8, 0, .17, 1.62, STEEL, 'z', 18)
        for i in range(5):
            for sz in (.8, -.8):
                k.box(-4.4 + i * 2.2, 0, sz, .14, .64, .14, DARK, b=.015)
                k.box(-4.4 + i * 2.2, 0, sz, .3, .03, .3, DARK, b=.005)
            k.box(-4.4 + i * 2.2, .2, 0, .08, .08, 1.6, DARK, b=.01)
        k.box(3.2, .12, 1.0, 1, .5, .3, ('enamel', '#48604f'), b=.05)
        for i in range(6):
            k.box(2.85 + i * .14, .2, 1.155, .05, .34, .02, ('enamel', '#1d1d1d'), b=0)


def lockers(k, p, trim):
    """A row of steel lockers with vents and handles."""
    s = 1 if p.flip < 0 else -1  # doors face the exit
    n = 3
    w = p.d / n
    k.box(p.x, 0, p.z, p.w, .1, p.d, DARK, b=0)
    for i in range(n):
        z = p.z - p.d / 2 + w * (i + .5)
        k.box(p.x, .1, z, p.w, p.h - .1, w - .006, trim, b=.015)
        with k.at(p.x + s * p.w / 2, .16, z, ry=s * math.pi / 2):
            k.box(0, 0, .012, w - .07, p.h - .26, .024, trim, b=.01)
            for j in range(5):
                k.box(0, p.h - .5 - j * .05, .028, w * .5, .018, .012, ('enamel', '#1a1a1a'), b=0)
            k.box(w * .32, .85, .04, .03, .16, .04, STEEL, b=.008)
            k.box(0, p.h - .85, .028, .14, .07, .01, CREAM, b=0)


def build(k, parts, generic):
    lamps_done = set()
    for p in parts:
        x, y, z = p.x, p.y, p.z
        s = 1 if p.flip > 0 else -1
        trim = TRIM.get(p.c)
        if p.t == 'pane':
            continue
        if p.t == 'sign':
            generic(k, p)
            continue
        if p.t == 'tube':
            if p.k == 'plain' and abs(p.r - .42) < .01:
                k.drum(x, 0, z, '#a4412d' if p.c == 0xb8432f else '#38679c')
            elif p.k == 'panel' and abs(p.r - .45) < .01 or p.r > .3 and abs(z) < .01 and p.axis == 'y' and y > 7 or (p.r <= .05 and y > 7) or p.k == 'glow':
                if abs(x) in (8, 24) and p.r <= .05 and (x, z) not in lamps_done:
                    lamps_done.add((x, z))
                    k.lamp(x, 7.3, z, drop=2.1, r=.75)
            elif abs(p.r - 2) < .1 or (abs(abs(x) - 13) < .01 and abs(abs(z) - 8.5) < .01):
                if abs(p.r - 2) < .01 and p.len > 4:
                    boiler(k, x, z, s, ('enamel', '#c9a23a'))
            elif abs(abs(x) - 11.5) < .01 and p.r == .35 or abs(abs(x) - 38) < .01:
                pass
            elif p.axis == 'x' and p.len > 60:
                k.pipe([(-40, y, z), (40, y, z)], p.r, ('steel', '#b5ada0') if p.k == 'panel' else trim, seg=18, flange=DARK, every=4.5)
                for i in range(-4, 5):
                    k.box(i * 9 + .01, y - p.r - .08, z + .3 * (1 if z > 0 else -1), .14, .08, 1.1, DARK, b=0)
            else:
                k.tube(x, y, z, p.r, p.len, DARK, p.axis, 14)
                if p.axis == 'y' and y < 2:
                    k.box(x, 0, z, .5, .04, .5, DARK, b=.01)
                    k.box(x, 3.02, z, .5, .18, .5, DARK, b=.02)
            continue
        if p.is_('slab', w=84):
            k.scale = 1.4
            k.box(0, -1, 0, 84, 1, 52, ('floor', '#ffffff'), b=0, skip='-y+x-x+z-z')
            k.scale = 1
        elif p.k == 'brick' and p.h == 11:
            k.box(x, y, z, p.w, p.h, p.d, ('brick', '#ffffff'), b=0, skip='-y')
            along = p.w > p.d
            for yy, hh, o, m in ((0, .5, .1, ('concrete', '#b5ab9c')), (10.7, .45, .16, ('concrete', '#c9bfae')), (8.95, .14, .05, ('brick', '#d8c2b4'))):
                k.box(x - (0 if along else o * np.sign(x)), yy, z - (o * np.sign(z) if along else 0), p.w, hh, p.d, m, b=.03, skip='-y' if yy == 0 else '')
        elif p.is_('panel', 1, 11, .5):
            sg = np.sign(z)
            k.box(x, 0, 23.86 * sg, 1.1, 10.7, .34, ('brick', '#e6d2c6'), b=.03, skip='-y')
            k.ibeam((x, 0, 23.52 * sg), (x, 10.6, 23.52 * sg), .34, .34, DARK)
            k.box(x, 0, 23.5 * sg, .6, .3, .5, ('concrete', '#b5ab9c'), b=.04, skip='-y')
            for yy in (2, 5, 9.4):
                k.box(x, yy, 23.33 * sg, .4, .3, .04, DARK, b=.01)
                for q in (-.13, .13):
                    k.bolt(x + q, yy + .15, 23.3 * sg, 'z', .025)
        elif p.k == 'glow' and p.w == 5:
            window(k, x, y, 23.98 * np.sign(z), np.sign(z))
        elif p.k == 'panel' and abs(z) > 23.5 or p.k == 'glow':
            pass
        elif p.k == 'panel' and p.y > 9 and p.c == 0x474c50:
            if p.d == 49 and p.y > 10:
                truss(k, x)
        elif p.k == 'crate':
            if abs(y - 1.05) > .01:
                k.crate(x, y, z, p.w, k.rng.choice(['#e2caa8', '#d0b896', '#c4a684']), ry=(k.rng.random() - .5) * .08)
            else:
                k.crate(x, .99, z, p.w, '#e2caa8', ry=(k.rng.random() - .5) * .3)
        elif p.k == 'planks' and p.c == 0x9c6b3d:
            k.box(x, y + .42, z, 1, .08, 5, ('planks', '#ffffff'), b=.02)
            for q in (-2, 0, 2):
                k.box(x, 0, z + q, .8, .42, .1, DARK, b=.02)
        elif (p.k == 'planks' or p.is_('panel', c=0x7f8f9c)) and p.w <= .7:
            timber(k, p, trim)
        elif p.k == 'planks' or p.is_('panel', c=0x7f8f9c):
            q = type(p)(p)
            q.update(x=0, z=0, w=p.d, d=p.w)
            with k.at(x, 0, z, ry=math.pi / 2):
                timber(k, q, trim)
        elif abs(abs(x) - 11.5) < 2.1 and 6 < abs(z) < 11 and p.k in ('panel', 'hazard'):
            if p.w == 5 and p.h == 1.1:
                press(k, x, z, s)
        elif abs(abs(x) - 5.5) < .01 and abs(abs(z) - 13.2) < .01:
            if p.h == 1:
                conveyor(k, x, z, s)
        elif abs(abs(x) - 38) < .01 and abs(abs(z) - 18) < .01:
            furnace(k, x, z, s)
        elif abs(abs(x) - 35.9) < .06:
            pass
        elif p.k == 'grate':
            k.box(x, y + .24, z, p.w, .06, p.d, ('tread', '#ffffff'), b=.01)
            for e in (1, -1):
                if p.w > p.d:
                    k.ibeam((x - p.w / 2, y + .11, z + e * (p.d / 2 - .08)), (x + p.w / 2, y + .11, z + e * (p.d / 2 - .08)), .26, .14, DARK)
                else:
                    k.ibeam((x + e * (p.w / 2 - .08), y + .11, z - p.d / 2), (x + e * (p.w / 2 - .08), y + .11, z + p.d / 2), .26, .14, DARK)
            L = max(p.w, p.d)
            for i in range(int(L / 1.5) + 1):
                q = -L / 2 + i * 1.5
                a = (x + q, z) if p.w > p.d else (x, z + q)
                k.box(a[0], y + .08, a[1], *((.1, .14, p.d) if p.w > p.d else (p.w, .14, .1)), DARK, b=0)
            if p.w > p.d:
                sg = np.sign(z)
                k.rail((-22, y + .3, sg * 20.0), (22, y + .3, sg * 20.0), ('enamel', '#d9a02c'))
        elif p.k == 'plain' and p.w and min(p.w, p.d) <= .1 and p.y >= 3.4 and abs(z) > 19:
            pass  # old rail pieces
        elif p.is_('plain', .7, 2.1, 1.7):
            lockers(k, p, ('enamel', '#9c4433') if p.c == 0xb8432f else ('enamel', '#3f6d9c'))
        elif p.is_('corrugated', 1.1, 2.4, 3):
            k.box(x, 0, z, 1.02, 2.36, 2.92, ('enamel', '#8f8468'), b=0, skip='-y')
            for sx in (1, -1):
                k.corrugated(x + sx * .52, .08, z, 2.8, 2.24, ('enamel', '#a5966f'), ry=sx * math.pi / 2)
                k.corrugated(x, .08, z + sx * 1.47, .9, 2.24, ('enamel', '#a5966f'), ry=0 if sx > 0 else math.pi)
                for sz in (1, -1):
                    k.box(x + sx * .5, 0, z + sz * 1.45, .12, 2.4, .12, DARK, b=.02, skip='-y')
            for yy in (0, 2.28):
                k.box(x, yy, z, 1.1, .12, 3, DARK, b=.02)
        elif p.k == 'corrugated':
            k.box(x, y, z, p.w, .12, p.d, DARK, b=.02)
            with k.at(x, y + .2, z, rx=-math.pi / 2):
                k.corrugated(0, -p.d / 2, 0, p.w, p.d, ('enamel', '#8f8468'))
        elif p.is_('hazard', .8, 1.15, 3.4):
            k.box(x, 0, z, .8, 1.15, 3.4, ('hazard', '#ffffff'), b=.08, skip='-y')
            k.box(x, 0, z, .95, .2, 3.55, ('concrete', '#c9bfae'), b=.05, skip='-y')
            for q in (-1, 1):
                k.tube(x, 1.17, z + q, .07, .04, STEEL, 'y', 12)
        elif p.is_('panel', 9, .35, 9):
            k.box(0, 0, 0, 9, .35, 9, ('steel', '#8a837a'), b=.04, skip='-y')
            k.box(0, .352, 0, 8.5, .012, 8.5, ('tread', '#ffffff'), b=0, skip='-y')
            for sx in (1, -1):
                k.box(sx * 4.38, .35, 0, .25, .02, 9, ('hazard', '#ffffff'), b=0, skip='-y')
                k.box(0, .35, sx * 4.38, 8.5, .02, .25, ('hazard', '#ffffff'), b=0, skip='-y')
                for i in range(9):
                    k.bolt(sx * 4.52, .18, -4 + i, 'x', .04)
                    k.bolt(-4 + i, .18, sx * 4.52, 'z', .04)
        elif p.is_('hazard', 9.3):
            pass
        elif p.k == 'panel' and p.c == 0x6f7a7d and .4 < min(p.w, p.d) < .5:  # stair steps
            k.box(x, 0, z, p.w, p.h, p.d, ('panel', '#737d80'), b=.01, skip='-y')
            k.box(x, p.h - .03, z, p.w + .05, .035, p.d + .04, ('tread', '#ffffff'), b=.008)
            fr = -1 if x < 0 else 1
            k.box(x + fr * .225, p.h - .035, z, .03, .045, p.d + .04, ('enamel', '#d9a02c'), b=.005)
        else:
            generic(k, p)
    dress(k)
    for s in (1, -1):
        with k.at(ry=0 if s > 0 else math.pi):
            for x, p in ((-27, 'p1'), (0, 'p2' if s > 0 else 'p3'), (9, 'p5'), (27.6, 'p3' if s > 0 else 'p1'), (-9, 'p4')):
                with k.at(x + .35, 2.15, 23.985, ry=math.pi, rz=(k.rng.random() - .5) * .05):
                    sign(k, p, 0, 0, .012, .95, 1.33)


def dress(k):
    """Clutter that sits on walls, overhead, or on top of things that already block the way."""
    r = k.rng
    for s in (1, -1):
        tr = ('enamel', '#a83a28') if s > 0 else ('enamel', '#33659b')
        with k.at(ry=0 if s > 0 else math.pi):
            # stair rails
            for z0 in (18.6, -18.6):
                for e in (1.44, -1.44):
                    a, b = np.array([27.2, 0, z0 + e]), np.array([22, 3.5, z0 + e])
                    for h in (.62, 1.05):
                        k.pipe([a + [0, h, 0], b + [0, h, 0]], .03, ('enamel', '#d9a02c'), seg=8)
                    for t in (0, .33, .66, 1):
                        q = a + (b - a) * t
                        k.tube(q[0], q[1] + .52, q[2], .025, 1.05, ('enamel', '#d9a02c'), 'y', 8, b=0)
            # wall kit between the windows: fuse boxes, conduit, fire gear, shelves
            for x in (-31.5, -13.5, 4.5, 22.5, 31.5):
                k.pipe([(x - 4, .9, 23.88), (x - 4, 4.6, 23.88), (x + 4, 4.6, 23.88), (x + 4, 8.4, 23.88)], .035, STEEL, seg=8)
            for x in (-22.5, 13.5):
                k.box(x, 1.5, 23.8, 1.1, 1.5, .35, ('enamel', '#6f7f78'), b=.04)
                k.box(x, 1.56, 23.62, .98, 1.38, .03, ('enamel', '#7d8d86'), b=.015)
                k.box(x + .36, 2.1, 23.59, .05, .22, .05, STEEL, b=.01)
                for i in range(3):
                    k.pipe([(x - .3 + i * .3, 3, 23.8), (x - .3 + i * .3, 4.6, 23.8)], .03, STEEL, seg=8)
            for x in (-4.5, 26):
                k.tube(x, 1.35, 23.72, .11, .55, ('enamel', '#c22a1c'), 'y', 16, b=.05)
                k.tube(x, 1.68, 23.72, .035, .12, ('enamel', '#1d1d1d'), 'y', 8)
                k.box(x, 1.0, 23.9, .34, 1.1, .05, ('enamel', '#efe6cf'), b=.01)
            # big gears and a line shaft with belts high on the wall
            k.pipe([(-34, 7.9, 23.1), (34, 7.9, 23.1)], .07, STEEL, seg=12)
            for x, q in ((-26.8, .8), (-8.6, .55), (9.4, .8), (27.2, .55)):
                k.wheel(x, 7.9, 23.1, q, ('steel', '#8a5a44'), 'x', 6, .06)
                k.box(x, 7.72, 23.6, .3, .12, .9, DARK, b=.02)
            k.gear(-18, 7.2, 23.3, .95, ('rust', '#ffffff'), 'z', 20)
            k.gear(-16.35, 8.0, 23.3, .62, ('steel', '#7d766c'), 'z', 13)
            # end wall ducting
            k.pipe([(39.4, 6.2, 9), (39.4, 6.2, 23)], .4, ('steel', '#a9a499'), seg=20, flange=DARK, every=3)
            k.pipe([(39.6, 0, -11.5), (39.6, 8.2, -11.5), (39.6, 8.2, -23)], .22, tr, seg=16, flange=DARK, every=3)
            k.wheel(39.2, 1.5, -11.5, .28, ('enamel', '#c9a23a'), 'x', 5, .03)
            # workbench and shelf against the end wall
            with k.at(39.55, 0, -17.5, ry=-math.pi / 2):
                k.box(0, .86, .1, 3.4, .1, .8, ('planks', '#b89470'), b=.02)
                for q in (-1.55, 1.55):
                    k.box(q, 0, .1, .1, .86, .7, DARK, b=.01)
                k.box(0, .3, .1, 3.2, .05, .7, ('planks', '#9a7a5c'), b=.01)
                k.box(-1, .96, 0, .6, .3, .3, ('enamel', '#a83a28'), b=.03)
                k.tube(-1, 1.31, 0, .02, .36, STEEL, 'x', 8)
                k.box(.9, .96, .15, .3, .26, .22, ('steel', '#6d7d86'), b=.04)
                k.tube(.9, 1.1, .36, .03, .3, STEEL, 'z', 8)
                k.box(0, 1.35, -.25, 3.2, 1.1, .05, ('planks', '#8f7256'), b=.01)
                for i in range(9):
                    h = .28 + r.random() * .3
                    k.box(-1.35 + i * .33, 1.5 + .2, -.2, .05, h, .025, STEEL if i % 2 else ('planks', '#d8a070'), b=.008)
                for i in range(5):
                    k.box(-1.2 + i * .55, .35, .1, .4, .24 + r.random() * .16, .45, k.rng.choice([0, 1]) and ('planks', '#e2caa8') or ('enamel', '#5d6b52'), b=.015)
            # chains and hooks from the trusses
            for x, z, l in ((4, 9, 2.6), (12, -3.5, 1.7), (20, 11, 2.2), (28, 16.5, 3), (36, -13, 2.4)):
                n = int(l / .11)
                for i in range(n):
                    with k.at(x, 9.4 - i * .11, z, ry=(i % 2) * math.pi / 2):
                        a = np.linspace(0, 2 * math.pi, 9)
                        q = np.linspace(0, 2 * math.pi, 5, endpoint=False)
                        k.sweep(np.stack([np.cos(a) * .03, np.sin(a) * .07, a * 0], -1), np.stack([np.cos(q), np.sin(q)], -1) * .011, IRON)
                a = np.linspace(math.pi / 2, -math.pi * .9, 12)
                q = np.linspace(0, 2 * math.pi, 8, endpoint=False)
                k.box(x, 9.25 - l, z, .16, .24, .1, ('enamel', '#d9a02c'), b=.03)
                k.sweep(np.stack([x + np.cos(a) * .13, 9.05 - l + np.sin(a) * .13, a * 0 + z], -1), np.stack([np.cos(q), np.sin(q)], -1) * .032, IRON)
            # travelling crane on rails
            k.ibeam((-39, 8.9, 21.8), (39, 8.9, 21.8), .4, .26, ('enamel', '#c08a2a'))
            # floor clutter tucked against walls
            for x, z in ((38.9, 10.3), (38.3, 10.2), (22.2, 22.9), (-27, 23.2), (-7.4, 23.1)):
                k.drum(x, 0, z, r.choice(['#5d6b52', '#8c8574', '#9c4433' if s > 0 else '#3f6d9c']), r=.36, h=.95)
            for x, z, q in ((-35.5, 23, 1.1), (-34.3, 23.1, .8), (8.4, 23.2, .8), (18.6, 23.1, 1)):
                k.crate(x, 0, z, q, '#c4a684', ry=(r.random() - .5) * .3)
            # lane paint worn into the floor
            for z in (-14.5, 0, 15):
                for e in (1.7, -1.7):
                    k.box(27, .002, z + e, 9.5, .004, .12, ('enamel', '#c79a38'), b=0, skip='-y+x-x+z-z')
            k.scale = 1
    # two more overhead lamps per side light the lanes
    for s in (1, -1):
        for x, z in ((12, 13.5), (12, -13.5), (30, 0)):
            k.lamp(x * s, 6.9, z * s, drop=2.4, r=.55)
    # crane bridge and trolley above the point
    for z0 in (-.45, .45):
        k.ibeam((-6 + z0, 9.15, -21.8), (-6 + z0, 9.15, 21.8), .42, .22, ('enamel', '#c08a2a'))
    k.box(-6, 8.9, 5, 1.5, .55, 1.2, ('enamel', '#c08a2a'), b=.05)
    for q in (-.12, .12):
        k.tube(-6 + q, 7.6, 5, .012, 2.8, IRON, 'y', 6, b=0)
    k.box(-6, 5.9, 5, .5, .5, .3, ('hazard', '#ffffff'), b=.05)


def light(G, lay, part):
    d = lay['sun']['dir']
    if part in ('all', 'sun'):
        G.lamp('SUN', (0, 30, 0), '#ffdcb0', 6.6, size=.02, rot=(-d[0], -d[1], -d[2]))
    if part in ('all', 'rest'):
        G.sky(SKY, G.TEX / 'sky.webp')
        for s in (1, -1):
            for x, z, y in ((8, 0, 7.2), (24, 0, 7.2), (12, 13.5, 6.8), (12, -13.5, 6.8), (30, 0, 6.8)):
                G.lamp('SPOT', (x * s, y - .05, z * s), '#ffd9a0', 1100, .12, rot=(0, -1, 0), spot=(2.5, .6))
            G.lamp('AREA', (35.7 * s, 1.7, 18 * s), '#ff7426', 420, (2.6, 1.8), rot=(-s, .05, 0))
            G.lamp('POINT', (37 * s, 3.6, 0), '#ffe0b0', 260, .3)
