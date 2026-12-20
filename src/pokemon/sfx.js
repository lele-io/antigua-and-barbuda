// Pokémon Season sounds: all synthesized with Web Audio (no files). Same master level as the racket game (sfx.js 0.35).
// Small random pitch / volume per play so repeats don't sound copied.
let ctx = null, master = null, on = true;
const A = () => {
  if (!ctx) { try { ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = 0.35; master.connect(ctx.destination); } catch (e) { return null; } }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
};
export const setSound = (v) => { on = v; if (master) master.gain.value = v ? 0.35 : 0; };
const rnd = (k = 0.04) => 1 + (Math.random() * 2 - 1) * k;

function tone(f, dur, { type = "sine", gain = 0.3, at = 0, f2 = null, attack = 0.005, q = 0 } = {}) {
  const c = A(); if (!c || !on) return;
  const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f * rnd(0.02), t);
  if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * rnd(0.1), t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
let noiseBuf = null;
function noise(dur, { gain = 0.3, at = 0, from = 800, to = 3000, type = "bandpass", q = 1 } = {}) {
  const c = A(); if (!c || !on) return;
  if (!noiseBuf) { noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noiseBuf; s.loop = true; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from * rnd(), t); f.frequency.exponentialRampToValueAtTime(to * rnd(), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain * rnd(0.1), t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.05);
}
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);   // midi -> Hz

// power meter: a held tone that rises with the power; pulses at max
let meterOsc = null, meterGain = null;
export function meter(p) {
  const c = A(); if (!c) return;
  if (!meterOsc) { meterOsc = c.createOscillator(); meterGain = c.createGain(); meterOsc.type = "triangle"; meterGain.gain.value = 0; meterOsc.connect(meterGain); meterGain.connect(master); meterOsc.start(); }
  meterOsc.frequency.setTargetAtTime(220 + p * 500, c.currentTime, 0.03);
  meterGain.gain.setTargetAtTime(on ? (p > 0.97 ? 0.08 + 0.05 * Math.sin(c.currentTime * 30) : 0.06) : 0, c.currentTime, 0.02);
}
export function meterOff() { if (meterGain && ctx) meterGain.gain.setTargetAtTime(0, ctx.currentTime, 0.02); }

export const sfx = {
  whoosh: () => noise(0.35, { gain: 0.35, from: 400, to: 2600, q: 0.8 }),
  pop: () => { tone(520, 0.09, { type: "square", gain: 0.12, f2: 180 }); noise(0.06, { gain: 0.25, from: 2000, to: 600 }); },
  impact: () => { tone(160, 0.18, { type: "sine", gain: 0.5, f2: 60 }); noise(0.12, { gain: 0.35, from: 3000, to: 500, type: "lowpass" }); },
  suck: () => tone(300, 0.35, { type: "sine", gain: 0.2, f2: 1400 }),
  snap: () => { tone(900, 0.05, { type: "square", gain: 0.12 }); tone(1300, 0.06, { type: "square", gain: 0.08, at: 0.03 }); },
  bounce: (k = 1) => tone(200 * k, 0.08, { type: "sine", gain: 0.2 * k, f2: 120 }),
  click: (i) => { const f = NOTE(72 + i * 4); tone(f, 0.06, { type: "square", gain: 0.14 }); noise(0.04, { gain: 0.15, from: 4000, to: 2000 }); },
  heartbeat: () => { tone(70, 0.14, { gain: 0.5, f2: 45 }); tone(65, 0.14, { gain: 0.35, f2: 42, at: 0.18 }); },
  slam: () => { tone(110, 0.25, { type: "sawtooth", gain: 0.18, f2: 55 }); noise(0.15, { gain: 0.3, from: 1200, to: 200, type: "lowpass" }); },
  burst: () => { noise(0.5, { gain: 0.45, from: 6000, to: 400, type: "lowpass" }); tone(880, 0.4, { gain: 0.12, f2: 1760 }); },
  // catch jingle: grander per tier (0 common .. 5 godly)
  jingle(t) {
    const base = 72, steps = [[0, 4, 7], [0, 4, 7, 12], [0, 4, 7, 11, 14], [0, 4, 7, 12, 16, 19], [0, 3, 7, 10, 14, 17, 19], [0, 4, 7, 12, 16, 19, 24, 28]][t];
    const gap = t < 2 ? 0.07 : 0.1;
    steps.forEach((s, i) => tone(NOTE(base + s), 0.35 + t * 0.08, { type: t > 2 ? "triangle" : "square", gain: t > 2 ? 0.22 : 0.1, at: i * gap }));
    if (t >= 3) steps.forEach((s, i) => tone(NOTE(base + s - 12), 0.8, { type: "sine", gain: 0.18, at: i * gap }));
  },
  womp: () => { tone(330, 0.22, { type: "sawtooth", gain: 0.12, f2: 220 }); tone(250, 0.45, { type: "sawtooth", gain: 0.12, f2: 130, at: 0.22 }); },
  coin: (i = 0) => { tone(NOTE(88 + (i % 5)), 0.06, { type: "square", gain: 0.07 }); tone(NOTE(95 + (i % 5)), 0.08, { type: "square", gain: 0.05, at: 0.04 }); },
  tick: (i) => tone(NOTE(76 + i), 0.04, { type: "triangle", gain: 0.08 }),
  type: () => tone(1600, 0.02, { type: "square", gain: 0.03 }),
  fanfare: () => [0, 4, 7, 12, 7, 12, 16].forEach((s, i) => tone(NOTE(67 + s), i === 6 ? 0.7 : 0.16, { type: "square", gain: 0.1, at: i * 0.12 })),
  chime: (deep = false) => [0, 7, 12, 19].forEach((s, i) => tone(NOTE((deep ? 43 : 79) + s), deep ? 2.2 : 1, { gain: deep ? 0.3 : 0.12, at: i * 0.09 })),
  twinkle: () => [0, 7, 12, 16, 19].forEach((s, i) => tone(NOTE(96 + s), 0.15, { gain: 0.04, at: i * 0.04 })),
  stamp: () => { tone(90, 0.2, { gain: 0.45, f2: 50 }); noise(0.08, { gain: 0.3, from: 1500, to: 300, type: "lowpass" }); },
  stomp: () => tone(55, 0.25, { gain: 0.45, f2: 35 }),
  rumble: () => noise(1.4, { gain: 0.35, from: 120, to: 60, type: "lowpass" }),
  ui: () => tone(660, 0.05, { type: "triangle", gain: 0.06 }),
  bang: () => { tone(60, 0.5, { gain: 0.5, f2: 40 }); noise(0.4, { gain: 0.3, from: 800, to: 100, type: "lowpass" }); },
  arceus: () => { [0, 7, 12, 16, 19, 24].forEach((s, i) => tone(NOTE(60 + s), 2.4, { type: "triangle", gain: 0.16, at: i * 0.22 })); [0, 12].forEach((s, i) => tone(NOTE(36 + s), 3, { gain: 0.35, at: i * 0.4 })); },
};
