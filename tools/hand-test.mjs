// relay/hand.js: made-up saves are put back in range, normal ones stay untouched
import assert from "node:assert";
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
assert.deepEqual(handPub({ w: 99, m: 99, rk: "wood" }, { stats: { wins: 3, matches: 5 } }), { w: 3, m: 5, rk: "wood", rr: 0 });
console.log("ok");
