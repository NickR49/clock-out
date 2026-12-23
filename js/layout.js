// The three maps as plain data: where every box, pipe and pickup stands. The game uses it for collision and
// navigation, and art/build_map.py reads the same list to model, light and bake what you see.
import { TEAMS } from './data.js';
const surface = (k, c = 0xffffff, size = 4) => ({ k, c, size });
const glow = (c, p = 1) => ({ k: 'glow', c, p });

export const MAPS = {
  factory: { name: 'Factory', line: 'Foundry floor with long catwalks', build: factory },
  metro: { name: 'Metro', line: 'Station platforms with live trains', build: metro },
  facility: { name: 'Underground facility', line: 'Reactor hall and coolant canals', build: facility },
};

/* ---------- builder: maps are lists of boxes, mirrored through the centre so both sides are fair ---------- */
class Builder {
  constructor() { this.boxes = []; this.parts = []; this.flip = 1; this.packs = []; this.lights = []; }
  both(fn) { for (this.flip of [1, -1]) fn(this.flip === 1 ? 0 : 1); this.flip = 1; }
  add(t, o, mat) { this.parts.push({ t, ...o, ...mat, flip: this.flip }); }
  /** x,z centre, y bottom. opt: ghost (no collision), clip (invisible), noShadow, whole (one texture per face), team (solid for the other team only) */
  box(x, y, z, w, h, d, mat, opt = {}) {
    x *= this.flip; z *= this.flip;
    if (!opt.ghost) this.boxes.push({ x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2, team: opt.team });
    if (!opt.clip) this.add('box', { x, y, z, w, h, d, ghost: !!opt.ghost, whole: !!opt.whole }, mat);
  }
  deco(x, y, z, w, h, d, mat, opt) { this.box(x, y, z, w, h, d, mat, { ghost: true, ...opt }); }
  /** cylinder; axis 'x' | 'y' | 'z' */
  tube(x, y, z, r, len, mat, axis = 'y', solid = false, r2 = r) {
    x *= this.flip; z *= this.flip; this.add('tube', { x, y, z, r, r2, len, axis, solid }, mat);
    if (solid) { const k = r * .88; this.boxes.push({ x0: x - k, x1: x + k, y0: y - len / 2, y1: y + len / 2, z0: z - k, z1: z + k }); }
  }
  /** solid steps climbing along (dx,dz) from the low end at x,z */
  stairs(x, y, z, dx, dz, width, rise, mat) {
    const n = Math.ceil(rise / .3), t = .45;
    for (let i = 0; i < n; i++) { const c = (i + .5) * t; this.box(x + dx * c, y, z + dz * c, dx ? t : width, rise * (i + 1) / n, dz ? t : width, mat); }
  }
  crate(x, y, z, s, mat) { this.box(x, y, z, s, s, s, mat, { whole: true }); }
  pack(kind, x, y, z) { this.packs.push({ kind, x: x * this.flip, y, z: z * this.flip }); }
  light(x, y, z, color, power, dist) { this.lights.push([x * this.flip, y, z * this.flip, color, power, dist]); }
  sign(text, x, y, z, w, h, ry, bg, fg) { this.add('sign', { text, x: x * this.flip, y, z: z * this.flip, w, h, ry: ry + (this.flip < 0 ? Math.PI : 0), bg, fg }); }
  /** the locker room each team starts in: front wall at x=f, open doorways the enemy cannot enter */
  spawn(team, f, y, wall, trim) {
    const h = 4.4, T = TEAMS[team];
    this.box(f, y, -8, .5, h, 2, wall); this.box(f, y, 0, .5, h, 8, wall); this.box(f, y, 8, .5, h, 2, wall);
    for (const z of [-5.5, 5.5]) {
      this.box(f, y + 3.1, z, .5, h - 3.1, 3, wall); this.deco(f - .1, y + 2.95, z, .7, .25, 3.3, trim);
      for (const s of [-1.6, 1.6]) this.deco(f - .1, y, z + s, .7, 3, .22, trim);
      this.box(f, y, z, .3, 3, 3, trim, { clip: true, team });
      this.add('pane', { x: f * this.flip, y: y + 1.5, z: z * this.flip, team });
    }
    this.sign(team ? 'COBALT' : 'RUST', f - .27, y + 3.5, 0, 4.4, 1.1, -Math.PI / 2, team ? '#2c5a8a' : '#a13a28', '#f3e4c3');
    for (const z of [-3, -1, 1, 3]) this.box(f + 6.3, y, z, .7, 2.1, 1.7, trim);
    this.box(f + 3.4, y, 0, 1, .5, 5, surface('planks', 0x9c6b3d, 2));
  }
}

function factory() {
  const b = new Builder();
  const brick = surface('brick', 0xa8644a, 4), floor = surface('slab', 0x9a8f80, 4), steel = surface('panel', 0x6f7a7d, 3), dark = surface('panel', 0x474c50, 3),
    tin = surface('corrugated', 0xa9a08c, 3), crate = surface('crate', 0xb07a42, 1), haz = surface('hazard', 0, 1.5), rust = surface('panel', 0xa65a32, 3), grate = surface('grate', 0x7c7f7d, 2),
    trims = [surface('plain', 0xb8432f, 4), surface('plain', 0x3d73ad, 4)];
  b.box(0, -1, 0, 84, 1, 52, floor, { noShadow: true });
  b.box(0, 3.2, 0, 3, .3, 34, grate); // bridge over the point
  b.box(0, 0, 0, 9, .35, 9, rust); b.deco(0, .3, 0, 9.3, .07, 9.3, haz);
  b.both(t => {
    const trim = trims[t], stand = t ? surface('panel', 0x7f8f9c, 3) : surface('planks', 0xa07a58, 3);
    b.box(40.5, 0, 0, 1, 11, 50, brick); b.box(0, 0, 24.5, 82, 11, 1, brick);
    for (let x = -36; x <= 36; x += 9) { b.deco(x, 0, 23.8, 1, 11, .5, dark); if (x < 36) { b.deco(x + 4.5, 5.4, 23.96, 5, 3, .1, glow(0xffd9a0, 1.05)); for (const k of [-1.2, 0, 1.2]) b.deco(x + 4.5 + k, 5.4, 23.9, .12, 3, .14, dark); b.deco(x + 4.5, 6.8, 23.9, 5, .12, .14, dark); } }
    b.deco(20, 1.1, 23.93, 40, .5, .12, trim);
    b.spawn(t, 33, 0, stand, trim);
    b.box(36.6, 0, 9, 7.6, 4.4, .5, stand); b.box(36.6, 0, -9, 7.6, 4.4, .5, stand); b.box(36.6, 4.4, 0, 8, .3, 18.6, tin);
    // hall wall with five ways through
    for (const z of [-20.5, 20.5]) b.box(21, 0, z, .7, 3.2, 7, stand);
    b.box(21, 0, -7.5, .7, 7, 9, stand); b.box(21, 0, 8, .7, 7, 10, stand);
    for (const [z, w] of [[-14.5, 5], [0, 6], [15, 4]]) { b.box(21, 4.4, z, .7, 2.6, w, stand); b.deco(21, 4.3, z, .9, .25, w, trim); }
    b.deco(21, 1.1, -7.5, .8, .4, 9, trim); b.deco(21, 1.1, 8, .8, .4, 10, trim); b.deco(21, 7, -.7, 1, .3, 28.6, dark);
    // catwalk with stairs at both ends
    b.box(0, 3.2, 18.6, 44, .3, 3, grate);
    for (const x of [-18, -9, 9, 18]) b.tube(x, 1.6, 17.4, .16, 3.2, dark);
    for (let x = -21; x <= 21; x += 3) if (x) { b.deco(x, 3.5, 20, .08, 1, .08, trim); }
    b.deco(0, 4.45, 20, 43, .08, .1, trim); b.deco(0, 4, 20, 43, .05, .06, trim);
    b.stairs(27.4, 0, 18.6, -1, 0, 3, 3.5, steel); b.stairs(27.4, 0, -18.6, -1, 0, 3, 3.5, steel);
    for (const x of [-1.4, 1.4]) b.tube(x, 1.6, 6, .18, 3.2, dark, 'y', true);
    // stamping press
    b.box(11.5, 0, 8.5, 5, 1.1, 3.6, rust); b.box(11.5, 1.1, 10, 5, 3.4, .7, steel); b.deco(11.5, 3.4, 8.7, 4.4, 1.2, 2.6, steel); b.tube(11.5, 2.7, 8.6, .35, 1.6, dark); b.deco(11.5, 1.1, 8.5, 5.06, .12, 3.66, haz); b.deco(13.4, 2.6, 7.3, .5, .5, .12, glow(0xff5a2a, 1.2));
    // boiler tank
    b.tube(13, 2.1, -8.5, 2, 4.2, rust, 'y', true); b.tube(13, 4.5, -8.5, 2, .7, steel, 'y', false, .8); for (const y of [.6, 2.1, 3.6]) b.tube(13, y, -8.5, 2.08, .18, dark); b.tube(13, 7.5, -8.5, .4, 6, steel);
    // conveyor
    b.box(5.5, 0, -13.2, 10, 1, 1.9, dark); b.deco(5.5, 1, -13.2, 10, .06, 1.5, surface('grate', 0x3a3834, 1)); for (const x of [2, 5, 8.6]) b.crate(x, 1.05, -13.2, .8, crate);
    b.crate(16.8, 0, .3, 1.7, crate); b.crate(17.4, 0, 2.2, 1.3, crate); b.crate(28, 0, 1, 1.6, crate); b.crate(28, 0, -.7, 1.6, crate); b.crate(28, 1.6, .1, 1.3, crate); b.crate(6.6, 0, 6.9, 1.3, crate);
    b.box(6.5, 0, -5.6, .8, 1.15, 3.4, haz); b.box(25.6, 0, -12, 1.1, 2.4, 3, tin); b.crate(30, 0, 13, 1.8, crate);
    for (const [x, z] of [[24.4, 10.5], [24.4, 11.5], [25.2, 11], [16, -14.6], [38.6, -11]]) { b.tube(x, .55, z, .42, 1.1, trims[t], 'y', true); b.tube(x, .55, z, .45, .08, dark); }
    // furnace in the corner
    b.box(38, 0, 18, 4, 5, 6, brick); b.deco(35.95, .7, 18, .2, 2, 3, glow(0xff8a30, 1.5)); for (const z of [16.8, 18, 19.2]) b.deco(35.85, .7, z, .1, 2, .14, dark); b.tube(38, 9, 18, 1.1, 9, brick); b.light(34, 2.2, 18, 0xff7a2a, 26, 13);
    for (const [y, z, r] of [[8.6, 22.9, .35], [9.5, 22.8, .22]]) b.tube(0, y, z, r, 80, y > 9 ? trims[t] : steel, 'x');
    // open roof trusses throw striped shadows across the floor
    for (const x of [4, 12, 20, 28, 36]) { b.deco(x, 10.6, 0, .35, .35, 49, dark); b.deco(x, 9.5, 0, .22, .22, 49, dark); for (let z = -21; z <= 21; z += 6) b.deco(x, 9.5, z, .16, 1.2, .16, dark); }
    b.light(11, 5.5, 0, 0xffd6a0, 22, 18);
    for (const x of [8, 24]) { b.tube(x, 8.6, 0, .05, 2, dark); b.tube(x, 7.5, 0, .75, .5, dark, 'y', false, .2); b.tube(x, 7.28, 0, .55, .06, glow(0xffe6b8, 1.4)); }
    b.pack('health', 24.5, 0, 14.8); b.pack('ammo', 24.5, 0, -4); b.pack('health', 4.5, 0, 12.6); b.pack('ammo', 0, 3.5, 13);
    b.sign('NO SMOKING', 16, 4.2, 23.9, 3.4, 1, Math.PI, '#e8ad2c', '#2b2723');
  });
  return { b, spawn: { x: 37.4, y: 0, line: 33 }, point: { x: 0, y: .35, z: 0 }, puddles: .5, gloss: .1, refl: 0, bounds: [40, 24],
    sun: { dir: [.55, 1, .35], color: 0xffcf94, power: 3.1 }, sky: [0x5f8fa8, 0xf4c98c], hemi: [0xbfd3dc, 0x8a6a4c, 1.5], fog: [0xe2bd8d, 45, 150], outdoor: true };
}

function metro() {
  const b = new Builder();
  const wall = surface('subway', 0xdfe3cf, 3), plat = surface('tile', 0xb9b2a0, 4), grav = surface('gravel', 0x57504a, 4), conc = surface('slab', 0x8a8b86, 4), dark = surface('panel', 0x3f474b, 3),
    green = surface('plain', 0x2f6b5a, 4), crate = surface('crate', 0xb07a42, 1), yellow = surface('plain', 0xe5b02f, 4), steel = surface('panel', 0x8d979b, 2), wood = surface('planks', 0x9c6b3d, 2),
    trims = [surface('plain', 0xb8432f, 4), surface('plain', 0x3d73ad, 4)];
  b.box(0, -2.2, 0, 130, 1, 34, grav, { noShadow: true });
  b.box(0, -1.2, 0, 73, 1.2, 8, plat);
  b.box(0, 9.4, 0, 100, .4, 35, conc, { noShadow: true });
  b.deco(0, .01, 0, 7, .03, 7, yellow); b.deco(0, .02, 0, 6.3, .04, 6.3, dark);
  b.both(t => {
    const trim = trims[t];
    b.box(0, -1.2, 12.6, 73, 1.2, 7.2, plat); b.box(0, -1.2, 16.6, 96, 10.6, 1, wall); b.deco(0, 1, 16.02, 96, .5, .1, green); b.deco(0, 6.6, 16.02, 96, .3, .1, green);
    b.deco(0, 0, 3.75, 72.6, .02, .35, yellow); b.deco(0, 0, 9.25, 72.6, .02, .35, yellow);
    for (const z of [5.7, 7.3]) b.deco(0, -1.2, z, 130, .16, .1, steel); for (let x = -46; x <= 46; x += 1.4) b.deco(x, -1.2, 6.5, .35, .07, 2.7, wood, { noShadow: true });
    // platform ends and tunnel mouths
    b.box(36.9, 0, 0, .8, 4.3, 8, wall); b.box(36.9, 0, 12.6, .8, 4.3, 7.2, wall); b.box(36.9, 0, -12.6, .8, 4.3, 7.2, wall);
    for (const z of [6.5, -6.5]) { b.box(37.2, -1.2, z, .4, 5.5, 5, dark, { clip: true }); b.deco(36.5, 3.3, z, .5, 1, 5, trim); b.box(52, -1.2, z - 2.7, 30, 5.5, .5, dark); b.box(52, -1.2, z + 2.7, 30, 5.5, .5, dark); b.deco(66, -1.2, z, .5, 5.5, 6, glow(0x050607)); b.deco(36.45, 2.6, z + 2.2, .15, .3, .3, glow(0xff3b20, 1.4)); }
    // mezzanine
    b.box(29.4, 4.2, 0, 14.8, .3, 32.4, conc); b.deco(22, 4.1, 0, .3, .5, 32.4, trim);
    b.stairs(15.25, 0, 0, 1, 0, 3, 4.5, conc); b.stairs(15.25, 0, 13.6, 1, 0, 3.2, 4.5, conc); b.stairs(15.25, 0, -13.6, 1, 0, 3.2, 4.5, conc);
    for (const [z, w] of [[6.8, 10], [-6.8, 10]]) { b.box(22.2, 4.5, z, .2, .95, w, steel); b.deco(22.2, 5.45, z, .3, .1, w, trim); }
    for (const z of [-6.6, -3.3, 0, 3.3, 6.6]) { b.box(30, 4.5, z, 1.7, 1.1, .5, steel); b.deco(30, 5.6, z, 1.7, .1, .55, trim); b.deco(29.12, 5.2, z, .06, .2, .3, glow(0x7dff9a, 1.2)); }
    b.box(41.5, 4.2, 0, 10, .3, 19, conc); b.spawn(t, 36.5, 4.5, wall, trim); b.box(36.5, 4.5, 12.8, .5, 5, 7.4, wall); b.box(36.5, 4.5, -12.8, .5, 5, 7.4, wall); b.box(36.5, 8.9, 0, .5, .6, 18, wall);
    b.box(41, 4.5, 9.2, 9, 5, .5, wall); b.box(41, 4.5, -9.2, 9, 5, .5, wall); b.box(45.6, 4.5, 0, .5, 5, 19, wall);
    // columns
    for (const x of [6.5, 13]) for (const z of [2.4, -2.4]) { b.box(x, 0, z, .9, 9.4, .9, wall); b.deco(x, 0, z, 1.1, .5, 1.1, green); b.deco(x, 8.6, z, 1.5, .8, 1.5, green); }
    for (const x of [2.5, 11, 28]) for (const s of [1, -1]) { b.box(x, 0, 10.9 * s, .7, x > 20 ? 4.2 : 9.4, .7, green); }
    for (const x of [27, 33]) for (const z of [2.2, -2.2]) b.box(x, 0, z, .8, 4.2, .8, green);
    // steps out of the track bed
    for (const x of [4, 20]) for (const s of [1, -1]) { b.box(x, -1.2, 4.35 * s, 1.8, .4, .7, conc); b.box(x, -1.2, 4.17 * s, 1.8, .8, .34, conc); b.box(x, -1.2, 8.65 * s, 1.8, .4, .7, conc); b.box(x, -1.2, 8.83 * s, 1.8, .8, .34, conc); }
    // furniture: kiosk, vending machines, benches, posters
    b.box(7.4, 0, 14.2, 3.4, 2.7, 2.6, trim); b.deco(7.4, 2.7, 13.9, 3.9, .25, 3.4, yellow); b.deco(7.4, 1.2, 12.86, 2.6, 1, .1, glow(0xffe2a8, 1.1));
    b.box(-6.5, 0, 15.4, 1.4, 2.2, 1.1, trims[1 - t]); b.deco(-6.5, .9, 14.82, 1, 1, .08, glow(0xbdf3ff, 1.1)); b.box(-8.1, 0, 15.4, 1.4, 2.2, 1.1, steel);
    for (const x of [-13, 0]) { b.box(x, 0, 12.5, 2.4, .5, .8, wood); b.deco(x, .5, 12.85, 2.4, .55, .12, wood); }
    b.box(9.8, 0, 0, .5, 2.3, 2.6, dark); b.deco(9.52, .4, 0, .06, 1.6, 2.2, glow(0xf4d9a0, .95)); b.crate(4.6, 0, 3, 1.1, crate);
    b.crate(25, 0, 0, 1.6, crate); b.crate(31, 0, -1.4, 1.5, crate); b.crate(24.6, 0, 13, 1.5, crate); b.crate(24.6, 0, -11.5, 1.5, crate); b.crate(25.5, 4.5, -12, 1.4, crate); b.crate(25.5, 4.5, 11.5, 1.4, crate);
    // vault ribs and strip lights
    for (let x = 2; x < 36; x += 7) { b.deco(x, 8.7, 0, .6, .7, 33, dark); b.deco(x + 3.5, 9.15, 0, 4.4, .14, .5, glow(0xfff1cf, 1.35)); b.deco(x + 3.5, 9.15, 12.6, 4.4, .14, .5, glow(0xfff1cf, 1.35)); }
    b.light(7, 7, 0, 0xffe0a8, 30, 22); b.light(22, 6.5, 8, 0xffdca0, 26, 20); b.light(29, 2.8, 0, t ? 0x7fb4ff : 0xff9a78, 14, 13);
    b.sign('LINE 9', 18, 6.4, 15.98, 6, 1.6, Math.PI, '#2f6b5a', '#f3ecd2'); b.sign('MIND THE TRAIN', -14, 3, 15.98, 4.4, 1.1, Math.PI, '#e5b02f', '#2b2723'); b.sign('CENTRAL', 2, 3.4, 15.98, 4.4, 1.2, Math.PI, '#26313a', '#f3ecd2');
    b.pack('health', 28.5, 0, 0); b.pack('ammo', 12.5, 0, 14.8); b.pack('ammo', 26, 4.5, 14.5); b.pack('health', -3, 0, 14.6);
  });
  return { b, spawn: { x: 40.8, y: 4.5, line: 36.5 }, point: { x: 0, y: 0, z: 0 }, puddles: 0, gloss: .3, refl: 0, bounds: [45.4, 16],
    sun: { dir: [.3, 1, .45], color: 0xffeccc, power: 1.5 }, sky: [0x1b2226, 0x1b2226], hemi: [0xe6ead8, 0x6d6a5e, 1.7], fog: [0x39443f, 40, 120], trains: true,
    /** where train k is at match time t, or null while it is away */
    trainAt(k, t) { const c = (t + (k ? 5 : 22)) % 34; if (c > 6) return null; return (k ? -1 : 1) * (-100 + c * 200 / 6); }, trainWarn: (k, t) => { const c = (t + (k ? 5 : 22)) % 34; return c > 31.5; } };
}

function facility() {
  const b = new Builder();
  const conc = surface('slab', 0x8b9190, 4), floor = surface('tile', 0x808a8a, 6), steel = surface('panel', 0x7c8b8e, 3), dark = surface('panel', 0x3d474c, 3), white = surface('panel', 0xc3c8bd, 3), haz = surface('hazard', 0, 1.5),
    crate = surface('crate', 0x7d8a5a, 1), grate = surface('grate', 0x68736f, 2), trims = [surface('plain', 0xb8432f, 4), surface('plain', 0x3d73ad, 4)], teal = glow(0x5ff0d0, 1.3);
  b.box(0, -.8, 0, 82, .8, 16, floor, { noShadow: true });
  b.box(0, 11, 0, 82, .4, 53, conc, { noShadow: true });
  b.box(0, 0, 0, 8.4, .35, 8.4, dark); b.deco(0, .3, 0, 8.7, .07, 8.7, haz);
  // reactor core hanging over the point
  b.tube(0, 8.2, 0, 1.3, 5, teal); for (const y of [5.7, 7, 8.3, 9.6]) b.tube(0, y, 0, 1.75, .3, dark); b.tube(0, 5.3, 0, 1.6, .6, steel, 'y', false, .5); b.tube(0, 10.6, 0, 2.6, .9, steel);
  b.add('ring', { x: 0, y: 7.5, z: 0 }, surface('enamel', 0xe8ad2c));
  b.light(0, 5, 0, 0x5ff0d0, 60, 22);
  b.both(t => {
    const trim = trims[t];
    b.box(0, -.8, 18.2, 82, .8, 14.4, floor, { noShadow: true }); b.box(27.7, -.8, 9.5, 27.4, .8, 3, floor, { noShadow: true }); b.box(-27.7, -.8, 9.5, 27.4, .8, 3, floor, { noShadow: true });
    b.box(0, -2, 9.5, 30, .7, 4, conc, { noShadow: true }); b.box(0, -.3, 9.5, 4, .3, 3.2, grate); // canal and its bridge
    for (const x of [-9, 9]) for (const s of [8.3, 10.7]) { b.box(x, -1.3, s, 2, .45, .7, conc); b.box(x, -1.3, s > 9 ? 10.88 : 8.12, 2, .9, .34, conc); }
    for (const z of [7.9, 11.1]) b.deco(0, 0, z, 28, .03, .3, haz);
    b.box(41, 0, 0, 1, 11, 52, conc); b.box(0, 0, 25.8, 82, 11, 1, conc); b.deco(20.5, 1.2, 25.25, 41, .45, .1, trim); b.deco(20.5, 5.5, 25.25, 41, .2, .1, trim);
    b.spawn(t, 33, 0, white, trim); b.box(37, 0, 9.2, 8, 4.4, .5, white); b.box(37, 0, -9.2, 8, 4.4, .5, white); b.box(37, 4.4, 0, 8.4, .3, 19, steel);
    // chamber walls
    b.box(15.2, 0, -8.6, .8, 8, 11.2, steel); b.box(15.2, 0, 4.7, .8, 8, 3.4, steel); b.box(15.2, 0, 8, .8, 3.7, 3.2, steel); b.box(15.2, 0, 11.9, .8, 8, 4.6, steel); b.box(15.2, 4, 0, .8, 4, 6, steel); b.deco(15.2, 3.9, 0, 1, .3, 6.2, trim); b.deco(15.2, 6.8, 8, .8, 1.2, 3.2, steel);
    for (const z of [-3.1, 3.1]) b.deco(15.2, 0, z, 1, 4, .3, trim);
    b.box(11.8, 0, 14.4, 6, 8, .8, steel); b.box(-3.2, 0, 14.4, 16, 8, .8, steel); b.box(-13.4, 0, 14.4, 4, 8, .8, steel); b.box(6.8, 3.7, 14.4, 4, 4.3, .8, steel); b.deco(6.8, 3.6, 14.4, 4.2, .3, 1, trim); // north door
    b.deco(0, 8, 14.4, 31, .3, 1, dark); b.deco(15.2, 8, 0, 1, .3, 29, dark);
    // gallery
    b.box(13.1, 3.7, 0, 3.4, .3, 28, grate); b.box(15.6, 3.7, 8, 2, .3, 3.2, grate); b.stairs(22.9, 0, 8, -1, 0, 3.2, 4, steel);
    for (const z of [-12.5, -4.5, 4.5, 12.5]) b.tube(11.8, 1.85, z, .16, 3.7, dark); b.deco(11.45, 4.95, 0, .1, .08, 28, trim); for (let z = -13; z <= 13; z += 2.6) b.deco(11.45, 4, z, .08, 1, .08, trim);
    // server room and lab partitions
    b.box(27.6, 0, 6.2, 7, 4.6, .5, white); b.box(18.3, 0, 5.9, 5.4, 4.6, .5, white); b.box(28, 0, -6.2, 6.4, 4.6, .5, white); b.box(19, 0, -6.2, 6.8, 4.6, .5, white);
    for (const x of [25.6, 29.4]) { b.box(x, 0, 12.6, 1.1, 2.7, 4.6, dark); for (let i = 0; i < 5; i++) for (const s of [-.58, .58]) b.deco(x + s, .5 + i * .42, 12.6, .04, .08, 3.8, glow(i % 2 ? 0x6fe3ff : 0x8dff9d, 1.1)); }
    b.box(20.6, 0, 19.5, 1.1, 2.7, 4, dark); b.box(3, 0, 20, 5, 2.5, 2.4, trim); b.box(-9.5, 0, 22.6, 5, 2.5, 2.4, surface('corrugated', 0x9a8c5c, 3)); b.crate(9.6, 0, 18, 1.5, crate); b.crate(-3.6, 0, 17.4, 1.5, crate);
    b.box(23, 0, -11, 3.6, 1, 1.4, white); b.box(23, 0, -15.5, 3.6, 1, 1.4, white); b.deco(22.2, 1, -11, .5, .5, .5, teal); b.deco(23.6, 1, -15.5, 1, .55, .1, glow(0x6fe3ff, 1.1));
    for (const z of [-12, -15, -18]) { b.tube(31.6, 1.5, z, .75, 2.4, glow(0x7be08a, .95), 'y', true); b.tube(31.6, .15, z, .9, .3, dark); b.tube(31.6, 2.85, z, .9, .35, dark); }
    b.box(7.6, 0, -4.6, 2.6, 1.2, .8, haz); b.box(7.8, 0, 4.2, .9, 1.9, 2, steel); b.crate(18.8, 0, -1.3, 1.5, crate); b.crate(27, 0, 1.6, 1.5, crate); b.crate(27, 0, -3.4, 1.7, crate);
    for (const [y, z, r] of [[7.6, 24.6, .45], [8.7, 24.7, .28], [9.4, 24.8, .18]]) b.tube(0, y, z, r, 80, y > 9 ? haz : y > 8 ? trim : steel, 'x');
    for (const x of [18, 24, 30]) { b.deco(x, 10.8, 0, .9, .2, 6, glow(0xeafff6, 1.2)); b.deco(x, 10.8, 15, .9, .2, 6, glow(0xeafff6, 1.2)); b.deco(x, 10.8, -15, .9, .2, 6, glow(0xeafff6, 1.2)); } for (const x of [4, 12, 21, 27, 33]) b.deco(x, 10.4, 0, .5, .6, 51, dark);
    b.light(24, 7, 12, 0xcff8ee, 24, 20); b.light(24, 7, -12, 0xc9f0da, 24, 20); b.light(20, 3.4, 0, t ? 0x7fb4ff : 0xff9a78, 14, 13);
    b.sign('REACTOR', 15.63, 5.6, 0, 4.6, 1.3, Math.PI / 2, '#e8ad2c', '#2b2723'); b.sign('SERVER HALL', 27.6, 3.5, 5.93, 4, .9, Math.PI, '#26313a', '#bff5e8'); b.sign('LAB 4', 28, 3.5, -5.93, 3, .9, 0, '#26313a', '#bff5e8');
    b.pack('health', 27.5, 0, 16.5); b.pack('ammo', 27.6, 0, -12); b.pack('ammo', 13, 4, -9); b.pack('health', 0, 0, 22.6);
  });
  return { b, spawn: { x: 37.2, y: 0, line: 33 }, point: { x: 0, y: .35, z: 0 }, puddles: 0, gloss: .12, refl: -.4, water: [[0, 9.5, 28, 3], [0, -9.5, 28, 3]], bounds: [40.4, 25.2],
    sun: { dir: [-.35, 1, .3], color: 0xe6fff4, power: 1.35 }, sky: [0x10181a, 0x10181a], hemi: [0xd6ebe4, 0x55605c, 1.6], fog: [0x2c3a3a, 40, 120] };
}

