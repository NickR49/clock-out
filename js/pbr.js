// Materials. Everything is a MeshStandardMaterial with one shared patch that feeds it three kinds of light worked out
// ahead of time: a light map for the building, a grid of light probes for anything that moves, and captured
// surroundings for reflections. Sunlight and its shadows are the only light computed while playing.
import * as THREE from 'three';

export const blank3 = new THREE.Data3DTexture(new Uint8Array([90, 128, 150, 128]), 1, 1, 1); blank3.needsUpdate = true;
const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
/** values shared by every material, changed when a map loads */
export const U = {
  shR: { value: blank3 }, shG: { value: blank3 }, shB: { value: blank3 }, shLo: { value: new THREE.Vector3() }, shInv: { value: new THREE.Vector3(1, 1, 1) }, shK: { value: 6 },
  lm: { value: white }, lmK: { value: 3 }, envK: { value: 1 }, time: { value: 0 }, indoor: { value: 0 },
  mir: { value: null }, mirM: { value: new THREE.Matrix4() }, mirY: { value: -999 }, wet: { value: 0 }, gloss: { value: .74 },
};

const PARS = `
  uniform mediump sampler3D shR, shG, shB; uniform vec3 shLo, shInv; uniform float shK, envK, lmK, time, indoor;
  uniform sampler2D lm; uniform sampler2D mir; uniform mat4 mirM; uniform float mirY, wet, gloss;
  varying vec3 vWorld;
  float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
  /* irradiance arriving at a point for a given direction, from the probe grid */
  vec3 probe(vec3 p, vec3 n) {
    vec3 u = (p - shLo) * shInv; vec4 r = texture(shR, u), g = texture(shG, u), b = texture(shB, u);
    vec3 a = vec3(r.x, g.x, b.x); a *= a;
    vec3 k = vec3(dot(r.yzw * 2. - 1., n), dot(g.yzw * 2. - 1., n), dot(b.yzw * 2. - 1., n));
    return a * shK * max(1. + 2. * k, .12);
  }
  float hash2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float noise2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + 1.), f.x), f.y); }
`;
const LIGHT = `
#if defined( RE_IndirectDiffuse )
  vec3 wN = inverseTransformDirection(geometryNormal, viewMatrix), wG = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
  #ifdef BAKED
    vec3 lmT = texture2D(lm, vLm).rgb, lmE = lmT * lmT * lmK;
    float turn = clamp(lum(probe(vWorld + wG * .3, wN)) / max(lum(probe(vWorld + wG * .3, wG)), 1e-3), .35, 1.9);
    lmE *= turn * mix(1., dynShade, (.35 + .4 * indoor) * max(wG.y, 0.));
    irradiance += lmE;
  #else
    irradiance += probe(vWorld + wG * .12, wN);
    #ifdef PAINT
      irradiance *= vSurf.z; float rim = pow(1. - saturate(dot(geometryNormal, geometryViewDir)), 3.5);
      irradiance += probe(vWorld, vec3(0., 1., 0.)) * rim * (.5 + .5 * wN.y) * 1.6; // a bright outline, so figures stand out from the background
    #endif
  #endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
  vec3 rad = getIBLRadiance(geometryViewDir, geometryNormal, material.roughness) * clamp(lum(irradiance) * envK, .04, 1.35);
  #ifdef FLOOR
    if (abs(vWorld.y - mirY) < .06 && wG.y > .9) {
      vec4 q = mirM * vec4(vWorld, 1.); vec2 mu = q.xy / q.w + wN.xz * vec2(.05, .09) * (1. - puddle * .9);
      float lod = clamp(material.roughness * 8. - .3, 0., 6.);
      rad = mix(rad, textureLod(mir, clamp(mu, .002, .998), lod).rgb, step(1e-4, q.w) * smoothstep(.85, .45, material.roughness));
    }
  #endif
  radiance += rad;
#endif
`;

/** Adds the shared lighting to a MeshStandardMaterial. kind: 'baked' for the building, 'live' for anything that moves. */
export function lit(m, kind = 'live', opt = {}) {
  m.defines = { ...m.defines, ...(kind === 'baked' ? { BAKED: 1 } : {}), ...(opt.floor ? { FLOOR: 1 } : {}), ...(opt.paint ? { PAINT: 1 } : {}), ...(opt.gun ? { GUN: 1 } : {}), ...(opt.tint ? { TINT: 1 } : {}) };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, m.userData.u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;\n#ifdef BAKED\nattribute vec2 lmuv; varying vec2 vLm;\n#endif\n#if defined(PAINT) || defined(GUN)\nattribute vec4 surf; varying vec4 vSurf; varying vec3 vRest, vRestN;\n#endif')
      .replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef BAKED
          vColor.rgb = pow(color.rgb, vec3(2.2)); vLm = lmuv;
        #endif
        #ifdef TINT
          vColor.rgb = pow(color.rgb, vec3(2.2));
        #endif
        #if defined(PAINT) || defined(GUN)
          vColor.rgb = pow(color.rgb, vec3(2.2)); vSurf = surf; vRest = position; vRestN = normal;
        #endif`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        { vec4 wq = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          wq = instanceMatrix * wq;
        #endif
        vWorld = (modelMatrix * wq).xyz; }`);
    let begin = THREE.ShaderChunk.lights_fragment_begin.replace(/IncidentLight directLight;/, `IncidentLight directLight; float dynShade = 1.;
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
        if (receiveShadow) dynShade = getShadow(directionalShadowMap[1], directionalLightShadows[1].shadowMapSize, 1., directionalLightShadows[1].shadowBias, directionalLightShadows[1].shadowRadius, vDirectionalShadowCoord[1]);
      #endif`);
    const at = begin.indexOf('NUM_DIR_LIGHTS'), head = begin.slice(0, at), tail = begin.slice(at).replace(/\( directLight.visible && receiveShadow \)/, '( directLight.visible )').replace(/RE_Direct\(/, 'directLight.color *= dynShade; RE_Direct(');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + PARS + '#ifdef BAKED\nvarying vec2 vLm;\n#endif\n#ifdef PAINT\nvarying vec4 vSurf; varying vec3 vRest, vRestN; uniform vec3 team; uniform sampler2D weave;\n#endif\n#ifdef GUN\nvarying vec4 vSurf; varying vec3 vRest, vRestN; uniform vec3 cBody, cTrim, cWood; uniform vec2 pBody, pTrim, pWood; uniform sampler2D pattern;\n#endif')
      .replace('#include <color_fragment>', `
        #ifdef PAINT
          diffuseColor.rgb = vColor.rgb * mix(vec3(1.), team, vColor.a);
        #elif defined(GUN)
          float slot = vColor.a, gA = noise2(vRest.zy * 210. + vRest.x * 90.), gB = noise2(vRest.zy * 52. + 9. + vRest.x * 40.), gC = noise2(vec2(vRest.z * 900., vRest.y * 60.)); vec2 gRM = vSurf.xy;
          diffuseColor.rgb = vColor.rgb;
          if (slot > .9) { diffuseColor.rgb = cBody * texture2D(pattern, (abs(vRestN.y) > .8 ? vRest.zx : vRest.zy) * 5.).rgb; gRM = pBody; }
          else if (slot > .5) { diffuseColor.rgb = cTrim; gRM = pTrim; }
          else if (slot > .2) { float gr = noise2(vec2(vRest.z * 16. + gB * .8, vRest.y * 330. + gB * 5.)) * .6 + noise2(vec2(vRest.z * 40., vRest.y * 900.)) * .4; diffuseColor.rgb = cWood * (.5 + .85 * gr); gRM = pWood; }
          float wear = smoothstep(.5, .74, vSurf.w * (.32 + .42 * gB + .3 * gA)) * step(.04, gRM.y) + smoothstep(.985, 1., gC) * step(.3, gRM.y) * .5;
          diffuseColor.rgb = mix(diffuseColor.rgb * (.8 + .3 * gB), vec3(.58, .56, .53), wear * .85); gRM = mix(vec2(clamp(gRM.x + (gB - .5) * .22 + (gA - .5) * .1, .05, 1.), gRM.y), vec2(.3, 1.), wear);
        #else
          #include <color_fragment>
        #endif`)

      .replace('#include <normal_fragment_maps>', `float puddle = 0.;
        #ifdef GUN
          roughnessFactor = gRM.x; metalnessFactor = gRM.y;
        #endif
        #ifdef PAINT
          roughnessFactor = vSurf.x; metalnessFactor = vSurf.y;
          { vec3 q = vRest * 9., w = pow(abs(normalize(vRestN)), vec3(4.)); w /= w.x + w.y + w.z; // cloth grain, laid on from three sides
            vec2 t = (texture2D(weave, q.zy).xy * w.x + texture2D(weave, q.xz).xy * w.y + texture2D(weave, q.xy).xy * w.z) * 2. - 1.;
            normal = normalize(normal + (dFdx(vViewPosition) * t.x + dFdy(vViewPosition) * t.y) / max(length(dFdx(vViewPosition)), 1e-6) * .55 * vSurf.w); }
        #endif
        #ifdef FLOOR
          float pn = noise2(vWorld.xz * .21 + 7.) * .62 + noise2(vWorld.xz * .83) * .28 + noise2(vWorld.xz * 3.1) * .1;
          roughnessFactor *= gloss; puddle = abs(vWorld.y - mirY) < .06 ? smoothstep(.57, .63, pn) * wet : 0.; float damp = abs(vWorld.y - mirY) < .06 ? smoothstep(.45, .6, pn) * wet : 0.;
          diffuseColor.rgb *= 1. - .5 * damp; roughnessFactor = mix(mix(roughnessFactor, roughnessFactor * .62, damp), .06, puddle);
        #endif
        #include <normal_fragment_maps>
        #ifdef FLOOR
          normal = normalize(mix(normal, nonPerturbedNormal, puddle * .95));
        #endif`)
      .replace('#include <lights_fragment_begin>', head + tail)
      .replace('#include <lights_fragment_maps>', LIGHT);
    opt.patch?.(s);
  };
  m.customProgramCacheKey = () => 'lit' + kind + (opt.floor ? 'f' : '') + (opt.paint ? 'p' : '') + (opt.gun ? 'g' : '') + (opt.tint ? 't' : '') + (opt.key || '');
  return m;
}

/* ---------- texture sets ---------- */
const loader = new THREE.TextureLoader(), sets = new Map();
export const assetUrl = p => window.ASSETS?.[p] || 'assets/' + p;
export let anisotropy = 8;
function load(path, srgb) {
  return new Promise((ok, bad) => loader.load(assetUrl(path), t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = anisotropy; if (srgb) t.colorSpace = THREE.SRGBColorSpace; ok(t); }, undefined, () => bad(new Error('Could not load ' + path))));
}
/** {map, normalMap, roughnessMap, metalnessMap, aoMap} for one of the painted surfaces in assets/tex */
export function texSet(name) {
  if (!sets.has(name)) sets.set(name, Promise.all([load(`tex/${name}_c.webp`, true), load(`tex/${name}_n.webp`), load(`tex/${name}_r.webp`)]).then(([map, normalMap, r]) => ({ map, normalMap, roughnessMap: r, metalnessMap: r, aoMap: r })));
  return sets.get(name);
}
export const loadImage = load;

/** reads a file packed by art/bake.py */
export async function unpackFile(path) {
  const res = await fetch(assetUrl(path)); if (!res.ok) throw new Error('Could not load ' + path);
  const buf = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  return { head, bytes: new Uint8Array(buf, 4 + n) };
}
/** undoes the delta and byte plane packing of art/bake.py */
export function stream(bytes, [at, n, dim, size]) {
  const out = new (size === 1 ? Uint8Array : size === 2 ? Uint16Array : Uint32Array)(n * dim);
  for (let d = 0; d < dim; d++) { let v = 0; const p = at + d * n * size; for (let i = 0; i < n; i++) { let x = 0; for (let b = size - 1; b >= 0; b--) x = x * 256 + bytes[p + b * n + i]; v = size === 4 ? (v + x) >>> 0 : size === 2 ? (v + x) & 65535 : (v + x) & 255; out[i * dim + d] = v; } }
  return out;
}
export const spreadOut = (q, lo, hi) => { const n = lo.length, out = new Float32Array(q.length), k = hi.map((h, i) => (h - lo[i]) / 65535); for (let i = 0; i < q.length; i++) out[i] = lo[i % n] + q[i] * k[i % n]; return out; };
