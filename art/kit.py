"""Geometry kit for the maps. Everything is written in game space: x right, y up, z towards the viewer, metres.

Shapes are stored as charts: small flat patches that know both their surface texture coordinates and their
own rectangle for the baked light map. Edges are rounded and carry smooth normals so they catch light.
"""
import math
import numpy as np

# texture set -> metres covered by one repeat
TILE = {'brick': 2, 'floor': 4, 'concrete': 4, 'panel': 3, 'enamel': 2, 'rust': 2, 'steel': 2, 'planks': 2, 'subway': 2, 'terrazzo': 2.4, 'labtile': 3,
        'gravel': 2, 'clean': 2, 'tread': 1, 'hazard': 1.6, 'cloth': 1,
        'soil': 3, 'rock': 3, 'bark': 2, 'leaf': 1, 'stone': 2.4, 'bamboo': 1, 'rope': .5}


def rot(axis, a):
    c, s = math.cos(a), math.sin(a)
    m = np.eye(4)
    i, j = {'x': (1, 2), 'y': (2, 0), 'z': (0, 1)}[axis]
    m[i, i] = m[j, j] = c
    m[i, j], m[j, i] = -s, s
    return m


def move(x, y, z):
    m = np.eye(4)
    m[:3, 3] = x, y, z
    return m


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


class Kit:
    def __init__(self, seed=1):
        self.charts, self.stack, self.scale, self.rng = [], [np.eye(4)], 1.0, np.random.default_rng(seed)

    # transform handling: with k.at(x, y, z, ry=...):
    def at(self, x=0, y=0, z=0, ry=0, rx=0, rz=0, m=None):
        k, t = self, move(x, y, z) @ rot('y', ry) @ rot('x', rx) @ rot('z', rz) if m is None else m

        class C:
            def __enter__(s):
                k.stack.append(k.stack[-1] @ t)

            def __exit__(s, *a):
                k.stack.pop()
        return C()

    def chart(self, mat, V, N, F, L, uv=None):
        """V points, N normals, F polygons, L light map coordinates in metres, uv texture coordinates in metres."""
        T = self.stack[-1]
        V, N, L = np.asarray(V, float), unit(N), np.asarray(L, float)
        P, M = V @ T[:3, :3].T + T[:3, 3], N @ T[:3, :3].T
        if uv is None:  # project from the side the patch faces
            a = np.argmax(np.abs(M.mean(0)))
            uv = P[:, [2, 1]] if a == 0 else P[:, [0, 2]] if a == 1 else P[:, [0, 1]]
        self.charts.append(dict(mat=mat, V=P, N=M, F=F, L=L - L.min(0), uv=np.asarray(uv, float), scale=self.scale))

    # ---------- basic shapes ----------
    def box(self, x, y, z, w, h, d, mat, b=.02, skip='', whole=False, base=True):
        """x,z centre, y bottom (or centre with base=False). skip names hidden sides, such as '-y+x'."""
        y = y + h / 2 if base else y
        c, H = np.array([x, y, z]), np.array([w, h, d]) / 2
        b = min(b, min(H) * .45)
        for a in range(3):
            for s in (1, -1):
                if ('+' if s > 0 else '-') + 'xyz'[a] in skip:
                    continue
                n = np.zeros(3)
                n[a] = s
                u, v = (a + 1) % 3, (a + 2) % 3
                if s < 0:
                    u, v = v, u
                hu, hv = H[u], H[v]
                V, N = [], []

                def put(pu, pv, nu, nv, nn):
                    p = np.zeros(3)
                    q = unit([nu, nv, nn])
                    p[u], p[v], p[a] = pu + q[0] * b, pv + q[1] * b, s * (H[a] - b + q[2] * b)
                    m = np.zeros(3)
                    m[u], m[v], m[a] = q[0], q[1], q[2] * s
                    V.append(c + p)
                    N.append(m)
                iu, iv = hu - b, hv - b
                C = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
                for cu, cv in C:
                    put(cu * iu, cv * iv, 0, 0, 1)
                F = [[0, 1, 2, 3]]
                if b > .004:
                    for cu, cv in C:
                        put(cu * iu, cv * iv, cu, 0, 1)
                        put(cu * iu, cv * iv, cu, cv, 1)
                        put(cu * iu, cv * iv, 0, cv, 1)
                    for i in range(4):
                        j, A, B = (i + 1) % 4, 4 + i * 3, 4 + ((i + 1) % 4) * 3
                        horizontal = i % 2 == 0
                        F.append([i, A + 2, B + 2, j] if horizontal else [i, A, B, j])
                        F.append([i, A, A + 1, A + 2] if i % 2 == 0 else [i, A + 2, A + 1, A])
                else:
                    V, N = [], []
                    b_, b = b, 0
                    for cu, cv in C:
                        put(cu * hu, cv * hv, 0, 0, 1)
                    b = b_
                    F = [[0, 1, 2, 3]]
                L = np.asarray(V)[:, [u, v]]
                self.chart(mat, V, N, F, L, uv=(L - L.min(0)) / np.ptp(L, 0) * TILE.get(mat[0], 1) if whole else None)

    def plane(self, pts, mat, uv=None):
        p = np.asarray(pts, float)
        n = np.cross(p[1] - p[0], p[2] - p[0])
        e1 = unit(p[1] - p[0])
        e2 = unit(np.cross(n, e1))
        self.chart(mat, p, [n] * len(p), [list(range(len(p)))], np.stack([p @ e1, p @ e2], -1), uv)

    def lathe(self, prof, mat, seg=20, cap=True, arc=2 * math.pi, uvoff=0):
        """Spins [(radius, y), ...] around y. Repeat a point to make a hard edge."""
        prof = [np.array(p, float) for p in prof]
        run = [[prof[0]]]
        for p in prof[1:]:
            if np.allclose(p, run[-1][-1]):
                run.append([p])
            else:
                run[-1].append(p)
        for r in run:
            if len(r) < 2:
                continue
            r = np.array(r)
            t = unit(np.diff(r, axis=0))
            fn = np.stack([t[:, 1], -t[:, 0]], -1)
            pn = unit(np.concatenate([fn[:1], fn[:-1] + fn[1:], fn[-1:]]))
            run_l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(r, axis=0), axis=1))])
            R = max(r[:, 0].max(), 1e-3)
            parts = 1 if arc < 4 else 2
            for q in range(parts):
                n = max(2, seg // parts)
                A = np.linspace(arc * q / parts, arc * (q + 1) / parts, n + 1)
                V, N, L = [], [], []
                for i in range(len(r)):
                    for a in A:
                        V.append((math.cos(a) * r[i, 0], r[i, 1], math.sin(a) * r[i, 0]))
                        N.append((math.cos(a) * pn[i, 0], pn[i, 1], math.sin(a) * pn[i, 0]))
                        L.append(((a + uvoff) * R, run_l[i] + (r[0, 1])))
                F = []
                for i in range(len(r) - 1):
                    for j in range(n):
                        a, b_ = i * (n + 1) + j, (i + 1) * (n + 1) + j
                        if r[i, 0] < 1e-6:
                            F.append([a, b_, b_ + 1])
                        elif r[i + 1, 0] < 1e-6:
                            F.append([a, b_, a + 1])
                        else:
                            F.append([a, b_, b_ + 1, a + 1])
                self.chart(mat, V, N, F, L, uv=L)

    def tube(self, x, y, z, r, length, mat, axis='y', seg=20, b=.015, r2=None, caps='+-'):
        """Cylinder about its centre with rounded ends."""
        r2 = r if r2 is None else r2
        h, b = length / 2, min(b, r * .4, length * .3)
        m = move(x, y, z) @ (rot('z', -math.pi / 2) if axis == 'x' else rot('x', math.pi / 2) if axis == 'z' else np.eye(4))
        p = []
        if '-' in caps:
            p += [(0, -h), (r - b, -h), (r - b, -h), (r - b * .3, -h + b * .3)]
        p += [(r, -h + (b if '-' in caps else 0)), (r2, h - (b if '+' in caps else 0))]
        if '+' in caps:
            p += [(r2 - b * .3, h - b * .3), (r2 - b, h), (r2 - b, h), (0, h)]
        with self.at(m=m):
            self.lathe(p, mat, seg)

    def sweep(self, path, prof, mat, closed_prof=True, smooth=True, caps=False):
        """Pushes a 2D outline along a 3D path (used for pipes, cables, rails)."""
        path = np.asarray(path, float)
        d = unit(np.gradient(path, axis=0))
        up = np.array([0, 1, 0.]) if abs(d[0][1]) < .9 else np.array([1., 0, 0])
        fr, prev = [], None
        for t in d:
            s = unit(np.cross(t, up)) if prev is None else unit(prev - t * (prev @ t))
            prev = s
            fr.append((s, np.cross(s, t)))
        prof = np.asarray(prof, float)
        P = np.concatenate([prof, prof[:1]]) if closed_prof else prof
        cen = prof.mean(0)
        run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
        per = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
        n = len(P)
        if smooth:
            V = [path[i] + s * p[0] + u * p[1] for i, (s, u) in enumerate(fr) for p in P]
            N = [s * (p - cen)[0] + u * (p - cen)[1] for s, u in fr for p in P]
            L = [(per[j], run[i]) for i in range(len(path)) for j in range(n)]
            F = [[i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j] for i in range(len(path) - 1) for j in range(n - 1)]
            self.chart(mat, V, N, self.face(V, N, F), L, uv=L)
        else:
            for j in range(n - 1):
                V, N, L, F = [], [], [], []
                e = P[j + 1] - P[j]
                en = np.array([e[1], -e[0]])
                if en @ ((P[j] + P[j + 1]) / 2 - cen) < 0:
                    en = -en
                for i, (s, u) in enumerate(fr):
                    for p, l in ((P[j], per[j]), (P[j + 1], per[j + 1])):
                        V.append(path[i] + s * p[0] + u * p[1])
                        N.append(s * en[0] + u * en[1])
                        L.append((l, run[i]))
                F = [[i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2] for i in range(len(path) - 1)]
                self.chart(mat, V, N, self.face(V, N, F), L, uv=L)

    @staticmethod
    def face(V, N, F):
        """Turns polygons so they agree with their normals."""
        V, N, out = np.asarray(V, float), np.asarray(N, float), []
        for f in F:
            n = np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]])
            out.append(f if n @ N[f].sum(0) >= 0 else f[::-1])
        return out

    # ---------- building parts ----------
    def pipe(self, pts, r, mat, bend=None, seg=14, flange=None, every=4.0):
        """Round pipe through corner points with curved elbows and bolted flanges."""
        pts = [np.array(p, float) for p in pts]
        bend = bend or r * 2.4
        path = [pts[0]]
        for a, b, c in zip(pts, pts[1:], pts[2:]):
            d1, d2 = unit(a - b), unit(c - b)
            for t in np.linspace(0, 1, 7):
                path.append((1 - t) ** 2 * (b + d1 * bend) + 2 * t * (1 - t) * b + t * t * (b + d2 * bend))
        path.append(pts[-1])
        ang = np.linspace(0, 2 * math.pi, seg, endpoint=False)
        self.sweep(path, np.stack([np.cos(ang), np.sin(ang)], -1) * r, mat)
        if flange:
            for a, b in zip(pts, pts[1:]):
                L = np.linalg.norm(b - a)
                n = max(1, int(L / every))
                ax = 'xyz'[int(np.argmax(np.abs(b - a)))]
                for i in range(n):
                    p = a + (b - a) * (i + .5) / n
                    self.tube(*p, r * 1.38, r * .5, flange, ax, seg, b=.008)
                    self.tube(*p, r * 1.4, r * .08, ('enamel', '#1c1c1c'), ax, seg, b=0)

    def cable(self, a, b, r, mat, sag=.3, n=12):
        t = np.linspace(0, 1, n)[:, None]
        p = np.array(a) * (1 - t) + np.array(b) * t
        p[:, 1] -= 4 * sag * (t * (1 - t))[:, 0]
        ang = np.linspace(0, 2 * math.pi, 6, endpoint=False)
        self.sweep(p, np.stack([np.cos(ang), np.sin(ang)], -1) * r, mat)

    def ibeam(self, a, b, h, w, mat, t=.03, up=True):
        """I-shaped steel beam from a to b."""
        q = w / 2
        g = h / 2
        o = [(-q, -g), (q, -g), (q, -g + t), (t / 2, -g + t), (t / 2, g - t), (q, g - t), (q, g), (-q, g), (-q, g - t), (-t / 2, g - t), (-t / 2, -g + t), (-q, -g + t)]
        for e, f in zip(o, o[1:] + o[:1]):
            en = np.array([f[1] - e[1], -(f[0] - e[0])])
            A, B = np.array(a, float), np.array(b, float)
            d = unit(B - A)
            s = unit(np.cross(d, [0, 1, 0] if abs(d[1]) < .9 else [0, 0, 1]))
            u = np.cross(s, d)
            V = [A + s * e[0] + u * e[1], A + s * f[0] + u * f[1], B + s * f[0] + u * f[1], B + s * e[0] + u * e[1]]
            n = s * en[0] + u * en[1]
            l, L = math.hypot(*en), np.linalg.norm(B - A)
            lm = [(0, 0), (l, 0), (l, L), (0, L)]
            self.chart(mat, V, [n] * 4, self.face(V, [n] * 4, [[0, 1, 2, 3]]), lm, uv=np.array(lm) + self.rng.random(2))

    def angle(self, a, b, s, mat):
        """Light strut, square in section."""
        o = np.array([(-s, -s), (s, -s), (s, s), (-s, s)]) / 2
        self.sweep([a, b], o, mat, smooth=False)

    def bolt(self, x, y, z, axis='z', r=.022, mat=('steel', '#8b8b88')):
        """Hexagonal head standing proud on both sides of the given spot."""
        a = np.arange(6) * math.pi / 3
        h, ring = r * .55, np.stack([np.cos(a) * r, np.sin(a) * r], -1)
        put = {'z': lambda u, v, w: (x + u, y + v, z + w), 'x': lambda u, v, w: (x + w, y + v, z - u), 'y': lambda u, v, w: (x + u, y + w, z - v)}[axis]
        n0 = np.array(put(0, 0, 0))
        side = [put(u, v, w) for u, v in ring for w in (-h, h)]
        nrm = [np.array(put(u / r, v / r, 0)) - n0 for u, v in ring for _ in (0, 1)]
        F = [[i * 2, (i * 2 + 2) % 12, (i * 2 + 3) % 12, i * 2 + 1] for i in range(6)]
        self.chart(mat, side, nrm, F, [(i // 2 * r, (i % 2) * h * 2) for i in range(12)])
        for s in (1, -1):
            P = ring if s > 0 else ring[::-1]
            self.chart(mat, [put(u, v, s * h) for u, v in P], [np.array(put(0, 0, s)) - n0] * 6, [list(range(6))], P)

    def rail(self, a, b, mat, h=1.05, step=1.5, legs=True):
        """Tubular guard rail along a straight line at floor level."""
        a, b = np.array(a, float), np.array(b, float)
        L = np.linalg.norm(b - a)
        n = max(1, round(L / step))
        U = np.array([0, 1, 0.])
        self.pipe([a + U * h, b + U * h], .032, mat, seg=10)
        self.pipe([a + U * h * .55, b + U * h * .55], .022, mat, seg=8)
        self.sweep([a + U * .06, b + U * .06], [(-.008, -.06), (.008, -.06), (.008, .06), (-.008, .06)], mat, smooth=False)
        for i in range(n + 1):
            p = a + (b - a) * i / n
            self.tube(p[0], p[1] + h / 2, p[2], .026, h, mat, 'y', 10, b=.004)
            self.tube(p[0], p[1] + .012, p[2], .06, .024, mat, 'y', 10, b=.004)

    def drum(self, x, y, z, tint, r=.42, h=1.1):
        m = ('enamel', tint)
        with self.at(x, y, z, ry=self.rng.random() * 6):
            p = [(0, .02), (r - .03, .02), (r - .03, .02), (r - .03, 0), (r, 0), (r + .012, .015), (r, .03), (r - .012, .045)]
            for c in (h / 3, h * 2 / 3):
                p += [(r - .012, c - .05), (r + .004, c - .025), (r + .016, c), (r + .004, c + .025), (r - .012, c + .05)]
            p += [(r - .012, h - .045), (r, h - .03), (r + .012, h - .015), (r, h), (r - .03, h), (r - .03, h), (r - .035, h - .03), (r - .035, h - .03), (0, h - .03)]
            self.lathe(p, m, 28)
            self.tube(r * .55, h - .015, 0, .05, .035, ('steel', '#9a958c'), 'y', 10, b=.005)
            self.tube(-r * .6, h - .02, .1, .028, .03, ('steel', '#9a958c'), 'y', 8, b=.005)

    def crate(self, x, y, z, s, tint='#d0b896', ry=0):
        """Planked shipping crate with corner battens."""
        w, e, t = ('planks', tint), ('planks', '#a88a66'), .035 * s
        fr = .13 * s
        with self.at(x, y + s / 2, z, ry=ry):
            i = s - t * 2
            n = 6
            for q in range(4):
                with self.at(ry=q * math.pi / 2):
                    for k in range(n):
                        pw = i / n
                        o = self.rng.random() * .012
                        self.box(-i / 2 + pw * (k + .5), 0, i / 2 - .012 - o, pw - .008, i, .03, w, b=0, base=False, skip='-z-y+y')
                    for sy in (1, -1):
                        self.box(0, sy * (s - fr) / 2, s / 2 - t / 2, s, fr, t, e, b=.008, base=False, skip='-z')
                        for bx in (-.42, -.38, .38, .42):
                            self.bolt(bx * s, sy * (s - fr) / 2, s / 2, 'z', .012 * s, ('steel', '#77736c'))
                    for sx in (1, -1):
                        self.box(sx * (s - fr) / 2, 0, s / 2 - t / 2 - .001, fr, s - fr * 2, t, e, b=.008, base=False, skip='-z')
                    with self.at(rz=math.pi / 4 if q % 2 else -math.pi / 4):
                        self.box(0, 0, s / 2 - t * .75, (s - fr) * 1.18, fr * .85, t * .6, e, b=.006, base=False, skip='-z')
            for sy in (1, -1):
                for k in range(n):
                    pw = s / n
                    self.box(-s / 2 + pw * (k + .5), sy * (s / 2 - .015), 0, pw - .008, .03, s - .004, w if sy > 0 else e, b=0, base=False, skip='-y' if sy > 0 else '+y')

    def metalcrate(self, x, y, z, s, tint):
        m, d = ('enamel', tint), ('enamel', '#3b3f3d')
        with self.at(x, y, z):
            self.box(0, .03, 0, s * .94, s - .06, s * .94, m, b=.03)
            f = .09 * s
            for a in (1, -1):
                for c in (1, -1):
                    self.box(a * (s - f) / 2, 0, c * (s - f) / 2, f, s, f, d, b=.02)
                self.box(0, 0, a * (s - f) / 2, s - f * 2, f, f, d, b=.015)
                self.box(0, s - f, a * (s - f) / 2, s - f * 2, f, f, d, b=.015)
                self.box(a * (s - f) / 2, 0, 0, f, f, s - f * 2, d, b=.015)
                self.box(a * (s - f) / 2, s - f, 0, f, f, s - f * 2, d, b=.015)
                for q in (.35, .65):
                    self.box(0, s * q, a * s * .475, s * .8, .05 * s, .02, m, b=.008, base=False)
                    self.box(a * s * .475, s * q, 0, .02, .05 * s, s * .8, m, b=.008, base=False)
                self.box(a * s * .2, s * .8, s * .48, .08 * s, .14 * s, .03, ('steel', '#aaa59a'), b=.006, base=False)

    def corrugated(self, x, y, z, w, h, mat, ry=0, pitch=.16, amp=.022):
        """Wavy sheet standing on y, facing +z."""
        n = int(w / pitch) * 6
        xs = np.linspace(-w / 2, w / 2, n + 1)
        a = xs / pitch * 2 * math.pi
        V, N, L = [], [], []
        for yy in (0, h):
            for q, t in zip(xs, a):
                V.append((q, yy, math.sin(t) * amp))
                N.append((-math.cos(t) * amp * 2 * math.pi / pitch, 0, 1))
                L.append((q, yy))
        F = [[i, i + 1, n + 2 + i, n + 1 + i] for i in range(n)]
        with self.at(x, y, z, ry=ry):
            self.chart(mat, V, N, F, L, uv=L)

    def lamp(self, x, y, z, tint='#2f4a42', drop=1.6, r=.55):
        """Enamelled factory shade on a cable; the light itself is added when baking."""
        with self.at(x, y, z):
            self.tube(0, .45 + drop / 2, 0, .012, drop, ('enamel', '#1d1d1d'), 'y', 6, b=0)
            self.lathe([(.0, .5), (.05, .5), (.07, .46), (.07, .34), (.1, .3), (.13, .27), (r * .7, .16), (r, 0), (r + .02, -.01), (r + .02, -.02), (r, -.02)], ('enamel', tint), 26)
            self.lathe([(r, -.018), (r * .7, .14), (.12, .25), (0, .26)], ('enamel', '#f3ead6'), 26)
            self.lathe([(0, -.03), (.06, -.02), (.09, .03), (.09, .08), (.05, .16), (.04, .24)], ('glow', '#ffe2b0', 9), 14)

    def wheel(self, x, y, z, r, mat, axis='z', spokes=5, w=.05):
        """Valve or fly wheel."""
        m = move(x, y, z) @ (rot('y', math.pi / 2) if axis == 'x' else rot('x', math.pi / 2) if axis == 'y' else np.eye(4))
        with self.at(m=m):
            a = np.linspace(0, 2 * math.pi, 29)
            q = np.linspace(0, 2 * math.pi, 8, endpoint=False)
            self.sweep(np.stack([np.cos(a) * r, np.sin(a) * r, a * 0], -1), np.stack([np.cos(q), np.sin(q)], -1) * w, mat)
            self.tube(0, 0, 0, r * .2, w * 2.6, mat, 'z', 14)
            for i in range(spokes):
                t = i / spokes * 2 * math.pi
                self.sweep([(0, 0, 0), (math.cos(t) * r, math.sin(t) * r, 0)], np.stack([np.cos(q), np.sin(q)], -1) * w * .55, mat)

    def gear(self, x, y, z, r, mat, axis='z', teeth=16, w=.14):
        m = move(x, y, z) @ (rot('y', math.pi / 2) if axis == 'x' else np.eye(4))
        with self.at(m=m):
            o = []
            for i in range(teeth):
                for q, k in ((-.32, 1), (-.18, 1.13), (.18, 1.13), (.32, 1)):
                    t = (i + q) / teeth * 2 * math.pi
                    o.append((math.cos(t) * r * k, math.sin(t) * r * k))
            self.extrude(o, w, mat)
            self.tube(0, 0, w / 2, r * .32, .1, ('steel', '#8d8a84'), 'z', 18)
            for i in range(5):
                t = i / 5 * 2 * math.pi
                self.tube(math.cos(t) * r * .64, math.sin(t) * r * .64, w / 2 + .001, r * .17, .012, ('enamel', '#171513'), 'z', 14, b=.004)

    def extrude(self, outline, depth, mat, both=True):
        """Flat outline in x,y pushed along z, centred."""
        from mathutils import Vector
        from mathutils.geometry import tessellate_polygon
        o = np.asarray(outline, float)
        if np.sum(o[:, 0] * np.roll(o[:, 1], -1) - np.roll(o[:, 0], -1) * o[:, 1]) < 0:
            o = o[::-1]
        tri = [list(t) for t in tessellate_polygon([[Vector((p[0], p[1], 0)) for p in o]])]
        h = depth / 2
        for s in (1, -1) if both else (1,):
            V = [(p[0], p[1], h * s) for p in o]
            N = [(0, 0, s)] * len(o)
            self.chart(mat, V, N, self.face(V, N, tri), o, uv=o)
        for i in range(len(o)):
            a, b = o[i], o[(i + 1) % len(o)]
            e = b - a
            V = [(a[0], a[1], -h), (b[0], b[1], -h), (b[0], b[1], h), (a[0], a[1], h)]
            N = [(e[1], -e[0], 0)] * 4
            l = np.linalg.norm(e)
            L = [(0, 0), (l, 0), (l, depth), (0, depth)]
            self.chart(mat, V, N, [[0, 1, 2, 3]], L, uv=L)
