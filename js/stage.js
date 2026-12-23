// What you see of a map: reads the packed mesh, light map and probes made by art/build_map.py and puts them on screen.
import * as THREE from 'three';
import { U, blank3, lit, texSet, loadImage, assetUrl } from './pbr.js';

/** How each place is lit while playing. sun must match the numbers the light map was baked with. */
export const LOOKS_LIKE = {
  factory: { sun: [6.6, 4.75, 2.95], dir: [.55, 1, .35], sky: 1.5, exposure: .74, wet: 1, mirror: 0, shaft: [1, .74, .46], shaftK: .014, haze: 0xc8a888, hazeK: .0022, indoor: 0, fill: 1.4, env: [[0, 3, 0], [20, 3, 0], [-20, 3, 0], [36, 2, 0], [-36, 2, 0]] },
};
const V = (...a) => new THREE.Vector3(...a);

async function unpackFile(path) {
  const res = await fetch(assetUrl(path)); if (!res.ok) throw new Error('Could not load ' + path);
  const buf = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  return { head, bytes: new Uint8Array(buf, 4 + n) };
}
/** undoes the delta and byte plane packing of art/bake.py */
function stream(bytes, [at, n, dim, size]) {
  const out = new (size === 1 ? Uint8Array : size === 2 ? Uint16Array : Uint32Array)(n * dim);
  for (let d = 0; d < dim; d++) { let v = 0; const p = at + d * n * size; for (let i = 0; i < n; i++) { let x = 0; for (let b = size - 1; b >= 0; b--) x = x * 256 + bytes[p + b * n + i]; v = size === 4 ? (v + x) >>> 0 : size === 2 ? (v + x) & 65535 : (v + x) & 255; out[i * dim + d] = v; } }
  return out;
}
const spreadOut = (q, lo, hi) => { const n = lo.length, out = new Float32Array(q.length), k = hi.map((h, i) => (h - lo[i]) / 65535); for (let i = 0; i < q.length; i++) out[i] = lo[i % n] + q[i] * k[i % n]; return out; };

export class Stage {
  constructor(id, renderer) { this.id = id; this.R = renderer; this.look = LOOKS_LIKE[id]; this.scene = new THREE.Scene(); this.meshes = []; this.trash = []; }
  async load() {
    const { scene, look } = this, [{ head, bytes }, lm] = await Promise.all([unpackFile(`maps/${this.id}.bin.gz`), loadImage(`maps/${this.id}.webp`)]);
    lm.wrapS = lm.wrapT = THREE.ClampToEdgeWrapping; lm.anisotropy = 4; this.trash.push(lm); U.lm.value = lm; U.lmK.value = head.lm * look.fill;
    this.probes(head.probes, bytes);
    U.indoor.value = look.indoor; U.wet.value = look.wet; U.mirY.value = look.mirror ?? -999;
    const names = [...new Set(head.groups.map(g => g.set))].filter(s => s !== 'glow'), tex = Object.fromEntries(await Promise.all(names.map(async s => [s, await texSet(s)])));
    const mats = {}, mat = s => mats[s] ||= s === 'glow' ? this.glow() : lit(new THREE.MeshStandardMaterial({ ...tex[s], roughness: 1, metalness: 1, vertexColors: true, normalScale: new THREE.Vector2(1.15, 1.15) }), 'baked', { floor: s === 'floor' || s === 'terrazzo' || s === 'labtile' });
    for (const g of head.groups) {
      const geo = new THREE.BufferGeometry(), at = (n, a, d, norm) => geo.setAttribute(n, new THREE.BufferAttribute(a, d, norm));
      at('position', spreadOut(stream(bytes, g.pos), g.lo, g.hi), 3); at('normal', new Int8Array(stream(bytes, g.nor).buffer), 3, true);
      at('uv', spreadOut(stream(bytes, g.uv), g.ul, g.uh), 2); at('color', stream(bytes, g.col), 4, true); at('lmuv', stream(bytes, g.lm), 2, true);
      geo.setIndex(new THREE.BufferAttribute(stream(bytes, g.idx), 1)); geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, mat(g.set)); m.castShadow = g.set !== 'glow'; m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData.set = g.set; scene.add(m); this.meshes.push(m);
    }
    this.mats = mats; this.lights(); await this.sky(); this.mirror = new Mirror(look.mirror ?? 0);
  }
  glow() {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
    m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = pow(color.rgb, vec3(2.2)) * color.a * 15.94; vColor.a = 1.;'); }; return m;
  }
  probes(p, bytes) {
    const [x, y, z] = p.dim, tx = p.vol.map(([at, n]) => { const t = new THREE.Data3DTexture(bytes.slice(at, at + n), x, y, z); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; this.trash.push(t); return t; });
    [U.shR.value, U.shG.value, U.shB.value] = tx; const inv = V(1 / (x * p.step[0]), 1 / (y * p.step[1]), 1 / (z * p.step[2]));
    U.shInv.value = inv; U.shLo.value = V(p.lo[0] - .5 * p.step[0], p.lo[1] - .5 * p.step[1], p.lo[2] - .5 * p.step[2]); U.shK.value = p.scale * this.look.fill; this.grid = { p, data: tx.map(t => t.image.data) };
  }
  /** average light around a spot, used to open or close the eye */
  level(v) {
    const { p, data } = this.grid, i = [0, 1, 2].map(k => Math.min(p.dim[k] - 1, Math.max(0, Math.round((v.getComponent(k) - p.lo[k]) / p.step[k])))), at = ((i[2] * p.dim[1] + i[1]) * p.dim[0] + i[0]) * 4;
    const [r, g, b] = data.map(d => (d[at] / 255) ** 2 * p.scale); return r * .21 + g * .72 + b * .07;
  }
  /** one light with a still shadow of the building, and a second, black one that only carries the shadows of moving things */
  lights() {
    const s = this.scene, L = this.look, mk = size => { const d = new THREE.DirectionalLight(0, 1); d.castShadow = true; d.shadow.mapSize.set(size, size); d.shadow.autoUpdate = false; d.shadow.needsUpdate = true; d.layers.enable(1); s.add(d, d.target); return d; };
    const sun = this.sun = mk(4096), dyn = this.dyn = mk(1024); this.dir = V(...L.dir).normalize();
    const top = Math.max(...L.sun, 1e-3); sun.color.setRGB(...L.sun.map(v => v / top)); sun.intensity = L.sun.some(v => v) ? top : 0;
    const c = sun.shadow.camera; Object.assign(c, { left: -47, right: 47, bottom: -36, top: 36, near: 1, far: 140 }); sun.position.copy(this.dir).multiplyScalar(70); sun.shadow.normalBias = .035; sun.shadow.bias = -.0003; sun.shadow.radius = 1.6;
    const e = dyn.shadow.camera; Object.assign(e, { left: -20, right: 20, bottom: -20, top: 20, near: 1, far: 70 }); dyn.shadow.normalBias = .02; dyn.shadow.bias = -.0006; dyn.shadow.radius = 2.2;
    this.flashes = [0, 1].map(() => { const l = new THREE.PointLight(0xffc470, 0, 11, 1.8); l.layers.enable(1); s.add(l); return l; }); this.fi = 0;
  }
  flash(p, power = 60, color = 0xffc470, life = .06) { const l = this.flashes[this.fi = (this.fi + 1) % 2]; l.position.copy(p); l.color.set(color); l.userData = { power, life, max: life }; }
  async sky() {
    const s = this.scene, L = this.look; s.fog = new THREE.FogExp2(L.haze, L.hazeK);
    if (L.sky) { const t = await loadImage('tex/sky.webp', true); t.mapping = THREE.EquirectangularReflectionMapping; s.background = t; s.backgroundIntensity = L.sky; const d = new THREE.Mesh(new THREE.CircleGeometry(5.2, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(60, 48, 32), fog: false })); d.position.copy(this.dir).multiplyScalar(260); d.lookAt(0, 0, 0); s.add(d); this.disc = d; } else s.background = new THREE.Color(L.haze).multiplyScalar(.2);
  }
  /** draws the still shadows once, then photographs the surroundings from a few spots for reflections */
  settle() {
    const { R, scene, look } = this; this.sun.shadow.needsUpdate = true;
    const cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: false }), cc = new THREE.CubeCamera(.1, 300, cube), pm = new THREE.PMREMGenerator(R), tm = R.toneMapping; R.toneMapping = THREE.NoToneMapping;
    const wet = U.mirY.value; U.mirY.value = -999; if (this.disc) this.disc.visible = false;
    this.envs = look.env.map(p => { cc.position.set(...p); cc.update(R, scene); const e = pm.fromCubemap(cube.texture); this.trash.push(e); return { p: V(...p), t: e.texture, k: 1 / Math.max(.05, this.level(V(...p))) }; });
    cube.dispose(); pm.dispose(); R.toneMapping = tm; U.mirY.value = wet; if (this.disc) this.disc.visible = true; U.envK.value = 1 / (this.level(V(...look.env[0])) || 1);
    const own = new Map(); // parts of the building use the photograph taken nearest to them
    for (const m of this.meshes) { m.castShadow = false; if (m.userData.set === 'glow') continue; const c = m.geometry.boundingSphere.center, e = this.near(c), key = m.userData.set + this.envs.indexOf(e); if (!own.has(key)) { const q = m.material.clone(); q.onBeforeCompile = m.material.onBeforeCompile; q.customProgramCacheKey = m.material.customProgramCacheKey; q.envMap = e.t; own.set(key, q); } m.material = own.get(key); }
    scene.environment = this.envs[0].t;
  }
  near(p) { let b = null, d = 1e9; for (const e of this.envs) { const q = e.p.distanceToSquared(p); if (q < d) { d = q; b = e; } } return b; }
  update(t, dt, eye) {
    U.time.value = t; const k = 40 / 1024 * 8, x = Math.round(eye.x / k) * k, z = Math.round(eye.z / k) * k; this.dyn.target.position.set(x, 0, z); const d = this.look.indoor ? V(.12, 1, .08).normalize() : this.dir; this.dyn.position.copy(this.dyn.target.position).addScaledVector(d, 40); this.dyn.shadow.needsUpdate = true;
    for (const l of this.flashes) { const u = l.userData; if (u.life > 0) { l.intensity = u.power * u.life / u.max; u.life -= dt; } else l.intensity = 0; }
    const e = this.near(eye); if (this.scene.environment !== e.t) this.scene.environment = e.t;
  }
  dispose() { U.shR.value = U.shG.value = U.shB.value = blank3; U.shK.value = 6; U.envK.value = 1; for (const m of this.meshes) m.geometry.dispose(); this.mirror?.rt.dispose(); this.sun?.shadow.map?.dispose(); this.dyn?.shadow.map?.dispose(); this.trash.forEach(t => t.dispose()); }
}

/** The scene seen upside down through a polished or wet floor. Smaller copies of it stand in for rougher ground. */
class Mirror {
  constructor(y) { this.y = y; this.rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cam = new THREE.PerspectiveCamera(); this.on = true; U.mir.value = this.rt.texture; }
  size(w, h) { this.rt.setSize(Math.max(8, w >> 1), Math.max(8, h >> 1)); }
  render(R, scene, cam) {
    const c = this.cam, y = this.y, e = cam.matrixWorld.elements; U.mirY.value = this.on && e[13] > y ? y : -999; if (U.mirY.value < -9) return;
    const pos = V(e[12], 2 * y - e[13], e[14]), fwd = V(-e[8], e[9], -e[10]), up = V(e[4], -e[5], e[6]);
    c.position.copy(pos); c.up.copy(up); c.lookAt(pos.clone().add(fwd)); c.updateMatrixWorld(); c.projectionMatrix.copy(cam.projectionMatrix);
    // tilt the near plane onto the floor so nothing below it is drawn
    const pl = new THREE.Plane(V(0, 1, 0), -y + .01).applyMatrix4(c.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), P = c.projectionMatrix.elements;
    const Q = new THREE.Vector4((Math.sign(cp.x) + P[8]) / P[0], (Math.sign(cp.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); cp.multiplyScalar(2 / cp.dot(Q)); P[2] = cp.x; P[6] = cp.y; P[10] = cp.z + 1; P[14] = cp.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    U.mirM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const m = U.mir.value; U.mir.value = null; U.mirY.value = -999; R.setRenderTarget(this.rt); R.clear(); R.render(scene, c); R.setRenderTarget(null); U.mir.value = m; U.mirY.value = y;
  }
}
