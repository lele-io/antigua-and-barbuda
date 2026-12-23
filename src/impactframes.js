// Impact frames (owner 2026-12-22, the Bare Hand racket): a few hand-drawn-anime style frames over the finished picture on a hit. The real
// scene is copied off the canvas and re-inked in one shader (so the players and the court stay in the drawing), each frame is held for
// about two film frames and re-drawn with new lines. Style studies, no footage: Conqueror's Haki (black lightning, red rim), Galaxy Impact
// (spiral galaxy, white burst), manga ink, negative, shattered glass.
//   smash   -> only pure black, white and red (uPal 1)
//   perfect -> one of the colored sequences, in turn
// Settings → Screen shake and flashes → Reduced: one faint frame, no black / white flashing.
import * as THREE from "three";
import { h, skipMark } from "./ui.js";
import { sfx } from "./sfx.js";

const FRAME = 0.07;      // s one drawing is held
const MIN_GAP = 0.45;    // s between two sequences, so two holders in a fast rally cannot stack them
// drawings: 0 ink on white, 1 white on black, 2 black on red, 3 haki on white, 4 haki on black, 5 galaxy, 6 galaxy burst, 7 negative, 8 shattered
export const SMASH_SEQ = [[0, 1, 2, 4], [3, 4, 2, 0], [8, 2, 1, 3]];
export const PERFECT_SEQ = { haki: [4, 3, 4], galaxy: [5, 6, 5], negative: [7, 0, 7], shatter: [8, 1, 8] };
const PERFECT_ORDER = Object.keys(PERFECT_SEQ);

const FRAG = /* glsl */`
precision highp float;
uniform sampler2D tScene, tMask; uniform vec2 uRes, uC; uniform float uSeed, uMode, uPal, uMix, uGrow;
#define TAU 6.2831853
float h1(float n){ return fract(sin(n * 127.1 + uSeed * 3.17) * 43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed * 1.73) * 43758.5453); }
float n1(float x){ float i = floor(x); return mix(h1(i), h1(i + 1.0), fract(x)); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
vec3 sc(vec2 uv){ return texture2D(tScene, clamp(uv, 0.001, 0.999)).rgb; }
float lum(vec2 uv){ return dot(sc(uv), vec3(0.3, 0.59, 0.11)); }
float aa(float d){ float w = max(fwidth(d), 1e-4); return smoothstep(w, -w, d); }   // 1 where d < 0
// the scene as flat shapes (owner: no outlines, only the colors): its dark areas filled in; thin dark lines are dropped by taking the
// brightest of a few neighbours first
float dark(vec2 uv){ vec2 e = vec2(uRes.y / uRes.x, 1.0) / 420.0;
  float l = max(max(max(lum(uv - e), lum(uv + e)), max(lum(uv + vec2(e.x, -e.y)), lum(uv + vec2(-e.x, e.y)))), lum(uv));
  return max(smoothstep(0.34, 0.325, l), step(0.9, texture2D(tMask, uv).a)); }   // (tMask = the players, always solid)
// manga focus lines: wedges that start somewhere out from the hit and widen toward the edge
float focus(float a, float r, float n, float in0, float w, float s){
  float x = (a / TAU + 0.5) * n, i = mod(floor(x), n), f = abs(fract(x) - 0.5);
  float st = in0 + 0.55 * h1(i + s), keep = step(0.35, h1(i * 1.7 + s + 9.0));
  float hw = w * (0.35 + 0.65 * h1(i * 2.3 + s)) * smoothstep(st, st + 0.75, r);
  return keep * step(st, r) * smoothstep(hw + 0.02, hw - 0.02, f); }
// spiky burst: distance to its outline (< 0 inside)
float burst(float a, float r, float R, float n, float s){
  float x = (a / TAU + 0.5) * n, i = mod(floor(x), n), f = 1.0 - abs(2.0 * fract(x) - 1.0);
  return r - R * (0.30 + (0.25 + 1.25 * pow(h1(i + s), 3.0)) * pow(f, 1.7)); }
// jagged lightning from the hit outward, with forks: distance to the nearest bolt minus its width (< 0 inside)
float ray(vec2 p, float ang, float len, float w, float s){
  float c = cos(ang), k = sin(ang); vec2 q = vec2(c * p.x + k * p.y, -k * p.x + c * p.y);
  float y = (n1(q.x * 7.0 + s) - 0.5) * 0.26 * smoothstep(0.0, 0.35, q.x) + (n1(q.x * 23.0 + s * 2.0) - 0.5) * 0.075 + (n1(q.x * 61.0 + s) - 0.5) * 0.018;
  float d = abs(q.y - y) * 0.72 - w * (1.0 - smoothstep(0.1, len, q.x)) * (0.55 + 0.9 * n1(q.x * 15.0 + s * 3.0));
  return max(d, max(-q.x, q.x - len)); }
float bolts(vec2 p, float w){ float d = 9.0;
  for (int i = 0; i < 9; i++) { float f = float(i), a = TAU * (f + 0.8 * h1(f + 40.0)) / 9.0, L = 0.75 + 0.8 * h1(f + 50.0), s = 13.0 * f + 3.0;
    d = min(d, ray(p, a, L, w, s));
    float x0 = 0.18 + 0.3 * h1(f + 60.0), y0 = (n1(x0 * 7.0 + s) - 0.5) * 0.26 * smoothstep(0.0, 0.35, x0);
    vec2 o = vec2(cos(a) * x0 - sin(a) * y0, sin(a) * x0 + cos(a) * y0);
    d = min(d, ray(p - o, a + (h1(f + 70.0) > 0.5 ? 0.7 : -0.7), L * 0.5, w * 0.55, s + 5.0)); }
  return d; }
vec3 galaxy(vec2 p, float r, float a){
  float arm = 0.5 + 0.5 * cos(2.0 * (a + 2.6 * log(r + 0.05)) + 2.4 * fbm(p * 3.2));
  float cl = fbm(p * 4.0 + 3.0) * 0.7 + 0.5 * fbm(p * 11.0);
  float g = pow(arm, 1.6) * exp(-r * 1.25) * (0.5 + 1.3 * cl);
  vec3 c = vec3(0.015, 0.01, 0.07) + vec3(0.09, 0.03, 0.26) * cl;
  c += g * mix(vec3(1.0, 0.30, 0.85), vec3(0.25, 0.42, 1.0), smoothstep(0.1, 0.85, r)) * 1.7;
  c += exp(-r * 7.0) * vec3(1.0, 0.85, 1.0) * 1.3;
  for (int k = 0; k < 3; k++) { float z = 26.0 + 24.0 * float(k); vec2 g2 = p * z + float(k) * 17.0, i = floor(g2), f = fract(g2) - 0.5; float h = h2(i);
    c += step(0.90, h) * smoothstep(0.22, 0.0, length(f - (vec2(h2(i + 3.0), h2(i + 5.0)) - 0.5) * 0.6)) * (0.5 + h2(i + 9.0)); }
  return c; }
void main(){
  vec2 uv = gl_FragCoord.xy / uRes, p = (gl_FragCoord.xy - uC) / uRes.y; float r = length(p), a = atan(p.y, p.x);
  vec3 W = vec3(1.0), K = vec3(0.0), R = vec3(0.90, 0.02, 0.07), base = sc(uv), c;
  float P = uPal, m = uMode, g = uGrow;
  if (m < 0.5) {            // ink on white
    c = mix(W, K, dark(uv));
    c = mix(c, K, max(focus(a, r, 110.0, 0.32, 0.42, 1.0), focus(a, r, 300.0, 0.45, 0.4, 5.0)));
    float b = burst(a, r, 0.27 * g, 30.0, 3.0); c = mix(c, P > 0.5 ? R : W, aa(b)); c = mix(c, W, aa(r - 0.055 * g));
  } else if (m < 1.5) {     // white on black
    c = mix(K, W, dark(uv));
    c = mix(c, W, max(focus(a, r, 90.0, 0.26, 0.36, 2.0), focus(a, r, 260.0, 0.5, 0.35, 6.0)));
    float b = burst(a, r, 0.33 * g, 24.0, 8.0); c = mix(c, W, aa(b));
    c = mix(c, K, aa(bolts(p, 0.010)) * step(r, 0.33 * g));
  } else if (m < 2.5) {     // black shapes on red
    c = mix(R, K, dark(uv));
    c = mix(c, K, focus(a, r, 120.0, 0.30, 0.44, 3.0));
    float b = burst(a, r, 0.36 * g, 20.0, 12.0); c = mix(c, W, aa(b));
    c = mix(c, W, focus(a, r, 70.0, 0.55, 0.12, 21.0));
  } else if (m < 3.5) {     // Conqueror's Haki on white: thick black lightning, crimson rim
    float b = bolts(p, 0.019 * g);
    c = mix(W, K, dark(uv));
    if (P < 0.5) c = mix(c, vec3(1.0, 0.55, 0.72), exp(-max(b, 0.0) * 26.0) * 0.85);
    c = mix(c, R, aa(b - 0.009)); c = mix(c, K, aa(b));
    c = mix(c, K, focus(a, r, 190.0, 0.7, 0.3, 4.0));
    float s = burst(a, r, 0.17 * g, 16.0, 5.0); c = mix(c, W, aa(s));
  } else if (m < 4.5) {     // Conqueror's Haki on black: black cores in a white-hot, red edged rim
    float b = bolts(p, 0.016 * g); vec3 bg = P > 0.5 ? K : mix(vec3(0.05, 0.0, 0.04), vec3(0.30, 0.0, 0.10), exp(-r * 2.2) * (0.5 + fbm(p * 5.0)));
    c = mix(bg, P > 0.5 ? R : vec3(0.42, 0.0, 0.10), dark(uv));
    if (P < 0.5) c += vec3(0.95, 0.05, 0.25) * exp(-max(b, 0.0) * 20.0) * 0.9;
    c = mix(c, R, aa(b - 0.014)); c = mix(c, W, aa(b - 0.007)); c = mix(c, K, aa(b));
    c = mix(c, R, focus(a, r, 130.0, 0.6, 0.22, 7.0));
    float s = burst(a, r, 0.22 * g, 18.0, 9.0); c = mix(c, W, aa(s));
  } else if (m < 5.5) {     // Galaxy Impact: the sky turns into a spiral galaxy, everyone is a silhouette
    c = galaxy(p, r, a);
    c = mix(c, vec3(0.01, 0.0, 0.03), dark(uv) * 0.92);
    c = mix(c, W, focus(a, r, 80.0, 0.5, 0.12, 4.0));
    float s = burst(a, r, 0.20 * g, 22.0, 6.0); c = mix(c, W, aa(s));
  } else if (m < 6.5) {     // Galaxy Impact, the burst: four-point flare, shock ring, light streaming out
    vec3 G = galaxy(p * 0.7, r * 0.7, a); float st = max(focus(a, r, 150.0, 0.12, 0.4, 11.0), focus(a, r, 60.0, 0.2, 0.3, 31.0));
    c = mix(G * 1.3, mix(vec3(0.45, 0.75, 1.0), W, h1(floor((a / TAU + 0.5) * 60.0))), st * 0.85);
    c = mix(c, vec3(0.02, 0.0, 0.06), dark(uv) * 0.85);
    float f = 0.028 / (abs(p.x) * 5.0 * (abs(p.y) + 0.05) + 0.02) * exp(-r * 1.6) * 0.10 * g; c += f * vec3(0.8, 0.9, 1.0);
    float ring = abs(r - 0.42 * g - 0.03 * (n1(abs(a) * 9.0) - 0.5)) - 0.013; c = mix(c, W, aa(ring));
    float s = burst(a, r, 0.30 * g, 16.0, 2.0); c = mix(c, W, aa(s));
  } else if (m < 7.5) {     // negative: the picture inverted and pulled toward the hit
    vec2 d = (uv - uC / uRes); vec3 q = vec3(0.0);
    for (int i = 0; i < 8; i++) { float k = float(i) / 8.0 * 0.10; q += vec3(sc(uv - d * k * 1.3).r, sc(uv - d * k).g, sc(uv - d * k * 0.7).b); }
    c = 1.0 - q / 8.0; c = clamp((c - 0.5) * 1.9 + 0.42, 0.0, 1.0);
    c = mix(c, K, focus(a, r, 120.0, 0.45, 0.35, 8.0));
    float s = burst(a, r, 0.26 * g, 26.0, 4.0); c = mix(c, K, aa(s));
  } else {                  // shattered glass: shards of the picture knocked apart, some inverted
    vec2 q = vec2(log(r + 0.05) * 2.6, a / TAU * 13.0), id = vec2(0.0); float d1 = 9.0, d2 = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 i = floor(q) + vec2(x, y), w = vec2(i.x, mod(i.y + 6.5, 13.0)); vec2 o = i + 0.12 + 0.76 * vec2(h2(w), h2(w + 4.7)) - q; float d = length(o); if (d < d1) { d2 = d1; d1 = d; id = w; } else d2 = min(d2, d); }
    float k = h2(id + 2.0); vec2 u2 = uv + (vec2(h2(id), h2(id + 8.0)) - 0.5) * 0.10; float ink = dark(u2);
    if (P > 0.5) c = k < 0.4 ? mix(W, K, ink) : k < 0.75 ? mix(K, W, ink) : mix(R, K, ink);
    else c = k < 0.45 ? 1.0 - sc(u2) : k < 0.75 ? mix(vec3(0.02, 0.05, 0.16), vec3(0.6, 0.95, 1.0), ink) : sc(u2) * vec3(0.6, 0.95, 1.3);
    float cr = (d2 - d1) - 0.045 - 0.03 * exp(-r * 3.0); c = mix(c, W, aa(cr));
    float s = burst(a, r, 0.20 * g, 14.0, 3.0); c = mix(c, W, aa(s));
  }
  if (P > 0.5) {            // smashes: nothing but black, white and red
    float dw = distance(c, W), dk = distance(c, K), dr = distance(c, R); c = dr < dw && dr < dk ? R : dw < dk ? W : K;
  }
  gl_FragColor = vec4(mix(base, clamp(c, 0.0, 1.0), uMix), 1.0);
}`;

const NOMASK = new THREE.DataTexture(new Uint8Array(4), 1, 1); NOMASK.needsUpdate = true;
const V = new THREE.Vector3(), SZ = new THREE.Vector2();
class Quad {   // the shader on a full-screen quad
  constructor() {
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, vertexShader: "void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: FRAG,
      uniforms: { tScene: { value: null }, tMask: { value: NOMASK }, uRes: { value: new THREE.Vector2() }, uC: { value: new THREE.Vector2() }, uSeed: { value: 0 }, uMode: { value: 0 }, uPal: { value: 0 }, uMix: { value: 1 }, uGrow: { value: 1 } } });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.mesh); this.cam = new THREE.Camera(); this.U = this.mat.uniforms;
  }
  draw(renderer, tex, cx, cy, mode, pal, seed, grow, mix = 1) {
    const U = this.U; renderer.getDrawingBufferSize(SZ); U.tScene.value = tex; U.uRes.value.copy(SZ); U.uC.value.set(cx * SZ.x, cy * SZ.y);
    U.uMode.value = mode; U.uPal.value = pal; U.uSeed.value = seed; U.uGrow.value = grow; U.uMix.value = mix;
    const ac = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(null); renderer.render(this.scene, this.cam); renderer.autoClear = ac;
  }
  dispose() { this.mat.dispose(); this.mesh.geometry.dispose(); }
}

export class ImpactFrames {
  constructor(renderer) { this.r = renderer; this.q = null; this.run = null; this.last = -9; this.nS = 0; this.nP = 0; }
  // the shader is compiled when a match with the racket starts, not on the first hit
  warm() { this.q ||= new Quad(); this.r.compile(this.q.scene, this.q.cam); }
  // returns how long the sequence lasts (s), 0 = not played
  play(kind, at, { calm = false, players = [] } = {}) {
    const now = performance.now() / 1000; if (now - this.last < MIN_GAP) return 0; this.last = now;
    const smash = kind === "smash", seq = smash ? SMASH_SEQ[this.nS++ % SMASH_SEQ.length] : PERFECT_SEQ[PERFECT_ORDER[this.nP++ % PERFECT_ORDER.length]];
    this.run = { t0: now, seq: calm ? [seq[0]] : seq, pal: smash ? 1 : 0, at: at.clone(), seed: Math.random() * 50, calm, players };
    return this.run.seq.length * FRAME;
  }
  // every player drawn alone into a mask, so they stay solid silhouettes on any background
  mask(players, camera) {
    const r = this.r, w = SZ.x >> 1, hh = SZ.y >> 1; if (!this.mk) this.mk = new THREE.WebGLRenderTarget(w, hh); else if (this.mk.width !== w || this.mk.height !== hh) this.mk.setSize(w, hh);
    const ac = r.autoClear, c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(), sm = r.shadowMap.autoUpdate;
    r.setRenderTarget(this.mk); r.setClearColor(0, 0); r.clear(); r.autoClear = false; r.shadowMap.autoUpdate = false;
    for (const p of players) { if (!p.root?.visible) continue; const v = p.teamRing?.visible; if (p.teamRing) p.teamRing.visible = false; r.render(p.root, camera); if (p.teamRing) p.teamRing.visible = v; }
    r.setRenderTarget(null); r.setClearColor(c, a); r.autoClear = ac; r.shadowMap.autoUpdate = sm; this.q.U.tMask.value = this.mk.texture;
  }
  // main.js: before the picture is drawn: the models' own ink outlines are off while the frames show
  before(scene) {
    if (this.run && !this.run.calm) { if (!this.hid) { this.hid = []; scene.traverse((o) => { if (o.userData.outline && o.visible) { o.visible = false; this.hid.push(o); } }); } }
    else if (this.hid) { for (const o of this.hid) o.visible = true; this.hid = null; }
  }
  // main.js: right after the picture is drawn to the canvas
  render(camera) {
    const R = this.run; if (!R) return;
    const t = performance.now() / 1000 - R.t0, i = Math.floor(t / (R.calm ? 0.2 : FRAME)); if (i >= R.seq.length) { this.run = null; return; }
    this.q ||= new Quad(); this.r.getDrawingBufferSize(SZ);
    if (!this.tex || this.tex.image.width !== SZ.x || this.tex.image.height !== SZ.y) { this.tex?.dispose(); this.tex = new THREE.FramebufferTexture(SZ.x, SZ.y); this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; }
    this.r.copyFramebufferToTexture(this.tex);
    this.mask(R.players || [], camera);
    V.copy(R.at).project(camera); const back = V.z > 1, c = (v) => (back ? 0.5 : Math.max(0.12, Math.min(0.88, v * 0.5 + 0.5)));
    this.q.draw(this.r, this.tex, c(V.x), c(V.y), R.seq[i], R.pal, R.seed + i * 7.3, 0.85 + 0.12 * i, R.calm ? 0.22 : 1);
  }
}

// ---- the pull: a hand, a slam of impact frames, then the card (screens.js reveal)
export const HAND_PATH = "M12 36 C7 31 2 26 0.5 22 C-0.5 19 3 17.5 5.5 20 L11 26 L9.5 8 C9.3 4.4 14.3 4 14.8 7.6 L16.6 20 L17 3.4 C17.1 -0.3 22.4 -0.3 22.5 3.4 L23 20 L26 5.4 C26.8 1.9 31.8 2.9 31.2 6.6 L28.8 22 L33 12.6 C34.6 9.4 39 11.2 37.9 14.8 L32.6 34 C31.6 39 29.5 42 28.6 45 L28.6 58 L13.6 58 L13.6 45 C13.6 41 13.2 38.5 12 36 Z";
function handTexture(w, hh) {
  const c = document.createElement("canvas"); c.width = w; c.height = hh; const x = c.getContext("2d");
  x.fillStyle = "#d8d8d8"; x.fillRect(0, 0, w, hh); const k = hh / 66; x.translate(w * 0.5 - 20 * k, hh * 0.06); x.scale(k, k); x.fillStyle = "#101010"; x.fill(new Path2D(HAND_PATH));
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t;
}
export function playHandConvene({ card, calm = false }) {
  return new Promise((done) => {
    const cv = h("canvas", { style: "position:absolute;inset:0;width:100%;height:100%" }), root = h("div", { class: "hzc handc" }, cv); document.body.append(root);
    let R; try { R = new THREE.WebGLRenderer({ canvas: cv, antialias: false }); } catch (e) { root.remove(); return done(false); }
    const w = innerWidth, hh = innerHeight; R.setPixelRatio(Math.min(devicePixelRatio, 1.5)); R.setSize(w, hh, false);
    const q = new Quad(), tex = handTexture(Math.round(w), Math.round(hh)), t0 = performance.now(); let raf = 0, was = -1, hit = -1;
    // [drawing, black / white / red only, seconds held]: slams of quick frames with still holds between them
    const SEQ = calm ? [[4, 0, 1.4]] : [[4, 1, 0.75], [3, 1, 0.07], [2, 1, 0.07], [1, 1, 0.6], [5, 0, 0.75], [6, 0, 0.1], [0, 1, 0.07], [2, 1, 0.55]];
    const end = () => {
      mark.remove(); addEventListener("resize", fit); cancelAnimationFrame(raf); q.draw(R, tex, 0.5, 0.55, 4, 0, 3, 1);
      const b = h("button", { class: "btn hot", onclick: () => { removeEventListener("resize", fit); q.dispose(); tex.dispose(); R.dispose(); R.forceContextLoss(); root.remove(); done(true); } }, "Continue");
      root.append(h("div", { class: "revealcard", style: "--rc:#ff1f35;position:absolute;left:50%;top:50%;translate:-50% -50%" }, card.badge, h("div", { class: "dname" }, card.name), h("div", { class: "muted" }, card.sub), card.status, card.stats, h("div", { class: "row", style: "margin-top:12px" }, b)));
      b.focus();
    };
    const fit = () => { R.setSize(innerWidth, innerHeight, false); q.draw(R, tex, 0.5, 0.55, 4, 0, 3, 1); };
    const step = () => {
      let t = (performance.now() - t0) / 1000, i = 0; while (i < SEQ.length && t >= SEQ[i][2]) t -= SEQ[i++][2];
      if (i >= SEQ.length) return end();
      if (i !== was) { was = i; if (SEQ[i][2] > 0.3 && i !== hit) { hit = i; sfx.smash(); } }
      q.draw(R, tex, 0.5, 0.55, SEQ[i][0], SEQ[i][1], i * 7 + Math.floor(t / 0.12), 0.9 + Math.min(0.4, t * 0.5)); raf = requestAnimationFrame(step);
    };
    const mark = skipMark(end); root.append(mark);
    step();
  });
}
