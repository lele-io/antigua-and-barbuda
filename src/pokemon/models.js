// Blocky toon Pokémon built in code (no downloaded art). Each species = a body shape (biped / quad / bird / serpent / blob / bug)
// + features from its `look` (config.js), as a hierarchy of parts (body, head group, ears, limbs, tail, wings, segments) so every part
// animates on its own: idle (breathing, blinking, head look, tail wag, ear twitch, hop), walk (hop / waddle with squash, flap, body wave,
// heavy stomp), react (fast scurry), sleep (curled, slow breath), legendary hover (slow turn, ground glow). Small pixel textures
// (canvas 16×16, NearestFilter) + vertex-colour gradients (darker back, lighter belly) so blocks aren't flat.
import * as THREE from "three";
import { pkModel, pkPlay } from "./pkmodels.js";
import { BIG_SQUASH, DRAWN_MAX } from "./config.js";
export const drawnH = (h) => (h <= 1 ? h : 1 + (h - 1) * BIG_SQUASH);

let ramp = null;
export const toonRamp = () => { if (!ramp) { ramp = new THREE.DataTexture(new Uint8Array([80, 155, 215, 255]), 4, 1, THREE.RedFormat); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true; } return ramp; };
const TEX = {};
function mulberry(a) { return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function pixTex(kind) {
  if (TEX[kind]) return TEX[kind];
  const c = document.createElement("canvas"); c.width = c.height = 16; const x = c.getContext("2d"), r = mulberry(kind.length * 977 + 13);
  x.fillStyle = "#fff"; x.fillRect(0, 0, 16, 16);
  const px = (i, j, v) => { x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i, j, 1, 1); };
  if (kind === "fur") for (let k = 0; k < 40; k++) px((r() * 16) | 0, (r() * 16) | 0, 222 + ((r() * 20) | 0));
  if (kind === "scale") for (let j = 0; j < 16; j += 4) for (let i = (j / 4) % 2 * 2; i < 16; i += 4) { px(i, j + 3, 205); px(i + 1, j + 3, 205); px(i + 2, j + 2, 215); }
  if (kind === "feather") for (let j = 1; j < 16; j += 5) for (let i = 0; i < 16; i++) px(i, (j + Math.abs((i % 6) - 3)) % 16, 212);
  if (kind === "plain") for (let k = 0; k < 18; k++) px((r() * 16) | 0, (r() * 16) | 0, 236);
  if (kind === "rock") for (let k = 0; k < 70; k++) px((r() * 16) | 0, (r() * 16) | 0, 180 + ((r() * 60) | 0));
  if (kind === "grass") for (let k = 0; k < 60; k++) px((r() * 16) | 0, (r() * 16) | 0, 205 + ((r() * 50) | 0));
  if (kind === "tile") { for (let i = 0; i < 16; i++) { px(i, 0, 190); px(0, i, 190); px(i, 8, 200); px(8, i, 200); } for (let k = 0; k < 20; k++) px((r() * 16) | 0, (r() * 16) | 0, 220); }
  if (kind === "wood") for (let j = 0; j < 16; j += 3) for (let i = 0; i < 16; i++) if (r() < 0.6) px(i, j, 200);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return (TEX[kind] = t);
}
const PAT = { biped: "fur", quad: "fur", bird: "feather", serpent: "scale", blob: "plain", bug: "plain" };

const mats = new Map();
let VAR = null, PATTERN = "plain";
function M(c, opt = {}) {
  const key = c + ":" + (VAR || "") + ":" + (opt.tex === false ? "" : PATTERN) + ":" + (opt.glow || 0) + (opt.glowColor || "");
  if (!mats.has(key)) {
    let col = new THREE.Color(c), em = new THREE.Color(0), ei = 0;
    if (VAR === "dark") col.lerp(new THREE.Color("#1c1030"), 0.55);
    if (VAR === "light") { col.lerp(new THREE.Color("#ffffff"), 0.3); em = col.clone(); ei = 0.25; }
    if (opt.glow) { em = new THREE.Color(opt.glowColor || c); ei = opt.glow; }
    mats.set(key, new THREE.MeshToonMaterial({ color: col, emissive: em, emissiveIntensity: ei, gradientMap: toonRamp(), vertexColors: true, map: opt.tex === false ? null : pixTex(PATTERN) }));
  }
  return mats.get(key);
}
const geos = new Map();
function boxGeo(w, h, d) {   // vertical gradient in vertex colours: top (back) darker, bottom (belly) lighter
  const k = [w, h, d].map((v) => v.toFixed(3)).join(",");
  if (!geos.has(k)) {
    const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const v = p.getY(i) > 0 ? 0.86 : 1.06; col.set([v, v, v], i * 3); }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3)); geos.set(k, g);
  }
  return geos.get(k);
}
const box = (w, h, d, c, x = 0, y = 0, z = 0, opt) => { const m = new THREE.Mesh(boxGeo(w, h, d), M(c, opt)); m.position.set(x, y, z); m.castShadow = true; return m; };
const grp = (x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); return g; };
const EYE = "#16121c", WHITE = "#f4f4f4";
function shinyLook(L) {
  const rot = (c) => { const k = new THREE.Color(c), hsl = {}; k.getHSL(hsl); if (hsl.s < 0.15) return c; k.setHSL((hsl.h + 0.42) % 1, Math.min(1, hsl.s * 1.1), hsl.l); return "#" + k.getHexString(); };
  return { ...L, c1: rot(L.c1), c2: rot(L.c2), c3: rot(L.c3) };
}
let R = null;
const reg = (k, o) => { (R[k] = R[k] || []).push(o); return o; };

function eyes(head, y, z, sep = 0.13, s = 0.07) {
  for (const sx of [-1, 1]) {
    const e = grp(sx * sep, y, z); reg("eyes", e);
    e.add(box(s, s * 1.3, 0.02, VAR === "dark" ? "#c04aff" : EYE, 0, 0, 0, VAR === "dark" ? { glow: 1.8, glowColor: "#c04aff", tex: false } : { tex: false }));
    e.add(box(s * 0.4, s * 0.4, 0.025, WHITE, 0.015, 0.02, 0.002, { tex: false }));
    head.add(e);
  }
}
function ears(head, L, hy, hw) {
  const e = L.ears; if (!e) return;
  for (const s of [-1, 1]) {
    const g = grp(s * hw * 0.35, hy, 0); g.userData.side = s; reg("ears", g); head.add(g);
    if (e === "long") { g.add(box(0.07, 0.34, 0.05, L.c1, 0, 0.17, 0)); g.add(box(0.072, 0.1, 0.052, "#1c1c1c", 0, 0.31, 0)); g.rotation.z = -s * 0.25; }
    else if (e === "point") { g.add(box(0.08, 0.14, 0.06, L.c1, 0, 0.07, 0)); g.rotation.z = -s * 0.3; }
    else if (e === "round") g.add(box(0.12, 0.12, 0.05, L.c1, s * 0.03, 0.04, 0));
    else if (e === "fluffy") { g.add(box(0.1, 0.22, 0.1, WHITE, s * 0.06, 0.08, -0.03)); g.rotation.z = -s * 0.5; }
    else if (e === "nub") g.add(box(0.07, 0.08, 0.06, L.c1, 0, 0.02, 0));
  }
}
function tail(root, L, y, z) {
  const t = grp(0, y, z); reg("tail", t); root.add(t);
  if (L.flame) { t.add(box(0.06, 0.06, 0.3, L.c1, 0, 0, -0.15)); const f = box(0.12, 0.18, 0.12, "#ffcc33", 0, 0.1, -0.32, { glow: 0.8, tex: false }); reg("flick", f); t.add(f); t.add(box(0.07, 0.12, 0.07, "#ff5a1a", 0, 0.13, -0.32, { glow: 1, tex: false })); }
  if (L.bolt) { const a = box(0.06, 0.2, 0.04, L.c1, 0, 0.12, -0.12); a.rotation.x = 0.4; t.add(a); t.add(box(0.2, 0.06, 0.04, L.c1, 0.06, 0.24, -0.2)); t.add(box(0.06, 0.2, 0.04, "#8a5a1a", 0.14, 0.36, -0.24)); }
  if (L.tail === "curl") { t.add(box(0.05, 0.05, 0.25, L.c1, 0, 0, -0.13)); t.add(box(0.05, 0.12, 0.05, L.c1, 0, 0.06, -0.26)); }
  if (L.tail === "fluffy") { const a = box(0.18, 0.18, 0.22, WHITE, 0, 0.05, -0.15); a.rotation.x = 0.4; t.add(a); }
  if (L.tail === "thick") { const a = box(0.12, 0.12, 0.5, L.c2, 0, -0.05, -0.3); a.rotation.x = -0.4; t.add(a); }
  if (L.tail === "long") for (let i = 0; i < 6; i++) t.add(box(0.035, 0.035, 0.1, L.c1, 0, Math.sin(i * 0.7) * 0.08 + i * 0.03, -0.06 - i * 0.09));
  if (L.tails) for (let i = 0; i < L.tails; i++) { const a = box(0.03, 0.03, 0.3, "#3a2a1a", (i - 1) * 0.06, 0, -0.15); a.rotation.y = (i - 1) * 0.35; t.add(a); }
}
function wings(root, L, y, z, span, kind) {
  for (const s of [-1, 1]) {
    const w = grp(s * 0.15, y, z); w.userData.side = s; reg("wings", w); root.add(w);
    if (kind === "fairy") { w.add(box(0.25, 0.16, 0.02, "#e8f8ff", s * 0.1, 0, 0, { tex: false, glow: 0.3 })); continue; }
    if (kind === "small") { w.add(box(0.22, 0.14, 0.03, L.c3, s * 0.12, 0, 0)); continue; }
    w.add(box(span * 0.55, 0.05, 0.22, L.c1, s * span * 0.28, 0, 0)); w.add(box(span * 0.45, 0.04, 0.18, L.rainbow ? "#ffd83a" : L.c3 || L.c2, s * span * 0.7, -0.02, -0.02));
    if (L.rainbow) w.add(box(span * 0.3, 0.035, 0.16, "#3ac86a", s * span * 0.95, -0.03, -0.03));
  }
}
function biped(L, root) {
  const fat = L.fat ? 1.45 : 1, bw = 0.42 * fat, bh = 0.42, by = 0.38;
  const body = grp(0, by, 0); reg("body", body); root.add(body);
  body.add(box(bw, bh, 0.34 * fat, L.c1)); body.add(box(bw * 0.75, bh * 0.8, 0.02, L.c2, 0, -0.02, 0.17 * fat + 0.01));
  const hw = L.fat ? 0.42 : 0.36, head = grp(0, bh / 2 + 0.17, 0.02); reg("head", head); body.add(head);
  head.add(box(hw, 0.32, 0.3, L.c1)); eyes(head, 0.03, 0.16, 0.09);
  if (L.cheeks) for (const s of [-1, 1]) head.add(box(0.08, 0.06, 0.02, "#e8303a", s * 0.15, -0.07, 0.155, { tex: false }));
  ears(head, L, 0.15, hw);
  for (const s of [-1, 1]) {
    const a = grp(s * (bw / 2 + 0.06), 0.12, 0.04); a.userData.side = s; reg("arms", a); body.add(a); a.add(box(0.1, 0.24, 0.1, L.c1, 0, -0.1, 0));
    const l = grp(s * bw * 0.3, 0.18, 0.02); l.userData.side = s; reg("legs", l); root.add(l); l.add(box(0.14 * fat, 0.18, 0.16, L.c1, 0, -0.09, 0));
  }
  if (L.shell) { body.add(box(bw + 0.06, bh + 0.04, 0.12, L.c3, 0, 0, -0.2 * fat)); if (L.cannons) for (const s of [-1, 1]) body.add(box(0.08, 0.08, 0.26, "#9aa3ad", s * 0.16, 0.25, -0.2)); }
  if (L.horn) head.add(box(0.05, 0.14, 0.05, L.c1, 0, 0.2, -0.08));
  if (L.antenna) for (const s of [-1, 1]) { const g = grp(s * 0.07, 0.16, 0); reg("ears", g); g.userData.side = s; g.add(box(0.025, 0.18, 0.025, L.c1, 0, 0.09, 0)); head.add(g); }
  if (L.star) { head.add(box(0.26, 0.2, 0.05, "#ffe03a", 0, 0.24, 0, { glow: 0.4 })); for (const s of [-1, 0, 1]) head.add(box(0.05, 0.12, 0.04, "#4ac0e8", s * 0.08, 0.36, 0)); }
  if (L.wings) wings(body, L, 0.12, -0.16, L.wings === true ? 0.9 : 0.4, L.wings);
  tail(root, L, by - 0.12, -0.17 * fat);
}
function quad(L, root) {
  const by = 0.3, body = grp(0, by, 0); reg("body", body); root.add(body);
  body.add(box(0.36, 0.28, 0.6, L.c1)); body.add(box(0.3, 0.04, 0.5, L.c2, 0, -0.15, 0));
  const head = grp(0, 0.12, 0.36); reg("head", head); body.add(head);
  head.add(box(0.32, 0.28, 0.26, L.c1)); eyes(head, 0.04, 0.135, 0.09, 0.06);
  if (L.teeth) head.add(box(0.06, 0.06, 0.02, WHITE, 0, -0.1, 0.135, { tex: false }));
  ears(head, L, 0.13, 0.32);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = grp(sx * 0.13, 0.2, sz * 0.2); l.userData.side = sx * sz; reg("legs", l); root.add(l); l.add(box(0.1, 0.2, 0.1, L.c1, 0, -0.1, 0)); }
  if (L.bulb) { body.add(box(0.3, L.bulb === "bud" ? 0.22 : 0.18, 0.3, L.c2, 0, 0.24, -0.06)); if (L.bulb === "bud") body.add(box(0.12, 0.1, 0.12, L.c3, 0, 0.38, -0.06)); }
  if (L.flower) { body.add(box(0.2, 0.16, 0.2, "#6a4a2a", 0, 0.22, -0.06)); for (let i = 0; i < 5; i++) { const p = box(0.3, 0.04, 0.16, L.c3, Math.cos(i * 1.256) * 0.2, 0.32, -0.06 + Math.sin(i * 1.256) * 0.2); p.rotation.y = -i * 1.256; body.add(p); } body.add(box(0.12, 0.1, 0.12, "#ffd83a", 0, 0.36, -0.06)); }
  if (L.horns) for (const s of [-1, 1]) { const h = box(0.24, 0.05, 0.05, "#e8e0d0", s * 0.24, 0.16, 0, { tex: false }); h.rotation.z = s * 0.5; head.add(h); }
  if (L.mane) body.add(box(0.42, 0.34, 0.12, L.c1, 0, 0.2, 0.2));
  if (L.ring) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.04, 6, 24), new THREE.MeshToonMaterial({ color: L.c2, emissive: new THREE.Color(L.c2), emissiveIntensity: 0.6, gradientMap: toonRamp() })); r.rotation.x = Math.PI / 2; r.position.y = 0.05; body.add(r); reg("ring", r); for (let i = 0; i < 4; i++) r.add(box(0.07, 0.07, 0.07, "#4ac86a", Math.cos(i * 1.57) * 0.46, Math.sin(i * 1.57) * 0.46, 0, { glow: 0.6, tex: false })); }
  tail(root, L, by + 0.05, -0.3);
}
function bird(L, root) {
  const by = 0.45, body = grp(0, by, 0); reg("body", body); root.add(body);
  body.add(box(0.34, 0.34, 0.46, L.c1)); body.add(box(0.26, 0.24, 0.02, L.c2, 0, -0.03, 0.24));
  const head = grp(0, 0.28, 0.12); reg("head", head); body.add(head);
  head.add(box(0.28, 0.26, 0.26, L.c1)); eyes(head, 0.02, 0.135, 0.08, 0.055);
  head.add(box(0.07, 0.06, 0.12, L.spiky ? "#ff9a1a" : "#ffb83a", 0, -0.04, 0.17, { tex: false }));
  if (L.crest) { const c = L.crest === "flame" ? "#ffcc33" : L.c3 || L.c1; for (let i = 0; i < 3; i++) { const f = box(0.05, 0.16, 0.05, c, 0, 0.18 + i * 0.03, -0.04 - i * 0.07, L.crest === "flame" ? { glow: 0.8 } : undefined); f.rotation.x = -0.4; head.add(f); } }
  if (L.spiky) for (let i = 0; i < 4; i++) { const s = box(0.04, 0.2, 0.04, "#ffe03a", (i - 1.5) * 0.06, 0.2, -0.06); s.rotation.z = (i - 1.5) * 0.3; head.add(s); }
  if (L.plates) for (let i = 0; i < 3; i++) body.add(box(0.07, 0.07, 0.07, L.c2, 0, 0.2, -0.1 - i * 0.1));
  for (const s of [-1, 1]) { const l = grp(s * 0.08, 0.25, 0.02); l.userData.side = s; reg("legs", l); root.add(l); l.add(box(0.05, 0.22, 0.05, "#e8a040", 0, -0.11, 0, { tex: false })); }
  wings(body, { ...L, c3: L.c2 }, 0.08, 0.06, L.longTail ? 1.4 : 1, true);
  const tl = L.longTail ? 0.6 : 0.24, tg = grp(0, -0.05, -0.23); reg("tail", tg); body.add(tg);
  const t = box(0.2, 0.04, tl, L.c2, 0, 0, -tl / 2); t.rotation.x = 0.25; tg.add(t);
  if (L.fire) for (let i = 0; i < 4; i++) { const f = box(0.1, 0.1, 0.1, i % 2 ? "#ffcc33" : "#ff6a1a", 0, 0.05, -0.08 - i * 0.12, { glow: 1, tex: false }); reg("flick", f); tg.add(f); }
}
function serpent(L, root) {
  const n = L.long ? 9 : 6, body = grp(0, 0, 0); reg("body", body); root.add(body);
  for (let i = 0; i < n; i++) {
    const s = 0.3 - i * 0.012, y = 0.2 + (L.neck && i < 2 ? 0.25 - i * 0.12 : 0), seg = grp(0, y + s / 2, -i * 0.22);
    seg.userData.i = i; reg("segs", seg); body.add(seg); seg.add(box(s, s, 0.26, L.c1));
    if (L.fins && i % 2) seg.add(box(0.05, 0.12, 0.14, L.c3, 0, s / 2 + 0.06, 0));
  }
  const hy = L.neck ? 0.85 : 0.42; if (L.neck) body.add(box(0.14, 0.5, 0.14, L.c1, 0, 0.55, 0.18));
  const head = grp(0, hy, 0.22); reg("head", head); body.add(head);
  head.add(box(0.3, 0.26, 0.34, L.c1)); eyes(head, 0.04, 0.175, 0.1, 0.06);
  if (L.long) head.add(box(0.28, 0.04, 0.2, L.c2, 0, -0.1, 0.08));
  if (L.horn) head.add(box(0.05, 0.14, 0.05, L.c2, 0, 0.2, -0.02));
  if (L.wingEars) for (const s of [-1, 1]) { const g = grp(s * 0.17, 0.08, -0.02); g.userData.side = s; reg("ears", g); g.add(box(0.02, 0.14, 0.12, WHITE, 0, 0, 0, { tex: false })); head.add(g); }
  if (L.orbs) head.add(box(0.07, 0.07, 0.07, "#3a6ad8", 0, -0.22, 0.18, { glow: 0.8, tex: false }));
  if (L.shell) { body.add(box(0.6, 0.24, 0.7, L.c3, 0, 0.32, -0.25)); for (let i = 0; i < 3; i++) body.add(box(0.06, 0.12, 0.06, "#e8e0d0", (i - 1) * 0.16, 0.5, -0.25)); for (const s of [-1, 1]) { const f = grp(s * 0.4, 0.2, 0); f.userData.side = s; reg("arms", f); f.add(box(0.36, 0.06, 0.2, L.c1)); body.add(f); } }
}
function blob(L, root) {
  const by = L.float ? 0.55 : 0.4, body = grp(0, L.cocoon ? 0.32 : by, 0); reg("body", body); root.add(body);
  const head = grp(0, 0, 0); reg("head", head); body.add(head);
  if (L.cocoon) { head.add(box(0.36, 0.62, 0.32, L.c1)); head.add(box(0.26, 0.04, 0.04, L.c2, 0, 0.18, 0.17)); eyes(head, 0.16, 0.165, 0.07, 0.05); return; }
  head.add(box(0.52, 0.5, 0.42, L.c1)); eyes(head, 0.08, 0.215, 0.12, 0.08);
  if (L.grin) head.add(box(0.34, 0.08, 0.02, WHITE, 0, -0.1, 0.215, { tex: false }));
  if (L.spikes) for (let i = 0; i < 5; i++) { const s = box(0.07, 0.16, 0.07, L.c1, (i - 2) * 0.1, 0.3, -0.04 - Math.abs(i - 2) * 0.03); s.rotation.z = (i - 2) * 0.3; head.add(s); }
  if (L.ghost) for (let i = 0; i < 3; i++) { const t = grp((i - 1) * 0.16, -0.27, -0.05); reg("legs", t); t.userData.side = i - 1; t.add(box(0.12, 0.2, 0.12, L.c1, 0, -0.05, 0)); body.add(t); }
  if (L.hands) for (const s of [-1, 1]) { const h = grp(s * 0.48, -0.05, 0.12); h.userData.side = s; reg("arms", h); h.add(box(0.16, 0.12, 0.08, L.c1)); body.add(h); }
  if (L.plume) { head.add(box(0.36, 0.3, 0.1, WHITE, 0, 0.32, -0.06, { tex: false })); head.add(box(0.06, 0.06, 0.02, L.c2, 0, 0.05, 0.215)); }
  if (L.cape) { const c = grp(0, -0.25, -0.22); reg("tail", c); c.add(box(0.6, 0.6, 0.04, "#1a1a24")); c.rotation.x = 0.15; body.add(c); }
}
function bug(L, root) {
  const body = grp(0, 0.1, 0); reg("body", body); root.add(body);
  for (let i = 0; i < 4; i++) { const s = grp(0, 0, -i * 0.17); s.userData.i = i; reg("segs", s); s.add(box(0.2 - i * 0.015, 0.2, 0.18, i % 2 ? L.c2 : L.c1)); body.add(s); }
  const head = grp(0, 0.06, 0.18); reg("head", head); body.add(head);
  head.add(box(0.24, 0.24, 0.22, L.c1)); eyes(head, 0.04, 0.115, 0.07, 0.05);
  if (L.antenna) for (const s of [-1, 1]) { const g = grp(s * 0.05, 0.12, 0); g.userData.side = s; reg("ears", g); g.add(box(0.03, 0.12, 0.03, L.c3, 0, 0.06, 0)); head.add(g); }
  if (L.stinger) { head.add(box(0.04, 0.12, 0.04, L.c3, 0, 0.18, -0.02)); body.add(box(0.04, 0.04, 0.12, L.c3, 0, 0.02, -0.7)); }
}
const SHAPES = { biped, quad, bird, serpent, blob, bug };

// shiny = hue turned (shader), dark = shadowed + purple, light = bright + glowing (real models only; the blocky ones get it in M())
function variantMats(root, v) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const one = (m) => { const c = m.clone();
      if (v === "dark") { c.color.multiplyScalar(0.5).lerp(new THREE.Color("#3a1a5a"), 0.35); }
      if (v === "light") { c.emissive = new THREE.Color("#fff2c0"); c.emissiveIntensity = 0.35; }
      if (v === "shiny") c.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <dithering_fragment>", `#include <dithering_fragment>
        { const vec3 k = vec3(0.57735); float a = 2.4; vec3 col = gl_FragColor.rgb; gl_FragColor.rgb = col * cos(a) + cross(k, col) * sin(a) + k * dot(k, col) * (1.0 - cos(a)); }`); };
      return c; };
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
  });
}
let glowTex = null;
export const glowMap = () => { if (!glowTex) { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.4, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); glowTex = new THREE.CanvasTexture(c); } return glowTex; };
export function glowSprite(color, size, opacity = 0.8) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(size); return s;
}
export function groundGlow(color, r, opacity = 0.7) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24), new THREE.MeshBasicMaterial({ map: glowMap(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.05; return m;
}

// species def + size scale + variant -> Group (feet at y = 0, facing +Z, species height × scale)
export function makeMon(sp, scale = 1, variant = null) {
  VAR = variant; PATTERN = PAT[sp.look.shape]; R = {};
  const L = variant === "shiny" ? shinyLook(sp.look) : sp.look;
  const H = drawnH(sp.h);
  const P = pkModel(sp.id, H);   // the real model, when the owner uploaded one (pkmodels.js)
  let inner, rig, s0 = 1;
  if (P) { inner = P.wrap; rig = {}; R = null; VAR = null; if (variant) variantMats(inner, variant); }
  else {
    inner = new THREE.Group(); SHAPES[L.shape](L, inner);
    rig = R; VAR = null; R = null;
    const bb = new THREE.Box3().setFromObject(inner), h0 = Math.max(bb.max.y - bb.min.y, (bb.max.z - bb.min.z) * (L.shape === "serpent" ? 1 : 0.5)) || 1;   // serpents measured by their length (the Pokédex height of a snake is its length)
    s0 = H / h0; inner.scale.setScalar(s0);
  }
  const g = new THREE.Group(); g.add(inner);
  const high = sp.tier === "legendary" || sp.tier === "mythical" || sp.tier === "godly";
  if (variant === "light") { const h = glowSprite("#fff2c0", H * 2.2, 0.5); h.position.y = H * 0.55; g.add(h); g.add(groundGlow("#fff6c8", H * 1.1)); }
  let gg = null; if (high) { gg = groundGlow(sp.tier === "godly" ? "#ffd23d" : sp.tier === "mythical" ? "#ff6ad5" : "#ffc83a", Math.max(0.8, H * 0.9)); g.add(gg); }
  { const tot = H * scale; if (tot > DRAWN_MAX) scale = (DRAWN_MAX + (tot - DRAWN_MAX) * 0.3) / H; }   // Huge / Colossal big ones stop growing so fast
  g.scale.setScalar(scale);
  Object.assign(g.userData, {
    inner, rig, pk: P, sp, variant, h: H * scale, scale, high, s0, gglow: gg,
    heavy: H * scale / 2 >= 2.4 || !!sp.look.fat,   // real size (scale includes the ×2 field enlargement MON_VIS)
    float: !!L.float || (high && (L.shape === "biped" || L.shape === "blob")) || (L.shape === "blob" && !!L.ghost),
    flyer: L.shape === "bird", speedK: 1 / Math.sqrt(Math.max(0.4, scale)) * (sp.h < 0.7 ? 1.2 : 1),
    blinkT: Math.random() * 3, lookT: Math.random() * 4, lookY: 0, hopPh: Math.random(), stepPh: 0, lastStep: 0, seed: Math.random() * 10,
  });
  return g;
}

// per frame: st = "idle" | "walk" | "react" | "sleep"; returns { step: true } on a heavy footfall (caller makes dust / shake)
export function animateMon(g, t, dt, st = "idle", far = false) {
  const U = g.userData, rig = U.rig, I = U.inner; if (!rig) return null;
  if (far) { I.position.y = U.float ? 0.25 : 0; return null; }
  if (U.pk && U.pk.mixer) {   // a real model with its own clips: they do the work, we only float / turn legendaries
    pkPlay(U.pk, st); U.pk.mixer.update(dt * (st === "react" ? 1.6 : 1));
    I.position.y = U.float ? 0.25 + Math.sin(t * 1.6 + U.seed) * 0.08 : 0;
    if (U.high && U.gglow) U.gglow.material.opacity = 0.45 + Math.sin(t * 2.5) * 0.25;
    return null;
  }
  const k = U.speedK, out = {};
  let y = 0, sy = 1, sxz = 1, lean = 0;
  const br = Math.sin(t * 2.2 * k + U.seed) * 0.025;   // breathing
  if (st === "sleep") { sy = 0.8 + br * 1.6; sxz = 1.1; } else { sy = 1 + br; sxz = 1 - br * 0.5; }
  if (st === "walk" || st === "react") {
    const spd = (st === "react" ? 2.2 : 1) * k;
    if (U.flyer || U.float) y = 0.15 + Math.abs(Math.sin(t * 4 * spd)) * 0.12;
    else if (U.heavy) {
      U.stepPh += dt * 2.6 * spd; const s = Math.sin(U.stepPh * Math.PI); y = Math.abs(s) * 0.05; lean = s * 0.07;
      if (Math.floor(U.stepPh) !== U.lastStep) { U.lastStep = Math.floor(U.stepPh); out.step = true; }
    } else {
      U.hopPh = (U.hopPh + dt * 3.4 * spd) % 1; const p = U.hopPh;
      y = Math.sin(p * Math.PI) * 0.14 * Math.min(1.5, k);
      sy *= p < 0.12 ? 1.18 - p : p > 0.88 ? 0.8 : 1.04;   // stretch on takeoff, squash on landing
      sxz = 1 / Math.sqrt(sy);
    }
  } else if (st === "idle" && !U.float && !U.heavy) {
    const b = (t * 0.37 + U.seed) % 4; if (b < 0.35) { const p = b / 0.35; y = Math.sin(p * Math.PI) * 0.08; sy *= p < 0.2 ? 0.88 : 1.06; sxz = 1 / Math.sqrt(sy); }
  }
  if (U.float) y += 0.25 + Math.sin(t * 1.6 + U.seed) * 0.08;
  if (U.high && st !== "sleep") { I.rotation.y = Math.sin(t * 0.4) * 0.5; if (U.gglow) U.gglow.material.opacity = 0.45 + Math.sin(t * 2.5) * 0.25; }
  I.position.y = y; I.scale.set(U.s0 * sxz, U.s0 * sy, U.s0 * sxz); I.rotation.x = lean;
  const sw = st === "walk" || st === "react" ? Math.sin(t * 9 * k) * 0.5 : 0;
  for (const l of rig.legs || []) l.rotation.x = sw * (l.userData.side >= 0 ? 1 : -1);
  for (const a of rig.arms || []) { a.rotation.x = -sw * 0.7 * (a.userData.side >= 0 ? 1 : -1); a.rotation.z = a.userData.side * (0.1 + Math.sin(t * 2 + 1) * 0.05); }
  for (const w of rig.wings || []) w.rotation.z = w.userData.side * ((U.flyer && st !== "sleep" ? 0.2 : 0.1) + (st === "sleep" ? 0 : Math.sin(t * (st === "idle" ? 3 : 12) * k) * 0.45));
  for (const s of rig.segs || []) s.position.x = Math.sin(t * (st === "walk" ? 6 : 2.5) * k - s.userData.i * 0.9) * (st === "sleep" ? 0.02 : 0.12);
  for (const tl of rig.tail || []) tl.rotation.y = Math.sin(t * (st === "idle" ? 3 : 7) * k) * (st === "sleep" ? 0.05 : 0.35);
  for (const e of rig.ears || []) e.rotation.x = Math.sin(t * 1.3 + e.userData.side * 2 + U.seed) > 0.97 ? -0.35 : 0;
  for (const f of rig.flick || []) f.scale.y = 1 + Math.sin(t * 18 + f.position.z * 9) * 0.2;
  for (const r of rig.ring || []) r.rotation.z = t * 0.6;
  const head = rig.head?.[0];
  if (head) {
    U.lookT -= dt; if (U.lookT < 0) { U.lookT = 1.5 + Math.random() * 3; U.lookY = (Math.random() - 0.5) * 1.1; }
    head.rotation.y += ((st === "sleep" ? 0 : U.lookY) - head.rotation.y) * Math.min(1, dt * 4);
    head.rotation.x = st === "sleep" ? 0.35 : 0;
  }
  U.blinkT -= dt; const closed = st === "sleep" || U.blinkT < 0.12;
  if (U.blinkT < 0) U.blinkT = 2 + Math.random() * 3;
  for (const e of rig.eyes || []) e.scale.y = closed ? 0.12 : 1;
  return out;
}

// a Poké Ball in the ball's colours (radius r): lid (top half) opens for the catch / break-free
export function makeBall(ball, r = 0.14) {
  const T = (c) => new THREE.MeshToonMaterial({ color: c, gradientMap: toonRamp(), emissive: new THREE.Color(0) });
  const g = new THREE.Group(), lid = new THREE.Group(); g.add(lid);
  const top = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), T(ball.c1));
  const bot = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), T("#f4f4f4"));
  const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.01, r * 1.01, r * 0.16, 16), T("#1c1c1c"));
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.3, r * 0.3, r * 0.2, 12), T("#f4f4f4")); btn.rotation.x = Math.PI / 2; btn.position.z = r;
  lid.add(top); if (ball.id !== "poke") for (const s of [-1, 1]) { const d = new THREE.Mesh(new THREE.BoxGeometry(r * 0.5, r * 0.2, r * 0.3), T(ball.c2)); d.position.set(s * r * 0.55, r * 0.7, 0); lid.add(d); }
  g.add(bot, band, btn); g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData = { lid, btn, r, glow: (c, k) => { btn.material.emissive.set(c); btn.material.emissiveIntensity = k; } };
  return g;
}

// nameplate sprite: tier colour, size label, variant icon; higher tiers get a gold double border
export function nameplate(text, sub, tierColor, fancy, icon) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 72; const x = c.getContext("2d");
  x.fillStyle = "rgba(20,26,44,0.82)"; x.beginPath(); x.roundRect(4, 4, 248, 64, 16); x.fill();
  x.lineWidth = fancy ? 5 : 3; x.strokeStyle = fancy ? "#ffd23d" : tierColor; x.stroke();
  if (fancy) { x.lineWidth = 1.5; x.strokeStyle = "#fff6c0"; x.beginPath(); x.roundRect(10, 10, 236, 52, 11); x.stroke(); }
  x.textAlign = "center"; x.fillStyle = tierColor; x.font = "bold 26px system-ui, sans-serif"; x.fillText((icon ? icon + " " : "") + text, 128, 34);
  x.fillStyle = "#e8ecf6"; x.font = "600 17px system-ui, sans-serif"; x.fillText(sub, 128, 58);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: true })); s.scale.set(2.4, 0.675, 1); s.renderOrder = 5;
  return s;
}
