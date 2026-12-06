// Endless (owner's ask): a match that never ends (you leave with the Menu key and get the result screen). Unlike The Wall, points
// are scored normally. The bot adapts to how you play, so the match drifts toward even:
//   - strength: after every point it steps up when you win and down when it wins (brain level + stat multiplier), so the
//     longer you play the closer the score gets to 50/50
//   - playstyle: it watches your shots (smashes, net drops, deep clears, which side you aim at) and answers them: better smash
//     defence, a faster read on drops, standing deeper, leaning toward the side you favour
import { tierFor } from "./bot.js";
import { COURT } from "./shuttle.js";

const STEP = 0.05;   // brain level change per point
export class EndlessAdapter {
  constructor(match) {
    this.m = match; this.k = 1;
    this.seen = { shots: 0, smash: 0, drop: 0, deep: 0, left: 0 };
  }
  bots() { return this.m.players.filter((q) => q.kind === "bot" && q.team !== (this.m.local?.team ?? 0)); }
  // a hit by the local player: remember what kind of shot it was (applyHit, after the landing is predicted)
  onHit(h, landing) {
    const L = this.m.local; if (!L || h.by !== L.id || h.kind === "serve" || !landing) return;
    const S = this.seen; S.shots++;
    if (h.kind === "smash") S.smash++;
    const depth = Math.abs(landing.x);
    if (depth < 2.5) S.drop++; else if (depth > COURT.halfL - 2.2) S.deep++;
    if (landing.z > 0) S.left++;
  }
  // after every point: step the bot toward an even match, then re-fit it to your style
  onPoint(team) {
    const me = this.m.local?.team ?? 0, won = team === me;
    for (const q of this.bots()) {
      const B = this.m.brains.get(q); if (!B) continue;
      // owner (2026-12-06): "doesn't adapt that well, rn its 15-3". Steps now grow with the score gap, and the stats
      // (move / reach / shot) climb from a 3-point lead on, not only once the brain is maxed
      const sc = this.m.score || [0, 0], lead = (sc[me] || 0) - (sc[1 - me] || 0), gap = Math.max(0, won ? lead : -lead);
      const lv = Math.max(0.2, Math.min(1, B.level + (won ? 1 : -1) * (STEP + 0.015 * gap)));
      const kStep = gap >= 3 ? 0.025 + 0.006 * gap : (lv >= 1 || lv <= 0.2) ? 0.02 : 0.008;
      this.k = Math.max(0.8, Math.min(1.7, this.k + (won ? kStep : -kStep)));
      B.level = lv; const T = { ...tierFor(lv) }; B.react = T.react[0] - T.react[1] * lv; B.speedMul = Math.min(1, 0.72 + 0.4 * lv);
      B.smashChance = T.smash ?? Math.min(0.92, lv * 1.05); B.dashes = lv >= 0.3;
      const S = this.seen, n = Math.max(1, S.shots), r = (x) => x / n;
      if (S.shots >= 6) {
        if (r(S.smash) > 0.25) T.smashD = [0.4, Math.min(0.9, 0.4 + r(S.smash))];                       // you smash a lot: it reads smashes
        if (r(S.drop) > 0.2) { T.net = Math.min(1, (T.net || 0) + r(S.drop)); T.netMiss = Math.max(0.02, (T.netMiss ?? 0.3) * 0.5); }   // you drop a lot: it covers the net
        B.homeX = r(S.deep) > 0.3 ? 0.9 : r(S.drop) > 0.3 ? -0.9 : 0;                                    // stands deeper / closer
        B.homeZ = (r(S.left) - 0.5) * 2.4;                                                                // leans to your favourite side
      }
      B.tier = T;
      const k = this.k; q.mul = { ...(q.mul || {}), move: Math.min(k, 1.5), reach: Math.min(k, 1.4), shot: Math.min(k, 1.35), dashCd: 1 / Math.min(k, 1.5) }; q.refreshD();
    }
  }
}
