// Guns and characters, all built from simple shapes in code.
import * as THREE from 'three';
import { GUNS, TEAMS, look } from './data.js';
import { toon, skinMats, bake, glow } from './paint.js';

let env = null; export const setEnv = e => { env = e; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ---------- guns: forward is -Z, up is +Y, the origin sits at the top of the pistol grip ---------- */
class Gun {
  constructor() { this.g = new THREE.Group(); }
  /** side profile in [forward, up] pairs, pushed out to width w with rounded edges */
  ext(pts, w, mat, x = 0, bevel = .004) {
    const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(.001, w - bevel * 2), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6 });
    g.translate(0, 0, -(w - bevel * 2) / 2); g.rotateY(Math.PI / 2); const m = new THREE.Mesh(g, mat); m.position.x = x; this.g.add(m); return m;
  }
  box(f0, f1, u0, u1, w, mat, x = 0) { return this.ext([[f0, u0], [f1, u0], [f1, u1], [f0, u1]], w, mat, x, Math.min(.004, w / 5, Math.abs(u1 - u0) / 5)); }
  rod(f0, f1, u, r, mat, x = 0, r2 = r) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, Math.abs(f1 - f0), 16), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, u, -(f0 + f1) / 2); this.g.add(m); return m; }
  side(f, u, r, w, mat, x = 0) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 20), mat); m.rotation.z = Math.PI / 2; m.position.set(x, u, -f); this.g.add(m); return m; }
}
const lensMat = new THREE.MeshStandardMaterial({ color: 0x14304a, roughness: .05, metalness: .9 });
const glassMat = new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: .1, depthWrite: false, side: THREE.DoubleSide });
const dotMat = new THREE.MeshBasicMaterial({ color: 0xff2a1a, depthTest: false, transparent: true, fog: false });

/** Curved magazine: a stack of slices leaning forward as they go down. */
function curveMag(b, f, u, len, lean, w, d, mat) { const n = 8, top = [], bot = []; for (let i = 0; i <= n; i++) { const t = i / n, y = u - len * t, x = f + lean * t * t; top.push([x + d / 2, y]); bot.unshift([x - d / 2, y]); } return b.ext([...top, ...bot], w, mat, 0, .003); }

export function makeGun(w, team = 0) {
  const b = new Gun(), M = skinMats(w.skin, team, env), { body, trim, wood, dark, steel } = M, L = k => look(w, k), g = w.gun;
  lensMat.envMap = env;
  const barrel = typeof L('barrel') === 'number' ? L('barrel') : 1, mz = L('muzzle'), mag = L('mag'), grip = L('grip'), op = L('optic');
  let tip = .5, bore = .05, sight = .095, rail = .078, railF = .1, front = .3, hold = [.3, .02], mags = [];
  const keepMag = m => { mags.push(m); return m; };
  const pistolGrip = (mat = trim, k = 1) => b.ext([[-.012, .01], [.035, .01], [.022, -.05], [.01, -.115 * k], [-.045, -.115 * k], [-.03, -.05]], .034, mat);
  const guard = (f0 = .03, f1 = .095) => { b.box(f0, f1, -.032, -.026, .012, trim); b.box(f1 - .006, f1, -.03, .01, .012, trim); b.ext([[.052, .005], [.06, .005], [.055, -.022], [.049, -.02]], .008, steel); };

  if (g === 'kestrel') {
    b.ext([[-.07, .012], [.085, .012], [.19, .02], [.19, .078], [-.075, .078], [-.085, .05]], .044, body); b.ext([[.075, .02], [.15, .02], [.145, -.035], [.082, -.035]], .036, body);
    pistolGrip(); guard(.03, .08); b.rod(-.07, -.25, .05, .015, dark);
    b.ext([[-.14, .078], [-.27, .08], [-.285, -.045], [-.265, -.05], [-.225, .015], [-.14, .03]], .034, trim); b.box(-.292, -.28, -.05, .08, .036, dark);
    const hg = .19 + (barrel < 1 ? .13 : barrel > 1 ? .25 : .19); b.ext([[.19, .025], [hg, .028], [hg, .076], [.19, .08]], .046, trim); for (let f = .21; f < hg - .02; f += .03) b.box(f, f + .012, .03, .072, .049, dark);
    tip = .19 + .33 * barrel + .02; b.rod(hg, tip, .052, .0085, steel); front = hg + .02; b.box(-.07, .19, .078, .086, .02, dark); rail = .086; b.box(-.09, -.05, .06, .072, .05, dark); b.side(.03, .05, .01, .05, dark);
    bore = .052; hold = [.29, .02]; const mf = .115; if (mag === 'box' || mag === 'big') { keepMag(curveMag(b, mf, -.02, mag === 'big' ? .19 : .16, .035, mag === 'big' ? .044 : .026, .06, dark)); } else keepMag(b.box(mf - .03, mf + .03, -.12, -.02, .026, dark));
  } else if (g === 'volkov') {
    b.ext([[-.08, .012], [.2, .012], [.2, .058], [-.08, .062]], .04, body); b.ext([[-.075, .06], [.19, .056], [.185, .08], [-.05, .088]], .036, body, 0, .008); for (const f of [.02, .06, .1]) b.box(f, f + .008, .06, .083, .04, dark);
    pistolGrip(wood); guard(); b.box(.02, .07, .055, .066, .056, steel, .012);
    if (grip === 'fold') { b.rod(-.08, -.3, .02, .006, dark, .016); b.rod(-.08, -.3, .02, .006, dark, -.016); b.box(-.31, -.29, -.05, .035, .05, dark); } else b.ext([[-.08, .055], [-.13, .05], [-.32, .03], [-.33, -.085], [-.31, -.09], [-.14, .005], [-.08, .012]], .036, wood, 0, .008);
    b.ext([[.2, .01], [.36, .018], [.36, .052], [.2, .056]], .046, wood, 0, .009); b.ext([[.2, .06], [.35, .064], [.35, .088], [.2, .086]], .034, wood, 0, .008);
    tip = .36 + .22 * barrel; b.rod(.35, tip, .038, .008, steel); if (barrel >= 1) b.rod(.35, .47, .074, .008, dark); front = tip - .035; bore = .038; b.ext([[front - .012, .038], [front + .012, .038], [front + .005, .085], [front - .005, .085]], .012, dark); b.box(.19, .215, .08, .096, .024, dark);
    rail = .092; railF = .04; sight = .105; hold = [.28, .01];
    if (mag === 'drum') { b.box(.1, .16, -.05, .012, .03, dark); keepMag(b.side(.135, -.095, .072, .05, dark)); } else keepMag(curveMag(b, .125, .012, mag === 'curveLong' ? .235 : .185, mag === 'curveLong' ? .1 : .075, .026, .062, wood === M.wood && w.skin === 'stock' ? skinMats('camo', 0, env).wood : dark));
  } else if (g === 'hornet') {
    b.ext([[-.1, .01], [.12, .01], [.17, .03], [.17, .072], [-.1, .076]], .042, body, 0, .008); b.ext([[-.05, .02], [.08, .02], [.075, -.012], [-.02, -.012]], .036, trim); pistolGrip(); guard();
    if (grip === 'fold') { b.rod(-.1, -.27, .06, .005, steel, .018); b.rod(-.1, -.27, .06, .005, steel, -.018); b.box(-.285, -.27, -.05, .075, .04, dark); } else b.ext([[-.1, .07], [-.3, .062], [-.31, -.055], [-.29, -.06], [-.24, .005], [-.1, .015]], .034, trim, 0, .007);
    const sd = mz === 'sd', hg = barrel < 1 ? .27 : .34; if (!sd) b.ext([[.17, .012], [hg, .008], [hg, .052], [.17, .056]], .05, trim, 0, .011); else b.rod(.17, .34, .04, .027, trim);
    b.rod(-.02, hg - .01, .078, .011, body); b.side(hg - .04, .078, .006, .05, steel, -.012); tip = hg + .09 * barrel; bore = .042; if (sd) { b.rod(.34, tip + .16, bore, .022, dark); } else b.rod(hg, tip, bore, .0085, steel); front = hg - .012;
    rail = .09; sight = .112; hold = [.26, -.002]; b.box(front - .01, front + .01, .05, .1, .012, dark);
    if (mag === 'drum') { b.box(.08, .125, -.04, .012, .026, dark); keepMag(b.side(.105, -.08, .058, .045, dark)); } else for (const x of mag === 'dual' ? [.0, .034] : [0]) keepMag(curveMag(b, .1, .015, .185, .035, .023, .04, dark)).position.x = x;
  } else if (g === 'ridgeback') {
    b.ext([[-.07, .015], [.14, .015], [.15, .07], [-.03, .075], [-.075, .05]], .042, body, 0, .008); b.box(.02, .1, .035, .06, .046, dark); guard();
    b.ext([[-.07, .05], [-.12, .035], [-.32, .02], [-.33, -.1], [-.31, -.105], [-.13, -.02], [-.03, .012], [-.05, .015]], .038, wood, 0, .009); b.box(-.342, -.33, -.105, .022, .04, dark);
    tip = .15 + .4 * barrel; bore = .056; b.rod(.14, tip, bore, .0125, steel); const tube = mag === 'tubeLong' ? Math.max(.42, tip - .03) : Math.min(.4, tip - .04); b.rod(.14, tube, .024, .0115, steel); b.rod(tube, tube + .015, .024, .014, dark);
    const p = new Gun(); p.ext([[.2, .002], [.34, .002], [.34, .042], [.2, .042]], .046, wood, 0, .011); for (let f = .215; f < .33; f += .018) p.box(f, f + .006, .004, .04, .049, dark); bake(p.g); p.g.name = 'pump'; b.g.add(p.g);
    if (mag === 'saddle') for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .05, 10), skinMats('carbon', 0, env).trim); s.position.set(-.031, .045, -(.0 + i * .02)); b.g.add(s); }
    front = tip - .02; b.box(front - .004, front + .004, bore, .085, .005, steel); rail = .078; railF = .06; sight = .092; hold = [.27, .0];
  } else if (g === 'longbow') {
    b.ext([[-.1, .02], [.3, .012], [.32, .045], [-.1, .055]], .048, wood, 0, .01); b.rod(-.08, .2, .058, .019, steel); pistolGrip(wood); guard();
    if (grip === 'fold') { b.ext([[-.1, .055], [-.36, .05], [-.36, .03], [-.1, .025]], .03, dark); b.ext([[-.34, .04], [-.37, .04], [-.37, -.08], [-.34, -.08]], .034, dark); b.ext([[-.1, .01], [-.12, .02], [-.35, -.055], [-.34, -.075]], .024, dark); } else { b.ext([[-.08, .055], [-.37, .055], [-.38, -.08], [-.35, -.085], [-.2, -.07], [-.12, -.02], [-.05, .012]], .044, wood, 0, .011); b.box(-.3, -.14, .055, .078, .034, trim); b.box(-.39, -.375, -.085, .056, .046, dark); }
    const bolt = new Gun(); bolt.rod(-.09, -.02, .062, .008, steel); bolt.rod(-.05, -.04, .055, .005, steel, .03); const kn = new THREE.Mesh(new THREE.SphereGeometry(.012, 12, 8), dark); kn.position.set(.05, .032, .045); bolt.g.add(kn); const arm = new THREE.Mesh(new THREE.CylinderGeometry(.005, .005, .045), steel); arm.position.set(.034, .045, .045); arm.rotation.z = .9; bolt.g.add(arm); bolt.g.name = 'pump'; b.g.add(bolt.g);
    tip = .2 + .5 * barrel; bore = .058; b.rod(.2, tip, bore, .0125, steel, 0, .0095); front = tip; rail = .082; railF = .05; sight = .14; hold = [.24, .005]; b.box(-.04, .16, .074, .084, .02, dark);
    keepMag(b.box(.09, .16, mag === 'box' ? -.085 : -.045, .014, .03, dark)); for (const s of [-1, 1]) { if (grip === 'bipod') { const l = b.rod(0, .24, 0, .006, dark); l.rotation.set(-.12, 0, s * .38); l.position.set(s * .045, -.09, -.31); } else b.rod(.3, .48, .03, .006, dark, s * .02); }
  } else if (g === 'bulwark') {
    b.ext([[-.1, .0], [.22, .0], [.24, .05], [.2, .085], [-.09, .085], [-.11, .05]], .06, body, 0, .008); b.ext([[-.03, .085], [.16, .085], [.15, .1], [-.02, .1]], .064, trim); pistolGrip(); guard();
    b.ext([[-.1, .075], [-.32, .07], [-.34, -.06], [-.31, -.065], [-.26, .0], [-.1, .02]], .042, trim, 0, .008); b.ext([[.22, .005], [.38, .012], [.38, .05], [.22, .055]], .056, trim, 0, .009);
    tip = .38 + .22 * barrel; bore = .066; b.rod(.22, tip, bore, .012, steel); b.rod(.24, .42, .032, .009, dark); b.ext([[.2, .09], [.26, .125], [.31, .125], [.31, .112], [.265, .112], [.22, .08]], .018, dark); front = .42; b.box(.412, .428, .066, .12, .01, dark); rail = .102; sight = .127; railF = .05; hold = [.3, .0];
    if (mag === 'beltbox') { keepMag(b.box(.03, .15, -.15, -.012, .1, dark, -.012)); } else if (mag === 'pouch') keepMag(b.ext([[.03, -.01], [.14, -.01], [.15, -.1], [.1, -.125], [.05, -.12], [.02, -.09]], .085, skinMats('camo', 0, env).wood, -.012, .014)); else { const m = keepMag(b.box(.07, .13, -.15, .0, .026, dark)); m.rotation.z = -.9; m.position.set(-.02, .02, 0); }
    if (mag !== 'side') for (let i = 0; i < 6; i++) { const r = b.rod(.05, .1, 0, .006, skinMats('gold', 0, env).body); r.position.set(-.034 - i * .004, .075 - i * .014, -.09); }
    for (const s of [-1, 1]) { if (grip === 'bipod') { const l = b.rod(0, .24, 0, .007, dark); l.rotation.set(-.12, 0, s * .4); l.position.set(s * .05, -.075, -.4); } else b.rod(.24, .4, -.005, .006, dark, s * .02); }
  } else if (g === 'warden' || g === 'glint') {
    const gl = g === 'glint', f1 = .165 * barrel - .02, s = new Gun();
    s.ext(gl ? [[-.055, .022], [f1, .022], [f1, .056], [-.055, .056]] : [[-.055, .022], [f1, .022], [f1, .046], [f1 - .012, .057], [-.05, .057]], gl ? .028 : .025, body, 0, .003); for (let i = 0; i < 5; i++) s.box(-.05 + i * .008, -.047 + i * .008, .026, .053, gl ? .0295 : .0265, dark); s.box(.03, .06, .044, .058, .018, steel, .006); bake(s.g); s.g.name = 'slide'; b.g.add(s.g);
    b.ext(gl ? [[-.045, .02], [f1 - .005, .02], [f1 - .005, .008], [.06, .004], [-.045, .004]] : [[-.045, .02], [f1 - .03, .02], [f1 - .03, .008], [.05, .004], [-.045, .004]], .023, gl ? trim : body, 0, .002);
    b.ext([[-.04, .008], [.018, .008], [.004, -.095], [-.052, -.095]], .027, gl ? trim : body, 0, .004); if (!gl) b.ext([[-.03, -.005], [.008, -.005], [-.004, -.085], [-.042, -.085]], .033, wood, 0, .003); if (!gl) b.ext([[-.055, .02], [-.075, .035], [-.068, .048], [-.055, .04]], .008, dark, 0, .001);
    b.box(.02, .068, -.026, -.021, .01, gl ? trim : body); b.box(.063, .068, -.024, .008, .01, gl ? trim : body); b.ext([[.034, .005], [.041, .005], [.036, -.016], [.031, -.014]], .006, steel, 0, .001);
    tip = f1 + .004; bore = .04; b.rod(0, tip, bore, .007, steel); rail = .057; sight = .069; railF = -.03; front = f1 - .012; hold = [0, -.05];
    const ml = mag === 'pistolLong' ? .035 : mag === 'pistolStick' ? .1 : .008; keepMag(b.ext([[-.05, -.09], [0, -.09], [-.012 - ml * .1, -.095 - ml], [-.056 - ml * .1, -.095 - ml]], .022, dark, 0, .002));
  } else if (g === 'marshal') {
    b.ext([[-.04, .01], [.075, .01], [.075, .06], [-.02, .062], [-.045, .04]], .024, body, 0, .004); b.ext([[-.045, .035], [-.02, .008], [-.012, -.03], [-.03, -.1], [-.075, -.09], [-.06, -.02]], .032, wood, 0, .008); b.ext([[-.04, .04], [-.062, .06], [-.052, .066], [-.03, .055]], .009, dark, 0, .001);
    const cyl = b.rod(.012, .062, .036, .022, steel); keepMag(cyl); tip = .075 + .1 * barrel; bore = .046; b.rod(.07, tip, bore, .0095, body); b.box(.07, tip - .004, .056, .063, .008, body); b.rod(.07, tip - .015, .028, .0065, body); b.box(.015, .065, -.022, -.017, .01, body); b.box(.06, .065, -.02, .012, .01, body); b.ext([[.03, .01], [.037, .01], [.033, -.012], [.028, -.01]], .006, steel, 0, .001);
    rail = .063; sight = .076; railF = -.005; front = tip - .012; hold = [0, -.05];
  } else { // wrench
    b.rod(-.12, .2, 0, .014, body); b.ext([[.18, -.03], [.3, -.045], [.31, -.015], [.25, .0], [.25, .03], [.31, .035], [.3, .07], [.2, .055]], .03, body, 0, .005); b.rod(-.13, -.02, 0, .019, trim); tip = .3; hold = [.04, 0];
  }

  // muzzle devices
  if (mz === 'supp') { b.rod(tip, tip + (GUNS[g].pistol ? .11 : .17), bore, GUNS[g].pistol ? .0145 : .02, dark); tip += GUNS[g].pistol ? .11 : .17; }
  else if (mz === 'sd') tip += .16;
  else if (mz === 'comp') { const r = GUNS[g].pistol ? .011 : .015, l = GUNS[g].pistol ? .03 : .06; b.box(tip, tip + l, bore - r, bore + r, r * 2, trim); for (let i = 0; i < 3; i++) b.box(tip + l * (.15 + i * .28), tip + l * (.3 + i * .28), bore - r * .6, bore + r * 1.06, r * 2.1, steel); tip += l; }
  else if (mz === 'choke') { b.rod(tip, tip + .045, bore, .017, dark); tip += .045; }
  else if (mz === 'none' && !GUNS[g].pistol && g !== 'ridgeback') { b.rod(tip, tip + .035, bore, .0125, dark); tip += .035; }
  // fore grips
  if (grip === 'vert') { const m = b.rod(0, .085, 0, .014, g === 'volkov' ? wood : trim); m.rotation.set(.12, 0, 0); m.position.set(0, -.018, -hold[0]); hold = [hold[0], -.05]; }
  if (grip === 'angled') { b.ext([[hold[0] - .05, .02], [hold[0] + .06, .02], [hold[0] - .02, -.03], [hold[0] - .05, -.03]], .03, trim, 0, .006); hold = [hold[0], -.01]; }
  // optics, drawn so the aiming point sits exactly on the sight line
  if (op) {
    let dotR = 0;
    if (op === 'iron') { const s = sight; b.box(front - .003, front + .003, rail - .02, s, .004, dark); if (g !== 'longbow') { const bk = GUNS[g].pistol ? -.045 : railF - .03; for (const x of [-.0075, .0075]) b.box(bk - .003, bk + .003, rail - .006, s, .006, dark, x); b.box(bk - .004, bk + .004, rail - .006, s - .006, .02, dark); } if (GUNS[g].slot === 1 && g !== 'ridgeback') for (const x of [-.013, .013]) b.box(front - .004, front + .004, rail - .02, s + .008, .003, dark, x); if (w.optic === 'ghost') { const t = new THREE.Mesh(new THREE.TorusGeometry(.011, .003, 8, 20), dark); t.position.set(0, s, -.02); b.g.add(t); } }
    if (op === 'dot') { sight = rail + .034; const t = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, .07, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: .5, metalness: .5, side: THREE.DoubleSide })); t.rotation.x = Math.PI / 2; t.position.set(0, sight, -railF); b.g.add(t); b.box(railF - .025, railF + .025, rail - .008, rail + .013, .022, dark); b.side(railF, sight, .008, .058, dark); dotR = .0011; }
    if (op === 'holo') { sight = rail + .036; b.box(railF - .045, railF + .045, rail - .006, rail + .014, .036, dark); for (const x of [-.021, .021]) b.box(railF - .012, railF + .03, rail + .01, rail + .062, .004, dark, x); b.box(railF - .012, railF + .03, rail + .06, rail + .065, .046, dark); dotR = .001; const r = new THREE.Mesh(new THREE.RingGeometry(.0062, .0072, 28), dotMat); r.position.set(0, sight, -railF - .02); r.renderOrder = 5; r.userData.live = true; b.g.add(r); const gl = new THREE.Mesh(new THREE.PlaneGeometry(.04, .05), glassMat); gl.position.set(0, sight, -railF - .02); gl.userData.live = true; b.g.add(gl); }
    if (op === 'mini') { sight = rail + .02; b.box(-.045, -.005, rail - .003, rail + .006, .024, dark); for (const x of [-.0125, .0125]) b.box(-.012, -.006, rail + .004, rail + .036, .003, dark, x); b.box(-.012, -.006, rail + .034, rail + .038, .028, dark); dotR = .0011; railF = -.01; }
    if (op === 'scope' || op === 'scope8') { const big = op === 'scope8', l = big ? .15 : .075, r = big ? .017 : .016; sight = rail + (big ? .04 : .036); b.rod(railF - l * .7, railF + l * .7, sight, r, dark); b.rod(railF + l * .6, railF + l * 1.15, sight, r * 1.2, dark, 0, r * 1.75); b.rod(railF - l * .95, railF - l * .6, sight, r * 1.4, dark); b.side(railF, sight, .009, .05, dark); b.rod(railF + l * 1.14, railF + l * 1.16, sight, r * 1.55, lensMat); b.rod(railF - l * .96, railF - l * .94, sight, r * 1.2, lensMat); for (const k of [-.45, .45]) b.box(railF + l * k - .008, railF + l * k + .008, rail - .008, sight, .018, dark); const kn = new THREE.Mesh(new THREE.CylinderGeometry(.009, .009, .02), dark); kn.position.set(0, sight + r, -railF); b.g.add(kn); }
    if (dotR) { const d = new THREE.Mesh(new THREE.CircleGeometry(dotR, 14), dotMat); d.position.set(0, sight, -railF - .021); d.renderOrder = 5; d.userData.live = true; b.g.add(d); }
  }
  // magazine pivots on its own so reloads can move it
  const mg = new THREE.Group(); mg.name = 'mag'; for (const m of mags) mg.add(m); bake(mg); b.g.add(mg);
  const special = o => { for (let p = o; p && p !== b.g; p = p.parent) if (p.userData.live || p.name === 'mag' || p.name === 'pump' || p.name === 'slide') return true; return false; };
  bake(b.g, special);
  Object.assign(b.g.userData, { tip: V(0, bore, -tip), sight, hold: V(0, hold[1], -hold[0]), scoped: op === 'scope' || op === 'scope8', mag: mg, pump: b.g.getObjectByName('pump'), slide: b.g.getObjectByName('slide'), pistol: !!GUNS[g].pistol, melee: !!GUNS[g].melee });
  return b.g;
}

/* ---------- characters: big hands, barrel chests, clear team colours ---------- */
const skinTones = [0xf0bf98, 0xc98e63, 0x8a5a3a, 0xe3a77c];
const tones = {}; const flat = (c, rim = .5) => tones[c + '_' + rim] ||= toon({ color: c, vertexColors: true }, rim);
function capsule(a, b, r, r2, mat) { // tapered limb between two points
  const d = V().subVectors(b, a), l = d.length(), g = new THREE.Group(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, l, 14), mat); c.position.copy(a).addScaledVector(d, .5); c.quaternion.copy(q); g.add(c);
  for (const [p, k] of [[a, r], [b, r2]]) { const s = new THREE.Mesh(new THREE.SphereGeometry(k, 14, 10), mat); s.position.copy(p); g.add(s); } return g;
}
const ball = (x, y, z, rx, ry, rz, mat) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), mat); m.position.set(x, y, z); m.scale.set(rx, ry, rz); return m; };
const block = (x, y, z, w, h, d, mat, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m; };

export const LOOKS = 5;
export class Body {
  constructor(team, style = 0) {
    this.team = team; const T = flat(TEAMS[team].color), D = flat(team ? 0x274a6c : 0x7b2c1f), skin = flat(skinTones[style % 4], .6), pants = flat(team ? 0x5c6670 : 0x7a6550), boot = flat(0x3a2f28), belt = flat(0x5a4330), light = flat(team ? 0xc9d6df : 0xe4d3b2), black = flat(0x26262a), glove = flat(0x4a3a2e);
    this.skin = skin; this.sleeve = T; this.glove = glove;
    const r = this.root = new THREE.Group(), hips = this.hips = new THREE.Group(); hips.position.y = .92; r.add(hips);
    const torso = this.torso = new THREE.Group(); hips.add(torso);
    torso.add(ball(0, .02, 0, .2, .15, .155, pants), ball(0, .2, 0, .2, .2, .16, T), ball(0, .39, -.015, .265, .2, .185, T), ball(0, .12, 0, .212, .05, .168, belt), block(0, .12, -.165, .08, .06, .02, flat(0xd2a64a)));
    // vest, straps, pouches, backpack
    torso.add(ball(0, .36, -.03, .235, .19, .185, D), block(.11, .5, -.13, .05, .16, .1, belt, .5), block(-.11, .5, -.13, .05, .16, .1, belt, .5)); for (const x of [-.13, 0, .13]) torso.add(block(x, .23, -.178, .09, .1, .06, belt, .1));
    if (style % 2) torso.add(block(0, .36, .2, .3, .34, .14, belt), block(0, .55, .2, .34, .1, .1, light)); else torso.add(block(0, .33, .2, .2, .26, .1, light), block(.13, .34, .2, .06, .22, .08, black));
    torso.add(ball(.27, .47, 0, .11, .1, .11, T), ball(-.27, .47, 0, .11, .1, .11, T));
    torso.add(capsule(V(0, .5, 0), V(0, .64, -.01), .075, .07, skin)); bake(torso);
    const head = this.head = new THREE.Group(); head.position.set(0, .64, -.01); hips.add(head);
    head.add(ball(0, .13, 0, .118, .14, .128, skin), ball(0, .06, -.035, .1, .075, .105, skin), ball(0, .1, -.135, .026, .034, .034, skin), ball(.118, .11, 0, .02, .036, .026, skin), ball(-.118, .11, 0, .02, .036, .026, skin));
    for (const x of [-.045, .045]) { head.add(ball(x, .145, -.108, .027, .024, .02, flat(0xffffff, 0)), ball(x * .95, .143, -.125, .011, .013, .008, flat(0x241c18, 0)), block(x, .185, -.118, .06, .018, .025, flat([0x4a2f1c, 0x1d1713, 0x1d1713, 0xb5762f][style % 4]), 0, 0, x > 0 ? -.18 : .18)); }
    head.add(block(0, .035, -.128, .055, .01, .02, flat(0x7a3b30)));
    const hair = flat([0x4a2f1c, 0x1d1713, 0x1d1713, 0xb5762f][style % 4]);
    if (style === 0) { const dome = new THREE.Mesh(new THREE.SphereGeometry(.158, 22, 12, 0, 7, 0, 1.6), T); dome.position.set(0, .19, .01); dome.scale.set(1, .95, 1.1); const brim = new THREE.Mesh(new THREE.CylinderGeometry(.165, .178, .025, 22), D); brim.position.set(0, .195, 0); brim.scale.z = 1.1; head.add(dome, brim, block(.115, .06, -.03, .012, .17, .02, belt, 0, 0, .15), block(-.115, .06, -.03, .012, .17, .02, belt, 0, 0, -.15)); }
    if (style === 1) { head.add(ball(0, .2, .01, .125, .09, .135, T), block(0, .2, -.15, .15, .016, .12, D, .12), ball(0, .13, .05, .124, .1, .095, hair)); for (const s of [-1, 1]) head.add(ball(s * .13, .12, 0, .03, .05, .045, black)); head.add(block(0, .27, 0, .29, .02, .04, black), block(-.11, .055, -.08, .012, .012, .12, black)); }
    if (style === 2) { head.add(ball(0, .19, .015, .13, .11, .14, D), ball(0, .285, .02, .035, .035, .035, light), block(0, .15, .0, .262, .035, .265, light)); head.add(ball(0, .03, -.09, .085, .055, .05, hair), ball(0, .065, -.135, .06, .015, .02, hair)); }
    if (style === 3) { head.add(ball(0, .18, .02, .13, .11, .13, hair), ball(0, .2, .15, .06, .06, .07, hair), ball(0, .12, .21, .035, .09, .04, hair)); const band = new THREE.Mesh(new THREE.TorusGeometry(.124, .018, 8, 24), T); band.rotation.x = Math.PI / 2 + .1; band.position.set(0, .195, 0); band.scale.y = 1.06; head.add(band); }
    if (style === 4) { const dome = new THREE.Mesh(new THREE.SphereGeometry(.142, 22, 12, 0, 7, 0, 1.6), light); dome.position.set(0, .175, 0); dome.scale.z = 1.12; head.add(dome, block(0, .18, -.16, .2, .014, .08, light, .1), block(0, .3, 0, .035, .03, .2, T)); for (const x of [-.048, .048]) { const g = new THREE.Mesh(new THREE.CylinderGeometry(.04, .044, .03, 18), black); g.rotation.x = Math.PI / 2; g.position.set(x, .143, -.122); head.add(g); const l = new THREE.Mesh(new THREE.CylinderGeometry(.031, .031, .034, 18), flat(0xe89a3c, 1)); l.rotation.x = Math.PI / 2; l.position.set(x, .143, -.124); head.add(l); } head.add(block(0, .143, .0, .265, .025, .2, black)); }
    bake(head);
    this.legs = [-1, 1].map(s => { const th = new THREE.Group(); th.position.set(s * .11, 0, 0); th.add(capsule(V(0, 0, 0), V(s * .015, -.43, 0), .112, .078, pants)); th.add(block(s * .1, -.16, 0, .045, .13, .11, belt)); const sh = new THREE.Group(); sh.position.set(s * .015, -.43, 0); sh.add(capsule(V(0, 0, 0), V(0, -.36, .01), .078, .062, pants), ball(0, -.02, -.055, .06, .07, .035, D), capsule(V(0, -.25, .01), V(0, -.38, .01), .083, .075, boot), ball(0, -.425, -.055, .075, .062, .145, boot)); bake(sh); th.add(sh); bake(th, o => o.parent === sh); hips.add(th); return { th, sh }; });
    this.aim = new THREE.Group(); this.aim.position.set(0, .45, 0); hips.add(this.aim);
    this.phase = 0; this.fall = 0; r.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  }
  /** puts a weapon in the character's hands */
  hold(build) {
    const key = JSON.stringify(build); if (key === this.key) return; this.key = key;
    this.aim.clear(); const G = this.gun = makeGun(build, this.team), u = G.userData, S = 1.25; G.scale.setScalar(S);
    const at = u.pistol ? V(.06, .06, -.5) : u.melee ? V(.26, -.02, -.34) : V(.1, -.02, -.27); G.position.copy(at); if (u.melee) G.rotation.x = 1.1;
    const arms = new THREE.Group(), rh = V(at.x, at.y - .06, at.z + .03), lh = u.melee ? V(-.3, -.28, -.16) : u.pistol ? V(at.x - .03, at.y - .08, at.z + .02) : u.hold.clone().multiplyScalar(S).add(at).add(V(-.012, -.03, 0));
    for (const [sh, h, s] of [[V(.29, 0, 0), rh, 1], [V(-.29, 0, 0), lh, -1]]) {
      const mid = sh.clone().lerp(h, .5), dist = sh.distanceTo(h), bend = Math.sqrt(Math.max(.0016, .3 * .3 - dist * dist / 4)); mid.add(V(s * .55, -.8, .1).normalize().multiplyScalar(bend * .85));
      arms.add(capsule(sh, mid, .085, .07, this.sleeve), capsule(mid, h.clone().lerp(mid, .12), .066, .05, this.skin), capsule(mid.clone().lerp(h, .0), mid.clone().lerp(h, .3), .076, .072, this.sleeve), ball(h.x, h.y, h.z, .062, .058, .068, this.glove), capsule(h.clone().lerp(mid, .08), h.clone().lerp(mid, .26), .06, .064, this.glove));
    }
    bake(arms); this.aim.add(arms, G); this.aim.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  }
  /** m: {speed forward, strafe, pitch, ground, crouch, dead} */
  pose(dt, m) {
    const sp = Math.hypot(m.f, m.s), run = Math.min(1, sp / 5), dir = m.f < -.5 ? -1 : 1; this.phase += dt * (2 + sp * 1.55) * dir;
    const cr = this.cr = THREE.MathUtils.lerp(this.cr || 0, m.crouch ? 1 : 0, Math.min(1, dt * 12)), air = this.air = THREE.MathUtils.lerp(this.air || 0, m.ground ? 0 : 1, Math.min(1, dt * 10));
    this.legs.forEach((l, i) => { const p = this.phase + i * Math.PI, sw = Math.sin(p) * .85 * run; l.th.rotation.x = sw * (1 - air) - .95 * cr + air * (i ? .75 : .15) * -1; l.th.rotation.z = THREE.MathUtils.clamp(m.s * .035, -.25, .25) * Math.sin(p) + (i ? .06 : -.06); l.sh.rotation.x = -(Math.max(0, Math.cos(p)) * 1.25 * run * (1 - air) + 1.55 * cr + air * (i ? 1.2 : .6)); });
    this.hips.position.y = .92 - cr * .33 + Math.abs(Math.sin(this.phase)) * .045 * run; this.torso.rotation.set(-run * .12 * dir - cr * .2, 0, Math.sin(this.phase) * .03 * run); this.torso.rotation.y = Math.sin(this.phase) * .09 * run;
    this.head.rotation.x = m.pitch * .7; this.aim.rotation.x = m.pitch + Math.sin(this.phase * 2) * .015 * run; if (this.gun?.userData.melee) this.aim.rotation.x += Math.sin(Math.min(1, m.swing || 0) * Math.PI) * -.9;
    this.fall = m.dead ? Math.min(1, this.fall + dt * 2.6) : 0; const e = this.fall < 1 ? 1 - Math.pow(1 - this.fall, 2) * Math.cos(this.fall * 5) * (1 - this.fall) - Math.pow(1 - this.fall, 2) * .0 : 1;
    this.root.rotation.order = 'YXZ'; this.root.rotation.x = m.dead ? Math.min(1, e) * 1.5 : 0; this.hips.position.y = m.dead ? THREE.MathUtils.lerp(this.hips.position.y, .82, this.fall) : this.hips.position.y;
  }
}

/** First person arms around the current gun. */
export function viewArms(gun, body) {
  const u = gun.userData, g = new THREE.Group(), rh = V(0, -.05, .015), lh = u.melee ? null : u.pistol ? V(-.012, -.07, .02) : u.hold.clone().add(V(-.004, -.028, 0));
  for (const [h, el, r] of [[rh, V(.16, -.3, .36), 1], [lh, V(-.24, -.3, .22), 1]]) {
    if (!h) continue; const wr = h.clone().lerp(el, .16);
    g.add(ball(h.x, h.y, h.z, .034, .034, .042, body.glove), capsule(h, wr, .031, .034, body.glove), capsule(wr, h.clone().lerp(el, .3), .037, .04, body.glove), capsule(h.clone().lerp(el, .27), h.clone().lerp(el, .45), .03, .036, body.skin), capsule(h.clone().lerp(el, .42), el, .046, .062, body.sleeve));
    for (let i = 0; i < 4; i++) g.add(ball(h.x + (h === rh ? -.026 : .026), h.y + .018 - i * .015, h.z - .012, .013, .0085, .017, body.glove));
  }
  bake(g); return g;
}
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
