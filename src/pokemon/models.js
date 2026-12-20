// Blocky, low-poly Pokémon built from boxes in code (no downloaded assets). Each species = a body shape (biped / quad / bird /
// serpent / blob / bug) + features from its `look` (config.js), in its own colours. Built 1 m tall-ish, then scaled to
// species height × size scale. Variants: Shiny = alternate palette, Dark = shadowy tint + wisps, Light = glow + sparkles.
import * as THREE from "three";

const box = (w, h, d, c, x = 0, y = 0, z = 0, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat || M(c)); m.position.set(x, y, z); m.castShadow = true; return m; };
const cache = new Map();
let VAR = null;   // current variant while building (shapes the materials)
function M(c) {
  const key = c + ":" + (VAR || "");
  if (!cache.has(key)) {
    let col = new THREE.Color(c), em = new THREE.Color(0), ei = 0;
    if (VAR === "dark") col.lerp(new THREE.Color("#1a1028"), 0.55);
    if (VAR === "light") { col.lerp(new THREE.Color("#ffffff"), 0.35); em = col.clone(); ei = 0.35; }
    cache.set(key, new THREE.MeshToonMaterial({ color: col, emissive: em, emissiveIntensity: ei }));
  }
  return cache.get(key);
}
// shiny palette: hue-rotated body colours (keeps eyes / white)
function shinyLook(L) {
  const rot = (c) => { const k = new THREE.Color(c), hsl = {}; k.getHSL(hsl); if (hsl.s < 0.15) return c; k.setHSL((hsl.h + 0.42) % 1, Math.min(1, hsl.s * 1.1), hsl.l); return "#" + k.getHexString(); };
  return { ...L, c1: rot(L.c1), c2: rot(L.c2), c3: rot(L.c3) };
}
const EYE = "#16121c", WHITE = "#f4f4f4";

function eyes(g, y, z, sep = 0.13, s = 0.07) { for (const sx of [-1, 1]) { g.add(box(s, s * 1.3, 0.02, EYE, sx * sep, y, z)); g.add(box(s * 0.4, s * 0.4, 0.025, WHITE, sx * sep + 0.015, y + 0.02, z)); } }
function ears(g, L, hx, hy, hz, hw) {
  const e = L.ears; if (!e) return;
  for (const s of [-1, 1]) {
    if (e === "long") { const a = box(0.07, 0.34, 0.05, L.c1, s * hw * 0.35, hy + 0.32, hz); a.rotation.z = -s * 0.25; g.add(a); const t = box(0.072, 0.1, 0.052, "#1c1c1c", s * hw * 0.35 - s * 0.04, hy + 0.47, hz); t.rotation.z = -s * 0.25; g.add(t); }
    else if (e === "point") { const a = box(0.08, 0.14, 0.06, L.c1, s * hw * 0.38, hy + 0.2, hz); a.rotation.z = -s * 0.3; g.add(a); }
    else if (e === "round") g.add(box(0.12, 0.12, 0.05, L.c1, s * hw * 0.42, hy + 0.18, hz));
    else if (e === "fluffy") { const a = box(0.1, 0.22, 0.1, WHITE, s * hw * 0.5, hy + 0.18, hz - 0.03); a.rotation.z = -s * 0.5; g.add(a); }
    else if (e === "nub") g.add(box(0.07, 0.08, 0.06, L.c1, s * hw * 0.32, hy + 0.17, hz));
  }
}
function tail(g, L, x, y, z) {
  const t = L.tail;
  if (L.flame) { g.add(box(0.06, 0.06, 0.3, L.c1, 0, y, z - 0.15)); const f = box(0.12, 0.18, 0.12, "#ffcc33", 0, y + 0.1, z - 0.32); f.userData.flick = true; g.add(f); g.add(box(0.07, 0.12, 0.07, "#ff5a1a", 0, y + 0.13, z - 0.32)); }
  if (L.bolt) { const a = box(0.06, 0.2, 0.04, L.c1, 0, y + 0.12, z - 0.12); a.rotation.x = 0.4; g.add(a); g.add(box(0.2, 0.06, 0.04, L.c1, 0.06, y + 0.24, z - 0.2)); g.add(box(0.06, 0.2, 0.04, "#8a5a1a", 0.14, y + 0.36, z - 0.24)); }
  if (t === "curl") { g.add(box(0.05, 0.05, 0.25, L.c3 === WHITE ? L.c1 : L.c1, 0, y, z - 0.13)); g.add(box(0.05, 0.12, 0.05, L.c1, 0, y + 0.06, z - 0.26)); }
  if (t === "fluffy") { const a = box(0.18, 0.18, 0.22, WHITE, 0, y + 0.05, z - 0.15); a.rotation.x = 0.4; g.add(a); }
  if (t === "thick") { const a = box(0.12, 0.12, 0.5, L.c2, 0, y - 0.05, z - 0.3); a.rotation.x = -0.4; g.add(a); }
  if (t === "long") { for (let i = 0; i < 6; i++) g.add(box(0.035, 0.035, 0.1, L.c1, 0, y + Math.sin(i * 0.7) * 0.08 + i * 0.03, z - 0.06 - i * 0.09)); }
  if (L.tails) for (let i = 0; i < L.tails; i++) { const a = box(0.03, 0.03, 0.3, "#3a2a1a", (i - 1) * 0.06, y, z - 0.15); a.rotation.y = (i - 1) * 0.35; g.add(a); }
}
function wings(g, L, y, z, span, kind) {
  for (const s of [-1, 1]) {
    if (kind === "fairy") { const w = box(0.25, 0.16, 0.02, "#e8f8ff", s * 0.18, y, z - 0.05); w.rotation.z = s * 0.4; w.userData.flap = s; g.add(w); continue; }
    if (kind === "small") { const w = box(0.22, 0.14, 0.03, L.c3, s * 0.3, y, z - 0.1); w.rotation.z = s * 0.3; w.userData.flap = s; g.add(w); continue; }
    const w = new THREE.Group(); w.position.set(s * 0.15, y, z - 0.08); w.userData.flap = s;
    w.add(box(span * 0.55, 0.05, 0.22, L.c1, s * span * 0.28, 0, 0)); w.add(box(span * 0.45, 0.04, 0.18, L.rainbow ? "#ffd83a" : L.c3 || L.c2, s * span * 0.7, -0.02, -0.02));
    if (L.rainbow) w.add(box(span * 0.3, 0.035, 0.16, "#3ac86a", s * span * 0.95, -0.03, -0.03));
    g.add(w);
  }
}

function biped(L) {
  const g = new THREE.Group(), fat = L.fat ? 1.45 : 1;
  const bw = 0.42 * fat, bh = 0.42, by = 0.38;
  g.add(box(bw, bh, 0.34 * fat, L.c1, 0, by, 0));
  g.add(box(bw * 0.75, bh * 0.8, 0.02, L.c2, 0, by - 0.02, 0.17 * fat + 0.01));
  const hy = by + bh / 2 + 0.17, hw = L.fat ? 0.42 : 0.36;
  g.add(box(hw, 0.32, 0.3, L.c1, 0, hy, 0.02));
  eyes(g, hy + 0.03, 0.18, 0.09);
  if (L.cheeks) for (const s of [-1, 1]) g.add(box(0.08, 0.06, 0.02, "#e8303a", s * 0.15, hy - 0.07, 0.175));
  ears(g, L, 0, hy, 0.02, hw);
  for (const s of [-1, 1]) {
    g.add(box(0.1, 0.24, 0.1, L.c1, s * (bw / 2 + 0.06), by + 0.04, 0.04));     // arms
    g.add(box(0.14 * fat, 0.18, 0.16, L.c1, s * bw * 0.3, 0.09, 0.02));        // legs
  }
  if (L.shell) { g.add(box(bw + 0.06, bh + 0.04, 0.12, L.c3, 0, by, -0.2 * fat)); if (L.cannons) for (const s of [-1, 1]) g.add(box(0.08, 0.08, 0.26, "#9aa3ad", s * 0.16, by + 0.25, -0.2)); }
  if (L.horn) g.add(box(0.05, 0.14, 0.05, L.c1, 0, hy + 0.2, -0.08));
  if (L.antenna) for (const s of [-1, 1]) { g.add(box(0.025, 0.18, 0.025, L.c1, s * 0.07, hy + 0.24, 0)); }
  if (L.star) { g.add(box(0.26, 0.2, 0.05, "#ffe03a", 0, hy + 0.24, 0)); for (const s of [-1, 0, 1]) g.add(box(0.05, 0.12, 0.04, "#4ac0e8", s * 0.08, hy + 0.36, 0)); }
  if (L.wings) wings(g, L, by + 0.12, -0.16, L.wings === true ? 0.9 : 0.4, L.wings);
  tail(g, L, 0, by - 0.12, -0.17 * fat);
  return g;
}
function quad(L) {
  const g = new THREE.Group(), by = 0.3;
  g.add(box(0.36, 0.28, 0.6, L.c1, 0, by, 0)); g.add(box(0.3, 0.04, 0.5, L.c2, 0, by - 0.15, 0));
  const hz = 0.36; g.add(box(0.32, 0.28, 0.26, L.c1, 0, by + 0.12, hz)); eyes(g, by + 0.16, hz + 0.135, 0.09, 0.06);
  if (L.teeth) g.add(box(0.06, 0.06, 0.02, WHITE, 0, by + 0.02, hz + 0.135));
  ears(g, L, 0, by + 0.12, hz, 0.32);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.1, 0.2, 0.1, L.c1, sx * 0.13, 0.1, sz * 0.2));
  if (L.bulb) { g.add(box(0.3, L.bulb === "bud" ? 0.22 : 0.18, 0.3, L.c2, 0, by + 0.24, -0.06)); if (L.bulb === "bud") g.add(box(0.12, 0.1, 0.12, L.c3, 0, by + 0.38, -0.06)); }
  if (L.flower) { g.add(box(0.2, 0.16, 0.2, "#6a4a2a", 0, by + 0.22, -0.06)); for (let i = 0; i < 5; i++) { const p = box(0.3, 0.04, 0.16, L.c3, Math.cos(i * 1.256) * 0.2, by + 0.32, -0.06 + Math.sin(i * 1.256) * 0.2); p.rotation.y = -i * 1.256; g.add(p); } g.add(box(0.12, 0.1, 0.12, "#ffd83a", 0, by + 0.36, -0.06)); }
  if (L.horns) for (const s of [-1, 1]) { const h = box(0.24, 0.05, 0.05, "#e8e0d0", s * 0.24, by + 0.28, hz); h.rotation.z = s * 0.5; g.add(h); }
  if (L.mane) g.add(box(0.42, 0.34, 0.12, L.c1, 0, by + 0.2, hz - 0.16));
  if (L.ring) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.04, 6, 24), M(L.c2)); r.position.set(0, by + 0.05, 0); r.rotation.x = Math.PI / 2; g.add(r); for (let i = 0; i < 4; i++) g.add(box(0.07, 0.07, 0.07, "#4ac86a", Math.cos(i * 1.57) * 0.46, by + 0.05, Math.sin(i * 1.57) * 0.46)); }
  tail(g, L, 0, by + 0.05, -0.3);
  return g;
}
function bird(L) {
  const g = new THREE.Group(), by = 0.45;
  g.add(box(0.34, 0.34, 0.46, L.c1, 0, by, 0)); g.add(box(0.26, 0.24, 0.02, L.c2, 0, by - 0.03, 0.24));
  g.add(box(0.28, 0.26, 0.26, L.c1, 0, by + 0.28, 0.12)); eyes(g, by + 0.3, 0.255, 0.08, 0.055);
  g.add(box(0.07, 0.06, 0.12, L.spiky ? "#ff9a1a" : "#ffb83a", 0, by + 0.24, 0.29));
  if (L.crest) { const c = L.crest === "flame" ? "#ffcc33" : L.c3 || L.c1; for (let i = 0; i < 3; i++) { const f = box(0.05, 0.16, 0.05, c, 0, by + 0.46 + i * 0.03, 0.08 - i * 0.07); f.rotation.x = -0.4; g.add(f); } }
  if (L.spiky) for (let i = 0; i < 4; i++) { const s = box(0.04, 0.2, 0.04, "#ffe03a", (i - 1.5) * 0.06, by + 0.48, 0.06); s.rotation.z = (i - 1.5) * 0.3; g.add(s); }
  if (L.plates) for (let i = 0; i < 3; i++) g.add(box(0.07, 0.07, 0.07, L.c2, 0, by + 0.2, -0.1 - i * 0.1));
  for (const s of [-1, 1]) g.add(box(0.05, 0.22, 0.05, "#e8a040", s * 0.08, 0.14, 0.02));
  wings(g, { ...L, c3: L.c2 }, by + 0.08, 0.06, L.longTail ? 1.4 : 1, true);
  const tl = L.longTail ? 0.6 : 0.24; const t = box(0.2, 0.04, tl, L.c2, 0, by - 0.05, -0.23 - tl / 2); t.rotation.x = 0.25; g.add(t);
  if (L.fire) for (let i = 0; i < 4; i++) { const f = box(0.1, 0.1, 0.1, i % 2 ? "#ffcc33" : "#ff6a1a", 0, by + 0.05, -0.3 - i * 0.12); f.userData.flick = true; g.add(f); }
  return g;
}
function serpent(L) {
  const g = new THREE.Group(), n = L.long ? 9 : 6;
  for (let i = 0; i < n; i++) { const s = 0.3 - i * 0.012, y = 0.2 + (L.neck && i < 2 ? 0.25 - i * 0.12 : 0); const b = box(s, s, 0.26, i % 2 ? L.c1 : L.c1, Math.sin(i * 0.9) * 0.18, y + s / 2, -i * 0.22); b.userData.wave = i; g.add(b); if (L.fins && i % 2) g.add(box(0.05, 0.12, 0.14, L.c3, Math.sin(i * 0.9) * 0.18, y + s + 0.06, -i * 0.22)); }
  const hy = L.neck ? 0.85 : 0.42; if (L.neck) g.add(box(0.14, 0.5, 0.14, L.c1, 0, 0.55, 0.18));
  g.add(box(0.3, 0.26, 0.34, L.c1, 0, hy, 0.22)); eyes(g, hy + 0.04, 0.395, 0.1, 0.06);
  if (L.long) g.add(box(0.28, 0.04, 0.2, L.c2, 0, hy - 0.1, 0.3));
  if (L.horn) g.add(box(0.05, 0.14, 0.05, L.c2, 0, hy + 0.2, 0.2));
  if (L.wingEars) for (const s of [-1, 1]) { const w = box(0.02, 0.14, 0.12, WHITE, s * 0.17, hy + 0.08, 0.2); g.add(w); }
  if (L.orbs) g.add(box(0.07, 0.07, 0.07, "#3a6ad8", 0, 0.2, 0.4));
  if (L.shell) { g.add(box(0.6, 0.24, 0.7, L.c3, 0, 0.32, -0.25)); for (let i = 0; i < 3; i++) g.add(box(0.06, 0.12, 0.06, "#e8e0d0", (i - 1) * 0.16, 0.5, -0.25)); for (const s of [-1, 1]) g.add(box(0.36, 0.06, 0.2, L.c1, s * 0.4, 0.2, 0)); }
  return g;
}
function blob(L) {
  const g = new THREE.Group(), by = L.float ? 0.55 : 0.4;
  if (L.cocoon) { g.add(box(0.36, 0.62, 0.32, L.c1, 0, 0.32, 0)); g.add(box(0.26, 0.04, 0.04, L.c2, 0, 0.5, 0.17)); eyes(g, 0.48, 0.165, 0.07, 0.05); return g; }
  g.add(box(0.52, 0.5, 0.42, L.c1, 0, by, 0));
  eyes(g, by + 0.08, 0.215, 0.12, 0.08);
  if (L.grin) { g.add(box(0.34, 0.08, 0.02, WHITE, 0, by - 0.1, 0.215)); }
  if (L.spikes) for (let i = 0; i < 5; i++) { const s = box(0.07, 0.16, 0.07, L.c1, (i - 2) * 0.1, by + 0.3, -0.04 - Math.abs(i - 2) * 0.03); s.rotation.z = (i - 2) * 0.3; g.add(s); }
  if (L.ghost) { for (let i = 0; i < 3; i++) g.add(box(0.12, 0.2, 0.12, L.c1, (i - 1) * 0.16, by - 0.32, -0.05)); }
  if (L.hands) for (const s of [-1, 1]) { const h = box(0.16, 0.12, 0.08, L.c1, s * 0.48, by - 0.05, 0.12); h.userData.float = s; g.add(h); }
  if (L.plume) { g.add(box(0.36, 0.3, 0.1, WHITE, 0, by + 0.32, -0.06)); g.add(box(0.06, 0.06, 0.02, L.c2, 0, by + 0.05, 0.215)); }
  if (L.cape) { const c = box(0.6, 0.6, 0.04, "#1a1a24", 0, by - 0.25, -0.22); c.rotation.x = 0.15; g.add(c); }
  return g;
}
function bug(L) {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) g.add(box(0.2 - i * 0.015, 0.2, 0.18, i % 2 ? L.c2 : L.c1, 0, 0.1, -i * 0.17));
  g.add(box(0.24, 0.24, 0.22, L.c1, 0, 0.16, 0.18)); eyes(g, 0.2, 0.295, 0.07, 0.05);
  if (L.antenna) for (const s of [-1, 1]) g.add(box(0.03, 0.12, 0.03, L.c3, s * 0.05, 0.34, 0.18));
  if (L.stinger) { g.add(box(0.04, 0.12, 0.04, L.c3, 0, 0.34, 0.16)); g.add(box(0.04, 0.04, 0.12, L.c3, 0, 0.12, -0.7)); }
  return g;
}
const SHAPES = { biped, quad, bird, serpent, blob, bug };

// sparkle / wisp particles for Light / Dark / Shiny (a small Points cloud that orbits)
function aura(kind, h) {
  const n = 24, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = 0.4 + Math.random() * 0.4; pos.set([Math.cos(a) * r, Math.random() * 1.2, Math.sin(a) * r], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const col = kind === "dark" ? "#7a3ad8" : kind === "light" ? "#fff6c0" : "#ffe680";
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: col, size: kind === "dark" ? 0.16 : 0.1, transparent: true, opacity: 0.9, depthWrite: false, blending: kind === "dark" ? THREE.NormalBlending : THREE.AdditiveBlending }));
  p.userData.spin = kind === "dark" ? -0.6 : 1.2; return p;
}

// species def (config.js) + size scale + variant -> Group, feet at y = 0, facing +Z, scaled to the species height
export function makeMon(sp, scale = 1, variant = null) {
  VAR = variant;
  const L = variant === "shiny" ? shinyLook(sp.look) : sp.look;
  const inner = SHAPES[L.shape](L); VAR = null;
  const bb = new THREE.Box3().setFromObject(inner), h0 = bb.max.y - bb.min.y || 1;
  const k = sp.h / h0; inner.scale.setScalar(k);
  const g = new THREE.Group(); g.add(inner);
  if (variant) { const a = aura(variant, sp.h); a.scale.setScalar(Math.max(1, sp.h)); g.add(a); g.userData.aura = a; }
  if (variant === "light") { const l = new THREE.PointLight("#fff2c0", 2, 4 * Math.max(1, sp.h)); l.position.y = sp.h * 0.6; g.add(l); }
  g.scale.setScalar(scale);
  g.userData.inner = inner; g.userData.float = !!L.float || L.shape === "blob" && !L.cocoon; g.userData.h = sp.h * scale;
  return g;
}
export function animateMon(g, t, moving) {
  const I = g.userData.inner; if (!I) return;
  I.position.y = g.userData.float ? 0.15 * g.userData.h / g.scale.x + Math.sin(t * 2) * 0.06 : moving ? Math.abs(Math.sin(t * 9)) * 0.04 : 0;
  I.traverse((o) => {
    if (o.userData.flap) o.rotation.z = o.userData.flap * (0.25 + Math.sin(t * 6) * 0.35);
    if (o.userData.flick) o.scale.y = 1 + Math.sin(t * 18 + o.position.z * 9) * 0.2;
    if (o.userData.wave !== undefined) o.position.x = Math.sin(t * 3 + o.userData.wave * 0.9) * 0.18;
    if (o.userData.float) o.position.y += Math.sin(t * 3 + o.userData.float) * 0.002;
  });
  if (g.userData.aura) g.userData.aura.rotation.y = t * g.userData.aura.userData.spin;
}

// a Poké Ball in the ball's colours (radius r)
export function makeBall(ball, r = 0.14) {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshToonMaterial({ color: ball.c1 }));
  const bot = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshToonMaterial({ color: "#f4f4f4" }));
  const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.01, r * 1.01, r * 0.16, 16), new THREE.MeshToonMaterial({ color: "#1c1c1c" }));
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.3, r * 0.3, r * 0.2, 12), new THREE.MeshToonMaterial({ color: "#f4f4f4" })); btn.rotation.x = Math.PI / 2; btn.position.z = r;
  if (ball.id !== "poke") for (const s of [-1, 1]) { const d = new THREE.Mesh(new THREE.BoxGeometry(r * 0.5, r * 0.2, r * 0.3), new THREE.MeshToonMaterial({ color: ball.c2 })); d.position.set(s * r * 0.55, r * 0.7, 0); g.add(d); }
  g.add(top, bot, band, btn); g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
