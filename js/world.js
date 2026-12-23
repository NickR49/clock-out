// Maps, collision, bot navigation and the floor reflections.
import * as THREE from 'three';
import { TEAMS } from './data.js';
import { surface, glow, bake, toon, rng } from './paint.js';

export const MAPS = {
  factory: { name: 'Factory', line: 'Foundry floor with long catwalks', build: factory },
  metro: { name: 'Metro', line: 'Station platforms with live trains', build: metro },
  facility: { name: 'Underground facility', line: 'Reactor hall and coolant canals', build: facility },
};
export const STEP = .55, GRAV = 22;

/* ---------- builder: maps are lists of boxes, mirrored through the centre so both sides are fair ---------- */
class Builder {
  constructor() { this.g = new THREE.Group(); this.boxes = []; this.flip = 1; this.packs = []; this.lights = []; this.anim = []; }
  both(fn) { for (this.flip of [1, -1]) fn(this.flip === 1 ? 0 : 1); this.flip = 1; }
  /** x,z centre, y bottom. opt: ghost (no collision), clip (invisible), noShadow, whole (one texture per face), team (solid for the other team only) */
  box(x, y, z, w, h, d, mat, opt = {}) {
    x *= this.flip; z *= this.flip;
    if (!opt.ghost) this.boxes.push({ x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2, team: opt.team });
    if (opt.clip) return;
    const geo = new THREE.BoxGeometry(w, h, d), p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv, s = mat.userData.size || 4;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const X = p.getX(i) + x, Y = p.getY(i) + y + h / 2, Z = p.getZ(i) + z;
      if (!opt.whole) Math.abs(n.getY(i)) > .5 ? uv.setXY(i, X / s, Z / s) : Math.abs(n.getX(i)) > .5 ? uv.setXY(i, Z / s, Y / s) : uv.setXY(i, X / s, Y / s);
      const k = Math.abs(n.getY(i)) > .5 ? (n.getY(i) < 0 ? .7 : 1) : p.getY(i) < 0 && h > .8 ? .66 : 1; // darker towards the ground, a cheap painted occlusion
      col.fill(k, i * 3, i * 3 + 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y + h / 2, z); m.castShadow = !opt.noShadow && !mat.isMeshBasicMaterial; m.receiveShadow = true; this.g.add(m); return m;
  }
  deco(x, y, z, w, h, d, mat, opt) { return this.box(x, y, z, w, h, d, mat, { ghost: true, ...opt }); }
  /** cylinder; axis 'x' | 'y' | 'z' */
  tube(x, y, z, r, len, mat, axis = 'y', solid = false, r2 = r) {
    x *= this.flip; z *= this.flip;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, len, 18), mat);
    if (axis === 'x') m.rotation.z = Math.PI / 2; if (axis === 'z') m.rotation.x = Math.PI / 2;
    m.position.set(x, y, z); m.castShadow = !mat.isMeshBasicMaterial; m.receiveShadow = true; this.g.add(m);
    if (solid) { const k = r * .88; this.boxes.push({ x0: x - k, x1: x + k, y0: y - len / 2, y1: y + len / 2, z0: z - k, z1: z + k }); }
    return m;
  }
  /** solid steps climbing along (dx,dz) from the low end at x,z */
  stairs(x, y, z, dx, dz, width, rise, mat) {
    const n = Math.ceil(rise / .3), t = .45;
    for (let i = 0; i < n; i++) { const c = (i + .5) * t; this.box(x + dx * c, y, z + dz * c, dx ? t : width, rise * (i + 1) / n, dz ? t : width, mat); }
  }
  crate(x, y, z, s, mat) { this.box(x, y, z, s, s, s, mat, { whole: true }); }
  pack(kind, x, y, z) { this.packs.push({ kind, x: x * this.flip, y, z: z * this.flip }); }
  light(x, y, z, color, power, dist) { this.lights.push([x * this.flip, y, z * this.flip, color, power, dist]); }
  sign(text, x, y, z, w, h, ry, bg, fg) {
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, 512, c.height); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(12, 12, 488, c.height - 24);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let f = c.height * .56; do g.font = `${f}px "Passion One", Impact, sans-serif`; while (g.measureText(text).width > 450 && (f -= 4) > 10); g.fillText(text, 256, c.height * .53);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), toon({ map: t }, 0)); m.position.set(x * this.flip, y, z * this.flip); m.rotation.y = ry + (this.flip < 0 ? Math.PI : 0); this.g.add(m);
  }
  /** the locker room each team starts in: front wall at x=f, open doorways the enemy cannot enter */
  spawn(team, f, y, wall, trim) {
    const h = 4.4, T = TEAMS[team];
    this.box(f, y, -8, .5, h, 2, wall); this.box(f, y, 0, .5, h, 8, wall); this.box(f, y, 8, .5, h, 2, wall);
    for (const z of [-5.5, 5.5]) {
      this.box(f, y + 3.1, z, .5, h - 3.1, 3, wall); this.deco(f - .1, y + 2.95, z, .7, .25, 3.3, trim);
      for (const s of [-1.6, 1.6]) this.deco(f - .1, y, z + s, .7, 3, .22, trim);
      this.box(f, y, z, .3, 3, 3, trim, { clip: true, team });
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ color: T.color, transparent: true, opacity: .2, side: THREE.DoubleSide, depthWrite: false }));
      pane.position.set(f * this.flip, y + 1.5, z * this.flip); pane.rotation.y = Math.PI / 2; pane.userData.live = true; this.g.add(pane);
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
  // two trains, one per track, running in opposite directions
  const trains = [1, -1].map(s => {
    const g = new THREE.Group(), B = new Builder(), body = surface('panel', s > 0 ? 0xc9c4b2 : 0xb9c2c4, 3);
    for (let c = 0; c < 3; c++) {
      const x = (c - 1) * 10.4; B.deco(x, .35, 0, 10, 2.9, 2.8, body); B.deco(x, 3.2, 0, 9.6, .25, 2.3, dark); B.deco(x, 0, 0, 8, .4, 2, dark); B.deco(x, 1.05, 0, 10.05, .35, 2.85, s > 0 ? trims[0] : trims[1]);
      for (const k of [-3.4, 0, 3.4]) B.deco(x + k, 1.7, 0, 2.2, 1, 2.86, glow(0xffe9b5, 1.15)); for (const k of [-1.7, 1.7]) B.deco(x + k, .5, 0, 1, 2.4, 2.88, steel);
    }
    B.deco(15.62, 1.5, 0, .1, 1.3, 2.2, glow(0x18222a)); for (const z of [-.9, .9]) B.deco(15.64, .75, z, .12, .35, .4, glow(0xfff6d8, 1.8));
    g.add(bake(B.g)); g.rotation.y = s > 0 ? 0 : Math.PI; g.position.set(-90, -1.05, 6.5 * s); g.userData.live = true; b.g.add(g); return { g, s };
  });
  return { b, spawn: { x: 40.8, y: 4.5, line: 36.5 }, point: { x: 0, y: 0, z: 0 }, puddles: 0, gloss: .3, refl: 0, bounds: [45.4, 16],
    sun: { dir: [.3, 1, .45], color: 0xffeccc, power: 1.5 }, sky: [0x1b2226, 0x1b2226], hemi: [0xe6ead8, 0x6d6a5e, 1.7], fog: [0x39443f, 40, 120], trains,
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
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3, .2, 8, 40), toon({ color: 0xe8ad2c })); ring.rotation.x = Math.PI / 2; ring.position.y = 7.5; ring.userData.live = true; b.g.add(ring);
  b.anim.push(t => { ring.rotation.x = Math.PI / 2 + Math.sin(t * .7) * .25; ring.rotation.y = Math.cos(t * .6) * .25; });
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

/* ---------- playable world ---------- */
export class World {
  constructor(id) {
    this.id = id; const d = this.def = MAPS[id].build(); this.scene = new THREE.Scene(); this.boxes = d.b.boxes; this.bounds = d.bounds;
    this.packs = d.b.packs.map((p, i) => ({ ...p, i, back: 0 }));
    const s = this.scene; s.fog = new THREE.Fog(d.fog[0], d.fog[1], d.fog[2]); s.background = new THREE.Color(d.fog[0]);
    s.add(bake(d.b.g, o => { for (let p = o; p; p = p.parent) if (p.userData.live) return true; return false; }));
    s.add(new THREE.HemisphereLight(d.hemi[0], d.hemi[1], d.hemi[2]));
    const sun = this.sun = new THREE.DirectionalLight(d.sun.color, d.sun.power); this.sunDir = new THREE.Vector3(...d.sun.dir).normalize();
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; const c = sun.shadow.camera; c.left = c.bottom = -30; c.right = c.top = 30; c.near = 1; c.far = 110;
    s.add(sun, sun.target);
    for (const [x, y, z, col, p, dist] of d.b.lights) { const l = new THREE.PointLight(col, p, dist, 1.4); l.position.set(x, y, z); s.add(l); }
    if (d.outdoor) s.add(skyDome(d));
    this.mirror = new Mirror(d); s.add(this.mirror.mesh);
    this.grid = null;
  }
  /** keeps the shadow map centred on the player, snapped to whole texels so edges do not shimmer */
  follow(p) { const k = 60 / 2048 * 8, x = Math.round(p.x / k) * k, z = Math.round(p.z / k) * k; this.sun.target.position.set(x, 0, z); this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 60); }
  update(t) { for (const f of this.def.b.anim) f(t); }
  inSpawn(team, p) { const s = TEAMS[team].side; return p.x * s > this.def.spawn.line && Math.abs(p.z) < 9.1; }
  spawnPoint(team) { const s = TEAMS[team].side, d = this.def.spawn; return { x: (d.x + (Math.random() - .5) * 1.6) * s, y: d.y + .02, z: (Math.random() < .5 ? -1 : 1) * (3.4 + Math.random() * 3.6), yaw: s > 0 ? Math.PI / 2 : -Math.PI / 2 }; }

  solid(b, team) { return b.team === undefined || b.team !== team; }
  hit(x, y, z, r, h, team) {
    for (const b of this.boxes) if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1 && y + h > b.y0 && y < b.y1 && this.solid(b, team)) return b;
    return null;
  }
  floorBelow(x, y, z, r, team) { let t = -50; for (const b of this.boxes) if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1 && b.y1 <= y + .01 && b.y1 > t && this.solid(b, team)) t = b.y1; return t; }
  /** moves a body {pos, vel, ground} with sliding, step-up and stair descent. Returns landing speed. */
  move(e, dt, r = .36, h = 1.8) {
    const p = e.pos, v = e.vel, E = .001; let landed = 0; const was = e.ground;
    const n = Math.max(1, Math.ceil(Math.hypot(v.x, v.y, v.z) * dt / .3)), d = dt / n;
    for (let k = 0; k < n; k++) {
      for (const a of ['x', 'z']) {
        const o = p[a]; p[a] += v[a] * d;
        let top = -99, any = false; const lo = a === 'x' ? 'x0' : 'z0', hi = a === 'x' ? 'x1' : 'z1'; let edge = null;
        for (const b of this.boxes) if (p.x + r > b.x0 && p.x - r < b.x1 && p.z + r > b.z0 && p.z - r < b.z1 && p.y + h > b.y0 && p.y < b.y1 && this.solid(b, e.team)) { any = true; if (b.y1 > top) top = b.y1; const q = v[a] > 0 ? b[lo] - r - E : b[hi] + r + E; edge = edge === null ? q : v[a] > 0 ? Math.min(edge, q) : Math.max(edge, q); }
        if (!any) continue;
        if (e.ground && top - p.y <= STEP && !this.hit(p.x, top + E, p.z, r, h, e.team)) { e.lift = (e.lift || 0) + top - p.y; p.y = top + E; continue; }
        p[a] = Math.abs(edge - o) < .6 ? edge : o; v[a] = 0;
      }
      p.y += v.y * d; e.ground = false;
      const b = this.hit(p.x, p.y, p.z, r, h, e.team);
      if (b) { if (v.y <= 0) { let t = b.y1; for (const c of this.boxes) if (c !== b && c.y1 > t && c.y1 < p.y + .6 && p.x + r > c.x0 && p.x - r < c.x1 && p.z + r > c.z0 && p.z - r < c.z1 && this.solid(c, e.team)) t = c.y1; landed = Math.max(landed, -v.y); p.y = t + E; e.ground = true; } else p.y = b.y0 - h - E; v.y = 0; }
    }
    if (was && !e.ground && v.y <= 0) { const f = this.floorBelow(p.x, p.y, p.z, r, e.team); if (p.y - f < STEP) { e.lift = (e.lift || 0) + f - p.y; p.y = f + E; v.y = 0; e.ground = true; } }
    if (p.y < -30) { p.y = 5; v.y = 0; }
    return landed;
  }
  /** distance to the first wall along a ray, plus the surface normal. team lets friendly doorways through. */
  ray(o, d, max, team) {
    let best = max, n = null;
    for (const b of this.boxes) {
      if (b.team !== undefined && b.team === team) continue;
      let t0 = 0, t1 = best, ax = -1;
      for (let i = 0; i < 3; i++) {
        const k = 'xyz'[i], O = o[k], D = d[k], lo = b[k + '0'], hi = b[k + '1'];
        if (Math.abs(D) < 1e-9) { if (O < lo || O > hi) { t0 = 1; t1 = 0; break; } continue; }
        let a = (lo - O) / D, c = (hi - O) / D; if (a > c) [a, c] = [c, a];
        if (a > t0) { t0 = a; ax = i; } if (c < t1) t1 = c; if (t0 > t1) break;
      }
      if (t0 <= t1 && ax >= 0 && t0 < best) { best = t0; n = new THREE.Vector3(); n['xyz'[ax]] = -Math.sign(d['xyz'[ax]]); }
    }
    return { t: best, n };
  }
  clear(a, b) { const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, l = Math.hypot(d.x, d.y, d.z) || 1; d.x /= l; d.y /= l; d.z /= l; return this.ray(a, d, l).t >= l - .05; }

  /* bots walk a one metre grid with several floors */
  nav() {
    if (this.grid) return this.grid;
    const [bx, bz] = this.bounds, X = Math.floor(bx), Z = Math.floor(bz), cells = new Map(), nodes = [], line = this.def.spawn.line;
    for (let i = -X; i <= X; i++) for (let j = -Z; j <= Z; j++) {
      const tops = new Set(); for (const b of this.boxes) if (b.team === undefined && i >= b.x0 && i <= b.x1 && j >= b.z0 && j <= b.z1) tops.add(b.y1);
      const list = []; for (const y of tops) if (y < 6 && !this.hitNav(i, y, j)) { const n = { x: i, y, z: j, id: nodes.length, out: [], zone: Math.abs(j) < 9.1 && Math.abs(i) > line ? (i > 0 ? 0 : 1) : -1 }; nodes.push(n); list.push(n); }
      if (list.length) cells.set(i * 1000 + j, list);
    }
    for (const n of nodes) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dz) continue;
      for (const m of cells.get((n.x + dx) * 1000 + n.z + dz) || []) {
        const up = m.y - n.y; if (up > 1.35 || up < -5) continue;
        if (dx && dz && (Math.abs(up) > .95 || !cells.has((n.x + dx) * 1000 + n.z) || !cells.has(n.x * 1000 + n.z + dz))) continue;
        const low = up < 0 ? m : n; if (Math.abs(up) > .95 && this.hitNav(low.x, low.y, low.z, Math.abs(up) + 1.7)) continue; // no dropping or jumping through a floor
        const y = Math.max(n.y, m.y) + .57; if (this.hit((n.x + m.x) / 2, y, (n.z + m.z) / 2, .3, 1.2, -1) && !this.gate((n.x + m.x) / 2, y, (n.z + m.z) / 2)) continue;
        n.out.push([m, Math.hypot(dx, dz) + (up > .95 ? 4 : 0) + (up < -1 ? 1 : 0) + (m.y < -.5 ? 3 : 0)]);
      }
    }
    return this.grid = { nodes, cells };
  }
  gate(x, y, z) { const b = this.hit(x, y, z, .3, 1.2, -1); return b && b.team !== undefined && !this.boxes.some(c => c.team === undefined && x + .3 > c.x0 && x - .3 < c.x1 && z + .3 > c.z0 && z - .3 < c.z1 && y + 1.2 > c.y0 && y < c.y1); }
  hitNav(x, y, z, h = 1.8) { const r = .34; for (const b of this.boxes) if (b.team === undefined && x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1 && y + h > b.y0 && y + .56 < b.y1) return true; return false; }
  node(p) {
    const { cells } = this.nav(); let best = null, bd = 1e9; const i = Math.round(p.x), j = Math.round(p.z);
    for (let r = 0; r <= 3 && !best; r++) for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) { if (Math.max(Math.abs(a), Math.abs(c)) !== r) continue; for (const n of cells.get((i + a) * 1000 + j + c) || []) { const d = Math.hypot(n.x - p.x, n.z - p.z) + Math.abs(n.y - p.y) * 3; if (d < bd && n.y < p.y + 1.5) { bd = d; best = n; } } }
    return best;
  }
  path(from, to, team) {
    const { nodes } = this.nav(), a = this.node(from), z = this.node(to); if (!a || !z) return null;
    const G = new Float32Array(nodes.length).fill(1e9), P = new Int32Array(nodes.length).fill(-1), heap = [[0, a.id]]; G[a.id] = 0;
    const est = n => Math.hypot(n.x - z.x, n.z - z.z);
    while (heap.length) {
      const top = heap[0], last = heap.pop(); if (heap.length) { let i = 0; heap[0] = last; for (;;) { let l = 2 * i + 1; if (l >= heap.length) break; if (l + 1 < heap.length && heap[l + 1][0] < heap[l][0]) l++; if (heap[l][0] >= heap[i][0]) break; [heap[l], heap[i]] = [heap[i], heap[l]]; i = l; } }
      const n = nodes[top[1]]; if (n === z) { const out = []; for (let k = z.id; k >= 0; k = P[k]) out.push(nodes[k]); return out.reverse(); }
      if (top[0] > G[n.id] + est(n) + .01) continue;
      for (const [m, c] of n.out) { if (m.zone >= 0 && m.zone !== team) continue; const g = G[n.id] + c; if (g < G[m.id] - .001) { G[m.id] = g; P[m.id] = n.id; heap.push([g + est(m), m.id]); let i = heap.length - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } } }
    }
    return null;
  }
  dispose() { this.mirror.rt.dispose(); this.sun.shadow.map?.dispose(); this.scene.traverse(o => o.geometry?.dispose()); }
}

function skyDome(d) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 512; const g = c.getContext('2d'), R = rng(3), hex = n => '#' + n.toString(16).padStart(6, '0');
  const s = g.createLinearGradient(0, 0, 0, 512); s.addColorStop(0, hex(d.sky[0])); s.addColorStop(.75, hex(d.sky[1])); s.addColorStop(1, '#f7dcae'); g.fillStyle = s; g.fillRect(0, 0, 2048, 512);
  for (let i = 0; i < 16; i++) { const x = R() * 2048, y = 120 + R() * 190, w = 90 + R() * 170; for (let k = 0; k < 15; k++) { g.globalAlpha = .17; g.fillStyle = k < 6 ? '#d99a72' : '#fff1d6'; const px = x + (R() - .5) * w * 1.8, q = 20 + R() * w * .28; for (const o of [-2048, 0, 2048]) { g.beginPath(); g.ellipse(px + o, y - (k > 5 ? 9 : -6), q * 1.6, q * .6, 0, 0, 7); g.fill(); } } }
  g.globalAlpha = 1; for (const [col, base, tall] of [['#c79a7c', 408, 22], ['#8d6f64', 416, 26]]) { g.fillStyle = col; for (let x = 0; x < 2048;) { const w = 12 + R() * 34, h = 5 + R() * tall; g.fillRect(x, base - h, w, 512); if (R() < .35) { g.fillRect(x + w / 2 - 2, base - h - 14 - R() * 22, 5, 60); } x += w; } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.SphereGeometry(220, 32, 16, 0, Math.PI * 2, 0, Math.PI * .62), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false })); m.position.y = -20; m.frustumCulled = false; return m;
}

/** One mirrored view of the scene, drawn small and laid over wet or polished ground. */
class Mirror {
  constructor(d) {
    this.y = d.refl; this.rt = new THREE.WebGLRenderTarget(512, 288, { samples: 0, type: THREE.HalfFloatType }); this.cam = new THREE.PerspectiveCamera(); this.on = true;
    const [bx, bz] = d.bounds, quads = d.water ? d.water : [[0, 0, bx * 2, bz * 2]];
    const g = new THREE.Group();
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { map: { value: this.rt.texture }, M: { value: new THREE.Matrix4() }, time: { value: 0 }, water: { value: d.water ? 1 : 0 }, gloss: { value: d.gloss }, puddles: { value: d.puddles }, on: { value: 1 } },
      vertexShader: 'uniform mat4 M;varying vec4 q;varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;q=M*p;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: `uniform sampler2D map;uniform float time,water,gloss,puddles,on;varying vec4 q;varying vec3 w;
        float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
        void main(){vec2 u=q.xy/q.w;float f=pow(1.-clamp(normalize(cameraPosition-w).y,0.,1.),2.);
          float wob=n(w.xz*1.7+time*.5)-n(w.zx*2.3-time*.4);float a;vec3 tint=vec3(1.);
          if(water>.5){u+=wob*.03;a=.72+.25*f;tint=vec3(.55,.95,.85);}
          else{float p=smoothstep(.6,.68,n(w.xz*.23+7.)*.75+n(w.xz*.9)*.25)*puddles;u+=wob*.004;a=max(gloss*(.35+f*1.3),p*(.45+f));}
          vec3 c=on>.5?texture2D(map,u).rgb*tint:vec3(.12,.3,.28); if(on<.5&&water<.5)a=0.;
          if(water>.5)c+=vec3(.0,.09,.075)+smoothstep(.55,.75,wob+.35)*.05;
          gl_FragColor=vec4(c,min(a,.95));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    for (const [x, z, w, dd] of quads) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, dd), this.mat); m.rotation.x = -Math.PI / 2; m.position.set(x, d.refl + .012, z); g.add(m); }
    this.mesh = g;
  }
  render(R, scene, cam, t) {
    const u = this.mat.uniforms; u.time.value = t; u.on.value = this.on ? 1 : 0; if (!this.on) return;
    const c = this.cam, y = this.y, e = cam.matrixWorld.elements, V = THREE.Vector3;
    if (e[13] < y) return;
    const pos = new V(e[12], 2 * y - e[13], e[14]), fwd = new V(-e[8], e[9], -e[10]), up = new V(e[4], -e[5], e[6]);
    c.position.copy(pos); c.up.copy(up); c.lookAt(pos.clone().add(fwd)); c.updateMatrixWorld(); c.projectionMatrix.copy(cam.projectionMatrix);
    // tilt the near plane onto the floor so nothing below it is drawn
    const pl = new THREE.Plane(new V(0, 1, 0), -y + .01).applyMatrix4(c.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), P = c.projectionMatrix.elements;
    const Q = new THREE.Vector4((Math.sign(cp.x) + P[8]) / P[0], (Math.sign(cp.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); cp.multiplyScalar(2 / cp.dot(Q)); P[2] = cp.x; P[6] = cp.y; P[10] = cp.z + 1; P[14] = cp.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    u.M.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const auto = R.shadowMap.autoUpdate, tm = R.toneMapping; R.shadowMap.autoUpdate = false; R.toneMapping = THREE.NoToneMapping; this.mesh.visible = false;
    R.setRenderTarget(this.rt); R.clear(); R.render(scene, c); R.setRenderTarget(null);
    this.mesh.visible = true; R.shadowMap.autoUpdate = auto; R.toneMapping = tm;
  }
}
