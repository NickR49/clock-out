// The crews: sculpted by art/people.py, posed here. Arms reach for whatever the weapon says they should hold.
import * as THREE from 'three';
import { TEAMS } from './data.js';
import { makeGun } from './guns.js';
import { lit, unpackFile, stream, spreadOut, texSet } from './pbr.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;
export const LOOKS = 5;
let data = null, weave = null; const geos = {}, mats = {};
export async function loadPeople() { if (!data) { data = await unpackFile('models/people.bin.gz'); weave = (await texSet('cloth')).normalMap; } }

function geometry(name) {
  if (geos[name]) return geos[name]; const g = data.head.meshes[name], b = data.bytes, o = new THREE.BufferGeometry(), at = (n, a, d, k) => o.setAttribute(n, new THREE.BufferAttribute(a, d, k));
  at('position', spreadOut(stream(b, g.pos), g.lo, g.hi), 3); at('normal', new Int8Array(stream(b, g.nor).buffer), 3, true); at('color', stream(b, g.col), 4, true); at('surf', stream(b, g.surf), 4, true);
  if (g.joint) { at('skinIndex', stream(b, g.joint), 4); at('skinWeight', stream(b, g.weight), 4, true); }
  o.setIndex(new THREE.BufferAttribute(stream(b, g.idx), 1)); o.computeBoundingSphere(); return geos[name] = o;
}
/** painted material whose marked parts take the team colour */
export function painted(team) {
  if (mats[team]) return mats[team]; const m = new THREE.MeshStandardMaterial({ vertexColors: true }), c = new THREE.Color(TEAMS[team].color).multiplyScalar(.62);
  m.userData.u = { team: { value: c }, weave: { value: weave } }; return mats[team] = lit(m, 'live', { paint: true });
}
export function hand(name, team) { const m = new THREE.Mesh(geometry(name), painted(team)); m.userData.wrist = V(...data.head.meshes[name].wrist || [0, 0, 0]); return m; }

/** where the hands sit on a weapon, in its own space */
export function grips(u) {
  const R = { at: V(0, u.gripY ?? -.055, .008), turn: new THREE.Euler(-(u.lean ?? .25), 0, 0), mesh: 'handR' };
  if (u.melee) return [{ at: V(0, 0, .06), turn: new THREE.Euler(Math.PI / 2, 0, 0), mesh: 'handR' }, null];
  if (u.pistol) return [R, { at: V(0, R.at.y - .012, .001), turn: R.turn, mesh: 'handP' }];
  if (u.upright) return [R, { at: V(0, u.hold.y - .035, u.hold.z), turn: new THREE.Euler(0, 0, 0), mesh: 'handP' }];
  return [R, { at: V(0, u.hold.y + .027, u.hold.z), turn: new THREE.Euler(0, 0, 0), mesh: 'handL' }];
}
const pool = { a: V(0, 0, 0), b: V(0, 0, 0), c: V(0, 0, 0), d: V(0, 0, 0), q: Q(), r: Q(), m: new THREE.Matrix4() };

export class Body {
  constructor(team, style = 0) {
    this.team = team; this.root = new THREE.Group(); const B = data.head.bones, names = Object.keys(B), b = this.bones = {}, rest = this.rest = {};
    for (const n of names) { b[n] = new THREE.Bone(); rest[n] = V(...B[n].at); b[n].position.copy(rest[n]); if (B[n].parent) { b[B[n].parent].add(b[n]); b[n].position.sub(rest[B[n].parent]); } }
    this.dir = Object.fromEntries(names.map(n => [n, V(...B[n].to).sub(rest[n]).normalize()])); this.hipsAt = b.hips.position.clone();
    this.root.add(b.hips); this.root.updateMatrixWorld(true); const skin = this.skin = new THREE.SkinnedMesh(geometry('crew' + style % LOOKS), painted(team));
    this.root.add(skin); skin.bind(new THREE.Skeleton(names.map(n => b[n])), new THREE.Matrix4()); skin.castShadow = skin.receiveShadow = true; skin.frustumCulled = false;
    this.grip = new THREE.Group(); this.root.add(this.grip); this.len = [rest.foreR.distanceTo(rest.armR), V(...B.foreR.to).distanceTo(rest.foreR)];
    this.phase = 0; this.fall = 0; this.idle = Math.random() * 9;
  }
  /** puts a weapon in the character's hands */
  hold(build) {
    const key = JSON.stringify(build); if (key === this.key) return; this.key = key; this.grip.clear();
    const G = this.gun = makeGun(build, this.team), u = G.userData, S = 1.12; G.scale.setScalar(S); this.at = u.pistol ? V(.035, 1.47, -.52) : u.melee ? V(.27, 1.3, -.34) : V(.1, 1.43, -.33 + (u.stock ? (.3 - u.stock) * .6 : 0));
    this.hands = grips(u).map(h => { if (!h) return null; const m = hand(h.mesh + '_far', this.team); m.position.copy(h.at); m.rotation.copy(h.turn); m.castShadow = true; G.add(m); return m; }); this.grip.add(G); G.position.copy(this.at);
    G.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  }
  /** bends an arm so the wrist meets the hand */
  reach(side, target, pole) {
    const p = pool, up = this.bones['arm' + side], fo = this.bones['fore' + side], [l1, l2] = this.len, s = up.getWorldPosition(p.a), d = p.b.copy(target).sub(s), L = clamp(d.length(), .12, (l1 + l2) * .999); d.normalize();
    const k = (l1 * l1 + L * L - l2 * l2) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), n = p.c.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(), e = p.d.copy(s).addScaledVector(d, k).addScaledVector(n, h);
    const aim = (bone, name, from, to) => { bone.parent.getWorldQuaternion(p.r).invert(); const v = to.clone().sub(from).normalize().applyQuaternion(p.r); bone.quaternion.setFromUnitVectors(this.dir[name], v); bone.updateMatrixWorld(true); };
    aim(up, 'arm' + side, s.clone(), e); aim(fo, 'fore' + side, e.clone(), s.addScaledVector(d, L));
  }
  /** m: {f forward speed, s strafe, pitch, ground, crouch, dead, swing} */
  pose(dt, m) {
    const b = this.bones, sp = Math.hypot(m.f, m.s), run = Math.min(1, sp / 5), dir = m.f < -.5 ? -1 : 1, e = k => Math.min(1, dt * k); this.phase += dt * (sp * 1.72) * dir; this.idle += dt;
    this.run = lerp(this.run ?? 0, run, e(12)); const r = this.run, cr = this.cr = lerp(this.cr || 0, m.crouch ? 1 : 0, e(12)), air = this.air = lerp(this.air || 0, m.ground ? 0 : 1, e(10)), P = this.phase, u = this.gun?.userData || {}, long = !u.pistol && !u.melee, breath = Math.sin(this.idle * 1.7) * .012;
    this.fall = m.dead ? Math.min(1, this.fall + dt * 1.9) : 0; const f = this.fall, drop = f * f * (3 - 2 * f);
    const twist = clamp(Math.atan2(m.s * dir, Math.abs(m.f) + .6) * -.55, -.7, .7) * r; this.tw = lerp(this.tw || 0, twist, e(10));
    b.hips.position.copy(this.hipsAt); b.hips.position.y += -.02 - cr * .36 - Math.abs(Math.cos(P)) * .035 * r + .02 * r + breath * .3; b.hips.rotation.set(-.1 * r * dir - cr * .12, this.tw + (long ? -.22 : -.08), Math.sin(P) * .035 * r);
    for (const [i, s] of [[0, 'R'], [1, 'L']]) {
      const p = P + i * Math.PI, sw = Math.sin(p), side = i ? -1 : 1, lift = Math.max(0, Math.cos(p)); // front swing bends the knee
      const th = (sw * .78 * r) * (1 - air) + 1.05 * cr * (i ? 1.18 : .82) + air * (i ? .95 : .35) + .1 * r * dir + (1 - r) * (i ? .16 : -.08), kn = (lift * 1.35 * r + .12) * (1 - air) + 1.75 * cr * (i ? .95 : 1) + air * (i ? 1.25 : .7);
      b['leg' + s].rotation.set(th, 0, side * (.07 + .08 * cr + (1 - r) * .04)); b['shin' + s].rotation.set(-kn, 0, 0); b['foot' + s].rotation.set(clamp(kn - th, -.5, .6) * (1 - r * .5) + air * -.5 + (1 - lift) * r * -.15, 0, side * -.05);
    }
    const chestTurn = (long ? -.3 : -.05) - this.tw * .8, pitch = m.dead ? 0 : m.pitch;
    b.spine.rotation.set(pitch * .28 - cr * .22 - .05 * r, chestTurn * .5 - Math.sin(P) * .05 * r, 0); b.chest.rotation.set(pitch * .3 + .02 + breath, chestTurn * .5 - Math.sin(P) * .05 * r, 0); b.head.rotation.set(pitch * .42 - .06 + cr * .2 + .1 * r, -chestTurn - b.hips.rotation.y * 1.0, long ? -.09 : 0, 'YXZ');
    if (m.dead) { b.spine.rotation.x += drop * .25; b.chest.rotation.z += drop * .15; b.head.rotation.x += drop * .5; b.head.rotation.z = drop * .5; b.legR.rotation.x = lerp(b.legR.rotation.x, .55, drop); b.shinR.rotation.x = lerp(b.shinR.rotation.x, -1.1, drop); b.legL.rotation.x = lerp(b.legL.rotation.x, .1, drop); b.shinL.rotation.x = lerp(b.shinL.rotation.x, -.25, drop); b.legR.rotation.z += drop * .3; b.legL.rotation.z -= drop * .25; }
    this.root.rotation.order = 'YXZ'; this.root.rotation.x = drop * 1.52; b.hips.position.y = lerp(b.hips.position.y, .82, drop); if (m.dead) b.hips.position.z = -drop * .02;
    // weapon follows the shoulders, tilted by the aim
    const g = this.grip, base = 1.42; this.kick = (this.kick || 0) * Math.exp(-dt * 12); const drawn = b.hips.position.y - this.hipsAt.y; g.position.set(0, base + drawn, 0); g.rotation.set(pitch + Math.sin(P * 2) * .018 * r + breath, 0, Math.sin(P) * .02 * r);
    if (this.gun) { this.gun.position.set(this.at.x, this.at.y - base + Math.abs(Math.sin(P)) * .012 * r, this.at.z + this.kick); this.gun.rotation.set(0, 0, long ? .06 : 0); if (u.melee) { const s = Math.sin(Math.min(1, m.swing || 0) * Math.PI); this.gun.rotation.set(1.0 - s * 1.9, s * .5, 0); } this.gun.visible = true; }
    this.root.updateMatrixWorld(true); const inv = pool.m.copy(this.root.matrixWorld);
    if (!this.hands) return; const wq = this.root.getWorldQuaternion(pool.q).clone();
    if (m.dead) { this.gun.position.y -= drop * .35; this.gun.position.x += drop * .4; this.gun.rotation.z = drop * 1.3; }
    this.root.updateMatrixWorld(true);
    [['R', V(.75, -1, .35)], ['L', V(-.55, -1, .1)]].forEach(([s, pole], i) => {
      const h = this.hands[i]; pole.applyQuaternion(wq); let t; if (h) t = h.localToWorld(h.userData.wrist.clone()); else { t = V(-.34 + Math.sin(P) * .02, 1.02 + drawn, -.05 - Math.sin(P) * .16 * r).applyMatrix4(inv); }
      if (m.dead && i) t.lerp(V(-.62, 1.25, .12).applyMatrix4(inv), drop); this.reach(s, t, pole);
    });
    if (!this.hands[1]) { this.spare ||= (() => { const h = hand('handP_far', this.team); h.castShadow = true; this.bones.foreL.add(h); h.position.copy(V(...data.head.bones.foreL.to).sub(this.rest.foreL)).addScaledVector(this.dir.foreL, .1); h.quaternion.setFromUnitVectors(V(0, 0, -1), this.dir.foreL); return h; })(); } if (this.spare) this.spare.visible = !this.hands[1];
  }
}

/** first person arms around the current weapon */
export function viewArms(gun, body) {
  const u = gun.userData, g = new THREE.Group(), [R, L] = grips(u);
  for (const [h, el, arm] of [[R, u.pistol ? V(.42, -.56, .3) : V(.17, -.34, .42), 'armR'], [L, u.pistol ? V(-.46, -.56, .26) : V(-.27, -.36, .24), 'armL']]) {
    if (!h) continue; const m = hand(h.mesh, body.team); m.position.copy(h.at); m.rotation.copy(h.turn); m.updateMatrix(); g.add(m);
    const w = m.userData.wrist.clone().applyMatrix4(m.matrix), a = hand(arm, body.team); a.position.copy(w); a.quaternion.setFromUnitVectors(V(0, 0, 1), el.clone().sub(w).normalize()); if (u.pistol) a.scale.set(.92, .92, .68); g.add(a);
  }
  return g;
}

/** a hand and forearm for throwing with. Whatever is held goes at the origin */
export function throwArm(team) {
  const g = new THREE.Group(), m = hand('handR', team), a = hand('armR', team); m.rotation.set(-.35, .25, 0); m.updateMatrix(); g.add(m); const w = m.userData.wrist.clone().applyMatrix4(m.matrix); a.position.copy(w); a.quaternion.setFromUnitVectors(V(0, 0, 1), V(.16, -.36, .4).sub(w).normalize()); g.add(a); return g;
}
