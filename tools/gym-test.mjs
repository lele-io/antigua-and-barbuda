// Gym Challenge rules: node --test tools/gym-test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { GYMS, RULES, GYM_RW, GYM_ALL, GYM_DEBUFF } from "../src/gym/config.js";
import { freshGym, gymOpen, recordWin, eliteOpen, badges, doneAll, schedule, spotFor, psychicShift, ghostHidden, ghostFade, awkGain, LEADER_AWK, avoid, inZone, makeRng } from "../src/gym/logic.js";
import { solveShot, solveJuke, simulate, COURT } from "../src/shuttle.js";

test("eight gyms in the designed order, each with a rule, a reward and rising difficulty", () => {
  assert.deepEqual(GYMS.map((g) => g.type), ["Water", "Electric", "Psychic", "Rock", "Ghost", "Ice", "Fire", "Dragon"]);
  assert.deepEqual(GYMS.map((g) => g.n), [1, 2, 3, 4, 5, 6, 7, 8]);
  for (const g of GYMS) { assert.ok(RULES[g.id], g.id + " rule"); assert.ok(g.arena.startsWith("gym_")); assert.ok(g.rule.length > 20); assert.ok(g.model.startsWith("gym_")); }
  assert.equal(GYM_RW.length, GYMS.length);
  for (let i = 1; i < GYMS.length; i++) assert.ok(GYMS[i].level >= GYMS[i - 1].level, "level never drops");
  assert.ok(GYMS[0].level >= 0.35 && GYMS[0].level < 0.7, "gym 1 = Hard (owner 2026-12-20: hard, but the first leaders easier than the later ones)");
  assert.ok(GYMS[4].level === 1, "gyms 5-8 = Nightmare");
  assert.ok(GYMS[5].level === 1 && GYMS[6].level === 1 && GYMS[7].level === 1, "gyms 6-8 = Nightmare");
  assert.ok(GYMS[5].k <= GYMS[6].k && GYMS[6].k <= GYMS[7].k, "Nightmare gyms: stat boost climbs (tuned by win-rate sims, DECISIONS.md)");
  for (const r of GYM_RW) assert.ok(r.tok > 0);
  for (const d of Object.values(GYM_DEBUFF)) assert.ok(d.name && d.dur > 0 && d.m);
});

test("unlock rule: only the next gym opens; a later gym can't be fought out of order", () => {
  const S = freshGym("S1");
  assert.ok(gymOpen(S, 0)); assert.ok(!gymOpen(S, 1)); assert.ok(!gymOpen(S, 7));
  const r = recordWin(S, 3); assert.ok(r.locked); assert.equal(S.best, 0); assert.equal(S.got.length, 0);
  assert.ok(recordWin(S, 0).badge); assert.ok(gymOpen(S, 1)); assert.ok(!gymOpen(S, 2));
  assert.equal(badges(S), 1); assert.ok(!eliteOpen(S));
});

test("rewards pay once per season; replays of a beaten gym pay nothing; 8 badges open the Elite Four", () => {
  const S = freshGym("S1"); let paid = 0, all = 0;
  for (let i = 0; i < GYMS.length; i++) { const r = recordWin(S, i); assert.ok(r.badge); assert.deepEqual(r.rw, GYM_RW[i]); paid++; if (r.all) all++; }
  for (let i = 0; i < GYMS.length; i++) { const r = recordWin(S, i); assert.equal(r.rw, null); assert.ok(!r.badge); assert.equal(r.all, null); }
  assert.equal(paid, 8); assert.equal(all, 1); assert.ok(eliteOpen(S)); assert.ok(doneAll(S)); assert.deepEqual(GYM_ALL, { lucky: 3, tok: 150 });
  const T = freshGym("S2"); assert.equal(T.best, 0); assert.ok(!eliteOpen(T), "a new season starts over");
});

test("hazard schedule is deterministic per seed and differs between seeds", () => {
  for (const id of ["electric", "rock", "ice", "fire"]) {
    const a = schedule(1234, id), b = schedule(1234, id), c = schedule(99, id);
    assert.deepEqual(a, b); assert.notDeepEqual(a, c);
    const R = RULES[id];
    for (let i = 1; i < a.length; i++) { const d = a[i] - a[i - 1]; assert.ok(d >= R.every[0] - 1e-6 && d <= R.every[1] + 1e-6, `${id} gap ${d}`); }
    for (let n = 0; n < 20; n++) for (const side of [-1, 1]) {
      const t = { x: side * 4, z: 1, vx: 0, vz: 2 };
      const s1 = spotFor(7, n, side, R, t), s2 = spotFor(7, n, side, R, t);
      assert.deepEqual(s1, s2);
      assert.ok(Math.sign(s1[0]) === side, "stays on its half"); assert.ok(Math.abs(s1[0]) <= 8.6 && Math.abs(s1[1]) <= 4.6, "inside the court");
    }
  }
  assert.deepEqual(schedule(5, "water"), [], "no waves without `every`");
});

test("every hazard is telegraphed 0.8-1.2 s ahead and hits both halves", () => {
  for (const R of Object.values(RULES)) if (R.warn) assert.ok(R.warn >= 0.8 && R.warn <= 1.2, R.kind);
  const R = RULES.electric, sides = new Set([spotFor(3, 0, -1, R, null)[0] < 0 ? -1 : 1, spotFor(3, 0, 1, R, null)[0] < 0 ? -1 : 1]);
  assert.equal(sides.size, 2);
});

test("Psychic bend keeps every shot inside the court (solver check)", () => {
  const rnd = makeRng(42); let built = 0, out = 0, n = 0;
  for (let i = 0; i < 300; i++) {
    const from = [-(2 + rnd() * 6), 0.8 + rnd() * 2.2, (rnd() - 0.5) * 8], tgt = [1 + rnd() * 7.5, (rnd() - 0.5) * 9];
    const sol = solveShot(from, tgt, 16 + rnd() * 12, 0, 0, { clear: 0.3 });
    if (sol.err > 0.6 || sol.time < 0.45) continue; n++;
    const sh = psychicShift(11, i, sol.land[1]); if (!sh) continue;
    assert.ok(Math.abs(sol.land[1] + sh) <= COURT.halfW - 0.4);
    const j = solveJuke({ p: from, v: sol.v, s: 0, t: 0 }, sol.time, sh, RULES.psychic.late); if (!j) continue;
    built++; const r = simulate({ p: from, v: sol.v, s: 0, t: 0, j, jt: 0 });
    if (Math.abs(r.land[1]) > COURT.halfW || Math.abs(r.land[0]) > COURT.halfL) out++;
  }
  assert.equal(out, 0); assert.ok(built > n * 0.5, `built ${built}/${n}`);
});

test("ghost window, dragon awakening gain, bot avoidance", () => {
  assert.ok(!ghostHidden(0.1)); assert.ok(ghostHidden(0.5)); assert.ok(!ghostHidden(0.9));
  assert.equal(ghostFade(0.5), 1); assert.equal(ghostFade(0.05), 0);
  const D = RULES.dragon; assert.equal(awkGain(D, 0), LEADER_AWK); assert.equal(awkGain(D, 1), LEADER_AWK * D.awkK); assert.equal(awkGain(D, D.times), 0); assert.equal(awkGain(RULES.water, 1), LEADER_AWK);
  const zones = [{ x: 3, z: 0, r: 1.3 }], [x, z] = avoid(3.2, 0.1, zones, 0.5);
  assert.ok(!inZone(x, z, zones, 0.49));
});
