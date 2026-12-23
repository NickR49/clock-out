"""Sculpts the crews: python art/people.py [--look] writes assets/models/people.bin.gz, or stills to /tmp/people.jpg.

Characters stand 1.8 m tall facing -z, right hand on +x. Hands are separate pieces, already closed around a grip whose
centre is the origin, so the game only has to place them on a weapon."""
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from sculpt import (V, Layer, around, ball, blend, both, chain, cut, folds, grow, half, join, limb, mesh, noise, rbox, ring, rotation, shell, slab, warp, weights)  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
GLOVE, PAD, LEATHER, BLACK, BUCKLE = '#5b4938', '#2f2b28', '#5d3f28', '#2a2a2c', '#b08a48'
TEAM = '#ffffff'

BONES = {'hips': ((0, .9, 0), (0, 1.02, 0)), 'spine': ((0, 1.05, 0), (0, 1.2, 0)), 'chest': ((0, 1.24, 0), (0, 1.44, 0)), 'head': ((0, 1.56, 0), (0, 1.74, -.01)),
         'armR': ((.215, 1.435, .01), (.43, 1.235, .02)), 'foreR': ((.43, 1.235, .02), (.60, 1.035, -.03)), 'armL': ((-.215, 1.435, .01), (-.43, 1.235, .02)), 'foreL': ((-.43, 1.235, .02), (-.60, 1.035, -.03)),
         'legR': ((.105, .92, 0), (.125, .5, -.012)), 'shinR': ((.125, .5, -.012), (.135, .1, .025)), 'footR': ((.135, .06, .03), (.15, .04, -.12)),
         'legL': ((-.105, .92, 0), (-.125, .5, -.012)), 'shinL': ((-.125, .5, -.012), (-.135, .1, .025)), 'footL': ((-.135, .06, .03), (-.15, .04, -.12))}
PARENT = {'hips': None, 'spine': 'hips', 'chest': 'spine', 'head': 'chest', 'armR': 'chest', 'foreR': 'armR', 'armL': 'chest', 'foreL': 'armL', 'legR': 'hips', 'shinR': 'legR', 'footR': 'shinR', 'legL': 'hips', 'shinL': 'legL', 'footL': 'shinL'}


# ---------- hands ----------
def finger(pts, r):
    return chain(pts, [r * 1.08, r * 1.04, r, r * .97, r * .9][:len(pts)], .006)


def wrapped(y, a, b, r, angles, lift=0):
    return [((a + r) * math.sin(math.radians(t)), y + lift * i / len(angles), -(b + r) * math.cos(math.radians(t))) for i, t in enumerate(angles)]


def fist(a=.017, b=.027, trigger=True):
    """Right hand around an upright grip. a, b are half its width and depth."""
    r = .0112
    F = [finger(wrapped(y, a, b, r, (100, 62, 20, -28, -72)), r * k) for y, k in ((.02, 1.04), (-.003, 1), (-.0255, .92))]
    if trigger:
        F.append(finger([(a + .017, .042, -.002), (a + .0165, .046, -.028), (a + .012, .046, -.05), (.004, .043, -.06)], r))
        kn = [(a + .019, .043, .0)]
    else:
        F.append(finger(wrapped(.043, a, b, r, (100, 62, 20, -28, -72)), r))
        kn = [(a + .019, .043, -.004)]
    thumb = finger([(a + .002, .034, b + .016), (-a - .012, .043, b + .004), (-a - .0145, .042, -.012), (-a - .012, .037, -.034)], r * 1.1)
    palm = blend(.022, rbox((a + .0125, .006, .012), (.0125, .038, .026), .011), rbox((.006, .004, b + .013), (a + .008, .037, .0125), .011), limb((.012, .014, b + .02), (.016, -.004, b + .06), .029, .026, ((1, .1, 0), .82)))
    kn += [(a + .02, y, -.006) for y in (.02, -.003, -.0255)]
    glove = blend(.0085, palm, thumb, blend(.0016, *F), *[ball(q, (.0095, .0115, .0125)) for q in kn])
    wr = (.016, -.004, b + .06)
    seam = lambda p: .0011 * np.exp(-((p[..., 1] - .0085 + .02 * p[..., 0]) / .0014) ** 2) * (p[..., 2] > 0)  # noqa: E731
    glove = warp(warp(glove, folds(.0024, .02, (0, .2, 1), 2.2, 2, around(wr, .035))), seam)
    pads = blend(.004, *[shell(glove, .0008, .0021, lambda p, q=q: np.sqrt((((p - V(*q)) / V(.02, .0095, .013)) ** 2).sum(-1)) * .0095 - .0095) for q in kn])
    strap = shell(glove, .002, .0026, slab((wr[0], wr[1], wr[2] - .013), (0, .1, 1), .0085))
    tab = rbox((wr[0] + .027, wr[1] + .004, wr[2] - .013), (.005, .013, .011), .002)
    cuff = both(blend(.01, limb((.016, -.004, b + .052), (.018, -.012, b + .1), .0305, .036, ((1, .1, 0), .9))), half((.016, -.004, b + .096), (0, -.12, 1)), half((.016, -.004, b + .058), (0, .1, -1)))
    return [Layer(glove, GLOVE, .74, tris=4200, cloth=.35), Layer(pads, PAD, .5, tris=700), Layer(strap, PAD, .62, tris=500), Layer(tab, BUCKLE, .38, .85, tris=160), Layer(cuff, '#4b3b2e', .8, tris=700, cloth=.5)], (.017, -.008, b + .08)


def cradle(a=.025, b=.027):
    """Left hand holding a bar that runs along z, palm underneath."""
    r = .0112
    ring_ = lambda z, angs, k=1: finger([((a + r) * math.cos(math.radians(t)), (b + r) * math.sin(math.radians(t)), z + .004 * i) for i, t in enumerate(angs)], r * k)  # noqa: E731
    zs = ((-.036, 1), (-.0125, 1.04), (.011, 1), (.0335, .92))
    F = [ring_(z, (-88, -48, -8, 28, 55), k) for z, k in zs]
    thumb = finger([(-.016, -b - .018, .03), (-a - .017, -.018, .014), (-a - .0125, .004, -.012), (-a - .009, .02, -.034)], r * 1.12)
    wr = (-.018, -b - .032, .088)
    palm = blend(.022, rbox((-.002, -b - .0125, .0), (.023, .0125, .047), .011), rbox((-a * .72, -b * .72 - .006, .016), (.0125, .017, .03), .01, rotation((0, 0, 1), .7)), limb((-.006, -b - .014, .03), wr, .029, .0265, ((.1, 1, 0), .82)))
    kn = [(.012, -b - .02, z) for z, _ in zs]
    glove = blend(.0085, palm, thumb, blend(.0016, *F), *[ball(q, (.0125, .0095, .0115)) for q in kn])
    glove = warp(glove, folds(.0024, .02, (0, .3, 1), 2.2, 4, around(wr, .035)))
    pads = blend(.004, *[shell(glove, .0008, .0021, lambda p, q=q: np.sqrt((((p - V(*q)) / V(.013, .02, .0095)) ** 2).sum(-1)) * .0095 - .0095) for q in kn])
    d = V(-.15, -.45, 1) / np.linalg.norm((-.15, -.45, 1))
    q = V(*wr) - d * .012
    strap = shell(glove, .002, .0026, slab(q, d, .0085))
    e = V(*wr) + d * .034
    cuff = both(limb(V(*wr) - d * .012, V(*wr) + d * .05, .0305, .037, ((.1, 1, 0), .9)), half(e, d), half(V(*wr) - d * .004, -d))
    return [Layer(glove, GLOVE, .74, tris=4200, cloth=.35), Layer(pads, PAD, .5, tris=700), Layer(strap, PAD, .62, tris=500), Layer(cuff, '#4b3b2e', .8, tris=700, cloth=.5)], tuple(V(*wr) + d * .02)


def forearm(watch=False):
    """Runs from the wrist at the origin back along +z, for the first person view."""
    skin = blend(.02, limb((0, 0, -.02), (0, 0, .09), .027, .035), limb((0, 0, .09), (0, 0, .2), .036, .046))
    roll = warp(blend(.012, *[ring((0, 0, .115 + i * .017), (0, .12, 1), .0385 + i * .0012, .0125) for i in range(3)], limb((0, 0, .12), (0, 0, .15), .042, .044)), folds(.0035, .03, (0, 0, 1), 1.6, 7))
    sleeve = warp(limb((0, 0, .13), (0, .01, .46), .046, .072), folds(.009, .055, (.3, .2, 1), 2.4, 9))
    L = [Layer(skin, '#c98e63', .62, tris=700, tint=arm_tint), Layer(roll, TEAM, .86, team=True, tris=1500, cloth=1), Layer(sleeve, TEAM, .86, team=True, tris=2600, cloth=1)]
    if watch:
        L += [Layer(shell(skin, .003, .003, slab((0, 0, .055), (0, 0, 1), .011)), PAD, .6, tris=300), Layer(both(limb((0, .0, .055), (0, .07, .055), .0195, .0185), slab((0, .0365, .055), (0, 1, 0), .0045), k=.0015), '#9a9488', .3, .9, tris=500), Layer(both(limb((0, .0, .055), (0, .07, .055), .0152, .0152), slab((0, .0385, .055), (0, 1, 0), .0034), k=.0008), '#16323a', .1, .1, tris=260)]
    return L


def arm_tint(v, n, c):
    return c * (1 - .1 * (noise(v * 60, 9)[:, None] > .68))


# ---------- bodies ----------
def mirror(f):
    return lambda p: f(np.concatenate([np.abs(p[..., :1]), p[..., 1:]], -1))


def side(f, s):
    return lambda p: f(p * V(s, 1, 1))


def body(style):
    S = {0: dict(coat=1), 1: dict(rig=1), 2: dict(apron=1), 3: dict(rig=1), 4: dict(coat=1)}[style]
    skin = ('#e8b48c', '#8a5a3a', '#c98e63', '#e3a77c', '#a86f48')[style]
    pants_c = ('#7d6a52', '#4e5358', '#6a5a4a', '#5d6048', '#726455')[style]
    L = []
    core = blend(.09, ball((0, 1.33, -.012), (.205, .17, .142)), ball((0, 1.42, .012), (.215, .1, .12)), ball((0, 1.14, -.004), (.158, .15, .122)), ball((0, 1.0, 0), (.165, .1, .13)))
    arm = blend(.05, ball((.2, 1.43, .008), (.082, .078, .08)), limb((.215, 1.432, .01), (.40, 1.262, .02), .068, .06), limb((.40, 1.262, .02), (.452, 1.208, .014), .06, .066))
    base = blend(.055, core, mirror(arm))   # straps lie on the smooth body, so they never tear on a fold
    shirt = warp(base, folds(.0095, .085, (.15, 1, .1), 2.4, 11 + style))
    pick = lambda q: folds(.012, .06, (1, -1, 0), 2.4, 5, around(q, .09))  # noqa: E731
    shirt = warp(warp(shirt, mirror(pick((.42, 1.24, .02)))), folds(.012, .07, (0, 1, 0), 3, 8, around((0, 1.09, 0), .12)))
    up = ['spine', 'chest', 'armR', 'armL', 'hips']
    L.append(Layer(shirt, TEAM, .88, team=True, bones=up, tris=4600, cloth=1, whole=True))
    cuff = mirror(warp(chain([(.437, 1.226, .017), (.47, 1.188, .008)], [.07, .066]), folds(.004, .03, (1, -1, 0), 2, 3)))
    L.append(Layer(cuff, TEAM, .88, team=True, bones=['foreR', 'foreL', 'armR', 'armL'], tris=900, cloth=1, whole=True, tint=lambda v, n, c: c * .82))
    fore = mirror(blend(.03, limb((.43, 1.235, .02), (.51, 1.14, 0), .046, .052), limb((.51, 1.14, 0), (.60, 1.035, -.03), .052, .034)))
    L.append(Layer(fore, skin, .62, bones=['foreR', 'foreL'], tris=800, tint=arm_tint, whole=True))
    neck = blend(.04, limb((0, 1.45, .01), (0, 1.6, -.008), .066, .062), ball((0, 1.45, .01), (.13, .05, .07)))
    L.append(Layer(neck, skin, .62, bones=['chest', 'head'], tris=400))
    collar = both(warp(ring((0, 1.49, .004), (0, 1, .12), .078, .026, .62), folds(.003, .04, (0, 1, 0), 1, 2)), lambda p: .0 * p[..., 0] - 1)
    L.append(Layer(collar, TEAM, .88, team=True, bones='chest', tris=700, cloth=1, tint=lambda v, n, c: c * .78))
    # trousers and boots
    leg = blend(.05, limb((.092, .92, 0), (.118, .55, -.012), .102, .078), limb((.122, .52, -.014), (.134, .26, .02), .076, .07), ball((.12, .5, -.018), (.074, .075, .076)))
    pocket = rbox((.196, .7, 0), (.02, .078, .062), .012, rotation((0, 0, 1), -.05))
    pants = blend(.05, ball((0, .95, 0), (.165, .1, .132)), mirror(leg))
    pants = blend(.012, warp(pants, folds(.011, .075, (0, 1, 0), 2.6, 21 + style)), mirror(pocket), mirror(rbox((.206, .765, 0), (.02, .02, .066), .008, rotation((0, 0, 1), -.05))))
    pants = warp(pants, mirror(folds(.014, .05, (0, 1, 0), 3, 4, around((.13, .27, .02), .1))))
    legs = ['hips', 'legR', 'legL', 'shinR', 'shinL']
    L.append(Layer(pants, pants_c, .9, bones=legs, tris=3900, cloth=1, whole=True))
    knee = mirror(shell(blend(.02, ball((.121, .5, -.02), (.078, .08, .078))), .014, .008, lambda p: length3((p - V(.121, .5, -.095)) / V(.062, .078, .06)) * .06 - .06))
    L.append(Layer(knee, '#3a3632', .55, bones=['shinR', 'shinL'], tris=500))
    boot = mirror(blend(.04, limb((.134, .3, .024), (.136, .1, .03), .079, .066), ball((.14, .062, -.03), (.066, .058, .115)), ball((.143, .055, -.085), (.066, .052, .07)), ball((.138, .06, .05), (.056, .06, .05))))
    boot = both(warp(boot, folds(.005, .03, (0, 1, .4), 2, 6, lambda p: np.exp(-((p[..., 1] - .13) / .05) ** 2))), half((0, .016, 0), (0, -1, 0)), k=.01)
    B = ['shinR', 'shinL', 'footR', 'footL']
    L.append(Layer(boot, '#4a3426', .6, bones=B, tris=1700, cloth=.2))
    L.append(Layer(both(grow(boot, .008), half((0, .034, 0), (0, 1, 0)), half((0, .002, 0), (0, -1, 0)), k=.006), '#1d1a18', .85, bones=['footR', 'footL'], tris=700))
    L.append(Layer(mirror(shell(limb((.134, .3, .024), (.136, .1, .03), .079, .066), .004, .007, slab((.134, .285, .024), (0, 1, 0), .02))), '#33241a', .6, bones=['shinR', 'shinL'], tris=600))
    laces = lambda p: np.minimum.reduce([limb((.112, .075 + i * .027, -.075 + i * .0165 - (i > 2) * .004), (.166, .083 + i * .027, -.075 + i * .0165 - (i > 2) * .004), .0055, .0055)(p) for i in range(6)])  # noqa: E731
    L.append(Layer(mirror(laces), '#c9b48a', .9, bones=B, h=.0045, tris=900))
    # belt with pouches
    trunk = blend(.05, core, pants)
    L.append(Layer(shell(trunk, .008, .007, slab((0, 1.0, 0), (0, 1, 0), .026)), LEATHER, .6, bones='hips', tris=900))
    buckle = cut(rbox((0, 1.0, -.152), (.034, .029, .01), .004), rbox((0, 1.0, -.16), (.021, .016, .02), .003))
    L.append(Layer(buckle, BUCKLE, .35, .9, bones='hips', h=.005, tris=400))

    def pouch(x, y, z, a, w=.036, h=.05, d=.022, c='#6d5a40', bone='hips'):
        R = rotation((0, 1, 0), a)
        o = lambda q: tuple(V(x, y, z) + R @ V(*q))  # noqa: E731
        L.append(Layer(blend(.006, rbox((x, y, z), (w, h, d), .009, R), rbox(o((0, h * .58, -.004)), (w + .003, h * .42, d + .003), .007, R)), c, .85, bones=bone, tris=420, cloth=.9, h=.006))
        L.append(Layer(rbox(o((0, h * .2, -d - .005)), (.008, .012, .004), .002, R), BUCKLE, .4, .85, bones=bone, tris=60, h=.004))
    for x, z, a in ((.118, -.125, -.75), (-.118, -.125, .75), (.178, -.02, -1.5), (-.178, -.02, 1.5)):
        pouch(x, .97, z, a)
    if S.get('rig'):
        vest = shell(base, .018, .016, lambda p: length3((p - V(0, 1.3, 0)) / V(.215, .17, .3)) * .17 - .17, k=.012)
        vest = cut(vest, mirror(ball((.235, 1.39, 0), (.095, .11, .16))), k=.02)
        L.append(Layer(vest, '#4c4a3a' if style == 1 else '#5a4c38', .85, bones=['chest', 'spine'], tris=1900, cloth=.9))
        for x in (-.092, 0, .092):
            pouch(x, 1.2, -.158 + abs(x) * .22, -x * 3.2, .036, .056, .02, '#5b5742' if style == 1 else '#6d5a40', 'spine')
        L.append(Layer(mirror(shell(base, .017, .012, slab((.105, 1.42, 0), (1, .1, 0), .024), half((0, 1.36, 0), (0, -1, 0)))), '#3b3a30', .8, bones='chest', tris=800, cloth=.6))
        L.append(Layer(rbox((-.1, 1.395, -.15), (.026, .044, .016), .006, rotation((1, 0, 0), -.25)), BLACK, .5, bones='chest', tris=200))
        L.append(Layer(limb((-.12, 1.43, -.15), (-.126, 1.56, -.115), .0045, .003), BLACK, .5, bones='chest', tris=80, h=.004))
    if S.get('apron'):
        ap = shell(blend(.07, base, grow(ball((0, .82, -.01), (.2, .34, .15)), 0)), .016, .013, half((0, 0, -.02), (0, 0, 1)), lambda p: np.abs(p[..., 0]) - (.15 + .06 * np.clip((1.25 - p[..., 1]) / .2, 0, 1)), half((0, 1.42, 0), (0, 1, 0)), half((0, .66, 0), (0, -1, 0)), k=.01)
        L.append(Layer(ap, '#6b4a30', .66, bones=['chest', 'spine', 'hips', 'legR', 'legL'], tris=2200, cloth=.25))
        L.append(Layer(mirror(shell(base, .015, .011, slab((.125, 1.45, 0), (1, .1, 0), .016), half((0, 1.36, 0), (0, -1, 0)))), '#4a3424', .6, bones='chest', tris=700))
        pouch(0, 1.27, -.17, 0, .055, .04, .012, '#7a5638', 'chest')
    if S.get('coat'):  # braces, a tool roll and a radio
        L.append(Layer(mirror(shell(base, .013, .011, slab((.1, 1.25, 0), (1, .02, 0), .018), half((0, 1.0, 0), (0, -1, 0)))), LEATHER, .6, bones=['chest', 'spine'], tris=1400))
        L.append(Layer(mirror(rbox((.1, 1.27, -.152), (.021, .016, .006), .004, rotation((1, 0, 0), .1))), BUCKLE, .35, .9, bones='chest', tris=160, h=.005))
        pouch(-.125, 1.34, -.14, .35, .038, .045, .018, '#6b4a30', 'chest')
    # back
    if style in (1, 3, 0):
        pack = blend(.02, rbox((0, 1.27, .2), (.125, .15, .06), .035), rbox((0, 1.2, .265), (.09, .07, .026), .016))
        L.append(Layer(warp(pack, folds(.006, .08, (0, 1, 0), 2, 31)), ('#6b5a3e', '#45483a', 0, '#5d4a36')[style], .9, bones=['chest', 'spine'], tris=1500, cloth=1))
        roll = warp(limb((-.15, 1.46, .2), (.15, 1.46, .2), .053, .053), folds(.005, .04, (0, 1, 1), 1.6, 3))
        L.append(Layer(roll, '#c7b48e' if style == 0 else '#6d7468', .92, bones='chest', tris=700, cloth=1))
        for x in (-.09, .09):
            L.append(Layer(ring((x, 1.46, .2), (1, 0, 0), .056, .007, .55), LEATHER, .6, bones='chest', tris=300, h=.006))
    else:
        for x in (-.055, .055):
            t = '#c08a2a' if style == 2 else '#4b6b62'
            L.append(Layer(limb((x, 1.12, .185), (x, 1.36, .185), .05, .05), t, .42, .55, bones='chest', tris=600))
            L.append(Layer(limb((x, 1.4, .185), (x, 1.45, .185), .018, .018), '#8c877c', .35, .9, bones='chest', tris=200, h=.005))
        L.append(Layer(both(shell(blend(.03, limb((-.055, 1.1, .185), (-.055, 1.38, .185), .05, .05), limb((.055, 1.1, .185), (.055, 1.38, .185), .05, .05)), .004, .005), slab((0, 1.24, 0), (0, 1, 0), .02)), LEATHER, .6, bones='chest', tris=500))
        hose = chain([(.055, 1.45, .185), (.1, 1.52, .16), (.15, 1.5, .06), (.14, 1.42, -.1)], [.011] * 4, .02)
        L.append(Layer(hose, BLACK, .5, bones='chest', tris=500, h=.006))
    L += head(style, skin)
    return L


def length3(q):
    return np.sqrt((q * q).sum(-1))


def head(style, skin):
    L, H = [], 'head'
    skull = blend(.035, ball((0, 1.7, .004), (.098, .115, .118)), ball((0, 1.625, -.034), (.074, .06, .078)), rbox((0, 1.592, -.052), (.045, .026, .04), .022))
    face = blend(.014, skull, chain([(0, 1.69, -.108), (0, 1.652, -.138), (0, 1.645, -.118)], [.013, .0215, .013], .01), mirror(ball((.018, 1.643, -.12), (.012, .0095, .013))), mirror(blend(.01, ball((.1, 1.665, .012), (.014, .033, .022)))), mirror(ball((.05, 1.655, -.088), (.03, .024, .024))), ball((0, 1.583, -.088), (.026, .02, .02)))
    face = blend(.01, face, mirror(limb((.02, 1.706, -.113), (.064, 1.709, -.092), .0125, .011)), limb((-.024, 1.613, -.106), (.024, 1.613, -.106), .0095, .0095))
    face = cut(face, limb((-.03, 1.613, -.119), (.03, 1.613, -.119), .0028, .0028), k=.004)
    L.append(Layer(face, skin, .58, bones=H, h=.0055, tris=2600))
    hair = ('#5a3a22', '#1d1713', '#2a1f18', '#b5762f', '#3a2a20')[style]
    strands = folds(.004, .018, (1, .2, 0), .35, 40)

    def lens(x, r, col, c2=BLACK):
        L.append(Layer(cut(limb((x, 1.684, -.098), (x, 1.684, -.117), r + .009, r + .005), limb((x, 1.684, -.112), (x, 1.684, -.16), r, r), limb((x, 1.684, -.1), (x, 1.684, -.112), r - .002, r), k=.002), c2, .5, bones=H, h=.0042, tris=600))
        L.append(Layer(both(ball((x, 1.684, -.112), (r + .001, r + .001, .012)), half((0, 0, -.104), (0, 0, 1))), col, .06, .15, bones=H, h=.0045, tris=260))
    if style == 0:  # foreman: hard hat, goggles, heavy moustache
        dome = both(blend(.02, ball((0, 1.73, .008), (.133, .125, .152)), limb((0, 1.83, -.06), (0, 1.835, .08), .024, .024), mirror(limb((.05, 1.822, -.05), (.05, 1.826, .075), .013, .013))), half((0, 1.728, 0), (0, -1, 0)))
        L.append(Layer(dome, TEAM, .32, team=True, bones=H, h=.0065, tris=1700))
        L.append(Layer(both(ball((0, 1.733, -.014), (.158, .02, .19)), half((0, 1.726, 0), (0, -1, 0))), TEAM, .32, team=True, bones=H, h=.0065, tris=700, tint=lambda v, n, c: c * .86))
        L.append(Layer(shell(skull, .012, .005, slab((0, 1.684, 0), (0, 1, .1), .013)), PAD, .7, bones=H, h=.006, tris=600))
        lens(.043, .03, '#c98a34')
        lens(-.043, .03, '#c98a34')
        mo = mirror(warp(chain([(.004, 1.631, -.127), (.034, 1.624, -.117), (.062, 1.604, -.092), (.07, 1.578, -.078)], [.0165, .0185, .014, .006], .01), strands))
        L.append(Layer(mo, hair, .85, bones=H, h=.0045, tris=1300))
        L.append(Layer(both(warp(shell(skull, .004, .007), strands), half((0, 1.735, 0), (0, 1, 0)), half((0, 1.63, 0), (0, -1, 0)), half((0, 0, .005), (0, 0, -1))), hair, .85, bones=H, h=.006, tris=700))
    if style == 1:  # scout: balaclava, headset, tactical goggles pushed over a helmet
        L.append(Layer(cut(warp(shell(blend(.02, skull, limb((0, 1.5, .0), (0, 1.6, 0), .072, .07)), .006, .008), folds(.004, .04, (0, 1, 0), 2.4, 5)), ball((0, 1.688, -.12), (.078, .026, .07))), '#2e3133', .92, bones=[H, 'chest'], h=.006, tris=1700, cloth=1))
        helm = both(ball((0, 1.722, .014), (.135, .135, .155)), lambda p: 1.72 - p[..., 1] - .045 * np.clip((p[..., 2] + .02) / .08, 0, 1))
        L.append(Layer(helm, '#5c5f4c', .7, bones=H, h=.0065, tris=1500))
        L.append(Layer(shell(ball((0, 1.722, .014), (.135, .135, .155)), .003, .004, slab((0, 1.752, 0), (0, 1, 0), .013)), TEAM, .8, team=True, bones=H, h=.006, tris=700))
        L.append(Layer(rbox((0, 1.785, -.132), (.024, .022, .012), .004), BLACK, .5, .4, bones=H, h=.005, tris=200))
        L.append(Layer(mirror(limb((.108, 1.668, .012), (.137, 1.668, .012), .042, .034)), '#3b3f3c', .55, bones=H, h=.0055, tris=900))
        L.append(Layer(chain([(-.13, 1.65, -.01), (-.12, 1.61, -.08), (-.05, 1.6, -.135)], [.0045, .004, .008], .004), BLACK, .5, bones=H, h=.004, tris=260))
        lens(.04, .027, '#7a3a20')
        lens(-.04, .027, '#7a3a20')
    if style == 2:  # welder: full face mask with a dark window
        m = both(shell(blend(.03, ball((0, 1.69, -.012), (.122, .15, .142)), rbox((0, 1.62, -.1), (.076, .075, .065), .04)), .0, .006), half((0, 1.69, .03), (0, .2, 1)), half((0, 1.535, 0), (0, -1, 0)))
        L.append(Layer(cut(m, rbox((0, 1.697, -.15), (.058, .03, .05), .008)), TEAM, .42, .35, team=True, bones=H, h=.006, tris=2300))
        L.append(Layer(cut(rbox((0, 1.697, -.148), (.069, .041, .016), .007), rbox((0, 1.697, -.165), (.056, .028, .02), .004)), '#3a3733', .45, .7, bones=H, h=.005, tris=500))
        L.append(Layer(rbox((0, 1.697, -.148), (.058, .03, .006), .002), '#12301e', .05, .3, bones=H, h=.005, tris=100))
        L.append(Layer(mirror(limb((.118, 1.705, .02), (.137, 1.705, .02), .024, .02)), '#4a4640', .4, .8, bones=H, h=.005, tris=350))
        L.append(Layer(shell(skull, .012, .006, slab((0, 1.745, 0), (0, 1, -.25), .014)), LEATHER, .7, bones=H, h=.006, tris=600))
        L.append(Layer(both(warp(shell(skull, .004, .007), strands), half((0, 1.7, 0), (0, -1, -.6)), half((0, 0, -.02), (0, 0, -1))), hair, .85, bones=H, h=.006, tris=900))
    if style == 3:  # pipefitter: respirator and a hooded head
        hood = cut(warp(shell(blend(.05, ball((0, 1.7, .02), (.112, .125, .132)), ball((0, 1.53, .03), (.12, .07, .1))), .008, .009), folds(.007, .06, (0, 1, 0), 2.4, 15)), ball((0, 1.675, -.12), (.084, .1, .1)), k=.01)
        L.append(Layer(hood, TEAM, .9, team=True, bones=[H, 'chest'], h=.0065, tris=2200, cloth=1))
        L.append(Layer(blend(.02, shell(skull, .008, .008, half((0, 0, -.03), (0, 0, 1)), half((0, 1.72, 0), (0, 1, .2))), ball((0, 1.627, -.118), (.05, .046, .042))), '#33332f', .6, bones=H, h=.0055, tris=1500))
        L.append(Layer(mirror(limb((.045, 1.612, -.125), (.082, 1.6, -.158), .031, .034)), '#7f8478', .45, .4, bones=H, h=.005, tris=800))
        L.append(Layer(mirror(limb((.078, 1.601, -.154), (.0865, 1.598, -.162), .027, .026)), TEAM, .5, team=True, bones=H, h=.005, tris=300))
        L.append(Layer(limb((0, 1.62, -.15), (0, 1.618, -.172), .019, .017), '#8f8a7e', .35, .85, bones=H, h=.0045, tris=300))
        lens(.043, .033, '#4e8f86')
        lens(-.043, .033, '#4e8f86')
    if style == 4:  # driver: flat cap, dark glasses, full beard
        L.append(Layer(both(warp(shell(skull, .006, .013), strands), half((0, 1.655, 0), (0, 1, .55)), half((0, 0, .03), (0, 0, 1))), hair, .85, bones=H, h=.005, tris=2000))
        L.append(Layer(warp(mirror(chain([(.004, 1.632, -.126), (.036, 1.624, -.114), (.058, 1.606, -.095)], [.013, .0145, .01], .01)), strands), hair, .85, bones=H, h=.0045, tris=700))
        L.append(Layer(both(warp(shell(skull, .004, .007), strands), half((0, 1.66, 0), (0, -1, 0)), half((0, 0, -.01), (0, 0, -1))), hair, .85, bones=H, h=.006, tris=800))
        cap = both(warp(blend(.03, ball((0, 1.765, .015), (.128, .062, .148)), ball((0, 1.752, -.06), (.105, .035, .08))), folds(.004, .06, (0, 1, 0), 1.5, 9)), half((0, 1.735, 0), (0, -1, .12)))
        L.append(Layer(cap, TEAM, .9, team=True, bones=H, h=.006, tris=1300, cloth=1))
        L.append(Layer(both(ball((0, 1.735, -.1), (.088, .018, .085)), half((0, 0, -.06), (0, 0, 1))), TEAM, .9, team=True, bones=H, h=.0055, tris=500, cloth=1, tint=lambda v, n, c: c * .8))
        for x in (-.042, .042):
            L.append(Layer(rbox((x, 1.683, -.116), (.034, .024, .007), .006, rotation((0, 1, 0), -x * 5)), '#101214', .07, .3, bones=H, h=.0045, tris=300))
        L.append(Layer(blend(.004, limb((-.012, 1.69, -.12), (.012, 1.69, -.12), .0045, .0045), mirror(chain([(.074, 1.692, -.106), (.102, 1.692, -.04), (.108, 1.688, .012)], [.0045] * 3, .003))), BUCKLE, .3, .9, bones=H, h=.0042, tris=400))
        L.append(Layer(chain([(.02, 1.609, -.118), (.05, 1.606, -.158)], [.0068, .0062], .002), '#7a4c2a', .8, bones=H, h=.004, tris=120))
    return L


def hands():
    out = {}
    for name, (L, wr) in {'handR': fist(), 'handL': cradle(), 'handP': fist(.03, .04, False)}.items():
        for lod, k, h in (('', 1, .0023), ('_far', .16, .004)):
            m, w = join(mesh(L, (-.2, -.2, -.2), (.2, .2, .2), h, .03, k)), wr
            if name == 'handP':  # the left hand closing over the right one
                m['V'][:, 0] *= -1
                m['N'][:, 0] *= -1
                m['F'] = m['F'][:, ::-1]
                w = (-wr[0], wr[1], wr[2])
            out[name + lod] = (m, dict(wrist=[round(float(v), 4) for v in w]))
    for name, w in (('armR', False), ('armL', True)):
        out[name] = (join(mesh(forearm(w), (-.12, -.12, -.06), (.12, .12, .45), .0042, .05)), {})
    return out


def piece(i):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if i < 0:
        return hands()
    return {f'crew{i}': (join(weights(mesh(body(i), (-.7, -.02, -.36), (.7, 1.95, .4), .0105, .12, .62), BONES)), {})}


def pieces():
    import multiprocessing as mp
    out = {}
    with mp.get_context('spawn').Pool(4) as p:
        for r in p.imap(piece, range(-1, 5)):
            out |= r
    return out


def write(out):
    import bake
    w, groups = bake.Writer(), {}
    for n, (m, extra) in out.items():
        lo, hi = m['V'].min(0), m['V'].max(0)
        g = dict(extra, lo=lo.round(5).tolist(), hi=hi.round(5).tolist(), pos=w.add(np.round((m['V'] - lo) / (hi - lo) * 65535).astype('u2')), nor=w.add(np.round(m['N'] * 127).astype('i1')), col=w.add(m['C']), surf=w.add(m['S']))
        if 'J' in m:
            g['joint'], g['weight'] = w.add(m['J']), w.add(m['W'])
        g['idx'] = w.add(m['F'].ravel().astype('u4'))
        groups[n] = g
        print(n, len(m['V']), 'points', len(m['F']), 'triangles')
    bake.write(ROOT / 'assets' / 'models' / 'people.bin.gz', dict(bones={k: dict(at=[*v[0]], to=[*v[1]], parent=PARENT[k]) for k, v in BONES.items()}, meshes=groups), w)


if __name__ == '__main__':
    if '--look' in sys.argv:
        import look
        look.people(sys.argv[2:])
    else:
        write(pieces())
