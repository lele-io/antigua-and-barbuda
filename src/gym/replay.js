// Replay rounds (owner 2026-12-21): once you are this season's Champion (eight badges + the Elite Four), the Gym Challenge and the
// Elite Four can be played again in rounds. Every cleared round opens the next one and the leaders get stronger each time, with
// no limit (owner). Pure rules, no DOM (tested by tools/gym-test.mjs). Round 0 = the normal event, untouched.
// Replays pay no season rewards. State: S.gym.re = { n: current round, at: leaders beaten in it }, S.elite.re = Elite Four rounds
// cleared (a run carries its round in run.round). Both start over with the pass season.
import { GYMS } from "./config.js";

// per round: move / reach / shot go up by a flat step, forever, techniques recharge faster, the bot tier climbs to
// Nightmare, and the free points go away (smashes that beat the leader, misread net drops). read = reaction to every incoming shot, serves and swerves too (match.js: readK / missK on the bot's own tier)
export const REPLAY = { move: 0.07, reach: 0.05, shot: 0.04, cd: 0.12, level: 0.2, miss: 0.6, react: 0.85, read: 0.88, yen: 0.5 };
// Yen multiplier of a won replay match (economy.js payoutBase): round 1 x1.5, round 2 x2, round 3 x2.5 ... no limit
export const replayYen = (n) => 1 + REPLAY.yen * Math.max(0, n || 0);
// base = { level, k, smash? } of a GYMS / E4 entry -> { level, foeMul, foeSmash }
export function replayBoost(n, { level, k, smash }) {
  if (!(n > 0)) return { level, foeMul: { move: k, reach: k, shot: k }, foeSmash: smash };
  const R = REPLAY, up = (s) => k + R[s] * n;
  const D = smash?.smashD || [0.2, 0.9], miss = smash?.smashMiss ?? 0.2, q = R.miss ** n;
  return { level: Math.min(1, level + R.level * n), foeMul: { move: up("move"), reach: up("reach"), shot: up("shot"), cd: 1 / (1 + R.cd * n) },
    foeSmash: { smashD: [D[0] * R.react ** n, 1 - (1 - D[1]) * q], smashMiss: miss * q, missK: q, readK: R.read ** n } };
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
// ---- Elite Four: a whole run is one round
export const eliteRound = (E) => (E.re || 0) + 1;
