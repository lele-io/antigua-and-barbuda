// Pokémon Season: pure rules (no DOM, no three.js), shared by the page and tools/pokemon-test.mjs.
import { TIERS, SIZES, VARIANTS, BALLS, MIN_ODDS, BIOMES, SPECIES, TIER_WEIGHT, RESEARCH_POOL, RESEARCH_PER_DAY, TIER_ORDER } from "./config.js";

// seedable RNG (mulberry32): rng() -> [0, 1)
export function makeRng(seed = Date.now()) {
  let a = typeof seed === "string" ? [...seed].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0, 1779033703) : seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s]));
export const BALL_BY_ID = Object.fromEntries(BALLS.map((b) => [b.id, b]));
export const SIZE_BY_ID = Object.fromEntries(SIZES.map((s) => [s.id, s]));
export const VARIANT_BY_ID = Object.fromEntries(VARIANTS.map((v) => [v.id, v]));

export const effectiveOdds = (tier, ballId) => Math.max(MIN_ODDS, Math.round(TIERS[tier].odds / BALL_BY_ID[ballId].luck));
export function payout(tier, sizeId, variantId) {
  return Math.round(TIERS[tier].pay * SIZE_BY_ID[sizeId].mult * (variantId ? VARIANT_BY_ID[variantId].mult : 1));
}
export function rollSize(rng) {
  const tot = SIZES.reduce((t, s) => t + s.w, 0); let x = rng() * tot;
  for (const s of SIZES) { x -= s.w; if (x < 0) return s.id; }
  return SIZES[SIZES.length - 1].id;
}
export function rollVariant(rng) {   // one roll, the bands don't overlap: shiny, then dark, then light, else none
  let x = rng();
  for (const v of VARIANTS) { if (x < v.p) return v.id; x -= v.p; }
  return null;
}
export const biomeAt = (dist) => BIOMES.find((b) => dist >= b.from && dist < b.to) || null;
export function pickSpecies(biomeId, rng) {
  const pool = SPECIES.filter((s) => s.biome === biomeId); const tot = pool.reduce((t, s) => t + TIER_WEIGHT[s.tier], 0);
  let x = rng() * tot; for (const s of pool) { x -= TIER_WEIGHT[s.tier]; if (x < 0) return s; }
  return pool[pool.length - 1];
}
export function spawn(biomeId, rng) {
  const s = pickSpecies(biomeId, rng);
  return { species: s.id, size: rollSize(rng), variant: rollVariant(rng) };
}
// one catch attempt: returns { odds, caught, pay }
export function attempt(mon, ballId, rng) {
  const s = SPECIES_BY_ID[mon.species], odds = effectiveOdds(s.tier, ballId), caught = rng() < 1 / odds;
  return { odds, caught, pay: caught ? payout(s.tier, mon.size, mon.variant) : 0 };
}
export const oddsLabel = (mon, ballId) => {
  const s = SPECIES_BY_ID[mon.species];
  return `1 in ${effectiveOdds(s.tier, ballId).toLocaleString("en-US")} — ${TIERS[s.tier].name} ${s.stage} ${s.name}`;
};
// rarest find: tier, then size, then variant
export function rarityScore(mon) {
  const s = SPECIES_BY_ID[mon.species];
  return TIER_ORDER.indexOf(s.tier) * 1000 + SIZES.findIndex((z) => z.id === mon.size) * 10 + (mon.variant ? 1 + VARIANTS.findIndex((v) => v.id === mon.variant) : 0);
}

// ---- Research Board (daily, 00:00 UTC)
export const dayKey = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
export function researchFor(day) {
  const rng = makeRng("research:" + day), pool = [...RESEARCH_POOL];
  const out = []; while (out.length < RESEARCH_PER_DAY && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0].id);
  return out;
}
// state.research = { day, tasks: [{ id, n, done, claimed }] }; resets when the UTC day changes
export function ensureResearch(state, now = Date.now()) {
  const day = dayKey(now);
  if (!state.research || state.research.day !== day) state.research = { day, tasks: researchFor(day).map((id) => ({ id, n: 0, done: false, claimed: false })) };
  return state.research;
}
const sizeRank = (id) => SIZES.findIndex((s) => s.id === id);
export function researchEvent(state, ev, now = Date.now()) {   // ev: { type: "catch", mon, pay } | { type: "throw" }
  const R = ensureResearch(state, now);
  for (const t of R.tasks) {
    if (t.done) continue;
    const T = RESEARCH_POOL.find((x) => x.id === t.id); if (!T) continue;
    let add = 0;
    if (ev.type === "throw" && T.kind === "throws") add = 1;
    if (ev.type === "catch") {
      const s = SPECIES_BY_ID[ev.mon.species];
      if (T.kind === "catch_any") add = 1;
      if (T.kind === "catch_species" && ev.mon.species === T.species) add = 1;
      if (T.kind === "catch_size" && sizeRank(ev.mon.size) >= sizeRank(T.size)) add = 1;
      if (T.kind === "catch_variant" && ev.mon.variant) add = 1;
      if (T.kind === "catch_tier" && TIER_ORDER.indexOf(s.tier) >= TIER_ORDER.indexOf(T.tier)) add = 1;
      if (T.kind === "earn") add = ev.pay;
    }
    t.n = Math.min(T.n, t.n + add); if (t.n >= T.n) t.done = true;
  }
}
export function claimResearch(state, id) {
  const t = state.research?.tasks.find((x) => x.id === id), T = RESEARCH_POOL.find((x) => x.id === id);
  if (!t || !T || !t.done || t.claimed) return 0;
  t.claimed = true; state.dollars += T.pay; state.earned += T.pay; return T.pay;
}

// ---- trading: atomic (both sides move or neither). A and B are two players' states; offers are lists of collection uids.
// Both must have confirmed, every offered Pokémon must still be in its owner's collection; then both lists move in one step.
export function trade(A, B, offerA, offerB, confirmed = { a: false, b: false }) {
  if (!confirmed.a || !confirmed.b) return { ok: false, why: "not confirmed" };
  const has = (S, uids) => uids.every((u) => S.collection.some((m) => m.uid === u)) && new Set(uids).size === uids.length;
  if (!has(A, offerA) || !has(B, offerB)) return { ok: false, why: "missing" };
  const take = (S, uids) => { const out = S.collection.filter((m) => uids.includes(m.uid)); S.collection = S.collection.filter((m) => !uids.includes(m.uid)); return out; };
  const a = take(A, offerA), b = take(B, offerB);
  A.collection.push(...b); B.collection.push(...a);
  return { ok: true };
}

export const freshState = () => ({ dollars: 0, earned: 0, balls: ["poke"], ball: "poke", collection: [], dex: {}, catches: 0, throws: 0, best: null, uid: 1 });
