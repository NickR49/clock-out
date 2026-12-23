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
  mir: { value: null }, mirM: { value: new THREE.Matrix4() }, mirY: { value: -999 }, wet: { value: 0 },
};

const PARS = `
  uniform mediump sampler3D shR, shG, shB; uniform vec3 shLo, shInv; uniform float shK, envK, lmK, time, indoor;
  uniform sampler2D lm; uniform sampler2D mir; uniform mat4 mirM; uniform float mirY, wet;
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
  m.defines = { ...m.defines, ...(kind === 'baked' ? { BAKED: 1 } : {}), ...(opt.floor ? { FLOOR: 1 } : {}) };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;\n#ifdef BAKED\nattribute vec2 lmuv; varying vec2 vLm;\n#endif')
      .replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef BAKED
          vColor.rgb = pow(color.rgb, vec3(2.2)); vLm = lmuv;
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
      .replace('#include <common>', '#include <common>\n#ifdef BAKED\nvarying vec2 vLm;\n#endif')
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + PARS)
      .replace('#include <normal_fragment_maps>', `float puddle = 0.;
        #ifdef FLOOR
          float pn = noise2(vWorld.xz * .21 + 7.) * .62 + noise2(vWorld.xz * .83) * .28 + noise2(vWorld.xz * 3.1) * .1;
          roughnessFactor *= .74; puddle = abs(vWorld.y - mirY) < .06 ? smoothstep(.57, .63, pn) * wet : 0.; float damp = abs(vWorld.y - mirY) < .06 ? smoothstep(.45, .6, pn) * wet : 0.;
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
  m.customProgramCacheKey = () => 'lit' + kind + (opt.floor ? 'f' : '') + (opt.key || '');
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
