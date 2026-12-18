// Coins, supply crates, boost pads and everything that comes out of a crate. Each client decides what hits its own riders (race.owns) and tells the
// others; what flies around is simulated the same everywhere from one `use` message.
// The rivals never throw Steel Balls, only Gyro does, like in the story (owner, 2026-12-15); the others get the rest of the crate.
import * as THREE from "three";
import { clamp, rng } from "./track.js";
import { prop, propGeo } from "./props.js";
import { kitMats, part, box, cyl, ico, join } from "./kit.js";
import { angle } from "./rider.js";

export const ITEMS = {
  ball: { name: "Steel Ball", text: "Rolls straight ahead and knocks over the first rider it meets", c: "#cfd8e2" },
  homing: { name: "Golden Spin", text: "A ball that follows the trail and curves into the rider ahead", c: "#ffd23d" },
  trap: { name: "Caltrops", text: "Drop them behind you", c: "#a99ad0" },
  carrot: { name: "Carrot", text: "A burst of speed", c: "#ff9430" },
  carrot3: { name: "Carrot Bundle", text: "Three carrots, one press each", c: "#ff7a1e" },
  star: { name: "Spirit Gallop", text: "Nothing can stop you for a few seconds", c: "#7dffea" },
  storm: { name: "Storm", text: "Slows everyone ahead of you", c: "#8fb4e8" },
  hunter: { name: "Lead Hunter", text: "A giant ball that finds the rider in first place", c: "#ff5a6a" },
  // 2026-12-17 (owner: "more different powerups, look at Mario Kart or Smash Karts"): our own takes on a grapple, a bomb, an ink cloud, a shield,
  // a golden mushroom and a steal
  lasso: { name: "Lasso", text: "Ropes the rider ahead: you get yanked forward, they lose speed", c: "#d9a066" },
  dyn: { name: "Dynamite", text: "Thrown ahead in an arc. It blows up everyone close by a moment after it lands", c: "#ff4a3a" },
  veil: { name: "Sand Veil", text: "Throws sand over the screens of everyone ahead of you", c: "#e8c77a" },
  charm: { name: "Lucky Horseshoe", text: "Blocks the next thing that would hit you (12 seconds)", c: "#9fe8ff" },
  sugar: { name: "Sugar Sack", text: "Boost as often as you like for 6 seconds", c: "#fff2d6" },
  pick: { name: "Pickpocket", text: "Steals the item of the closest rider ahead, and nothing can hit you for 2 seconds", c: "#b07dff" },
};
const ODDS = [   // weights at the front, in the middle, at the back of the field
  { ball: 20, homing: 4, trap: 40, carrot: 34, carrot3: 0, star: 0, storm: 0, hunter: 0, lasso: 0, dyn: 8, veil: 0, charm: 16, sugar: 0, pick: 0 },
  { ball: 20, homing: 26, trap: 14, carrot: 26, carrot3: 14, star: 2, storm: 3, hunter: 1, lasso: 14, dyn: 14, veil: 7, charm: 8, sugar: 4, pick: 7 },
  { ball: 4, homing: 16, trap: 2, carrot: 16, carrot3: 26, star: 18, storm: 10, hunter: 8, lasso: 16, dyn: 6, veil: 12, charm: 3, sugar: 16, pick: 12 },
];
const LASSO = 48, SUGAR = 6, FUSE = 0.6, DYN_R = 6.5;
const THROWN = ["ball", "homing", "hunter"], ROLL = 1.5, BOX_BACK = 4, COIN_BACK = 9;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();

// ---- crate icons (HUD + results): small drawings in ink and flat colour
const I = (b) => `<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="#1d1426" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${b}</g></svg>`;
const bal = (c, l, r = 20) => `<circle cx="32" cy="32" r="${r}" fill="${c}"/><path d="M${32 - r * 0.7} ${32 - r * 0.2}A${r * 0.8} ${r * 0.8} 0 0 1 ${32 + r * 0.1} ${32 - r * 0.75}" fill="none" stroke="#fff" stroke-width="4"/><path d="M32 32m-3 0a3 3 0 0 1 6-1a6 6 0 0 1-9 5a10 10 0 0 1-1-13a14 14 0 0 1 20 1" fill="none" stroke="${l}" stroke-width="3.500"/>`;
const car = (x, y, a) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M0 -17c-2-7-8-8-9-6 4 1 6 4 7 7M1 -17c1-8 7-10 9-8-4 2-5 5-6 9" fill="#4fb85a"/><path d="M-8-13C-10-18 10-18 8-13L1.500 19C1 22-1 22-1.500 19z" fill="#ff8a2a"/><path d="M-6-6h6M0 2h5M-3 9h4" stroke-width="2"/></g>`;
export const ICON = {
  ball: I(bal("#b9c6d4", "#e0a52c")), homing: I(`<path d="M6 46C10 20 22 12 34 14" fill="none" stroke="#ffd23d" stroke-width="6"/>${bal("#ffd23d", "#b0641a", 17)}`), trap: I(`<path d="M20 44L24 20 30 40 50 34 34 48 40 58 28 51 10 56z" fill="#a99ad0"/><circle cx="29" cy="45" r="4" fill="#fff"/>`),
  carrot: I(car(32, 34, 30)), carrot3: I(car(20, 36, -22) + car(44, 36, 24) + car(32, 33, 2)), star: I(`<path d="M32 6l7 16 18 2-13 12 4 18-16-9-16 9 4-18L7 24l18-2z" fill="#7dffea"/><path d="M26 28c0-6 12-6 12 0v8M26 28v8" fill="none"/>`),
  lasso: I(`<ellipse cx="34" cy="22" rx="20" ry="11" fill="none" stroke="#d9a066" stroke-width="6"/><ellipse cx="34" cy="22" rx="20" ry="11" fill="none"/><path d="M20 30C14 40 22 48 12 58" fill="none" stroke="#d9a066" stroke-width="6"/><path d="M20 30C14 40 22 48 12 58" fill="none"/>`),
  dyn: I(`<rect x="14" y="24" width="11" height="32" rx="3" fill="#ff4a3a"/><rect x="26" y="24" width="11" height="32" rx="3" fill="#e0382a"/><rect x="38" y="24" width="11" height="32" rx="3" fill="#ff4a3a"/><path d="M12 36h40" stroke-width="4"/><path d="M31 24C31 14 40 14 42 8" fill="none"/><path d="M44 3l2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1z" fill="#ffd23d"/>`),
  veil: I(`<path d="M8 40c6-14 14-4 20-14s16-6 18 2 12 4 10 14-10 12-20 10-14 6-20-2-12-2-8-10z" fill="#e8c77a"/><circle cx="24" cy="38" r="3" fill="#1d1426"/><circle cx="40" cy="36" r="3" fill="#1d1426"/><path d="M14 20l3 3M50 18l-3 4M32 12v4" />`),
  charm: I(`<path d="M18 12C6 30 12 54 32 56s26-26 14-44l-9 4c6 12 3 28-5 28s-11-16-5-28z" fill="#9fe8ff"/><circle cx="17" cy="30" r="2.500" fill="#fff"/><circle cx="47" cy="30" r="2.500" fill="#fff"/><circle cx="20" cy="44" r="2.500" fill="#fff"/><circle cx="44" cy="44" r="2.500" fill="#fff"/>`),
  sugar: I(`<path d="M18 18h28l6 36H12z" fill="#f4e6c8"/><path d="M18 18c2-8 26-8 28 0" fill="#e3cfa6"/><rect x="22" y="30" width="9" height="9" fill="#fff"/><rect x="34" y="34" width="9" height="9" fill="#fff"/><rect x="26" y="42" width="9" height="9" fill="#fff"/>`),
  pick: I(`<path d="M20 22c-8 6-10 22-2 30s28 8 34 0-2-24-10-30z" fill="#b07dff"/><path d="M22 22l4-8h12l4 8" fill="#8a5bd8"/><path d="M32 30v16M27 35h8a3 3 0 0 1 0 6h-6a3 3 0 0 0 0 6h8" fill="none" stroke="#fff" stroke-width="3"/>`),
  storm: I(`<path d="M14 34a10 10 0 0 1 4-19 13 13 0 0 1 25 2 9 9 0 0 1 5 17z" fill="#9fc0ee"/><path d="M34 32l-9 14h8l-4 13 15-18h-9l5-9z" fill="#ffd23d"/>`), hunter: I(`<path d="M8 12l10 8M56 12l-10 8M32 2v10" stroke="#ff5a6a" stroke-width="5"/>${bal("#ff5a6a", "#ffd23d", 19)}`),
};

export class Items {
  constructor(race) {
    const R = this.R = race, T = R.T, S = T.S; this.flying = []; this.traps = []; this.ropes = []; this.rnd = rng(R.seed + 77); const s = R.scene, M = kitMats(); this.on = R.useItems;
    // coins: lines of five along the racing line every now and then, and down each shortcut
    const C = this.coins = []; if (this.on) { const put = (x, y, z, s, d) => C.push({ x, y: y + 1.05, z, s, d, t: 0 }); for (let u = 0.045, k = 0; u < 0.985; u += 0.052, k++) { const s0 = u * T.L, side = [0, 1, -1, 0.6, -0.6][k % 5]; for (let i = 0; i < 5; i++) { const ss = s0 + i * 5.2, j = T.at(ss).j, d = clamp(T.line[j] + side * 3 + (k % 3 === 2 ? Math.sin(i * 1.2) * 1.6 : 0), -T.w[j] + 1.6, T.w[j] - 1.6), p = T.at(ss, d); put(p.x, p.y + T.rampAt(ss % T.L, d), p.z, ss, d); } } for (const c of T.cuts) for (let i = 5; i < c.P.length - 5; i += 3) { const p = c.P[i]; put(p.x, p.y, p.z, -1, 99); } }
    const geo = propGeo("Coin") || part(cyl(0.6, 0.6, 0.16, 16), "#ffd23d", [], [1.57, 0, 0]); this.cm = new THREE.InstancedMesh(geo, M.toon, Math.max(1, C.length)); this.cl = new THREE.InstancedMesh(geo, M.line, Math.max(1, C.length)); for (const m of [this.cm, this.cl]) { m.frustumCulled = false; m.count = C.length; s.add(m); } this.cm.castShadow = true;
    // crates: a row of five across the track
    this.boxes = []; if (this.on) for (const u of S.boxes || []) { const ss = u * T.L, w = T.at(ss).w; for (let i = -2; i <= 2; i++) { const d = i * (w - 1.5) / 2, p = T.at(ss, d); this.boxes.push({ x: p.x, y: p.y + 1.35, z: p.z, s: ss, d, t: 0, r: i }); } }
    const bg = propGeo("Crate") || part(box(1.7, 1.7, 1.7), "#c98d4e"); this.bm = new THREE.InstancedMesh(bg, M.toon, Math.max(1, this.boxes.length)); this.bl = new THREE.InstancedMesh(bg, M.line, Math.max(1, this.boxes.length)); for (const m of [this.bm, this.bl]) { m.frustumCulled = false; m.count = this.boxes.length; s.add(m); } this.bm.castShadow = true;
    // pads: moving chevrons painted on the ground
    const c = document.createElement("canvas"); c.width = 64; c.height = 128; const g = c.getContext("2d"); g.fillStyle = "rgba(255,106,20,.92)"; g.fillRect(0, 0, 64, 128); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? "#fff6c8" : "#ffd23d"; g.beginPath(); const y = 128 - i * 32; g.moveTo(4, y); g.lineTo(32, y - 22); g.lineTo(60, y); g.lineTo(60, y - 13); g.lineTo(32, y - 35); g.lineTo(4, y - 13); g.fill(); } this.pt = new THREE.CanvasTexture(c); this.pt.wrapT = THREE.RepeatWrapping; this.pt.colorSpace = THREE.SRGBColorSpace;
    this.pads = (S.pads || []).map(([u, d]) => { const ss = u * T.L; R.world?.decal(ss, ss + 6.5, d, 1.7, "#ffffff", 1, this.pt); return { s: ss, d }; });
    this.row = [...this.pads.map((p) => ({ s: p.s, d: p.d, v: 1.6, k: "pad" })), ...T.ramps.map((r) => ({ s: r.s, d: r.d, v: 1.8, k: "ramp" })), ...this.boxes.map((b) => ({ s: b.s, d: b.d, v: 2.2, b, k: "box" })), ...C.filter((q) => q.s >= 0).map((q) => ({ s: q.s, d: q.d, v: 0.2, b: q, k: "coin" }))].sort((a, b) => a.s - b.s);
  }
  // what a rival sees within [a, b] metres ahead
  goodies(s, a, b, r) { const L = this.R.T.L, out = []; for (const o of this.row) { const ds = (o.s - s + L) % L; if (ds > a && ds < b && !(o.b?.t > 0) && !(o.k === "box" && r?.item)) out.push({ d: o.d, ds, v: o.v }); } return out; }
  bad(s, b) { const L = this.R.T.L; return this.traps.filter((t) => { const ds = (t.s - s + L) % L; return ds < b; }); }
  roll(r) {
    const R = this.R, n = R.riders.length, f = n > 1 ? (R.place(r) - 1) / (n - 1) : 0, W = {}, lo = Math.min(1, Math.floor(f * 2)), k = f * 2 - lo; for (const i in ITEMS) W[i] = ODDS[lo][i] * (1 - k) + ODDS[lo + 1][i] * k;
    if (r.bot && !/gyro/i.test(r.name)) for (const i of THROWN) W[i] = 0; if (R.prog1st(r) < 60) W.hunter = W.storm = 0; if (R.t < 18) W.hunter = W.storm = W.star = 0;
    if (r.charm > 0) W.charm = 0; if (R.t < 12) W.pick = W.veil = 0;
    let t = 0; for (const i in W) t += W[i]; let x = this.rnd() * t; for (const i in W) if ((x -= W[i]) <= 0) return i; return "carrot";
  }
  worth(r) {   // would a rival use it now?
    const R = this.R, k = r.item; if (k === "trap") return R.riders.some((o) => o !== r && r.prog - o.prog > 4 && r.prog - o.prog < 28); if (k === "ball") return !!this.ahead(r, 40, 0.1); if (k === "homing") return !!this.ahead(r, 90, 3);
    if (/carrot|sugar/.test(k)) return !r.boost && !r.drift && Math.abs(R.T.curv[R.T.at(r.N.s + 25).j]) < 0.008;
    if (k === "lasso") return !!this.ahead(r, LASSO, 0.7); if (k === "dyn") { const o = this.ahead(r, 40, 0.35); return !!o && Math.hypot(o.x - r.x, o.z - r.z) > 14; } if (k === "veil") return !!this.next(r); if (k === "pick") return !!this.mark(r); return true;
  }
  ahead(r, far, cone) { let b = null, bd = far; for (const o of this.R.riders) { if (o === r || o.done || o.dead || o.gone) continue; const dx = o.x - r.x, dz = o.z - r.z, d = Math.hypot(dx, dz); if (d < bd && d > 3 && Math.abs(angle(Math.atan2(dx, dz) - r.hd)) < cone && o.prog > r.prog) { b = o; bd = d; } } return b; }
  // 0 in the lead .. 1 in last place: items used further back are stronger (owner 2026-12-16), decided by the user and sent with `use`
  power(r) { const R = this.R, n = R.riders.filter((o) => !o.gone).length; return n > 1 ? clamp((R.place(r) - 1) / (n - 1), 0, 1) : 0; }
  // Pickpocket's mark: the closest rider ahead holding something (a remote player's item is unknown here: then the next one ahead, and you roll)
  mark(r) { const L = this.R.riders.filter((o) => o !== r && !o.done && !o.gone && o.prog > r.prog && o.prog - r.prog < 160).sort((a, b) => a.prog - b.prog); return L.find((o) => o.item && !(o.roll > 0)) || L[0]; }
  use(r) {
    const k = r.item; if (!k || r.roll > 0 || r.spin > 0 || r.dead > 0) return false;
    if (k === "sugar") { if (r.boost?.why === "carrot" && r.boost.t > 0.45) return false; if (!r.sugarEnd) r.sugarEnd = this.R.t + SUGAR; }   // stays in the slot until the time runs out
    else if (k === "carrot3" && --r.count > 0) { /* keeps the rest */ } else r.item = null;
    const m = { k: "use", id: r.id, it: k === "carrot3" || k === "sugar" ? "carrot" : k, x: r.x, z: r.z, hd: r.hd, sp: r.sp, p: r.prog, d: r.N.d, pw: Math.round(this.power(r) * 100) / 100 }; if (k === "homing") m.to = (this.ahead(r, 140, 1.3) || this.next(r))?.id; if (k === "hunter") m.to = this.R.riders.filter((o) => !o.done && o !== r).sort((a, b) => b.prog - a.prog)[0]?.id;
    if (k === "lasso") m.to = this.ahead(r, LASSO, 0.7)?.id || (() => { const o = this.next(r); return o && Math.hypot(o.x - r.x, o.z - r.z) < LASSO ? o.id : undefined; })();
    if (k === "pick") { const o = this.mark(r); m.to = o?.id; let g = o?.item && !/sugar|pick/.test(o.item) ? o.item : null; for (let i = 0; !g && i < 9; i++) { const x = this.roll(r); if (x !== "pick") g = x; } m.got = g || "carrot"; m.n = o?.item === "carrot3" ? o.count : 0; }
    this.R.net?.send(m); this.act(m); return true;
  }
  next(r) { return this.R.riders.filter((o) => o !== r && !o.done && !o.gone && o.prog > r.prog).sort((a, b) => a.prog - b.prog)[0]; }
  act(m) {
    const R = this.R, T = R.T, r = R.by(m.id); if (!r) return; R.ev("use", r, m); const own = R.owns(r), pw = m.pw ?? 0.5;
    // in the lead: carrot ×1.2 for 1.1 s, Spirit Gallop 5 s, storm 2.3 s, hits spin 0.8 s; in last place ×1.34 for 2 s, 8.5 s, 4.2 s, 1.4 s
    if (m.it === "carrot") { if (own) { r.addBoost(1.2 + 0.14 * pw, 1.1 + 0.9 * pw, "carrot"); } }
    else if (m.it === "charm") r.charm = 12;
    else if (m.it === "veil") { for (const o of R.riders) if (o !== r && o.prog > r.prog && !o.done && !(o.star > 0) && R.owns(o) && !o.useCharm(r)) { o.veil = 3 + 1.6 * pw; R.ev("veiled", o, { from: r, t: o.veil }); } }
    else if (m.it === "lasso") { const o = R.by(m.to); if (o) { this.ropes.push({ a: r, b: o, t: 0 }); if (own) r.addBoost(1.32 + 0.1 * pw, 1 + 0.6 * pw, "lasso"); if (R.owns(o) && !(o.star > 0) && !o.useCharm(r)) { o.slow = Math.max(o.slow, 1.1 + 0.9 * pw); o.sp *= 0.85; R.ev("roped", o, { from: r }); } } else if (own) r.addBoost(1.2, 0.8, "lasso"); }
    else if (m.it === "pick") { const o = R.by(m.to); if (o && R.owns(o) && o.item && !(o.roll > 0)) { o.item = null; o.count = 0; o.sugarEnd = 0; R.ev("robbed", o, { from: r }); } if (own) { r.item = m.got; r.count = m.got === "carrot3" ? m.n || 3 : 1; r.sugarEnd = 0; } r.inv = Math.max(r.inv, 2); }
    else if (m.it === "dyn") { const g = new THREE.Group(), b = join2([part(cyl(0.16, 0.16, 0.9, 8), "#ff4a3a", [-0.2, 0, 0]), part(cyl(0.16, 0.16, 0.9, 8), "#e0382a", [0.2, 0, 0]), part(cyl(0.16, 0.16, 0.9, 8), "#ff4a3a", [0, 0, 0.3]), part(box(0.7, 0.12, 0.7), "#3a2a1a")]); b.scale.setScalar(1.5); g.add(b); const v = Math.max(m.sp, 8) + 14; g.position.set(m.x + Math.sin(m.hd) * 2, r.y + 2.2, m.z + Math.cos(m.hd) * 2); R.scene.add(g); this.flying.push({ g, b, it: "dyn", by: r, x: g.position.x, y: g.position.y, z: g.position.z, vx: Math.sin(m.hd) * v, vz: Math.cos(m.hd) * v, vy: 7.5, fuse: null, t: 0, pw }); const fl = this.flying[this.flying.length - 1], tg = this.ahead(r, 40, 0.35)
 if (tg) {   // lead the rival ahead: land where it will be (flight time from the height difference, then one refinement)
   let T0 = 0.75; for (let i = 0; i < 2; i++) { const px = tg.x + Math.sin(tg.vd ?? tg.hd) * tg.sp * T0, pz = tg.z + Math.cos(tg.vd ?? tg.hd) * tg.sp * T0, dy = fl.y - (T.height(px, pz, T.nearest(px, pz)) + 0.45); T0 = (7.5 + Math.sqrt(Math.max(0, 56.25 + 40 * dy))) / 20; if (i) { fl.vx = (px - fl.x) / T0; fl.vz = (pz - fl.z) / T0 } } }; }
    else if (m.it === "star") { r.star = 5 + 3.5 * pw; r.starPw = pw; r.spin = 0; }
    else if (m.it === "storm") { for (const o of R.riders) if (o !== r && o.prog > r.prog && !o.done && !(o.star > 0) && R.owns(o)) { o.slow = 2.3 + 1.9 * pw; R.ev("stormed", o, { from: r }); } }
    else if (m.it === "trap") { const p = T.at(m.p - 4.5, clamp(m.d, -T.w[T.at(m.p).j] - 2, T.w[T.at(m.p).j] + 2)), g = prop("Caltrops") || join2([part(ico(0.6), "#a99ad0")]); g.position.set(m.x - Math.sin(m.hd) * 4.5, 0, m.z - Math.cos(m.hd) * 4.5); const N = T.nearest(g.position.x, g.position.z); g.position.y = T.height(g.position.x, g.position.z, N); g.scale.setScalar(1.5); R.scene.add(g); this.traps.push({ g, x: g.position.x, z: g.position.z, s: N.s, d: N.d, t: 0, by: r, pw, id: `${m.id}:${Math.round(m.p)}` }); void p; }
    else { const g = new THREE.Group(), b = prop("SteelBall") || join2([part(ico(0.55, 2), "#b9c6d4")]); b.scale.setScalar(m.it === "hunter" ? 3 : 1.35); g.add(b); g.position.set(m.x + Math.sin(m.hd) * 2.6, r.y + 1, m.z + Math.cos(m.hd) * 2.6); R.scene.add(g); this.flying.push({ g, b, it: m.it, by: r, to: R.by(m.to), x: g.position.x, z: g.position.z, hd: m.hd, v: Math.max(m.sp, 12) + (m.it === "ball" ? 26 : m.it === "homing" ? 22 : 44), t: 0, s: m.p, d: m.d, hop: 0, pw }); }
  }
  update(dt, t) {
    const R = this.R, T = R.T, near = (r, o, d) => Math.abs(o.x - r.x) < d && Math.abs(o.z - r.z) < d && Math.hypot(o.x - r.x, o.z - r.z) < d;
    this.pt.offset.y = -(t * 1.7) % 1;
    for (const r of R.riders) {
      if (r.dead || r.gone) continue; const own = R.owns(r);
      for (const c of this.coins) if (!(c.t > 0) && near(r, c, 1.75) && Math.abs(r.y + 1 - c.y) < 2.6) { c.t = COIN_BACK; if (own) { r.coins = Math.min(10, r.coins + 1); } R.ev("coin", r, c); }
      for (const b of this.boxes) if (!(b.t > 0) && near(r, b, 1.95) && r.y < b.y + 1.5) { b.t = BOX_BACK; R.ev("box", r, b); if (own && !r.item && !r.done) { r.item = this.roll(r); r.sugarEnd = 0; r.count = r.item === "carrot3" ? 3 : 1; r.roll = ROLL; } }
      if (own) { if (r.roll > 0) { const b = r.roll; r.roll -= dt; if (Math.floor(b * 11) !== Math.floor(r.roll * 11)) R.ev("tick", r, { i: Math.floor(r.roll * 11) }); if (r.roll <= 0) { r.roll = 0; R.ev("got", r, { it: r.item }); } }
        for (const p of this.pads) { const ds = (r.N.s - p.s + T.L) % T.L; if (!r.air && ds < 6.5 && Math.abs(r.N.d - p.d) < 2.2 && !(r.padT > R.t)) { r.padT = R.t + 0.8; r.addBoost(1.27, 1.05, "pad"); } } }
    }
    for (const L of [this.coins, this.boxes]) for (const c of L) if (c.t > 0) c.t -= dt;
    for (const r of R.riders) { if (R.owns(r) && r.item === "sugar" && r.sugarEnd && R.t > r.sugarEnd) { r.item = null; r.sugarEnd = 0; } if (r.charm > 0 && R.J && !r.dead && (r.chT = (r.chT || 0) + dt) > 0.12) { r.chT = 0; const a = R.t * 4 + r.i; R.J.glow.add({ x: r.x + Math.sin(a) * 1.3, y: r.y + 1.6, z: r.z + Math.cos(a) * 1.3, spr: 1, s0: 0.9, s1: 0.2, life: 0.5, c: "#9fe8ff", hot: 1.3 }); } }
    this.drawRopes(dt);
    this.coins.forEach((c, i) => { const k = c.t > 0 ? (c.t < 0.3 ? 1 - c.t / 0.3 : 0) : 1; _m.compose(_v.set(c.x, c.y + Math.sin(t * 3 + i) * 0.08, c.z), _q.setFromEuler(_e.set(0, t * 3.2 + i * 0.3, 0)), _s.setScalar(k || 0.0001)); this.cm.setMatrixAt(i, _m); this.cl.setMatrixAt(i, _m); });
    this.boxes.forEach((b, i) => { const k = b.t > 0 ? (b.t < 0.35 ? (1 - b.t / 0.35) * 1.15 : 0) : 1; _m.compose(_v.set(b.x, b.y + Math.sin(t * 2.2 + b.r) * 0.16, b.z), _q.setFromEuler(_e.set(0.25 * Math.sin(t * 1.3 + i), t * 1.1 + i, 0.25)), _s.setScalar(k * 0.92 || 0.0001)); this.bm.setMatrixAt(i, _m); this.bl.setMatrixAt(i, _m); }); for (const m of [this.cm, this.cl, this.bm, this.bl]) m.instanceMatrix.needsUpdate = true;
    for (let i = this.traps.length - 1; i >= 0; i--) { const q = this.traps[i]; q.t += dt; let gone = q.t > 70; for (const r of R.riders) if (!r.dead && !r.air && !(r === q.by && q.t < 1) && near(r, q, 1.7)) { gone = true; if (R.owns(r)) { R.strike(r, "trap", q.by, q.pw); } R.J?.burst(q.x, r.y + 0.5, q.z, 10, { c: "#c9c2e8" }); break; } if (gone) { R.scene.remove(q.g); this.traps.splice(i, 1); } }
    for (let i = this.flying.length - 1; i >= 0; i--) if (this.fly(this.flying[i], dt)) { const f = this.flying[i]; R.scene.remove(f.g); this.flying.splice(i, 1); }
  }
  // lasso ropes: a sagging line from the thrower's hand to the roped rider for half a second
  drawRopes(dt) {
    const R = this.R; if (!this.ropes.length) return; if (!this.rl) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(9 * 3 * 2 * 6), 3)); this.rl = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: "#c08850" })); this.rl.frustumCulled = false; R.scene.add(this.rl); }
    const P = this.rl.geometry.attributes.position, A = P.array; let n = 0; for (let i = this.ropes.length - 1; i >= 0; i--) { const q = this.ropes[i]; if ((q.t += dt) > 0.55 || n > 5) { this.ropes.splice(i, 1); continue; } const k = Math.min(1, q.t / 0.12); for (let j = 0; j < 9; j++) for (const e of [j, j + 1]) { const u = e / 9 * k, x = q.a.x + (q.b.x - q.a.x) * u, z = q.a.z + (q.b.z - q.a.z) * u, y = q.a.y + 2 + (q.b.y - q.a.y + 0.3) * u - Math.sin(u * Math.PI) * 0.8 * (1 - q.t); A.set([x, y, z], (n * 18 + j * 2 + e - j) * 3); } n++; }
    A.fill(0, n * 18 * 3); P.needsUpdate = true; this.rl.visible = n > 0;
  }
  fly(f, dt) {
    const R = this.R, T = R.T; f.t += dt; f.b.rotation.x += dt * 22; f.b.rotation.z += dt * 5;
    if (f.it === "dyn") {   // arcs ahead, lands, sparks for FUSE, blows up (or at once when somebody rides into it)
      if (f.fuse == null) { f.vy -= 20 * dt; f.x += f.vx * dt; f.z += f.vz * dt; f.y += f.vy * dt; const N = f.N = T.nearest(f.x, f.z, f.N?.j ?? -1), gy = T.height(f.x, f.z, N) + 0.45; if (f.y <= gy && f.vy < 0) { f.y = gy; f.fuse = R.riders.some((r) => r !== f.by && !r.dead && !r.gone && Math.hypot(r.x - f.x, r.z - f.z) < DYN_R) ? 0 : FUSE; f.b.rotation.set(0, f.b.rotation.y, 0); R.ev("dynLand", f.by, f); } }
      else { f.fuse -= dt; f.b.rotation.x = f.b.rotation.z = 0; if (R.riders.some((r) => !r.dead && !r.gone && r !== f.by && Math.hypot(r.x - f.x, r.z - f.z) < 3)) f.fuse = Math.min(f.fuse, 0); }
      f.g.position.set(f.x, f.y, f.z); if (R.J && (f.em = (f.em || 0) + dt) > 0.04) { f.em = 0; R.J.glow.add({ x: f.x, y: f.y + 1, z: f.z, spr: 1, s0: 1.1, s1: 0.2, life: 0.25, c: "#ffd23d", hot: 2 }); }
      if (f.fuse == null || f.fuse > 0) return f.t > 8;
      R.ev("boom", f.by, { x: f.x, z: f.z, dyn: true }); for (const r of R.riders) if (r !== f.by && !r.dead && Math.hypot(r.x - f.x, r.z - f.z) < DYN_R && R.owns(r)) R.strike(r, "dyn", f.by, f.pw); return true;
    }
    if (f.it === "hunter") {   // high over the track, then straight down on the leader
      const q = f.to; if (!q || q.done || q.gone) return f.t > 1; const gap = q.prog - f.s, v = clamp(gap * 1.1, q.sp + 26, 105); if (gap > 5) { f.s += v * dt; const p = T.at(f.s, 0); const k = Math.min(1, f.t / 0.5); f.x += (p.x - f.x) * Math.min(1, dt * 9 * k + k * 0.3); f.z += (p.z - f.z) * Math.min(1, dt * 9 * k + k * 0.3); f.g.position.set(f.x, p.y + 1 + 6 * k, f.z); if (q.mine && gap < 150 && !f.warn) { f.warn = 1; R.ev("warn", q, { it: "hunter" }); } R.J?.glow.add({ x: f.x, y: f.g.position.y, z: f.z, spr: 2, s0: 3, s1: 0.4, life: 0.4, c: "#ff5a6a", hot: 1.6 }); return f.t > 14; }
      f.dive = (f.dive || 0) + dt; const k = f.dive / 0.55; f.x += (q.x - f.x) * Math.min(1, dt * 16); f.z += (q.z - f.z) * Math.min(1, dt * 16); f.g.position.set(f.x, q.y + 7 * (1 - k * k) + 1, f.z); if (k < 1) return false;
      R.ev("boom", q, { x: f.x, z: f.z }); for (const r of R.riders) if (Math.hypot(r.x - f.x, r.z - f.z) < 6 && R.owns(r)) R.strike(r, "hunter", f.by, f.pw); return true;
    }
    if (f.it === "homing") {
      const q = f.to, dq = q && !q.done && !q.gone ? Math.hypot(q.x - f.x, q.z - f.z) : 1e9; let want; if (dq < 26) want = Math.atan2(q.x + Math.sin(q.hd) * q.sp * 0.12 - f.x, q.z + Math.cos(q.hd) * q.sp * 0.12 - f.z); else { const N = f.N = T.nearest(f.x, f.z, f.N?.j ?? -1), p = T.at(N.s + 16, T.line[N.j] * 0.6); want = Math.atan2(p.x - f.x, p.z - f.z); }
      f.hd += clamp(angle(want - f.hd), -dt * 5.5, dt * 5.5); if (q?.mine && dq < 60 && !f.warn) { f.warn = 1; R.ev("warn", q, { it: "homing" }); }
    }
    f.x += Math.sin(f.hd) * f.v * dt; f.z += Math.cos(f.hd) * f.v * dt; const N = f.N = T.nearest(f.x, f.z, f.N?.j ?? -1), e = Math.abs(N.d) - T.w[N.j];
    if (f.it === "ball" && e > 1.2) { const a = Math.atan2(T.tx[N.j], T.tz[N.j]); f.hd = 2 * a - f.hd; const k = -(e - 1.1) * Math.sign(N.d); f.x += -T.tz[N.j] * k; f.z += T.tx[N.j] * k; f.hop = (f.hop || 0) + 1; R.ev("steel", f.by, f); if (f.hop > 5) return true; }
    const gy = T.height(f.x, f.z, N) + 0.72; f.y = f.y == null ? gy : Math.max(gy, f.y - 14 * dt); f.g.position.set(f.x, f.y, f.z); if (R.J && (f.em = (f.em || 0) + dt) > 0.03) { f.em = 0; R.J.glow.add({ x: f.x, y: f.y, z: f.z, spr: f.it === "homing" ? 1 : 2, s0: 1.5, s1: 0.2, life: 0.32, c: f.it === "homing" ? "#ffd23d" : "#bfe0ff", hot: 1.5 }); R.J.puff(f.x, f.y - 0.5, f.z, { s0: 0.3, s1: 0.8, life: 0.35 }); }
    for (const r of R.riders) if (!r.dead && !r.gone && !(r === f.by && f.t < 0.6) && Math.hypot(r.x - f.x, r.z - f.z) < 1.75 && Math.abs(r.y + 1 - f.y) < 2.2) { if (R.owns(r)) R.strike(r, f.it, f.by, f.pw); return true; }
    for (let i = 0; i < this.traps.length; i++) if (Math.hypot(this.traps[i].x - f.x, this.traps[i].z - f.z) < 1.6) { R.scene.remove(this.traps[i].g); this.traps.splice(i, 1); R.ev("steel", f.by, f); return true; }
    if (f.it === "homing" && R.near(f.x, f.z).some((o) => Math.hypot(o.x - f.x, o.z - f.z) < o.r + 0.4)) return true; return f.t > (f.it === "ball" ? 5 : 9);
  }
  dispose() { for (const m of [this.cm, this.cl, this.bm, this.bl]) m.dispose(); this.pt.dispose(); this.rl?.geometry.dispose(); }
}
const join2 = (l) => { const g = new THREE.Group(); g.add(new THREE.Mesh(join(l), kitMats().toon)); return g; };
