// Crocodiles in the river and anacondas in the undergrowth. The host decides what they do, everyone else is told
// where each head is, and the body follows the path the head has taken.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { toon, bake } from './paint.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const turnTo = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + clamp(d, -k, k); };
/** speed is when hunting. sight: how far away prey is noticed. bite: how close it must be */
export const WILD = {
  croc: { name: 'Crocodile', hp: 220, roam: 1.1, speed: 5, sight: 9.5, bite: 1.5, dmg: 55, rest: 1.7, len: 2.9, rings: 34, sides: 12, r: .34 },
  snake: { name: 'Anaconda', hp: 130, roam: .55, speed: 2.9, sight: 6, bite: 2, dmg: 30, rest: 4.2, len: 5.8, rings: 52, sides: 10, r: .17 },
};
export const BACK = 30; // seconds until a new one moves in
/** half width and half height along the body, 0 at the neck and 1 at the tail tip */
const SHAPE = {
  croc: t => { const w = t < .45 ? .24 + .12 * Math.sin(Math.PI * Math.min(1, t / .45 * .8 + .1)) : lerp(.27, .03, ((t - .45) / .55) ** .75); return [w, t < .45 ? w * .62 : lerp(.19, .06, (t - .45) / .55)]; },
  snake: t => { const w = .16 * Math.min(1, .55 + t * 3) * (t > .55 ? 1 - ((t - .55) / .45) ** 1.6 * .93 : 1); return [w, w * .92]; },
};
const skins = {}, mat = (c, r = .6, m = 0) => skins[[c, r, m]] ||= toon({ color: c, roughness: r, metalness: m, vertexColors: true });
const hide = {}, hideMat = k => hide[k] ||= toon({ vertexColors: true, roughness: k === 'croc' ? .5 : .34 });
const block = (x, y, z, w, h, d, m, r = .03, rx = 0) => { const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m); o.position.set(x, y, z); o.rotation.x = rx; return o; };
const ball = (x, y, z, r, m, sy = 1) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), m); o.position.set(x, y, z); o.scale.y = sy; return o; };
const tooth = (x, y, z, l, m, down) => { const o = new THREE.Mesh(new THREE.ConeGeometry(l * .3, l, 6), m); o.position.set(x, y, z); if (down) o.rotation.x = Math.PI; return o; };

/** heads look along -z, with the neck at the origin */
function makeHead(kind) {
  const g = new THREE.Group(), top = new THREE.Group(), jaw = new THREE.Group(), ivory = mat(0xf2ead0, .35), gum = mat(0xc2616a, .5), eye = mat(0xf2b32c, .15), pupil = mat(0x080808, .2);
  if (kind === 'croc') {
    const skin = mat(0x4c5a30, .5), dark = mat(0x36421f, .55), pale = mat(0xb5a872, .6);
    top.add(block(0, .05, -.2, .46, .24, .46, skin, .1), block(0, .04, -.68, .3, .14, .7, skin, .06), block(0, .07, -.99, .27, .15, .2, skin, .07), block(0, -.035, -.62, .27, .03, .76, gum, .01));
    for (const s of [1, -1]) { top.add(ball(s * .15, .19, -.3, .085, dark), ball(s * .185, .2, -.32, .06, eye), block(s * .235, .205, -.33, .02, .075, .02, pupil, .008), ball(s * .06, .15, -1.02, .035, dark)); for (let i = 0; i < 8; i++) top.add(tooth(s * (.135 - (i > 6 ? .03 : 0)), -.065, -.34 - i * .095, .085 + (i % 3 === 1 ? .035 : 0), ivory, true)); }
    for (let i = 0; i < 4; i++) for (const s of [1, -1]) top.add(block(s * .07, .125 + .03 * (i < 1), -.45 - i * .14, .05, .04, .09, dark, .015));
    jaw.add(block(0, -.1, -.2, .42, .13, .44, pale, .06), block(0, -.1, -.66, .26, .08, .7, pale, .035), block(0, -.055, -.62, .2, .02, .7, gum, .008)); for (const s of [1, -1]) for (let i = 0; i < 7; i++) jaw.add(tooth(s * .115, -.03, -.38 - i * .095, .07, ivory));
  } else {
    const skin = mat(0x6d6a2c, .32), dark = mat(0x2c2a14, .35), pale = mat(0xd0bf78, .4);
    top.add(block(0, .02, -.12, .23, .13, .26, skin, .06), block(0, .015, -.28, .18, .1, .2, skin, .045), block(0, .083, -.16, .07, .01, .26, dark, .004), block(0, -.03, -.24, .15, .02, .24, gum, .008));
    for (const s of [1, -1]) { top.add(ball(s * .095, .06, -.24, .028, eye), block(s * .117, .062, -.245, .012, .034, .01, pupil, .004), block(s * .114, .02, -.14, .01, .025, .2, dark, .004), tooth(s * .055, -.05, -.32, .075, ivory, true)); }
    jaw.add(block(0, -.055, -.12, .2, .06, .24, pale, .028), block(0, -.052, -.27, .155, .045, .18, pale, .02)); const t = block(0, -.03, -.42, .014, .006, .16, mat(0xb52a3a, .4), .002); jaw.add(t);
  }
  bake(top); bake(jaw); g.add(top, jaw); g.userData.jaw = jaw; g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); return g;
}

export class Beast {
  constructor(i, [kind, x, z, range], world) {
    const w = this.w = WILD[kind]; Object.assign(this, { i, kind, home: V(x, 0, z), range, world, hp: w.hp, state: 'roam', t: 0, cool: 0, turn: Math.random() * 6.3, yaw: 0, gape: 0, prey: null, gone: false }); this.level = world.def.level;
    this.pos = V(x, kind === 'croc' ? this.level - .1 : .14, z); this.to = { p: this.pos.clone(), yaw: 0 }; this.root = new THREE.Group(); this.head = makeHead(kind); this.root.add(this.head); this.build(); this.settle(); world.scene.add(this.root);
  }
  build() {
    const { rings: n, sides: m } = this.w, geo = new THREE.BufferGeometry(), idx = [], col = [], c = new THREE.Color(), croc = this.kind === 'croc'; this.spine = Array.from({ length: n }, () => V());
    for (let i = 0; i < n; i++) for (let j = 0; j <= m; j++) {
      const a = j / m * 6.283, up = Math.sin(a), s = i / n * this.w.len; // dark saddles over a paler belly
      if (croc) { c.set(up < -.35 ? 0xb5a872 : i % 4 < 1.5 && up > -.1 ? 0x36421f : 0x4c5a30); } else { const k = s * 2.1, saddle = Math.abs(k % 1 - .5) < .3 && up > .25, spot = Math.abs((k + .5) % 1 - .5) < .17 && Math.abs(up) < .45; c.set(up < -.6 ? 0xd0bf78 : saddle ? 0x2c2a14 : spot ? 0xc79a34 : 0x6d6a2c); }
      col.push(c.r, c.g, c.b); if (i < n - 1 && j < m) { const p = i * (m + 1) + j, q = p + m + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * (m + 1) * 3), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * (m + 1) * 3), 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
    this.skin = new THREE.Mesh(geo, hideMat(this.kind)); this.skin.frustumCulled = false; this.skin.castShadow = this.skin.receiveShadow = true; this.root.add(this.skin);
    if (croc) this.legs = [[.1, 1], [.1, -1], [.42, 1], [.42, -1]].map(([t, s]) => { const g = new THREE.Group(), k = mat(0x4c5a30, .5); g.add(block(.12, -.06, 0, .3, .13, .16, k, .05), block(.25, -.17, -.06, .13, .22, .13, k, .05), block(.27, -.27, -.13, .17, .05, .24, k, .02)); bake(g); g.userData = { t, s }; g.scale.x = 1; this.root.add(g); return g; });
  }
  /** lays the body out behind the head, or coiled up at home */
  settle() { if (this.kind === 'snake' && !this.remote && this.hp === this.w.hp) { // resting in a coil
      this.spine.forEach((p, i) => { const a = this.turn - i * .17; p.set(this.home.x + Math.cos(a) * 1.15, this.pos.y, this.home.z + Math.sin(a) * 1.15); }); this.pos.copy(this.spine[0]); return; }
    const d = V(Math.sin(this.yaw), 0, Math.cos(this.yaw)), k = this.w.len / (this.w.rings - 1); this.spine.forEach((p, i) => p.copy(this.pos).addScaledVector(d, i * k)); }

  /* ---- host only ---- */
  allowed(x, z) {
    if (this.kind === 'croc') return this.world.def.river.some(([a, b, c, d]) => x > a - .01 && x < b + .01 && z > c - .01 && z < d + .01) && !(Math.abs(x) < 5.4 && Math.abs(z) < 5.4) && [[.55, 0], [-.55, 0], [0, .55], [0, -.55]].every(([i, j]) => this.world.inRiver(x + i, z + j)) && Math.abs(z) < 23.4 && !this.world.hit(x, -.55, z, .3, .25);
    return !this.world.hit(x, .1, z, .3, .3) && !this.world.overPit(x, z, .4) && !this.world.inRiver(x, z);
  }
  /** players: anyone with hunted === false is left alone. hurt(prey, dmg) */
  think(dt, players, hurt) {
    const w = this.w, croc = this.kind === 'croc'; this.t -= dt; this.cool -= dt;
    if (this.state === 'dead') { if (this.t <= 0) { this.hp = w.hp; this.state = 'roam'; this.pos.set(this.home.x, this.pos.y, this.home.z); this.settle(); } return; }
    if (this.state === 'bite') { if (this.t <= 0) { const p = this.prey; const got = p && !p.dead && this.reach(p) < w.bite + .7; if (got) hurt(p, w.dmg); this.state = got && !croc ? 'hold' : 'roam'; this.t = 1.7; this.squeeze = .55; this.cool = w.rest; } return; }
    if (this.state === 'hold') { const p = this.prey; if (!p || p.dead || this.t <= 0 || this.reach(p) > 3) { this.state = 'roam'; this.cool = w.rest; } else if ((this.squeeze -= dt) <= 0) { this.squeeze = .55; hurt(p, 12); } return; }
    let best = null, bd = w.sight;
    for (const p of players) {
      if (p.dead || p.hunted === false) continue; const d = this.reach(p), far = Math.hypot(p.pos.x - this.home.x, p.pos.z - this.home.z); if (d > bd || Math.abs(p.pos.y - (croc ? -.6 : 0)) > (croc ? .75 : 1)) continue;
      if (croc ? !this.world.inRiver(p.pos.x, p.pos.z, .75) : far > this.range + 3.5 || !this.world.clear(V(this.pos.x, .5, this.pos.z), V(p.pos.x, p.pos.y + .6, p.pos.z))) continue; bd = d; best = p;
    }
    let goal, speed;
    if (best && this.cool <= 0) { goal = best.pos; speed = w.speed; this.prey = best; if (bd < w.bite) { this.state = 'bite'; this.t = croc ? .28 : .34; return; } }
    else if (croc) { this.turn += dt * .22; goal = { x: this.home.x + Math.sin(this.turn * 2.3 + this.i) * 1.1, z: this.home.z + Math.sin(this.turn) * this.range }; speed = w.roam; }
    else { this.turn += dt * .5; goal = { x: this.home.x + Math.cos(this.turn) * 1.15, z: this.home.z + Math.sin(this.turn) * 1.15 }; speed = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z) > 2 ? 1.6 : w.roam; }
    const dx = goal.x - this.pos.x, dz = goal.z - this.pos.z, l = Math.hypot(dx, dz); if (l < .06) return; this.yaw = turnTo(this.yaw, Math.atan2(-dx, -dz), dt * (best ? 6 : 1.8));
    const s = Math.min(l, speed * dt), mx = -Math.sin(this.yaw) * s, mz = -Math.cos(this.yaw) * s; if (this.allowed(this.pos.x + mx, this.pos.z)) this.pos.x += mx; if (this.allowed(this.pos.x, this.pos.z + mz)) this.pos.z += mz;
  }
  reach(p) { return Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) - .3; }

  /* ---- everyone ---- */
  /** first body part a ray meets, as a distance, or null */
  ray(o, d, max) {
    if (this.state === 'dead') return null; let best = null; const n = this.spine.length;
    for (let i = -2; i < n; i += 2) { const p = i < 0 ? this.pos : this.spine[i], r = i < 0 ? this.w.r : Math.max(.08, SHAPE[this.kind](i / n)[0] * 1.1), x = p.x - o.x - (i < 0 ? Math.sin(this.yaw) * (this.kind === 'croc' ? .5 : .2) : 0), y = p.y - o.y, z = p.z - o.z - (i < 0 ? Math.cos(this.yaw) * (this.kind === 'croc' ? .5 : .2) : 0), t = x * d.x + y * d.y + z * d.z; if (t < 0 || t > (best ?? max)) continue; if (x * x + y * y + z * z - t * t < r * r) best = Math.max(.05, t - r); }
    return best;
  }
  near(p) { let m = 1e9; for (let i = 0; i < this.spine.length; i += 3) m = Math.min(m, this.spine[i].distanceTo(p)); return m; }
  pack() { return [this.pos.x, this.pos.z, this.yaw, { roam: 0, bite: 1, hold: 2, dead: 3 }[this.state], Math.max(0, this.hp)]; }
  take([x, z, yaw, s, hp]) { this.to.p.set(x, this.pos.y, z); this.to.yaw = yaw; const was = this.state; this.state = ['roam', 'bite', 'hold', 'dead'][s] || 'roam'; this.hp = hp; if (was === 'dead' && this.state !== 'dead') { this.pos.copy(this.to.p); this.yaw = yaw; this.settle(); } this.remote = true; }
  draw(dt, time) {
    const w = this.w, croc = this.kind === 'croc', n = w.rings, m = w.sides, k = w.len / (n - 1), P = this.spine;
    if (this.remote) { const q = 1 - Math.exp(-dt * 11); this.pos.x = lerp(this.pos.x, this.to.p.x, q); this.pos.z = lerp(this.pos.z, this.to.p.z, q); this.yaw = turnTo(this.yaw, this.to.yaw, dt * 9); }
    const dead = this.state === 'dead'; this.sink = dead ? (this.sink || 0) + dt : 0; this.root.visible = this.sink < 4; if (!this.root.visible) return;
    this.gape = lerp(this.gape, this.state === 'bite' ? 1 : this.state === 'hold' ? .35 : croc ? .04 : .02, 1 - Math.exp(-dt * 16)); this.lunge = lerp(this.lunge || 0, this.state === 'bite' ? 1 : 0, 1 - Math.exp(-dt * 14));
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), y = this.pos.y + (croc ? Math.sin(time * 1.3 + this.i) * .02 + this.lunge * .38 : this.lunge * .5) - (dead ? Math.min(1, this.sink * .25) * (croc ? .7 : .2) : 0), hx = this.pos.x + fx * this.lunge * .45, hz = this.pos.z + fz * this.lunge * .45;
    this.head.position.set(hx, y, hz); this.head.rotation.set(this.lunge * .25, this.yaw, dead ? 2.6 : 0, 'YXZ'); this.head.userData.jaw.rotation.x = this.gape * -.75; this.head.children[0].rotation.x = this.gape * .35;
    P[0].set(hx, y, hz); for (let i = 1; i < n; i++) { const a = P[i - 1], b = P[i], t = i / n; let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1; if (i < 4) { dx = lerp(dx / l, -fx, .5); dz = lerp(dz / l, -fz, .5); const q = Math.hypot(dx, dz) || 1; dx /= q; dz /= q; } else { dx /= l; dz /= l; } b.x = a.x + dx * k; b.z = a.z + dz * k; b.y = croc ? y - t * .1 : lerp(this.pos.y, y, Math.max(0, 1 - i / 9) ** 1.5); }
    const pos = this.skin.geometry.attributes.position, nor = this.skin.geometry.attributes.normal, wave = croc ? .09 : .1;
    for (let i = 0; i < n; i++) {
      const p = P[i], a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], t = i / (n - 1); let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const [rw, rh] = SHAPE[this.kind](t), off = dead ? 0 : Math.sin(i * k * (croc ? 2 : 3.2) - time * (croc ? 2.2 : 1.6)) * wave * Math.min(1, t * 2.2);
      for (let j = 0; j <= m; j++) { const q = j / m * 6.283, c = Math.cos(q), s = Math.sin(q) * (dead ? -1 : 1), ridge = croc && s > .35 && i % 2 ? 1 + .22 * (Math.abs(c) > .3 && Math.abs(c) < .75 ? 1 : .2) : 1, at = i * (m + 1) + j, x = c * rw + off; pos.setXYZ(at, p.x + dz * x, p.y + s * rh * ridge, p.z - dx * x); nor.setXYZ(at, dz * c, s, -dx * c); }
      if (croc) for (const g of this.legs) if (Math.round(g.userData.t * (n - 1)) === i) { g.position.set(p.x + dz * off + dz * g.userData.s * rw * .7, p.y - .04, p.z - dx * off - dx * g.userData.s * rw * .7); g.rotation.set(0, Math.atan2(-dx * -1, -dz * -1) + (g.userData.s > 0 ? 0 : Math.PI) + Math.sin(time * 3 + g.userData.t * 9) * .3, 0); }
    }
    pos.needsUpdate = nor.needsUpdate = true;
  }
  dispose() { this.root.removeFromParent(); this.skin.geometry.dispose(); }
}
