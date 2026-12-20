// Gym Challenge sounds, all synthesized (own AudioContext like Steel Ball Run's RaceAudio): telegraph warnings, impacts per type,
// the leader intro sting and the badge award fanfare. One call per action: gymAudio.play(name, {v, k}).
const N = (m) => 440 * 2 ** ((m - 69) / 12), rnd = (a) => 1 + (Math.random() - 0.5) * a;
class GymAudio {
  constructor() { this.c = null; }
  init() {
    if (this.c !== null) { if (this.c?.state === "suspended") this.c.resume().catch(() => {}); return !!this.c; }
    try {
      const c = this.c = new AudioContext(), comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5;
      this.out = c.createGain(); this.out.gain.value = 0.42; this.out.connect(comp); comp.connect(c.destination);
      const b = this.nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { this.c = false; }
    return !!this.c;
  }
  noise(dur, f, q, g, type = "bandpass", at = 0, f1 = 0) {
    const c = this.c; if (!c) return; const t = c.currentTime + at, s = c.createBufferSource(); s.buffer = this.nb; s.loop = true;
    const F = c.createBiquadFilter(); F.type = type; F.frequency.setValueAtTime(f, t); if (f1) F.frequency.exponentialRampToValueAtTime(f1, t + dur); F.Q.value = q;
    const G = c.createGain(); G.gain.setValueAtTime(0.0001, t); G.gain.linearRampToValueAtTime(g, t + Math.min(0.02, dur / 4)); G.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(F); F.connect(G); G.connect(this.out); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  tone(f0, f1, dur, g, type = "sine", at = 0) {
    const c = this.c; if (!c) return; const t = c.currentTime + at, o = c.createOscillator(), G = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    G.gain.setValueAtTime(0.0001, t); G.gain.linearRampToValueAtTime(g, t + 0.01); G.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(G); G.connect(this.out); o.start(t); o.stop(t + dur + 0.02);
  }
  play(n, o = {}) {
    if (!this.init()) return;
    const v = o.v ?? 1, T = (...a) => { a[3] *= v; this.tone(...a); }, Z = (...a) => { a[3] *= v; this.noise(...a); };
    switch (n) {
      // telegraphs: short, rising, readable from across the court
      case "warn": T(660 * rnd(0.05), 990, 0.16, 0.12, "square"); T(990, 1320, 0.14, 0.08, "square", 0.18); break;
      case "warnZap": Z(0.9, 3000, 4, 0.18, "bandpass", 0, 7000); T(220, 1760, 0.9, 0.05, "sawtooth"); T(880, 880, 0.08, 0.1, "square"); T(880, 880, 0.08, 0.1, "square", 0.3); break;
      case "warnRock": Z(1.0, 160, 0.7, 0.6, "lowpass", 0, 420); T(55, 70, 1.0, 0.25, "sine"); break;
      case "warnHail": Z(0.8, 5200, 1.2, 0.18, "highpass", 0, 2600); T(1760, 880, 0.6, 0.04, "sine"); break;
      case "warnFire": Z(1.1, 400, 0.6, 0.45, "lowpass", 0, 1800); T(90, 160, 1.1, 0.12, "sawtooth"); break;
      // impacts
      case "zap": Z(0.06, 5000, 0.6, 1.3, "highpass"); Z(0.45, 1800, 0.8, 0.9, "bandpass", 0.02, 300); T(1400 * rnd(0.1), 90, 0.35, 0.3, "sawtooth"); T(60, 30, 0.6, 0.7, "sine"); break;
      case "thunder": Z(1.6, 220, 0.5, 0.8, "lowpass", 0.15, 70); break;
      case "rock": T(70 * rnd(0.1), 28, 0.5, 0.9, "sine"); Z(0.4, 300, 0.8, 1.1, "lowpass"); Z(0.25, 1800, 1, 0.4, "bandpass", 0.04); break;
      case "crumble": for (let i = 0; i < 5; i++) Z(0.12, 600 + i * 260, 1.4, 0.35, "bandpass", i * 0.06); break;
      case "hail": Z(0.12, 6000, 2, 0.5, "highpass"); T(2400 * rnd(0.2), 1800, 0.12, 0.1, "triangle"); T(3200 * rnd(0.2), 2600, 0.1, 0.06, "sine", 0.03); break;
      case "ignite": Z(0.6, 500, 0.7, 0.9, "bandpass", 0, 2600); T(110, 55, 0.5, 0.35, "sawtooth"); break;
      case "burn": Z(0.3, 900, 0.8, 0.35, "bandpass"); T(300, 160, 0.2, 0.08, "sawtooth"); break;
      case "splash": Z(0.25 * rnd(0.3), 1400 * rnd(0.3), 0.9, 0.22, "bandpass", 0, 500); break;
      case "slip": Z(0.3, 1800, 1.2, 0.3, "bandpass", 0, 600); T(520, 260, 0.2, 0.06, "triangle"); break;
      case "bend": T(440, 880, 0.3, 0.1, "sine"); T(660, 1320, 0.3, 0.07, "sine", 0.04); Z(0.3, 2400, 3, 0.2, "bandpass", 0, 5200); break;
      case "fade": T(980, 420, 0.4, 0.07, "sine"); Z(0.4, 3000, 2, 0.12, "bandpass", 0, 900); break;
      case "unfade": T(420, 980, 0.25, 0.08, "sine"); break;
      case "dragon": T(70, 50, 1.2, 0.6, "sawtooth"); T(105, 80, 1.2, 0.3, "square"); Z(1.2, 300, 0.6, 0.7, "lowpass", 0, 1200); break;
      // Elite Four: Will's mirror (a glassy rising chime, then a reversed swell), Koga's poison (low bubbling hiss)
      case "warnMirror": [0, 7, 12, 19].forEach((x, i) => T(N(76 + x), N(76 + x), 0.35, 0.07, "sine", i * 0.08)); Z(0.9, 4200, 3, 0.12, "bandpass", 0, 9000); break;
      case "mirror": T(N(88), N(64), 0.4, 0.12, "triangle"); T(N(64), N(88), 0.4, 0.09, "triangle"); Z(0.35, 6000, 2, 0.25, "highpass"); T(70, 45, 0.3, 0.5, "sine"); break;
      case "unmirror": T(N(76), N(83), 0.25, 0.07, "sine"); break;
      case "warnPoison": for (let i = 0; i < 6; i++) T(180 * rnd(0.4), 420 * rnd(0.3), 0.16, 0.07, "sine", i * 0.16); Z(1.1, 700, 1.4, 0.25, "bandpass", 0, 300); break;
      case "poison": Z(0.7, 900, 0.8, 0.6, "bandpass", 0, 250); T(160, 70, 0.5, 0.25, "sawtooth"); for (let i = 0; i < 4; i++) T(300 * rnd(0.5), 700 * rnd(0.3), 0.1, 0.08, "sine", 0.05 + i * 0.08); break;
      case "bubble": for (let i = 0; i < 3; i++) T(220 * rnd(0.5), 520 * rnd(0.3), 0.1, 0.07, "sine", i * 0.07); break;
      case "e4intro": [0, 3, 7, 12].forEach((s, i) => T(N(50 + s), N(50 + s), 0.7, 0.13, "sawtooth", i * 0.11)); T(60, 30, 0.9, 0.7, "sine"); Z(0.9, 1800, 0.6, 0.45, "lowpass", 0, 300); break;
      case "item": T(N(79), N(79), 0.12, 0.1, "square"); T(N(84), N(84), 0.12, 0.1, "square", 0.08); T(N(91), N(91), 0.3, 0.08, "triangle", 0.16); break;
      case "flip": Z(0.12, 3000, 1.2, 0.25, "bandpass", 0, 1200); break;
      case "stamp": T(110, 40, 0.3, 0.8, "sine"); Z(0.12, 1200, 0.8, 0.6, "bandpass"); break;
      case "champion": [0, 4, 7, 12, 7, 12, 16, 19, 24].forEach((s, i) => T(N(60 + s), N(60 + s), 0.55, 0.11, i % 2 ? "triangle" : "square", i * 0.12)); T(55, 30, 1.2, 0.6, "sine"); Z(1.4, 7000, 1, 0.22, "highpass", 0.6); break;
      // presentation
      case "intro": [0, 7, 12].forEach((s, i) => T(N(57 + s), N(57 + s), 0.5, 0.14, "square", i * 0.09)); T(80, 40, 0.6, 0.6, "sine"); Z(0.5, 2800, 0.7, 0.4, "highpass", 0, 900); break;
      case "slam": T(90, 36, 0.35, 0.8, "sine"); Z(0.2, 900, 0.8, 0.7, "bandpass"); break;
      case "badge": [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => T(N(72 + s), N(72 + s), 0.5, 0.1, "triangle", i * 0.07)); Z(0.8, 7000, 1, 0.25, "highpass", 0.4); T(60, 30, 0.6, 0.6, "sine"); break;
      case "shine": T(2093, 2093, 0.5, 0.06, "sine"); T(3136, 3136, 0.6, 0.04, "sine", 0.06); break;
    }
  }
}
export const gymAudio = new GymAudio();
