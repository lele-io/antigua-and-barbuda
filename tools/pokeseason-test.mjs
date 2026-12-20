// Pokémon Season rules tests: node --test tools/pokeseason-test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import * as C from "../src/events/pokemon-season/config.js";
import * as L from "../src/events/pokemon-season/logic.js";

const N = 1_000_000;
// frequency check: within ±2% (relative) of the expected share; outcomes too rare for 1M rolls to pin down to 2%
// (expected count < 10,000) must be within 4 standard deviations instead
function near(count, p, label) {
  const exp = N * p, sd = Math.sqrt(N * p * (1 - p));
  const ok = exp >= 10000 ? Math.abs(count - exp) <= exp * 0.02 : Math.abs(count - exp) <= 4 * sd;
  assert.ok(ok, `${label}: got ${count}, expected ${exp.toFixed(0)}`);
}

test("effective odds per tier and ball", () => {
  for (const [tier, t] of Object.entries(C.TIERS)) for (const b of C.BALLS) {
    const e = L.effectiveOdds(t.odds, b.luck);
    assert.equal(e, Math.max(C.MIN_ODDS, Math.round(t.odds / b.luck)), `${tier} ${b.id}`);
    assert.ok(e >= C.MIN_ODDS);
  }
  assert.equal(L.effectiveOdds(3, 14), 2);
  assert.equal(L.effectiveOdds(1000000, 4), 250000);
});

test("species rolls hit their effective odds", () => {
  const rng = L.makeRng(11), n = {};
  for (let i = 0; i < N; i++) { const r = L.rollSpecies("meadow", 1, rng); n[r.sp.id] = (n[r.sp.id] || 0) + 1; }
  // rarest first: Snorlax gets the first try at 1/500, Pikachu / Eevee the next tries at 1/60
  near(n.snorlax || 0, 1 / 500, "snorlax");
  const pRare = (1 - 1 / 500) / 60; near(n.pikachu || 0, pRare, "pikachu");
  const rng2 = L.makeRng(5); let arceus = 0;
  for (let i = 0; i < N; i++) if (L.rollSpecies("ultra", 14, rng2).sp.id === "arceus") arceus++;
  near(arceus, 1 / L.effectiveOdds(1000000, 14), "arceus with a Master Ball");
});

test("size and variant distributions over 1,000,000 seeded rolls", () => {
  const rng = L.makeRng(42), sz = {}, vr = {};
  for (let i = 0; i < N; i++) { const s = L.rollSize(rng), v = L.rollVariant(rng) || "none"; sz[s] = (sz[s] || 0) + 1; vr[v] = (vr[v] || 0) + 1; }
  const W = C.SIZES.reduce((a, s) => a + s.w, 0);
  for (const s of C.SIZES) near(sz[s.id] || 0, s.w / W, "size " + s.id);
  for (const v of C.VARIANTS) near(vr[v.id] || 0, v.p, "variant " + v.id);
  near(vr.none, 1 - C.VARIANTS.reduce((a, v) => a + v.p, 0), "no variant");
  // same seed, same rolls
  const a = L.makeRng(9), b = L.makeRng(9);
  for (let i = 0; i < 100; i++) assert.deepEqual(L.rollCatch("cave", 2, a), L.rollCatch("cave", 2, b));
});

test("income for every species, size and variant combination", () => {
  for (const sp of C.SPECIES) for (const s of C.SIZES) for (const v of [null, ...C.VARIANTS.map((x) => x.id)]) {
    const m = { species: sp.id, size: s.id, variant: v };
    const want = C.TIERS[sp.tier].inc * Math.pow(C.BIOME_INCOME_K, L.BIOME_INDEX[sp.biome]) * s.mult * (v ? L.VARIANT_BY_ID[v].mult : 1);
    assert.ok(Math.abs(L.incomeOf(m) - want) < 1e-9 * want, `${sp.id} ${s.id} ${v}`);
  }
  // Ranch income = the Pokémon on the Ranch only, Equip Best picks the top earners
  const S = L.freshState(0); S.research = null; const rng = L.makeRng(3);
  for (let i = 0; i < 20; i++) L.catchAt(S, "meadow", rng, 0);
  L.equipBest(S);
  const top = [...S.mons].map(L.incomeOf).sort((a, b) => b - a).slice(0, S.slots).reduce((a, x) => a + x, 0);
  assert.ok(Math.abs(L.incomePerSec(S) - top) < 1e-9);
  assert.equal(S.ranch.length, C.RANCH_START);
});

test("range training gains", () => {
  const S = L.freshState(0); S.research = null;
  L.train(S, 10, 0); assert.equal(S.range, C.RANGE_START + 10 * C.TARGETS[0].gain);
  S.dollars = 1e9; assert.ok(L.buyTarget(S, "wood")); assert.equal(S.target, "wood");
  const r0 = S.range; L.train(S, 4, 0); assert.equal(S.range, r0 + 4 * L.TARGET_BY_ID.wood.gain);
  // a finished Pokédex page adds DEX_BOOST.range; a training boost multiplies
  for (const sp of L.speciesOf("meadow")) S.dex[sp.id] = { n: 1, v: [] };
  const r1 = S.range; L.train(S, 1, 0); assert.ok(Math.abs(S.range - r1 - L.TARGET_BY_ID.wood.gain * (1 + C.DEX_BOOST.range)) < 1e-9);
  S.boosts.range = { k: 2, until: 1000 }; const r2 = S.range; L.train(S, 1, 500);
  assert.ok(Math.abs(S.range - r2 - 2 * L.TARGET_BY_ID.wood.gain * (1 + C.DEX_BOOST.range)) < 1e-9);
  // gates: a ball's range bonus counts
  const T = L.freshState(0); T.range = C.BIOMES[1].gate / 1.15 + 1; assert.equal(L.biomesOpen(L.effRange(T)), 1);
  T.balls.push("great"); T.ball = "great"; assert.equal(L.biomesOpen(L.effRange(T)), 2);
  // throw distance grows with range and stays inside the field
  let last = 0; for (let r = 10; r < 1e12; r *= 1.7) { const d = L.throwDist(r); assert.ok(d >= last && d <= C.BIOMES.length * C.BIOME_LEN); last = d; }
});

test("offline earnings are capped", () => {
  const S = L.freshState(0); S.research = null;
  L.addMon(S, { species: "pidgey", size: "normal", variant: null }, 0);
  const inc = L.incomePerSec(S);
  S.last = 0;
  assert.equal(L.offlineEarnings(S, 3600e3).pay, inc * C.OFFLINE_RATE * 3600);
  const far = L.offlineEarnings(S, 48 * 3600e3);
  assert.equal(far.secs, C.OFFLINE_CAP_H * 3600);
  assert.equal(far.pay, inc * C.OFFLINE_RATE * C.OFFLINE_CAP_H * 3600);
  assert.equal(L.offlineEarnings(S, -5).pay, 0);
});

test("daily Research Board resets at 00:00 UTC", () => {
  const S = L.freshState(0), day1 = Date.parse("2027-01-05T23:59:00Z"), day2 = Date.parse("2027-01-06T00:00:30Z");
  L.ensureResearch(S, day1); const ids = S.research.tasks.map((t) => t.id);
  assert.equal(ids.length, C.RESEARCH_PER_DAY); assert.equal(new Set(ids).size, ids.length);
  S.research.tasks[0].n = 5; L.ensureResearch(S, day1 + 30e3); assert.equal(S.research.tasks[0].n, 5);   // same day: kept
  L.ensureResearch(S, day2); assert.equal(S.research.day, "2027-01-06");
  assert.ok(S.research.tasks.every((t) => t.n === 0 && !t.claimed));
  assert.deepEqual(L.researchFor("2027-01-06").map((t) => t.id), S.research.tasks.map((t) => t.id));   // everyone gets the same board
  // progress + claim pays once
  const T = L.freshState(0); L.ensureResearch(T, day2); const t = T.research.tasks[0]; t.n = t.need; t.done = true;
  const v = L.claimResearch(T, t.id, day2); assert.ok(v > 0); assert.equal(L.claimResearch(T, t.id, day2), 0);
});

test("trading is atomic", () => {
  const mk = (seed) => { const S = L.freshState(0); S.research = null; const rng = L.makeRng(seed); for (let i = 0; i < 5; i++) L.catchAt(S, "meadow", rng, 0); return S; };
  const A = mk(1), B = mk(2), a0 = JSON.stringify(A), b0 = JSON.stringify(B);
  const oa = [A.mons[0].uid, A.mons[1].uid], ob = [B.mons[2].uid];
  // cancel / disconnect before both confirm: nothing moves
  for (const c of [null, { a: true, b: false }, { a: false, b: true }]) {
    const r = L.trade(A, B, oa, ob, c); assert.equal(r.ok, false);
    assert.equal(JSON.stringify(r.A), a0); assert.equal(JSON.stringify(r.B), b0);
  }
  // an offered Pokémon that is gone (released, traded away in another window): nothing moves
  assert.equal(L.trade(A, B, [...oa, 999], ob, { a: true, b: true }).ok, false);
  assert.equal(L.trade(A, B, [oa[0], oa[0]], ob, { a: true, b: true }).ok, false);   // same one offered twice
  // both confirm: swapped, the inputs untouched, nothing duplicated or lost
  const r = L.trade(A, B, oa, ob, { a: true, b: true });
  assert.equal(r.ok, true); assert.equal(JSON.stringify(A), a0); assert.equal(JSON.stringify(B), b0);
  assert.equal(r.A.mons.length, 5 - 2 + 1); assert.equal(r.B.mons.length, 5 - 1 + 2);
  const key = (m) => m.species + m.size + m.variant;
  const before = [...A.mons, ...B.mons].map(key).sort(), after = [...r.A.mons, ...r.B.mons].map(key).sort();
  assert.deepEqual(after, before);
  for (const S of [r.A, r.B]) assert.equal(new Set(S.mons.map((m) => m.uid)).size, S.mons.length);
  // replaying the same trade on the new saves fails (the items moved): no duplication on a resend after a disconnect
  assert.equal(L.trade(r.A, r.B, oa, ob, { a: true, b: true }).ok, false);
});

test("number format", () => {
  assert.equal(L.fmtNum(950), "950"); assert.equal(L.fmtNum(1234), "1.23K"); assert.equal(L.fmtNum(34567), "34.5K");
  assert.equal(L.fmtNum(1.5e6), "1.5M"); assert.equal(L.fmtNum(2.25e9), "2.25B"); assert.equal(L.fmtNum(7e12), "7T"); assert.equal(L.fmtNum(3.3e15), "3.3Qa");
});

test("season flag and dates", () => {
  assert.equal(typeof C.POKEMON_SEASON_ENABLED, "boolean");
  assert.ok(Date.parse(C.SEASON.start) < Date.parse(C.SEASON.end));
});
