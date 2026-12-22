// What a Rally Pass tier costs (owner 2026-12-22: higher tiers cost more XP, like Roblox BedWars / Valorant: the same step up every
// tier). No imports, so account.js / the race screen can use it too. n = tiers of the pass (50, or 100 for Pokémon).
// Tier t costs about 150 + 500 * t / n XP: ~155 for tier 1 up to ~650 for the last one. The whole pass still costs 400 * n, as before.
export const AVG_XP = 400, BONUS_XP = 650;   // BONUS_XP = every bonus reward past the last tier
export const xpAt = (t, n) => (t <= n ? Math.round(150 * t + (250 * t * t) / n) : AVG_XP * n + BONUS_XP * (t - n));   // total XP to have tier t
export function tierNo(xp, n) {   // tiers reached, counting bonus steps past the last one
  if (xp >= AVG_XP * n) return n + Math.floor((xp - AVG_XP * n) / BONUS_XP);
  let t = 0; while (xpAt(t + 1, n) <= xp) t++; return t;
}
// where the bar is: { tier, into: XP into the next tier, need: what that tier costs }
export function tierBar(xp, n) { const tier = tierNo(xp, n), a = xpAt(tier, n); return { tier, into: xp - a, need: xpAt(tier + 1, n) - a }; }
// XP saved when every tier cost 400 -> the same tier and the same share of the bar on the new costs (pass.js refresh, once per profile)
export function fromFlat(xp, n) { const t = Math.floor(xp / AVG_XP), a = xpAt(t, n), need = xpAt(t + 1, n) - a; return a + Math.min(need - 1, Math.floor(((xp % AVG_XP) / AVG_XP) * need)); }
