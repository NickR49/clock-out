"""Quick studio stills of the sculptures."""
import numpy as np


def scene(objs, cam, out, w=1500, h=900, fov=30, team='#b23c2a', samples=24):
    """objs: list of (mesh dict, offset, turn about y)."""
    import bpy
    import build_map as G
    from sculpt import srgb
    m = bpy.data.materials.new('p')
    m.use_nodes = True
    t = m.node_tree
    b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    a, s, sep = t.nodes.new('ShaderNodeVertexColor'), t.nodes.new('ShaderNodeVertexColor'), t.nodes.new('ShaderNodeSeparateColor')
    a.layer_name, s.layer_name = 'C', 'S'
    t.links.new(a.outputs[0], b.inputs['Base Color'])
    t.links.new(s.outputs[0], sep.inputs[0])
    t.links.new(sep.outputs[0], b.inputs['Roughness'])
    t.links.new(sep.outputs[1], b.inputs['Metallic'])
    tc = srgb(team) / 255
    for o, off, ry in objs:
        R = np.array([[np.cos(ry), 0, np.sin(ry)], [0, 1, 0], [-np.sin(ry), 0, np.cos(ry)]])
        v, n = o['V'] @ R.T + off, o['N'] @ R.T
        me = bpy.data.meshes.new('o')
        me.from_pydata(np.stack([v[:, 0], -v[:, 2], v[:, 1]], -1).tolist(), [], o['F'].tolist())
        me.polygons.foreach_set('use_smooth', [True] * len(o['F']))
        me.normals_split_custom_set_from_vertices(np.stack([n[:, 0], -n[:, 2], n[:, 1]], -1).tolist())
        c = o['C'][:, :3] / 255
        c = np.where(o['C'][:, 3:] > 127, c * tc, c) ** 2.2
        me.color_attributes.new('C', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.concatenate([c * (o['S'][:, 2:3] / 255), np.ones((len(c), 1))], 1).ravel().astype('f'))
        me.color_attributes.new('S', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.concatenate([o['S'][:, :2] / 255, np.zeros((len(c), 1)), np.ones((len(c), 1))], 1).ravel().astype('f'))
        me.materials.append(m)
        bpy.context.collection.objects.link(bpy.data.objects.new('o', me))
    G.sky(.7, None, '#b8b4a8')
    c = np.array(cam[1], float)
    d = np.linalg.norm(np.array(cam[0]) - c)
    G.lamp('AREA', c + np.array([-1.2, 1.4, -1.6]) * d, '#ffe2bb', 90 * d * d, (d, d), rot=(1.2, -1.4, 1.6))
    G.lamp('AREA', c + np.array([1.5, .8, 1.4]) * d, '#a8c8ff', 60 * d * d, (d * .6, d * .6), rot=(-1.5, -.8, -1.4))
    G.view(cam, out, w, h, samples, fov)


def people(args):
    import bpy
    import people as P
    from sculpt import join, mesh, weights
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if 'hands' in args:
        objs = []
        for i, (L, wr) in enumerate((P.fist(), P.cradle(), P.fist(.03, .04, False))):
            m = join(mesh(L, (-.2,) * 3, (.2,) * 3, .0023, .03))
            print(len(m['F']))
            objs += [(m, np.array([i * .2 - .2, .09, 0]), .6), (m, np.array([i * .2 - .2, -.09, 0]), -2.2)]
        objs.append((join(mesh(P.forearm(True), (-.12, -.12, -.06), (.12, .12, .45), .0042, .05)), np.array([.38, 0, -.1]), 1.2))
        scene(objs, ((.05, .12, -1.2), (.08, 0, 0)), '/tmp/people.jpg')
    else:
        objs, team = [], '#b23c2a'
        for i in map(int, args[:1] or '01234'):
            m = join(mesh(P.body(i), (-.7, -.02, -.36), (.7, 1.95, .4), .0105, .12))
            print(i, len(m['F']))
            objs += [(m, np.array([(2 - i) * 1.05, 0, 0]), -.35 + i * .12)] if not args else [(m, np.array([.42, 0, 0]), -.45), (m, np.array([-.42, 0, 0]), 2.6)]
        if args:
            scene(objs, ((0, 1.3, -4.2), (0, .93, 0)), f'/tmp/p{args[0]}.jpg', 800, 900, fov=28, team=team)
            scene(objs, ((.42, 1.66, -1.5), (.42, 1.58, 0)), f'/tmp/f{args[0]}.jpg', 500, 500, fov=24, team=team)
        else:
            scene(objs, ((0, 1.35, -5.6), (0, .95, 0)), '/tmp/people.jpg', fov=52, team=team)
