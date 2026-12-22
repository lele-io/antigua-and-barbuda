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
  assert.equal(paid, 8); assert.equal(all, 1); assert.ok(eliteOpen(S)); assert.ok(doneAll(S)); assert.deepEqual(GYM_ALL, { spins: 15, tok: 150 });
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

// ================================================================ Elite Four (src/elite)
import { E4, E4_BY, E4_RULES, E4_DEBUFF, ITEMS, E4_RW, E4_CLEAR, START_LIVES } from "../src/elite/config.js";
import { freshElite, doorOpen, startRun, drawItems, pickItem, fightMods, recordFight, doneAll as e4Done, mirrorWaves, mirrorPhase, mirrorMove, omniNext } from "../src/elite/logic.js";

const winRun = (E, upTo = E4.length, pick = (o) => o.find((id) => ITEMS[id].next)) => { for (let i = 0; i < upTo; i++) { const r = recordFight(E, i, true); if (r.pick) assert.ok(pickItem(E.run, pick(E.run.offer))); } };

test("elite: the door needs all 8 badges; five fights in order Will → Lance", () => {
  const G = freshGym("S1"); assert.ok(!doorOpen(G));
  for (let i = 0; i < 7; i++) recordWin(G, i); assert.ok(!doorOpen(G), "7 badges: still shut");
  recordWin(G, 7); assert.ok(doorOpen(G), "8 badges open it");
  assert.deepEqual(E4.map((e) => e.leader), ["Will", "Koga", "Bruno", "Karen", "Lance"]);
  for (const e of E4) { assert.ok(E4_RULES[e.id]); assert.equal(e.level, 1, "every member is Nightmare"); assert.equal(e.pts, 11); assert.ok(e.arena.startsWith("gym_e4_")); assert.ok(e.model.startsWith("e4_")); assert.equal(E4_BY[e.id].elite, true); }
  // k is tuned per room by sims (the rules weigh very differently: DECISIONS.md), so only a sane band is checked here
  for (const e of E4) assert.ok(e.k >= 0.75 && e.k <= 1.1 + 1e-9, "foeMul in 0.75..1.1");
  const E = freshElite("S1"); startRun(E, 5);
  assert.ok(recordFight(E, 2, true).stale, "can't record a fight out of order"); assert.equal(E.best, 0);
  assert.equal(E.run.at, 0); recordFight(E, 0, true); assert.equal(E.run.at, 1); assert.equal(E.run.offer.length, 3);
});

test("elite: one life; a loss ends the run and the next run restarts at Will, items gone", () => {
  const E = freshElite("S1"); startRun(E, 9); assert.equal(E.run.lives, START_LIVES);
  winRun(E, 2); assert.equal(E.run.at, 2);
  const r = recordFight(E, 2, false); assert.ok(r.over); assert.equal(E.run, null);
  startRun(E, 10); assert.equal(E.run.at, 0); assert.deepEqual(E.run.items, []); assert.deepEqual(E.run.picks, []); assert.equal(E.run.revive, false);
  assert.equal(E.best, 2, "season best stays");
});

test("elite: Revive saves exactly once; Full Restore adds a life", () => {
  const E = freshElite("S1"); startRun(E, 1); recordFight(E, 0, true);
  E.run.offer = ["revive", "potion", "xspeed"]; assert.ok(pickItem(E.run, "revive")); assert.ok(E.run.revive);
  let r = recordFight(E, 1, false); assert.ok(r.revived && r.retry); assert.equal(E.run.at, 1); assert.ok(E.run.revUsed); assert.ok(!E.run.revive);
  for (let k = 0; k < 40; k++) assert.ok(!drawItems(1, k, E.run).includes("revive"), "no second Revive after using one");
  r = recordFight(E, 1, false); assert.ok(r.over, "second loss ends it"); assert.equal(E.run, null);
  const F = freshElite("S1"); startRun(F, 2); recordFight(F, 0, true);
  F.run.offer = ["fullrestore", "potion", "xattack"]; pickItem(F.run, "fullrestore"); assert.equal(F.run.lives, 2);
  r = recordFight(F, 1, false); assert.ok(r.retry && !r.revived); assert.equal(F.run.lives, 1); assert.equal(F.run.at, 1);
  r = recordFight(F, 1, false); assert.ok(r.over);
  assert.ok(!pickItem({ offer: ["potion"], items: [], picks: [], lives: 1 }, "xattack"), "only an offered card can be taken");
});

test("elite: item draws are seeded, weighted, 3 distinct cards", () => {
  assert.deepEqual(drawItems(77, 0), drawItems(77, 0)); assert.deepEqual(drawItems(77, 3), drawItems(77, 3));
  let diff = 0; for (let s = 0; s < 30; s++) if (drawItems(s, 0).join() !== drawItems(s + 1000, 0).join()) diff++; assert.ok(diff > 15, "seeds differ");
  const count = {}; for (let s = 0; s < 4000; s++) { const o = drawItems(s, s % 4); assert.equal(o.length, 3); assert.equal(new Set(o).size, 3); for (const id of o) count[id] = (count[id] || 0) + 1; }
  assert.ok(count.fullrestore < count.revive && count.revive < count.potion, `weights: ${JSON.stringify(count)}`);
  assert.ok(ITEMS.fullrestore.w < ITEMS.potion.w / 2, "Full Restore is rare");
  const E = freshElite("S1"); startRun(E, 31); recordFight(E, 0, true); const a = E.run.offer.slice();
  const E2 = freshElite("S1"); startRun(E2, 31); recordFight(E2, 0, true); assert.deepEqual(E2.run.offer, a, "same run seed, same offer");
});

test("elite: items apply only to the next fight", () => {
  const E = freshElite("S1"); startRun(E, 3); recordFight(E, 0, true);
  E.run.offer = ["potion", "xattack", "xspeed"]; pickItem(E.run, "potion");
  assert.deepEqual(fightMods(E.run), { start: 1, mul: null });
  recordFight(E, 1, true); assert.deepEqual(fightMods(E.run), { start: 0, mul: null }, "used up after the fight");
  E.run.offer = ["potion", "xattack", "xspeed"]; pickItem(E.run, "xattack"); assert.deepEqual(fightMods(E.run).mul, { shot: 1.1 });
  E.run.lives = 2; recordFight(E, 2, false); assert.deepEqual(fightMods(E.run), { start: 0, mul: null }, "a lost fight uses them up too");
  assert.equal(E.run.picks.length, 2, "picks history is kept for the Hall of Fame");
});

test("elite: rewards once per season, champion flag, Hall of Fame, reset on a new weekKey", () => {
  const E = freshElite("S1"); startRun(E, 4); let paid = 0, clear = null;
  for (let i = 0; i < E4.length; i++) { const r = recordFight(E, i, true); if (r.rw) { assert.deepEqual(r.rw, E4_RW[i]); paid++; } if (r.pick) pickItem(E.run, E.run.offer[0]); if (r.clear) clear = r.clear; if (i === 4) assert.ok(r.champion); }
  assert.equal(paid, 5); assert.deepEqual(clear, E4_CLEAR); assert.ok(E.champ); assert.equal(E.clears, 1); assert.equal(E.run, null);
  assert.equal(E.fame.length, 1); assert.equal(E.fame[0].picks.length, 4); assert.ok(e4Done(E));
  assert.equal(E4_CLEAR.title, "e4_champion"); assert.equal(E4_CLEAR.trail, "e4_champion");
  startRun(E, 5); for (let i = 0; i < E4.length; i++) { const r = recordFight(E, i, true); assert.equal(r.rw, null); assert.equal(r.clear, null); if (r.pick) pickItem(E.run, E.run.offer[0]); }
  assert.equal(E.clears, 2); assert.equal(E.fame.length, 2);
  const N = freshElite("S2"); assert.equal(N.best, 0); assert.ok(!N.champ); assert.deepEqual(N.got, []); assert.equal(N.run, null);
  for (const d of Object.values(E4_DEBUFF)) assert.ok(d.name && d.dur > 0 && d.m);
});

test("elite: new hazard schedules are deterministic per seed; telegraphs 0.8-1.2 s", () => {
  for (const id of ["e4_will", "e4_koga", "e4_bruno"]) {
    const R = E4_RULES[id], a = schedule(1234, R), b = schedule(1234, R), c = schedule(99, R);
    assert.deepEqual(a, b); assert.notDeepEqual(a, c); assert.ok(a.length > 10);
    for (let i = 1; i < a.length; i++) { const d = a[i] - a[i - 1]; assert.ok(d >= R.every[0] - 1e-6 && d <= R.every[1] + 1e-6); }
    assert.ok(R.warn >= 0.8 && R.warn <= 1.2, id);
    if (R.r) for (let n = 0; n < 10; n++) { assert.deepEqual(spotFor(7, n, 1, R, null), spotFor(7, n, 1, R, null)); assert.ok(spotFor(7, n, -1, R, null)[0] < 0); }
  }
  assert.ok(E4_RULES.e4_bruno.every[1] < RULES.rock.every[0], "Bruno's boulders come more often than Brock's");
  const K = E4_RULES.e4_karen.fade, M = RULES.ghost.fade; assert.ok(K[1] - K[0] < M[1] - M[0], "Karen's dark window is shorter than Morty's");
  assert.ok(ghostHidden(0.5, E4_RULES.e4_karen) && !ghostHidden(0.34, E4_RULES.e4_karen) && !ghostHidden(0.7, E4_RULES.e4_karen));
  assert.equal(E4_RULES.e4_lance.kind, "awaken"); assert.equal(awkGain(E4_RULES.e4_lance, 2), 0, "Lance awakens twice, then stops");
});

test("elite: mirrored-controls window timing and the mirror itself", () => {
  const R = E4_RULES.e4_will, W = mirrorWaves(42, R), w = W[0];
  assert.deepEqual(W, mirrorWaves(42, R));
  assert.equal(mirrorPhase(w - 0.01, W, R), 0);
  assert.equal(mirrorPhase(w + 0.01, W, R), 1, "telegraph first");
  assert.equal(mirrorPhase(w + R.warn - 0.01, W, R), 1);
  assert.equal(mirrorPhase(w + R.warn + 0.01, W, R), 2, "then swapped");
  assert.equal(mirrorPhase(w + R.warn + R.dur - 0.01, W, R), 2);
  assert.equal(mirrorPhase(w + R.warn + R.dur + 0.01, W, R), 0, "back to normal after dur");
  assert.ok(R.warn >= 0.9 && R.warn <= 1.1 && R.dur === 1, "~1 s ahead, 1 s swap");
  assert.ok(W[1] - W[0] > R.warn + R.dur, "windows never overlap");
  assert.deepEqual(mirrorMove(0.3, 1), [0.3, -1], "bot: left / right across the court's long axis");
  const [x, z] = mirrorMove(0, 1, 0); assert.ok(Math.abs(x) < 1e-9 && Math.abs(z + 1) < 1e-9, "human: strafe flips");
  const [x2, z2] = mirrorMove(1, 0, 0); assert.ok(Math.abs(x2 - 1) < 1e-9 && Math.abs(z2) < 1e-9, "forward stays forward");
});

test("elite: Lance alternates two techniques", () => {
  const L = E4[4]; assert.equal(L.omni.length, 2); assert.notEqual(L.omni[0], L.omni[1]); assert.equal(L.skill, L.omni[0]);
  let cur = L.skill; const seen = [];
  for (let k = 0; k < 8; k++) { cur = omniNext(L.omni, cur, Math.random()); seen.push(cur); }
  for (let k = 1; k < seen.length; k++) assert.notEqual(seen[k], seen[k - 1]);
  assert.deepEqual(seen.slice(0, 2), [L.omni[1], L.omni[0]]);
});

import { techUp, foeTechUp, replayYen, replayBoost, replayOpen, gymRound, gymReplayOpen, recordGymReplay, eliteRound } from "../src/gym/replay.js";
import { E4 as RE4 } from "../src/elite/config.js";
import { freshElite as rFresh, startRun as rStart, recordFight as rFight, pickItem as rPick } from "../src/elite/logic.js";
test("replay rounds: round 0 is the normal fight, every later round is stronger in every stat", () => {
  for (const G of [...GYMS, ...RE4]) {
    const z = replayBoost(0, G); assert.equal(z.level, G.level); assert.deepEqual(z.foeMul, { move: G.k, reach: G.k, shot: G.k }); assert.equal(z.foeSmash, G.smash);
    let p = { level: G.level, foeMul: { move: G.k, reach: G.k, shot: G.k, cd: 1 }, foeSmash: { smashMiss: G.smash?.smashMiss ?? 0.2 } };
    for (let n = 1; n <= 60; n++) { const b = replayBoost(n, G);
      for (const s of ["move", "reach", "shot"]) assert.ok(b.foeMul[s] > p.foeMul[s], `${G.leader} ${s} round ${n}`);
      assert.ok(replayYen(n) > replayYen(n - 1) && b.foeSmash.missK < (p.foeSmash.missK ?? 1) && b.foeSmash.readK < (p.foeSmash.readK ?? 1) && b.foeMul.cd < p.foeMul.cd && b.level >= p.level && b.level <= 1 && b.foeSmash.smashMiss < p.foeSmash.smashMiss); p = b; }
  }
});
test("replay rounds: technique numbers grow from round 3 and stop at the cap", () => {
  assert.equal(techUp(0), 1); assert.equal(techUp(2), 1); assert.ok(techUp(3) > 1 && techUp(5) > techUp(4)); assert.equal(techUp(12), 2); assert.equal(techUp(500), 2); assert.equal(foeTechUp(2), 1.5);
});
test("replay rounds: open after the Champion win, in order, pay nothing, each clear opens the next", () => {
  const E = rFresh("S1"), S = freshGym("S1"); assert.ok(!replayOpen(E)); E.champ = true; assert.ok(replayOpen(E));
  for (let n = 1; n <= 3; n++) { assert.equal(gymRound(S).n, n); assert.ok(!gymReplayOpen(S, 1)); assert.ok(recordGymReplay(S, n, 3).stale);
    for (let i = 0; i < 8; i++) { const r = recordGymReplay(S, n, i); assert.ok(!r.stale); assert.equal(r.cleared, i === 7); }
    assert.ok(recordGymReplay(S, n, 7).stale, "a finished round can't count twice"); }
  E.got = [0, 1, 2, 3, 4];
  for (let n = 1; n <= 2; n++) { assert.equal(eliteRound(E), n); rStart(E, 5, n);
    for (let i = 0; i < 5; i++) { const r = rFight(E, i, true); assert.equal(r.rw, null); assert.equal(r.clear, null); if (r.pick) rPick(E.run, E.run.offer[0]); }
    assert.equal(E.fame[0].round, n); }
  rStart(E, 5, 3); rFight(E, 0, false); assert.equal(E.run, null); assert.equal(eliteRound(E), 3, "a lost run keeps the round");
  rStart(E, 5); for (let i = 0; i < 5; i++) { rFight(E, i, true); if (E.run) E.run.offer = null; } assert.equal(eliteRound(E), 3, "a normal run doesn't move the rounds");
});

import { replayRule, hazardK, hazardText, replayTok, firstElite } from "../src/gym/replay.js";
import { E4_RULES as RER } from "../src/elite/config.js";
test("replay rounds: court rules get harder but keep their warnings, tokens grow and pay once", () => {
  for (const [id, R] of Object.entries({ ...RULES, ...RER })) {
    assert.equal(replayRule(R, 0), R); assert.equal(hazardText(id, R, 0), "");
    for (const n of [1, 5, 40]) { const Q = replayRule(R, n); assert.ok(hazardText(id, R, n).length > 5, id); assert.equal(Q.warn, R.warn);
      if (R.every) { assert.ok(Q.every[0] < R.every[0] && Q.every[0] >= 0.79, id); assert.ok(schedule(3, Q).length > schedule(3, R).length); }
      if (R.fade) assert.ok(Q.fade[0] < R.fade[0] && Q.fade[1] <= 0.9); }
  }
  assert.ok(hazardK(RULES.rock, 3) > hazardK(RULES.rock, 2)); assert.deepEqual([1, 2, 3].map(replayTok), [10, 15, 20]);
  const E = {}; assert.ok(firstElite(E, 1, 0)); assert.ok(!firstElite(E, 1, 0)); assert.ok(firstElite(E, 1, 1)); assert.ok(firstElite(E, 2, 0));
});

import { xpAt, tierNo, tierBar, convertXp } from "../src/tiers.js";
test("pass tiers: each costs more than the last, the pass takes more than before, old saves keep their tier", () => {
  for (const n of [50, 100]) {
    assert.equal(xpAt(0, n), 0); assert.equal(xpAt(n, n), 550 * n);
    for (let t = 1; t <= n; t++) { assert.equal(tierNo(xpAt(t, n), n), t); assert.equal(tierNo(xpAt(t, n) - 1, n), t - 1); if (t > 1) assert.ok(xpAt(t, n) - xpAt(t - 1, n) > xpAt(t - 1, n) - xpAt(t - 2, n)); }
    const v1 = (t) => (t <= n ? Math.round(150 * t + (250 * t * t) / n) : 400 * n + 650 * (t - n)), no1 = (xp) => { let t = 0; while (v1(t + 1) <= xp) t++; return t; };
    for (let xp = 0; xp < 400 * (n + 8); xp += 7) for (const [from, tier] of [[0, Math.floor(xp / 400)], [1, no1(xp)]]) {
      const b = tierBar(convertXp(xp, n, from), n); assert.equal(b.tier, tier, `tier kept (from ${from}, ${xp})`); assert.ok(b.into >= 0 && b.into < b.need); }
  }
});

import { shoveSpot } from "../src/gym/logic.js";
test("a falling boulder never shoves a player over the net, out of the arena or into another boulder", () => {
  const need = 1.25, lim = { minX: 0.6, maxX: 11, maxZ: 7 }; let old = 0;
  for (const side of [-1, 1]) for (let i = 0; i < 20000; i++) {
    const r = makeRng(i * 2 + (side > 0)), H = { x: side * (0.9 + r() * 7.7), z: (r() - 0.5) * 9.2 }, a = r() * 6.283, d = r() * need;
    const q = { x: H.x + Math.cos(a) * d, z: H.z + Math.sin(a) * d }; if (q.x * side < 0.4) continue;
    const o = r() < 0.5 ? [{ x: H.x + 1.6, z: H.z, r: 1.23 }] : [];
    if ((H.x + Math.cos(a) * need) * side < 0.4) old++;
    const [x, z] = shoveSpot(q, H, need, side, o, lim);
    assert.ok(x * side >= 0.6 - 1e-9 && x * side <= 11 && Math.abs(z) <= 7, `${x},${z}`); assert.ok(Math.hypot(x - H.x, z - H.z) >= need - 1e-6); assert.ok(!inZone(x, z, o));
  }
  assert.ok(old > 100, "the old straight shove did cross the net (" + old + ")");
});

import { draw } from "../src/clashbag.js";
test("domain clashes: all four kinds before a repeat, never the same twice in a row, order still random", () => {
  const K = ["keys", "mash", "react", "slice"], first = {}; let bag = null, prev = "", block = [];
  for (let i = 0; i < 4000; i++) { let k; [k, bag] = draw(bag, K); assert.notEqual(k, prev); prev = k; block.push(k); if (block.length === 4) { assert.equal(new Set(block).size, 4); first[block[0]] = (first[block[0]] || 0) + 1; block = []; } }
  for (const k of K) assert.ok(first[k] > 180 && first[k] < 320, JSON.stringify(first));
});
