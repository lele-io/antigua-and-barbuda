// relay/hand.js: made-up saves are put back in range, normal ones stay untouched
import assert from "node:assert";
import fs from "node:fs";
import { fixGrowth } from "../relay/growth.js";
import { BOSS_RK, BOSS_SK, PASS_RK, PASS_SK } from "../relay/gear.js";
import { text as gearText } from "./gear-list.mjs";
import { fixSave, fixRecord, handPub, handFromLog, pullLimit } from "../relay/hand.js";
const none = handFromLog([], "bob"), save = (o) => ({ inv: { practice: 1 }, ranks: {}, equipped: "practice", yen: 0, spins: 0, dspins: 0, scrolls: 0, spinCount: 0, ...o });
const same = (o, b = none) => { const p = save(o), was = JSON.stringify(p); assert.equal(fixSave(p, b).any, false); assert.equal(JSON.stringify(p), was); };
same({}); same({ spinCount: 260000, spins: 200000, yen: 6e7, scrolls: 5000, inv: { horizon: 3, wood: 90000 } });
same({ inv: { horizon: 1, cupidium: 1 }, ranks: { horizon: 4 } });   // one R5
same({ inv: { barehand: 1 } });
// the real case
const p = save({ spinCount: 1e13, yen: 7e14, inv: { horizon: 72727498, cupidium: 6403515, wood: 4e11 }, ranks: { horizon: 4 }, equipped: "horizon" });
assert.equal(fixSave(p, none).any, true);
assert.deepEqual([p.inv.horizon, p.ranks.horizon, p.inv.cupidium, p.inv.wood, p.yen, p.spinCount], [1, 4, 5, 100, 100000, 0]);
assert.equal(fixSave(p, none).any, false);   // stable: no 409 loop
const held = save({ spins: 1e13 }); fixSave(held, none); assert.equal(held.spins, 0);
// a billion Spins given on dev.html, all used
const given = handFromLog([{ u: "Bob", k: "spins", n: 1e9 }], "bob");
same({ spinCount: 1e9, yen: 8e10, inv: { horizon: 7400, cupidium: 660, barehand: 1 } }, given);
// gift, then removal (log is newest first)
const took = handFromLog([{ u: "bob", rk: ["horizon"], rank: 4, took: true }, { u: "bob", rk: ["horizon"], rank: 4 }], "bob");
const t = save({ inv: { horizon: 1 }, ranks: { horizon: 4 } }); fixSave(t, took); assert.equal(t.inv.horizon, undefined); assert.equal(t.inv.practice, 1);
assert.ok(pullLimit(none, "horizon") < 20 && pullLimit(none, "cupidium") < 5 && pullLimit(none, "barehand") === 1 && pullLimit(given, "horizon") > 7400);
// losses can't disappear
const rec = (w, m, ow, om) => { const p = { stats: { wins: w, matches: m } }; return [fixRecord(p, { stats: { wins: ow, matches: om } }), p.stats.matches]; };
assert.deepEqual(rec(11, 21, 10, 20), [false, 21]); assert.deepEqual(rec(10, 21, 10, 20), [false, 21]); assert.deepEqual(rec(20, 20, 10, 20), [true, 30]);
assert.equal(fixRecord({ stats: { wins: 1, matches: 1 } }, null), false);
{ const c = handPub({ w: 99, m: 99, wl: 9e8, pt: 397, rl0: 1, rk: "wood" }, { stats: { wins: 3, matches: 5, wallBest: 40 }, pass: { xp: 3000 }, races: { "0:1": { lap: 70.5 } } }); assert.deepEqual([c.w, c.m, c.wl, c.pt, c.rl0, c.rl1], [3, 5, 40, 10, 70500, undefined]); }
// ---- growth.js: gains between two saves
const H = 36e5, clone = structuredClone;
const base = () => save({ yen: 5000, spins: 20, spinCount: 400, pity: 5, inv: { practice: 1, wood: 9 }, skills: { rubber: 1 }, equipped: "wood", xpCurve: 2,
  pass: { season: "S1488", xp: 9000, claimed: [1, 2, 3], claimedGold: [], bonus: 0 }, event: { tok: 300 }, arc: {}, arcSave: {}, cos: { titles: { jj_yare: 1 }, trails: {} }, stands: {},
  stats: { matches: 50, wins: 30, smashes: 300, best: 60, wallBest: 200, perfects: 400, swerves: 100, bossWins: 3, nightmareWins: 2 }, races: { "0:1": { lap: 71 } } });
const grow = (fn, bk = {}, old = base()) => { const p = clone(old); fn(p); const g = fixGrowth(p, old, bk, 1e12); return { p, old, ...g }; };
const okG = (fn, old) => assert.deepEqual(grow(fn, {}, old).why, []), noG = (fn, re, chk) => { const g = grow(fn); assert.match(g.why.join("|"), re); chk && assert.ok(chk(g.p, g.old), g.why.join()); assert.deepEqual(fixGrowth(clone(g.p), g.p, g.bk, 1e12).why, []); };
// real play
okG(() => {});
okG((p) => { p.stats.matches++; p.stats.wins++; p.stats.smashes += 12; p.yen += 9000; p.pass.xp += 2600; });
okG((p) => { p.stats.wallBest = p.stats.best = 8346; p.stats.perfects += 8000; p.yen += 58.9e6; p.pass.xp += 5000; });   // the longest Wall run so far, Penny Pincher R5
okG((p) => { p.spins += 100; p.yen -= 100; p.spins -= 110; p.spinCount += 110; p.yen += 9000; p.inv.wood += 60; p.inv.storm = 50; p.pity = 20; });
okG((p) => { p.yen = 0; p.scrolls += 8; });
okG((p) => { p.pass.claimed = Array.from({ length: 100 }, (_, i) => i + 1); p.pass.claimedGold = [...p.pass.claimed]; p.event.tok += 2000; p.yen += 2e5; p.spins += 300; p.scrolls += 80; for (const k of PASS_RK.slice(0, 27)) p.inv[k] = 1; for (const k of PASS_SK.slice(0, 18)) p.skills[k] = 1; for (let i = 0; i < 50; i++) p.cos.trails["t" + i] = 1; });   // a whole pass at once
okG((p) => { p.arcSave.poke = { xp: 9000 }; p.pass = { season: "S1489", xp: 800, claimed: [], claimedGold: [], bonus: 0 }; });   // new season
okG((p) => { p.event.tok = 0; p.pass.redo = 1; p.pass.xp = 0; p.pass.claimed = []; }, { ...base(), event: { tok: 1000 } });
okG((p) => { p.inv.gavel = 1; p.skills.verdict = 1; p.stats.bossWins++; p.stats.matches++; p.stats.wins++; });
okG((p) => { p.races["0:1"].lap = 67.3; p.races["8:1"] = { rally: 44.6 }; });
{ let p = base(), bk = {}, t = 1e12; for (let i = 0; i < 3000; i++) { const old = p; p = clone(p); p.stats.matches++; p.stats.wins++; p.stats.nightmareWins++; p.stats.bossWins++; p.stats.smashes += 25; p.stats.perfects += 60; p.yen += 20000; p.pass.xp += 700; const g = fixGrowth(p, old, bk, t += 90e3); assert.deepEqual(g.why, [], "match " + i); bk = g.bk; } }   // 75 h of wins in a row
// typed numbers
noG((p) => { p.spins = 1e6; }, /Spins/, (p, o) => p.spins === o.spins);
noG((p) => { p.yen = 2e8; }, /Spins/, (p, o) => p.yen === o.yen);
noG((p) => { p.spinCount += 9e5; p.inv.storm = 5e4; }, /Spins/, (p) => !p.inv.storm);
noG((p) => { for (let i = 0; i < 40; i++) { p.inv["r" + i] = 1; p.ranks["r" + i] = 4; } }, /copies/, (p) => !p.inv.r1);
noG((p) => { for (const k of BOSS_RK) p.inv[k] = 1; for (const k of BOSS_SK) p.skills[k] = 1; }, /boss/, (p) => !p.inv.gavel && p.skills.rubber);
noG((p) => { for (const k of PASS_RK) p.inv[k] = 1; for (const k of PASS_SK) p.skills[k] = 1; p.equipped = "pk_arceus"; }, /items/, (p) => p.equipped in p.inv);
noG((p) => { p.pass.xp = 3e5; p.spins += 500; }, /pass XP/, (p, o) => p.pass.xp === 9000 && p.spins === o.spins);
noG((p) => { p.event.tok = 1e6; }, /tokens/, (p) => p.event.tok === 300);
noG((p) => { p.pass.claimed = []; }, /claimed/, (p) => p.pass.claimed.length === 3);
noG((p) => { p.stats.matches = p.stats.wins = 831; }, /stats/, (p) => p.stats.matches === 50);
noG((p) => { p.stats.wallBest = 1e6; p.stats.perfects = 1e6; p.stats.smashes++; }, /wallBest/, (p) => p.stats.wallBest === 200 && p.stats.smashes === 301);
noG((p) => { p.stats.wins = 60; }, /more wins/);
noG((p) => { p.races["0:1"].lap = 5; p.races["1:1"] = { lap: 0.01 }; }, /race/, (p) => p.races["0:1"].lap === 71 && !p.races["1:1"].lap);
noG((p) => { p.pity = 39; }, /pity/, (p) => p.pity === 5);
{ const p = save({ spins: 1e6, stats: { matches: 9999, wins: 9999 } }); assert.ok(fixGrowth(p, null, {}).why.length === 2 && p.spins === 0 && p.inv.practice); }   // a new account
{ let p = base(), bk = {}, n = 0; for (let i = 0; i < 100; i++) { const old = p; p = clone(p); p.yen += 2e6; const g = fixGrowth(p, old, bk, 1e12 + i * 8000); bk = g.bk; if (g.why.length) n++; } assert.ok(n > 80, "small steps " + n); }   // many small steps don't get around it
assert.equal(gearText.replaceAll("\r", ""), fs.readFileSync(new URL("../relay/gear.js", import.meta.url), "utf8").replaceAll("\r", ""), "relay/gear.js is out of date: node tools/gear-list.mjs");
console.log("ok");
