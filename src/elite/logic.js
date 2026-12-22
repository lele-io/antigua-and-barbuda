// Elite Four pure rules (no DOM, no three.js): the season state S.elite, the run (lives / Revive / items / picks), seeded item
// draws, rewards once per season, the Hall of Fame and the mirrored-controls window. Tested by `node --test tools/gym-test.mjs`.
import { E4, E4_RULES, ITEMS, OFFER_N, START_LIVES, E4_RW, E4_CLEAR, FAME_MAX } from "./config.js";
import { makeRng, hashSeed, eliteOpen, schedule } from "../gym/logic.js";

// ---------------------------------------------------------------- season state (profile.sim.elite, reset with the pass: weekKey)
export const freshElite = (week) => ({ week, best: 0, got: [], champ: false, clears: 0, run: null, fame: [] });
// the door: all eight gym badges of this season (gym logic.eliteOpen)
export const doorOpen = (gymS) => !!gymS && eliteOpen(gymS);
export const member = (i) => E4[i] || null;

// ---------------------------------------------------------------- the run
// run = { at: fight index 0..4, lives, revive: holding a Revive, revUsed, items: next-fight item ids, picks: every pick of the run,
//         round: replay round (0 = the normal run, gym/replay.js), seed: item draws, offer: [3 ids] while a pick is waiting (null = none), losses }
export function startRun(E, seed, round = 0) {
  E.run = { at: 0, round, lives: START_LIVES, revive: false, revUsed: false, items: [], picks: [], seed: seed >>> 0, offer: null, losses: 0 };
  return E.run;
}
// the k-th pick's 3 cards: weighted, no repeats, seeded by (run seed, k). Revive is left out while you hold one or used it.
export function drawItems(seed, k, run = null) {
  const rnd = makeRng(hashSeed(seed, "items", k));
  let pool = Object.entries(ITEMS).filter(([id]) => !(id === "revive" && run && (run.revive || run.revUsed)));
  const out = [];
  while (out.length < OFFER_N && pool.length) {
    const tot = pool.reduce((a, [, I]) => a + I.w, 0); let r = rnd() * tot, j = 0;
    for (; j < pool.length - 1; j++) { r -= pool[j][1].w; if (r < 0) break; }
    out.push(pool[j][0]); pool = pool.filter((_, x) => x !== j);
  }
  return out;
}
// take one of the offered cards: life items work at once, the others wait for the next fight (run.items)
export function pickItem(run, id) {
  if (!run || !run.offer || !run.offer.includes(id) || !ITEMS[id]) return false;
  const I = ITEMS[id];
  if (I.life) run.lives += I.life;
  if (I.revive) run.revive = true;
  if (I.next) run.items.push(id);
  run.picks.push(id); run.offer = null;
  return true;
}
// what the next fight gets from the run's items: start score + the player's stat multipliers (applyCfgMods myMul / startScore)
export function fightMods(run) {
  const out = { start: 0, mul: null };
  for (const id of run?.items || []) {
    const N = ITEMS[id]?.next; if (!N) continue;
    if (N.start) out.start += N.start;
    if (N.mul) { out.mul ||= {}; for (const [k, v] of Object.entries(N.mul)) out.mul[k] = (out.mul[k] || 1) * v; }
  }
  return out;
}
// a finished fight of the run (fight index i): returns what happened. Rewards pay once per season per member (E.got); the clear
// bonus once per season (E.champ). Items are used up by the fight either way ("only the next fight").
export function recordFight(E, i, won, date = Date.now()) {
  const run = E.run, out = { stale: true, won, rw: null, clear: null, champion: false, pick: false, retry: false, revived: false, over: false };
  if (!run || run.at !== i) return out;
  out.stale = false; run.items = [];
  if (won) {
    E.best = Math.max(E.best, i + 1);
    if (!E.got.includes(i)) { E.got.push(i); out.rw = E4_RW[i]; }
    run.at++;
    if (run.at >= E4.length) {
      out.champion = true; E.clears++;
      if (!E.champ) { E.champ = true; out.clear = E4_CLEAR; }
      E.fame.unshift({ at: date, picks: run.picks.slice(), lives: run.lives, losses: run.losses, revUsed: run.revUsed, ...(run.round ? { round: run.round } : {}) });
      if (run.round) { E.re = Math.max(E.re || 0, run.round); out.round = run.round; }
      E.fame.length = Math.min(E.fame.length, FAME_MAX);
      E.run = null;
    } else { run.offer = drawItems(run.seed, run.picks.length, run); out.pick = true; }
    return out;
  }
  run.losses++;
  if (run.lives > 1) { run.lives--; out.retry = true; }
  else if (run.revive && !run.revUsed) { run.revive = false; run.revUsed = true; out.revived = true; out.retry = true; }
  else { E.run = null; out.over = true; }
  return out;
}
export const abandonRun = (E) => { E.run = null; };
// every member paid + the clear bonus taken = the event is complete for the season
export const doneAll = (E) => E4.every((_, i) => E.got.includes(i)) && !!E.champ;

// ---------------------------------------------------------------- Will: mirrored controls
// the waves of a mirror rule over `dur` s of rally time (same schedule as every gym hazard), and the phase at rally time t:
// 0 = normal, 1 = telegraph (tint + chime, controls still normal), 2 = swapped
export const mirrorWaves = (seed, R = E4_RULES.e4_will, dur = 300) => schedule(seed, R, dur);
export function mirrorPhase(t, waves, R = E4_RULES.e4_will) {
  for (const w of waves) {
    if (t < w) return 0;
    if (t < w + R.warn) return 1;
    if (t < w + R.warn + R.dur) return 2;
  }
  return 0;
}
// a move vector mirrored left / right: across the camera's forward axis (yaw) for a human, across the court's long axis for a bot
export function mirrorMove(mx, mz, yaw = null) {
  if (yaw == null) return [mx, -mz];
  const fx = Math.cos(yaw), fz = Math.sin(yaw), d = mx * fx + mz * fz;
  return [2 * d * fx - mx, 2 * d * fz - mz];
}

// ---------------------------------------------------------------- Lance: two techniques that alternate (Player opts `omni`)
// the technique after `used` (match.useSkill): any other one of the list, picked with r in [0, 1) (match.js: Math.random). With
// exactly two techniques there is only one other, so it alternates no matter what r is (replays: event "aw" carries the skill too).
export function omniNext(list, used, r) {
  const next = list.filter((id) => id !== used);
  return next[Math.floor(r * next.length)] || used;
}
