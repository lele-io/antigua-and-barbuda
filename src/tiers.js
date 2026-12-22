// What a Rally Pass tier costs (owner 2026-12-22: higher tiers cost more XP, like Roblox BedWars / Valorant, and the whole pass takes more
// than the old flat 400 a tier). No imports, so account.js / the race screen can use it too. n = tiers of the pass (50, or 100 for Pokémon).
// Tier t costs about A + 2 * B * t / n XP: ~300 for tier 1 up to ~800 for the last one = 550 * n for the whole pass (was 400 * n).
const A = 300, B = 250;
export const BONUS_XP = 850;   // every bonus reward past the last tier
const curve = (a, b, bonus) => (t, n) => (t <= n ? Math.round(a * t + (b * t * t) / n) : (a + b) * n + bonus * (t - n));
export const xpAt = curve(A, B, BONUS_XP);   // total XP to have tier t
const noOn = (at, xp, n) => { let t = 0; while (at(t + 1, n) <= xp) t++; return t; };
export const tierNo = (xp, n) => noOn(xpAt, xp || 0, n);   // tiers reached, counting bonus steps past the last one
// where the bar is: { tier, into: XP into the next tier, need: what that tier costs }
export function tierBar(xp, n) { const tier = tierNo(xp, n), a = xpAt(tier, n); return { tier, into: xp - a, need: xpAt(tier + 1, n) - a }; }
// earlier costs, by the save's `xpCurve`: 0 = 400 for every tier, 1 = 150..650 (a few hours on 2026-12-22)
const OLD = [(t) => 400 * t, curve(150, 250, 650)];
export const CURVE = 2;
// XP saved on earlier costs -> the same tier and the same share of the bar on today's (pass.js refresh, once per profile)
export function convertXp(xp, n, from) {
  const at = OLD[from]; if (!at) return xp;
  const t = noOn(at, xp, n), a0 = at(t, n), a = xpAt(t, n), need = xpAt(t + 1, n) - a;
  return a + Math.min(need - 1, Math.floor(((xp - a0) / (at(t + 1, n) - a0)) * need));
}
