// Save check, part 2 (2026-12-24, owner): what one save may GAIN over the save stored before it. Saves are written by the player's browser, so
// anyone can type numbers into them; this compares every upload with the last one. Each thing has an allowance that refills with time ("bucket":
// [most at once, refill per hour]), set well above the best real play, so normal players never meet it. A save that gains more keeps its old
// values for that whole group (economy / pass / stats / races) and the rest of its progress. The dev page edits the stored save, so gifts are
// part of `old` and never count. Buckets live in the account's Store under `bk`.
import { HAND, ODDS } from "./hand.js";
import { BOSS_RK, BOSS_SK, PASS_RK, PASS_SK } from "./gear.js";

const N = (v) => { const n = Number(v); return n > 0 && n < 1e300 ? n : 0; };
const keys = (o) => Object.keys(o || {}).filter((k) => N(o[k]) || o[k] === true);
export const BUCKET = {
  copies: [150, 60],        // summonable racket copies + fuse ranks beyond the spins used (trades, rewards)
  gear: [50, 5],            // boss / pass rackets, techniques and Stands (a whole 100-tier pass claimed at once is ~45)
  cos: [70, 10],            // titles, trails, skins
  xp: [40000, 60000],       // pass XP (a Nightmare boss win pays ~650, Virtual Crisis up to 4x)
  tok: [5000, 1500],        // event tokens (claiming a full pass at once pays ~2,000)
  redo: [3, 0.1],           // pass redos
  matches: [200, 90], bossWins: [150, 90], nightmareWins: [150, 90],
  smashes: [6000, 3000], perfects: [15000, 9000], swerves: [15000, 9000], skills: [6000, 4000],
  rally: [15000, 12000],    // how far the longest rally / Wall record can move (~0.34 s per shot)
  endless: [500, 300],
};
const RALLY = ["best", "wallBest"], COUNTS = ["smashes", "perfects", "swerves", "skills", "bossWins", "nightmareWins"];
// fastest believable times: 0.75 x a clean ride (PACE in src/sbr/stages.js: [lap, Full Race leg] at Gallop), scaled by speed class
const PACE = [[70, 60], [91, 75], [94, 81], [94, 75], [75, 50], [91, 71], [79, 55], [83, 57], [95, 48]], TOP = [28, 34, 40], FAST = 0.75;
// everything a player owns that could buy spins, counted in spins. Used spins count too: spinning turns held ones into used ones
const worth = (p) => N(p.spinCount) + N(p.spins) + N(p.dspins) + 5 * N(p.lucky) + 2.4 * N(p.scrolls) + N(p.yen) / 225;
const own = (p, rk, sk) => rk.reduce((n, id) => n + Math.ceil(N(p.inv?.[id])) + N(p.ranks?.[id]), 0) + sk.reduce((n, id) => n + (p.skills?.[id] ? 1 : 0), 0);
const isGear = new Set([...BOSS_RK, ...PASS_RK]);
const copies = (p) => [...new Set([...keys(p.inv), ...keys(p.ranks)])].filter((id) => id !== "practice" && id !== HAND && !Object.hasOwn(ODDS, id) && !isGear.has(id)).reduce((n, id) => n + N(p.inv?.[id]) + N(p.ranks?.[id]), 0);
const cosN = (p) => ["titles", "trails", "skins"].reduce((n, k) => n + keys(p.cos?.[k]).length, 0);
const put = (p, old, ks) => { for (const k of ks) if (old[k] === undefined) delete p[k]; else p[k] = structuredClone(old[k]); };

// p = the save coming in (changed in place), was = the stored one (null: a new account), bk = buckets. -> { why: [what was refused], bk }
export function fixGrowth(p, was, bk, now = Date.now()) {
  const old = was || {}, out = { ...bk }, why = [];
  const has = (k, max, rate) => { const b = out[k]; return b ? Math.min(max, b[0] + Math.max(0, now - b[1]) / 36e5 * rate) : max; };
  // takes `gain` out of a bucket; false = more than there is (nothing is taken)
  const take = (k, gain, [max, rate] = BUCKET[k]) => { if (!(gain > 0)) return true; const v = has(k, max, rate); if (gain > v) return false; out[k] = [Math.round((v - gain) * 1000) / 1000, now]; return true; };
  const st = (s, k) => N(s.stats?.[k]);

  // ---- stats: first, the economy looks at the Wall record
  const bad = [];
  if (!take("matches", Math.max(st(p, "matches") - st(old, "matches"), st(p, "wins") - st(old, "wins")))) bad.push("matches", "wins");
  for (const k of COUNTS) if (!take(k, st(p, k) - st(old, k))) bad.push(k);
  for (const k of RALLY) { const b = BUCKET.rally; if (!take("r_" + k, st(p, k) - st(old, k), b)) bad.push(k); }
  if (!take("endless", st(p, "endlessBest") - st(old, "endlessBest"))) bad.push("endlessBest");
  if (bad.length) { p.stats = { ...p.stats }; for (const k of bad) p.stats[k] = st(old, k); why.push("stats: " + [...new Set(bad)].join(", ")); }
  if (st(p, "wins") > st(p, "matches")) { p.stats = { ...p.stats, matches: st(p, "wins") }; why.push("more wins than matches"); }

  // ---- race records
  for (const [k, r] of Object.entries(p.races || {})) {
    const m = /^(\d):(\d)$/.exec(k), P = m && PACE[m[1]], top = m && TOP[m[2]]; if (!P || !top || !r || typeof r !== "object") continue;
    [["lap", P[0]], ["rally", P[1]]].forEach(([f, s]) => { if (r[f] === undefined || N(r[f]) >= s * FAST * 34 / top) return; const o = old.races?.[k]?.[f]; if (o !== undefined && N(o) >= s * FAST * 34 / top) r[f] = o; else delete r[f]; why.push(`race ${k} ${f}`); });
  }

  // ---- pass + tokens. The same pass can't lose its claimed list (claiming twice)
  let passBad = "";
  const a = p.pass || {}, b = old.pass || {}, same = !!b.season && a.season === b.season, redo = Math.max(0, N(a.redo) - (same ? N(b.redo) : 0)), grew = (from, to) => Math.max(0, N(to) - N(from));
  if ((old.xpCurve || 0) >= 2 || !old.pass) {   // (older saves are converted to new tier costs once)
    let xp = redo ? N(a.xp) : grew(same ? b.xp : 0, a.xp);
    for (const [th, A] of Object.entries(p.arc || {})) { const o = old.arc?.[th]; xp += grew(Math.max(N(o?.xp), o ? 0 : N(old.arcSave?.[th]?.xp), o || same ? 0 : N(b.xp)), A?.xp) * (o ? 0.5 : 1); }   // a reactivated pass earns the same XP again: counted half
    if (!take("xp", xp)) passBad = "pass XP";
  }
  if (!take("redo", redo + Object.entries(p.arc || {}).reduce((n, [th, A]) => n + grew(old.arc?.[th]?.redo, A?.redo), 0))) passBad ||= "pass redo";
  if (!take("tok", N(p.event?.tok) - N(old.event?.tok))) passBad ||= "event tokens";
  if (same && !redo && !passBad) {
    for (const k of ["claimed", "claimedGold"]) if (Array.isArray(b[k])) { const have = new Set(Array.isArray(a[k]) ? a[k] : []), gone = b[k].filter((t) => !have.has(t)); if (gone.length) { a[k] = [...have, ...gone]; why.push("claimed pass tiers"); } }
    if (N(a.bonus) < N(b.bonus)) { a.bonus = b.bonus; why.push("claimed pass tiers"); }
  }
  if (passBad) { put(p, old, ["pass", "arc", "arcSave", "arcOn", "event"]); why.push(passBad); }

  // ---- economy: all of it goes back together, or what was bought with made-up Yen would stay
  let ecoBad = "";
  const wb = Math.max(st(p, "wallBest"), st(old, "wallBest")), cap = 50000 + 0.84 * wb * wb / 225;   // the biggest single payout: a Wall run with an R5 Penny Pincher
  const used = Math.max(0, N(p.spinCount) - N(old.spinCount));
  if (!take("worth", worth(p) - worth(old) - 0.6 * used, [cap, cap])) ecoBad = "Spins / Yen / Scrolls";   // 0.6: Yen back from duplicates
  if (!take("copies", copies(p) - copies(old) - used)) ecoBad ||= "racket copies";
  const boss = own(p, BOSS_RK, BOSS_SK), bossWas = own(old, BOSS_RK, BOSS_SK);
  if (boss > bossWas && boss > 2 * st(p, "bossWins") + 8) ecoBad ||= "boss rewards without the wins";
  if (!take("gear", boss - bossWas + own(p, PASS_RK, PASS_SK) - own(old, PASS_RK, PASS_SK) + keys(p.stands).length - keys(old.stands).length)) ecoBad ||= "boss / pass items";
  if (!take("cos", cosN(p) - cosN(old))) ecoBad ||= "titles / trails";
  if (ecoBad || passBad) {
    put(p, old, ["yen", "spins", "dspins", "lucky", "scrolls", "spinCount", "pity", "inv", "ranks", "skills", "stands", "cos", "shards", "bossClaimed"]);
    p.inv ||= { practice: 1 }; for (const k of ["yen", "spins"]) p[k] = N(p[k]);
    if (!(p.inv[p.equipped] > 0)) p.equipped = Object.keys(p.inv).find((k) => p.inv[k] > 0) || "practice";
    if (p.skill && !p.skills?.[p.skill]) p.skill = "";
    if (p.stand && !p.stands?.[p.stand]) p.stand = "";
    if (ecoBad) why.push(ecoBad);
  } else if (N(p.pity) > N(old.pity) + used + 1) { p.pity = N(old.pity); why.push("pity"); }   // every summon adds at most 1
  return { why: [...new Set(why)], bk: out };
}
