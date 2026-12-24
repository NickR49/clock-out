"""Light maps, light probes and the packed mesh file the game loads."""
import gzip
import json
import math
import struct
import time

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image

from kit import TILE

PI = math.pi


def denoise(a):
    import pyoidn as o
    out = np.empty_like(a)
    with o.Device(o.OIDN_DEVICE_TYPE_CPU) as d:
        d.commit()
        f = o.Filter(d, o.OIDN_FILTER_TYPE_RT_LIGHTMAP)
        f.set_image(o.OIDN_IMAGE_COLOR, a, o.OIDN_FORMAT_FLOAT3)
        f.set_image(o.OIDN_IMAGE_OUTPUT, out, o.OIDN_FORMAT_FLOAT3)
        f.commit()
        f.execute()
        e = d.get_error()
        if e:
            raise RuntimeError(e)
        f.release()
    return np.maximum(out, 0)


def spread(a, ok, n=6):
    """Grows baked texels outwards so filtering never picks up the empty gaps."""
    a, ok = a.copy(), ok.copy()
    for _ in range(n):
        s, c = np.zeros_like(a), np.zeros(ok.shape, 'float32')
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            m = np.roll(ok, (dy, dx), (0, 1))
            s += np.roll(a, (dy, dx), (0, 1)) * m[..., None]
            c += m
        new = ~ok & (c > 0)
        a[new] = s[new] / c[new][:, None]
        ok |= new
    return a


def fill_black(a, ok):
    """Texels buried inside another object are pure black and would leak, so they borrow from their neighbours."""
    dark = ok & (a.sum(-1) < 1e-4)
    return spread(a, ok & ~dark, 4) * (ok & dark)[..., None] + a * (ok & ~dark)[..., None]


def bake_pass(ob, img, filt, samples):
    s = bpy.context.scene
    s.render.engine, s.cycles.samples, s.cycles.max_bounces, s.cycles.diffuse_bounces = 'CYCLES', samples, 6, 5
    s.cycles.sample_clamp_indirect = 12
    s.cycles.use_adaptive_sampling = False
    for m in ob.data.materials:
        t = m.node_tree
        n = t.nodes.get('BAKE') or t.nodes.new('ShaderNodeTexImage')
        n.name, n.image = 'BAKE', img
        t.nodes.active = n
    ob.data.uv_layers.active = ob.data.uv_layers['Light']
    for m in ob.data.materials:   # colour textures keep using the first set
        t = m.node_tree
        if not t.nodes.get('UV0'):
            u = t.nodes.new('ShaderNodeUVMap')
            u.name, u.uv_map = 'UV0', 'UVMap'
            for n in t.nodes:
                if n.type == 'TEX_IMAGE' and n.name != 'BAKE':
                    t.links.new(u.outputs[0], n.inputs[0])
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    t0 = time.time()
    bpy.ops.object.bake(type='DIFFUSE', pass_filter=filt, margin=0, use_clear=True)
    a = np.empty(img.size[0] * img.size[1] * 4, 'float32')
    img.pixels.foreach_get(a)
    print(f'baked {filt} in {time.time() - t0:.0f} s', flush=True)
    return a.reshape(img.size[1], img.size[0], 4)


def clear_lights():
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    w = bpy.data.worlds.new('dark')
    bpy.context.scene.world = w


def glow_strength(k):
    for m in bpy.data.materials:
        if m.name.startswith('glow'):
            next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Emission Strength'].default_value = float(m.name.split('|')[2]) * k


def mean_color(s):
    if s == 'glow':
        return np.zeros(3)
    a = np.asarray(Image.open(f'{TEXDIR}/{s}_c.webp').convert('RGB').resize((64, 64)), 'float32') / 255
    return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4).mean((0, 1))


def rays(n):
    i = np.arange(n) + .5
    y, a = 1 - 2 * i / n, PI * (1 + 5 ** .5) * i
    r = np.sqrt(1 - y * y)
    return np.stack([r * np.cos(a), y, r * np.sin(a)], -1)


def probes(G, ob, charts, lm, sun, sky_img, box, step=(1.4, 1.1, 1.4), n=72):
    """First order spherical harmonics of the light arriving at every point of a grid, in game space."""
    t0 = time.time()
    me = ob.data
    vs = np.empty(len(me.vertices) * 3, 'f')
    me.vertices.foreach_get('co', vs)
    vs = vs.reshape(-1, 3)
    polys = [tuple(p.vertices) for p in me.polygons]
    tree = BVHTree.FromPolygons(vs.tolist(), polys)
    LM = np.concatenate([c['lm'] for c in charts])
    face_lm = np.array([LM[list(p)].mean(0) for p in polys])
    cache = {}
    alb, emi = [], []
    for c in charts:
        k = c['mat']
        if k not in cache:
            cache[k] = (mean_color(k[0]) * (G.lin(k[1]) if k[0] in TILE else 1), G.lin(k[1]) * k[2] if k[0] == 'glow' else np.zeros(3))
        alb += [cache[k][0]] * len(c['F'])
        emi += [cache[k][1]] * len(c['F'])
    alb, emi = np.array(alb), np.array(emi)
    nm = np.empty(len(polys) * 3, 'f')
    me.polygons.foreach_get('normal', nm)
    nm = nm.reshape(-1, 3)
    size = lm.shape[0]
    lo, hi = np.array(box[0]), np.array(box[1])
    dim = np.ceil((hi - lo) / step).astype(int) + 1
    step = (hi - lo) / (dim - 1)
    D = rays(n)
    DB = [Vector((d[0], -d[2], d[1])) for d in D]
    out, ok = np.zeros((*dim, 4, 3)), np.ones(dim, bool)
    big = np.array([len(p) == 4 for p in polys])
    thin = np.concatenate([[c['mat'][0] == 'leaf'] * len(c['F']) for c in charts])   # leaves are seen from both sides
    S = None
    if sun:
        sd = np.array(sun['dir']) / np.linalg.norm(sun['dir'])
        S = Vector((sd[0], -sd[2], sd[1]))
    for ix in range(dim[0]):
        for iy in range(dim[1]):
            for iz in range(dim[2]):
                p = lo + step * (ix, iy, iz)
                o = Vector((p[0], -p[2], p[1]))
                back = 0
                L = np.zeros((n, 3))
                for i in range(n):
                    h, nn, f, dist = tree.ray_cast(o, DB[i])
                    if f is None:
                        if sky_img is not None:
                            d = D[i]
                            u = math.atan2(d[2], d[0]) / (2 * PI) + .5
                            v = .5 - math.asin(d[1]) / PI
                            L[i] = sky_img[min(sky_img.shape[0] - 1, int(v * sky_img.shape[0])), int(u * sky_img.shape[1]) % sky_img.shape[1]]
                        continue
                    if nm[f] @ DB[i] > 0 and not thin[f]:
                        back += 1
                        continue
                    if big[f]:   # find the light map texel by bilinear-ish weights of the corners
                        pv = polys[f]
                        w = np.array([1 / (1e-4 + (vs[q][0] - h[0]) ** 2 + (vs[q][1] - h[1]) ** 2 + (vs[q][2] - h[2]) ** 2) for q in pv])
                        a = vs[pv[1]] - vs[pv[0]]
                        b = vs[pv[3]] - vs[pv[0]]
                        r = np.array(h) - vs[pv[0]]
                        s_, t_ = np.clip(r @ a / max(a @ a, 1e-9), 0, 1), np.clip(r @ b / max(b @ b, 1e-9), 0, 1)
                        uv = LM[pv[0]] + (LM[pv[1]] - LM[pv[0]]) * s_ + (LM[pv[3]] - LM[pv[0]]) * t_
                    else:
                        uv = face_lm[f]
                    e = lm[min(size - 1, int(uv[1] * size)), min(size - 1, int(uv[0] * size))]
                    if S is not None:
                        c = nm[f] @ S
                        if c > 0 and tree.ray_cast(h + S * .02 + Vector(nm[f].tolist()) * .01, S)[2] is None:
                            e = e + sun['e'] * c / PI
                    L[i] = e * alb[f] + emi[f]
                if back > n * .22:
                    ok[ix, iy, iz] = False
                    continue
                out[ix, iy, iz, 0] = L.mean(0)
                for a in range(3):
                    out[ix, iy, iz, 1 + a] = (L * D[:, a:a + 1]).mean(0)
    flat = out.reshape(*dim, 12)
    for _ in range(12):    # points inside walls take the average of their valid neighbours
        if ok.all():
            break
        s, c = np.zeros_like(flat), np.zeros(dim)
        for ax in range(3):
            for d in (1, -1):
                m = np.roll(ok, d, ax)
                s += np.roll(flat, d, ax) * m[..., None]
                c += m
        new = ~ok & (c > 0)
        flat[new] = s[new] / c[new][:, None]
        ok |= new
    print(f'probes {dim} in {time.time() - t0:.0f} s', flush=True)
    return lo, step, dim, flat.reshape(*dim, 4, 3)


# ---------- file format: JSON header, then byte streams that gzip well ----------
class Writer:
    def __init__(self):
        self.data, self.at = [], 0

    def add(self, a):
        """Delta along the vertices and split into byte planes."""
        a = np.ascontiguousarray(a)
        if a.ndim == 1:
            a = a[:, None]
        u = a.astype({1: 'u1', 2: '<u2', 4: '<u4'}[a.dtype.itemsize])
        d = np.diff(u, axis=0, prepend=np.zeros((1, u.shape[1]), u.dtype))
        b = d.T.copy().view('u1').reshape(u.shape[1], u.shape[0], u.itemsize).transpose(0, 2, 1).tobytes()
        r = [self.at, u.shape[0], u.shape[1], u.itemsize]
        self.data.append(b)
        self.at += len(b)
        return r

    def raw(self, b):
        r = [self.at, len(b)]
        self.data.append(b)
        self.at += len(b)
        return r


def pack_groups(w, items, cell=21.0):
    """items: charts. Returns the group list for the header. Colour goes in the vertices so few materials remain."""
    G = {}
    for c in items:
        m = c['V'].mean(0)
        G.setdefault((c['mat'][0], int(m[0] // cell), int(m[2] // cell)), []).append(c)
    groups = []
    for (s, cx, cz), cs in sorted(G.items()):
        cs.sort(key=lambda c: (round(c['V'][0][1]), round(c['V'][0][0]), round(c['V'][0][2])))
        V, N = np.concatenate([c['V'] for c in cs]), np.concatenate([c['N'] for c in cs])
        UV = np.concatenate([c['uv'] / TILE.get(s, 1) for c in cs]).astype('f8')
        # whole tiles can be dropped per chart, which keeps the numbers small
        o, I, C = 0, [], []
        k = 0
        for c in cs:
            n = len(c['V'])
            if s in TILE:
                UV[k:k + n] -= np.floor(UV[k:k + n].min(0))
            h = c['mat'][1]
            rgb = [int(h[i:i + 2], 16) for i in (1, 3, 5)]
            if 'col' in c:
                C.append(np.concatenate([np.clip(c['col'] * 255 + .5, 0, 255), np.full((n, 1), 255)], 1).astype('u1'))
            else:
                C.append(np.tile(np.array(rgb + [min(255, round(c['mat'][2] * 16)) if s == 'glow' else 255], 'u1'), (n, 1)))
            for f in c['F']:
                for j in range(1, len(f) - 1):
                    I.append((f[0] + o, f[j] + o, f[j + 1] + o))
            o += n
            k += n
        I = np.array(I, 'i8')
        a, b, d = V[I[:, 0]], V[I[:, 1]], V[I[:, 2]]
        I = I[np.linalg.norm(np.cross(b - a, d - a), axis=1) > 1e-8]
        lo, hi = V.min(0), V.max(0)
        ul, uh = UV.min(0), np.maximum(UV.max(0), UV.min(0) + 1e-6)
        q = lambda x, l, h_: np.round((x - l) / np.maximum(h_ - l, 1e-9) * 65535).astype('u2')  # noqa: E731
        g = dict(set=s, lo=lo.round(5).tolist(), hi=hi.round(5).tolist(), ul=ul.round(6).tolist(), uh=uh.round(6).tolist())
        g['pos'], g['nor'] = w.add(q(V, lo, hi)), w.add(np.round(N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9) * 127).astype('i1'))
        g['uv'], g['col'] = w.add(q(UV, ul, uh)), w.add(np.concatenate(C))
        if 'lm' in cs[0]:
            g['lm'] = w.add(q(np.concatenate([c['lm'] for c in cs]), 0, 1))
        g['idx'] = w.add(I.ravel().astype('u4'))
        groups.append(g)
    return groups


def write(path, head, w):
    j = json.dumps(head, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    b = gzip.compress(struct.pack('<I', len(j)) + j + b''.join(w.data), 9)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b)
    print(path.name, f'{len(b) / 1e6:.2f} MB')


def run(G, name, mod, lay, k, size, samples):
    global TEXDIR
    TEXDIR = G.TEX
    charts = k.charts
    G.lightmap_uv(charts, size)
    ob = G.make_mesh('map', charts, True)
    img = bpy.data.images.new('lm', size, size, float_buffer=True, alpha=True)
    sun = mod.SUN if hasattr(mod, 'SUN') else None
    ok = None
    total = np.zeros((size, size, 3), 'float32')
    clear_lights()
    mod.light(G, lay, 'rest')
    a = bake_pass(ob, img, {'DIRECT', 'INDIRECT'}, samples)
    ok = a[..., 3] > .5
    total += denoise(fill_black(a[..., :3].copy(), ok))
    if sun:
        clear_lights()
        glow_strength(0)
        mod.light(G, lay, 'sun')
        a = bake_pass(ob, img, {'INDIRECT'}, samples)
        total += denoise(fill_black(a[..., :3].copy(), ok))
        glow_strength(1)
    lm = spread(total, ok)
    np.save(f'/tmp/{name}_lm.npy', lm)
    scale = float(np.percentile(lm[ok].max(-1), 99.7))
    enc = (np.sqrt(np.clip(lm / scale, 0, 1)) * 255 + .5).astype('u1')[::-1]
    out = G.ROOT / 'assets' / 'maps'
    out.mkdir(parents=True, exist_ok=True)
    Image.fromarray(enc).save(out / f'{name}.webp', quality=93, method=5)
    sky = None
    if sun:
        s = np.asarray(Image.open(G.TEX / getattr(mod, 'SKYTEX', 'sky.webp')).convert('RGB').resize((256, 128)), 'float32') / 255
        sky = np.where(s <= .04045, s / 12.92, ((s + .055) / 1.055) ** 2.4) * mod.SKY
    w = Writer()
    lo, step, dim, sh = probes(G, ob, charts, lm, sun, sky, mod.BOX)
    pm = float(sh[..., 0, :].max())
    L0 = np.sqrt(sh[..., 0, :] / pm)
    R = np.clip(sh[..., 1:, :] / np.maximum(sh[..., :1, :], 1e-6), -1, 1) * .5 + .5
    vol = []
    for c in range(3):
        v = np.concatenate([L0[..., c][..., None], R[..., c]], -1)             # x,y,z,4
        vol.append(w.raw((v.transpose(2, 1, 0, 3) * 255 + .5).astype('u1').tobytes()))
    head = dict(name=name, lm=round(scale * PI, 5), groups=pack_groups(w, charts),
                probes=dict(lo=lo.tolist(), step=step.tolist(), dim=dim.tolist(), scale=pm * PI, vol=vol))
    write(out / f'{name}.bin.gz', head, w)
