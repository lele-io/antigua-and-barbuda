// Replay rounds (owner 2026-12-21): once you are this season's Champion (eight badges + the Elite Four), the Gym Challenge and the
// Elite Four can be played again in rounds. Every cleared round opens the next one and the leaders get stronger each time, with
// no limit (owner). Pure rules, no DOM (tested by tools/gym-test.mjs). Round 0 = the normal event, untouched.
// Replays pay no season rewards. State: S.gym.re = { n: current round, at: leaders beaten in it }, S.elite.re = Elite Four rounds
// cleared (a run carries its round in run.round). Both start over with the pass season.
import { GYMS } from "./config.js";

// per round: move / reach / shot go up by a flat step, forever, techniques recharge faster, the bot tier climbs to
// Nightmare, and the free points go away (smashes that beat the leader, misread net drops). read = reaction to every incoming shot, serves and swerves too (match.js: readK / missK on the bot's own tier)
export const REPLAY = { move: 0.07, reach: 0.05, shot: 0.06, cd: 0.12, level: 0.2, miss: 0.6, react: 0.85, read: 0.88, yen: 0.25,
  power: 0.05, tech: 0.05, techMax: 0.95,          // offense: harder normal shots, technique on more of your shots (normally half)
  techFrom: 3, techUp: 0.1, techCap: 2 };          // from round 3 their techniques' own numbers grow, up to techCap (reached in round 12)
// how much stronger a leader's technique is: 1 = normal. Buffs, shot bonuses and awakenings use it as a power (x1.2 -> x1.44 at 2) and last
// that much longer; debuffs on you get half the growth (foeTechUp), so a freeze never lasts forever
export const techUp = (n) => Math.min(REPLAY.techCap, 1 + REPLAY.techUp * Math.max(0, (n || 0) - REPLAY.techFrom + 1));
export const foeTechUp = (up) => 1 + (up - 1) / 2;
// Yen multiplier of a won replay match (economy.js payoutBase): round 1 x1.25, round 2 x1.5, round 3 x1.75 ... no limit
export const replayYen = (n) => 1 + REPLAY.yen * Math.max(0, n || 0);
// event tokens for a replay fight that moves the round on (once per leader per round): 10, 15, 20 ...
export const replayTok = (n) => 5 + 5 * n;

// ---- the court rule in a replay round: hazards on YOUR side come more often (the leader's side keeps the normal rate, and the leader
// keeps the normal rule: GymRules R0), slicker floor, bigger bends, longer vanishing, more awakenings. Warnings never get shorter.
export const HAZARD = { freq: 0.15, gap: 0.8 };   // +15% waves per round, down to about one every `gap` s
export const hazardK = (R, n) => (R.every && n > 0 ? Math.max(1, Math.min(1 + HAZARD.freq * n, R.every[0] / HAZARD.gap)) : 1);
export function replayRule(R, n) {
  if (!(n > 0)) return R;
  const O = { ...R }, more = (v, add, top) => Math.max(v, Math.min(top, v + add * n)), less = (v, sub, low) => Math.min(v, Math.max(low, v - sub * n));
  if (R.every) { const k = hazardK(R, n); O.every = R.every.map((t) => t / k); }
  for (const m of ["maxRocks", "maxZones", "maxPatches"]) if (R[m]) O[m] = Math.min(R[m] * 2 + 2, R[m] + n);
  if (R.kind === "slick") { O.acc = less(R.acc, 0.6, 4); O.dashK = less(R.dashK, 0.03, 0.5); }
  if (R.shift) O.shift = [more(R.shift[0], 0.1, 2), more(R.shift[1], 0.15, 4)];
  if (R.fade) O.fade = [less(R.fade[0], 0.015, 0.15), more(R.fade[1], 0.015, 0.9)];
  if (R.kind === "awaken") { O.awk0 = more(R.awk0, 0.05, 0.8); O.awkK = more(R.awkK, 0.15, 4); O.times = Math.min(5, R.times + Math.floor(n / 2)); }
  return O;
}
const HAZ_NAME = { electric: "lightning", rock: "boulders", ice: "hailstones", fire: "fires", e4_will: "swaps", e4_koga: "poison", e4_bruno: "boulders" };
// what the round changes about a leader's court rule, for the leader's row
export function hazardText(id, R, n) {
  if (!(n > 0)) return "";
  if (R.every) return `${HAZ_NAME[id] || "hazards"} ${Math.round((hazardK(R, n) - 1) * 100)}% more often`;
  if (R.kind === "slick") return "slipperier floor";
  if (R.shift) return "bigger bends";
  if (R.fade) return "shuttle hidden longer";
  if (R.kind === "awaken") return `awakens up to ${replayRule(R, n).times} times`;
  return "";
}

// base = { level, k, smash? } of a GYMS / E4 entry -> { level, foeMul, foeSmash }
export function replayBoost(n, { level, k, smash }) {
  if (!(n > 0)) return { level, foeMul: { move: k, reach: k, shot: k }, foeSmash: smash };
  const R = REPLAY, up = (s) => k + R[s] * n;
  const D = smash?.smashD || [0.2, 0.9], miss = smash?.smashMiss ?? 0.2, q = R.miss ** n;
  return { level: Math.min(1, level + R.level * n), foeMul: { move: up("move"), reach: up("reach"), shot: up("shot"), cd: 1 / (1 + R.cd * n) },
    foeSmash: { smashD: [D[0] * R.react ** n, 1 - (1 - D[1]) * q], smashMiss: miss * q, missK: q, readK: R.read ** n,
      atk: { smashK: q, power: R.power * n, tech: Math.min(R.techMax, 0.5 + R.tech * n), errK: q }, techUp: techUp(n) } };
}

export const replayOpen = (E) => !!E?.champ;   // the Champion title needs all eight badges, so this means both events are done
// ---- Gym Challenge: eight leaders in order, then the next round
export const gymRound = (S) => S.re || { n: 1, at: 0 };
export const gymReplayOpen = (S, i) => i >= 0 && i <= gymRound(S).at && i < GYMS.length;
// a won replay fight; stale = not the leader this round was waiting for (an "Again" on one already beaten)
export function recordGymReplay(S, n, i) {
  const r = { ...gymRound(S) };
  if (n !== r.n || i !== r.at) return { stale: true, cleared: false };
  r.at++;
  const cleared = r.at >= GYMS.length;
  if (cleared) { r.n++; r.at = 0; }
  S.re = r;
  return { stale: false, cleared };
}
// first time this Elite Four fight is won in this round (its tokens are paid once, however often the run is restarted)
export function firstElite(E, n, at) {
  const t = E.tk && E.tk.n === n ? E.tk.at : -1;
  if (at <= t) return false;
  E.tk = { n, at }; return true;
}
// ---- Elite Four: a whole run is one round
export const eliteRound = (E) => (E.re || 0) + 1;
