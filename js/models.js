// Flags, pickups and grenades.
import * as THREE from 'three';
import { TEAMS } from './data.js';
import { toon, bake, glow } from './paint.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

const tones = {}; const flat = (c, rim = .5) => tones[c + '_' + rim] ||= toon({ color: c, vertexColors: true }, rim);
function capsule(a, b, r, r2, mat) { // tapered limb between two points
  const d = V().subVectors(b, a), l = d.length(), g = new THREE.Group(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, l, 14), mat); c.position.copy(a).addScaledVector(d, .5); c.quaternion.copy(q); g.add(c);
  for (const [p, k] of [[a, r], [b, r2]]) { const s = new THREE.Mesh(new THREE.SphereGeometry(k, 14, 10), mat); s.position.copy(p); g.add(s); } return g;
}
const ball = (x, y, z, rx, ry, rz, mat) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), mat); m.position.set(x, y, z); m.scale.set(rx, ry, rz); return m; };
const block = (x, y, z, w, h, d, mat, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m; };

export function makeFlag(team) {
  const g = new THREE.Group(), pole = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 2.6, 10), flat(0x5a4330)), knob = ball(0, 2.62, 0, .07, .07, .07, flat(0xe0b040)); pole.position.y = 1.3; g.add(pole, knob);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .75, 10, 4), toon({ color: TEAMS[team].color, side: THREE.DoubleSide, emissive: TEAMS[team].color, emissiveIntensity: .35 }, .3)); cloth.geometry.translate(.57, 0, 0); cloth.position.y = 2.15; g.add(cloth); g.userData.cloth = cloth; g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g;
}
export function makePack(kind) {
  const g = new THREE.Group();
  if (kind === 'health') g.add(block(0, .22, 0, .5, .36, .3, flat(0xf0ead8)), block(0, .22, -.153, .24, .08, .01, flat(0xc23b2b)), block(0, .22, -.153, .08, .24, .01, flat(0xc23b2b)), block(0, .22, .153, .24, .08, .01, flat(0xc23b2b)), block(0, .22, .153, .08, .24, .01, flat(0xc23b2b)), block(0, .44, 0, .2, .06, .06, flat(0x8a5a3a)));
  else g.add(block(0, .2, 0, .5, .34, .3, flat(0x66703f)), block(0, .39, 0, .54, .06, .34, flat(0x4c542f)), block(0, .22, -.153, .3, .1, .01, flat(0xe0b040)), block(0, .22, .153, .3, .1, .01, flat(0xe0b040)));
  bake(g); g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g;
}
export function makeGrenade() { const g = new THREE.Group(); g.add(ball(0, 0, 0, .085, .095, .085, flat(0x55613a)), block(0, .1, 0, .05, .05, .05, flat(0x8d979b)), block(.045, .07, 0, .015, .12, .03, flat(0x8d979b), 0, 0, -.3)); bake(g); g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g; }
