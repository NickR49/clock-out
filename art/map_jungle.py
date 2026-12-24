"""The jungle: a river under an old temple, a cave hill on one flank and tall trees on the other.

Earth and rock are not modelled box by box. The boxes of the layout fill a grid of small cells, the cells are
rounded off and roughened, and the skin around them becomes one continuous piece of ground, cliff and cave.
"""
import math

import numpy as np

from kit import unit
from sky import noise3

SUN = dict(dir=[.5, 1, -.42], e=np.array([6.6, 5.9, 4.4]))
SKY, SKYTEX = 2.1, 'sky_jungle.webp'
BOX = ((-41, -1.1, -24.6), (41, 10, 24.6))
STONE, WOOD, ROPE, BARK, BAMBOO = ('stone', '#ffffff'), ('planks', '#c9ab84'), ('rope', '#ffffff'), ('bark', '#ffffff'), ('bamboo', '#ffffff')
MUSH, FIRE = ('glow', '#58f0d0', 2.6), ('glow', '#ff9a3c', 14)
TRIM = {0xb8432f: ('enamel', '#a83a28'), 0x3d73ad: ('enamel', '#33659b')}
GREENS = ['#5f8a34', '#6f9a3a', '#4f7c36', '#86a844', '#3f6e3a', '#7a9440']
VIEWS = [((13, 1.7, -4), (0, 1.2, 1)), ((30, 1.7, -4), (17, 3, -14)), ((29, 1.7, 13), (22, 1.5, 17)), ((24.6, 1.6, 16.4), (18.5, 1.8, 18)), ((18, 5.9, -17.5), (6, 0, -2)), ((3, 1.7, -14), (10, .4, -14)), ((0, 20, 34), (0, 0, 2)), ((26, 1.7, -11), (24.4, -1.6, -14.2))]
CAVE = [(14.6, 17.3), (19.2, 14.3), (24.8, 20.0), (18.3, 18.2), (27.6, 15.5), (20.5, 11.5), (22.5, 13), (25, 16)]
TORCH = [(12.6, 14.5), (12.6, 18.5), (19.5, 9.2), (23.5, 9.2), (30.4, 14.5), (30.4, 18.5), (32.4, 3.4), (32.4, -3.4)]


def hx(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


# ---------- ground, cliffs and caves ----------
def terrain(k, parts):
    from scipy.ndimage import gaussian_filter
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    from skimage.measure import marching_cubes
    h, lo, hi = .36, np.array([-44, -3.6, -27.6]), np.array([44, 9, 27.6])
    ax = [np.arange(lo[a], hi[a] + h, h) for a in range(3)]
    f = np.zeros([len(a) for a in ax], 'f')
    for p in parts:
        if p.t == 'box' and p.k in ('soil', 'rock'):
            a = np.array([p.x - p.w / 2, p.y, p.z - p.d / 2])
            b = np.array([p.x + p.w / 2, p.y + p.h, p.z + p.d / 2])
            c = [np.clip((np.minimum(ax[i] + h / 2, b[i]) - np.maximum(ax[i] - h / 2, a[i])) / h, 0, 1) for i in range(3)]
            f += c[0][:, None, None] * c[1][None, :, None] * c[2][None, None, :]
    f = gaussian_filter(np.minimum(f, 1), .75, mode='nearest')
    V, F, N, _ = marching_cubes(f, .5, spacing=(h,) * 3)
    V = V + lo

    def normals(V):
        n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
        o = np.zeros_like(V)
        for i in range(3):
            np.add.at(o, F[:, i], n)
        return unit(o), n
    N, fn = normals(V)
    mid = V[F].mean(1)
    if fn[(np.abs(mid[:, 1]) < .1) & (np.abs(mid[:, 0]) < 30), 1].sum() < 0:
        F = F[:, ::-1]
        N, fn = normals(V)
    # roughen: gentle on the ground, stronger on rock, wild on the cliffs around the map
    out = np.clip(np.maximum(np.abs(V[:, 0]) - 40.6, np.abs(V[:, 2]) - 23.7) / .8, 0, 1)
    flat = np.clip((N[:, 1] - .55) / .3, 0, 1) * (V[:, 1] < .4)
    amp = (.3 * (1 - flat) + .06 * flat) * (1 - out) + out * 1.5
    q = (noise3(V * .9 + 50, 3) - .5) * .6 + (noise3(V * 2.1 + 9, 4) - .5) * .4
    ledge = (noise3(V * np.array([.35, 1.5, .35]) + 70, 5) - .5) * (1 - flat) * .35 * (.5 + out)
    V = V + N * (q * amp * 1.6 + ledge)[:, None]
    N, fn = normals(V)
    un = unit(fn)
    mid = V[F].mean(1)
    # paint
    big, small = noise3(V * .22 + 30, 8), noise3(V * 1.3 + 12, 9)
    col = np.ones((len(V), 3)) * (.74 + .2 * big + .12 * small)[:, None]
    top = np.clip((N[:, 1] - .35) / .5, 0, 1)[:, None]
    lush = np.clip((noise3(V * .45 + 80, 11) - .35) / .3, 0, 1)[:, None] * top
    col *= 1 - lush * (1 - hx('#9cc07c'))
    rockish = np.clip((V[:, 1] - .15) / .7, 0, 1)[:, None]
    col *= 1 - rockish * top * (1 - hx('#a8b878'))
    damp = np.clip((-.05 - V[:, 1]) / .5, 0, 1)[:, None]
    col *= 1 - damp * (1 - hx('#8d8a68'))
    foot = np.clip(1 - np.abs(V[:, 1] - .12) / .3, 0, 1)[:, None] * (1 - top * .8)
    col *= 1 - foot * .3
    soil = ((un[:, 1] > .66) & (mid[:, 1] < .3)) | (mid[:, 1] < -.12)
    a = np.argmax(np.abs(un), 1)
    lab = a * 2 + (un[np.arange(len(F)), a] > 0)
    cell = np.floor((mid - lo) / 4.5).astype(int)
    key = lab + 6 * (soil + 2 * (cell[:, 0] + 40 * (cell[:, 1] + 10 * cell[:, 2])))
    # triangles that share an edge and a label belong to one patch
    E = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1)
    who = np.tile(np.arange(len(F)), 3)
    o = np.lexsort((E[:, 1], E[:, 0]))
    E, who = E[o], who[o]
    s = (E[1:] == E[:-1]).all(1) & (key[who[1:]] == key[who[:-1]])
    _, comp = connected_components(coo_matrix((np.ones(s.sum()), (who[:-1][s], who[1:][s])), (len(F),) * 2), False)
    order = np.argsort(comp, kind='stable')
    for ids in np.split(order, np.flatnonzero(np.diff(comp[order])) + 1):
        i0 = ids[0]
        if mid[ids, 1].max() < -3.45 or (np.abs(mid[ids, 0]).min() > 43.6) or (np.abs(mid[ids, 2]).min() > 27.2):
            continue
        vs, inv = np.unique(F[ids], return_inverse=True)
        ij = {0: [2, 1], 1: [0, 2], 2: [0, 1]}[a[i0]]
        P = V[vs]
        k.chart(('soil' if soil[i0] else 'rock', '#ffffff'), P, N[vs], inv.reshape(-1, 3).tolist(), P[:, ij], uv=P[:, ij])
        k.charts[-1].update(col=col[vs], keep=True)
    print('terrain', len(F), 'triangles')


# ---------- plants ----------
def blade(k, p, d, l, w, tint, droop=.5, n=3, fold=.25, soft=None, scale=.35):
    """A leaf from p along d. Bends down as it goes and folds along the middle."""
    d = unit(d)
    s = unit(np.cross(d, [0, 1, 0]) + 1e-6)
    V, N, uv, L = [], [], [], []
    pos, cur = np.array(p, float), d.copy()
    for i in range(n + 1):
        t = i / n
        ww = w * (math.sin(math.pi * min(1, .12 + t * .88)) ** .7 if i < n else 0) * .5
        up = unit(np.cross(s, cur))
        for q in (-1, 0, 1):
            V.append(pos + s * q * ww + up * (abs(q) * fold * ww))
            m = up - s * q * fold * .8
            N.append(unit(m) if soft is None else unit(unit(m) * .45 + soft))
            uv.append((.5 + q * .5 * (ww / (w * .5 + 1e-9) * .9 + .1), t))
            L.append((q * w * .5, t * l))
        pos = pos + cur * l / n
        cur = unit(cur + np.array([0, -droop / n, 0]) * 1.6)
    F = []
    for i in range(n):
        for q in (0, 1):
            a = i * 3 + q
            F.append([a, a + 1, a + 4, a + 3] if i < n - 1 else [a, a + 1, (n * 3) + 1])
    k.scale = scale
    k.chart(('leaf', tint), V, N, k.face(V, N, F), L, uv=uv)
    k.charts[-1]['keep'] = True
    k.scale = 1


def tone(r, base=None, v=.14):
    c = hx(base or GREENS[r.integers(len(GREENS))]) * (1 + r.normal(0, v)) * (1 + r.normal(0, .05, 3))
    return '#%02x%02x%02x' % tuple((np.clip(c, 0, 1) * 255).astype(int))


def fern(k, x, y, z, s, n=8, tint=None):
    r = k.rng
    for i in range(n):
        a = i / n * 6.283 + r.random() * .6
        blade(k, (x, y - .03, z), (math.cos(a), .9 + r.random() * .7, math.sin(a)), s * (.8 + r.random() * .4), s * .26, tone(r, tint), 1.25, 3)


def grass(k, x, y, z, s):
    r = k.rng
    t = tone(r, '#7d9a42')
    for _ in range(6):
        a = r.random() * 6.283
        blade(k, (x + math.cos(a) * .07, y - .03, z + math.sin(a) * .07), (math.cos(a) * .5, 1.2, math.sin(a) * .5), s * (.6 + r.random() * .6), .05, t, .7, 2, scale=.2)


def banana(k, x, y, z, s, n=7):
    r = k.rng
    with k.at(x, y, z):
        k.lathe([(.09 * s, -.1), (.07 * s, .5 * s), (.04 * s, .9 * s)], ('bark', '#b5c07a'), 8)
    for i in range(n):
        a = i / n * 6.283 + r.random() * .5
        blade(k, (x, y + .75 * s, z), (math.cos(a), 1.1 + r.random() * .9, math.sin(a)), s * (1.3 + r.random() * .6), s * .46, tone(r, ['#5f9438', '#6fa23f', '#4d8438'][i % 3]), 1.2, 4, .3)


def clump(k, c, rad, n, size):
    """A ball of foliage. Leaves share a rounded shading so the crown reads as one mass."""
    r = k.rng
    t = GREENS[r.integers(len(GREENS))]
    for _ in range(n):
        d = unit(r.normal(0, 1, 3) * [1, .7, 1] + [0, .25, 0])
        p = c + d * rad * (.35 + .65 * r.random() ** .5) * [1, .62, 1]
        blade(k, p, d + r.normal(0, .5, 3), size * (.7 + r.random() * .6), size * .5, tone(r, t), .7, 2, .25, soft=unit(d + [0, .5, 0]) * .9, scale=.22)


def bar(k, pts, r0, r1, mat, seg=7):
    """Tapering round limb through a list of points."""
    pts = np.asarray(pts, float)
    d = unit(np.gradient(pts, axis=0))
    ref = np.array([0, 1, 0.]) if abs(d[0][1]) < .8 else np.array([1., 0, 0])
    V, N, L, run = [], [], [], 0
    for i, (p, t) in enumerate(zip(pts, d)):
        s = unit(np.cross(t, ref))
        u = np.cross(s, t)
        R = r0 + (r1 - r0) * i / (len(pts) - 1)
        run += np.linalg.norm(pts[i] - pts[i - 1]) if i else 0
        for j in range(seg + 1):
            a = j / seg * 6.2832
            n = s * math.cos(a) + u * math.sin(a)
            V.append(p + n * R)
            N.append(n)
            L.append((a * max(r0, r1), run))
    F = [[i * (seg + 1) + j, i * (seg + 1) + j + 1, (i + 1) * (seg + 1) + j + 1, (i + 1) * (seg + 1) + j] for i in range(len(pts) - 1) for j in range(seg)]
    k.chart(mat, V, N, k.face(V, N, F), L, uv=L)
    k.charts[-1]['keep'] = True


def curve(a, b, c, n=7):
    t = np.linspace(0, 1, n)[:, None]
    return (1 - t) ** 2 * np.array(a, float) + 2 * t * (1 - t) * np.array(b, float) + t * t * np.array(c, float)


def tree(k, x, z, r, h=14, y=0, crown=9, leaves=46, near=True):
    g = k.rng
    na, nh, ph, lob = 22 if near else 10, 13 if near else 6, g.random() * 6, g.integers(4, 7)
    H = np.concatenate([[-.4, 0, .3, .7, 1.2, 2], np.linspace(3, h, nh - 6)]) if near else np.linspace(-.5, h, nh)
    lean = g.normal(0, .35, 2) if near else g.normal(0, 1, 2)

    def rad(a, yy):
        t = max(yy, 0)
        return r * (1 - .45 * t / h) * (1 + (.12 + .75 * math.exp(-t * 1.15)) * max(0, math.cos(lob * a + ph)) ** 2 + .05 * math.sin(3 * a + t * .8 + ph))
    for half in (0, 1):
        A = np.linspace(half * math.pi, (half + 1) * math.pi, na // 2 + 1)
        V, L = [], []
        for yy in H:
            o = lean * (max(yy, 0) / h) ** 2 * 1.5
            for a in A:
                R = rad(a, yy)
                V.append((x + o[0] + math.cos(a) * R, y + yy, z + o[1] + math.sin(a) * R))
                L.append((a * r, yy))
        V, n = np.array(V), len(A)
        F = [[i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1, i * n + j + 1] for i in range(len(H) - 1) for j in range(n - 1)]
        N = np.zeros_like(V)
        for yi, yy in enumerate(H):
            for j, a in enumerate(A):
                e = 1e-3
                dr = (rad(a + e, yy) - rad(a - e, yy)) / (2 * e)
                N[yi * n + j] = (math.cos(a) * rad(a, yy) + math.sin(a) * dr, .15 * r, math.sin(a) * rad(a, yy) - math.cos(a) * dr)
        k.chart(BARK, V, N, k.face(V, N, F), L, uv=L)
        k.charts[-1]['keep'] = True
    topp = np.array([x + lean[0] * 1.5, y + h, z + lean[1] * 1.5])
    clump(k, topp + [0, .8, 0], 2.4, leaves, 1.5)
    ends = []
    for i in range(crown):
        a, t = i * 2.4 + ph, .66 + .32 * (i / crown)
        p = np.array([x + lean[0] * 1.5 * t * t, y + h * t, z + lean[1] * 1.5 * t * t])
        q = p + np.array([math.cos(a), 0, math.sin(a)]) * (2.4 + g.random() * 2.4) + [0, .9 + g.random() * 1.6, 0]
        bar(k, curve(p, (p + q) / 2 + [0, -.3, 0], q, 5), r * .26, r * .08, BARK, 6)
        clump(k, q, 1.7 + g.random() * .7, leaves, 1.35)
        ends.append((p + q) / 2)
    if near:   # loose creepers, and one winding round the trunk
        for p in ends[::2]:
            l = 2.5 + g.random() * 3.2
            if p[1] - l > 3.2:
                creeper(k, p, l)
        t = np.linspace(0, 1, 26)
        bar(k, [(x + math.cos(ph + a * 9) * (rad(ph + a * 9, a * 8) + .02), y + a * 8, z + math.sin(ph + a * 9) * (rad(ph + a * 9, a * 8) + .02)) for a in t], .05, .025, ('bark', '#9fb06a'), 5)


def creeper(k, p, l):
    g = k.rng
    a = np.linspace(0, 1, 7)[:, None]
    pts = np.array(p) + a * [0, -l, 0] + np.sin(a * 5 + g.random() * 6) * [.12, 0, .1]
    bar(k, pts, .022, .012, ('bark', '#9fb06a'), 5)
    for q in pts[1:]:
        b = g.random() * 6.283
        blade(k, q, (math.cos(b), -.2, math.sin(b)), .3, .17, tone(g, '#6f9a3a'), .8, 2, scale=.2)


def climber(k, c):
    """A climbable vine. Always thick, bright and in flower, so it cannot be mistaken for decoration."""
    g, x, z, y1, dx, dz = k.rng, c['x'], c['z'], c['y1'], c['dx'], c['dz']
    T = np.linspace(0, 1, 22)
    for i in range(3):
        o = i * 2.094
        pts = [(x + dx * .16 + math.cos(o + t * 11) * .1, t * (y1 + .12), z + dz * .16 + math.sin(o + t * 11) * .1) for t in T]
        pts += [(x + dx * (.5 + .1 * i) + dz * .1 * (i - 1), y1 + .12, z + dz * (.5 + .1 * i) + dx * .1 * (i - 1)), (x + dx * 1.1 + dz * .3 * (i - 1), y1 + .03, z + dz * 1.1 + dx * .3 * (i - 1))]
        bar(k, pts, .055, .04, ('bark', '#b9d26a'), 7)
    for i in range(int(y1 / .2)):
        yy, a = .25 + i * .2, i * 2.4
        d = np.array([math.cos(a) - dx * .7, .1, math.sin(a) - dz * .7])
        blade(k, (x + dx * .16 + d[0] * .08, yy, z + dz * .16 + d[2] * .08), d, .34, .2, tone(g, '#93c23e', .08), .7, 2, scale=.5)
        if i % 3 == 0:
            for j in range(5):
                b = j * 1.257
                e1 = unit(np.cross(d, [0, 1, 0]))
                e2 = np.cross(e1, unit(d))
                m = e1 * math.cos(b) + e2 * math.sin(b)
                blade(k, np.array([x + dx * .16, yy + .06, z + dz * .16]) + unit(d) * .2, m + unit(d) * .5, .1, .07, '#ffb038', .1, 2, scale=.5)


def shroom(k, x, y, z, s):
    with k.at(x, y, z, rx=k.rng.normal(0, .12), rz=k.rng.normal(0, .12)):
        k.lathe([(.05 * s, -.05), (.035 * s, .3 * s), (.05 * s, .42 * s)], ('enamel', '#cfe6d8'), 8)
        k.lathe([(.02 * s, .36 * s), (.2 * s, .36 * s), (.21 * s, .4 * s), (.15 * s, .5 * s), (.06 * s, .56 * s), (0, .57 * s)], MUSH, 12)


def torch(k, x, y, z):
    with k.at(x, y, z):
        k.tube(0, .75, 0, .045, 1.5, BAMBOO, 'y', 8)
        k.lathe([(.05, 1.45), (.13, 1.6), (.14, 1.72), (.1, 1.72)], ('steel', '#5c5a57'), 10)
        for q in (1.5, 1.35):
            k.tube(0, q, 0, .06, .05, ROPE, 'y', 8)
        k.lathe([(0, 1.66), (.09, 1.7), (.1, 1.8), (.06, 1.95), (.02, 2.1), (0, 2.14)], FIRE, 9)


# ---------- things people built ----------
def palisade(k, p):
    along = p.d >= p.w
    L, T = (p.d, p.w) if along else (p.w, p.d)
    g = k.rng
    with k.at(p.x, p.y, p.z, ry=math.pi / 2 if along else 0):
        if p.h < 2:
            for i in range(3):
                k.tube(0, p.h * (i + .5) / 3, 0, p.h / 6 + .02, L + .3, ('bark', '#d8c0a0'), 'x', 10)
            return
        n = max(1, round(L / .42))
        for i in range(n):
            xx, r = -L / 2 + L / n * (i + .5), L / n / 2 + .015
            top = p.h + g.random() * .25
            with k.at(xx, 0, 0, ry=g.random() * 6):
                k.lathe([(r, -.1), (r * .96, top - .3), (r * .96, top - .3), (.02, top + .1), (0, top + .1)], ('bark', tone(g, '#cfb491', .06)), 10)
        for yy in (.9, 2.9):
            for e in (1, -1):
                k.tube(0, yy, e * (T * .5 + .03), .06, L, BAMBOO, 'x', 8)
                for i in range(0, n, 3):
                    k.box(-L / 2 + L / n * (i + .5), yy, e * (T * .5 + .04), .1, .16, .16, ROPE, b=.03, base=False)


def blocks(k, x, y, z, w, h, d, course=.45):
    """A wall laid from worn stone blocks."""
    g, n = k.rng, max(1, round(h / course))
    al = w >= d
    L, T = (w, d) if al else (d, w)
    with k.at(x, y, z, ry=0 if al else math.pi / 2):
        for r in range(n):
            m = max(1, round(L / .8))
            cut = [-L / 2] + [-L / 2 + L * (i + (.5 if r % 2 else 0)) / m for i in range(0 if r % 2 else 1, m)] + [L / 2]
            for a, b in zip(cut, cut[1:]):
                if b - a > .05:
                    v = tone(g, '#e9e4d4', .05)
                    k.box((a + b) / 2, r * h / n, g.normal(0, .012), b - a - .02, h / n - .015, T - .02 - g.random() * .05, ('stone', v), b=.05)


def column(k, x, y, z, h, broken):
    g = k.rng
    with k.at(x, y, z):
        k.box(0, 0, 0, .95, .22, .95, STONE, b=.05)
        n = max(1, round((h - .22) / .6))
        for i in range(n):
            hh = (h - .22) / n
            with k.at(g.normal(0, .012), .22 + i * hh, g.normal(0, .012), ry=g.random() * 6):
                k.lathe([(0, 0), (.36, 0), (.41, .04), (.41, hh - .05), (.36, hh - .01), (0, hh - (.0 if not broken or i < n - 1 else .06))], ('stone', tone(g, '#e6e0cc', .05)), 16)


def face(k):
    """A stone giant looking out of the cliff."""
    S = ('stone', '#d9d3bf')
    D = ('stone', '#8f8a78')
    k.box(0, 0, -.5, 5.4, 7.2, 1.2, D, b=.2)
    k.box(0, 5.1, .15, 5.0, 1.5, 1.3, S, b=.22)
    k.box(0, 4.55, .45, 4.6, .6, 1.1, S, b=.15)
    k.box(0, 2.7, .45, .95, 2.1, 1.3, S, b=.2)
    k.box(0, 2.45, .65, 1.35, .6, 1.2, S, b=.18)
    for e in (1, -1):
        k.box(e * 1.45, 3.6, .1, 1.5, .85, .3, ('stone', '#6e6a5a'), b=.06)
        k.tube(e * 1.45, 4.0, .28, .3, .16, ('glow', '#ffb24a', 4), 'z', 18)
        k.box(e * 1.9, 1.4, .15, 1.3, 2.1, 1.0, S, b=.25)
        k.box(e * 2.85, 1.6, -.1, .6, 3.6, .9, S, b=.16)
        k.box(e * 2.85, .8, .05, .45, .9, .6, ('stone', '#c9b27a'), b=.12)
    k.box(0, 1.75, .3, 2.5, .28, .9, S, b=.1)
    k.box(0, 1.3, .15, 2.1, .36, .5, ('stone', '#4a4638'), b=.04)
    k.box(0, .55, .3, 2.7, .75, 1.0, S, b=.2)
    for i in range(7):
        a = (i - 3) * .33
        with k.at(math.sin(a) * 3.0, 6.2 + math.cos(a) * .7 - .5, .1, rz=-a):
            k.box(0, 0, 0, .7, 1.2 + (.35 if i % 2 else 0), .5, S if i % 2 else D, b=.1)


def build(k, parts, generic):
    import json
    g = k.rng
    lay = json.load(open('/tmp/layout/jungle.json'))
    terrain(k, parts)
    solids = []
    for p in parts:
        x, y, z = p.x, p.y, p.z
        if p.t == 'box' and not p.ghost and (p.y or 0) < .6 and p.y + p.h > .5:
            solids.append((x - p.w / 2, x + p.w / 2, z - p.d / 2, z + p.d / 2))
        if p.t == 'tube':
            solids.append((x - p.r, x + p.r, z - p.r, z + p.r))
            tree(k, x, z, p.r)
        elif p.t == 'sign':
            generic(k, p)
        elif p.t != 'box' or p.k in ('soil', 'rock'):
            continue
        elif p.k == 'bark':
            ln, ax = (p.w, 'x') if p.w > p.d else (p.d, 'z')
            r = .52
            with k.at(x, y + p.h - r + .02, z):
                k.tube(0, 0, 0, r, ln, BARK, ax, 16, r2=r * .94, caps='')
                for e in (1, -1):
                    k.tube(*((e * (ln / 2 - .02), 0, 0) if ax == 'x' else (0, 0, e * (ln / 2 - .02))), r * .93, .06, ('planks', '#e8cfa4'), ax, 16)
                for i in range(4):
                    s = -ln * .4 + g.random() * ln * .8
                    fern(k, *((s, r - .05, .1) if ax == 'x' else (.1, r - .05, s)), .22, 5)
        elif p.k == 'stone':
            if p.w == 9:
                blocks(k, 0, -1.3, 0, 8.96, 1.3, 8.96)
                for i in range(6):
                    for j in range(6):
                        k.box(-3.75 + i * 1.5, 0, -3.75 + j * 1.5, 1.47, .345 - g.random() * .02, 1.47, ('concrete', tone(g, '#c4bfa4', .06)), b=.05, skip='-y')
                for r0, r1 in ((1.0, 1.15), (2.1, 2.3)):
                    k.lathe([(r0, .352), (r1, .352), (r1, .357), (r0, .357)][::-1], ('stone', '#7d7a66'), 40)
            elif p.w == .9 and p.d == .9:
                column(k, x, y, z, p.h, True)
            else:
                blocks(k, x, y, z, p.w, p.h, p.d)
        elif p.k == 'planks' and p.w == 5 and p.d == 5:   # tree deck
            for i in range(14):
                k.box(x - 2.5 + 5 / 14 * (i + .5), 4.33, z, 5 / 14 - .02, .11, 5 + g.normal(0, .05), ('planks', tone(g, '#c9ab84', .08)), b=.012)
            for e in (-1.7, 0, 1.7):
                k.tube(x, 4.22, z + e, .11, 5.1, ('bark', '#d8c0a0'), 'x', 8)
            for sx in (1, -1):
                for sz in (1, -1):
                    bar(k, [(x + sx * .5, 2.2, z + sz * .5), (x + sx * 2.1, 4.2, z + sz * 2.1)], .1, .08, ('bark', '#d8c0a0'), 7)
                    k.tube(x + sx * 2.4, 4.9, z + sz * 2.4, .06, 1.1, BAMBOO, 'y', 8)
        elif p.k == 'planks':
            if p.h > 1:
                palisade(k, p)
            else:
                generic(k, p)
        elif p.k == 'bamboo' and p.h == .3:   # roof
            k.box(x, 4.42, z, p.w, .1, p.d, BAMBOO, b=0)
            for i in range(420):
                a, b = g.random(2)
                s = 1 if g.random() < .5 else -1
                blade(k, (x + (a - .5) * p.w * 1.02, 4.62 + (1 - abs(b)) * .75, z + s * b * p.d * .5), (g.normal(0, .25), -.18, s), 1.3, .4, tone(g, '#b49a5a', .1), .3, 2)
        elif p.k == 'bamboo':   # foot bridges
            al = p.w > p.d
            ln, wd = max(p.w, p.d), min(p.w, p.d)
            with k.at(x, y, z, ry=0 if al else math.pi / 2):
                n = round(ln / .26)
                for i in range(n):
                    k.tube(-ln / 2 + ln / n * (i + .5), p.h - .09, 0, .085, wd + g.random() * .16, ('bamboo', tone(g, '#f0e4c0', .06)), 'z', 8)
                for e in (1, -1):
                    k.tube(0, p.h - .2, e * wd * .4, .08, ln, ('bark', '#d8c0a0'), 'x', 8)
                    for yy, s in ((.95, .22), (.55, .12)):
                        k.cable((-ln / 2, p.h + yy, e * wd * .54), (ln / 2, p.h + yy, e * wd * .54), .028, ROPE, s)
                    for i in range(int(ln / .9) + 1):
                        t = i / int(ln / .9)
                        k.tube(-ln / 2 + ln * t, p.h + .45, e * wd * .54, .016 if 0 < t < 1 else .055, .9 if t in (0, 1) else .7 - .3 * (1 - (2 * t - 1) ** 2), ROPE if 0 < t < 1 else BAMBOO, 'y', 7)
        elif p.k == 'plain':
            m = TRIM.get(p.c)
            if p.is_('plain', .7, 2.1, 1.7):
                k.box(x, y + .06, z, .62, 1.0, 1.6, ('planks', '#d0b896'), b=.03)
                k.box(x, y + 1.08, z, .66, .95, 1.66, m, b=.05)
                for q in (-.55, .55):
                    k.box(x, y, z + q, .7, 2.1, .1, ('steel', '#5c5a57'), b=.02)
            else:
                k.box(x, y, z, p.w, p.h, p.d, m, b=.03)
    dress(k, lay, np.array(solids))


def dress(k, lay, S):
    g = k.rng
    riv, pits = np.array(lay['river']), np.array(lay['pits'])

    def gap(x, z):   # distance to the nearest solid thing
        d = np.hypot(np.maximum(0, np.maximum(S[:, 0] - x, x - S[:, 1])), np.maximum(0, np.maximum(S[:, 2] - z, z - S[:, 3])))
        return min(d.min(), 24 - abs(z), 41 - abs(x))

    def wet(x, z, m=0.):
        return ((x > riv[:, 0] - m) & (x < riv[:, 1] + m) & (z > riv[:, 2] - m) & (z < riv[:, 3] + m)).any() or (np.abs(pits - [x, z]).max(1) < lay['pit'] + .15 + m).any()

    def cave(x, z):
        x, z = (x, z) if z > 0 else (-x, -z)
        return 13 < x < 30 and z > 9.6
    done = dict(fern=0, grass=0, big=0)
    for _ in range(16000):
        x, z = g.random() * 82 - 41, g.random() * 48 - 24
        if wet(x, z, .1) or (abs(x) > 32.5 and abs(z) < 9.5) or (abs(x) < 4.6 and abs(z) < 4.6):
            continue
        d, c = gap(x, z), cave(x, z)
        if d < .06:
            continue
        if c:
            continue
        thick = noise3(np.array([[x * .45 + 80, 80., z * .45 + 80]]), 11)[0]
        if d < .9 and done['fern'] < 620:
            fern(k, x, 0, z, .45 + g.random() * .55)
            done['fern'] += 1
        elif done['grass'] < 1500 and g.random() < (thick - .34) * 4:
            grass(k, x, 0, z, .2 + g.random() * .24)
            done['grass'] += 1
    print(done)
    for x0, x1, z0, z1 in riv:   # reeds along the banks, lily pads on the water
        for _ in range(26):
            e = g.random() < .5
            x, z = (x0 + .1 if e else x1 - .1, z0 + g.random() * (z1 - z0)) if x1 - x0 < 5 else (x0 + g.random() * (x1 - x0), z0 + .1 if e else z1 - .1)
            if abs(x) < 5.4 and abs(z) < 5 or abs(z) > 24:
                continue
            for i in range(5):
                a = g.random() * 6.283
                blade(k, (x, -.5 - g.random() * .4, z), (math.cos(a) * .25, 1, math.sin(a) * .25), .9 + g.random() * .6, .06, tone(g, '#6d8f3c'), .35, 2, scale=.2)
        for _ in range(9 if x1 - x0 < 5 else 5):
            x, z = x0 + .8 + g.random() * (x1 - x0 - 1.6), z0 + 1 + g.random() * (z1 - z0 - 2)
            if abs(x) < 5.6 and abs(z) < 5 or abs(z) > 23:
                continue
            r, a0 = .26 + g.random() * .24, g.random() * 6
            A = np.linspace(a0, a0 + 5.8, 12)
            V = [(x, -.285, z)] + [(x + math.cos(a) * r, -.28 + .015 * (i % 2), z + math.sin(a) * r) for i, a in enumerate(A)]
            k.chart(('leaf', tone(g, '#5f9a45')), V, [(0, 1, 0)] * 13, k.face(V, [(0, 1, 0)] * 13, [[0, i, i + 1] for i in range(1, 12)]), [(v[0], v[2]) for v in V], uv=[(.5, .5)] + [(.5 + .45 * math.cos(a), .5 + .45 * math.sin(a)) for a in A])
            k.charts[-1]['keep'] = True
    for c in lay['climbs']:
        climber(k, c)
    for s in (1, -1):
        with k.at(ry=0 if s > 0 else math.pi):
            for x, z in ((-3, 23.4), (12, 22.8), (31.6, 23.2), (31.8, 10.2), (11.2, -23.3), (16, -23), (25.6, -23.2), (31.8, -23), (32, -10.4), (22.4, -1), (12.2, 21.2), (-4.6, 21), (15, -13.4), (3.8, -23.2), (-1, -22.6)):
                banana(k, x, 0, z, 1.1 + g.random() * .7, 9)
            for _ in range(46):   # hill top
                x, z = 13.4 + g.random() * 16, 10 + g.random() * 13.6
                if not (19.8 < x < 23.2 and 17.6 < z < 21) and not (15.4 < x < 17.4 and 11.5 < z < 13.3) and not (25.2 < x < 27.8 and 19.4 < z < 21.6):
                    fern(k, x, 5.02, z, .25 + g.random() * .3, 6) if g.random() < .4 else grass(k, x, 5.02, z, .3)
            for x, z in CAVE:
                for _ in range(4):
                    shroom(k, x + g.normal(0, .22), 0, z + g.normal(0, .22), .4 + g.random() * .7)
            for x, z in TORCH:
                torch(k, x, 0, z)
            for _ in range(10):   # roots and creepers over the cave mouths
                t, q = g.integers(3), g.random() * 3
                creeper(k, [(12.85, 3.3, 15 + q), (20 + q, 3.3, 9.45), (30.15, 3.3, 15 + q)][t], .5 + g.random() * .6)
            with k.at(1.0, 0, -24.0):
                face(k)
            for px, pz in lay['pits'][::2]:   # sharpened stakes
                for i in range(4):
                    for j in range(4):
                        with k.at(px - 1 + i * .66 + g.normal(0, .06), -3.25, pz - 1 + j * .66 + g.normal(0, .06), rx=g.normal(0, .1), rz=g.normal(0, .1)):
                            hh = .9 + g.random() * .5
                            k.lathe([(.075, 0), (.07, hh * .66), (.07, hh * .66), (0, hh)], ('bamboo', '#e9d9a8'), 7)
    for i in range(46):   # forest behind the cliffs
        a = i / 46 * 6.283
        x, z = math.cos(a) * 47, math.sin(a) * 31
        m = max(abs(x) / 45, abs(z) / 28.5)
        x, z = x / m + g.normal(0, 1), z / m + g.normal(0, .8)
        tree(k, x, z, .5 + g.random() * .3, 6 + g.random() * 6, 6.6, 8, 30, False)
    for i in range(210):   # creepers down the cliffs
        a, y0 = int(g.random() * 6), 7.6 - g.random() * 1.2
        x, z, n = [(g.random() * 80 - 40, 24.1, (0, -1)), (g.random() * 80 - 40, -24.1, (0, 1))][a % 2] + () if a < 4 else (41 * (1 if a == 4 else -1), (9.5 + g.random() * 14) * (1 if g.random() < .5 else -1), (-1 if a == 4 else 1, 0))
        if abs(abs(x) - 1) < 3.6 and x * z < 0 and a < 4:
            continue
        for j in range(int((1.5 + g.random() * 5) / .3)):
            q = g.normal(0, .1, 2)
            blade(k, (x + q[0], y0 - j * .3, z + q[1]), (n[0] + g.normal(0, .5), .2, n[1] + g.normal(0, .5)), .42 + g.random() * .2, .28, tone(g, '#5f8a38'), 1.5, 2, scale=.25)
    for i in range(150):   # bushes hanging over the edge
        a = g.random() * 4
        x, z = [(g.random() * 82 - 41, 24.9), (g.random() * 82 - 41, -24.9), (42, g.random() * 50 - 25), (-42, g.random() * 50 - 25)][int(a)]
        clump(k, np.array([x, 7.7 + g.random() * .8, z]), 1.1 + g.random() * .7, 16, 1.0)


def light(G, lay, part):
    d = SUN['dir']
    if part in ('all', 'sun'):
        G.lamp('SUN', (0, 30, 0), '#fff2d2', 6.6, size=.02, rot=(-d[0], -d[1], -d[2]))
    if part in ('all', 'rest'):
        G.sky(SKY, G.TEX / SKYTEX)
        for s in (1, -1):
            for x, z in CAVE:
                G.lamp('POINT', (x * s, .75, z * s), '#8af0d8', 34, .25)
            for x, z in TORCH:
                G.lamp('POINT', (x * s, 2.0, z * s), '#ff9440', 90, .12)
            G.lamp('POINT', (37 * s, 3.6, 0), '#ffd9a0', 300, .3)


def cover(k):
    """Half of the leaf mat that hides a pit, hinged along x = -1.35."""
    g = k.rng
    for i in range(5):
        k.tube(-.68, -.05, -1.1 + i * .55, .028, 1.36, ('bamboo', '#d8c890'), 'x', 6)
        k.tube(-1.2 + i * .28, -.03, 0, .024, 2.66, ('bamboo', '#d8c890'), 'z', 6)
    for _ in range(95):
        a = g.random() * 6.283
        blade(k, (-1.32 + g.random() * 1.24, .0 + g.random() * .03, -1.28 + g.random() * 2.56), (math.cos(a), .06, math.sin(a)), .4 + g.random() * .25, .2, tone(g, ['#8f7a3a', '#7c8a3a', '#a07a3a', '#6d7f36'][g.integers(4)]), .15, 2)


PROPS = {'cover': cover}
