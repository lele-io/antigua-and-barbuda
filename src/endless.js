// Endless (owner's ask): a match that never ends (you leave with the Menu key and get the result screen). Unlike The Wall, points
// are scored normally. The bot adapts to how you play, so the match drifts toward even:
//   - strength: after every point it steps up when you win and down when it wins (brain level + stat multiplier), so the
//     longer you play the closer the score gets to 50/50
//   - playstyle: it watches your shots (smashes, net drops, deep clears, which side you aim at) and answers them: better smash
//     defence, a faster read on drops, standing deeper, leaning toward the side you favour
import * as THREE from "three";
import { tierFor } from "./bot.js";
import { profile, save } from "./save.js";
import { COURT } from "./shuttle.js";

const STEP = 0.05;   // brain level change per point
export class EndlessAdapter {
  constructor(match) {
    this.m = match; this.k = 1; this.wheels = new Set();
    this.seen = { shots: 0, smash: 0, drop: 0, deep: 0, left: 0 };
    // owner: "9-2, the adaptation isn't going that well". It remembers where the last game got to (profile.endless: brain level +
    // stats) and starts most of the way there, so a strong player doesn't get free early points every game
    const E = profile().endless;
    if (E) { this.k = 1 + (E.k - 1) * 0.75; this.startLv = 0.4 + (E.lv - 0.4) * 0.75; this.clashAcc = E.acc || 0; }
  }
  // first frame of the match: put the remembered strength on the bot(s)
  init() { if (this.done) return; this.done = true; if (this.startLv != null) this.apply(this.startLv, false); }
  remember() { const B = this.bots().map((q) => this.m.brains.get(q)).find(Boolean); if (B) { profile().endless = { lv: B.level, k: this.k, acc: this.clashAcc || 0 }; save(); } }
  // domain clash: your points per key prompt (match.tickClash); he keeps the better of the new one and most of the old
  learnAcc(a) { this.clashAcc = Math.max(a, (this.clashAcc || 0) * 0.8); this.remember(); }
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
    this.init();
    const me = this.m.local?.team ?? 0, won = team === me;
    const sc = this.m.score || [0, 0], lead = (sc[me] || 0) - (sc[1 - me] || 0), gap = Math.max(0, won ? lead : -lead);
    const B0 = this.bots().map((q) => this.m.brains.get(q)).find(Boolean); if (!B0) return;
    const lv = Math.max(0.2, Math.min(1, B0.level + (won ? 1 : -1) * (STEP + 0.025 * gap)));
    const kStep = gap >= 2 ? 0.04 + 0.01 * gap : (lv >= 1 || lv <= 0.2) ? 0.03 : 0.01;
    this.k = Math.max(0.8, Math.min(1.9, this.k + (won ? kStep : -kStep)));
    this.apply(lv, true); this.remember();
    if (won) {
      this.adapts = (this.adapts || 0) + 1;   // whole-run count for the Endless result card
      this.adapt(this.adaptText());
      // his domain (awakening "Divine General Mahoraga") is earned: it unlocks after 8 adaptations (one full turn of the wheel,
      // owner's ask), with a full bar the first time
      // owner (2026-12-09): every domain needs 8 NEW adaptations; points won while his domain is up don't count, and the count
      // starts over after each domain (match.awakenGoes re-locks him: noAwaken + nAdapt = 0)
      const wheel = this.bots().filter((q) => q.skill === "wheel");
      if (!wheel.some((q) => q.buffs.awaken > 0)) {
        this.nAdapt = (this.nAdapt || 0) + 1;
        if (this.nAdapt === 8) for (const q of wheel) { q.noAwaken = false; q.awk = 1; this.m.ui?.popGlowC?.("THE WHEEL IS READY", "#f2d27a"); }
      }
    }
  }
  // what it just adapted to (shown with the wheel turn)
  adaptText() {
    const S = this.seen, n = Math.max(1, S.shots), r = (x) => x / n;
    if (S.shots < 6) return "your pace";
    const opts = [[r(S.smash), "your smashes"], [r(S.drop), "your net drops"], [r(S.deep), "your clears"], [Math.abs(r(S.left) - 0.5) * 2, "your angles"]];
    return opts.sort((a, b) => b[0] - a[0])[0][1];
  }
  // Mahoraga's Dharma wheel turns one notch (1/8 turn, like the manga) each time it adapts
  adapt(what) {
    for (const q of this.bots()) {
      const w = q.custom?.obj?.getObjectByName("DharmaWheel");
      if (w) { w.userData.base ||= w.quaternion.clone(); w.userData.goal = (w.userData.goal || 0) + Math.PI / 4; this.wheels.add(w); }
      this.m.fx?.ring(q.pos.clone().setY(3.6 * (q.avatar?.scale.y || 1) / 1.62), "#f2d27a", 1.6, 0.5, false);
    }
    this.m.ui?.popGlowC?.("ADAPTED · " + what, "#f2d27a");
  }
  tick(dt) {
    for (const w of this.wheels) {
      const u = w.userData; u.ang = u.ang ?? 0;
      const d = u.goal - u.ang; if (Math.abs(d) < 1e-3) { u.ang = u.goal; this.wheels.delete(w); }
      else u.ang += d * Math.min(1, dt * 6);
      w.quaternion.copy(u.base).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), u.ang));
    }
  }
  apply(lv, fit) {
    for (const q of this.bots()) {
      const B = this.m.brains.get(q); if (!B) continue;
      B.level = lv; const T = { ...tierFor(lv), smashMiss: 0 };   // owner: Mahoraga has no smash-return cap B.react = T.react[0] - T.react[1] * lv; B.speedMul = Math.min(1, 0.72 + 0.4 * lv);
      B.smashChance = T.smash ?? Math.min(0.92, lv * 1.05); B.dashes = lv >= 0.3;
      const S = this.seen, n = Math.max(1, S.shots), r = (x) => x / n;
      if (fit && S.shots >= 6) {
        if (r(S.smash) > 0.25) T.smashD = [0.4, Math.min(0.9, 0.4 + r(S.smash))];                       // you smash a lot: it reads smashes
        if (r(S.drop) > 0.2) { T.net = Math.min(1, (T.net || 0) + r(S.drop)); T.netMiss = Math.max(0.02, (T.netMiss ?? 0.3) * 0.5); }   // you drop a lot: it covers the net
        B.homeX = r(S.deep) > 0.3 ? 0.9 : r(S.drop) > 0.3 ? -0.9 : 0;                                    // stands deeper / closer
        B.homeZ = (r(S.left) - 0.5) * 2.4;                                                                // leans to your favourite side
      }
      B.tier = T;
      const k = this.k; q.mul = { ...(q.mul || {}), move: Math.min(k, 1.7), reach: Math.min(k, 1.6), shot: Math.min(k, 1.45), dashCd: 1 / Math.min(k, 1.7),
        // owner: "points are from him not being able to return my birdie": he hit it, but a fast return arrived while he was still
        // in his swing recovery (0.33 s). Adapting now also shortens the recovery (and he starts a bit quicker than a normal bot)
        recover: Math.max(0.35, 0.8 / (k * k)) };
      if (k > 1) B.react /= k;   // past the brain's range it also reads you faster
      // still behind by 4+ with everything maxed: he starts adapting to the shots that beat him (match.wallSave dive), 15% per point
      // of the gap past 3, up to 85%, so the score can't run away
      const sc = this.m.score || [0, 0], me = this.m.local?.team ?? 0, gap = (sc[me] || 0) - (sc[1 - me] || 0);
      q.saveK = gap >= 4 ? Math.min(0.85, 0.15 * (gap - 3)) : 0;
      q.refreshD();
    }
  }
}
