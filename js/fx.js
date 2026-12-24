// Muzzle flashes, smoke, sparks, shell casings, bullet holes, tracers, explosions and floating numbers.
// Every soft particle lives in one instanced mesh: `add` slides a sprite between smoke that covers and fire that glows.
import * as THREE from 'three';
import { U, lit } from './pbr.js';
const Z = new THREE.Vector3(0, 0, 1), H = new THREE.Object3D(), V = (...a) => new THREE.Vector3(...a), rnd = (a = 1) => (Math.random() - .5) * 2 * a, pick = a => a[Math.random() * a.length | 0];
const SMOKE = 0, FLASH = 4, GLOW = 8, STREAK = 9, TONGUE = 10, RING = 11, CHIP = 12;

export class Fx {
  /** world: collision for bouncing bits; its stage lends the light of a flash */
  constructor(world) {
    this.world = world; this.stage = world?.stage; const N = this.N = 700;
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.instanceCount = 0;
    const at = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.A = { a: at('a', 4), c: at('c', 4), d: at('d', 4), e: at('e', 2) };
    this.soft = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...U, atlas: { value: atlas() }, fogK: { value: this.stage?.look.hazeK || 0 } }, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 a, c, d; attribute vec2 e; varying vec2 vUv; varying vec4 vC; varying float vAdd; varying vec3 vP; varying vec3 vQ;
        void main() { // a: place and size, c: colour and strength, d: stretch direction and turn, e: picture and add
          vec4 mv = viewMatrix * vec4(a.xyz, 1.); vec2 p = position.xy; float l = length(d.xyz);
          if (l > 0.) { vec3 s = (viewMatrix * vec4(d.xyz, 0.)).xyz; vec3 side = normalize(cross(s, mv.xyz) + 1e-5); mv.xyz += s * p.y + side * p.x * a.w; }
          else { float k = cos(d.w), z = sin(d.w); mv.xy += mat2(k, z, -z, k) * p * a.w; }
          vUv = (vec2(mod(e.x, 4.), 3. - floor(e.x / 4.)) + uv) / 4.; vC = c; vAdd = e.y; vQ = vec3(uv - .5, e.x); vP = a.xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D atlas; uniform mediump sampler3D shR, shG, shB; uniform vec3 shLo, shInv; uniform float shK; varying vec2 vUv; varying vec4 vC; varying float vAdd; varying vec3 vP; varying vec3 vQ;
        void main() { vec4 t = texture2D(atlas, vUv); float al = t.a * min(vC.a, 1.); if (vQ.z < 3.5) al *= smoothstep(.5, .3, length(vQ.xy)); /* puffs stacked deep must not show their square */ vec3 u = (vP - shLo) * shInv; vec3 L = vec3(texture(shR, u).x, texture(shG, u).x, texture(shB, u).x);
          vec3 col = vC.rgb * mix(t.rgb * L * L * shK * .32, t.rgb * vC.a, vAdd); if (al < .003) discard; gl_FragColor = vec4(col * al, al * (1. - vAdd)); }` }));
    this.soft.frustumCulled = false; this.soft.renderOrder = 5; this.p = [];
    const hole = decals(); // two bullet holes and a scorch mark
    this.holes = hole.map((map, k) => { const n = [90, 90, 10][k], m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), lit(new THREE.MeshStandardMaterial({ map, transparent: true, roughness: .95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 'live'), n); m.count = 0; m.next = 0; m.max = n; m.receiveShadow = true; return m; });
    const shell = (r, l, col) => { const b = new THREE.LatheGeometry([[0, -l / 2], [r * 1.08, -l / 2], [r * 1.08, -l / 2 + r * .3], [r * .86, -l / 2 + r * .45], [r, -l / 2 + r * .6], [r, l * .3], [r * .72, l * .42], [r * .72, l / 2], [r * .5, l / 2]].map(v => new THREE.Vector2(...v)), 9); const m = new THREE.InstancedMesh(b, lit(new THREE.MeshStandardMaterial({ color: col, metalness: 1, roughness: .28 }), 'live'), 40); m.receiveShadow = true; m.list = []; m.count = 0; return m; };
    this.shells = [shell(.0055, .042, 0xe0a848), shell(.0048, .02, 0xe0a848), shell(.0105, .06, 0xb8321f)];
    this.group = new THREE.Group(); this.group.add(this.soft, ...this.holes, ...this.shells); for (const m of [...this.holes, ...this.shells]) m.frustumCulled = false; this.t = []; this.nums = []; this.later = [];
  }
  /** one sprite. o: pos, vel, size, grow, life, color, k (strength), pic, add, grav, drag, rot, spin, stretch, fade, bounce */
  add(o) { if (this.p.length >= this.N) this.p.splice(0, 40); const c = new THREE.Color(o.color ?? 0xffffff); this.p.push({ vel: V(), grow: 0, life: .5, k: 1, pic: SMOKE, add: 0, grav: 0, drag: 2.5, rot: Math.random() * 6.3, spin: 0, stretch: 0, fade: 2.2, ...o, pos: o.pos.clone(), c, max: o.life ?? .5 }); }
  spawn(x, y, z, vx, vy, vz, size, life, color, grow = 0, grav = 0) { this.add({ pos: V(x, y, z), vel: V(vx, vy, vz), size: size * 3, grow: grow * 3, life, color, grav, pic: Math.random() * 4 | 0, k: .55, spin: rnd(1) }); }
  sparks(p, n, count, speed, k = 1) { for (let i = 0; i < count; i++) { const d = V(rnd(), rnd(), rnd()).normalize().addScaledVector(n, .9 + Math.random()).multiplyScalar(speed * (.3 + Math.random())); this.add({ pos: p, vel: d, size: .012 + Math.random() * .012, life: .18 + Math.random() * .4, color: pick([0xffd9a0, 0xffb45a, 0xff8a3a]), k: 14 * k, pic: STREAK, add: 1, grav: 13, drag: 1.2, stretch: .028, fade: 1.4, bounce: true }); } }
  tracer(a, b) { const d = a.distanceTo(b); if (d < 2) return; if (this.t.length > 50) this.t.shift(); this.t.push({ a: a.clone(), d: b.clone().sub(a).normalize(), len: d, at: 0 }); }
  mark(k, p, n, size) { const m = this.holes[k]; H.position.copy(p).addScaledVector(n, .006); H.quaternion.setFromUnitVectors(Z, n); H.rotateZ(Math.random() * 6.3); H.scale.setScalar(size); H.updateMatrix(); m.setMatrixAt(m.next, H.matrix); m.next = (m.next + 1) % m.max; m.count = Math.max(m.count, m.next || m.max); m.instanceMatrix.needsUpdate = true; }
  impact(p, n) {
    const hard = Math.random() < .5; this.mark(hard ? 0 : 1, p, n, .1 + Math.random() * .05); const at = p.clone().addScaledVector(n, .04);
    this.add({ pos: at, size: .16, grow: -.05, life: .06, color: 0xffc070, k: 5, pic: GLOW, add: 1 }); this.sparks(at, n, hard ? 7 : 3, 5);
    for (let i = 0; i < 3; i++) this.add({ pos: at, vel: n.clone().multiplyScalar(.7 + i * .8).add(V(rnd(.3), .15, rnd(.3))), size: .09 + i * .03, grow: .5, life: .5 + Math.random() * .5, color: 0xcfc2ac, k: .42, pic: Math.random() * 4 | 0, drag: 3.4, spin: rnd(1.5) });
    for (let i = 0; i < 4; i++) this.add({ pos: at, vel: V(rnd(1.6), 1 + Math.random() * 2, rnd(1.6)).addScaledVector(n, 1.6), size: .02 + Math.random() * .025, life: .6, color: 0x9a8e7c, k: 1, pic: CHIP + (i & 1), grav: 14, drag: .6, spin: rnd(14), fade: 6, bounce: true });
  }
  /** team coloured stuffing, no gore */
  hurt(p, team) {
    const col = team ? 0x5d9be0 : 0xea6a4c;
    for (let i = 0; i < 9; i++) this.add({ pos: p, vel: V(rnd(2.6), Math.random() * 3, rnd(2.6)), size: .035 + Math.random() * .045, life: .6 + Math.random() * .3, color: i % 3 ? col : 0xf2ead8, k: 1, pic: CHIP + (i & 1), grav: 9, drag: 1.6, spin: rnd(10), fade: 5, bounce: true });
    this.add({ pos: p, vel: V(0, .4, 0), size: .22, grow: .6, life: .35, color: 0xe8dcc8, k: .35, pic: 1 });
  }
  /** dir: where the barrel points. size about .13 seen through your own eyes, .3 on others */
  muzzle(p, size = .28, dir) {
    const s = size * (.85 + Math.random() * .4), quiet = size < .1;
    if (!quiet) {
      this.add({ pos: p, size: s * 1.8, life: .045, color: 0xffb060, k: 5, pic: FLASH + (Math.random() * 4 | 0), add: 1, fade: 9 }); this.add({ pos: p, size: s * 4, life: .07, color: 0xff9440, k: 2, pic: GLOW, add: 1 });
      if (dir) { this.add({ pos: p.clone().addScaledVector(dir, s * 1.1), size: s * .9, life: .04, color: 0xffa04a, k: 5, pic: TONGUE, add: 1, along: dir.clone().multiplyScalar(s * 3), fade: 9 }); this.sparks(p, dir, 3, 7, .6); }
      this.stage?.flash(p.clone().add(V(0, .06, 0)), 26, 0xffb868, .06);
    }
    for (let i = 0; i < 2; i++) this.add({ pos: p, vel: (dir ? dir.clone().multiplyScalar(1.4 - i * .7) : V()).add(V(rnd(.15), .25, rnd(.15))), size: s * .5, grow: s * 3.4, life: .45 + Math.random() * .4, color: 0xd9d4cc, k: quiet ? .1 : .2, pic: Math.random() * 4 | 0, spin: rnd(1) });
  }
  boom(p) {
    const c = p.clone(); c.y += .3; this.stage?.flash(c.clone().add(V(0, .8, 0)), 420, 0xffa04a, .28);
    this.add({ pos: c, size: 5.5, life: .09, color: 0xffd9a0, k: 6, pic: GLOW, add: 1 }); this.add({ pos: c, size: 3.4, life: .06, color: 0xffe6b0, k: 12, pic: FLASH, add: 1 }); this.add({ pos: c, size: 1, grow: 9, life: .22, color: 0xffc890, k: 1.6, pic: RING, add: 1, fade: 1 });
    for (let i = 0; i < 16; i++) this.add({ pos: c, vel: V(rnd(6), Math.random() * 5, rnd(6)), size: .7 + Math.random() * .6, grow: 1.4, life: .22 + Math.random() * .26, color: pick([0xffb050, 0xff7a28, 0xffd080]), k: 5, pic: i & 3, add: 1, drag: 5, spin: rnd(3), fade: 1.3 });
    for (let i = 0; i < 20; i++) this.add({ pos: c, vel: V(rnd(4.5), .6 + Math.random() * 3.4, rnd(4.5)), size: .9 + Math.random() * .7, grow: 1.7, life: 1.2 + Math.random() * 1.5, color: pick([0x4a4540, 0x6b645c, 0x8a8178]), k: .62, pic: i & 3, drag: 2.6, grav: -.6, spin: rnd(.8), fade: 1.2 });
    this.sparks(c, V(0, 1, 0), 34, 12, 1.4);
    for (let i = 0; i < 14; i++) this.add({ pos: c, vel: V(rnd(7), 3 + Math.random() * 6, rnd(7)), size: .05 + Math.random() * .07, life: 1.3, color: 0x4a423a, k: 1, pic: CHIP + (i & 1), grav: 16, drag: .4, spin: rnd(16), fade: 7, bounce: true });
    const f = this.world?.floorBelow(p.x, p.y + .3, p.z, .02); if (f > p.y - 1.2) this.mark(2, V(p.x, f, p.z), V(0, 1, 0), 2.6 + Math.random() * .6);
  }
  /** one breath of a smoke cloud r metres wide */
  cloud(p, r, n = 1) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r * .72; this.add({ pos: V(p.x + Math.cos(a) * d, p.y + .7 + Math.random() * 1.7, p.z + Math.sin(a) * d), vel: V(rnd(.25), .08 + Math.random() * .12, rnd(.25)), size: 3.6 + Math.random() * 1.4, grow: .35, life: 3 + Math.random() * 1.2, color: pick([0xe8e8e4, 0xd6d8d6, 0xc8cccb]), k: .92, pic: Math.random() * 4 | 0, drag: .5, spin: rnd(.25), fade: 4 }); this.p.at(-1).c.multiplyScalar(2.1); } }
  bang(p) { this.stage?.flash(p.clone().add(V(0, .5, 0)), 700, 0xf4f8ff, .16); this.add({ pos: p, size: 7, life: .12, color: 0xf4f8ff, k: 9, pic: GLOW, add: 1 }); this.add({ pos: p, size: 2.6, life: .08, color: 0xffffff, k: 12, pic: FLASH, add: 1 }); this.sparks(p, V(0, 1, 0), 26, 9, 1.2); for (let i = 0; i < 7; i++) this.add({ pos: p, vel: V(rnd(1.4), .5 + Math.random(), rnd(1.4)), size: .5, grow: 1.1, life: 1 + Math.random() * .7, color: 0xe6e6e2, k: .4, pic: i & 3, spin: rnd(1) }); }
  ring(p, color, r = 5) { const c = V(p.x, p.y + .25, p.z); for (let i = 0; i < 44; i++) { const a = i / 44 * 6.283; this.add({ pos: c.clone().add(V(Math.cos(a) * r * .4, 0, Math.sin(a) * r * .4)), vel: V(Math.cos(a) * r * 1.5, .8 + Math.random(), Math.sin(a) * r * 1.5), size: .22, life: .5 + Math.random() * .3, color, k: 3, pic: GLOW, add: 1 }); } this.stage?.flash(c.add(V(0, 1.4, 0)), 90, color, .35); }
  /** a spent case. kind 0 rifle, 1 pistol, 2 shotgun. scale makes up for the narrower lens the held weapon is drawn with */
  casing(p, vel, kind, floor) { const m = this.shells[kind]; if (m.list.length >= 40) m.list.shift(); m.list.push({ pos: p.clone(), vel, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(3), rnd(3), Math.PI / 2)), ax: V(rnd(), rnd(), rnd()).normalize(), w: 14 + Math.random() * 18, floor: floor ?? this.world?.floorBelow(p.x, p.y, p.z, .02) ?? 0, life: 5 }); }
  number(p, v, crit, root) { let n = this.nums.find(n => n.life <= 0); if (!n) { if (this.nums.length > 24) return; const el = document.createElement('b'); root.append(el); n = { el }; this.nums.push(n); } n.p = p.clone(); n.life = .9; n.el.textContent = '-' + v; n.el.className = crit ? 'crit' : ''; n.dx = (Math.random() - .5) * 40; }
  update(dt, cam, w, h) {
    const { a, c, d, e } = this.A, put = (i, p, size, col, k, dir, rot, pic, add) => { a.setXYZW(i, p.x, p.y, p.z, size); c.setXYZW(i, col.r, col.g, col.b, k); d.setXYZW(i, dir ? dir.x : 0, dir ? dir.y : 0, dir ? dir.z : 0, rot); e.setXY(i, pic, add); };
    let n = 0; const alive = [];
    for (const q of this.p) {
      if (q.shown) q.life -= dt; q.shown = true; if (q.life <= 0) continue; alive.push(q); q.vel.y -= q.grav * dt; q.vel.multiplyScalar(Math.exp(-dt * q.drag)); q.pos.addScaledVector(q.vel, dt); q.rot += q.spin * dt; q.size = Math.max(.001, q.size + q.grow * dt);
      if (q.bounce) { q.floor ??= this.world?.floorBelow(q.pos.x, q.pos.y, q.pos.z, .02) ?? 0; if (q.pos.y < q.floor + .01 && q.vel.y < 0) { q.pos.y = q.floor + .01; q.vel.y *= -.35; q.vel.x *= .6; q.vel.z *= .6; q.spin *= .5; } }
    }
    this.p = alive; const eye = cam.position; for (const q of alive) q.far = q.add ? -1 : q.pos.distanceToSquared(eye); alive.sort((x, y) => y.far - x.far); // smoke from back to front, then fire over it
    const T = new THREE.Vector3(), tint = this.tint ||= new THREE.Color(0xffd8a0);
    for (const q of alive) { const t = q.life / q.max; if (n < this.N) put(n++, q.pos, q.size, q.c, q.k * Math.min(1, t * q.fade), q.along || (q.stretch ? T.copy(q.vel).multiplyScalar(q.stretch) : null), q.rot, q.pic, q.add); }
    this.t = this.t.filter(q => { q.at += dt * 240; const l = Math.min(5, q.len * .5), s = Math.min(q.len, q.at), f = Math.max(0, q.at - l); if (f >= q.len) return false; if (n < this.N) put(n++, H.position.copy(q.a).addScaledVector(q.d, (s + f) / 2), .035, tint, 7, T.copy(q.d).multiplyScalar(Math.max(.05, s - f)), 0, STREAK, 1); return true; });
    this.soft.geometry.instanceCount = n; for (const x of [a, c, d, e]) { x.clearUpdateRanges(); x.addUpdateRange(0, n * x.itemSize); x.needsUpdate = true; }
    for (const m of this.shells) { if (!m.list.length) { m.count = 0; continue; } m.list = m.list.filter(q => (q.life -= dt) > 0); m.list.forEach((q, i) => {
      if (!q.still) { q.vel.y -= 13 * dt; q.pos.addScaledVector(q.vel, dt); q.q.premultiply(new THREE.Quaternion().setFromAxisAngle(q.ax, q.w * dt)); if (q.pos.y < q.floor + .012 && q.vel.y < 0) { q.pos.y = q.floor + .012; if (q.vel.y > -.7) { q.still = true; q.q.setFromEuler(new THREE.Euler(0, Math.random() * 6, Math.PI / 2)); } q.vel.y *= -.38; q.vel.x *= .55; q.vel.z *= .55; q.w *= .6; } }
      H.position.copy(q.pos); H.quaternion.copy(q.q); H.scale.setScalar(Math.min(1, q.life * 3)); H.updateMatrix(); m.setMatrixAt(i, H.matrix); }); m.count = m.list.length; m.instanceMatrix.needsUpdate = true; }
    for (const n of this.nums) { if (n.life <= 0) continue; n.life -= dt; n.p.y += dt * 1.1; const v = n.p.clone().project(cam); if (n.life <= 0 || v.z > 1) { n.el.style.opacity = 0; continue; } n.el.style.opacity = Math.min(1, n.life * 3); n.el.style.transform = `translate(${(v.x + 1) * w / 2 + n.dx}px,${(1 - v.y) * h / 2}px)`; }
  }
}

/* ---------- pictures, painted once at start ---------- */
let sheet, marks;
const pad = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
/** smooth noise with several octaves, 0..1 */
function cloud(n, seed) {
  const o = new Float32Array(n * n); let amp = .5, f = 4;
  for (let k = 0; k < 5; k++, amp *= .5, f *= 2) { const g = Array.from({ length: (f + 1) ** 2 }, (_, i) => { const s = Math.sin(i * 127.1 + seed * 311.7 + k * 74.7) * 43758.5; return s - Math.floor(s); });
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n * f, v = y / n * f, i = u | 0, j = v | 0, s = (u - i) ** 2 * (3 - 2 * (u - i)), t = (v - j) ** 2 * (3 - 2 * (v - j)), at = (a, b) => g[b * (f + 1) + a]; o[y * n + x] += amp * ((at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t); } }
  return o;
}
function atlas() {
  if (sheet) return sheet; const S = 128, [c, g] = pad(S * 4), img = g.createImageData(S, S);
  const cell = (i, f) => { for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const [l, a] = f((x + .5) / S * 2 - 1, (y + .5) / S * 2 - 1, y * S + x), p = (y * S + x) * 4; img.data[p] = img.data[p + 1] = img.data[p + 2] = Math.max(0, Math.min(1, l)) * 255; img.data[p + 3] = Math.max(0, Math.min(1, a)) * 255; } g.putImageData(img, i % 4 * S, (i >> 2) * S); };
  for (let i = 0; i < 4; i++) { const n = cloud(S, i + 1), m = cloud(S, i + 20); cell(SMOKE + i, (x, y, k) => { const r = Math.hypot(x, y), b = 1 - r + (n[k] - .5) * 1.5; return [.62 + (m[k] - .5) * .9 - y * .28, Math.max(0, Math.min(1, b * 1.9)) ** 1.4 * (r < .97 ? 1 : 0) * Math.min(1, (1 - r) * 6)]; }); }
  for (let i = 0; i < 4; i++) { const n = cloud(S, i + 40), k0 = 5 + i % 2, ph = i * 1.7, L = Array.from({ length: 9 }, (_, j) => .55 + .45 * Math.abs(Math.sin(j * 2.3 + i * 4.1))); cell(FLASH + i, (x, y, k) => { const r = Math.hypot(x, y), a = Math.atan2(y, x) + ph + (n[k] - .5) * .7, s = (a / 6.2832 * k0 % 1 + 1) % 1, ray = Math.abs(s - .5) * 2, len = L[((a / 6.2832 * k0 % k0 + k0) | 0) % k0], v = Math.max(0, 1 - r / (.2 + .78 * len * ray ** 2.6)) * 1.8 + Math.max(0, 1 - r * 2.6) ** 1.5; return [1, Math.min(1, v * (.65 + n[k] * .8)) * Math.min(1, (1 - r) * 5)]; }); }
  cell(GLOW, (x, y) => [1, Math.max(0, 1 - Math.hypot(x, y)) ** 2.4]); cell(STREAK, (x, y) => [1, Math.max(0, 1 - Math.abs(x) * 1.1) ** 2 * Math.min(1, (1 - Math.abs(y)) * 3)]);
  const n = cloud(S, 60); cell(TONGUE, (x, y, k) => { const t = (1 - y) / 2, w = .75 * Math.sin(Math.min(1, t * 1.15 + .08) * Math.PI) ** .8 * (1 - t * .45), v = 1 - Math.abs(x + (n[k] - .5) * .7 * t) / Math.max(.02, w); return [1, Math.max(0, v) ** 1.2 * Math.min(1, (1 - t) * 3) * (.7 + n[k] * .6) * Math.min(1, t * 12)]; });
  cell(RING, (x, y) => [1, Math.exp(-(((Math.hypot(x, y) - .84) / .07) ** 2)) * .8]);
  for (let i = 0; i < 2; i++) { const m = cloud(S, 70 + i); cell(CHIP + i, (x, y, k) => { const a = Math.atan2(y, x), r = Math.hypot(x, y), e = .55 + .16 * Math.cos(a * 3 + i * 2) + .12 * Math.cos(a * 5 + i); return [.75 + (m[k] - .5) - y * .3, (e - r) * 12]; }); }
  sheet = new THREE.CanvasTexture(c); sheet.generateMipmaps = true; sheet.anisotropy = 4; return sheet;
}
function decals() {
  if (marks) return marks; const S = 128;
  return marks = [0, 1, 2].map(k => { const [c, g] = pad(S), im = g.createImageData(S, S), n = cloud(S, 80 + k), m = cloud(S, 90 + k);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = (x + .5) / S * 2 - 1, v = (y + .5) / S * 2 - 1, i = y * S + x, a = Math.atan2(v, u), w = n[i] - .5, r = Math.hypot(u, v) + w * (k ? .5 : .28); let l, al;
      if (k === 2) { al = Math.max(0, 1 - r * 1.05) ** 1.1 * .95 * (.6 + .4 * Math.abs(Math.sin(a * 9 + w * 6))); l = .05 + m[i] * .06; }
      else { const pit = r < .27, rim = r < (k ? .62 : .42), crack = !k && Math.abs(Math.sin(a * 2.5 + 1 + w)) < .035 / Math.max(.2, r) && r < .85; l = pit ? .05 + r * .25 : rim ? (k ? .62 + (m[i] - .5) * .5 : .3 + r * .7) - v * .18 : .1; al = pit ? 1 : rim ? .92 : crack ? .7 : Math.max(0, .5 - r * .55); }
      const s = Math.max(0, Math.min(1, l)) * 255; im.data[i * 4] = s; im.data[i * 4 + 1] = s * .96; im.data[i * 4 + 2] = s * .9; im.data[i * 4 + 3] = Math.max(0, Math.min(1, al)) * Math.min(1, (1 - Math.hypot(u, v)) * 8) * 255; }
    g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; });
}
