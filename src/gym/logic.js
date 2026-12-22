// Gym Challenge pure rules (no DOM, no three.js): progress / unlocks / rewards on the season state S.gym, the seeded hazard
// schedule, spot picking and the Psychic bend. Tested by `node --test tools/gym-test.mjs`.
import { GYMS, RULES, GYM_RW, GYM_ALL, ELITE_NEED } from "./config.js";

// ---------------------------------------------------------------- seeded random (mulberry32)
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const hashSeed = (...xs) => xs.reduce((h, x) => Math.imul(h ^ (typeof x === "number" ? x | 0 : [...String(x)].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619), 2166136261)), 2654435761) >>> 0, 0x9e3779b9);

// ---------------------------------------------------------------- season progress (profile.sim.gym, reset with the pass)
export const freshGym = (week) => ({ week, best: 0, got: [], all: false });
// gym i (0-based) can be fought once every gym before it is beaten (best = badges in a row from gym 1)
export const gymOpen = (S, i) => i >= 0 && i < GYMS.length && i <= S.best;
export const badges = (S) => Math.min(S.best, GYMS.length);
export const eliteOpen = (S) => badges(S) >= ELITE_NEED;
export const nextGym = (S) => Math.min(S.best, GYMS.length - 1);
// a won match vs gym i: returns what changed. Rewards pay once per season (S.got); the badge is the progress (S.best)
export function recordWin(S, i) {
  const out = { badge: false, rw: null, all: null, locked: !gymOpen(S, i) };
  if (out.locked) return out;
  if (i === S.best) { S.best = i + 1; out.badge = true; }
  if (!S.got.includes(i)) { S.got.push(i); out.rw = GYM_RW[i]; }
  if (S.best >= GYMS.length && !S.all) { S.all = true; out.all = GYM_ALL; }
  return out;
}
export const doneAll = (S) => S.best >= GYMS.length && GYMS.every((_, i) => S.got.includes(i)) && !!S.all;

// ---------------------------------------------------------------- hazard schedule (deterministic per seed)
// wave times for a rule over `dur` seconds of rally time: [t0, t1, ...]; each wave has its own rng stream for spots
export function schedule(seed, rule, dur = 300) {
  const R = typeof rule === "string" ? RULES[rule] : rule;
  if (!R?.every) return [];
  const rnd = makeRng(hashSeed(seed, "waves")), out = [];
  let t = 1.6 + rnd() * 1.2;
  while (t < dur) { out.push(+t.toFixed(3)); t += R.every[0] + (R.every[1] - R.every[0]) * rnd(); }
  return out;
}
// where wave n lands on one side (side = -1 team 0's half x<0, +1 the other): lead the target along its run, add the seeded offset,
// keep it on that half inside the court. target = {x, z, vx, vz} (the nearest player of that side) or null (centre of the half)
export function spotFor(seed, n, side, R, target, court = { halfL: 9, halfW: 5 }) {
  const rnd = makeRng(hashSeed(seed, "spot", n, side));
  const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * (R.spread || 0);
  let x = target ? target.x + (target.vx || 0) * (R.lead || 0) : side * court.halfL * 0.5;
  let z = target ? target.z + (target.vz || 0) * (R.lead || 0) : 0;
  x += Math.cos(a) * d; z += Math.sin(a) * d;
  const r = R.r || 1, xin = Math.max(r * 0.6, 0.9);
  x = side * Math.min(court.halfL - 0.4, Math.max(xin, x * side));
  z = Math.max(-court.halfW + 0.4, Math.min(court.halfW - 0.4, z));
  return [+x.toFixed(2), +z.toFixed(2)];
}
// Psychic: the bend of hit `seq` for a shot that would land at z = land: [shift] in metres (sign = side), picked so the shot ends
// inside the court (room = halfW - margin); 0 = no room to bend
export function psychicShift(seed, seq, land, R = RULES.psychic, room = 4.55) {
  const rnd = makeRng(hashSeed(seed, "bend", seq));
  if (rnd() > (R.chance ?? 1)) return 0;
  let d = rnd() < 0.5 ? -1 : 1, mag = R.shift[0] + (R.shift[1] - R.shift[0]) * rnd();
  const fit = (s) => Math.max(0, room - s * land);   // room left on side s
  if (fit(d) < R.shift[0]) d = -d;
  mag = Math.min(mag, fit(d));
  return mag >= R.shift[0] * 0.8 ? +(d * mag).toFixed(3) : 0;
}
// Ghost: is the shuttle hidden at this share of its flight
export const ghostHidden = (fr, R = RULES.ghost) => fr > R.fade[0] && fr < R.fade[1];
// fade 0..1 (1 = fully hidden) with a short ease at both ends, for the shuttle's opacity
export function ghostFade(fr, R = RULES.ghost) {
  const e = 0.06; if (fr <= R.fade[0] - e || fr >= R.fade[1] + e) return 0;
  if (fr < R.fade[0] + e) return Math.min(1, (fr - (R.fade[0] - e)) / (2 * e));
  if (fr > R.fade[1] - e) return Math.min(1, ((R.fade[1] + e) - fr) / (2 * e));
  return 1;
}
// Dragon: awakening gain multiplier for the leader (after `done` awakenings so far)
// the leader's awakening bar speed: every leader fills at LEADER_AWK (like match.js BOSS_AWK: a plain bot with a technique awakened
// ~8 times a match); Clair (kind "awaken") gets awkK between her first and her last awakening and never fills past `times`
export const LEADER_AWK = 0.65;
export const awkGain = (R, done) => R.kind !== "awaken" ? LEADER_AWK : done >= (R.times || 2) ? 0 : done >= 1 ? LEADER_AWK * R.awkK : LEADER_AWK;
// where a falling boulder shoves a player: the closest spot `need` m from it that is on the player's OWN half, inside the arena and not
// inside another boulder (owner 2026-12-22: near the net it used to push you onto the other side). side = sign of x of their half
export function shoveSpot(q, H, need, side, others = [], lim = { minX: 0.6, maxX: 11, maxZ: 7 }) {
  const a0 = Math.hypot(q.x - H.x, q.z - H.z) > 1e-3 ? Math.atan2(q.z - H.z, q.x - H.x) : side > 0 ? 0 : Math.PI;   // (dead centre: away from the net)
  const ok = (x, z) => x * side >= lim.minX && x * side <= lim.maxX && Math.abs(z) <= lim.maxZ && !inZone(x, z, others);
  for (let k = 0; k <= 18; k++) for (const s of k ? [1, -1] : [1]) {   // straight away first, then further and further round it
    const a = a0 + s * k * Math.PI / 18, x = H.x + Math.cos(a) * need, z = H.z + Math.sin(a) * need;
    if (ok(x, z)) return [x, z];
  }
  return [side * Math.max(lim.minX, Math.min(lim.maxX, H.x * side + need)), Math.max(-lim.maxZ, Math.min(lim.maxZ, H.z))];   // boxed in: behind it, away from the net
}
// is a point inside any circle of a list ([{x, z, r}]), with a margin
export const inZone = (x, z, zones, margin = 0) => zones.some((Z) => Math.hypot(x - Z.x, z - Z.z) < Z.r + margin);
// push a goal out of every circle (bots): returns [x, z]
export function avoid(x, z, zones, margin) {
  for (let k = 0; k < 3; k++) for (const Z of zones) {
    const dx = x - Z.x, dz = z - Z.z, d = Math.hypot(dx, dz), need = Z.r + margin;
    if (d < need) { const ux = d > 1e-3 ? dx / d : Math.sign(Z.x) || 1, uz = d > 1e-3 ? dz / d : 0; x = Z.x + ux * need; z = Z.z + uz * need; }
  }
  return [x, z];
}
