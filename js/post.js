// Everything that happens to the picture after the scene is drawn: contact shading, sun shafts, the gun in your
// hands, glow, colour and edge smoothing.
import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, SMAAPreset, Effect, Pass } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';

export const QUALITY = {
  low: { name: 'Low', scale: .8, cap: 1, msaa: 0, ao: null, shafts: false, mirror: false, dyn: 512 },
  medium: { name: 'Medium', scale: 1, cap: 1, msaa: 0, ao: 'Performance', shafts: true, mirror: true, dyn: 1024 },
  high: { name: 'High', scale: 1, cap: 1.5, msaa: 4, ao: 'Medium', shafts: true, mirror: true, dyn: 2048 },
  ultra: { name: 'Ultra', scale: 1, cap: 2, msaa: 4, ao: 'High', shafts: true, mirror: true, dyn: 2048 },
};
const FS = 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }';

/** light hanging in the dusty air wherever the sun gets in, found by walking each view ray through the shadow map */
class Shafts extends Pass {
  constructor() {
    super('Shafts'); this.needsDepthTexture = true; this.half = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); this.soft = this.half.clone(); this.stage = null; this.cam = null;
    const u = this.u = { depth: { value: null }, shadow: { value: null }, SM: { value: new THREE.Matrix4() }, inv: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, sunDir: { value: new THREE.Vector3() }, color: { value: new THREE.Color() }, k: { value: .02 }, frame: { value: 0 } };
    this.march = new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: FS, fragmentShader: `
      #include <packing>
      uniform sampler2D depth, shadow; uniform mat4 SM, inv; uniform vec3 eye, sunDir, color; uniform float k, frame; varying vec2 vUv;
      void main() {
        vec4 q = inv * vec4(vec3(vUv, texture2D(depth, vUv).x) * 2. - 1., 1.); vec3 p = q.xyz / q.w, d = p - eye; float len = min(length(d), 60.); d = normalize(d);
        float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + frame * .618), a = 0.;
        for (int i = 0; i < 28; i++) { float s = (float(i) + j) / 28.; vec3 w = eye + d * len * s; vec4 c = SM * vec4(w, 1.); vec3 e = c.xyz / c.w; if (e.z < 1.) a += step(e.z - .001, unpackRGBAToDepth(texture2D(shadow, e.xy))) * exp(-max(w.y, 0.) * .06); }
        float g = max(dot(d, sunDir), 0.), ph = .35 + 2.6 * pow(g, 6.); gl_FragColor = vec4(color * a / 28. * len * k * ph, 1.);
      }` });
    this.blur = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, px: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, vertexShader: FS, fragmentShader: 'uniform sampler2D t; uniform vec2 px; varying vec2 vUv; void main(){ vec3 c = vec3(0.); for (int x = -2; x < 3; x++) for (int y = -2; y < 3; y++) c += texture2D(t, vUv + vec2(x, y) * px).rgb; gl_FragColor = vec4(c / 25., 1.); }' });
    this.mix = new THREE.ShaderMaterial({ uniforms: { a: { value: null }, b: { value: null } }, depthTest: false, depthWrite: false, vertexShader: FS, fragmentShader: 'uniform sampler2D a, b; varying vec2 vUv; void main(){ gl_FragColor = texture2D(a, vUv) + vec4(texture2D(b, vUv).rgb, 0.); }' });
  }
  setDepthTexture(t) { this.u.depth.value = t; }
  setSize(w, h) { for (const r of [this.half, this.soft]) r.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); this.blur.uniforms.px.value.set(2 / w, 2 / h); }
  render(R, input, output) {
    const s = this.stage, u = this.u, c = this.cam; if (s?.sun.shadow.map && s.look.shaftK) {
      u.shadow.value = s.sun.shadow.map.texture; u.SM.value = s.sun.shadow.matrix; u.inv.value.copy(c.matrixWorld).multiply(c.projectionMatrixInverse); u.eye.value.setFromMatrixPosition(c.matrixWorld); u.sunDir.value.copy(s.dir); u.color.value.setRGB(...s.look.shaft); u.k.value = s.look.shaftK; u.frame.value = (u.frame.value + 1) % 64;
      this.fullscreenMaterial = this.march; R.setRenderTarget(this.half); R.render(this.scene, this.camera);
      this.fullscreenMaterial = this.blur; this.blur.uniforms.t.value = this.half.texture; R.setRenderTarget(this.soft); R.render(this.scene, this.camera);
    }
    this.fullscreenMaterial = this.mix; this.mix.uniforms.a.value = input.texture; this.mix.uniforms.b.value = this.soft.texture; R.setRenderTarget(this.renderToScreen ? null : output); R.render(this.scene, this.camera);
  }
}
/** the weapon is drawn last with its own lens, so it never pokes into walls */
class Hands extends Pass {
  constructor() { super('Hands', new THREE.Scene(), new THREE.Camera()); this.needsSwap = false; this.world = null; this.lens = null; }
  render(R, input) { if (!this.world || !this.lens) return; const b = this.world.background, f = this.world.fog; this.world.background = null; this.world.fog = null; R.setRenderTarget(input); R.clearDepth(); const a = R.autoClear; R.autoClear = false; R.render(this.world, this.lens); R.autoClear = a; this.world.background = b; this.world.fog = f; }
}
class Grade extends Effect {
  constructor() {
    super('Grade', `uniform float exposure, hurt, seed; uniform vec3 lift, gain;
      vec3 agx(vec3 c) {
        const mat3 a = mat3(.842479062253094, .0423282422610123, .0423756549057051, .0784335999999992, .878468636469772, .0784336, .0792237451477643, .0791661274605434, .879142973793104);
        c = clamp((log2(max(a * c, 1e-10)) + 12.47393) / 16.5, 0., 1.); vec3 x2 = c * c, x4 = x2 * x2;
        c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + .4298 * x2 + .1191 * c - .00232;
        float l = dot(c, vec3(.2126, .7152, .0722)); c = pow(max(c, 0.), vec3(1.3)); c = l + (c - l) * 1.2;
        const mat3 b = mat3(1.19687900512017, -.0528968517574562, -.0529716355144438, -.0980208811401368, 1.15190312990417, -.0980434501171241, -.0990297440797205, -.0989611768448433, 1.15107367264116);
        return pow(max(b * c, 0.), vec3(2.2));
      }
      void mainImage(const in vec4 i, const in vec2 uv, out vec4 o) {
        vec2 q = uv - .5; float v = dot(q, q); vec3 c = i.rgb * exposure * (1. - v * .55);
        c = agx(c); c = pow(max(c * gain + lift * (1. - c), 0.), vec3(1.)); c = mix(c, vec3(.55, .02, .01), hurt * smoothstep(.12, .5, v));
        c += (fract(sin(dot(uv * 917. + seed, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .05 * sqrt(max(c, 0.) * .05 + .0002); o = vec4(max(c, 0.), i.a);
      }`, { uniforms: new Map([['exposure', new THREE.Uniform(1)], ['hurt', new THREE.Uniform(0)], ['seed', new THREE.Uniform(0)], ['lift', new THREE.Uniform(new THREE.Vector3(.004, .006, .01))], ['gain', new THREE.Uniform(new THREE.Vector3(1.02, 1, .97))]]) });
  }
  update(r, i, dt) { this.uniforms.get('seed').value = (this.uniforms.get('seed').value + dt) % 7; }
}

export class Post {
  constructor(R, q) { this.R = R; this.eye = .6; this.fit = 1; this.build(q); }
  build(name) {
    this.composer?.dispose(); this.name = name; const q = this.q = QUALITY[name], R = this.R, S = new THREE.Scene(), C = new THREE.PerspectiveCamera();
    const c = this.composer = new EffectComposer(R, { frameBufferType: THREE.HalfFloatType, multisampling: q.msaa, stencilBuffer: false });
    c.addPass(this.main = new RenderPass(S, C));
    this.ao = null; if (q.ao) { this.ao = new N8AOPostPass(S, C, 4, 4); this.ao.setQualityMode(q.ao); Object.assign(this.ao.configuration, { aoRadius: .9, distanceFalloff: .6, intensity: 2.2, gammaCorrection: false, halfRes: name !== 'ultra' }); c.addPass(this.ao); }
    this.shafts = null; if (q.shafts) c.addPass(this.shafts = new Shafts());
    c.addPass(this.hands = new Hands());
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.6, luminanceSmoothing: 1.2, intensity: .55, radius: .72 }); this.grade = new Grade();
    c.addPass(new EffectPass(C, this.bloom, this.grade)); c.addPass(new EffectPass(C, new SMAAEffect({ preset: name === 'low' ? SMAAPreset.LOW : SMAAPreset.HIGH })));
    if (this.w) this.size(this.w, this.h);
  }
  size(w, h) { this.w = w; this.h = h; this.R.setPixelRatio(Math.min(devicePixelRatio * this.q.scale, this.q.cap) * this.fit); this.composer.setSize(w, h, false); }
  /** stage null draws a plain scene, such as the menu */
  render(scene, cam, { stage = null, lens = null, dt = .016, exposure = 1, hurt = 0 } = {}) {
    const c = this.composer; c.setMainScene(scene); c.setMainCamera(cam); this.hands.world = lens ? scene : null; this.hands.lens = lens; if (this.shafts) { this.shafts.stage = stage; this.shafts.cam = cam; this.shafts.enabled = !!stage?.look.shaftK; }
    if (this.ao) this.ao.enabled = true;
    let want = exposure; if (stage) want = stage.look.exposure * Math.min(1.9, Math.max(.7, (2.4 / Math.max(.2, stage.level(cam.position))) ** .32)); if (this.fresh) { this.eye = want; this.fresh = false; } this.eye += (want - this.eye) * Math.min(1, dt * 2.2);
    this.grade.uniforms.get('exposure').value = stage ? this.eye : exposure; this.grade.uniforms.get('hurt').value = hurt; c.render(dt);
  }
}
