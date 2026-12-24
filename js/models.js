// Flags, pickups and grenades.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TEAMS } from './data.js';
import { toon, bake, canvas, tex, glow } from './paint.js';

const mats = {}, mat = (color, roughness = .6, metalness = 0) => mats[[color, roughness, metalness]] ||= toon({ color, roughness, metalness, vertexColors: true });
const put = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
const block = (x, y, z, w, h, d, m, r = .012, ...rot) => put(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m, x, y, z, ...rot);
const rod = (x, y, z, r, l, m, axis = 'y', n = 16) => put(new THREE.CylinderGeometry(r, r, l, n), m, x, y, z, axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0);
const lathe = (pts, m, x = 0, y = 0, z = 0, n = 28) => put(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n), m, x, y, z);
const solid = g => { bake(g); g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g; };

/** the crew banner: a cog for Rust, a bolt of lightning in a ring for Cobalt */
function banner(team) {
  return tex(canvas(512, (g, n) => {
    const c = TEAMS[team].css; g.fillStyle = c; g.fillRect(0, 0, n, n); g.fillStyle = 'rgba(0,0,0,.24)'; g.fillRect(0, 0, n, n * .1); g.fillRect(0, n * .9, n, n * .1); g.fillStyle = '#f3e6c8'; g.fillRect(0, n * .1, n, n * .022); g.fillRect(0, n * .878, n, n * .022);
    g.translate(n / 2, n / 2); g.beginPath(); if (team) g.arc(0, 0, n * .27, 0, 7); else for (let i = 0; i < 48; i++) { const a = (i + .5) / 48 * 6.2832, r = n * (i % 6 < 3 ? .29 : .225); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill();
    g.fillStyle = c; if (team) { g.beginPath(); for (const [x, y] of [[.05, -.21], [-.12, .04], [-.01, .04], [-.05, .21], [.12, -.05], [.01, -.05]]) g.lineTo(x * n, y * n); g.fill(); } else { g.beginPath(); g.arc(0, 0, n * .1, 0, 7); g.fill(); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = .06; g.fillStyle = '#000'; for (let i = 0; i < n; i += 4) { g.fillRect(i, 0, 2, n); g.fillRect(0, i, n, 2); } g.globalAlpha = 1;
  }, 5));
}
export function makeFlag(team) {
  const g = new THREE.Group(), wood = mat(0x6a4a30, .5), brass = mat(0xd8a040, .28, 1), post = new THREE.Group(); post.add(rod(0, 1.32, 0, .028, 2.6, wood), lathe([[0, .15], [.018, .12], [.05, .06], [.028, .015], [.045, 0], [.03, -.03], [0, -.03]], brass, 0, 2.63), rod(0, 2.53, 0, .036, .05, brass), rod(0, 1.72, 0, .036, .05, brass), rod(0, .05, 0, .036, .12, brass)); g.add(solid(post));
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.15, .78, 22, 8), toon({ map: banner(team), side: THREE.DoubleSide, roughness: .85, emissive: TEAMS[team].color, emissiveIntensity: .22 })); cloth.geometry.translate(.6, 0, 0); cloth.position.y = 2.12; cloth.castShadow = true; g.add(cloth); g.userData.cloth = cloth; return g;
}
export function makePack(kind) {
  const g = new THREE.Group(), steel = mat(0xb9b4aa, .3, 1), dark = mat(0x2c2a28, .5);
  if (kind === 'health') {
    const white = mat(0xe9e4d6, .38), red = mat(0xc4301f, .4); g.add(block(0, .13, 0, .52, .2, .3, white, .045), block(0, .315, 0, .52, .17, .3, white, .045), block(0, .23, 0, .5, .03, .285, dark));
    for (const s of [1, -1]) { g.add(block(0, .23, s * .152, .22, .066, .012, red, .006), block(0, .23, s * .152, .066, .22, .012, red, .006)); for (const x of [-.18, .18]) g.add(block(x, .23, s * .152, .045, .07, .02, steel, .006)); } g.add(block(0, .405, 0, .17, .055, .055, red, .006, 0, 0, 0), block(0, .405, 0, .055, .056, .17, red, .006)); g.add(put(new THREE.TorusGeometry(.07, .014, 8, 20, Math.PI), dark, 0, .4, 0));
  } else {
    const olive = mat(0x66703f, .55), lid = mat(0x4c542f, .55), brass = mat(0xe0a848, .26, 1); g.add(block(0, .19, 0, .5, .32, .28, olive, .025), block(0, .37, 0, .54, .07, .32, lid, .02)); for (const y of [.1, .27]) g.add(block(0, y, 0, .515, .022, .295, olive, .008)); for (const x of [-.262, .262]) g.add(block(x, .33, 0, .02, .1, .07, steel, .006)); g.add(put(new THREE.TorusGeometry(.075, .012, 8, 20, Math.PI), steel, 0, .4, 0));
    for (const s of [1, -1]) { g.add(block(0, .19, s * .143, .3, .11, .008, mat(0xe6b43a, .6), .003)); for (let i = 0; i < 5; i++) { const x = -.1 + i * .05; g.add(rod(x, .178, s * .15, .013, .06, brass, 'y', 12), put(new THREE.ConeGeometry(.012, .034, 12), brass, x, .225, s * .15)); } }
  }
  const out = solid(g), halo = new THREE.Mesh(new THREE.RingGeometry(.4, .46, 40), glow(kind === 'health' ? 0xff6a50 : 0xffc040, 1.6)); halo.rotation.x = -Math.PI / 2; halo.position.y = -.08; out.add(halo); return out;
}
const nadeTop = (g, y, steel) => g.add(rod(0, y, 0, .026, .05, steel), block(.02, y + .03, 0, .07, .02, .024, steel, .006), block(.062, y - .035, 0, .01, .13, .024, steel, .004, 0, 0, .12), put(new THREE.TorusGeometry(.024, .004, 6, 18), steel, -.045, y + .015, 0));
export function makeGrenade(kind = 'frag') {
  if (kind !== 'frag') {
    const g = new THREE.Group(), steel = mat(0xa8a49a, .32, 1), body = kind === 'smoke' ? mat(0x7d8a80, .5) : mat(0x33363a, .38, .7), band = kind === 'smoke' ? mat(0xe9e4d6, .5) : mat(0x3f8fd0, .45);
    g.add(lathe([[0, -.105], [.05, -.105], [.056, -.098], [.056, .066], [.05, .074], [.02, .078], [0, .078]], body), rod(0, .035, 0, .0575, .024, band, 'y', 24)); if (kind === 'stun') { const hole = mat(0x0c0d0e, .9); for (let i = 0; i < 6; i++) for (const y of [-.06, -.015]) { const a = i / 6 * 6.283 + (y > -.03 ? .52 : 0); g.add(put(new THREE.CylinderGeometry(.012, .012, .004, 12), hole, Math.cos(a) * .0565, y, Math.sin(a) * .0565, Math.PI / 2, 0, Math.PI / 2 - a, 0)); } } else g.add(rod(0, -.07, 0, .0575, .012, band, 'y', 24));
    nadeTop(g, .092, steel); return solid(g);
  }
  const g = new THREE.Group(), green = mat(0x4c5a34, .5), steel = mat(0xa8a49a, .32, 1); g.add(lathe([[0, -.1], [.045, -.096], [.07, -.075], [.08, -.03], [.08, .02], [.068, .06], [.035, .085], [0, .085]], green)); for (const y of [-.045, 0, .045]) g.add(put(new THREE.TorusGeometry(y ? .074 : .08, .006, 6, 24), green, 0, y, 0, Math.PI / 2));
  g.add(rod(0, .1, 0, .026, .05, steel), block(.02, .13, 0, .07, .02, .024, steel, .006), block(.075, .075, 0, .01, .12, .024, steel, .004, 0, 0, .22), put(new THREE.TorusGeometry(.024, .004, 6, 18), steel, -.045, .115, 0)); return solid(g);
}
