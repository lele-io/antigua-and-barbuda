// Pokémon Season rules: pure functions on a plain save object, no DOM / three.js (unit tested by tools/pokeseason-test.mjs).
// Every number comes from config.js.
import * as C from "./config.js";

// ---- seedable RNG (mulberry32): same seed = same rolls (tests, shared spawns)
export function makeRng(seed = Date.now()) {
  let a = (seed >>> 0) || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const hash = (...xs) => { let h = 2166136261; for (const x of xs) { const s = String(x); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= 0x9e; } return h >>> 0; };

// ---- big numbers: 950, 1.2K, 34.5K, 1.23M ... (3 significant figures)
export function fmtNum(n) {
  if (!isFinite(n)) return "∞";
  const neg = n < 0; n = Math.abs(n);
  if (n < 1000) return (neg ? "-" : "") + (n < 10 && n % 1 ? n.toFixed(1) : Math.floor(n));
  let i = 0; while (n >= 1000 && i < C.NUM_UNITS.length - 1) { n /= 1000; i++; }
  const s = n >= 100 ? Math.floor(n) : n >= 10 ? Math.floor(n * 10) / 10 : Math.floor(n * 100) / 100;
  return (neg ? "-" : "") + s + C.NUM_UNITS[i];
}

// ---- lookups
export const SPECIES_BY_ID = Object.fromEntries(C.SPECIES.map((s) => [s.id, s]));
export const BIOME_INDEX = Object.fromEntries(C.BIOMES.map((b, i) => [b.id, i]));
export const BALL_BY_ID = Object.fromEntries(C.BALLS.map((b) => [b.id, b]));
export const TARGET_BY_ID = Object.fromEntries(C.TARGETS.map((t) => [t.id, t]));
export const SIZE_BY_ID = Object.fromEntries(C.SIZES.map((s) => [s.id, s]));
export const VARIANT_BY_ID = Object.fromEntries(C.VARIANTS.map((v) => [v.id, v]));
export const tierIndex = (t) => C.TIER_ORDER.indexOf(t);
export const sizeIndex = (s) => C.SIZES.findIndex((x) => x.id === s);
export const variantIndex = (v) => (v ? C.VARIANTS.findIndex((x) => x.id === v) + 1 : 0);
export const speciesOf = (biomeId) => C.SPECIES.filter((s) => s.biome === biomeId);
export const baseOdds = (sp) => sp.odds || C.TIERS[sp.tier].odds;

// ---- odds
export const effectiveOdds = (base, luck) => Math.max(C.MIN_ODDS, Math.round(base / luck));
const SIZE_W = C.SIZES.reduce((a, s) => a + s.w, 0);
export const sizeOdds = (sizeId) => { const i = sizeIndex(sizeId); return i <= sizeIndex("normal") ? 1 : Math.round(SIZE_W / C.SIZES[i].w); };
export const variantOdds = (v) => (v ? Math.round(1 / VARIANT_BY_ID[v].p) : 1);

// species roll on a biome's table: rarest first, each gets its 1-in-effective-odds chance; nothing hit = one of the commons.
// Returns { sp, odds } where odds = the effective "1 in N" of that species with this luck.
export function rollSpecies(biomeId, luck, rng) {
  const list = speciesOf(biomeId), rest = list.filter((s) => s.tier !== "common").sort((a, b) => baseOdds(b) - baseOdds(a));
  for (const sp of rest) { const o = effectiveOdds(baseOdds(sp), luck); if (rng() < 1 / o) return { sp, odds: o }; }
  const commons = list.filter((s) => s.tier === "common"), sp = commons[Math.floor(rng() * commons.length)];
  return { sp, odds: effectiveOdds(baseOdds(sp), luck) };
}
export function rollSize(rng) {
  let r = rng() * SIZE_W;
  for (const s of C.SIZES) { if ((r -= s.w) < 0) return s.id; }
  return "normal";
}
export function rollVariant(rng, luck = 1) {
  let r = rng();
  for (const v of C.VARIANTS) { if ((r -= v.p * luck) < 0) return v.id; }
  return null;
}
// a whole catch: species (with luck), size, variant. odds = the three "1 in N" parts, total = their product (what the reveal climbs to)
export function rollCatch(biomeId, luck, rng) {
  const { sp, odds } = rollSpecies(biomeId, luck, rng), size = rollSize(rng), variant = rollVariant(rng);
  const parts = [odds, sizeOdds(size), variantOdds(variant)];
  return { species: sp.id, size, variant, biome: biomeId, odds: parts, total: parts[0] * parts[1] * parts[2] };
}

// ---- income
export const baseIncome = (sp) => C.TIERS[sp.tier].inc * Math.pow(C.BIOME_INCOME_K, BIOME_INDEX[sp.biome]);
export const incomeOf = (m) => baseIncome(SPECIES_BY_ID[m.species]) * SIZE_BY_ID[m.size].mult * (m.variant ? VARIANT_BY_ID[m.variant].mult : 1);
export const pagesDone = (S) => C.BIOMES.filter((b) => pageDone(S, b.id)).length;
export const incomeK = (S) => 1 + C.DEX_BOOST.income * pagesDone(S);
export function incomePerSec(S) {
  const by = new Map(S.mons.map((m) => [m.uid, m]));
  return S.ranch.reduce((a, u) => a + (by.has(u) ? incomeOf(by.get(u)) : 0), 0) * incomeK(S);
}
export function equipBest(S) {
  S.ranch = [...S.mons].sort((a, b) => incomeOf(b) - incomeOf(a)).slice(0, S.slots).map((m) => m.uid);
  return S.ranch;
}
// rarest find: tier, then size, then variant
export const rarityScore = (m) => tierIndex(SPECIES_BY_ID[m.species].tier) * 10000 + sizeIndex(m.size) * 100 + variantIndex(m.variant);

// ---- range and the field
export const ballOf = (S) => BALL_BY_ID[S.ball];
export const targetOf = (S) => TARGET_BY_ID[S.target];
export const effRange = (S) => S.range * ballOf(S).rangeK;
export function biomesOpen(range) { let n = 0; for (const b of C.BIOMES) { if (range >= b.gate) n++; else break; } return n; }
export const nextGate = (range) => C.BIOMES[biomesOpen(range)] || null;
// effective range -> how far you can throw (m): a biome's depth is spread between its gate and the next one, on a log scale
export function throwDist(range) {
  const n = biomesOpen(range), i = n - 1, lo = Math.max(C.RANGE_START, C.BIOMES[i].gate), hi = C.BIOMES[n]?.gate;
  const f = hi ? Math.min(1, Math.max(0, Math.log(range / lo) / Math.log(hi / lo))) : 1;
  return Math.max(C.MIN_THROW, (i + f) * C.BIOME_LEN);
}
export const biomeAtDist = (d) => C.BIOMES[Math.min(C.BIOMES.length - 1, Math.max(0, Math.floor(d / C.BIOME_LEN)))];

// ---- boosts (free chest / Ranger): { luck: {k, until}, range: {k, until} }
export const boostK = (S, kind, now = Date.now()) => (S.boosts?.[kind] && S.boosts[kind].until > now ? S.boosts[kind].k : 1);
export const luckOf = (S, now = Date.now()) => ballOf(S).luck * boostK(S, "luck", now);

// ---- training: n target hits
export const trainGain = (S, now = Date.now()) => targetOf(S).gain * (1 + C.DEX_BOOST.range * pagesDone(S)) * boostK(S, "range", now);
export function train(S, n = 1, now = Date.now()) {
  const before = biomesOpen(effRange(S)), g = trainGain(S, now) * n;
  S.range += g; S.stats.trainHits += n; researchEvent(S, { type: "train", n }, now);
  return { gain: g, opened: biomesOpen(effRange(S)) > before ? C.BIOMES[biomesOpen(effRange(S)) - 1] : null };
}

// ---- buying (returns false when you can't)
const pay = (S, cost) => { if (S.dollars < cost) return false; S.dollars -= cost; return true; };
export function buyBall(S, id) {
  const b = BALL_BY_ID[id]; if (!b || S.balls.includes(id) || !pay(S, b.cost)) return false;
  S.balls.push(id); if (b.luck >= ballOf(S).luck) S.ball = id; return true;
}
export function buyTarget(S, id) {
  const t = TARGET_BY_ID[id]; if (!t || S.targets.includes(id) || !pay(S, t.cost)) return false;
  S.targets.push(id); if (t.gain >= targetOf(S).gain) S.target = id; return true;
}
export function buySlot(S) {
  if (S.slots >= C.RANCH_MAX || !pay(S, C.slotCost(S.slots))) return false;
  S.slots++; return true;
}

// ---- catching / adding Pokémon
export function addMon(S, r, now = Date.now()) {
  const m = { uid: S.nextUid++, species: r.species, size: r.size, variant: r.variant, at: now };
  S.mons.push(m); S.catches++;
  const d = (S.dex[r.species] ||= { n: 0, v: [] }); d.n++; if (r.variant && !d.v.includes(r.variant)) d.v.push(r.variant);
  if (!S.best || rarityScore(m) > rarityScore(S.best)) S.best = { species: m.species, size: m.size, variant: m.variant };
  // a free slot, or it beats the weakest on the Ranch -> it goes straight onto the Ranch
  if (S.ranch.length < S.slots) S.ranch.push(m.uid);
  if (S.mons.length > C.STORAGE_MAX) releaseWeakest(S);
  return m;
}
// one throw's luck dice: faces + their product
export function rollDice(rng) { const faces = []; for (let i = 0; i < C.LUCK_DICE; i++) faces.push(C.DICE_FACES[Math.floor(rng() * C.DICE_FACES.length)]); return { faces, k: faces.reduce((a, b) => a * b, 1) }; }
export function catchAt(S, biomeId, rng, now = Date.now(), luckK = 1) {
  const r = rollCatch(biomeId, luckOf(S, now) * luckK, rng), m = addMon(S, r, now);
  researchEvent(S, { type: "catch", mon: m }, now);
  return { ...r, uid: m.uid, income: incomeOf(m) };
}
// a hit on a wild Pokémon catches THAT one (owner 2026-12-21: "threw at an epic, got an uncommon"): species + size come from the
// walker (rolled with your luck when it spawned, `spawnLuck`), the throw's dice only multiply the variant chance (shiny, golden ...)
export const DICE_MEAN = C.DICE_FACES.reduce((a, b) => a + b, 0) / C.DICE_FACES.length;
export const spawnLuck = (S, now = Date.now()) => luckOf(S, now) * Math.pow(DICE_MEAN, C.LUCK_DICE);   // (the dice used to roll the species: same average rarity)
export function catchWild(S, w, rng, now = Date.now(), diceK = 1) {
  const sp = SPECIES_BY_ID[w.species], variant = rollVariant(rng, Math.min(diceK, 8)), size = w.size;
  const parts = [effectiveOdds(baseOdds(sp), w.luck || 1), sizeOdds(size), variantOdds(variant)];
  const r = { species: sp.id, size, variant, biome: sp.biome, odds: parts, total: parts[0] * parts[1] * parts[2] }, m = addMon(S, r, now);
  researchEvent(S, { type: "catch", mon: m }, now);
  return { ...r, uid: m.uid, income: incomeOf(m) };
}
export function release(S, uid) {
  const i = S.mons.findIndex((m) => m.uid === uid); if (i < 0) return 0;
  const v = incomeOf(S.mons[i]) * C.SELL_K; S.mons.splice(i, 1); S.ranch = S.ranch.filter((u) => u !== uid);
  S.dollars += v; S.earned += v; return v;
}
function releaseWeakest(S) {
  const on = new Set(S.ranch), cands = S.mons.filter((m) => !on.has(m.uid)).sort((a, b) => incomeOf(a) - incomeOf(b));
  while (S.mons.length > C.STORAGE_MAX && cands.length) release(S, cands.shift().uid);
}

// ---- eggs: one per opened biome, hatch = a roll on that biome's table at EGG_LUCK
export function buyEgg(S, biomeId, rng, now = Date.now()) {
  const i = BIOME_INDEX[biomeId]; if (i == null || i >= biomesOpen(effRange(S)) || !pay(S, C.eggCost(i))) return null;
  const r = rollCatch(biomeId, C.EGG_LUCK * boostK(S, "luck", now), rng), m = addMon(S, r, now);
  S.stats.eggs++; researchEvent(S, { type: "egg" }, now); researchEvent(S, { type: "catch", mon: m }, now);
  return { ...r, uid: m.uid, income: incomeOf(m) };
}

// ---- Pokédex
export const pageDone = (S, biomeId) => speciesOf(biomeId).every((sp) => S.dex[sp.id]);
export const dexCount = (S) => Object.keys(S.dex).length;

// ---- money over time
export function earn(S, amount, now = Date.now()) {
  S.dollars += amount; S.earned += amount; researchEvent(S, { type: "earn", n: amount }, now);
}
// offline earnings: OFFLINE_RATE of income for at most OFFLINE_CAP_H hours since S.last
export function offlineEarnings(S, now = Date.now()) {
  const secs = Math.max(0, Math.min(C.OFFLINE_CAP_H * 3600, (now - (S.last ?? now)) / 1000));
  return { secs, pay: incomePerSec(S) * C.OFFLINE_RATE * secs };
}

// ---- Daily Research Board (00:00 UTC)
export const dayKey = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
export function researchFor(day) {
  const rng = makeRng(hash("research", day)), pool = [...C.RESEARCH_POOL], out = [];
  while (out.length < C.RESEARCH_PER_DAY && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return out;
}
export function ensureResearch(S, now = Date.now()) {
  const day = dayKey(now);
  if (S.research?.day !== day) S.research = { day, tasks: researchFor(day).map((t) => ({ id: t.id, n: 0, done: false, claimed: false, need: t.n || 0, earn0: null })) };
  return S.research;
}
const POOL_BY_ID = Object.fromEntries(C.RESEARCH_POOL.map((t) => [t.id, t]));
export function researchEvent(S, ev, now = Date.now()) {
  if (!S.research) return; ensureResearch(S, now);
  for (const t of S.research.tasks) {
    if (t.done) continue; const d = POOL_BY_ID[t.id]; let add = 0;
    if (ev.type === "catch") {
      const sp = SPECIES_BY_ID[ev.mon.species];
      if (d.kind === "catch") add = 1;
      if (d.kind === "catch_tier" && tierIndex(sp.tier) >= tierIndex(d.tier)) add = 1;
      if (d.kind === "catch_size" && sizeIndex(ev.mon.size) >= sizeIndex(d.size)) add = 1;
      if (d.kind === "catch_variant" && ev.mon.variant) add = 1;
    }
    if (ev.type === "train" && d.kind === "train") add = ev.n;
    if (ev.type === "egg" && d.kind === "egg") add = 1;
    if (ev.type === "earn" && d.kind === "earn") { if (!t.need) t.need = Math.max(1, Math.round(incomePerSec(S) * d.earnSecs)) || 1000; add = ev.n; }
    t.n += add; if (t.need && t.n >= t.need) { t.n = t.need; t.done = true; }
  }
}
export const researchPay = (S, id) => { const d = POOL_BY_ID[id]; return Math.max(d.min, incomePerSec(S) * d.secs); };
export function claimResearch(S, id, now = Date.now()) {
  const t = S.research?.tasks.find((x) => x.id === id); if (!t || !t.done || t.claimed) return 0;
  t.claimed = true; const v = researchPay(S, id); earn(S, v, now); return v;
}

// ---- free chest
export const chestReady = (S, now = Date.now()) => now >= (S.chestAt || 0);
export function openChest(S, rng, now = Date.now()) {
  if (!chestReady(S, now)) return null;
  const tot = C.CHEST.reduce((a, c) => a + c.w, 0); let r = rng() * tot, c = C.CHEST[0];
  for (const x of C.CHEST) { if ((r -= x.w) < 0) { c = x; break; } }
  S.chestAt = now + C.CHEST_S * 1000;
  if (c.kind === "dollars") { const v = Math.max(c.min, incomePerSec(S) * c.secs); earn(S, v, now); return { ...c, value: v }; }
  (S.boosts ||= {})[c.kind] = { k: c.k, until: now + c.secs * 1000 }; return { ...c };
}

// ---- Ranger bounty: on the shared clock, the same request for everyone with the same biomes open
export function rangerAt(S, now = Date.now()) {
  const t = now / 1000, cycle = Math.floor(t / C.RANGER_EVERY), into = t - cycle * C.RANGER_EVERY;
  if (into > C.RANGER_STAY) return null;
  const open = biomesOpen(effRange(S)), rng = makeRng(hash("ranger", cycle, open));
  const pool = C.SPECIES.filter((s) => BIOME_INDEX[s.biome] < open && tierIndex(s.tier) <= tierIndex("rare"));
  const sp = pool[Math.floor(rng() * pool.length)], size = rng() < C.RANGER_SIZE_CHANCE ? "large" : null;
  return { cycle, species: sp.id, size, left: C.RANGER_STAY - into, done: !!S.rangerDone?.[cycle] };
}
export const rangerMatches = (q, m) => q && !q.done && m.species === q.species && (!q.size || sizeIndex(m.size) >= sizeIndex(q.size));
export function rangerTurnIn(S, uid, now = Date.now()) {
  const q = rangerAt(S, now), m = S.mons.find((x) => x.uid === uid); if (!q || !m || !rangerMatches(q, m)) return 0;
  const v = Math.max(C.RANGER_MIN, incomePerSec(S) * C.RANGER_PAY_S);
  S.mons = S.mons.filter((x) => x.uid !== uid); S.ranch = S.ranch.filter((u) => u !== uid);
  (S.rangerDone ||= {})[q.cycle] = true; earn(S, v, now);
  (S.boosts ||= {}).luck = { k: 2, until: now + 300000 };
  return v;
}

// ---- trading: atomic swap of Pokémon between two saves. Nothing moves unless BOTH confirmed and both still own every offered
// Pokémon; on any failure (cancel, disconnect = never confirmed, item gone) neither save changes. Returns { ok, A, B } (new copies).
export function trade(A, B, offerA, offerB, confirmed) {
  if (!confirmed?.a || !confirmed?.b) return { ok: false, why: "not confirmed", A, B };
  const own = (S, ids) => ids.every((u) => S.mons.some((m) => m.uid === u)) && new Set(ids).size === ids.length;
  if (!own(A, offerA) || !own(B, offerB)) return { ok: false, why: "item missing", A, B };
  const a = structuredClone(A), b = structuredClone(B);
  const take = (S, ids) => { const out = S.mons.filter((m) => ids.includes(m.uid)); S.mons = S.mons.filter((m) => !ids.includes(m.uid)); S.ranch = S.ranch.filter((u) => !ids.includes(u)); return out; };
  const give = (S, list) => { for (const m of list) addMon(S, m); S.catches -= list.length; };
  const fromA = take(a, offerA), fromB = take(b, offerB); give(a, fromB); give(b, fromA);
  return { ok: true, A: a, B: b };
}

// ---- online trades (relay escrow, page.js tradeSync): Pokémon you confirm leave your save (`takeMons`) and wait on the relay;
// what you are owed comes back through `receiveMons` (a trade partner's Pokémon or your own after a cancel). Received Pokémon
// don't count as catches; ones from another trainer fill your Pokédex. A Ranch Pokémon can't be traded away if it is your last one.
export function takeMons(S, uids) {
  const ids = new Set(uids), out = S.mons.filter((m) => ids.has(m.uid));
  if (out.length !== ids.size) return null;
  S.mons = S.mons.filter((m) => !ids.has(m.uid)); S.ranch = S.ranch.filter((u) => !ids.has(u));
  return out.map((m) => ({ uid: m.uid, species: m.species, size: m.size, variant: m.variant || null }));
}
export function receiveMons(S, list, fromOther = true, now = Date.now()) {
  const got = [];
  for (const x of list || []) {
    if (!SPECIES_BY_ID[x.species] || !SIZE_BY_ID[x.size] || (x.variant && !VARIANT_BY_ID[x.variant])) continue;
    // your own Pokémon coming back keep their id (an offer still open on the relay names them by id)
    const keep = !fromOther && Number.isInteger(x.uid) && x.uid < S.nextUid && !S.mons.some((y) => y.uid === x.uid);
    const m = { uid: keep ? x.uid : S.nextUid++, species: x.species, size: x.size, variant: x.variant || null, at: now, traded: fromOther || undefined };
    S.mons.push(m); got.push(m);
    if (fromOther) { const d = (S.dex[m.species] ||= { n: 0, v: [] }); d.n++; if (m.variant && !d.v.includes(m.variant)) d.v.push(m.variant); }
    if (!S.best || rarityScore(m) > rarityScore(S.best)) S.best = { species: m.species, size: m.size, variant: m.variant };
    if (S.ranch.length < S.slots) S.ranch.push(m.uid);
  }
  return got;
}
// leaderboard card (relay /pks/board): total catches, rarest find, Poké Dollars earned this season, Pokédex count
export const boardCard = (S) => ({ c: S.catches, e: Math.floor(S.earned), d: dexCount(S), b: S.best ? { species: S.best.species, size: S.best.size, variant: S.best.variant || null } : null, br: S.best ? rarityScore(S.best) : -1 });
export const BOARDS = [
  { id: "c", name: "Total catches", val: (e) => e.c || 0, fmt: (e) => fmtNum(e.c || 0) },
  { id: "b", name: "Rarest find", val: (e) => (e.b && SPECIES_BY_ID[e.b.species] && SIZE_BY_ID[e.b.size] ? rarityScore(e.b) : -1), fmt: null },
  { id: "e", name: "Poké Dollars earned", val: (e) => e.e || 0, fmt: (e) => "₽ " + fmtNum(e.e || 0) },
];
export const rankBoard = (list, id) => { const B = BOARDS.find((b) => b.id === id); return list.filter((e) => B.val(e) > 0).sort((x, y) => B.val(y) - B.val(x) || x.t - y.t); };

// ---- save
export const freshState = (now = Date.now()) => ({
  v: 1, dollars: 0, earned: 0, range: C.RANGE_START, ball: "poke", balls: ["poke"], target: "straw", targets: ["straw"],
  slots: C.RANCH_START, mons: [], ranch: [], nextUid: 1, dex: {}, catches: 0, best: null, research: null, last: now,
  chestAt: now, boosts: {}, rangerDone: {}, seen: ["meadow"], stats: { trainHits: 0, eggs: 0, throws: 0 },
  settings: { gfx: "medium", reduce: false, sound: true },
});
