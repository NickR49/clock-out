"""Soft modelling with distance fields: shapes that melt into each other, straps that follow a body, cloth folds."""
import math

import numpy as np

INF = 1e9


def V(*a):
    return np.array(a, float)


def length(a):
    return np.sqrt((a * a).sum(-1))


def ball(c, r):
    c, r = V(*c), np.broadcast_to(np.array(r, float), 3)

    def f(p):
        q = p - c
        k0, k1 = length(q / r), length(q / (r * r))
        return np.where(k1 > 1e-9, k0 * (k0 - 1) / np.maximum(k1, 1e-9), -r.min())
    return f


def limb(a, b, ra, rb, flat=None):
    """Round cone. flat=(axis, k) squashes the section along an axis."""
    a, b = V(*a), V(*b)
    d = b - a
    L = d @ d

    def f(p):
        t = np.clip(((p - a) @ d) / L, 0, 1)
        q = p - a - t[..., None] * d
        if flat is not None:
            ax = V(*flat[0]) / np.linalg.norm(flat[0])
            q = q + (q @ ax)[..., None] * ax * (1 / flat[1] - 1)
        return length(q) - (ra + (rb - ra) * t)
    return f


def chain(pts, rs, k=.01):
    return blend(k, *[limb(pts[i], pts[i + 1], rs[i], rs[i + 1]) for i in range(len(pts) - 1)])


def rbox(c, half, r=.01, R=None):
    c, h = V(*c), V(*half) - r
    R = np.eye(3) if R is None else R

    def f(p):
        q = np.abs((p - c) @ R) - h
        return length(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r
    return f


def ring(c, axis, R, r, sq=1.0):
    c, ax = V(*c), V(*axis) / np.linalg.norm(axis)

    def f(p):
        q = p - c
        h = q @ ax
        rad = length(q - h[..., None] * ax)
        return np.sqrt((rad - R) ** 2 + (h * sq) ** 2) - r
    return f


def slab(c, n, half):
    c, n = V(*c), V(*n) / np.linalg.norm(n)
    return lambda p: np.abs((p - c) @ n) - half


def half(c, n):
    c, n = V(*c), V(*n) / np.linalg.norm(n)
    return lambda p: (p - c) @ n


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * .25


def blend(k, *fs):
    def f(p):
        d = fs[0](p)
        for g in fs[1:]:
            d = smin(d, g(p), k)
        return d
    return f


def cut(a, *bs, k=.004):
    def f(p):
        d = a(p)
        for b in bs:
            d = -smin(-d, b(p), k)
        return d
    return f


def both(a, *bs, k=.004):
    def f(p):
        d = a(p)
        for b in bs:
            d = -smin(-d, -b(p), k)
        return d
    return f


def shell(body, off, thick, *within, k=.005):
    """A skin of cloth or leather lying on a body, kept inside the given limits."""
    return both(lambda p: np.abs(body(p) - off) - thick, *within, k=k)


def grow(a, r):
    return lambda p: a(p) - r


def warp(a, g):
    return lambda p: a(p) + g(p)


def noise(p, seed=0):
    r = np.random.default_rng(seed).random((16, 16, 16))
    i = np.floor(p).astype(int)
    f = p - i
    f = f * f * (3 - 2 * f)
    out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = np.where(a, f[..., 0], 1 - f[..., 0]) * np.where(b, f[..., 1], 1 - f[..., 1]) * np.where(c, f[..., 2], 1 - f[..., 2])
                out = out + w * r[(i[..., 0] + a) % 16, (i[..., 1] + b) % 16, (i[..., 2] + c) % 16]
    return out


def folds(amp, size, axis=(0, 1, 0), stretch=2.6, seed=0, where=None):
    """Cloth folds: ridged noise pulled out across the given axis."""
    ax = V(*axis) / np.linalg.norm(axis)

    def g(p):
        q = p / size
        q = q + (q @ ax)[..., None] * ax * (stretch - 1)
        q = q + (noise(p / size * .7, seed + 5)[..., None] - .5) * 1.4
        v = np.abs(noise(q + 50, seed) - .5) * 2
        r = -(1 - np.clip(v * 1.7, 0, 1)) ** 1.6 * amp
        return r * (1 if where is None else where(p))
    return g


def around(c, r):
    c = V(*c)
    return lambda p: np.exp(-((length(p - c) / r) ** 2))


class Layer:
    """One closed piece of a sculpture. team marks parts painted in the team colour."""

    def __init__(self, f, color, rough=.8, metal=0., team=False, bones=None, h=None, tris=1500, cloth=0., box=None, tint=None, whole=False):
        self.__dict__.update(f=f, color=color, rough=rough, metal=metal, team=team, bones=bones, h=h, tris=tris, cloth=cloth, box=box, tint=tint, whole=whole)


def bounds(f, lo, hi, n=44):
    ax = [np.linspace(lo[i], hi[i], n) for i in range(3)]
    P = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    d = f(P)
    s = max((hi - lo) / (n - 1)) * 1.0
    m = np.argwhere(d < s)
    if not len(m):
        raise RuntimeError('empty layer')
    st = (hi - lo) / (n - 1)
    return np.maximum(lo, lo + (m.min(0) - 1.5) * st), np.minimum(hi, lo + (m.max(0) + 1.5) * st)


def decimate(v, f, tris):
    import bpy
    me = bpy.data.meshes.new('t')
    me.from_pydata(v.tolist(), [], f.tolist())
    ob = bpy.data.objects.new('t', me)
    bpy.context.collection.objects.link(ob)
    m = ob.modifiers.new('d', 'DECIMATE')
    m.ratio = min(1, tris / len(f))
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    V_ = np.empty(len(ev.vertices) * 3, 'f')
    ev.vertices.foreach_get('co', V_)
    ev.calc_loop_triangles()
    F = np.empty(len(ev.loop_triangles) * 3, 'i')
    ev.loop_triangles.foreach_get('vertices', F)
    bpy.data.objects.remove(ob)
    return V_.reshape(-1, 3), F.reshape(-1, 3)


def srgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)


def mesh(layers, lo, hi, h=.01, ao=.1, scale=1.0):
    """Returns dict(V, N, C, S, F, W) with every layer turned into triangles.  scale multiplies the triangle budget."""
    from skimage.measure import marching_cubes
    lo, hi = V(*lo), V(*hi)
    out = []
    for i, L in enumerate(layers):
        a, b = bounds(L.f, *(lo, hi) if L.box is None else (V(*L.box[0]), V(*L.box[1])))
        s = L.h or h
        n = np.ceil((b - a) / s).astype(int) + 1
        ax = [a[k] + np.arange(n[k]) * s for k in range(3)]
        d = L.f(np.stack(np.meshgrid(*ax, indexing='ij'), -1))
        if d.min() > 0 or d.max() < 0:
            print('layer', i, 'does not reach the surface')
            continue
        d = np.pad(d, 1, constant_values=s)
        v, f, _, _ = marching_cubes(d, 0, spacing=(s, s, s), gradient_direction='ascent')
        v = v + a - s
        # drop what lies buried under other layers
        deep = np.full(len(v), INF)
        for M in layers:
            if M is not L:
                deep = np.minimum(deep, M.f(v))
        if not L.whole:   # pieces that bend keep their hidden ends
            f = f[~(deep[f] < -s * 1.2).all(1)]
        if not len(f):
            continue
        v, f = decimate(v, f, int(L.tris * scale))
        used, f = np.unique(f, return_inverse=True)
        v, f = v[used], f.reshape(-1, 3)
        e = s * .6
        g = np.stack([L.f(v + V(*(e if k == q else 0 for q in range(3)))) - L.f(v - V(*(e if k == q else 0 for q in range(3)))) for k in range(3)], -1)
        N = g / np.maximum(length(g), 1e-9)[:, None]
        if (np.einsum('ij,ij->i', np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), N[f].mean(1)) < 0).mean() > .5:
            f = f[:, ::-1]
        # soft shading in creases, measured from the distance field itself
        occ = np.zeros(len(v))
        for t, w in ((.12, .3), (.35, .35), (1, .35)):
            q = v + N * ao * t
            m = np.full(len(v), INF)
            for M in layers:
                m = np.minimum(m, M.f(q))
            occ += w * np.clip(m / (ao * t), 0, 1)
        c = np.tile(srgb(L.color), (len(v), 1))
        if L.tint:
            c = L.tint(v, N, c)
        dirt = noise(v * 9, 3) * .6 + noise(v * 23, 4) * .4
        c = c * (.86 + .22 * dirt[:, None])
        edge = np.clip((L.f(v - N * s * 2.5) / (s * 2.5) + 1) * 3, 0, 1) if L.metal > .3 else 0
        C = np.concatenate([np.clip(c, 0, 255), np.full((len(v), 1), 255 if L.team else 0)], 1)
        S = np.stack([np.clip(L.rough + (dirt - .5) * .2 - edge * .15, .05, 1) * 255, np.full(len(v), L.metal * 255), np.clip(.18 + .82 * occ, 0, 1) * 255, np.full(len(v), L.cloth * 255)], -1)
        out.append(dict(V=v, N=N, C=C.astype('u1'), S=S.astype('u1'), F=f, bones=L.bones))
    return out


def weights(parts, bones):
    """bones: {name: (a, b)}. Every vertex follows the closest few of the bones its layer may use."""
    names = list(bones)
    for p in parts:
        ok = p['bones'] or names
        ok = [ok] if isinstance(ok, str) else list(ok)
        D = []
        for b in ok:
            a, c = V(*bones[b][0]), V(*bones[b][1])
            d = c - a
            t = np.clip((p['V'] - a) @ d / (d @ d), 0, 1)
            D.append(length(p['V'] - a - t[:, None] * d))
        D = np.stack(D, 1)
        w = 1 / np.maximum(D, .004) ** 5
        if len(ok) > 4:
            cutoff = np.sort(w, 1)[:, -4][:, None]
            w = np.where(w >= cutoff, w, 0)
        w /= w.sum(1, keepdims=True)
        o = np.argsort(-w, 1)[:, :4]
        J, W = np.zeros((len(w), 4), 'u1'), np.zeros((len(w), 4))
        ids = np.array([names.index(b) for b in ok])
        J[:, :o.shape[1]] = ids[o]
        W[:, :o.shape[1]] = np.take_along_axis(w, o, 1)
        q = np.round(W * 255).astype(int)
        q[:, 0] += 255 - q.sum(1)
        p['J'], p['W'] = J, q.astype('u1')
    return parts


def join(parts):
    o, F = 0, []
    for p in parts:
        F.append(p['F'] + o)
        o += len(p['V'])
    r = {k: np.concatenate([p[k] for p in parts]) for k in ('V', 'N', 'C', 'S', 'J', 'W') if k in parts[0]}
    r['F'] = np.concatenate(F)
    return r


def rotation(axis, a):
    x, y, z = V(*axis) / np.linalg.norm(axis)
    c, s = math.cos(a), math.sin(a)
    return np.array([[c + x * x * (1 - c), x * y * (1 - c) - z * s, x * z * (1 - c) + y * s], [y * x * (1 - c) + z * s, c + y * y * (1 - c), y * z * (1 - c) - x * s], [z * x * (1 - c) - y * s, z * y * (1 - c) + x * s, c + z * z * (1 - c)]])
