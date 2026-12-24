import * as THREE from 'three';
import { TEAMS, PLAYER, NADES, GUNS, SKINS, MODES, PART_NAMES, stats, build, pack, unpack } from './data.js';
import { World, MAPS, GRAV } from './world.js';
import { Post, QUALITY } from './post.js';
import { loadImage } from './pbr.js';
import { makeFlag, makePack, makeGrenade } from './models.js';
import { makeGun } from './guns.js';
import { Body, throwArm, viewArms, loadPeople, LOOKS } from './people.js';
import { toon } from './paint.js';
import { Fx } from './fx.js';
import { Beast, WILD, BACK } from './wildlife.js';
import { sfx, unlock, volume, ear } from './audio.js';
import { tidy, standard, actionOf, keyName, controlScreen } from './controls.js';
import { PeerLink, SoloLink, newCode, canPlayOnline } from './net.js';

const $ = i => document.getElementById(i), V3 = THREE.Vector3, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, now = () => performance.now() / 1000;
const num = (v, a = -1e4, b = 1e4) => (Number.isFinite(v) ? clamp(v, a, b) : 0), txt = (v, n = 16) => String(v ?? '').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '').slice(0, n);
const angle = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const aimDir = (yaw, pitch) => new V3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

/* ---------- saved choices ---------- */
const S = { name: 'Player ' + (100 + Math.random() * 900 | 0), map: 'factory', mode: 'tdm', size: 4, bots: true, sens: 1, fov: 75, vol: .5, quality: 'high', primary: 'kestrel', secondary: 'warden', melee: 'machete', nade: 'frag', builds: {} };
try { Object.assign(S, JSON.parse(localStorage.getItem('clock-out') || '{}')); } catch { /* storage may be off */ }
if (!MAPS[S.map]) S.map = 'factory'; if (!QUALITY[S.quality]) S.quality = 'high'; if (!MODES[S.mode]) S.mode = 'tdm'; if (GUNS[S.primary]?.slot !== 1) S.primary = 'kestrel'; if (GUNS[S.secondary]?.slot !== 2) S.secondary = 'warden'; if (GUNS[S.melee]?.slot !== 3) S.melee = 'machete'; if (!Object.hasOwn(NADES, S.nade)) S.nade = 'frag';
S.keys = tidy(S.keys); const nameOf = id => keyName(S.keys, id);
const save = () => { try { localStorage.setItem('clock-out', JSON.stringify(S)); } catch { /* fine */ } };
const myBuild = gun => build(gun, S.builds[gun]);

/* ---------- renderer and the menu stage ---------- */
const R = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' });
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.NoToneMapping; const post = new Post(R, S.quality);
const cam = new THREE.PerspectiveCamera(75, 1, .06, 400), vcam = new THREE.PerspectiveCamera(54, 1, .01, 300), vm = new THREE.Group(); vcam.layers.set(1);
let menuEnv;
{ // a tiny painted room, used only as the reflection on weapon metal
  const s = new THREE.Scene(), b = (c, x, y, z, w, h, d, k) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); };
  b(0x8a7f70, 0, 0, 0, 20, 20, 20, .5); b(0xfff0d0, 0, 9, 0, 9, .5, 5, 9); b(0xffb070, 9, 3, 0, .5, 5, 9, 3); b(0x90c0ff, -9, 3, 0, .5, 5, 9, 3); b(0x40352c, 0, -9.5, 0, 20, .5, 20, .5);
  menuEnv = new THREE.PMREMGenerator(R).fromScene(s, .03).texture;
}
const stage = new THREE.Scene(); stage.environment = menuEnv; const scam = new THREE.PerspectiveCamera(32, 1, .05, 60), pivot = new THREE.Group(), crew = new THREE.Group(); let crewBodies = [];
{
  loadImage('menu.webp', true).then(t => { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; stage.background = t; stage.backgroundIntensity = 1.15; }); stage.background = new THREE.Color(0x3a2c20);
  const fl = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.7, .3, 48), toon({ color: 0x3a3230, roughness: .35, metalness: .4 })); fl.position.y = -.15; fl.receiveShadow = true; crew.add(fl);
  stage.add(new THREE.HemisphereLight(0xffe8cc, 0x6a4a30, .8)); const rim = new THREE.DirectionalLight(0xffa860, 5.5); rim.position.set(-4, 3.4, -4.5); const cool = new THREE.DirectionalLight(0x8ab8ff, 1.6); cool.position.set(-5, 2, 3); stage.add(rim, cool); const d = new THREE.DirectionalLight(0xffe4c0, 3.4); d.position.set(3, 5, 4); d.castShadow = true; d.shadow.mapSize.set(1024, 1024); d.shadow.normalBias = .03; Object.assign(d.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 }); stage.add(d, pivot, crew);
}
function setCrew() {
  crewBodies.forEach(b => crew.remove(b.root)); const mk = (t, st, w, x, z, ry) => { const b = new Body(t, st); b.hold(w); b.root.position.set(x, 0, z); b.root.rotation.y = ry; crew.add(b.root); return b; };
  crewBodies = [mk(0, 0, myBuild(S.primary), -.62, .35, Math.PI - .42), mk(1, 3, myBuild(S.secondary), .72, -.1, Math.PI + .45)];
}
let quality = ''; function resize() { const w = innerWidth, h = innerHeight; post.size(w, h); for (const c of [cam, vcam, scam]) { c.aspect = w / h; c.updateProjectionMatrix(); } }
addEventListener('resize', resize); resize();

/* ---------- match state ---------- */
let G = null; // the running match, or null in the menus
const BOT_NAMES = ['Sprocket', 'Gasket', 'Rivet', 'Dynamo', 'Piston', 'Bearing', 'Flange', 'Solder', 'Crank', 'Washer', 'Toggle', 'Gantry'];
class Ent {
  constructor(id, team, style) { Object.assign(this, { id, team, style, name: '', pos: new V3(), vel: new V3(), yaw: 0, pitch: 0, hp: PLAYER.hp, dead: false, ground: true, crouch: false, k: 0, d: 0, shots: -1, slot: 0, buf: [], off: Infinity, builds: [build('kestrel'), build('warden'), build('machete')], swing: 0, born: 0 }); }
  show(scene) { this.body = new Body(this.team, this.style); scene.add(this.body.root); this.body.hold(this.builds[this.slot]); }
  hide() { this.body?.root.removeFromParent(); this.body = null; }
  get tall() { return this.crouch ? 1.3 : 1.8; } get eye() { return this.pos.y + (this.crouch ? 1.12 : 1.62); }
}
const freshMatch = (map, mode, size, bots) => ({ id: Date.now() % 1e9, map, mode, size, bots, ph: 'play', left: MODES[mode].time, el: 0, sc: [0, 0], win: -1, pt: [-1, 0, -1], f: [[0, '', 0, 0, 0], [0, '', 0, 0, 0]] });

async function enter(kind, code) {
  $('msg').textContent = ''; unlock(); save();
  const link = kind === 'solo' ? new SoloLink() : new PeerLink(); loading(kind === 'join' ? 'Looking for match ' + code : 'Setting up the match');
  try { await link.open(code, kind !== 'join'); if (kind === 'join') await waitFor(() => validMatch(link.peers().find(p => p.p?.m)?.p.m), 8000, 'The host is not in a match right now.'); }
  catch (e) { link.leave(); loading(null); $('msg').textContent = e.message; return; }
  const m = kind === 'join' ? validMatch(link.peers().find(p => p.p?.m).p.m) : freshMatch(S.map, S.mode, S.size, S.bots);
  G = { link, code, host: link.host, m, ents: new Map(), events: [], seq: 0, seen: {}, nades: [], grabbed: [], votes: {}, sent: 0, state: 'choose', started: now(), bots: [] };
  const humans = link.peers().filter(p => !p.me && p.p?.t !== undefined), c = t => humans.filter(p => p.p.t === t).length, team = c(0) <= c(1) ? 0 : 1;
  const me = G.me = new Ent(link.id, team, Math.random() * LOOKS | 0); me.name = txt(S.name) || 'Player'; me.dead = true; me.shots = 0; G.ents.set(me.id, me);
  link.onLost = why => { leave(); $('msg').textContent = why; };
  await loadMap(m.map); publish(true); openWeapons('Pick your team and weapons', MODES[m.mode].help + '.');
}
const waitFor = (f, ms, why) => new Promise((ok, bad) => { const t0 = performance.now(), i = setInterval(() => { if (f()) { clearInterval(i); ok(); } else if (performance.now() - t0 > ms) { clearInterval(i); bad(new Error(why)); } }, 60); });
function validMatch(m) {
  if (!m || !Object.hasOwn(MAPS, m.map) || !Object.hasOwn(MODES, m.mode)) return null; const a = (v, n) => Array.from({ length: n }, (_, i) => v?.[i]);
  return { id: num(m.id, 0, 1e9), map: m.map, mode: m.mode, size: num(m.size, 1, 6), bots: !!m.bots, ph: m.ph === 'end' ? 'end' : 'play', left: num(m.left, 0, 9999), el: num(m.el, 0, 1e6), sc: a(m.sc, 2).map(v => num(v, 0, 9999)), win: num(m.win, -1, 1), pt: a(m.pt, 3).map(v => num(v, -1, 1)), f: a(m.f, 2).map(f => [num(f?.[0], 0, 2), txt(f?.[1], 80), num(f?.[2]), num(f?.[3]), num(f?.[4])]) };
}
async function loadMap(id) {
  loading('Building the ' + MAPS[id].name.toLowerCase()); await new Promise(r => setTimeout(r, 40));
  for (const e of G.ents.values()) e.hide(); G.world?.dispose();
  const w = G.world = new World(id, R); await w.load(); w.scene.add(vm); G.fx = new Fx(w); w.scene.add(G.fx.group); $('nums').replaceChildren(); $('tags').replaceChildren(); $('marks').replaceChildren();
  for (const p of w.packs) { p.mesh = makePack(p.kind); p.mesh.position.set(p.x, p.y, p.z); w.scene.add(p.mesh); }
  G.beasts = (w.def.beasts || []).map((b, i) => new Beast(i, b, w)); G.traps = (w.def.pits || []).map((at, i) => ({ at, box: w.boxes.find(b => b.trap === i), open: 0 }));
  G.nades = []; G.smokes = []; arc.removeFromParent(); w.scene.add(arc); arc.visible = false; G.flags = null; G.world.point = w.def.point;
  if (G.m.mode === 'ctf') G.flags = [0, 1].map(t => { const f = makeFlag(t); w.scene.add(f); return f; });
  if (G.m.mode === 'koth') { const g = new THREE.Mesh(new THREE.TorusGeometry(4.3, .07, 6, 60), new THREE.MeshBasicMaterial({ color: 0xffffff })); g.rotation.x = Math.PI / 2; g.position.set(0, w.point.y + .06, 0); w.scene.add(g); G.ring = g; } else G.ring = null;
  if (G.host) w.nav(); G.mapId = id; G.matchId = G.m.id; for (const e of G.ents.values()) if (e !== G.me) e.show(w.scene);
  w.stage.settle(); post.fresh = true; selfBody(); loading(null);
}
const flagHome = t => { const d = G.world.def.spawn, s = TEAMS[t].side; return new V3((d.line - 3) * s, d.y, 3.5 * s * (G.mapId === 'metro' ? -.45 : 1)); };
function selfBody() { const me = G.me; me.hide(); me.show(G.world.scene); me.body.root.visible = false; me.ghost = []; me.body.root.traverse(o => o.isMesh && me.ghost.push(o)); setGun(); }
function leave() {
  if (!G) return; const g = G; G = null; g.link.leave(); g.world?.dispose(); document.exitPointerLock?.(); $('hud').hidden = $('board').hidden = $('resume').hidden = true; banner('', .01); tip('', .01); $('feed').replaceChildren(); vm.children.filter(c => c.isGroup).forEach(c => vm.remove(c)); setCrew(); show('home');
}

/* ---------- weapons in hand ---------- */
const ghostMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
const W = { gun: null, arms: null, ads: 0, kick: 0, cool: 0, reload: 0, reloadMax: 1, raise: 0, bob: 0, swayX: 0, swayY: 0, rise: 0, heat: 0, swing: 0, bolt: 1, ammo: [0, 0, 0], last: 1, nades: 0, kind: 'frag', arm: null, dazzle: 0 };
const NADE_IDS = Object.keys(NADES);
/** the dots that show where a grenade will go */
const arc = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.7, .7), transparent: true, opacity: .85, depthWrite: false }), 48); arc.frustumCulled = false;
function setGun() {
  const me = G.me, w = me.builds[me.slot]; W.st = stats(w); if (W.rig) vm.remove(W.rig); W.gun = makeGun(w, me.team, true); W.arms = viewArms(W.gun, me.body); W.rig = new THREE.Group(); W.rig.add(W.gun, W.arms); W.rig.traverse(o => { o.layers.set(1); o.receiveShadow = o.castShadow = false; o.frustumCulled = false; }); vm.add(W.rig);
  me.body.hold(w); me.ghost = []; me.body.root.traverse(o => o.isMesh && me.ghost.push(o)); W.raise = .32; W.reload = 0; W.ads = 0; W.bolt = 1; W.mag0 = W.gun.userData.mag.position.clone(); $('gunname').textContent = W.st.name;
}
function swap(i) { putAway(); if (i === G.me.slot || G.me.dead) return; W.last = G.me.slot; G.me.slot = i; setGun(); sfx.click(); }
function startReload() { const st = W.st; if (st.melee || W.reload > 0 || W.ammo[G.me.slot] >= st.mag) return; W.reload = W.reloadMax = st.reload; sfx.click(); if (!st.shells) sfx.click(st.reload * .7); }

/** Casts bullets for a player or bot and returns {id: [damage, head]} for everyone hit. */
function fire(e, st, yaw, pitch, spread) {
  const o = new V3(e.pos.x, e.eye, e.pos.z), base = aimDir(yaw, pitch), rt = new V3(Math.cos(yaw), 0, -Math.sin(yaw)), up = new V3().crossVectors(rt, base), hits = new Map(), tip = muzzleOf(e), n = st.pellets || 1, bitten = new Map();
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * spread, d = base.clone().addScaledVector(rt, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
    const wall = G.world.ray(o, d, st.melee ? st.range : 140); let best = wall.t, who = null, head = false, beast = null;
    for (const t of G.ents.values()) { if (t.team === e.team || t.dead) continue; const h = hitBody(o, d, t, best); if (h) { best = h.t; who = t; head = h.head; } }
    for (const b of G.beasts) { const t = b.ray(o, d, best); if (t !== null) { best = t; beast = b; who = null; } }
    const end = o.clone().addScaledVector(d, best);
    const fall = st.melee ? 1 : clamp(1 - (best - st.range) / (st.range * 1.6), .35, 1);
    if (beast) { bitten.set(beast, (bitten.get(beast) || 0) + st.dmg * fall); G.fx.hurt(end, e.team); }
    else if (who) { const v = st.dmg * fall * (head && !st.melee ? st.head || (n > 1 ? 1.2 : 1.6) : 1), q = hits.get(who.id) || [0, false]; q[0] += v; q[1] ||= head; hits.set(who.id, q); G.fx.hurt(end, who.team); }
    else if (wall.n && i < 8) { G.fx.impact(end, wall.n); if (st.melee) sfx.clank(end); }
    if (!st.melee && !st.quiet && i < 5) G.fx.tracer(tip, end);
  }
  for (const [b, v] of bitten) hitBeast(b, Math.round(v), e, nearestPart(b, o));
  return hits;
}
const nearestPart = (b, o) => { let p = b.pos, d = 1e9; for (const q of b.spine) { const l = q.distanceToSquared(o); if (l < d) { d = l; p = q; } } return new V3(p.x, p.y + .5, p.z); };
function hitBeast(b, dmg, from, at) { emit('c', b.i, dmg, from.id); if (from === G.me) { G.fx.number(at, dmg, false, $('nums')); hitmark(false); sfx.hit(); } }
function hitBody(o, d, t, max) {
  const top = t.tall, hy = t.pos.y + top - .16, cx = t.pos.x - o.x, cy = hy - o.y, cz = t.pos.z - o.z, tc = cx * d.x + cy * d.y + cz * d.z, d2 = cx * cx + cy * cy + cz * cz - tc * tc; let best = null;
  if (tc > 0 && d2 < .045 && tc - .15 < max) best = { t: Math.max(.05, tc - .15), head: true };
  let a = 0, b = best ? best.t : max; const lo = [t.pos.x - .33, t.pos.y, t.pos.z - .33], hi = [t.pos.x + .33, t.pos.y + top - .32, t.pos.z + .33], O = [o.x, o.y, o.z], D = [d.x, d.y, d.z];
  for (let i = 0; i < 3; i++) { if (Math.abs(D[i]) < 1e-9) { if (O[i] < lo[i] || O[i] > hi[i]) return best; continue; } let p = (lo[i] - O[i]) / D[i], q = (hi[i] - O[i]) / D[i]; if (p > q) [p, q] = [q, p]; a = Math.max(a, p); b = Math.min(b, q); if (a > b) return best; }
  return { t: a, head: false };
}
/** a point on the held weapon, placed in the world where it appears on screen: the hands use a narrower lens than the world */
function lens(at) { const v = vcam.worldToLocal(W.gun.localToWorld(at.clone())), k = Math.tan(cam.fov * Math.PI / 360) / Math.tan(vcam.fov * Math.PI / 360); v.x *= k; v.y *= k; return cam.localToWorld(v); }
function muzzleOf(e) {
  if (e === G.me && W.gun) return lens(W.gun.userData.tip);
  if (e.body?.gun) { e.body.root.updateMatrixWorld(true); return e.body.gun.userData.tip.clone().applyMatrix4(e.body.gun.matrixWorld); } return new V3(e.pos.x, e.eye - .2, e.pos.z);
}
/** throws a spent case out of the weapon in your hands */
function eject(st, later = 0) {
  const u = W.gun.userData, me = G.me; if (!u.port || (W.ads > .8 && u.scoped)) return; if ((st.shells || u.pump) && !later) { setTimeout(() => G?.fx && !me.dead && W.gun.userData === u && eject(st, 1), 260); return; }
  const p = lens(u.port), rt = new V3(Math.cos(me.yaw), 0, -Math.sin(me.yaw)), f = aimDir(me.yaw, me.pitch), r = Math.random; p.addScaledVector(f, .02);
  G.fx.casing(p, rt.multiplyScalar(1.5 + r()).addScaledVector(f, -.3 + r() * .5).add(new V3(me.vel.x, 1.5 + r() * .9, me.vel.z)), st.shells ? 2 : u.pistol ? 1 : 0, me.pos.y);
}
function pull() {
  const me = G.me, st = W.st, i = me.slot; if (W.arm || W.cool > 0 || W.raise > .1 || me.dead) return;
  if (!st.melee) { if (W.reload > 0) { if (!st.shells || !W.ammo[i]) return; W.reload = 0; } if (W.ammo[i] <= 0) { if (!W.dry) sfx.dry(); W.dry = true; startReload(); return; } W.ammo[i]--; }
  W.cool = 60 / st.rpm; me.shots = (me.shots + 1) % 10000; W.swing = st.melee ? 1 : 0; W.bolt = 0; me.safe = 0;
  const spread = spreadNow(), hits = fire(me, st, me.yaw, me.pitch + W.rise, spread);
  if (st.melee) swish(me, null); else { sfx.shot(st.snd, st.quiet); G.fx.muzzle(muzzleOf(me), st.quiet ? .06 : .13, aimDir(me.yaw, me.pitch)); eject(st); const k = st.recoil * (me.crouch ? .75 : 1); W.kick = Math.min(1.6, W.kick + .55 + st.recoil * 9); W.rise += k * .65; me.pitch = clamp(me.pitch + k * .35, -1.5, 1.5); me.yaw += (Math.random() - .5) * k * .7; W.heat = Math.min(1, W.heat + .14); }
  for (const [id, [v, head]] of hits) { const t = G.ents.get(id), dmg = Math.round(v); hurtEvent(id, dmg, me, me.builds[i].gun, head); G.fx.number(new V3(t.pos.x, t.eye + .35, t.pos.z), dmg, head, $('nums')); hitmark(false); head ? sfx.head() : sfx.hit(); }
}
const swish = (e, pos) => (e.builds[e.slot].gun === 'machete' ? sfx.slash(pos) : sfx.swing(pos));
const spreadNow = () => { const me = G.me, st = W.st, sp = Math.hypot(me.vel.x, me.vel.z) / PLAYER.speed; return (lerp(st.spread, st.adsSpread, W.ads) * (1 + W.heat * .5)) * (1 + sp * .45) * (me.ground ? 1 : 1.7) * (me.crouch ? .8 : 1); };
const hitmark = kill => { const m = $('mark'); m.classList.toggle('kill', kill); m.style.opacity = 1; W.mark = kill ? .45 : .14; };

/* ---------- events: small facts every player hears about once ---------- */
function emit(...a) { const ev = [++G.seq, ...a]; G.events.push({ ev, at: now() }); handle(ev, G.link.id); }
const hurtEvent = (id, dmg, from, gun, head) => emit('d', id, dmg, from ? from.id : '', gun, head ? 1 : 0);
function handle(ev, src) {
  const [, type, a, b, c, d, e] = ev, me = G.me;
  if (type === 'd') { const t = G.ents.get(a); if (t && (t === me || (G.host && t.bot))) damage(t, num(b, 0, 400), String(c), String(d), !!e); }
  else if (type === 'k') killed(String(a), String(b), String(c), !!d);
  else if (type === 'g') { const n = ev.slice(3).map(v => num(v)), kind = NADE_IDS[n[7] | 0] || 'frag', m = makeGrenade(kind), who = G.ents.get(String(a)); if (who && who !== me) who.swing = 1; G.world.scene.add(m); G.nades.push({ own: String(a), team: n[0], pos: new V3(n[1], n[2], n[3]), vel: new V3(clamp(n[4], -25, 25), clamp(n[5], -25, 25), clamp(n[6], -25, 25)), t: NADES[kind].fuse, kind, mesh: m, mine: src === G.link.id }); }
  else if (type === 't') openTrap(num(a) | 0);
  else if (type === 'c') { const q = G.beasts[num(a) | 0]; if (q && G.host && q.state !== 'dead') { q.hp -= num(b, 0, 400); q.cool = Math.min(q.cool, .2); if (q.hp <= 0) { q.hp = 0; q.state = 'dead'; q.t = BACK; emit('x', q.i, String(c)); } } }
  else if (type === 'x') { const q = G.beasts[num(a) | 0], w = G.ents.get(String(b)); if (q && w) { feed(w, w.builds[w.slot].gun, WILD[q.kind].name, w === me); if (w === me) { hitmark(true); sfx.kill(); } } }
  else if (type === 'p') { const p = G.world.packs[a]; if (p) { p.back = now() + 14; if (src !== G.link.id) sfx.pick(); } }
}
function damage(t, dmg, from, gun, head) {
  if (t.dead || G.m.ph !== 'play' || now() < t.safe || G.world.inSpawn(t.team, t.pos)) return;
  const src = G.ents.get(from); t.hp -= dmg; if (t.bot && src && src !== t) { t.angry = from; t.think = 0; }
  if (gun === 'snake') t.held = now() + 1.1;
  if (t === G.me) { sfx.hurt(); $('hurt').style.opacity = clamp(dmg / 45, .35, 1); W.pain = .5; if (src && src !== t) { const a = Math.atan2(-(src.pos.x - t.pos.x), -(src.pos.z - t.pos.z)); $('dir').style.rotate = -angle(t.yaw, a) + 'rad'; $('dir').style.opacity = .85; W.dirT = .9; } }
  if (t.hp <= 0) { t.hp = 0; t.dead = true; t.d++; t.back = now() + (t.bot ? PLAYER.respawn + 1 : PLAYER.respawn); emit('k', t.id, from, gun, head ? 1 : 0); if (t === G.me) dieLocal(src, gun); }
}
/** ways to go that are nobody's gun */
const ENDS = { train: ['Hit by a train', 'You were hit by a train.'], croc: ['Eaten by a crocodile', 'A crocodile got you. Keep out of deep water, or shoot first.'], snake: ['Squeezed by an anaconda', 'An anaconda got you. They rest in the caves and by the great trees.'], pit: ['Fell on spikes', 'You fell into a spike pit. Look for square patches of leaves on the ground.'] };
function feed(who, how, whom, mine) {
  const r = el('div', mine ? 'mine' : ''); if (who) r.append(el('span', 't' + who.team, who.name)); r.append(el('em', '', Object.hasOwn(GUNS, how) ? GUNS[how].name : how)); r.append(typeof whom === 'string' ? el('span', '', whom) : el('span', 't' + whom.team, whom.name)); $('feed').append(r); while ($('feed').children.length > 5) $('feed').firstChild.remove(); setTimeout(() => r.remove(), 6000);
}
function killed(vic, att, gun, head) {
  const v = G.ents.get(vic), a = G.ents.get(att), me = G.me; if (!v) return;
  if (a && a !== v && (a === me || (G.host && a.bot))) a.k++;
  if (G.host && G.m.ph === 'play' && G.m.mode === 'tdm') { const t = a && a.team !== v.team ? a.team : 1 - v.team; G.m.sc[t]++; }
  if (a === me && v !== me) { hitmark(true); sfx.kill(); tip('You took out ' + v.name, 1.6); }
  feed(a && a !== v ? a : null, (Object.hasOwn(GUNS, gun) ? GUNS[gun].name : Object.hasOwn(ENDS, gun) ? ENDS[gun][0] : 'Grenade') + (head ? ', headshot' : ''), v, a === me || v === me);
}
function dieLocal(src, gun) { const me = G.me; putAway(); me.vine = null; W.how = Object.hasOwn(ENDS, gun) ? ENDS[gun][1] : ''; W.killer = src && src !== me ? src : null; G.state = 'dead'; G.diedAt = now(); me.body.root.visible = true; me.ghost.forEach(o => o.userData.m && (o.material = o.userData.m)); W.ads = 0; $('scope').hidden = true; tip(W.killer ? W.killer.name + ' got you with ' + (W.killer.name.endsWith('s') ? 'their ' : 'a ') + (GUNS[W.killer.builds[W.killer.slot].gun].name) : W.how, W.killer ? 2.5 : 4); }
/** a change of team waits until you come back, unless you have not joined in yet */
const myTeam = () => G.want ?? G.me.team;
function joinTeam() { if (G.want !== undefined) { G.me.team = G.want; G.want = undefined; } }
function spawnMe() {
  joinTeam();
  const me = G.me, p = G.world.spawnPoint(me.team); me.builds = [myBuild(S.primary), myBuild(S.secondary), myBuild(S.melee)]; me.vine = null; me.held = 0; me.pos.set(p.x, p.y, p.z); me.vel.set(0, 0, 0); me.yaw = p.yaw; me.pitch = 0; me.hp = PLAYER.hp; me.dead = false; me.crouch = false; me.lift = 0; me.safe = now() + 2; me.slot = 0; W.kind = S.nade; W.nades = NADES[W.kind].count; putAway(); W.dazzle = 0; W.rise = 0; me.builds.forEach((b, i) => { W.ammo[i] = stats(b).mag; }); selfBody(); G.state = 'play'; G.pending = false; for (const k in keys) keys[k] = false; show(null); lock();
}

/* ---------- input ---------- */
const keys = {}, mouse = { l: false, r: false }, canvasEl = $('view'); let locked = false, lockSeen = false;
async function lock() { $('resume').hidden = true; try { await canvasEl.requestPointerLock(); } catch { /* handled below */ } setTimeout(() => { if (G?.state === 'play' && !locked && !panel) $('resume').hidden = false; }, 350); }
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvasEl; lockSeen ||= locked; if (locked) $('resume').hidden = true; else { mouse.l = mouse.r = false; for (const k in keys) keys[k] = false; if (G?.state === 'play' && !panel) { if (G.m.ph === 'play') show('pause'); } } });
const down = id => S.keys[id].some(c => c && keys[c]);
let hop = false; // a jump from something that cannot be held, such as the wheel
/** a key, mouse button or wheel click during play. Returns false when it is not set to anything */
function press(code) {
  const id = actionOf(S.keys, code); if (!id) return false; const first = !keys[code]; keys[code] = true; if (!first) return true; const slots = ['primary', 'secondary', 'melee'];
  if (id === 'fire') { mouse.l = mouse.click = true; W.dry = false; } else if (id === 'aim') { if (W.arm && !W.arm.go) putAway(); else mouse.r = true; } else if (id === 'jump') hop = true; else if (id === 'reload') startReload(); else if (id === 'grenade') ready();
  else if (id === 'last') swap(W.last); else if (id === 'next' || id === 'previous') swap((G.me.slot + (id === 'next' ? 1 : 2)) % 3); else if (slots.includes(id)) swap(slots.indexOf(id)); return true;
}
function release(code) { keys[code] = false; if (!down('fire')) mouse.l = false; if (!down('aim')) mouse.r = false; if (W.arm && !down('grenade')) W.arm.go = true; if (!down('scores')) $('board').hidden = true; }
/** the score table also opens while you wait to come back */
function peek(code) { if (!G || G.state === 'choose' || panel === 'settings' || actionOf(S.keys, code) !== 'scores') return false; if (!keys[code]) { board(); $('board').hidden = false; } keys[code] = true; return true; }
const active = () => G && G.state === 'play' && !panel && (locked || G.free);
addEventListener('mousemove', e => { if (!active()) return; const z = W.ads > .3 ? 1 / lerp(1, W.st.zoom, W.ads) : 1, k = .0021 * S.sens * z; G.me.yaw -= clamp(e.movementX, -250, 250) * k; G.me.pitch = clamp(G.me.pitch - clamp(e.movementY, -250, 250) * k, -1.52, 1.52); W.swayX += e.movementX * .00003; W.swayY += e.movementY * .00003; });
addEventListener('mousedown', e => { const c = 'Mouse' + e.button; if (G && e.button) e.preventDefault(); if (active()) peek(c) || press(c); });
addEventListener('mouseup', e => { if (G && e.button > 2) e.preventDefault(); release('Mouse' + e.button); }); // side buttons would leave the page
addEventListener('contextmenu', e => { if (G) e.preventDefault(); });
addEventListener('wheel', e => { if (!active() || !e.deltaY) return; const c = e.deltaY > 0 ? 'WheelDown' : 'WheelUp'; press(c); keys[c] = false; }, { passive: true });
addEventListener('keydown', e => {
  if (e.target.matches?.('input')) return; if (peek(e.code)) { e.preventDefault(); return; }
  if (!active()) { if ((e.code === 'Space' || e.code === 'Enter') && panel === 'weapons' && G && !$('deploy').disabled && !e.repeat && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); $('deploy').click(); } return; }
  if (e.repeat ? actionOf(S.keys, e.code) : press(e.code)) e.preventDefault(); else if (e.ctrlKey) e.preventDefault();
});
addEventListener('keyup', e => { if (active() && actionOf(S.keys, e.code)) e.preventDefault(); release(e.code); });
$('resumeBtn').onclick = () => lock();
const PULL = .24; // seconds from belt to shoulder
/** takes a grenade in hand. It leaves when the key comes up */
function ready() {
  const me = G.me; if (W.arm || !W.nades || me.dead || G.m.ph !== 'play') return; const rig = new THREE.Group(), held = makeGrenade(W.kind); held.scale.setScalar(.42); held.position.set(-.004, .012, -.004); held.rotation.set(-.35, 2.6, 0); rig.add(throwArm(me.team), held);
  rig.traverse(o => { o.layers.set(1); o.receiveShadow = o.castShadow = false; o.frustumCulled = false; }); vm.add(rig); W.arm = { t: 0, go: false, done: false, rig, held }; if (!W.st.shells) W.reload = 0; sfx.pin();
}
function putAway() { if (!W.arm) return; vm.remove(W.arm.rig); W.arm = null; arc.visible = false; }
/** where a throw starts and how fast it goes */
function toss() {
  const me = G.me, d = aimDir(me.yaw, me.pitch), pos = new V3(me.pos.x + d.x * .5 + Math.cos(me.yaw) * .16, me.eye - .04, me.pos.z + d.z * .5 - Math.sin(me.yaw) * .16); if (G.world.hit(pos.x, pos.y - .08, pos.z, .08, .16, me.team)) pos.set(me.pos.x, me.eye, me.pos.z);
  return { pos, vel: new V3(d.x * 15 + me.vel.x * .4, d.y * 15 + 3.5, d.z * 15 + me.vel.z * .4), team: me.team };
}
function throwing(dt, on) {
  const A = W.arm; if (!A) return; A.t += dt; if (!on && !A.done && !A.go) { putAway(); return; }
  if (A.done) { if (A.t > .36) putAway(); return; }
  if (A.go && A.t >= PULL) { const { pos, vel } = toss(), me = G.me; emit('g', me.id, me.team, ...[pos.x, pos.y, pos.z, vel.x, vel.y, vel.z].map(r2), NADE_IDS.indexOf(W.kind)); W.nades--; A.done = true; A.t = 0; arc.visible = false; sfx.swing(); return; }
  if (A.t < PULL) return; const n = toss(), o = new THREE.Object3D(); let k = 0, hits = 0; // walk the throw ahead of time, up to its second bounce
  for (let i = 0; i < NADES[W.kind].fuse * 60 && k < 47 && hits < 2; i++) { if (fly(n, 1 / 60)) hits++; if (i % 3 === 2) { o.position.copy(n.pos); o.scale.setScalar(.014 + n.pos.distanceTo(cam.position) * .0042); o.updateMatrix(); arc.setMatrixAt(k++, o.matrix); } }
  o.position.copy(n.pos); o.scale.set(.32, .03, .32); o.updateMatrix(); arc.setMatrixAt(k++, o.matrix); arc.count = k; arc.instanceMatrix.needsUpdate = true; arc.visible = true;
}

/* ---------- simulation ---------- */
/** Hand over hand on a vine: up is 1, 0 or -1. Returns false when not on one. */
function climb(e, dt, jump, up) {
  const c = now() < (e.free || 0) ? null : G.world.climbAt(e.pos, e.vine ? 1.25 : e.bot ? 1.3 : .85), v = e.vel;
  if (!c || !(e.vine === c || up > 0) || e.dead) { if (e.vine) e.free = now() + .35; e.vine = null; return false; }
  const over = e.pos.y >= c.y1 + .02; if (!e.vine && over) { e.free = now() + .8; return false; } e.vine = c; // stepping off the deck is a drop, not a climb
  if (jump) { v.set(-c.dx * 4.5, 4.5, -c.dz * 4.5); e.vine = null; e.free = now() + .5; return false; }
  if (over) { v.set(c.dx * 3.6, Math.max(0, (c.y1 + .12 - e.pos.y) * 8), c.dz * 3.6); G.world.move(e, dt, .36, e.tall); if (Math.hypot(e.pos.x - c.x, e.pos.z - c.z) > .85) { e.vine = null; e.free = now() + .5; } return true; }
  v.set((c.x - e.pos.x) * 9, up * (up < 0 ? 4.6 : 3.4), (c.z - e.pos.z) * 9); G.world.move(e, dt, .36, e.tall); e.climbed = (e.climbed || 0) + Math.abs(up) * dt; if (e.climbed > .38) { e.climbed = 0; sfx.rustle(e === G.me ? null : e.pos); }
  if (e.ground && up <= 0) { e.vine = null; e.free = now() + .3; } return true;
}
function walk(e, dt, wx, wz, jump, speed, up = 0) { // shared by the player and bots
  if (climb(e, dt, jump, up)) return; if (now() < e.held) { speed *= .25; jump = false; } if (G.world.inWater(e.pos)) speed *= .58;
  const v = e.vel, sp = speed * (e.crouch ? .5 : 1), l = Math.hypot(wx, wz); if (l > 1) { wx /= l; wz /= l; }
  const k = 1 - Math.exp(-dt * (e.ground ? 13 : 2.2)); v.x += (wx * sp - v.x) * k; v.z += (wz * sp - v.z) * k; v.y -= GRAV * dt;
  if (jump && e.ground) { v.y = 8.3; e.ground = false; } const land = G.world.move(e, dt, .36, e.tall); if (land > 5 && e.body) sfx.step(e === G.me ? null : e.pos);
  if (e.ground && l > .1) { e.stepAt = (e.stepAt || 0) + Math.hypot(v.x, v.z) * dt; if (e.stepAt > 2.3) { e.stepAt = 0; sfx.step(e === G.me ? null : e.pos); } }
}
function playMe(dt) {
  const me = G.me, on = active(), st = W.st, f = on ? down('forward') - down('back') : 0, s = on ? down('right') - down('left') : 0;
  const want = on && down('crouch'); if (want) me.crouch = true; else if (me.crouch && !G.world.hit(me.pos.x, me.pos.y + .01, me.pos.z, .35, 1.8, me.team)) me.crouch = false;
  const sy = Math.sin(me.yaw), cy = Math.cos(me.yaw), vine = me.vine || G.world.climbAt(me.pos, .85), up = !vine || (!me.vine && f > 0 && me.ground && -sy * (vine.x - me.pos.x + vine.dx * .5) - cy * (vine.z - me.pos.z + vine.dz * .5) < .1) ? 0 : f; walk(me, dt, -sy * f + cy * s, -cy * f - sy * s, on && (hop || down('jump')), PLAYER.speed * st.move * lerp(1, .6, W.ads), up); hop = false;
  me.lift = (me.lift || 0) * Math.exp(-dt * 14);
  W.cool -= dt; W.raise = Math.max(0, W.raise - dt); throwing(dt, on); W.rise *= Math.exp(-dt * 7); W.heat = Math.max(0, W.heat - dt * 1.8); W.swing = Math.max(0, W.swing - dt * 3); W.bolt = Math.min(1, W.bolt + dt / Math.max(.09, Math.min(.8, 60 / st.rpm * .8)));
  if (W.reload > 0) { W.reload -= dt; if (W.reload <= 0) { if (st.shells) { W.ammo[me.slot]++; sfx.click(); if (W.ammo[me.slot] < st.mag) W.reload = W.reloadMax; } else W.ammo[me.slot] = st.mag; } }
  const canAim = on && mouse.r && !W.arm && !st.melee && !(W.reload > 0 && !st.shells) && W.raise < .1 && !(st.name.startsWith('Longbow') && W.bolt < .5); W.ads = clamp(W.ads + (canAim ? 1 : -1) * dt / st.adsTime, 0, 1);
  if (on && (st.auto || st.melee ? mouse.l : mouse.click)) pull(); mouse.click = false;
  for (const p of G.world.packs) if (now() > p.back && Math.hypot(p.x - me.pos.x, p.z - me.pos.z) < 1 && Math.abs(p.y - me.pos.y) < 1.2) grab(me, p);
  if (G.world.inSpawn(me.team, me.pos)) { me.hp = PLAYER.hp; me.builds.forEach((b, i) => { if (i !== me.slot || !W.reload) W.ammo[i] = Math.max(W.ammo[i], stats(b).mag); }); W.nades = NADES[W.kind].count; }
}
function grab(e, p) {
  if (p.kind === 'health') { if (e.hp >= PLAYER.hp) return; e.hp = Math.min(PLAYER.hp, e.hp + 75); }
  else if (e === G.me) { const full = e.builds.every((b, i) => W.ammo[i] >= stats(b).mag); if (full && W.nades >= NADES[W.kind].count) return; e.builds.forEach((b, i) => { W.ammo[i] = stats(b).mag; }); W.nades = NADES[W.kind].count; W.reload = 0; } else return;
  p.back = now() + 14; emit('p', p.i); if (e === G.me) sfx.pick();
}
/** moves a grenade one step and says how hard it hit something, or 0 */
function fly(n, dt) {
  let hard = 0; n.vel.y -= GRAV * .8 * dt;
  for (const a of ['x', 'y', 'z']) { n.pos[a] += n.vel[a] * dt; if (G.world.hit(n.pos.x, n.pos.y - .08, n.pos.z, .08, .16, n.team)) { n.pos[a] -= n.vel[a] * dt; hard = Math.max(hard, Math.abs(n.vel[a])); n.vel[a] *= -.42; if (a === 'y') { n.vel.x *= .75; n.vel.z *= .75; } } }
  return hard > 2.5 ? hard : 0;
}
/** true when nothing solid and no smoke is in the way */
function sees(a, b) {
  if (!G.world.clear(a, b)) return false; const d = b.clone().sub(a), l = d.length() || 1; d.divideScalar(l);
  return !G.smokes.some(s => { const c = new V3(s.pos.x, s.pos.y + 1.2, s.pos.z), t = clamp(c.clone().sub(a).dot(d), 0, l); return s.age > .5 && s.age < NADES.smoke.lasts && c.distanceTo(a.clone().addScaledVector(d, t)) < NADES.smoke.radius * .72; });
}
function dazzle(n) {
  G.fx.bang(n.pos); sfx.bang(n.pos); const me = G.me, from = new V3(n.pos.x, n.pos.y + .15, n.pos.z);
  for (const t of G.ents.values()) {
    if (t.dead || (t !== me && !(G.host && t.bot)) || (t.team === n.team && t.id !== n.own)) continue; const eye = new V3(t.pos.x, t.eye, t.pos.z), d = eye.distanceTo(n.pos); if (d > NADES.stun.radius || !sees(from, eye)) continue;
    const facing = aimDir(t.yaw, t.pitch || 0).dot(n.pos.clone().sub(eye).normalize()), k = clamp(1.25 - d / NADES.stun.radius, 0, 1) * (facing > .25 ? 1 : .35); if (t === me) { W.dazzle = Math.max(W.dazzle, k); sfx.ringing(k); } else t.stun = now() + NADES.stun.lasts * k;
  }
}
function nades(dt) {
  for (const s of G.smokes) { s.age += dt; if (s.age < NADES.smoke.lasts - 2 && (s.due -= dt) <= 0) { s.due = .11; G.fx.cloud(s.pos, NADES.smoke.radius); } } G.smokes = G.smokes.filter(s => s.age < NADES.smoke.lasts);
  for (const n of G.nades) {
    n.t -= dt;
    let hit = false; for (n.owed = (n.owed || 0) + dt; n.owed >= 1 / 60; n.owed -= 1 / 60) if (fly(n, 1 / 60)) hit = true; if (hit) sfx.bounce(n.pos); // fixed steps, so it lands where the arc said and in the same place for everyone
    n.mesh.position.copy(n.pos); n.mesh.rotation.x += n.vel.z * dt * 2; n.mesh.rotation.z -= n.vel.x * dt * 2; if (Math.random() < .5) G.fx.spawn(n.pos.x, n.pos.y + .1, n.pos.z, 0, .5, 0, .02, .6, 0xe8dcc0, .08);
    if (n.t > 0) continue; n.done = true; G.world.scene.remove(n.mesh);
    if (n.kind === 'smoke') { G.smokes.push({ pos: n.pos.clone(), age: 0, due: .1 }); G.fx.cloud(n.pos, NADES.smoke.radius * .8, 18); sfx.hiss(n.pos); continue; } if (n.kind === 'stun') { dazzle(n); continue; }
    G.fx.boom(n.pos); sfx.boom(n.pos);
    const own = G.ents.get(n.own); if (n.mine && own) for (const b of G.beasts) { const d = b.near(n.pos); if (d < 5.5 && b.state !== 'dead') hitBeast(b, Math.round(135 * (1 - d / 6.5)), own, b.pos.clone().setY(b.pos.y + .7)); }
    for (const t of G.ents.values()) {
      const c = new V3(t.pos.x, t.pos.y + .9, t.pos.z), d = c.distanceTo(n.pos); if (d > 5.5 || t.dead || !G.world.clear(new V3(n.pos.x, n.pos.y + .15, n.pos.z), c)) continue;
      if (t === G.me) { t.vel.addScaledVector(c.clone().sub(n.pos).normalize(), 9 * (1 - d / 6)); t.ground = false; }
      if (!n.mine || (t.team === n.team && t.id !== n.own)) continue; const v = Math.round(135 * (1 - d / 6.5) * (t.id === n.own ? .5 : 1)); hurtEvent(t.id, v, own, 'grenade', 0); if (own === G.me && t !== G.me) { G.fx.number(new V3(t.pos.x, t.eye + .3, t.pos.z), v, false, $('nums')); hitmark(false); sfx.hit(); }
    }
  }
  G.nades = G.nades.filter(n => !n.done);
}
function trains(dt) {
  const d = G.world.def; if (!d.trains) return; const t = G.m.el;
  d.trains.forEach((r, k) => { const x = d.trainAt(k, t); r.g.visible = x !== null; if (x === null) { r.x = undefined; if (d.trainWarn(k, t) && !(now() < r.warn)) { r.warn = now() + 5; sfx.horn({ x: r.s * -34, y: 1, z: 6.5 * r.s }); } return; }
    r.x = r.x === undefined || Math.abs(r.x - x) > 12 ? x : r.x + (x - r.x) * Math.min(1, dt * 12); r.g.position.x = r.x; if (!(now() < r.rum)) { r.rum = now() + .16; sfx.train({ x: clamp(G.me.pos.x, r.x - 16, r.x + 16), y: 0, z: 6.5 * r.s }); }
    for (const e of G.ents.values()) if (!e.dead && (e === G.me || (G.host && e.bot)) && Math.abs(e.pos.x - r.x) < 16.2 && Math.abs(e.pos.z - 6.5 * r.s) < 1.75 && e.pos.y < 2) { e.vel.set(r.s * 18, 7, 0); hurtEvent(e.id, 400, null, 'train', 0); } });
}

/* ---------- the jungle's own dangers ---------- */
const OPEN = 8; // seconds a pit stays open
function openTrap(i) {
  const q = G.traps[i]; if (!q || q.box.open) return; q.box.open = true; q.open = now() + OPEN; const c = G.world.stage.covers?.[i]; if (c) c.want = 1; const [x, z] = q.at; sfx.snap({ x, y: 0, z });
  for (let k = 0; k < 26; k++) G.fx.spawn(x + (Math.random() - .5) * 2.4, .05, z + (Math.random() - .5) * 2.4, (Math.random() - .5) * 2, 1 + Math.random() * 2, (Math.random() - .5) * 2, .05 + Math.random() * .05, .7 + Math.random() * .6, Math.random() < .5 ? 0x5a7030 : 0x8a7038, 0, 6);
}
function pits(dt) {
  G.traps.forEach((q, i) => { if (q.box.open && now() > q.open && ![...G.ents.values()].some(e => !e.dead && e.pos.y < .1 && G.world.overPit(e.pos.x, e.pos.z, .4) === i + 1)) { q.box.open = false; const c = G.world.stage.covers?.[i]; if (c) c.want = 0; } });
  for (const e of G.ents.values()) {
    if (e.dead || !(e === G.me || (G.host && e.bot))) continue; const i = G.world.overPit(e.pos.x, e.pos.z, -.1) - 1, q = G.traps[i];
    if (!q || Math.abs(e.pos.y) > .06 || q.box.open) e.creak = 0; else if ((e.creak = (e.creak || 0) + dt) > .16) emit('t', i);
    if (q && e.pos.y < -2.2 && !(now() < e.spiked)) { e.spiked = now() + .4; hurtEvent(e.id, 400, null, 'pit', 0); }
  }
}
/** run by the host */
function hunt(dt) {
  if (!G.beasts.length || G.m.ph !== 'play') return; const all = [...G.ents.values()]; for (const e of all) e.hunted = !G.world.inSpawn(e.team, e.pos) && !(now() < e.safe);
  for (const b of G.beasts) b.think(dt, all, (p, dmg) => hurtEvent(p.id, dmg, null, b.kind, 0));
}
function wild(dt) {
  for (const b of G.beasts) { b.draw(dt, now()); if (b.state === 'bite' && b.was !== 'bite') { sfx[b.kind](b.pos); if (b.kind === 'croc') splash(b.pos, 14); } b.was = b.state; }
  if (G.world.def.river) for (const e of G.ents.values()) { const w = !e.dead && G.world.inWater(e.pos), y = G.world.def.level; if (w && !e.wet) { splash(e.pos, 12); } e.wet = w; if (w && Math.random() < dt * 7 && Math.hypot(e.vel.x || e.vx || 0, e.vel.z || e.vz || 0) > 1) G.fx.spawn(e.pos.x + (Math.random() - .5) * .6, y + .05, e.pos.z + (Math.random() - .5) * .6, 0, .7, 0, .07, .4, 0xdfe8d8, .3, 3); }
}
function splash(p, n) { const y = G.world.def.level; sfx.splash({ x: p.x, y, z: p.z }); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283; G.fx.spawn(p.x + Math.cos(a) * .3, y + .05, p.z + Math.sin(a) * .3, Math.cos(a) * 1.6, 2 + Math.random() * 2.2, Math.sin(a) * 1.6, .05 + Math.random() * .07, .5 + Math.random() * .3, 0xe4ece0, .25, 9); } }

/* ---------- bots, run by the host ---------- */
function bots(dt) {
  const m = G.m, humans = [...G.ents.values()].filter(e => !e.bot);
  const on = [0, 1].map(t => humans.filter(h => h.team === t).length), full = Math.max(m.size, ...on); // both sides are filled up to the same number
  for (const t of [0, 1]) { const mine = G.bots.filter(b => b.team === t), want = m.bots ? full - on[t] : 0; if (mine.length < want) addBot(t); else if (mine.length > want) { const b = mine[mine.length - 1]; b.hide(); G.ents.delete(b.id); G.bots.splice(G.bots.indexOf(b), 1); } }
  for (const b of G.bots) {
    if (b.dead) { if (now() > b.back && m.ph === 'play') spawnBot(b); continue; } if (m.ph !== 'play') { walk(b, dt, 0, 0, false, 0); continue; }
    const st = b.st, eye = new V3(b.pos.x, b.eye, b.pos.z);
    if ((b.think -= dt) <= 0) {
      b.think = .22 + Math.random() * .1; let best = null, bd = 48;
      for (const t of G.ents.values()) { if (t.team === b.team || t.dead || G.world.inSpawn(t.team, t.pos)) continue; const d = t.pos.distanceTo(b.pos), a = Math.abs(angle(b.yaw, Math.atan2(-(t.pos.x - b.pos.x), -(t.pos.z - b.pos.z)))); if (d < bd && (a < 1.15 || d < 5 || t.id === b.angry || t === b.tgt) && now() > (b.stun || 0) && sees(eye, new V3(t.pos.x, t.eye - .15, t.pos.z))) { bd = d; best = t; } }
      if (best !== b.tgt) b.saw = now(); b.tgt = best; b.err = [(Math.random() - .5) * .085, (Math.random() - .5) * .05]; if (Math.random() < .3) b.str = Math.random() < .5 ? -1 : 1;
      if (now() > b.replan || !b.path) { b.replan = now() + 2.5 + Math.random() * 2; b.path = G.world.path(b.pos, botGoal(b), b.team); b.pi = 1; }
    }
    let wx = 0, wz = 0, jump = false, up = 0, ty = b.yaw, tp = 0; const n = b.path?.[b.pi];
    if (n) { const dx = n.x - b.pos.x, dz = n.z - b.pos.z, d = Math.hypot(dx, dz); if (d < .45 && Math.abs(n.y - b.pos.y) < 1.2) b.pi++; wx = dx / (d || 1); wz = dz / (d || 1); ty = Math.atan2(-dx, -dz); if (b.vine || n.y - b.pos.y > 1.4) up = 1; else if (n.y - b.pos.y > .6 && d < 1.3) jump = true; }
    b.stuck = Math.hypot(b.pos.x - (b.lx ?? 0), b.pos.z - (b.lz ?? 0)) < .02 && n ? (b.stuck || 0) + dt : 0; b.lx = b.pos.x; b.lz = b.pos.z; if (b.vine) { b.stuck = 0; jump = false; up = 1; } if (b.stuck > .35) jump = true; if (b.stuck > 1.2) { b.path = null; b.stuck = 0; }
    b.cool -= dt; if (b.rel > 0 && (b.rel -= dt) <= 0) b.ammo = st.mag;
    const t = b.tgt; if (t && !t.dead) {
      const dx = t.pos.x - b.pos.x, dy = t.eye - .35 - b.eye, dz = t.pos.z - b.pos.z, d = Math.hypot(dx, dz), carry = m.mode === 'ctf' && m.f[1 - b.team][1] === b.id; ty = Math.atan2(-dx, -dz) + b.err[0]; tp = Math.atan2(dy, d) + b.err[1];
      if (!carry && d < st.range * .9) { const near = st.range < 12 && d > 4 ? .8 : 0; wx = Math.cos(ty) * b.str * .7 - Math.sin(ty) * near; wz = -Math.sin(ty) * b.str * .7 - Math.cos(ty) * near; if (b.stuck > .2) b.str *= -1; }
      if (now() - b.saw > .4 && now() > (b.stun || 0) && Math.abs(angle(b.yaw, ty)) < .14 && b.cool <= 0 && !(b.rel > 0)) {
        if (b.ammo-- <= 0) b.rel = st.reload * (st.shells ? 4 : 1); else { b.cool = 60 / st.rpm * (st.auto ? 1.25 : 1.5); if (st.auto && Math.random() < .13) b.cool += .4; b.shots = (b.shots + 1) % 10000; for (const [id, [v, h]] of fire(b, st, b.yaw, b.pitch, lerp(st.spread, st.adsSpread, .55) + .012)) hurtEvent(id, Math.round(v * .72), b, b.builds[0].gun, h); shotFx(b, st, false); }
      }
      if (d < 20 && d > 7 && Math.random() < dt * .07) emit('g', b.id, b.team, r2(b.pos.x), r2(b.eye), r2(b.pos.z), r2(dx / d * 11), 5, r2(dz / d * 11), Math.random() < .7 ? 0 : 1 + (Math.random() * 2 | 0));
    }
    b.yaw += clamp(angle(b.yaw, ty), -dt * 5.5, dt * 5.5); b.pitch += clamp(tp - b.pitch, -dt * 4, dt * 4); walk(b, dt, wx, wz, jump, PLAYER.speed * .86 * st.move, up);
    for (const p of G.world.packs) if (p.kind === 'health' && now() > p.back && Math.hypot(p.x - b.pos.x, p.z - b.pos.z) < 1 && Math.abs(p.y - b.pos.y) < 1.2) grab(b, p);
  }
}
function addBot(team) { const used = G.bots.map(b => b.n), n = BOT_NAMES.findIndex((_, i) => !used.includes(i)); const b = new Ent('bot' + n, team, n % LOOKS); Object.assign(b, { n, bot: true, name: BOT_NAMES[n], shots: 0, think: 0, replan: 0, cool: 0, str: 1, err: [0, 0], saw: 0 }); G.ents.set(b.id, b); G.bots.push(b); b.show(G.world.scene); spawnBot(b); }
function spawnBot(b) { const p = G.world.spawnPoint(b.team), g = ['kestrel', 'volkov', 'hornet', 'ridgeback', 'bulwark', 'longbow'][Math.random() * 5.6 | 0]; b.builds = [build(g, { skin: Math.random() < .4 ? 'team' : 'stock', optic: ['iron', 'dot'][Math.random() * 2 | 0] }), build('warden'), build('machete')]; b.vine = null; b.held = 0; b.st = stats(b.builds[0]); b.ammo = b.st.mag; b.pos.set(p.x, p.y, p.z); b.vel.set(0, 0, 0); b.yaw = p.yaw; b.hp = PLAYER.hp; b.dead = false; b.path = null; b.tgt = null; b.angry = null; b.safe = now() + 1.5; b.body?.hold(b.builds[0]); }
function botGoal(b) {
  const m = G.m, j = r => (Math.random() - .5) * r;
  if (b.hp < 55) { let best = null, bd = 25; for (const p of G.world.packs) { const d = Math.hypot(p.x - b.pos.x, p.z - b.pos.z); if (p.kind === 'health' && now() > p.back && d < bd) { bd = d; best = p; } } if (best) return best; }
  if (m.mode === 'koth') return { x: j(5), y: .4, z: j(5) };
  if (m.mode === 'ctf') { const own = m.f[b.team], foe = m.f[1 - b.team], pos = (f, t) => f[0] ? { x: f[2], y: f[3], z: f[4] } : flagHome(t); if (foe[1] === b.id) return flagHome(b.team); if (own[0]) { const c = G.ents.get(own[1]); return c && !c.dead ? c.pos : pos(own, b.team); } if (b.n % 4 === 3) { const h = flagHome(b.team); return { x: h.x * .75, y: h.y, z: h.z + j(8) }; } if (foe[0] === 1) return G.ents.get(foe[1])?.pos || flagHome(1 - b.team); return pos(foe, 1 - b.team); }
  const tops = G.world.def.climbs; if (tops && Math.random() < .16) { const c = tops[Math.random() * tops.length | 0]; return { x: c.x + c.dx * 2.2, y: c.y1, z: c.z + c.dz * 2.2 }; } // a look round from up high
  const foes = [...G.ents.values()].filter(e => e.team !== b.team && !e.dead && !G.world.inSpawn(e.team, e.pos)); if (foes.length && Math.random() < .7) return foes[Math.random() * foes.length | 0].pos; return { x: j(26), y: .4, z: j(G.world.bounds[1] * 1.5) };
}

/* ---------- match rules, run by the host ---------- */
function rules(dt) {
  const m = G.m, M = MODES[m.mode], live = [...G.ents.values()].filter(e => !e.dead); m.el += dt; m.left -= dt;
  if (m.ph === 'end') { if (m.left <= 0) { const v = {}; for (const id in G.votes) v[G.votes[id]] = (v[G.votes[id]] || 0) + 1; const ids = Object.keys(MAPS), rest = ids[(ids.indexOf(m.map) + 1) % ids.length], next = Object.keys(v).sort((a, b) => v[b] - v[a])[0] || rest; G.m = { ...freshMatch(next, m.mode, m.size, m.bots), id: m.id + 1 }; } return; }
  if (m.mode === 'koth') {
    const p = G.world.point, on = [0, 0]; for (const e of live) if (Math.hypot(e.pos.x, e.pos.z) < 4.4 && Math.abs(e.pos.y - p.y) < 2.2) on[e.team]++;
    const t = on[0] && !on[1] ? 0 : on[1] && !on[0] ? 1 : -1; let [own, pr, by] = m.pt;
    if (t >= 0 && t !== own) { if (by !== t && pr > 0) pr -= dt / 3; else { by = t; pr += dt / (7 / Math.min(3, on[t])); } if (pr >= 1) { own = t; pr = 0; by = -1; } } else if (!(on[0] && on[1])) pr = Math.max(0, pr - dt / 6);
    m.pt = [own, Math.max(0, pr), by]; if (own >= 0 && !(on[1 - own] && m.sc[own] >= M.goal - .5)) m.sc[own] = Math.min(M.goal, m.sc[own] + dt);
  }
  if (m.mode === 'ctf') for (const t of [0, 1]) {
    const f = m.f[t], home = flagHome(t);
    if (f[0] === 1) { const c = G.ents.get(f[1]); if (!c || c.dead) { m.f[t] = [2, '', f[2], G.world.floorBelow(f[2], f[3] + .3, f[4], .2), f[4]]; G['drop' + t] = 20; if (f[3] < -1 && G.mapId === 'metro') m.f[t][4] = Math.sign(f[4]) * 3, m.f[t][3] = 0; if (f[3] < -2 && G.world.overPit(f[2], f[4])) m.f[t] = [0, '', 0, 0, 0]; } else { f[2] = c.pos.x; f[3] = c.pos.y; f[4] = c.pos.z; const o = flagHome(1 - t); if (m.f[1 - t][0] === 0 && c.pos.distanceTo(o) < 2.2) { m.sc[1 - t]++; m.f[t] = [0, '', 0, 0, 0]; } } continue; }
    const at = f[0] ? new V3(f[2], f[3], f[4]) : home; if (f[0] === 2 && (G['drop' + t] -= dt) <= 0) { m.f[t] = [0, '', 0, 0, 0]; continue; }
    for (const e of live) if (e.pos.distanceTo(at) < 1.5) { if (e.team !== t) { m.f[t] = [1, e.id, e.pos.x, e.pos.y, e.pos.z]; break; } if (f[0] === 2) { m.f[t] = [0, '', 0, 0, 0]; break; } }
  }
  const lead = m.sc[0] === m.sc[1] ? -1 : m.sc[0] > m.sc[1] ? 0 : 1; if (m.sc[0] >= M.goal || m.sc[1] >= M.goal || m.left <= 0) { m.ph = 'end'; m.win = lead; m.left = 15; G.votes = {}; }
}

/* ---------- networking glue ---------- */
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000, flags = e => (e.ground ? 1 : 0) | (e.crouch ? 2 : 0) | (e.dead ? 4 : 0);
function publish(force) {
  const t = now(); if (!force && t - G.sent < .045) return; G.sent = t; const me = G.me; G.events = G.events.filter(e => t - e.at < 1.2);
  const o = { n: me.name, t: me.team, st: me.style, w: me.builds.map(pack), k: [me.k, me.d], s: [Math.round(t * 1000), r2(me.pos.x), r2(me.pos.y), r2(me.pos.z), r3(me.yaw), r3(me.pitch), Math.ceil(me.hp), flags(me), me.slot, me.shots], e: G.events.map(e => e.ev), v: G.vote || '' };
  if (G.host) { if (force || t - (G.sentM || 0) > .2 || G.m.ph !== G.sentPh || G.m.id !== G.sentId) { G.sentM = t; G.sentPh = G.m.ph; G.sentId = G.m.id; const m = G.m; o.m = { ...m, left: r2(m.left), el: r2(m.el), sc: m.sc.map(v => Math.round(v * 10) / 10), pt: m.pt.map(r2), f: m.f.map(f => f.map(v => typeof v === 'number' ? r2(v) : v)) }; }
    o.b = G.bots.map(b => [b.n, b.team, b.builds[0].gun, b.builds[0].skin, b.builds[0].optic, r2(b.pos.x), r2(b.pos.y), r2(b.pos.z), r2(b.yaw), r2(b.pitch), Math.ceil(b.hp), flags(b), b.shots, b.k, b.d]); if (G.beasts?.length) o.a = G.beasts.map(b => b.pack().map(r2)); }
  G.link.set(o);
}
function sample(e, t, x, y, z, yaw, pitch, hp, fl, slot, shots) { // store one remote update for smooth playback
  t = num(t, 0, 1e12) / 1000; const l = e.buf[e.buf.length - 1]; if (l && t <= l.t) return; const here = now(); e.off = Math.min(e.off + .0004, here - t); if (here - t - e.off > 3) e.off = here - t;
  e.buf.push({ t, x: num(x), y: num(y), z: num(z), yaw: num(yaw), pitch: num(pitch, -1.6, 1.6) }); if (e.buf.length > 30) e.buf.shift();
  e.hp = num(hp, 0, PLAYER.hp); fl = num(fl) | 0; e.ground = !!(fl & 1); e.crouch = !!(fl & 2); const dead = !!(fl & 4); if (e.dead && !dead) e.buf.splice(0, e.buf.length - 1); e.dead = dead;
  slot = clamp(num(slot) | 0, 0, 2); if (slot !== e.slot || e.dirty) { e.slot = slot; e.dirty = false; e.body?.hold(e.builds[slot]); }
  shots = num(shots) | 0; if (e.shots >= 0 && shots !== e.shots && !dead) { const n = Math.min(3, (shots - e.shots + 10000) % 10000); for (let i = 0; i < n; i++) shotFx(e, stats(e.builds[slot]), true); } e.shots = shots;
}
function shotFx(e, st, trace) { e.swing = 1; const p = muzzleOf(e); if (st.melee) { swish(e, e.pos); return; } sfx.shot(st.snd, st.quiet, e.pos); G.fx.muzzle(p, st.quiet ? .08 : .3, aimDir(e.yaw, e.pitch)); if (!trace) return; const o = new V3(e.pos.x, e.eye, e.pos.z); for (let i = 0; i < Math.min(4, st.pellets || 1); i++) { const s = st.pellets > 1 ? .05 : .015, d = aimDir(e.yaw + (Math.random() - .5) * s, e.pitch + (Math.random() - .5) * s), w = G.world.ray(o, d, 120), end = o.clone().addScaledVector(d, w.t); if (!st.quiet) G.fx.tracer(p, end); if (w.n) G.fx.impact(end, w.n); } }
function receive() {
  const here = new Set([G.me.id]); G.votes[G.me.id] = G.vote; if (!G.vote) delete G.votes[G.me.id];
  for (const { id, me, p } of G.link.peers()) {
    if (me || !p || !Array.isArray(p.s)) continue; here.add(id); const team = p.t === 1 ? 1 : 0; let e = G.ents.get(id);
    if (!e) { e = new Ent(id, team, num(p.st, 0, LOOKS - 1) | 0); G.ents.set(id, e); e.show(G.world.scene); e.dead = true; G.seen[id] = Math.max(0, ...(p.e || []).map(v => num(v?.[0], 0, 1e9))); if (G.started < now() - 3) banner(txt(p.n) + ' joined'); }
    if (e.team !== team) { e.hide(); e.team = team; e.show(G.world.scene); e.dirty = true; if (G.state !== 'choose') banner((txt(p.n) || 'Player') + ' moved to ' + TEAMS[team].name); }
    e.name = txt(p.n) || 'Player'; e.k = num(p.k?.[0]) | 0; e.d = num(p.k?.[1]) | 0; const wk = JSON.stringify(p.w); if (wk !== e.wk) { e.wk = wk; const third = unpack(p.w?.[2]); e.builds = [unpack(p.w?.[0]), unpack(p.w?.[1]), GUNS[third.gun].slot === 3 ? third : build('machete')]; e.dirty = true; } if (p.v && MAPS[p.v]) G.votes[id] = p.v; else delete G.votes[id];
    sample(e, ...p.s);
    if (p.m && !G.host) { const m = validMatch(p.m); if (m) { const keep = G.m; if (Math.abs(keep.el - m.el) < .7 && keep.id === m.id) { m.el = keep.el; } G.m = m; } }
    if (Array.isArray(p.a) && !G.host) G.beasts.forEach((b, i) => { const a = p.a[i]; if (Array.isArray(a)) b.take([num(a[0], -60, 60), num(a[1], -60, 60), num(a[2]), num(a[3], 0, 3) | 0, num(a[4], 0, 999)]); });
    if (Array.isArray(p.b) && !G.host) for (const b of p.b.slice(0, 12)) { if (!Array.isArray(b)) continue; const n = num(b[0], 0, 11) | 0, bid = 'bot' + n; here.add(bid); let q = G.ents.get(bid); if (q && q.team !== (b[1] ? 1 : 0)) { q.hide(); G.ents.delete(bid); q = null; } if (!q) { q = new Ent(bid, b[1] ? 1 : 0, n % LOOKS); q.name = BOT_NAMES[n]; q.dead = true; G.ents.set(bid, q); q.show(G.world.scene); } const bk = b[2] + b[3] + b[4]; if (bk !== q.wk) { q.wk = bk; q.builds[0] = build(b[2], { skin: b[3], optic: b[4] }); q.dirty = true; } sample(q, p.s[0], ...b.slice(5, 12), 0, b[12]); q.k = num(b[13]) | 0; q.d = num(b[14]) | 0; }
    if (Array.isArray(p.e)) for (const ev of p.e.slice(0, 80)) if (Array.isArray(ev) && ev[0] > G.seen[id]) { G.seen[id] = num(ev[0], 0, 1e9); handle(ev, id); }
  }
  for (const [id, e] of G.ents) if (!here.has(id) && !(e.bot && G.host)) { e.hide(); G.ents.delete(id); if (!id.startsWith('bot')) banner(e.name + ' left'); }
}
function remotes(dt) {
  for (const e of G.ents.values()) {
    if (e === G.me) continue; let f = e.vel.x, s = e.vel.z;
    if (!e.bot) { const t = now() - e.off - .1, b = e.buf; if (!b.length) continue; let i = b.length - 1; while (i > 0 && b[i - 1].t > t) i--; const q = b[i], p = b[Math.max(0, i - 1)], span = q.t - p.t, k = span > 0 ? clamp((t - p.t) / span, 0, 1.4) : 1, far = Math.hypot(q.x - p.x, q.z - p.z) > 6; const ox = e.pos.x, oz = e.pos.z; if (far) e.pos.set(q.x, q.y, q.z); else e.pos.set(lerp(p.x, q.x, k), lerp(p.y, q.y, Math.min(1, k)), lerp(p.z, q.z, k)); e.yaw = p.yaw + angle(p.yaw, q.yaw) * Math.min(1, k); e.pitch = lerp(p.pitch, q.pitch, Math.min(1, k)); if (dt > 0) { e.vx = lerp(e.vx || 0, clamp((e.pos.x - ox) / dt, -12, 12), .25); e.vz = lerp(e.vz || 0, clamp((e.pos.z - oz) / dt, -12, 12), .25); } f = e.vx; s = e.vz; if (e.ground && !e.dead && Math.hypot(f, s) > 3 && !e.crouch) { e.stepAt = (e.stepAt || 0) + Math.hypot(f, s) * dt; if (e.stepAt > 2.3) { e.stepAt = 0; sfx.step(e.pos); } } }
    const sy = Math.sin(e.yaw), cy = Math.cos(e.yaw); e.swing = Math.max(0, e.swing - dt * 3); e.body.root.position.copy(e.pos); e.body.root.rotation.y = e.yaw; e.body.pose(dt, { f: -sy * f - cy * s, s: cy * f - sy * s, pitch: e.pitch, ground: e.ground, crouch: e.crouch, dead: e.dead, swing: 1 - e.swing }); e.goneT = e.dead ? (e.goneT || 0) + dt : 0; e.body.root.visible = e.goneT < 3.5 && !(e.dead && !e.k && !e.d && !e.goneT);
  }
}

/* ---------- heads up display ---------- */
let bannerT = 0, tipT = 0; const banner = (t, s = 2.2) => { $('banner').textContent = t; $('banner').style.opacity = 1; bannerT = s; }, tip = (t, s) => { $('tip').textContent = t; tipT = s; };
const mmss = s => { s = Math.max(0, Math.ceil(s)); return (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'); };
const setText = (id, v) => { const e = $(id); if (e.textContent !== String(v)) e.textContent = v; };
function announce() { // compare with the last state we saw and call out what changed
  const m = G.m, o = G.was, me = G.me; G.was = structuredClone(m); if (!o || o.id !== m.id) return;
  if (m.mode === 'koth' && m.pt[0] !== o.pt[0] && m.pt[0] >= 0) { banner(TEAMS[m.pt[0]].name + ' took the hill'); sfx.cap(m.pt[0] === me.team); }
  if (m.mode === 'ctf') for (const t of [0, 1]) { const a = o.f[t][0], b = m.f[t][0], us = t === me.team; if (m.sc[1 - t] > o.sc[1 - t]) { banner(TEAMS[1 - t].name + ' captured the flag'); sfx.cap(!us); } else if (a !== b) { const who = G.ents.get(m.f[t][1]); banner(b === 1 ? (who === me ? 'You have their flag. Run it home!' : us ? 'They have your flag' : 'Your team has their flag') : b === 2 ? (us ? 'Your flag was dropped' : 'Their flag was dropped') : us ? 'Your flag is home' : 'Their flag went home'); sfx.cap(b === 1 ? !us : us); } }
  if (m.ph === 'end' && o.ph === 'play') { G.state = 'end'; document.exitPointerLock?.(); sfx.end(m.win === me.team); G.vote = ''; showEnd(); }
}
function marks() {
  const list = [], m = G.m; if (m.mode === 'koth') list.push(['Hill', new V3(0, G.world.point.y + 2.8, 0), m.pt[0] < 0 ? '#e8dcc0' : TEAMS[m.pt[0]].css]);
  if (m.mode === 'ctf') for (const t of [0, 1]) { const f = m.f[t]; if (f[1] === G.me.id) { list.push(['Bring it here', flagHome(G.me.team).setY(flagHome(G.me.team).y + 3), TEAMS[G.me.team].css]); continue; } const p = f[0] ? new V3(f[2], f[3], f[4]) : flagHome(t); list.push([f[0] === 1 ? 'Carried' : f[0] === 2 ? 'Dropped' : t === G.me.team ? 'Defend' : 'Steal', p.setY(p.y + 3.2), TEAMS[t].css]); }
  for (const n of G.nades) if (n.kind === 'frag' && (n.team !== G.me.team || n.own === G.me.id) && n.pos.distanceTo(G.me.pos) < 7) list.push(['Grenade!', n.pos.clone().setY(n.pos.y + .4), '#ff8a3a']);
  const root = $('marks'), w = innerWidth, h = innerHeight; while (root.children.length < list.length) root.append(el('div')); [...root.children].forEach((e, i) => { const q = list[i]; e.hidden = !q; if (!q) return; const v = q[1].clone().applyMatrix4(cam.matrixWorldInverse), behind = v.z > 0; v.applyMatrix4(cam.projectionMatrix); let x = (behind ? -v.x : v.x), y = behind ? -1 : v.y; x = clamp(x, -.93, .93); y = clamp(y, -.6, .74); if (behind) x = x < 0 ? -.93 : .93; if (e.textContent !== q[0]) e.textContent = q[0]; e.style.setProperty('--c', q[2]); e.style.transform = `translate(calc(${(x + 1) * w / 2}px - 50%),calc(${(1 - y) * h / 2}px - 50%))`; });
  const tags = $('tags'), seen = []; for (const e of G.ents.values()) { if (e === G.me || e.dead) continue; const v = new V3(e.pos.x, e.pos.y + e.tall + .35, e.pos.z).project(cam); if (v.z > 1 || Math.abs(v.x) > 1.1) continue; if (e.team !== G.me.team) { if (Math.abs(v.x) > .07 || Math.abs(v.y) > .35 || !sees(cam.position, new V3(e.pos.x, e.eye, e.pos.z))) continue; } seen.push([e, v]); }
  while (tags.children.length < seen.length) { const d = el('div'), s = el('s'); s.append(el('u')); d.append(el('span'), s); tags.append(d); } [...tags.children].forEach((d, i) => { const q = seen[i]; d.hidden = !q; if (!q) return; const [e, v] = q; d.className = 't' + e.team; if (d.firstChild.textContent !== e.name) d.firstChild.textContent = e.name; d.lastChild.firstChild.style.width = e.hp / PLAYER.hp * 100 + '%'; d.style.transform = `translate(calc(${(v.x + 1) * w / 2}px - 50%),${(1 - v.y) * h / 2 - 22}px)`; });
}
function hud(dt) {
  const m = G.m, me = G.me, koth = m.mode === 'koth'; for (const t of [0, 1]) setText('s' + t, koth ? mmss(MODES.koth.goal - m.sc[t]) : Math.floor(m.sc[t])); setText('clock', mmss(m.left)); setText('goal', m.ph === 'end' ? 'Next match soon' : koth ? 'King of the hill' : m.mode === 'ctf' ? 'First to 3 flags' : 'First to 40');
  const cp = koth && m.pt[1] > .01; $('cap').hidden = !cp; if (cp) { const s = $('cap').firstChild; s.style.width = m.pt[1] * 100 + '%'; s.style.background = TEAMS[m.pt[2] === 1 ? 1 : 0].css; }
  setText('hp', Math.ceil(me.hp)); $('life').classList.toggle('low', me.hp < 50); const st = W.st; if (st) { setText('ammo', st.melee ? '' : W.reload > 0 && !st.shells ? '...' : W.ammo[me.slot]); setText('mag', st.melee ? '' : '/ ' + st.mag); setText('nade', W.arm ? 'Let go to throw' : W.nades ? `${W.nades} ${NADES[W.kind].kind.replace(' grenade', '').toLowerCase()} (hold ${nameOf('grenade')})` : 'No grenades left'); $('dazzle').style.opacity = me.dead ? 0 : Math.min(1, W.dazzle * 1.1); W.dazzle = Math.max(0, W.dazzle - dt / NADES.stun.lasts * (W.dazzle > .75 ? .55 : 1.2)); }
  const px = Math.tan(spreadNow()) / Math.tan(cam.fov * Math.PI / 360) * innerHeight / 2; $('cross').style.setProperty('--g', Math.max(3, px) + 'px'); $('cross').style.opacity = me.dead || W.ads > .5 || st?.melee && false ? 0 : 1;
  const fade = (k, id, n) => { if (W[k] > 0 && (W[k] -= dt) <= 0) $(id).style.opacity = 0; }; fade('mark', 'mark'); fade('pain', 'hurt'); fade('dirT', 'dir'); if (bannerT > 0 && (bannerT -= dt) <= 0) $('banner').style.opacity = 0; if (tipT > 0 && (tipT -= dt) <= 0) $('tip').textContent = '';
  if (!$('board').hidden && Math.random() < .1) board();
}
function scoreTables() {
  const w = el('div', 'teams'); for (const t of [0, 1]) { const T = el('table', 't' + t), h = el('tr'); T.append(el('caption', '', TEAMS[t].name)); for (const c of ['Player', 'KOs', 'Deaths']) h.append(el('th', '', c)); T.append(h); for (const e of [...G.ents.values()].filter(e => e.team === t).sort((a, b) => b.k - a.k)) { const r = el('tr', e === G.me ? 'me' : ''); for (const c of [e.name, e.k, e.d]) r.append(el('td', '', c)); T.append(r); } w.append(T); } return w;
}
const board = () => $('board').replaceChildren(scoreTables());

/* ---------- camera and drawing ---------- */
function camera(dt) {
  const me = G.me, t = now(); let fov = S.fov;
  if (G.state === 'play') {
    const sp = Math.hypot(me.vel.x, me.vel.z); W.bob += dt * sp * 1.45 * (me.ground ? 1 : 0); me.camY = lerp(me.camY ?? 1.62, me.crouch ? 1.12 : 1.62, Math.min(1, dt * 14)); cam.position.set(me.pos.x, me.pos.y + me.camY - me.lift + Math.sin(W.bob * 2) * .022 * Math.min(1, sp / 6), me.pos.z); cam.rotation.set(me.pitch + W.rise, me.yaw, 0, 'YXZ'); fov = 2 * Math.atan(Math.tan(S.fov * Math.PI / 360) / lerp(1, W.st.zoom, W.ads)) * 180 / Math.PI;
  } else if (G.state === 'dead') {
    const look = W.killer && !W.killer.dead ? new V3(W.killer.pos.x, W.killer.eye - .2, W.killer.pos.z) : me.pos.clone(), h = new V3(me.pos.x, me.pos.y + 1.7, me.pos.z), a = look.clone().sub(h).setY(0).normalize(); if (!a.lengthSq()) a.set(0, 0, 1); const b = a.multiplyScalar(-1).setY(.35).normalize(), d = Math.max(.3, Math.min(3.4, G.world.ray(h, b, 3.6).t - .25)); cam.position.lerp(h.addScaledVector(b, d), Math.min(1, dt * 5)); const q = cam.quaternion.clone(); cam.lookAt(look); const g = cam.quaternion.clone(); cam.quaternion.copy(q).slerp(g, Math.min(1, dt * 7));
  } else { const b = G.world.bounds; cam.position.set(Math.sin(t * .1) * b[0] * .5, 6.2, Math.cos(t * .1) * b[1] * .55); cam.lookAt(0, 1.5, 0); }
  if (Math.abs(cam.fov - fov) > .01) { cam.fov = fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); ear.x = cam.position.x; ear.y = cam.position.y; ear.z = cam.position.z; ear.yaw = me.yaw;
}
function viewmodel(dt) {
  const u = W.gun.userData, a = W.ads * W.ads * (3 - 2 * W.ads), st = W.st, me = G.me, rig = W.rig, sp = Math.min(1, Math.hypot(me.vel.x, me.vel.z) / 6) * (1 - a * .9) * (me.ground ? 1 : .2);
  W.kick = W.kick * Math.exp(-dt * 13); W.swayX *= Math.exp(-dt * 9); W.swayY *= Math.exp(-dt * 9); const sx = clamp(W.swayX, -.03, .03) * (1 - a * .8), sy = clamp(W.swayY, -.03, .03) * (1 - a * .8);
  const hip = u.pistol ? [.12, -.135, -.42] : u.melee ? [.22, -.22, -.42] : [.135, -.165, -.4], z = u.pistol ? -.46 : -.24, rel = W.reload > 0 && !st.shells ? 1 - W.reload / W.reloadMax : 0, tl = rel ? Math.sin(Math.min(1, rel * 1.15) * Math.PI) ** .6 || 0 : W.reload > 0 ? .55 : 0, up = W.raise / .32, r = Math.sin(Math.min(1, W.raise > 0 ? up : 0) * Math.PI / 2), A = W.arm, armed = A ? A.done ? clamp(1 - (A.t - .12) / .24, 0, 1) : Math.min(1, A.t / .16) : 0;
  rig.position.set(lerp(hip[0], 0, a) - sx + Math.cos(W.bob) * .009 * sp, lerp(hip[1], -u.sight, a) + sy - Math.abs(Math.sin(W.bob)) * .011 * sp - r * .2 - tl * .025 - armed * .34, lerp(hip[2], z, a) + W.kick * (.022 + st.recoil * .4) * (1 - a * .45));
  rig.rotation.set(W.kick * (.03 + st.recoil * .9) * (1 - a * .82) - r * .8 + tl * .18 + sy * 1.5, sx * 3 + tl * .12 + (1 - a) * .015, tl * -.42 + sx * 2); if (u.melee) { const s = Math.sin(W.swing * Math.PI); if (me.builds[me.slot].gun === 'machete') { const q = 1 - W.swing, k = W.swing > 0 ? q < .28 ? -(q / .28) * .45 : Math.sin(Math.min(1, (q - .28) / .34) * Math.PI / 2) * (1 - Math.max(0, (q - .66) / .34) ** 2) : 0; rig.position.y += .075; rig.position.x -= .03; rig.rotation.x += .62 - k * 1.1; rig.rotation.y += .3 + k * .95; rig.rotation.z += .2 + Math.max(0, k) * 1.05; rig.position.x -= k * .26; rig.position.z -= Math.max(0, k) * .14; rig.position.y += Math.max(0, k) * .07; } else { rig.rotation.x += .85 - s * 1.7; rig.rotation.z += .25 + s * .6; rig.position.z -= s * .15; } }
  const m = u.mag; m.position.copy(W.mag0); m.visible = true; if (rel) { const q = rel < .2 ? 0 : rel < .42 ? (rel - .2) / .22 : rel < .55 ? 1 : rel < .74 ? 1 - (rel - .55) / .19 : 0; m.position.y -= q * .32; m.visible = q < .98; }
  if (u.pump) u.pump.position.z = (st.shells ? .075 : .09) * Math.sin(clamp((W.bolt - .25) / .7, 0, 1) * Math.PI); if (u.slide) u.slide.position.z = W.ammo[me.slot] === 0 && W.reload <= 0 ? .028 : .03 * Math.max(0, 1 - W.bolt * 3); W.arms.children; rig.updateMatrixWorld(true);
  if (A) { // wind up beside the shoulder, then swing through
    const g = A.rig, w = Math.min(1, A.t / .24), e = w * w * (3 - 2 * w), q = A.done ? Math.min(1, A.t / .32) : 0; g.visible = G.state === 'play'; g.position.set(.17 - q * .1 - sx, lerp(-.42, -.125, A.done ? 1 : e) + Math.sin(q * Math.PI) * .07 - q * q * .4 + sy, -.42 - Math.sin(Math.min(1, q * 1.4) * Math.PI / 2) * .2); g.rotation.set(A.done ? .5 - q * 1.7 : e * .5, 0, -.12); A.held.visible = !A.done; g.updateMatrixWorld(true);
  }
  const sc = u.scoped && a > .82 && !me.dead; $('scope').hidden = !sc; rig.visible = !me.dead && !sc && G.state === 'play';
}
function draw(dt) {
  const w = G.world, me = G.me, t = now(); w.stage.update(t, dt, me.dead ? cam.position : me.pos); if (G.ring) G.ring.material.color.set(G.m.pt[0] < 0 ? '#f6e8cb' : TEAMS[G.m.pt[0]].css);
  for (const p of w.packs) { p.mesh.visible = t > p.back; p.mesh.rotation.y = t * 1.2 + p.i; p.mesh.position.y = p.y + .12 + Math.sin(t * 2 + p.i) * .06; }
  G.flags?.forEach((f, i) => { const q = G.m.f[i], c = q[0] === 1 && G.ents.get(q[1]); if (c) { f.position.set(c.pos.x + Math.sin(c.yaw) * .3, c.pos.y + .75, c.pos.z + Math.cos(c.yaw) * .3); f.scale.setScalar(.62); f.rotation.y = c.yaw + Math.PI / 2; } else { q[0] ? f.position.set(q[2], q[3], q[4]) : f.position.copy(flagHome(i)); f.scale.setScalar(1); f.rotation.y = 0; } f.visible = c !== me || me.dead; const p = f.userData.cloth.geometry.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 5 - t * 7) * .09 * p.getX(k)); p.needsUpdate = true; });
  const b = me.body.root; if (G.state === 'play') { b.visible = true; b.position.set(me.pos.x + Math.sin(me.yaw) * .12, me.pos.y, me.pos.z + Math.cos(me.yaw) * .12); b.rotation.y = me.yaw; for (const o of me.ghost) if (o.userData.m) o.material = o.userData.m; } else if (G.state !== 'dead') b.visible = false;
  const M = w.stage.mirror; M.on = post.q.mirror; if (M.on) { const z = R.getDrawingBufferSize(new THREE.Vector2()); if (M.w !== z.x || M.h !== z.y) M.size(M.w = z.x, M.h = z.y); } M.render(R, w.scene, cam);
  const play = G.state === 'play'; if (play) for (const o of me.ghost) { o.userData.m = o.material; o.material = ghostMat; }
  if (play) { cam.getWorldPosition(vcam.position); vcam.quaternion.copy(cam.quaternion); vcam.updateMatrixWorld(); vm.position.copy(vcam.position); vm.quaternion.copy(vcam.quaternion); vm.updateMatrixWorld(true); }
  post.render(w.scene, cam, { stage: w.stage, lens: play ? vcam : null, dt, hurt: Math.max(0, Math.min(1, 1 - me.hp / 60)) * (me.dead ? 0 : 1) });
}

/* ---------- main loop ---------- */
let last = now(), spin = 0;
/** Keeps play smooth on slower machines: draws fewer pixels when frames run late, and wins them back when there is time to spare. */
const pace = { sum: 0, n: 0, calm: 0, hold: 0 };
function keepPace(real) {
  if (real > .3 || document.hidden) { pace.sum = pace.n = 0; return; } pace.sum += real; pace.n++; pace.hold -= real; if (pace.sum < 1.2) return;
  const f = pace.n / pace.sum, was = post.fit; pace.sum = pace.n = 0;
  if (f < 48 && was > .5) { post.fit = Math.max(.5, was * Math.max(.75, Math.sqrt(f / 56))); pace.calm = 0; pace.hold = 25; } else if (f > 57 && was < 1 && pace.hold <= 0 && ++pace.calm > 4) { post.fit = Math.min(1, was + .08); pace.calm = 0; }
  if (post.fit !== was) resize();
}
function tick(paint) {
  const t = now(), dt = Math.min(.05, t - last), real = Math.min(1, t - last); last = t;
  if (G?.world && G.mapId && !G.loading) {
    receive(); if (!G) return; if (G.host) { for (let left = real; left > 0 && G; left -= .05) { const d = Math.min(.05, left); rules(d); if (G.m.id !== G.matchId) break; bots(d); hunt(d); } } else { G.m.el += real; G.m.left = Math.max(0, G.m.left - 0); }
    if (G.m.id !== G.matchId) { nextMatch(); return; }
    announce(); const me = G.me;
    if (G.state === 'play') playMe(dt); else if (G.state === 'dead') { me.vel.y -= GRAV * dt; me.vel.x *= Math.exp(-dt * 3); me.vel.z *= Math.exp(-dt * 3); G.world.move(me, dt, .36, 1); me.body.root.position.copy(me.pos); me.body.root.rotation.y = me.yaw; me.body.pose(dt, { f: 0, s: 0, pitch: 0, ground: true, crouch: false, dead: true }); if (t - G.diedAt > 1.8 && !G.pending) { G.pending = true; openWeapons('Choose your weapons', ''); } }
    if (G.pending) deployLabel(); if (panel === 'weapons') drawTeams(); nades(dt); trains(dt); pits(dt); wild(dt); remotes(dt); camera(dt); if (G.state === 'play') { viewmodel(dt); me.body.pose(dt, { f: -Math.sin(me.yaw) * me.vel.x - Math.cos(me.yaw) * me.vel.z, s: Math.cos(me.yaw) * me.vel.x - Math.sin(me.yaw) * me.vel.z, pitch: me.pitch, ground: me.ground, crouch: me.crouch, dead: false, swing: 1 - W.swing }); }
    G.fx.update(dt, cam, innerWidth, innerHeight); publish(); if (!paint) return; $('hud').hidden = !(G.state === 'play' || G.state === 'dead') || (panel && panel !== null); hud(dt); if (!$('hud').hidden) marks();
    if (panel !== 'weapons') { if (G.state === 'play') keepPace(real); draw(dt); return; }
  }
  if (paint) drawStage(dt);
}
async function nextMatch() { G.loading = true; joinTeam(); const g = G, me = G.me; me.dead = true; me.k = me.d = 0; for (const b of G.bots) { b.k = b.d = 0; b.dead = true; b.back = now() + .5; } G.state = 'choose'; G.pending = false; G.was = null; G.vote = ''; document.exitPointerLock?.(); await loadMap(G.m.map); if (G !== g) return; G.loading = false; for (const b of G.bots) spawnBot(b); openWeapons('Next match: ' + MAPS[G.m.map].name, MODES[G.m.mode].help + '.'); }
function drawStage(dt) {
  spin += dt; const w = innerWidth, h = innerHeight, side = w > 560, pw = side ? $('menu').offsetWidth / w : 0, gun = panel === 'weapons'; pivot.visible = gun; crew.visible = !gun;
  scam.setViewOffset(w, h, side ? -w * pw / 2 : 0, side ? (gun ? h * .2 : 0) : h * .31, w, h);
  if (gun) { scam.position.set(0, 0, 2 / Math.min(1, w * (1 - pw) / h / .95)); scam.lookAt(0, 0, 0); pivot.rotation.set(.12, Math.PI / 2 + Math.sin(spin * .55) * .55, 0); }
  else { scam.position.set(0, 1.25, 5.4 / Math.min(1, w * (1 - pw) / h / .75)); scam.lookAt(0, .95, 0); crewBodies.forEach((b, i) => { b.pose(dt, { f: 0, s: 0, pitch: Math.sin(spin * 1.3 + i * 2) * .04 - .04, ground: true, crouch: false }); }); }
  if (stage.background?.isTexture) { const t = stage.background, k = w / h / (t.image.width / t.image.height); t.repeat.set(Math.min(1, k), Math.min(1, 1 / k)); t.offset.set((1 - t.repeat.x) * (.5 + Math.sin(spin * .06) * .06), (1 - t.repeat.y) / 2); }
  post.render(stage, scam, { dt: .016, exposure: 1 });
}
function frame() { requestAnimationFrame(frame); tick(true); }
// a background tab stops drawing, so a worker keeps the match alive for everyone else
try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' }))); w.onmessage = () => { if (document.hidden && G) tick(false); }; } catch { setInterval(() => { if (document.hidden && G) tick(false); }, 200); }

/* ---------- menus ---------- */
let panel = 'home', from = 'home', slot = 1;
const loading = t => { $('load').hidden = !t; if (t) $('loadmsg').textContent = t; };
function show(id) { panel = id; $('menu').hidden = !id; if (id === 'settings') binds.draw(); for (const s of $('menu').children) s.hidden = s.id !== id; $('menu').scrollTop = 0; $('statcard').hidden = id !== 'weapons'; if (id) { $('resume').hidden = true; $('hud').hidden = true; } if (id === 'pause') { $('invite').hidden = G.link.kind !== 'peer'; $('codeShow').textContent = G.code || ''; } if (id === 'home') setCrew(); }
const chips = (root, items, get, set) => { root.replaceChildren(...items.map(([id, label]) => { const b = el('button', '', label); b.type = 'button'; b.setAttribute('aria-pressed', get() === id); b.onclick = () => { set(id); save(); chips(root, items, get, set); }; return b; })); };
function mapCards(root, get, set) { root.replaceChildren(...Object.entries(MAPS).map(([id, m]) => { const b = el('button'), i = el('img'); b.type = 'button'; i.src = globalThis.MAP_ART?.[id] || `img/${id}.jpg`; i.alt = ''; b.append(i, el('b', '', m.name), el('i', '', m.line)); b.setAttribute('aria-pressed', get() === id); b.onclick = () => { set(id); mapCards(root, get, set); }; return b; })); }
mapCards($('maps'), () => S.map, v => { S.map = v; save(); });
const modeHelp = () => { $('modehelp').textContent = MODES[S.mode].help + '.'; }; chips($('modes'), Object.entries(MODES).map(([k, m]) => [k, m.name]), () => S.mode, v => { S.mode = v; modeHelp(); }); modeHelp();
chips($('sizes'), [2, 3, 4, 5, 6].map(n => [n, n + 'v' + n]), () => S.size, v => { S.size = v; });
$('name').value = S.name; $('name').oninput = e => { S.name = e.target.value; save(); }; $('bots').checked = S.bots; $('bots').onchange = e => { S.bots = e.target.checked; save(); };
$('soloBtn').onclick = () => enter('solo'); $('hostBtn').onclick = () => enter('host', newCode()); $('joinForm').onsubmit = e => { e.preventDefault(); const c = $('code').value.trim().toUpperCase(); if (c.length !== 5) { $('msg').textContent = 'Codes are five letters or numbers long.'; return; } enter('join', c); };
document.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => { from = 'home'; if (b.dataset.go === 'weapons') openWeapons('Weapons', 'Your choices are saved for every match.'); else show(b.dataset.go); }; });
$('sback').onclick = () => show(G ? 'pause' : 'home'); $('pResume').onclick = () => { show(null); lock(); }; $('pSettings').onclick = () => show('settings'); $('pWeapons').onclick = () => openWeapons('Change team or weapons', 'Changes apply the next time you respawn.'); $('pLeave').onclick = $('eLeave').onclick = $('wback').onclick = leave;
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(G.code); $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy'; }, 1500); } catch { getSelection().selectAllChildren($('codeShow')); } };
for (const [id, fmt] of [['sens', v => v.toFixed(2)], ['fov', v => v + '°'], ['vol', v => Math.round(v * 100) + '%']]) { const i = $(id), o = i.nextElementSibling, f = () => { S[id] = +i.value; o.textContent = fmt(S[id]); if (id === 'vol') volume(S.vol); }; i.value = S[id]; i.oninput = () => { f(); save(); }; f(); }
const binds = controlScreen($('binds'), S.keys, () => { save(); keyNotes(); });
function keyNotes() { const n = nameOf; $('keynotes').textContent = `To climb, face a vine and hold ${n('forward')}. ${n('back')} goes down and ${n('jump')} lets go. Esc pauses the game and cannot be changed.`; } keyNotes();
$('keysReset').onclick = () => { Object.assign(S.keys, standard()); save(); binds.draw(); keyNotes(); };
$('quality').value = S.quality; $('quality').onchange = e => { S.quality = e.target.value; save(); post.fit = 1; post.build(S.quality); resize(); };

function openWeapons(title, sub) { slot = 1; $('wtitle').textContent = title; $('wsub').textContent = sub; show('weapons'); $('wback').hidden = !G; drawTeams(); drawWeapons(); deployLabel(); if (G) document.exitPointerLock?.(); }
const MOST = 6; // people on one side
/** who is on which side, with a button to join it */
function drawTeams() {
  $('teams').hidden = !G; if (!G) return; const mine = myTeam(), all = [...G.ents.values()], on = [0, 1].map(t => all.filter(e => !e.bot && !e.id.startsWith('bot') && e !== G.me && e.team === t));
  [...$('teams').querySelectorAll('button')].forEach((b, t) => {
    const n = all.filter(e => (e.bot || e.id.startsWith('bot')) && e.team === t).length, who = [...(mine === t ? ['You'] : []), ...on[t].map(e => e.name)], line = [who.join(', '), n ? n + (n === 1 ? ' bot' : ' bots') : ''].filter(Boolean).join(' and ') || 'Nobody yet', full = mine !== t && on[t].length >= MOST;
    const i = b.lastChild, text = full ? 'Full' : line; if (i.textContent !== text) { i.textContent = text; b.title = text; } if (b.disabled !== full) b.disabled = full; if (b.getAttribute('aria-pressed') !== String(mine === t)) b.setAttribute('aria-pressed', mine === t);
  });
  setText('teamnote', G.want !== undefined ? 'You switch to ' + TEAMS[mine].name + ' the next time you respawn.' : !G.m.bots && !on[1 - mine].length ? 'Nobody is on the other team yet, and bots are off for this match.' : ''); $('teamnote').hidden = !$('teamnote').textContent;
}
$('teams').querySelector('.pick').replaceChildren(...TEAMS.map((T, t) => { const b = el('button', 't' + t); b.type = 'button'; b.append(el('b', '', T.name), el('i')); b.onclick = () => { if (!G || t === myTeam()) return; if (G.state === 'choose') { G.want = undefined; G.me.team = t; } else G.want = t === G.me.team ? undefined : t; sfx.click(); drawTeams(); drawWeapons(); }; return b; }));
function deployLabel() {
  const b = $('deploy'); if (!G) { b.textContent = 'Done'; b.disabled = false; return; } if (G.state === 'play') { b.textContent = 'Back to the match'; b.disabled = false; return; }
  const left = G.state === 'dead' ? G.me.back - now() : 0; b.disabled = left > 0; const t = left > 0 ? 'Back in ' + Math.ceil(left) : G.state === 'dead' ? 'Respawn' : 'Deploy'; if (b.textContent !== t) b.textContent = t; if (G.state === 'dead') setText('wsub', W.killer ? 'Taken out by ' + W.killer.name + '.' : W.how || '');
  if (G.link.kind === 'peer' && G.state === 'choose') setText('wsub', 'Join code ' + G.code + '. ' + MODES[G.m.mode].help + '.');
}
$('deploy').onclick = () => { save(); if (!G) return show('home'); if (G.state === 'play') { show(null); lock(); } else if (G.m.ph === 'end') showEnd(); else spawnMe(); };
const TABS = [[1, 'Primary'], [2, 'Secondary'], [3, 'Melee'], [4, 'Grenade']];
function drawWeapons() {
  if (slot === 4) return drawNades();
  const key = ['primary', 'secondary', 'melee'][slot - 1], gun = S[key], w = myBuild(gun), g = GUNS[gun];
  chips($('slots'), TABS, () => slot, v => { slot = v; drawWeapons(); });
  $('guns').replaceChildren(...Object.entries(GUNS).filter(([, q]) => q.slot === slot).map(([id, q]) => { const b = el('button'); b.append(el('span', '', q.name), el('i', '', q.kind)); b.setAttribute('aria-pressed', id === gun); b.onclick = () => { S[key] = id; save(); sfx.click(); drawWeapons(); }; return b; }));
  const set = (k, v) => { S.builds[gun] = { ...w, [k]: v }; save(); sfx.click(); drawWeapons(); };
  const group = (name, note, items, cur, k) => { const f = el('fieldset'), l = el('legend', '', name); if (note) l.append(el('span', '', note)); const c = el('div', 'chips'); for (const [id, label] of items) { const b = el('button', '', label); b.setAttribute('aria-pressed', id === cur); b.onclick = () => set(k, id); c.append(b); } f.append(l, c); return f; };
  $('parts').replaceChildren(...(g.about ? [el('p', 'note', g.about + ` Press ${nameOf('melee')} in a match to draw it.`)] : []), ...Object.entries(g.parts).map(([k, o]) => group(PART_NAMES[k], o[w[k]][1], Object.entries(o).map(([id, q]) => [id, q[0]]), w[k], k)), group('Finish', '', Object.entries(SKINS), w.skin, 'skin'));
  $('gname').textContent = g.name; $('gfrom').textContent = g.kind + ', based on the ' + g.from; bars(stats(w), stats(build(gun)));
  pivot.clear(); const m = makeGun(w, G ? myTeam() : 0, true), box = new THREE.Box3().setFromObject(m), c = box.getCenter(new V3()), size = box.getSize(new V3()); m.position.sub(c); const h = new THREE.Group(); h.add(m); h.scale.setScalar(.82 / Math.max(size.z, .34)); pivot.add(h);
}
function drawNades() {
  chips($('slots'), TABS, () => slot, v => { slot = v; drawWeapons(); }); const q = NADES[S.nade];
  $('guns').replaceChildren(...Object.entries(NADES).map(([id, n]) => { const b = el('button'); b.append(el('span', '', n.name), el('i', '', n.kind)); b.setAttribute('aria-pressed', id === S.nade); b.onclick = () => { S.nade = id; save(); sfx.click(); drawNades(); }; return b; }));
  $('parts').replaceChildren(el('p', 'note', q.about), el('p', 'note', `You carry ${q.count}. Hold ${nameOf('grenade')} to aim, let go to throw, or press ${nameOf('aim')} to put it away. Ammo boxes give you more.`));
  $('gname').textContent = q.name; $('gfrom').textContent = q.kind + ', based on the ' + q.from;
  $('bars').replaceChildren(...[['Reach', q.radius, 13, q.radius + ' m'], ['Fuse', q.fuse, 3, q.fuse.toFixed(1) + ' s'], q.dmg ? ['Damage', q.dmg, 150, q.dmg] : ['Lasts', q.lasts, 12, q.lasts + ' s']].map(([n, v, max, t]) => { const d = el('div'), s = el('s'), u = el('u'); u.style.width = clamp(v / max * 100, 3, 100) + '%'; s.append(u); d.append(el('span', '', n), s, el('b', '', t)); return d; }));
  pivot.clear(); const h = new THREE.Group(), m = makeGrenade(S.nade); m.position.y = -.01; h.add(m); h.scale.setScalar(2.3); pivot.add(h);
}
function bars(a, b) {
  const rows = [['Damage', s => s.dmg * (s.pellets || 1), 120, v => Math.round(v)], ['Fire rate', s => s.rpm, 1000, v => Math.round(v)], ['Range', s => s.range, 60, v => Math.round(v) + ' m'], ['Control', s => 1 / (1 + s.recoil * 45), 1, v => Math.round(v * 100)], ['Hip accuracy', s => 1 / (1 + s.spread * 28), 1, v => Math.round(v * 100)], ['Mobility', s => s.move / (1 + (s.adsTime - .17) * .9), 1.15, v => Math.round(v / 1.15 * 100)], ['Magazine', s => s.mag, 120, v => v], ['Reload', s => 1.4 / (s.reload + .5), 1.6, (v, s) => s.reload.toFixed(1) + ' s']];
  if (a.melee) rows.splice(0, rows.length, rows[0], ['Swings a minute', s => s.rpm, 160, v => v], ['Reach', s => s.range, 3.5, v => v.toFixed(1) + ' m'], ['Mobility', s => s.move, 1.15, v => Math.round(v * 100)]);
  $('bars').replaceChildren(...rows.map(([n, f, max, fmt]) => { const d = el('div'), s = el('s'), u = el('u'), e = el('em'); u.style.width = clamp(f(a) / max * 100, 3, 100) + '%'; e.style.left = clamp(f(b) / max * 100, 0, 99) + '%'; s.append(u, e); d.append(el('span', '', n), s, el('b', '', fmt(f(a), a))); return d; }));
}
function showEnd() { const m = G.m; $('endTitle').textContent = m.win < 0 ? 'A draw' : TEAMS[m.win].name + ' wins'; $('endSub').textContent = m.win === G.me.team ? 'Good work.' : m.win < 0 ? 'Nobody blinked.' : 'Get them next time.'; $('endBoard').replaceChildren(scoreTables()); mapCards($('vote'), () => G?.vote, v => { G.vote = v; }); show('end'); }

/* ---------- go ---------- */
loading('Calling the crew'); await loadPeople();
setCrew(); show('home'); if (!canPlayOnline() || /claude/.test(location.hostname + document.referrer)) { $('hostBtn').disabled = true; $('msg').textContent = 'Online matches do not work on this page, only practice does.'; }
document.fonts?.load('40px "Passion One"').catch(() => {}); loading(null); frame();
if (location.hostname === 'localhost') Object.assign(globalThis, { dev: { post, vcam, frame: dt => { camera(dt); viewmodel(dt); draw(dt); }, makeGun, Body, viewArms, menuEnv, get G() { return G; }, W, S, cam, R, scam, keys, mouse, enter, spawnMe, tick, World, MAPS, THREE, openWeapons, drawWeapons, show, fire, pull, swap, ready, marks, slotOf: g => GUNS[g].slot, stats, emit, lock, leave, PLAYER, down, flagHome, hitBeast } });
