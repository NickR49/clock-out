// All sound is synthesised, so there are no audio files to load.
let ctx, out, noise;
export const ear = { x: 0, y: 0, z: 0, yaw: 0 };
export function unlock() {
  if (ctx) { ctx.resume(); return; }
  const C = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!C) return;
  ctx = new C();
  const comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination);
  out = ctx.createGain(); out.gain.value = vol; out.connect(comp);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
let vol = .5;
export function volume(v) { vol = v; if (out) out.gain.value = v; }
function chain(g, pos) {
  let k = 1, pan = 0;
  if (pos) {
    const dx = pos.x - ear.x, dz = pos.z - ear.z, d = Math.hypot(dx, dz, pos.y - ear.y);
    k = 1 / (1 + d * d / 90); if (k < .015) return null;
    pan = d > .5 ? (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / d : 0;
  }
  const a = ctx.createGain(), p = ctx.createStereoPanner(); p.pan.value = pan * .7; a.connect(p); p.connect(out);
  return [a, g * k];
}
function burst(freq, q, dur, gain, pos, type = 'lowpass', to = freq * .3, delay = 0) {
  if (!ctx) return; const c = chain(gain, pos); if (!c) return;
  const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
  c[0].gain.setValueAtTime(c[1], t); c[0].gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(f); f.connect(c[0]); s.start(t, Math.random() * .5); s.stop(t + dur);
}
function tone(f0, f1, dur, gain, pos, type = 'sine', delay = 0) {
  if (!ctx) return; const c = chain(gain, pos); if (!c) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  c[0].gain.setValueAtTime(.0001, t); c[0].gain.linearRampToValueAtTime(c[1], t + .006); c[0].gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(c[0]); o.start(t); o.stop(t + dur);
}
export const sfx = {
  shot(k, quiet, pos) {
    if (quiet) { burst(1400, 1, .09, .35, pos); return; }
    burst(5200 * k, .7, .07, .7, pos); burst(1100 * k, .7, .22 / Math.sqrt(k), .8, pos); tone(170 * k, 45, .12, .8, pos);
  },
  swing: pos => burst(900, 2, .18, .3, pos, 'bandpass', 300),
  slash: pos => { burst(2600, 3, .16, .4, pos, 'bandpass', 700); burst(5200, 5, .1, .16, pos, 'bandpass', 2500, .02); },
  splash: pos => { burst(1500, .7, .45, .55, pos, 'lowpass', 260); burst(3600, .8, .3, .25, pos, 'bandpass', 1500, .06); },
  snap: pos => { for (let i = 0; i < 5; i++) burst(1900 - i * 180, 4, .05, .8, pos, 'bandpass', 700, i * .035 + Math.random() * .02); burst(700, .7, .4, .6, pos, 'lowpass', 120, .1); },
  rustle: pos => burst(2600, .7, .16, .12, pos, 'bandpass', 1700),
  croc: pos => { tone(74, 46, .5, 1.1, pos, 'sawtooth'); burst(420, 1.2, .45, .8, pos, 'lowpass', 120); burst(1800, 3, .05, 1, pos, 'bandpass', 700, .27); burst(1500, .7, .4, .5, pos, 'lowpass', 300, .1); },
  snake: pos => { burst(5600, 1.4, .5, .5, pos, 'bandpass', 3600); burst(900, 2, .1, .5, pos, 'bandpass', 300, .33); },
  clank: pos => { tone(620, 540, .25, .3, pos, 'triangle'); burst(2500, 1, .08, .5, pos); },
  dry: () => tone(1500, 900, .04, .15, null, 'square'),
  click: (d = 0) => { burst(3000, 3, .05, .35, null, 'bandpass', 2000, d); },
  step: pos => burst(420, 1, .08, .16, pos),
  hit: () => tone(1250, 1150, .09, .28, null, 'triangle'),
  head: () => { tone(1700, 1600, .16, .35, null, 'triangle'); tone(2550, 2500, .1, .2); },
  kill: () => { tone(880, 860, .1, .3, null, 'triangle'); tone(1320, 1300, .2, .3, null, 'triangle', .08); },
  hurt: () => burst(300, 1, .14, .6),
  boom: pos => { burst(1600, .6, .7, 1.6, pos, 'lowpass', 60); tone(110, 28, .6, 1.5, pos); },
  bounce: pos => tone(900, 700, .05, .2, pos, 'triangle'),
  pin: () => { tone(2600, 2100, .05, .16, null, 'triangle'); burst(4200, 3, .04, .25, null, 'bandpass', 3000, .05); },
  hiss: pos => burst(3800, .6, 2.6, .5, pos, 'bandpass', 1500),
  bang: pos => { burst(7000, .5, .28, 1.5, pos, 'lowpass', 300); tone(240, 50, .2, 1.1, pos); },
  ringing: k => { tone(3150, 3100, 1 + k * 2.4, .16 * k); tone(4720, 4700, .8 + k * 1.8, .07 * k); },
  dash: pos => burst(600, 1, .3, .4, pos, 'bandpass', 2400),
  heal: pos => [523, 659, 784].forEach((f, i) => tone(f, f, .25, .22, pos, 'sine', i * .07)),
  brace: pos => tone(140, 260, .35, .5, pos, 'sawtooth'),
  ping: pos => { tone(1100, 1100, .5, .25, pos); tone(1650, 1650, .4, .12, pos, 'sine', .12); },
  pick: () => { tone(520, 780, .12, .3, null, 'triangle'); },
  horn: pos => { tone(311, 308, 1.3, 1.6, pos, 'sawtooth'); tone(370, 367, 1.3, 1.6, pos, 'sawtooth'); },
  train: pos => burst(240, .8, .4, 1.4, pos, 'lowpass', 180),
  cap: good => (good ? [392, 523, 659] : [392, 330, 262]).forEach((f, i) => tone(f, f, .3, .3, null, 'square', i * .13)),
  end: win => (win ? [392, 392, 523, 659, 784] : [392, 370, 349, 262]).forEach((f, i) => tone(f, f, .4, .3, null, 'sawtooth', i * .16)),
};
