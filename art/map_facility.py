"""The underground facility: a reactor hall in white steel, a server hall, a wet lab and two coolant canals."""
import math

import numpy as np

from build_map import sign

BOX = ((-40.4, -1.25, -25.2), (40.4, 10.9, 25.2))
WHITE, GREY, DARK, STEEL = ('clean', '#eceee8'), ('clean', '#93a3a6'), ('clean', '#4b575d'), ('steel', '#c9c6bf')
INK, IRON, HAZ, FLOOR = ('enamel', '#20272a'), ('steel', '#5c5f60'), ('hazard', '#ffffff'), ('labtile', '#ffffff')
CONC, ORANGE, RUBBER = ('concrete', '#c3ccc8'), ('enamel', '#c96a24'), ('enamel', '#1b1e20')
TEAL, COOL, MINT = ('glow', '#54f2d2', 6), ('glow', '#dffcf2', 9), ('glow', '#7be08a', 2.4)
TRIM = {0xb8432f: ('clean', '#b03c28'), 0x3d73ad: ('clean', '#33689f')}
HALL = [(x, z) for x in (-9, 9) for z in (-17, -5.5, 5.5, 17)] + [(0, -17), (0, 17)]   # flood lamps over the reactor hall
VIEWS = [((-10, 1.7, 5), (6, 4.5, -4)), ((13, 5.4, 9), (-6, 1, -4)), ((21, 1.7, 11), (31, 1.4, 14)), ((20.5, 1.7, -9), (32, 1.4, -17)), ((-13, 1.7, 12.6), (8, .4, 9.4)), ((5, 1.7, 23.5), (-12, 1.8, 19)), ((18, 1.7, 3.6), (30, 2, -2))]


def plated(k, p, s, m, cols=1.9):
    """A wall built from bolted panels with a dark skirting and a light seam."""
    x, y, z = p.x, p.y, p.z
    along = p.d >= p.w
    L, T = (p.d, p.w) if along else (p.w, p.d)
    with k.at(x, y, z, ry=math.pi / 2 if along else 0):
        k.box(0, 0, 0, L, p.h, T * .8, INK, b=0)
        n = max(1, round(L / cols))
        w = L / n
        rows = [(.32, min(2.5, p.h)), (2.5, p.h)] if p.h > 3.2 else [(.32 if p.h > 2 else 0, p.h)]
        if p.h > 6:
            rows = [(.32, 2.5), (2.5, 5.2), (5.2, p.h)]
        for e in (1, -1):
            for i in range(n):
                for r, (a, b) in enumerate(rows):
                    if b - a < .1:
                        continue
                    mm = m if (r != 1 or p.h < 6) else (m[0], '#b4c2bf')
                    k.box(-L / 2 + w * (i + .5), a + .012, e * T * .45, w - .025, b - a - .024, T * .1 + .02, mm, b=.022, skip='-z' if e > 0 else '+z')
                    if w > .9:
                        for qx in (-1, 1):
                            for qy in (.12, b - a - .12):
                                k.bolt(-L / 2 + w * (i + .5) + qx * (w / 2 - .11), a + qy, e * (T * .5 + .012), 'z', .022, IRON)
            if p.h > 2:
                k.box(0, 0, e * T * .48, L, .32, .06, DARK, b=.02, skip='-y')
        if p.h > 2:
            for e in (1, -1):
                k.box(e * L / 2, 0, 0, .05, p.h, T + .02, DARK, b=.015)
            k.box(0, p.h - .02, 0, L, .06, T + .05, DARK, b=.015)


def tank(k, x, z, r):
    """Specimen tank."""
    with k.at(x, 0, z):
        k.lathe([(0, 0), (1.0, 0), (1.0, .06), (.92, .1), (.92, .34), (.8, .4)], DARK, 30)
        k.lathe([(.76, .4), (.76, 2.65)], MINT, 30, cap=False)
        k.lathe([(.8, 2.6), (.93, 2.68), (.93, 3.0), (.84, 3.08), (.4, 3.2), (0, 3.22)], DARK, 30)
        for i in range(6):
            a = i * math.pi / 3 + .3
            k.tube(math.cos(a) * .82, 1.5, math.sin(a) * .82, .035, 2.3, STEEL, 'y', 10)
        for yy in (.42, 1.5, 2.6):
            k.lathe([(.765, yy - .03), (.8, yy - .03), (.8, yy + .03), (.765, yy + .03)], STEEL, 30)
        # something floating inside, seen as a dark shape on the glow
        for i in range(5):
            a = r.random(3)
            with k.at((a[0] - .5) * .5, .9 + i * .33, (a[1] - .5) * .5, ry=a[2] * 6):
                k.tube(0, 0, .72, .06 + a[0] * .06, .04, ('glow', '#1d5a34', 1), 'z', 12, b=0)
        k.pipe([(0, 3.2, 0), (0, 4.6, 0), (1.2, 4.6, 0)], .12, STEEL, seg=12, flange=DARK, every=1.4)
        k.pipe([(.3, 3.15, .2), (.3, 4.2, .2), (1.2, 4.2, .2)], .06, ORANGE, seg=8)


def rack(k, x, z, w, d):
    """Rows of servers. Long side along z."""
    k.box(x, 0, z, w, 2.7, d, INK, b=.02, skip='-y')
    n = round(d / .76)
    bw = d / n
    for e in (1, -1):
        for i in range(n):
            zz = z - d / 2 + bw * (i + .5)
            k.box(x + e * w / 2, .08, zz, .05, 2.54, bw - .03, ('steel', '#3b4347'), b=.012)
            for j in range(11):
                yy = .2 + j * .22
                k.box(x + e * (w / 2 + .022), yy, zz, .035, .185, bw - .12, ('enamel', '#2b3236') if (i + j) % 3 else ('steel', '#6a7276'), b=.006)
                for q in range(4):
                    c = k.rng.random()
                    if c < .72:
                        k.box(x + e * (w / 2 + .043), yy + .05, zz - bw * .32 + q * .05, .008, .022, .022, ('glow', '#7dffb0' if c < .42 else '#63d8ff' if c < .62 else '#ffb24a', 6), b=0)
                k.box(x + e * (w / 2 + .043), yy + .05, zz + bw * .14, .008, .07, bw * .32, ('enamel', '#101416'), b=0)
    k.box(x, 2.7, z, w * .7, .1, d * .96, ('steel', '#4a5357'), b=.02)
    for e in (1, -1):
        k.box(x + e * w * .3, 2.66, z, .05, .06, d, ('glow', '#54f2d2', 3), b=0)


def lab_bench(k, x, z, kind, s):
    with k.at(x, 0, z, ry=0 if s > 0 else math.pi):
        k.box(0, .92, 0, 3.6, .08, 1.4, ('steel', '#dfe3df'), b=.02)
        for e in (-1.15, 0, 1.15):
            k.box(e, .08, 0, 1.08, .82, 1.2, WHITE, b=.025, skip='-y')
            for q in (1, -1):
                for j in range(2):
                    k.box(e, .14 + j * .38, q * .61, .98, .34, .03, ('clean', '#d5ddd8'), b=.012)
                    k.box(e, .4 + j * .38, q * .64, .3, .025, .03, STEEL, b=.008)
        k.box(0, 0, 0, 3.4, .1, 1.1, INK, b=0)
        if kind:
            k.box(-.8, 1.0, 0, .75, .06, .6, DARK, b=.02)
            k.tube(-.8, 1.32, 0, .24, .5, ('glow', '#54f2d2', 3), 'y', 20, b=.03)
            for i in range(4):
                a = i * math.pi / 2 + .7
                k.tube(-.8 + math.cos(a) * .27, 1.33, math.sin(a) * .27, .016, .6, STEEL, 'y', 8, b=0)
            k.tube(-.8, 1.62, 0, .3, .06, DARK, 'y', 20)
            for i in range(6):
                k.tube(.3 + i * .16, 1.08, .3, .035, .16 + .05 * (i % 3), ('enamel', ['#7ad0b8', '#d8b04a', '#c9685a'][i % 3]), 'y', 10)
            k.box(.7, 1.0, .3, 1.0, .06, .14, ('planks', '#c9a47c'), b=.01)
            k.box(1.1, 1.0, -.2, .5, .34, .4, ('enamel', '#dfe3df'), b=.04)
            k.tube(1.1, 1.38, -.2, .05, .18, INK, 'y', 12)
        else:
            for i, e in enumerate((-.9, .6)):
                with k.at(e, 1.0, .05, ry=.15 - i * .3):
                    k.box(0, 0, 0, .3, .03, .2, INK, b=.01)
                    k.box(0, .02, 0, .05, .16, .04, INK, b=.01)
                    k.box(0, .14, 0, .98, .6, .06, INK, b=.02)
                    for q in (1, -1):
                        with k.at(0, .44, q * .034, ry=0 if q > 0 else math.pi):
                            sign(k, 'screen', 0, 0, 0, .9, .5)
                    k.box(0, 0, -.34 if s else 0, .5, .025, .17, INK, b=.008)
            k.tube(-.1, 1.07, -.2, .045, .11, ('enamel', '#c96a24'), 'y', 14)


def build(k, parts, generic):
    r = k.rng
    done = set()
    for p in parts:
        x, y, z = p.x, p.y, p.z
        s, sz = (1 if p.flip > 0 else -1), (1 if (p.z or 0) > 0 else -1)
        trim = TRIM.get(p.c)
        if p.t in ('pane', 'ring'):
            continue
        if p.t == 'tube':
            if p.axis == 'x':
                m = STEEL if p.k == 'panel' else HAZ if p.k == 'hazard' else trim
                if p.k != 'panel':
                    k.pipe([(0 if s > 0 else -40, y, z), (40 if s > 0 else 0, y, z)], p.r, m if p.k != 'hazard' else ('enamel', '#d9a02c'), seg=16, flange=DARK, every=4)
                else:
                    k.pipe([(-40, y, z), (40, y, z)], p.r, ('steel', '#aeb6b4'), seg=22, flange=DARK, every=5)
            elif p.r == .16:
                k.tube(x, 1.85, z, .16, 3.7, DARK, 'y', 16)
                for yy, w in ((.0, .6), (3.45, .7)):
                    k.box(x, yy, z, w, .12 if yy == 0 else .25, w, DARK, b=.03)
                k.tube(x, .5, z, .185, .5, HAZ, 'y', 16)
            elif p.k == 'glow' and p.r == .75:
                tank(k, x, z, r)
            continue
        if p.t != 'box':
            generic(k, p)
        elif p.k == 'tile':
            k.scale = 1.3
            if p.w == 82:
                for i in range(4):
                    k.box(-30.75 + i * 20.5, y, z, 20.5, p.h, p.d, FLOOR, b=0, skip='-y+x-x')
            else:
                k.box(x, y, z, p.w, p.h, p.d, FLOOR, b=0, skip='-y+z-z')
            k.scale = 1
        elif p.is_('slab', 82, .4):   # ceiling: slab, deep beams and ducts
            for i in range(4):
                k.box(-30.75 + i * 20.5, 11, 0, 20.5, .4, 53, ('concrete', '#aab4b0'), b=0, skip='+y+x-x+z-z')
        elif p.is_('panel', 8.4, .35):   # the point under the reactor
            k.box(0, 0, 0, 8.4, .33, 8.4, ('steel', '#7e8a8c'), b=.05, skip='-y')
            k.box(0, .335, 0, 7.6, .016, 7.6, ('tread', '#ffffff'), b=0, skip='-y')
            for a in range(4):
                with k.at(ry=a * math.pi / 2):
                    k.box(0, .33, 4.0, 8.4, .022, .36, HAZ, b=0, skip='-y')
                    k.box(0, .1, 4.215, 7.6, .06, .02, TEAL, b=0)
                    for i in range(9):
                        k.bolt(-3.8 + i * .95, .26, 4.21, 'z', .035, IRON)
            for q in (3.1, 2.2):
                k.lathe([(q, .352), (q + .12, .352), (q + .12, .358), (q, .358)], TEAL if q < 3 else ('steel', '#3d474c'), 40)
        elif p.k == 'hazard' and p.w == 8.7:
            pass
        elif p.is_('slab', 30, .7):   # canal bed and walls
            k.box(x, -1.32, z, 30, .02, 3.6, ('labtile', '#8fb0a8'), b=0, skip='-y')
            for e in (1, -1):
                k.box(x, -1.3, z + e * 1.5, 28, 1.3, .16, ('labtile', '#b8cfc8'), b=0, skip='-y+y')
                k.box(x, -.12, z + e * 1.44, 28, .125, .22, ('steel', '#a5adab'), b=.02)
                k.box(x, -.62, z + e * 1.38, 27.6, .05, .06, TEAL, b=0)
                k.pipe([(-14, -.95, z + e * 1.3), (14, -.95, z + e * 1.3)], .09, ORANGE if e > 0 else STEEL, seg=10, flange=DARK, every=3)
                k.box(e * 14.05, -1.3, z, .2, 1.3, 3, ('labtile', '#b8cfc8'), b=0, skip='-y')
                k.tube(e * 13.92, -.75, z, .42, .14, DARK, 'x', 24)
                k.tube(e * 13.86, -.75, z, .34, .05, INK, 'x', 24)
        elif p.k == 'hazard' and p.w == 28:
            k.box(x, .0, z, 28, .02, .26, HAZ, b=.005, skip='-y')
        elif p.k == 'grate':
            k.box(x, y + .24, z, p.w, .06, p.d, ('tread', '#ffffff'), b=.01)
            for e in (1, -1):
                a, b = ((x - p.w / 2, z + e * (p.d / 2 - .08)), (x + p.w / 2, z + e * (p.d / 2 - .08))) if p.w > p.d else ((x + e * (p.w / 2 - .08), z - p.d / 2), (x + e * (p.w / 2 - .08), z + p.d / 2))
                k.ibeam((a[0], y + .11, a[1]), (b[0], y + .11, b[1]), .26, .14, DARK)
            for i in range(int(max(p.w, p.d) / 1.5) + 1):
                q = -max(p.w, p.d) / 2 + i * 1.5
                k.box(x + (q if p.w > p.d else 0), y + .06, z + (0 if p.w > p.d else q), *((.1, .14, p.d) if p.w > p.d else (p.w, .14, .1)), DARK, b=0)
            if p.d == 28:
                e = -1 if x > 0 else 1
                k.rail((x + e * 1.62, y + .3, z - 14), (x + e * 1.62, y + .3, z + 14), trim or ('enamel', '#d9a02c'))
                for i in range(7):   # lights slung under the walkway
                    k.box(x, y - .02, z - 12 + i * 4, .3, .05, 1.3, COOL, b=0)
        elif p.k == 'plain' and p.w and min(p.w, p.d) <= .1 and p.y >= 3.9 and p.y < 5.3 and abs(x) < 12:
            pass
        elif p.is_('slab', 1, 11):
            for i in range(4):
                k.box(x, 0, -19.5 + i * 13, 1, 11, 13, CONC, b=0, skip='-y+z-z')
            for i in range(9):
                k.box(x - s * .55, 0, -24 + i * 6, .3, 10.8, .8, ('concrete', '#a9b3af'), b=.05, skip='-y')
        elif p.is_('slab', 82, 11):
            for i in range(6):
                k.box(-34.2 + i * 13.67, 0, z, 13.67, 11, 1, CONC, b=0, skip='-y+x-x')
            for i in range(13):
                k.box(-36 + i * 6, 0, z - sz * .55, .8, 10.8, .3, ('concrete', '#a9b3af'), b=.05, skip='-y')
            for i in range(24):
                if i % 2:
                    k.box(-34.5 + i * 3, .4, z - sz * .52, 2.3, 2.1, .1, ('panel', '#b9c3bf'), b=.03)
        elif p.k == 'plain' and p.w == 41:
            k.box(x, y, z, 41, p.h, .14, trim, b=.02)
        elif p.is_('slab', 2):
            k.box(x, y, z, 2, p.h, p.d, ('concrete', '#c3ccc8'), b=.03, skip='-y')
        elif p.is_('plain', .7, 2.1, 1.7):
            import map_factory
            map_factory.lockers(k, p, trim)
        elif p.k == 'planks':
            k.box(x, y + .42, z, 1, .08, 5, ('clean', '#d5ddd8'), b=.03)
            for q in (-2, 0, 2):
                k.box(x, y, z + q, .8, .42, .1, INK, b=.02)
        elif p.is_('panel', 1.1, 2.7):
            rack(k, x, z, p.w, p.d)
        elif p.k == 'glow' and (p.w == .04 or p.w == .5 or p.h == .55):
            pass
        elif p.is_('panel', 3.6, 1, 1.4):
            lab_bench(k, x, z, abs(abs(z) - 11) < .1, s)
        elif p.is_('panel', .45):   # steps
            k.box(x, 0, z, p.w, p.h, p.d, ('panel', '#7c8b8e'), b=.01, skip='-y')
            k.box(x, p.h - .03, z, p.w + .05, .035, p.d + .03, ('tread', '#ffffff'), b=.008)
            k.box(x + s * .225, p.h - .035, z, .03, .045, p.d + .04, ('enamel', '#d9a02c'), b=.005)
        elif p.is_('panel', 8.4, .3, 19):
            k.box(x, y, z, p.w, .3, 19, ('panel', '#b9c3bf'), b=.02)
        elif p.is_('plain', 5, 2.5) or p.is_('corrugated', 5, 2.5):   # shipping containers
            m = trim or ('enamel', '#9a8f62')
            k.box(x, .06, z, 4.8, 2.38, 2.22, m, b=0)
            for e in (1, -1):
                k.corrugated(x, .14, z + e * 1.13, 4.7, 2.2, m, ry=0 if e > 0 else math.pi, pitch=.28, amp=.035)
                for yy in (0, 2.36):
                    k.box(x, yy, z + e * 1.14, 5, .14, .12, m, b=.02)
                    k.box(x + e * 2.44, yy, z, .12, .14, 2.4, m, b=.02)
                for q in (1, -1):
                    k.box(x + e * 2.42, 0, z + q * 1.12, .16, 2.5, .16, m, b=.02)
                    k.box(x + e * 2.42, 0, z + q * 1.12, .2, .16, .2, IRON, b=.02)
                for q in (-.55, .55):
                    k.box(x + e * 2.42, .16, z + q, .06, 2.18, 1.04, m, b=.02)
                    for w in (-.2, .2):
                        k.tube(x + e * 2.48, 1.25, z + q + w, .022, 2.1, STEEL, 'y', 8, b=0)
                        k.box(x + e * 2.5, 1.0, z + q + w + .08, .03, .05, .22, STEEL, b=.008)
            with k.at(x, 1.55, z - 1.19 if z > 0 else z + 1.19, ry=math.pi if z > 0 else 0):
                sign(k, 'REACTOR' if trim else 'SERVER HALL', 0, 0, .004, 2.0, .52)
        elif p.k == 'crate':
            k.metalcrate(x, y, z, p.w, r.choice(['#7d8a5a', '#8a8f8c', '#a5763a']))
        elif p.is_('hazard', 2.6):
            k.box(x, 0, z, 2.6, 1.2, .8, HAZ, b=.08, skip='-y')
            k.box(x, 0, z, 2.75, .2, .95, CONC, b=.05, skip='-y')
        elif p.is_('panel', .9, 1.9, 2):   # power cabinet
            k.box(x, .08, z, .9, 1.8, 2, ('clean', '#6f8f8a'), b=.04)
            k.box(x, 0, z, .8, .1, 1.9, INK, b=0)
            for e in (1, -1):
                for q in (-.5, .5):
                    k.box(x + e * .45, .16, z + q, .04, 1.64, .94, ('clean', '#7fa09a'), b=.015)
                    k.box(x + e * .48, .9, z + q + .34, .04, .2, .04, STEEL, b=.01)
                    for j in range(6):
                        k.box(x + e * .475, .28 + j * .06, z + q, .012, .025, .6, INK, b=0)
                with k.at(x + e * .475, 1.45, z - .5, ry=e * math.pi / 2):
                    sign(k, 'volt', 0, 0, .004, .34, .34)
                k.box(x + e * .48, 1.3, z + .5, .02, .24, .5, ('glow', '#ffb24a', 2.5), b=0)
        elif p.k == 'glow' and p.d == 6:
            k.box(x, 10.62, z, 1.0, .16, 6.2, INK, b=.03)
            for q in (-.27, .27):
                k.box(x + q, 10.59, z, .3, .05, 5.9, COOL, b=0)
            for q in (-2, 2):
                k.tube(x, 10.85, z + q, .02, .3, IRON, 'y', 6, b=0)
        elif p.k == 'panel' and p.d == 51:
            if (round(x), 'b') not in done:
                done.add((round(x), 'b'))
                k.ibeam((x, 10.6, -25.3), (x, 10.6, 25.3), .75, .42, DARK)
        elif p.k == 'panel' and (p.d == 1 or p.w == 1) and p.h == .3:
            k.box(x, y, z, p.w, .3, p.d, DARK, b=.04)
        elif p.k == 'plain' and trim:
            k.box(x, y, z, p.w, p.h, p.d, trim, b=.03)
        elif p.k == 'panel':
            plated(k, p, s, WHITE if p.c == 0xc3c8bd else ('clean', '#aebdbd'))
        else:
            generic(k, p)
    dress(k)


def dress(k):
    r = k.rng
    # the reactor: a caged column of light on a machined stem
    with k.at(0, 0, 0):
        k.lathe([(0, 5.05), (1.1, 5.05), (1.5, 5.25), (1.7, 5.5), (1.7, 5.85), (1.55, 5.95), (1.25, 5.95)], ('steel', '#8c999b'), 44)
        k.lathe([(1.12, 5.95), (1.12, 10.3)], ('glow', '#5ff0d0', 4.5), 36, cap=False)
        for yy in (6.9, 7.9, 8.9, 9.8):
            k.lathe([(1.3, yy - .14), (1.72, yy - .14), (1.8, yy - .07), (1.8, yy + .07), (1.72, yy + .14), (1.3, yy + .14), (1.3, yy - .14)], DARK, 44)
            k.lathe([(1.81, yy - .02), (1.825, yy - .02), (1.825, yy + .02), (1.81, yy + .02)], TEAL, 44)
        k.lathe([(1.5, 10.2), (2.4, 10.3), (2.75, 10.6), (2.75, 11)], ('steel', '#8c999b'), 44)
        for i in range(8):
            with k.at(ry=i * math.pi / 4):
                k.box(1.62, 5.6, 0, .2, 4.8, .26, ('panel', '#8b9a9d'), b=.04)
                k.box(1.78, 5.75, 0, .12, .5, .34, ORANGE, b=.03)
                k.pipe([(1.95, 5.6, .3), (1.95, 10.4, .3)], .05, STEEL if i % 2 else ORANGE, seg=8)
                k.pipe([(1.5, 5.4, 0), (2.5, 5.0, 0), (3.6, 5.6, 0), (4.6, 7.6, 0), (4.6, 10.9, 0)], .11, RUBBER, seg=10) if i % 2 else None
        k.lathe([(0, 4.9), (.5, 4.9), (.62, 5.05)], TEAL, 30)
        k.tube(0, 4.72, 0, .16, .4, STEEL, 'y', 16)
    for x, z in HALL:   # flood lamps in bell housings
        with k.at(x, 0, z):
            k.lathe([(.28, 10.75), (.3, 10.45), (1.05, 9.95), (1.12, 9.86), (1.04, 9.86), (.9, 9.95)], INK, 26)
            k.lathe([(0, 9.92), (.94, 9.92)], ('glow', '#fff0da', 9), 26)
            k.tube(0, 10.9, 0, .05, .4, IRON, 'y', 8, b=0)
            for a in range(4):
                with k.at(ry=a * math.pi / 2):
                    k.box(.5, 9.84, 0, 1.0, .03, .03, IRON, b=0)
    for s in (1, -1):
        tr = ('enamel', '#a83a28') if s > 0 else ('enamel', '#33659b')
        with k.at(ry=0 if s > 0 else math.pi):
            # stair rails up to the walkway
            for e in (6.45, 9.55):
                a, b = np.array([22.8, .1, e]), np.array([16.7, 4.0, e])
                for h in (.6, 1.0):
                    k.pipe([a + [0, h, 0], b + [0, h, 0]], .03, tr, seg=8)
                for t in (0, .33, .66, 1):
                    q = a + (b - a) * t
                    k.tube(q[0], q[1] + .5, q[2], .026, 1.0, tr, 'y', 8, b=0)
            # blast door frames
            k.box(15.2, 4.05, 0, 1.15, .5, 6.8, HAZ, b=.05)
            for e in (3.3, -3.3):
                k.box(15.2, 0, e, 1.1, 4.1, .5, DARK, b=.05, skip='-y')
                for yy in (.6, 1.6, 2.6, 3.5):
                    k.box(15.2, yy, e - np.sign(e) * .2, .7, .22, .2, STEEL, b=.03)
                k.box(14.62, 1.6, e + np.sign(e) * .02, .06, .4, .26, INK, b=.02)
                k.box(14.58, 1.7, e, .02, .2, .16, ('glow', '#ff8a3a', 5), b=0)
            # overhead cable trays, ducts and hanging lamps
            for x, z0, z1 in ((22.5, -24, 24), (31, -24, 24)):
                k.box(x, 8.3, 0, .55, .05, z1 - z0, ('steel', '#8a9391'), b=.01)
                for e in (-.27, .27):
                    k.box(x + e, 8.3, 0, .03, .16, z1 - z0, ('steel', '#8a9391'), b=.006)
                for i, c in enumerate(('#1b1e20', '#c96a24', '#1b1e20', '#2f6b8a', '#1b1e20')):
                    k.pipe([(x - .2 + i * .1, 8.4, z0), (x - .2 + i * .1, 8.4, z1)], .04, ('enamel', c), seg=7)
                for i in range(9):
                    k.tube(x, 9.6, z0 + 1 + i * 5.6, .016, 2.5, IRON, 'y', 6, b=0)
            for z in (17, -17):
                k.pipe([(3, 9.4, z), (39.8, 9.4, z)], .5, ('steel', '#b3bab8'), seg=24, flange=DARK, every=3)
                for x in (9, 20, 30):
                    k.box(x, 8.78, z, 1.0, .16, .6, ('steel', '#7e8786'), b=.03)
                    for i in range(5):
                        k.box(x - .36 + i * .18, 8.75, z, .05, .04, .5, INK, b=0)
            # wall kit
            for x in (4.5, 16.5, 28.5):
                k.box(x, 1.5, 25.05, 1.3, 1.5, .3, ('clean', '#7fa09a'), b=.04)
                k.box(x, 1.58, 24.88, 1.14, 1.34, .03, ('clean', '#8fb0aa'), b=.015)
                with k.at(x, 2.35, 24.86, ry=math.pi):
                    sign(k, 'volt', 0, 0, .004, .36, .36)
                for i in range(4):
                    k.pipe([(x - .45 + i * .3, 3.0, 25.1), (x - .45 + i * .3, 7.0, 25.1)], .035, STEEL if i % 2 else INK, seg=8)
            for x, n in ((9.8, 'p5'), (22.2, 'p2' if s > 0 else 'p3'), (34, 'p1')):
                with k.at(x, 2.0, 25.2, ry=math.pi):
                    k.box(0, -.72, .01, 1.05, 1.44, .02, INK, b=.005)
                    sign(k, n, 0, 0, .024, .95, 1.33)
            for x, z, ry in ((15.76, -2.2 - 5, math.pi / 2), (15.76, 12, math.pi / 2)):
                with k.at(x, 3.2, z, ry=ry):
                    k.box(0, -.2, .03, .8, .4, .06, INK, b=.02)
                    sign(k, 'exit', 0, 0, .064, .74, .36)
            # drums, gas bottles and a trolley where walls already block the way
            for x, z in ((39.8, 12), (39.7, 13), (39.8, -21), (16.6, 24.6), (17.5, 24.7)):
                k.drum(x, 0, z, r.choice(['#c96a24', '#4b6b62', '#8a8f8c']), r=.36, h=.95)
            for i in range(3):
                k.tube(39.95, .85, -11 - i * .5, .16, 1.6, ('enamel', ['#4b7a5a', '#c08a2a', '#8a3a2c'][i]), 'y', 16, b=.07)
                k.tube(39.95, 1.72, -11 - i * .5, .05, .16, STEEL, 'y', 10)
            k.box(40.2, 1.1, -11.5, .1, .06, 1.7, IRON, b=.01)
            # strip lights in the locker room
            for z in (-4, 4):
                k.box(37, 4.3, z, 2.6, .1, .34, INK, b=.02)
                k.box(37, 4.26, z, 2.5, .05, .22, COOL, b=0)
            for x in (19, 24, 29):   # corridor between the reactor and the locker room
                k.box(x, 6.4, 0, .34, .12, 4.4, INK, b=.03)
                k.box(x, 6.36, 0, .2, .05, 4.2, ('glow', '#ffd2a0' if s > 0 else '#bcd8ff', 9), b=0)
                for e in (-1.8, 1.8):
                    k.tube(x, 8.7, e, .015, 4.4, IRON, 'y', 6, b=0)
            for z in (4.5, -4.5):   # guide lines on the floor
                k.box(24, .002, z * .5, 17, .004, .1, ('enamel', '#d9a02c'), b=0, skip='-y+x-x+z-z')
            k.box(20, .002, 0, .1, .004, 4.4, tr, b=0, skip='-y+x-x+z-z')


def light(G, lay, part):
    G.sky(.05, None, '#5a6a70')
    G.lamp('SPOT', (0, 4.6, 0), '#7ff5dc', 500, .3, rot=(0, -1, 0), spot=(2.4, .5))
    for x, z in HALL:
        G.lamp('AREA', (x, 9.8, z), '#fff0da', 1300, (2.2, 2.2), rot=(0, -1, 0))
    for p in lay['parts']:
        if p.get('k') == 'glow' and p.get('d') == 6:
            G.lamp('AREA', (p['x'], 10.5, p['z']), '#f0fff8', 1500, (.8, 5.8), rot=(0, -1, 0))
    for s in (1, -1):
        G.lamp('AREA', (24 * s, 6.3, 0), '#ffd2a0' if s > 0 else '#bcd8ff', 260, (11, 4), rot=(0, -1, 0))
        G.lamp('AREA', (37 * s, 4.2, 0), '#f0fff8', 160, (3, 9), rot=(0, -1, 0))


def ring(k):
    """The brass collar that turns slowly round the core."""
    k.lathe([(2.05, -.12), (2.3, -.16), (2.42, -.08), (2.42, .08), (2.3, .16), (2.05, .12), (2.05, -.12)], ('steel', '#d8a03a'), 56)
    for i in range(12):
        with k.at(ry=i * math.pi / 6):
            k.box(2.36, -.15, 0, .3, .3, .34, INK if i % 3 else ('clean', '#c96a24'), b=.03)
            k.box(2.52, -.05, 0, .02, .1, .2, TEAL, b=0)


PROPS = {'ring': ring}
