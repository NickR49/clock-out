"""Models a map from its layout, ready for baking.

    node art/export_layout.mjs /tmp/layout
    python art/build_map.py factory --view 0       quick look, writes /tmp/factory_0.jpg
    python art/build_map.py factory --bake         light maps, light probes and the .glb the game loads
"""
import argparse
import importlib
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import TILE, Kit  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
TEX = ROOT / 'assets' / 'tex'


def hx(c):
    return c if isinstance(c, str) else '#%06x' % c


def lin(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


# how the layout's plain materials translate to texture sets
KIND = {'panel': 'panel', 'plain': 'enamel', 'enamel': 'enamel', 'slab': 'concrete', 'brick': 'brick', 'planks': 'planks', 'crate': 'planks', 'hazard': 'hazard',
        'corrugated': 'enamel', 'grate': 'tread', 'gravel': 'gravel', 'subway': 'subway', 'tile': 'labtile'}
WHITE = {'brick', 'hazard', 'subway', 'gravel', 'tread', 'concrete', 'floor', 'terrazzo', 'labtile', 'planks', 'rust', 'steel'}


def mat(p):
    if p['k'] == 'glow':
        return ('glow', hx(p['c']), 3 * p.get('p', 1))
    s = KIND[p['k']]
    return (s, '#ffffff' if s in WHITE else hx(p['c']))


class Part(dict):
    __getattr__ = dict.get

    def is_(self, k=None, w=None, h=None, d=None, c=None):
        near = lambda a, b: b is None or (a is not None and abs(a - b) < .011)  # noqa: E731
        return (k is None or self.k == k) and near(self.w, w) and near(self.h, h) and near(self.d, d) and (c is None or self.c == c)


def generic(k, p):
    """A decent version of any layout part that has no special model."""
    if p.t == 'box':
        m = mat(p)
        if p.k == 'crate':
            return k.crate(p.x, p.y, p.z, p.w) if p.c == 0xb07a42 else k.metalcrate(p.x, p.y, p.z, p.w, '#7d8a5a')
        big = max(p.w, p.h, p.d)
        k.box(p.x, p.y, p.z, p.w, p.h, p.d, m, b=0 if m[0] == 'glow' else .035 if min(p.w, p.h, p.d) > .3 else .012, skip='-y' if p.y <= .001 and p.y > -.5 else '', whole=p.whole and big < 4)
    elif p.t == 'tube':
        k.tube(p.x, p.y, p.z, p.r, p.len, mat(p), p.axis, 24 if p.r > .3 else 12, r2=p.r2)
    elif p.t == 'sign':
        with k.at(p.x, p.y, p.z, ry=p.ry):
            k.box(0, -p.h / 2, .03, p.w, p.h, .06, ('enamel', '#3a3632'), b=.012, skip='-z')
            for sx in (-.46, .46):
                for sy in (-.4, .4):
                    k.bolt(sx * p.w, sy * p.h, .07, 'z', .022)
            sign(k, p.text, 0, 0, .064, p.w * .985, p.h * .95)


def sign(k, name, x, y, z, w, h):
    import signs
    u0, v0, u1, v1 = signs.CELLS[name]
    k.plane([(x - w / 2, y - h / 2, z), (x + w / 2, y - h / 2, z), (x + w / 2, y + h / 2, z), (x - w / 2, y + h / 2, z)], ('signs', '#ffffff'), uv=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])


# ---------- turning charts into Blender meshes ----------
def material(key, bake):
    name = '|'.join(str(v) for v in key)
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    if key[0] == 'glow':
        b.inputs['Base Color'].default_value = (0, 0, 0, 1)
        b.inputs['Emission Color'].default_value = (*lin(key[1]), 1)
        b.inputs['Emission Strength'].default_value = key[2]
    elif key[0] in TILE:
        def img(part, data):
            n = t.nodes.new('ShaderNodeTexImage')
            n.image = bpy.data.images.load(str(TEX / f'{key[0]}_{part}.webp'), check_existing=True)
            if data:
                n.image.colorspace_settings.name = 'Non-Color'
            return n
        mul = t.nodes.new('ShaderNodeMix')
        mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
        mul.inputs['Factor'].default_value = 1
        mul.inputs[7].default_value = (*lin(key[1]), 1)
        t.links.new(img('c', 0).outputs[0], mul.inputs[6])
        t.links.new(mul.outputs[2], b.inputs['Base Color'])
        if not bake:
            s, nm = t.nodes.new('ShaderNodeSeparateColor'), t.nodes.new('ShaderNodeNormalMap')
            t.links.new(img('r', 1).outputs[0], s.inputs[0])
            t.links.new(s.outputs[1], b.inputs['Roughness'])
            t.links.new(s.outputs[2], b.inputs['Metallic'])
            t.links.new(img('n', 1).outputs[0], nm.inputs[1])
            t.links.new(nm.outputs[0], b.inputs['Normal'])
        else:
            b.inputs['Roughness'].default_value = 1
            b.inputs['Specular IOR Level'].default_value = 0
            if key[0] == 'leaf':   # half the light passes through a leaf
                tr, mx, out = t.nodes.new('ShaderNodeBsdfTransparent'), t.nodes.new('ShaderNodeMixShader'), next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
                tr.inputs[0].default_value = (.8, 1, .55, 1)
                mx.inputs[0].default_value = .5
                t.links.new(b.outputs[0], mx.inputs[1])
                t.links.new(tr.outputs[0], mx.inputs[2])
                t.links.new(mx.outputs[0], out.inputs[0])
    else:  # posters and signs share one sheet
        n = t.nodes.new('ShaderNodeTexImage')
        n.image = bpy.data.images.load(str(TEX / 'signs_c.webp'), check_existing=True)
        t.links.new(n.outputs[0], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = .7
    return m


def cull(charts, box):
    """Drops surfaces nobody can see: outward faces of the shell, and faces pressed against something else."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    V, P, o = [], [], 0
    for c in charts:
        V += c['V'].tolist()
        P += [[i + o for i in f] for f in c['F']]
        o += len(c['V'])
    tree = BVHTree.FromPolygons(V, P)
    r, lo, hi, keep = np.random.default_rng(1), np.array(box[0]), np.array(box[1]), []
    for c in charts:
        if c.get('keep'):
            keep.append(c)
            continue
        n = c['N'].mean(0)
        out = any((n[a] > .7 and c['V'][:, a].min() > hi[a] + .35) or (n[a] < -.7 and c['V'][:, a].max() < lo[a] - .35) for a in (0, 2))
        if out:
            continue
        if np.linalg.norm(n) > .8 and c['mat'][0] != 'glow':
            n, seen = Vector((n / np.linalg.norm(n)).tolist()), False
            f = max(c['F'], key=lambda f: np.ptp(c['V'][f], 0).sum())
            q = c['V'][f]
            for i in range(6 if np.ptp(q, 0).max() < 1 else 60):
                w = r.dirichlet(np.ones(len(q)) * .6)
                p = Vector((w @ q).tolist())
                if tree.ray_cast(p + n * .003, n, .07)[2] is None:
                    seen = True
                    break
            if not seen:
                continue
        keep.append(c)
    print(f'culled {len(charts) - len(keep)} hidden charts')
    return keep


def pack(charts, size, density, pad=2):
    """Lays the light map rectangles out in rows. Returns texel offsets or None when they do not fit."""
    dims = np.array([np.ceil(np.ptp(c['L'], 0) * density * c['scale']) + 1 for c in charts])
    dims[EXT < .13] = 1   # bolts, crumbs and thin edges get a single texel across
    turn = dims[:, 1] > dims[:, 0]
    dims[turn] = dims[turn][:, ::-1]
    dims = np.minimum(dims, size - pad * 2)
    order = np.lexsort((-dims[:, 0], -dims[:, 1]))
    pos, x, y, row = np.zeros_like(dims), pad, pad, 0
    for i in order:
        w, h = dims[i]
        pad = 2 if h > 1 else 1
        if x + w + pad > size:
            x, y, row = pad, y + row + pad, 0
        if y + h + pad > size:
            return None
        pos[i] = x, y
        x += w + pad
        row = max(row, h)
    return pos, dims, turn


def lightmap_uv(charts, size):
    global EXT
    EXT = np.array([np.ptp(c['L'], 0) for c in charts])
    lo, hi, best = .05, 60, None
    for _ in range(12):
        mid = (lo + hi) / 2
        r = pack(charts, size, mid)
        if r:
            lo, best = mid, r
        else:
            hi = mid
    pos, dims, turn = best
    print(f'light map: {len(charts)} charts at {lo:.1f} texels per metre')
    for c, p, d, t in zip(charts, pos, dims, turn):
        L = c['L'][:, ::-1] if t else c['L']
        ext = np.maximum(np.ptp(L, 0), 1e-6)
        c['lm'] = (p + .5 + L / ext * (d - 1)) / size


def make_mesh(name, charts, bake=False):
    if len({c['mat'] for c in charts}) > 300:   # thousands of slightly different greens: light bounces off a few of them just as well
        step = lambda h: '#' + ''.join('%02x' % min(255, round(int(h[i:i + 2], 16) / 36) * 36) for i in (1, 3, 5))  # noqa: E731
        charts = [c if c['mat'][0] == 'glow' else dict(c, mat=(c['mat'][0], step(c['mat'][1]))) for c in charts]
    keys = sorted({c['mat'] for c in charts}, key=str)
    where = {k: i for i, k in enumerate(keys)}
    V = np.concatenate([c['V'] for c in charts])
    N = np.concatenate([c['N'] for c in charts])
    UV = np.concatenate([c['uv'] / TILE.get(c['mat'][0], 1) for c in charts])
    LM = np.concatenate([c.get('lm', c['L']) for c in charts])
    F, M, o = [], [], 0
    for c in charts:
        F += [[i + o for i in f] for f in c['F']]
        M += [where[c['mat']]] * len(c['F'])
        o += len(c['V'])
    B = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], -1)  # noqa: E731
    me = bpy.data.meshes.new(name)
    me.from_pydata(B(V).tolist(), [], F)
    for k in keys:
        me.materials.append(material(k, bake))
    me.polygons.foreach_set('material_index', M)
    me.polygons.foreach_set('use_smooth', [True] * len(F))
    vi = np.empty(len(me.loops), int)
    me.loops.foreach_get('vertex_index', vi)
    for nm, a in (('UVMap', UV), ('Light', LM)):
        me.uv_layers.new(name=nm).data.foreach_set('uv', a[vi].ravel())
    me.normals_split_custom_set_from_vertices(B(N).tolist())
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def lamp(kind, pos, color, power, size=.15, rot=None, spot=None):
    d = bpy.data.lights.new('lamp', kind)
    d.color, d.energy = lin(color), power
    if kind == 'SUN':
        d.angle = size
    elif kind == 'AREA':
        d.shape, d.size, d.size_y = 'RECTANGLE', size[0], size[1]
    else:
        d.shadow_soft_size = size
    if spot:
        d.spot_size, d.spot_blend = spot
    o = bpy.data.objects.new('lamp', d)
    o.location = (pos[0], -pos[2], pos[1])
    if rot is not None:
        from mathutils import Vector
        o.rotation_euler = Vector((rot[0], -rot[2], rot[1])).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(o)
    return o


def sky(strength, image=None, color='#8899aa'):
    w = bpy.data.worlds.new('sky')
    bpy.context.scene.world = w
    w.use_nodes = True
    t = w.node_tree
    bg = next(n for n in t.nodes if n.type == 'BACKGROUND')
    bg.inputs[1].default_value = strength
    if image:
        n = t.nodes.new('ShaderNodeTexEnvironment')
        n.image = bpy.data.images.load(str(image), check_existing=True)
        t.links.new(n.outputs[0], bg.inputs[0])
    else:
        bg.inputs[0].default_value = (*lin(color), 1)


def view(cam, out, w=800, h=467, samples=16, fov=80):
    from mathutils import Vector
    s = bpy.context.scene
    c = bpy.data.cameras.new('cam')
    c.angle = math.radians(fov)
    o = bpy.data.objects.new('cam', c)
    bpy.context.collection.objects.link(o)
    a, b = cam
    o.location = (a[0], -a[2], a[1])
    o.rotation_euler = (Vector((b[0], -b[2], b[1])) - o.location).to_track_quat('-Z', 'Y').to_euler()
    s.camera, s.render.resolution_x, s.render.resolution_y = o, w, h
    s.render.engine, s.cycles.samples, s.cycles.max_bounces, s.cycles.use_denoising = 'CYCLES', samples, 5, True
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.render.image_settings.file_format, s.render.filepath = 'JPEG', out
    bpy.ops.render.render(write_still=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('map')
    ap.add_argument('--props', action='store_true')
    ap.add_argument('--view', type=int, nargs='*')
    ap.add_argument('--bake', action='store_true')
    ap.add_argument('--size', type=int, default=2048)
    ap.add_argument('--samples', type=int, default=96)
    a = ap.parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    lay = json.load(open(f'/tmp/layout/{a.map}.json'))
    mod = importlib.import_module('map_' + a.map)
    if a.props:   # things that move, drawn with the same textures but lit while playing
        import bake
        w, groups = bake.Writer(), []
        for name, make in mod.PROPS.items():
            q = Kit(3)
            make(q)
            print(name, sum(len(f) - 2 for c in q.charts for f in c['F']), 'triangles')
            groups += [dict(g, of=name) for g in bake.pack_groups(w, q.charts, 1e9)]
        return bake.write(ROOT / 'assets' / 'models' / f'{a.map}.bin.gz', dict(groups=groups), w)
    k = Kit(7)
    k.G = sys.modules[__name__]
    parts = [Part(p) for p in lay['parts']]
    mod.build(k, parts, generic)
    k.charts = cull(k.charts, mod.BOX)
    print('charts', len(k.charts), 'triangles', sum(len(f) - 2 for c in k.charts for f in c['F']))
    if a.view is not None:
        make_mesh('map', k.charts)
        mod.light(sys.modules[__name__], lay, 'all')
        for i in a.view or range(len(mod.VIEWS)):
            view(mod.VIEWS[i], f'/tmp/{a.map}_{i}.jpg')
    if a.bake:
        import bake
        bake.run(sys.modules[__name__], a.map, mod, lay, k, a.size, a.samples)


if __name__ == '__main__':
    main()
