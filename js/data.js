// Everything you would tweak to balance the game lives here.
export const TEAMS = [
  { name: 'Rust', color: 0xb8432f, css: '#c94f38', side: 1 },
  { name: 'Cobalt', color: 0x3d73ad, css: '#4a86c5', side: -1 },
];
export const PLAYER = { hp: 150, speed: 7, respawn: 5 };
/** Thrown by holding G. fuse in seconds, count is how many you carry. The order is the number sent over the network. */
export const NADES = {
  frag: { name: 'Pepperpot 67', from: 'M67', kind: 'Frag grenade', fuse: 2, count: 2, radius: 5.5, dmg: 135, about: 'Bounces, then bursts. Walls stop the blast.' },
  smoke: { name: 'Fogbank 18', from: 'M18', kind: 'Smoke grenade', fuse: 1.5, count: 2, radius: 3.8, lasts: 11, about: 'A thick cloud that nobody can see through, bots included.' },
  stun: { name: 'Klaxon 84', from: 'M84', kind: 'Stun grenade', fuse: 1.5, count: 2, radius: 13, lasts: 3.2, about: 'Blinds and deafens enemies who can see it. Look away from your own.' },
};

/* Attachments. Each gun lists the ones its real counterpart takes.
   Multipliers: dmg, recoil, hip (hip-fire spread), aim (aimed spread), range, move, reload, raise (time to aim), rpm.
   Absolute: mag, zoom, pellets. `look` tells the model builder what to draw. */
const optic = {
  iron: ['Iron sights', 'Fastest to raise', { zoom: 1.25 }],
  dot: ['Red dot', 'Aimpoint style tube sight', { zoom: 1.4, aim: .85, raise: 1.05 }],
  holo: ['Holographic sight', 'EOTech style window', { zoom: 1.6, aim: .78, raise: 1.15 }],
  acog: ['4x combat scope', 'ACOG style prism scope', { zoom: 3.4, aim: .6, raise: 1.45 }, 'scope'],
  pso: ['4x side-rail scope', 'PSO-1 style, off the Dragunov', { zoom: 3.4, aim: .6, raise: 1.45 }, 'scope'],
  ghost: ['Ghost ring', 'Combat aperture sight', { zoom: 1.35, aim: .85 }, 'iron'],
  mini: ['Micro red dot', 'RMR style slide sight', { zoom: 1.4, aim: .8, raise: 1.08 }, 'mini'],
  s6: ['6x scope', 'Lower power for closer shots', { zoom: 4, raise: .85 }, 'scope8'],
  s10: ['10x scope', 'Standard issue marksman scope', { zoom: 5.5 }, 'scope8'],
  s16: ['16x scope', 'Extreme range glass', { zoom: 8, raise: 1.25 }, 'scope8'],
};
const muzzle = {
  none: ['Standard muzzle', 'As issued', {}],
  supp: ['Suppressor', 'Quiet, and hides your tracers', { dmg: .93, recoil: .9, quiet: true }],
  comp: ['Compensator', 'Vents gas upward to hold the muzzle down', { recoil: .68, hip: 1.1 }],
  brake: ['Slant brake', 'AKM style angled cut', { recoil: .8 }, 'comp'],
  choke: ['Full choke', 'Keeps the pellets together', { hip: .68, aim: .68 }, 'choke'],
};
const O = (...k) => Object.fromEntries(k.map(i => [i, optic[i]]));
const Z = (...k) => Object.fromEntries(k.map(i => [i, muzzle[i]]));
const stock = { std: ['Standard stock', 'As issued', {}] };

// dmg per bullet, spread in radians, recoil in radians per shot, range = metres before damage falls off
export const GUNS = {
  kestrel: { slot: 1, name: 'Kestrel CQ', from: 'M4A1', kind: 'Assault rifle', dmg: 17, rpm: 720, mag: 30, reload: 2.0, spread: .024, ads: .006, recoil: .010, range: 28, auto: true, snd: 1, parts: {
    optic: O('iron', 'dot', 'holo', 'acog'), muzzle: Z('none', 'supp', 'comp'),
    barrel: { std: ['14.5 inch barrel', 'M4 carbine length', {}, 1], short: ['10.3 inch barrel', 'Mk 18 close quarters length', { move: 1.05, raise: .85, range: .75 }, .6], long: ['20 inch barrel', 'M16 rifle length', { range: 1.4, hip: .9, move: .95, raise: 1.12 }, 1.5] },
    mag: { std: ['30 round STANAG', 'Standard curved box', { mag: 30 }, 'box'], quick: ['20 round STANAG', 'Straight box, quick to swap', { mag: 20, reload: .7 }, 'short'], ext: ['60 round quad stack', 'Heavy extended box', { mag: 60, reload: 1.35, move: .96 }, 'big'] },
    grip: { std: ['Bare handguard', 'As issued', {}], vert: ['Vertical foregrip', 'Better control in full auto', { recoil: .82, raise: 1.05 }, 'vert'], angled: ['Angled foregrip', 'Faster to aim', { raise: .8, recoil: .94 }, 'angled'] } } },
  volkov: { slot: 1, name: 'Volkov 47', from: 'AK-47', kind: 'Assault rifle', dmg: 23, rpm: 540, mag: 30, reload: 2.4, spread: .030, ads: .008, recoil: .017, range: 30, auto: true, snd: .85, parts: {
    optic: O('iron', 'dot', 'pso'), muzzle: { ...Z('none', 'brake'), supp: ['PBS-1 style suppressor', 'Quiet, and hides your tracers', { dmg: .93, recoil: .9, quiet: true }] },
    barrel: { std: ['16.3 inch barrel', 'Standard length', {}, 1], short: ['8.3 inch barrel', 'AKS-74U "Krinkov" length', { move: 1.06, raise: .82, range: .65 }, .5], long: ['23 inch barrel', 'RPK support length', { range: 1.4, recoil: .9, move: .93 }, 1.5] },
    mag: { std: ['30 round magazine', 'The classic curve', { mag: 30 }, 'curve'], ext: ['40 round magazine', 'Long RPK box', { mag: 40, reload: 1.12 }, 'curveLong'], drum: ['75 round drum', 'RPK drum', { mag: 75, reload: 1.6, move: .92 }, 'drum'] },
    grip: { std: ['Wooden stock', 'As issued', {}], fold: ['Under-folding stock', 'AKMS style, light and quick', { move: 1.05, raise: .85, recoil: 1.15 }, 'fold'], vert: ['Wooden foregrip', 'AIMS style front grip', { recoil: .8, raise: 1.06 }, 'vert'] } } },
  hornet: { slot: 1, name: 'Hornet 9', from: 'MP5', kind: 'Submachine gun', dmg: 14, rpm: 800, mag: 30, reload: 1.8, spread: .028, ads: .012, recoil: .006, range: 16, auto: true, snd: 1.3, parts: {
    optic: O('iron', 'dot', 'holo'), muzzle: { ...Z('none'), supp: ['Integral suppressor', 'MP5SD style, very quiet', { dmg: .92, recoil: .8, quiet: true }, 'sd'] },
    barrel: { std: ['8.9 inch barrel', 'MP5A3 length', {}, 1], short: ['4.5 inch barrel', 'MP5K length', { move: 1.06, raise: .8, range: .75, rpm: 1.1, hip: 1.1 }, .45], long: ['16 inch barrel', 'HK94 carbine length', { range: 1.5, hip: .9, move: .96 }, 1.9] },
    mag: { std: ['30 round magazine', 'Curved box', { mag: 30 }, 'curve'], quick: ['Dual clamped magazines', 'Flip it over to reload', { mag: 30, reload: .62, move: .97 }, 'dual'], drum: ['50 round drum', 'Aftermarket drum', { mag: 50, reload: 1.4, move: .95 }, 'drum'] },
    grip: { std: ['Fixed stock', 'A2 polymer stock', {}], fold: ['Sliding stock', 'A3 telescoping stock', { move: 1.04, raise: .88, recoil: 1.12 }, 'fold'], vert: ['Vertical foregrip', 'MP5K style front grip', { hip: .8, recoil: .85 }, 'vert'] } } },
  ridgeback: { slot: 1, name: 'Ridgeback 12', from: 'Remington 870', kind: 'Pump shotgun', dmg: 11, pellets: 10, rpm: 75, mag: 6, reload: .48, shells: true, spread: .062, ads: .048, recoil: .045, range: 9, snd: .6, parts: {
    optic: O('iron', 'ghost', 'dot'), muzzle: Z('none', 'choke'),
    barrel: { std: ['18 inch barrel', 'Home defence length', {}, 1], short: ['14 inch barrel', 'Breacher length', { move: 1.06, raise: .8, hip: 1.25, aim: 1.25 }, .72], long: ['26 inch barrel', 'Field barrel for hunting', { range: 1.5, hip: .82, aim: .82, move: .95 }, 1.35] },
    mag: { std: ['6 shell tube', 'Factory tube', { mag: 6 }, 'tube'], ext: ['8 shell tube', 'Full length extension', { mag: 8, move: .97 }, 'tubeLong'], side: ['Side saddle', 'Spare shells on the receiver', { mag: 6, reload: .7 }, 'saddle'] },
    ammo: { std: ['00 buckshot', 'Ten heavy pellets', {}], slug: ['Rifled slug', 'One big bullet with real range', { pellets: 1, dmgSet: 85, range: 2.6, hip: .55, aim: .06 }], bird: ['Birdshot', 'A wide cloud of small pellets', { pellets: 20, dmgSet: 6, hip: 1.35, aim: 1.3, range: .8 }] } } },
  longbow: { slot: 1, name: 'Longbow 300', from: 'Accuracy International AWM', kind: 'Bolt-action sniper', dmg: 82, rpm: 44, mag: 5, reload: 2.8, spread: .07, ads: .0004, recoil: .05, range: 90, head: 2, snd: .5, parts: {
    optic: O('s10', 's6', 's16'), muzzle: { none: ['Fluted muzzle', 'As issued', {}], comp: ['Muzzle brake', 'Tames the magnum kick', { recoil: .55 }], supp: muzzle.supp },
    barrel: { std: ['27 inch barrel', 'Magnum length', {}, 1], short: ['24 inch barrel', 'Shorter .308 length', { move: 1.06, raise: .85, dmg: .92, rpm: 1.12 }, .8] },
    mag: { std: ['5 round magazine', 'Single stack box', { mag: 5 }, 'short'], ext: ['10 round magazine', 'Double stack box', { mag: 10, reload: 1.25 }, 'box'] },
    grip: { std: ['Bipod folded', 'As issued', {}], bipod: ['Bipod out', 'Steadier, but slower to move', { recoil: .7, move: .93 }, 'bipod'], cheek: ['Light chassis', 'Skeleton stock', { move: 1.05, raise: .9, recoil: 1.1 }, 'fold'] } } },
  bulwark: { slot: 1, name: 'Bulwark 249', from: 'M249 SAW', kind: 'Light machine gun', dmg: 15, rpm: 780, mag: 100, reload: 4.2, spread: .042, ads: .018, recoil: .008, range: 24, auto: true, move: .86, snd: .75, parts: {
    optic: O('iron', 'dot', 'holo', 'acog'), muzzle: Z('none', 'comp', 'supp'),
    barrel: { std: ['18 inch barrel', 'Standard barrel', {}, 1], short: ['13.7 inch barrel', 'Para length', { move: 1.07, raise: .82, range: .8 }, .65] },
    mag: { std: ['100 round pouch', 'Soft belt pouch', { mag: 100 }, 'pouch'], ext: ['200 round box', 'Plastic belt box', { mag: 200, reload: 1.25, move: .94 }, 'beltbox'], quick: ['30 round STANAG', 'It really does take rifle magazines', { mag: 30, reload: .5, move: 1.05, rpm: 1.1 }, 'side'] },
    grip: { std: ['Bipod folded', 'As issued', {}], bipod: ['Bipod out', 'Steadier, but slower to move', { recoil: .6, aim: .7, move: .93 }, 'bipod'], vert: ['Vertical foregrip', 'Better from the hip', { hip: .78, recoil: .92 }, 'vert'] } } },
  warden: { slot: 2, name: 'Warden 45', from: 'M1911', kind: 'Pistol', dmg: 30, rpm: 330, mag: 7, reload: 1.3, spread: .016, ads: .006, recoil: .018, range: 18, snd: 1.0, pistol: true, parts: {
    optic: O('iron', 'mini'), muzzle: Z('none', 'comp', 'supp'),
    barrel: { std: ['5 inch slide', 'Government model', {}, 1], short: ['4.25 inch slide', 'Commander model', { raise: .85, move: 1.03, range: .85 }, .85], long: ['6 inch slide', 'Target long slide', { range: 1.35, aim: .7, raise: 1.1 }, 1.25] },
    mag: { std: ['7 round magazine', 'Original capacity', { mag: 7 }, 'flush'], ext: ['10 round magazine', 'Extended single stack', { mag: 10, reload: 1.1 }, 'pistolLong'] } } },
  glint: { slot: 2, name: 'Glint 17', from: 'Glock 17', kind: 'Pistol', dmg: 19, rpm: 430, mag: 17, reload: 1.25, spread: .020, ads: .008, recoil: .012, range: 16, snd: 1.35, pistol: true, parts: {
    optic: O('iron', 'mini'), muzzle: Z('none', 'comp', 'supp'),
    barrel: { std: ['4.5 inch slide', 'Glock 17 length', {}, 1], short: ['4 inch slide', 'Glock 19 length', { raise: .85, move: 1.03, range: .88 }, .87], long: ['5.3 inch slide', 'Glock 34 length', { range: 1.3, aim: .75, raise: 1.08 }, 1.2] },
    mag: { std: ['17 round magazine', 'Flush fit', { mag: 17 }, 'flush'], ext: ['33 round magazine', 'The long stick', { mag: 33, reload: 1.25 }, 'pistolStick'] },
    trigger: { std: ['Semi-automatic', 'As issued', {}], auto: ['Full auto switch', 'Glock 18 style, wild recoil', { auto: true, rpm: 2.1, recoil: 1.5, hip: 1.5, dmg: .72 }] } } },
  marshal: { slot: 2, name: 'Marshal 357', from: 'Colt Python', kind: 'Revolver', dmg: 55, rpm: 130, mag: 6, reload: 2.3, spread: .014, ads: .003, recoil: .05, range: 24, snd: .75, pistol: true, parts: {
    optic: O('iron', 'mini'), muzzle: Z('none', 'comp'),
    barrel: { std: ['4 inch barrel', 'Service length', {}, 1], short: ['2.5 inch barrel', 'Snub nose', { raise: .75, move: 1.04, range: .7, hip: 1.2 }, .6], long: ['8 inch barrel', 'Hunter length', { range: 1.6, dmg: 1.08, raise: 1.25 }, 1.8] },
    mag: { std: ['Loose rounds', 'One careful hand', { mag: 6 }, 'cyl'], quick: ['Speedloader', 'All six at once', { mag: 6, reload: .65 }, 'cyl'] } } },
  machete: { slot: 3, name: 'Machete', from: 'Latin American bush machete', kind: 'Melee', about: 'Quick, light on your feet and good for a second swing before they turn round.', dmg: 55, rpm: 115, mag: 0, reload: 0, spread: 0, ads: 0, recoil: 0, range: 2.4, move: 1.06, melee: true, snd: 1, parts: {} },
  wrench: { slot: 3, name: 'Pipe wrench', from: 'heavy steel plumbing wrench', kind: 'Melee', about: 'Slow and heavy. Two good hits will put anyone down.', dmg: 75, rpm: 80, mag: 0, reload: 0, spread: 0, ads: 0, recoil: 0, range: 2.5, melee: true, snd: 1, parts: {} },
};
export const PART_NAMES = { optic: 'Optic', muzzle: 'Muzzle', barrel: 'Barrel', mag: 'Magazine', grip: 'Grip and stock', ammo: 'Shells', trigger: 'Trigger' };
export const SKINS = { stock: 'Factory', team: 'Team paint', hazard: 'Hazard', camo: 'Woodland', arctic: 'Arctic', tiger: 'Tiger', carbon: 'Carbon', gold: 'Gold plate' };

export const MODES = {
  tdm: { name: 'Team deathmatch', goal: 40, time: 480, help: 'First team to 40 knockouts' },
  koth: { name: 'King of the hill', goal: 120, time: 600, help: 'Hold the middle until your clock runs out' },
  ctf: { name: 'Capture the flag', goal: 3, time: 600, help: 'Steal their flag, bring it home three times' },
};

/** A build is {gun, skin, optic:'dot', barrel:'std', ...}. Returns the gun's numbers with its attachments applied. */
export function stats(w) {
  const g = GUNS[w.gun], r = { ...g, dmg: g.dmg, hip: 1, aim: 1, move: g.move || 1, raise: 1, zoom: 1.25, quiet: false, auto: !!g.auto };
  for (const slot in g.parts) {
    const o = g.parts[slot][w[slot]] || Object.values(g.parts[slot])[0], m = o[2];
    for (const k in m) {
      if (k === 'mag' || k === 'zoom' || k === 'pellets' || k === 'quiet' || k === 'auto') r[k] = m[k];
      else if (k === 'dmgSet') r.dmg = m[k]; else r[k] *= m[k];
    }
  }
  r.spread = g.spread * r.hip; r.adsSpread = g.ads * r.aim; r.adsTime = .17 * r.raise; return r;
}
/** How one slot should be drawn: the 4th entry of the option, or its key. */
export function look(w, slot) { const p = GUNS[w.gun].parts[slot]; if (!p) return null; const k = p[w[slot]] ? w[slot] : Object.keys(p)[0]; return p[k][3] ?? k; }
export function build(gun, given = {}) {
  const g = Object.hasOwn(GUNS, gun) ? gun : 'kestrel', w = { gun: g, skin: Object.hasOwn(SKINS, given.skin) ? given.skin : 'stock' };
  for (const s in GUNS[g].parts) w[s] = Object.hasOwn(GUNS[g].parts[s], given[s]) ? given[s] : Object.keys(GUNS[g].parts[s])[0];
  return w;
}
export const pack = w => [w.gun, w.skin, ...Object.keys(GUNS[w.gun].parts).map(s => w[s])];
/** Builds arrive from other players, so unknown ids fall back to standard parts. */
export function unpack(a) {
  a = Array.isArray(a) ? a.map(String) : []; const g = Object.hasOwn(GUNS, a[0]) ? a[0] : 'kestrel', w = { skin: a[1] };
  Object.keys(GUNS[g].parts).forEach((s, i) => { w[s] = a[i + 2]; }); return build(g, w);
}
