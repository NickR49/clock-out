// Hand-painted look: brushy canvas textures, soft-stepped toon shading and a warm rim light.
import * as THREE from 'three';

export function rng(seed) { let s = seed >>> 0; return () => ((s = Math.imul(s ^ s >>> 15, 1 | s), s ^= s + Math.imul(s ^ s >>> 7, 61 | s), (s ^ s >>> 14) >>> 0) / 4294967296); }
const css = (c, k = 1) => { const r = new THREE.Color(c); r.convertLinearToSRGB(); return `rgb(${[r.r, r.g, r.b].map(v => Math.max(0, Math.min(255, v * 255 * k)) | 0)})`; };
export function canvas(n, draw, seed = 7) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  draw(c.getContext('2d'), n, rng(seed)); return c;
}
function tex(c, repeat = true) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
/** Broad, visible brush strokes around one colour. */
function strokes(g, n, R, base, amount = 260, spread = .16, len = 90) {
  g.fillStyle = css(base); g.fillRect(0, 0, n, n);
  for (let i = 0; i < amount; i++) {
    const k = 1 + (R() - .5) * 2 * spread, x = R() * n, y = R() * n, a = (R() - .5) * .9 + (R() < .5 ? 0 : Math.PI / 2), l = len * (.4 + R());
    g.strokeStyle = css(base, k); g.globalAlpha = .22; g.lineWidth = 8 + R() * 26; g.lineCap = 'round';
    for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) {
      if (x + ox < -160 || x + ox > n + 160 || y + oy < -160 || y + oy > n + 160) continue;
      g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke();
    }
  }
  g.globalAlpha = 1;
}
const line = (g, x0, y0, x1, y1, col, w, a = 1) => { g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.globalAlpha = 1; };

const ART = {
  plain: (g, n, R, c) => strokes(g, n, R, c),
  brick(g, n, R, c) {
    strokes(g, n, R, c, 120, .12);
    const rows = 12, h = n / rows, w = n / 5;
    for (let r = 0; r < rows; r++) for (let i = -1; i < 6; i++) {
      const x = i * w + (r % 2 ? w / 2 : 0), k = .8 + ((r * 7 + ((i + 5) % 5) * 13) % 9) / 22;
      g.fillStyle = css(c, k); g.globalAlpha = .8; g.fillRect(x + 3, r * h + 3, w - 6, h - 6);
      g.fillStyle = '#fff'; g.globalAlpha = .09; g.fillRect(x + 3, r * h + 3, w - 6, 5);
    } g.globalAlpha = 1;
  },
  panel(g, n, R, c) {
    strokes(g, n, R, c, 220, .1);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const s = n / 2, x = i * s, y = j * s;
      g.strokeStyle = '#000'; g.globalAlpha = .4; g.lineWidth = 6; g.strokeRect(x, y, s, s);
      g.strokeStyle = '#fff'; g.globalAlpha = .2; g.lineWidth = 4; g.strokeRect(x + 7, y + 7, s - 14, s - 14);
      g.fillStyle = '#000'; g.globalAlpha = .4;
      for (const [a, b] of [[24, 24], [s - 24, 24], [24, s - 24], [s - 24, s - 24]]) { g.beginPath(); g.arc(x + a, y + b, 6, 0, 7); g.fill(); }
    } g.globalAlpha = 1;
  },
  slab(g, n, R, c) {
    strokes(g, n, R, c, 300, .12);
    line(g, 0, 2, n, 2, '#000', 5, .35); line(g, 2, 0, 2, n, '#000', 5, .35);
    line(g, 0, 8, n, 8, '#fff', 3, .13);
    for (let i = 0; i < 4; i++) { let x = R() * n, y = R() * n; for (let k = 0; k < 5; k++) { const a = x + (R() - .5) * 70, b = y + R() * 45; line(g, x, y, a, b, '#000', 2, .2); x = a; y = b; } }
  },
  tile(g, n, R, c) {
    strokes(g, n, R, c, 160, .07); const k = 8, s = n / k;
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { g.globalAlpha = R() * .13; g.fillStyle = R() < .5 ? '#000' : '#fff'; g.fillRect(i * s, j * s, s, s); }
    for (let i = 0; i < k; i++) { line(g, i * s, 0, i * s, n, '#000', 4, .28); line(g, 0, i * s, n, i * s, '#000', 4, .28); }
  },
  subway(g, n, R, c) {
    strokes(g, n, R, c, 160, .06); const rows = 12, h = n / rows, w = n / 6;
    for (let r = 0; r < rows; r++) { line(g, 0, r * h, n, r * h, '#3a4a4a', 4, .4); for (let i = 0; i < 7; i++) { const x = i * w + (r % 2) * w / 2; line(g, x, r * h, x, r * h + h, '#3a4a4a', 4, .4); g.fillStyle = '#fff'; g.globalAlpha = .3; g.fillRect(x + 6, r * h + 6, w * .5, 4); g.globalAlpha = 1; } }
  },
  corrugated(g, n, R, c) {
    strokes(g, n, R, c, 200, .14);
    for (let i = 0; i < 16; i++) { const x = i * n / 16; g.fillStyle = '#000'; g.globalAlpha = .28; g.fillRect(x, 0, 11, n); g.fillStyle = '#fff'; g.globalAlpha = .13; g.fillRect(x + 15, 0, 7, n); } g.globalAlpha = 1;
  },
  planks(g, n, R, c) {
    for (let i = 0; i < 4; i++) { g.save(); g.beginPath(); g.rect(i * n / 4, 0, n / 4, n); g.clip(); strokes(g, n, R, new THREE.Color(c).multiplyScalar(.85 + R() * .3), 60, .14, 220); g.restore(); line(g, i * n / 4, 0, i * n / 4, n, '#000', 6, .5); }
  },
  crate(g, n, R, c) {
    ART.planks(g, n, R, c); const b = 58;
    g.fillStyle = css(c, 1.18); for (const r of [[0, 0, n, b], [0, n - b, n, b], [0, 0, b, n], [n - b, 0, b, n]]) g.fillRect(...r);
    g.save(); g.beginPath(); g.rect(b, b, n - 2 * b, n - 2 * b); g.clip(); line(g, b, n - b, n - b, b, css(c, 1.12), 62); line(g, b - 26, n - b - 26, n - b - 26, b - 26, '#000', 5, .35); g.restore();
    g.strokeStyle = '#000'; g.globalAlpha = .45; g.lineWidth = 6; g.strokeRect(b, b, n - 2 * b, n - 2 * b); g.strokeRect(2, 2, n - 4, n - 4); g.globalAlpha = 1;
  },
  hazard(g, n, R) {
    g.fillStyle = '#e8ad2c'; g.fillRect(0, 0, n, n); g.fillStyle = '#2b2723';
    for (let i = -2; i < 6; i++) { const x = i * n / 3; g.beginPath(); g.moveTo(x, n); g.lineTo(x + n / 6, n); g.lineTo(x + n / 6 + n, 0); g.lineTo(x + n, 0); g.fill(); }
    for (let i = 0; i < 90; i++) { g.globalAlpha = .16; g.fillStyle = R() < .5 ? '#fff' : '#000'; g.fillRect(R() * n, R() * n, R() * 50, 5); } g.globalAlpha = 1;
  },
  grate(g, n, R, c) { strokes(g, n, R, c, 90, .1); for (let i = 0; i < 16; i++) { line(g, i * n / 16, 0, i * n / 16, n, '#000', 9, .5); if (i % 4 === 0) line(g, 0, i * n / 16, n, i * n / 16, '#fff', 7, .2); } },
  gravel(g, n, R, c) { strokes(g, n, R, c, 100, .2); for (let i = 0; i < 700; i++) { g.globalAlpha = .5; g.fillStyle = css(c, .55 + R()); g.beginPath(); g.ellipse(R() * n, R() * n, 5 + R() * 9, 4 + R() * 7, R() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; },
};

const ramp = (() => { // soft three-step falloff, the heart of the illustrated look
  const d = new Uint8Array(64); for (let i = 0; i < 64; i++) { const x = i / 63, s = (a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }; d[i] = 255 * (.12 + .38 * s(.04, .2) + .5 * s(.42, .66)); }
  const t = new THREE.DataTexture(d, 64, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
})();
export function toon(opt, rim = .35) {
  const m = new THREE.MeshToonMaterial({ gradientMap: ramp, ...opt });
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float rimAmt = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
      outgoingLight += (diffuseColor.rgb * .6 + .25) * rimAmt * ${rim.toFixed(2)};
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'rim' + rim.toFixed(2);
  return m;
}
const cache = new Map();
/** surface('brick', 0xaa5533, metresPerTile) */
export function surface(kind, color = 0xffffff, size = 4, extra = {}) {
  const key = kind + color + size + JSON.stringify(extra);
  if (!cache.has(key)) {
    const m = toon({ map: tex(canvas(512, (g, n, R) => ART[kind](g, n, R, color), 11 + color % 97)), vertexColors: true, ...extra }, .12);
    m.userData.size = size; m.name = kind; cache.set(key, m);
  }
  return cache.get(key);
}
export function glow(color, power = 1) {
  const key = 'glow' + color + power;
  if (!cache.has(key)) { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) }); m.userData.size = 1; cache.set(key, m); }
  return cache.get(key);
}

const skinCache = new Map();
/** Weapon finishes. Returns {body, trim, wood} materials that reflect the surroundings. */
export function skinMats(id, team, env) {
  const key = id + (id === 'team' ? team : '');
  if (skinCache.has(key)) return skinCache.get(key);
  const metal = (color, r = .42, m = .75, map = null) => new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m, map, envMap: env, envMapIntensity: 1.1 });
  const art = (draw, r = .45, m = .35) => { const t = tex(canvas(256, draw, 5)); t.repeat.set(4, 4); return metal(0xffffff, r, m, t); };
  const blobs = cols => (g, n, R) => { g.fillStyle = cols[0]; g.fillRect(0, 0, n, n); for (let i = 0; i < 60; i++) { g.fillStyle = cols[1 + i % (cols.length - 1)]; const x = R() * n, y = R() * n, a = 14 + R() * 30, b = 9 + R() * 18, q = R() * 3; for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { g.beginPath(); g.ellipse(x + ox, y + oy, a, b, q, 0, 7); g.fill(); } } };
  const steel = metal(0x7a8087), dark = metal(0x3c4046, .55, .6), wood = metal(0x8a4f27, .6, .05);
  const S = {
    stock: { body: steel, trim: dark, wood },
    team: { body: metal(team ? 0x3d73ad : 0xb8432f, .4, .3), trim: dark, wood: metal(0xe6ddc8, .6, .05) },
    hazard: { body: art((g, n, R) => ART.hazard(g, n, R)), trim: dark, wood: dark },
    camo: { body: art(blobs(['#5b6338', '#38431f', '#8d8152', '#2a2c1c']), .7, .1), trim: dark, wood: metal(0x4d5430, .7, .05) },
    arctic: { body: art(blobs(['#e9eef0', '#b9c6cc', '#ffffff', '#8b9aa3']), .5, .15), trim: metal(0x6d7a82), wood: metal(0xdfe7ea, .5, .1) },
    tiger: { body: art((g, n, R) => { g.fillStyle = '#e07a1f'; g.fillRect(0, 0, n, n); g.fillStyle = '#201a16'; for (let i = 0; i < 12; i++) { const x = i * n / 12, h = n * (.4 + R() * .5), o = i % 2 ? 0 : n; g.beginPath(); g.moveTo(x, o); g.quadraticCurveTo(x + 26, n / 2, x + 8, o ? n - h : h); g.quadraticCurveTo(x + 8, n / 2, x + 16, o); g.fill(); } }), trim: dark, wood: dark },
    carbon: { body: art((g, n) => { const s = n / 16; for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { g.fillStyle = (i + j) % 2 ? '#2a2d31' : '#3f444a'; g.fillRect(i * s, j * s, s, s); } }, .25, .5), trim: metal(0xb0392b, .35, .5), wood: metal(0x1b1c1f, .4, .4) },
    gold: { body: metal(0xf2b632, .2, 1), trim: metal(0x3a2a12, .4, .6), wood: metal(0x5a2415, .35, .1) },
  };
  const r = S[id] || S.stock; r.dark = dark; r.steel = steel;
  skinCache.set(key, r); return r;
}

/** Fuse all meshes under a group into one mesh per material. */
export function bake(group, keep = () => false) {
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert(), by = new Map(), drop = [];
  group.traverse(o => {
    if (!o.isMesh || keep(o)) return;
    const key = o.material.uuid + (o.castShadow ? 1 : 0) + (o.receiveShadow ? 1 : 0);
    if (!by.has(key)) by.set(key, []); by.get(key).push(o); drop.push(o);
  });
  const out = [];
  for (const list of by.values()) {
    let n = 0; const geos = list.map(o => { const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); n += g.attributes.position.count; return g; });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3).fill(1); let i = 0;
    for (const g of geos) { const a = g.attributes; pos.set(a.position.array, i * 3); nor.set(a.normal.array, i * 3); if (a.uv) uv.set(a.uv.array, i * 2); if (a.color) col.set(a.color.array, i * 3); i += a.position.count; }
    const G = new THREE.BufferGeometry();
    G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); G.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); G.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(G, list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; out.push(m);
  }
  for (const o of drop) o.parent.remove(o);
  out.forEach(m => group.add(m)); return group;
}
