// Pokémon Season rules tests: node --test tools/pokemon-test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { TIERS, SIZES, VARIANTS, BALLS, SPECIES } from "../src/pokemon/config.js";
import { makeRng, effectiveOdds, payout, rollSize, rollVariant, ensureResearch, researchEvent, claimResearch, trade, freshState, oddsLabel } from "../src/pokemon/logic.js";

test("effective odds per tier and ball", () => {
  const want = {
    common: { poke: 6, great: 4, ultra: 2, master: 2 }, rare: { poke: 50, great: 33, ultra: 20, master: 13 },
    epic: { poke: 1000, great: 667, ultra: 400, master: 250 }, legendary: { poke: 25000, great: 16667, ultra: 10000, master: 6250 },
    mythical: { poke: 100000, great: 66667, ultra: 40000, master: 25000 }, godly: { poke: 1000000, great: 666667, ultra: 400000, master: 250000 },
  };
  for (const t in TIERS) for (const b of BALLS) assert.equal(effectiveOdds(t, b.id), want[t][b.id], `${t} ${b.id}`);
  assert.equal(oddsLabel({ species: "pidgey" }, "poke"), "1 in 6 — Common Stage 1 Pidgey");
  assert.equal(oddsLabel({ species: "dragonite" }, "poke"), "1 in 1,000 — Epic Stage 3 Dragonite");
});

test("payout for every size x variant", () => {
  for (const t in TIERS) for (const s of SIZES) for (const v of [null, ...VARIANTS]) {
    const want = Math.round(TIERS[t].pay * s.mult * (v ? v.mult : 1));
    assert.equal(payout(t, s.id, v?.id || null), want);
  }
  assert.equal(payout("godly", "colossal", "shiny"), 200000000);
  assert.equal(payout("common", "tiny", null), 8);
});

test("size and variant distributions within 2% over 1,000,000 seeded rolls", () => {
  const N = 1e6, rng = makeRng(12345), sz = {}, va = {};
  for (let i = 0; i < N; i++) { const s = rollSize(rng); sz[s] = (sz[s] || 0) + 1; const v = rollVariant(rng) || "none"; va[v] = (va[v] || 0) + 1; }
  const tot = SIZES.reduce((t, s) => t + s.w, 0);
  for (const s of SIZES) assert.ok(Math.abs(sz[s.id] / N - s.w / tot) < 0.02, `${s.id} ${sz[s.id] / N}`);
  for (const v of VARIANTS) assert.ok(Math.abs(va[v.id] / N - v.p) < 0.02, `${v.id} ${va[v.id] / N}`);
  // the bands are separate: dark and light never come together with shiny, so "none" is the rest
  assert.ok(Math.abs(va.none / N - (1 - VARIANTS.reduce((t, v) => t + v.p, 0))) < 0.02);
});

test("research board resets at 00:00 UTC", () => {
  const S = freshState(), day1 = Date.parse("2026-12-20T23:59:00Z"), day2 = Date.parse("2026-12-21T00:00:30Z");
  const R1 = ensureResearch(S, day1); assert.equal(R1.tasks.length, 3); assert.equal(R1.day, "2026-12-20");
  const tid = R1.tasks[0].id;
  for (let i = 0; i < 200; i++) { researchEvent(S, { type: "throw" }, day1); for (const sp of SPECIES) researchEvent(S, { type: "catch", mon: { species: sp.id, size: "huge", variant: "shiny" }, pay: 1000 }, day1); }
  assert.ok(S.research.tasks.every((t) => t.done));
  assert.ok(claimResearch(S, tid) > 0); assert.equal(claimResearch(S, tid), 0, "claim once");
  const R2 = ensureResearch(S, day2); assert.equal(R2.day, "2026-12-21"); assert.ok(R2.tasks.every((t) => t.n === 0 && !t.done && !t.claimed));
});

test("trade is atomic: both or neither, no duplication on cancel / disconnect", () => {
  const mk = (pre) => { const S = freshState(); S.collection = [1, 2, 3].map((k) => ({ uid: pre + k, species: "pidgey", size: "normal", variant: null })); return S; };
  let A = mk("a"), B = mk("b");
  // not confirmed by both (cancel / disconnect before the second confirm): nothing moves
  assert.equal(trade(A, B, ["a1"], ["b1"], { a: true, b: false }).ok, false);
  assert.equal(A.collection.length, 3); assert.equal(B.collection.length, 3);
  // one side no longer owns what it offered (traded away / disconnected mid-trade): nothing moves
  B.collection = B.collection.filter((m) => m.uid !== "b2");
  assert.equal(trade(A, B, ["a1", "a2"], ["b1", "b2"], { a: true, b: true }).ok, false);
  assert.deepEqual(A.collection.map((m) => m.uid), ["a1", "a2", "a3"]); assert.deepEqual(B.collection.map((m) => m.uid), ["b1", "b3"]);
  // the same uid offered twice is refused (no duplication)
  assert.equal(trade(A, B, ["a1", "a1"], ["b1"], { a: true, b: true }).ok, false);
  // a confirmed trade moves both lists at once
  assert.equal(trade(A, B, ["a1", "a2"], ["b1"], { a: true, b: true }).ok, true);
  assert.deepEqual(A.collection.map((m) => m.uid).sort(), ["a3", "b1"]); assert.deepEqual(B.collection.map((m) => m.uid).sort(), ["a1", "a2", "b3"]);
  const all = [...A.collection, ...B.collection].map((m) => m.uid); assert.equal(new Set(all).size, all.length);
});

test("battles are deterministic and end", async () => {
  const { makeBattle, resolve, botChoice, eff } = await import("../src/pokemon/battle.js");
  assert.equal(eff("fire", "grass"), 2); assert.equal(eff("grass", "fire"), 0.5); assert.equal(eff("normal", "ghost"), 0);
  const A = [{ species: "charmander", size: "normal", variant: null }, { species: "pikachu", size: "huge", variant: null }];
  const Bt = [{ species: "bulbasaur", size: "large", variant: "shiny" }, { species: "squirtle", size: "tiny", variant: null }];
  const run = () => { const B = makeBattle(A, Bt, "ROOM1"), r = makeRng(7); let n = 0; while (B.winner < 0 && n++ < 200) resolve(B, [botChoice(B, 0, r), botChoice(B, 1, r)]); return B; };
  const x = run(), y = run();
  assert.ok(x.winner >= 0); assert.deepEqual(x.log, y.log);
});
