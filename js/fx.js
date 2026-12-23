// Tracers, puffs, sparks, bullet holes, muzzle flashes and floating numbers.
import * as THREE from 'three';
const Y = new THREE.Vector3(0, 1, 0), H = new THREE.Object3D();
export class Fx {
  constructor() {
    const N = this.N = 260, G = new THREE.IcosahedronGeometry(1, 1);
    this.puff = new THREE.InstancedMesh(G, new THREE.MeshLambertMaterial({ transparent: true, opacity: .85 }), N); this.puff.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
    this.p = Array.from({ length: N }, () => ({ life: 0 })); this.i = 0; this.puff.frustumCulled = false;
    this.hole = new THREE.InstancedMesh(new THREE.CircleGeometry(.055, 8), new THREE.MeshBasicMaterial({ color: 0x1c1815, transparent: true, opacity: .75, polygonOffset: true, polygonOffsetFactor: -2 }), 120); this.hole.frustumCulled = false; this.h = 0;
    this.tr = new THREE.InstancedMesh(new THREE.BoxGeometry(.022, .022, 1), new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false }), 60); this.tr.frustumCulled = false; this.t = Array.from({ length: 60 }, () => ({ life: 0 })); this.ti = 0;
    H.scale.setScalar(0); H.position.set(0, -99, 0); H.updateMatrix(); for (const m of [this.puff, this.hole, this.tr]) for (let i = 0; i < m.count; i++) m.setMatrixAt(i, H.matrix);
    this.flash = new THREE.Mesh(starGeo(), new THREE.MeshBasicMaterial({ color: 0xffd873, side: THREE.DoubleSide, transparent: true, depthWrite: false })); this.flashes = Array.from({ length: 8 }, () => { const m = this.flash.clone(); m.visible = false; m.life = 0; return m; }); this.fi = 0;
    this.group = new THREE.Group(); this.group.add(this.puff, this.hole, this.tr, ...this.flashes);
    this.nums = [];
  }
  spawn(x, y, z, vx, vy, vz, size, life, color, grow = 0, grav = 0) { Object.assign(this.p[this.i], { x, y, z, vx, vy, vz, size, life, max: life, grow, grav }); this.puff.setColorAt(this.i, new THREE.Color(color)); this.puff.instanceColor.needsUpdate = true; this.i = (this.i + 1) % this.N; }
  tracer(a, b, team) { const d = a.distanceTo(b); if (d < 2) return; Object.assign(this.t[this.ti], { a: a.clone(), d: new THREE.Vector3().subVectors(b, a).normalize(), len: d, at: 0, life: 1 }); this.ti = (this.ti + 1) % 60; }
  impact(p, n) { const r = () => Math.random() - .5; for (let i = 0; i < 4; i++) this.spawn(p.x, p.y, p.z, n.x * 2 + r() * 3, n.y * 2 + r() * 3 + 1, n.z * 2 + r() * 3, .03 + Math.random() * .03, .35, i ? 0xcbbd9f : 0xffd37a, -.05, 9); this.spawn(p.x + n.x * .05, p.y + n.y * .05, p.z + n.z * .05, n.x * .5, .4, n.z * .5, .07, .4, 0xd8cdb8, .25); H.position.copy(p).addScaledVector(n, .012); H.scale.setScalar(1); H.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); H.updateMatrix(); this.hole.setMatrixAt(this.h, H.matrix); this.hole.instanceMatrix.needsUpdate = true; this.h = (this.h + 1) % 120; }
  hurt(p, team) { for (let i = 0; i < 5; i++) this.spawn(p.x, p.y, p.z, (Math.random() - .5) * 4, Math.random() * 3, (Math.random() - .5) * 4, .05 + Math.random() * .04, .4, team ? 0x6ea5dc : 0xe0674f, -.08, 10); } // team coloured stuffing, no gore
  muzzle(p, size = .28) { const f = this.flashes[this.fi]; this.fi = (this.fi + 1) % 8; f.position.copy(p); f.rotation.z = Math.random() * 6; f.scale.setScalar(size * (.8 + Math.random() * .5)); f.life = .045; f.visible = true; }
  boom(p) { for (let i = 0; i < 26; i++) { const a = Math.random() * 6.3, e = Math.random(), s = 3 + Math.random() * 6; this.spawn(p.x, p.y + .2, p.z, Math.cos(a) * s * (1 - e * .5), e * 6, Math.sin(a) * s * (1 - e * .5), .18 + Math.random() * .3, .5 + Math.random() * .5, ['#fff0b0', '#ffb03a', '#f0702a', '#5a504a', '#8a7d72'][i % 5], .9, 2); } this.muzzle(p, 2.2); }
  ring(p, color, r = 5) { for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; this.spawn(p.x, p.y + .3, p.z, Math.cos(a) * r * 1.6, 1, Math.sin(a) * r * 1.6, .1, .55, color, .1); } }
  number(p, v, crit, root) { let n = this.nums.find(n => n.life <= 0); if (!n) { if (this.nums.length > 24) return; const el = document.createElement('b'); root.append(el); n = { el }; this.nums.push(n); } n.p = p.clone(); n.life = .9; n.el.textContent = '-' + v; n.el.className = crit ? 'crit' : ''; n.dx = (Math.random() - .5) * 40; }
  update(dt, cam, w, h) {
    this.p.forEach((q, i) => { if (q.life <= 0) return; q.life -= dt; q.vy -= q.grav * dt; const k = Math.exp(-dt * 2.5); q.vx *= k; q.vz *= k; if (!q.grav) q.vy *= k; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const t = Math.max(0, q.life / q.max); H.position.set(q.x, q.y, q.z); H.quaternion.identity(); H.scale.setScalar(Math.max(0, (q.size + q.grow * (1 - t)) * Math.min(1, t * 2.5))); H.updateMatrix(); this.puff.setMatrixAt(i, H.matrix); }); this.puff.instanceMatrix.needsUpdate = true;
    this.t.forEach((q, i) => { if (q.life <= 0) return; q.at += dt * 260; const l = Math.min(7, q.len); if (q.at > q.len) q.life = 0; H.position.copy(q.a).addScaledVector(q.d, Math.min(q.len - l / 2, Math.max(l / 2, q.at))); H.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), q.d); H.scale.set(1, 1, q.life > 0 ? l : 0); H.updateMatrix(); this.tr.setMatrixAt(i, H.matrix); }); this.tr.instanceMatrix.needsUpdate = true;
    for (const f of this.flashes) if (f.visible) { f.quaternion.copy(cam.quaternion); f.rotateZ(f.life * 50); if ((f.life -= dt) <= 0) f.visible = false; }
    for (const n of this.nums) { if (n.life <= 0) continue; n.life -= dt; n.p.y += dt * 1.1; const v = n.p.clone().project(cam); if (n.life <= 0 || v.z > 1) { n.el.style.opacity = 0; continue; } n.el.style.opacity = Math.min(1, n.life * 3); n.el.style.transform = `translate(${(v.x + 1) * w / 2 + n.dx}px,${(1 - v.y) * h / 2}px)`; }
  }
}
function starGeo() { const s = new THREE.Shape(); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, r = i % 2 ? .38 : 1 - (i % 4) * .12; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(r, 0); } return new THREE.ShapeGeometry(s); }
