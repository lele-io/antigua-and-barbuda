// Juke sanity check: random shots per rarity -> how often a juke can be built, how close it lands to the wanted
// shift, and whether any juked shot leaves the court (must be 0).
import { solveShot, solveJuke, simulate, COURT } from "../src/shuttle.js";
import { JUKE } from "../src/rackets.js";
const N = +(process.argv[2] || 40);
for (const [rar, J] of Object.entries(JUKE)) {
  let ok = 0, n = 0, out = 0;
  const acc = [];
  for (let i = 0; i < N; i++) {
    const from = [-(2 + Math.random() * 6), 0.8 + Math.random() * 2.2, (Math.random() - 0.5) * 8];
    const tgt = [1 + Math.random() * 7.5, (Math.random() - 0.5) * 9];
    const sol = solveShot(from, tgt, 16 + Math.random() * 12, 0, 0, { clear: 0.3 });
    if (sol.err > 0.6 || sol.time < 0.45) continue;
    n++;
    const room = COURT.halfW - 0.45, d = Math.random() < 0.5 ? -1 : 1;
    if (Math.abs(sol.land[1] + d * 0.9) > room) continue;
    const want = Math.min(J.dist, room - d * sol.land[1]);
    const j = solveJuke({ p: from, v: sol.v, s: 0, t: 0 }, sol.time, d * want, J.late);
    if (!j) continue;
    const r = simulate({ p: from, v: sol.v, s: 0, t: 0, j, jt: 0 });
    ok++; acc.push(Math.abs(r.land[1] - sol.land[1]) / want);
    if (Math.abs(r.land[1]) > COURT.halfW || Math.abs(r.land[0]) > COURT.halfL) out++;
  }
  const avg = acc.reduce((a, b) => a + b, 0) / Math.max(1, acc.length);
  console.log(rar.padEnd(10), `built ${ok}/${n}`, `shift accuracy ${avg.toFixed(3)}`, `out ${out}`);
}
// Gym Challenge, Psychic gym (src/gym): every shot bends by psychicShift through the same solveJuke path; out must be 0 too
{
  const { psychicShift } = await import("../src/gym/logic.js");
  const { RULES } = await import("../src/gym/config.js");
  let ok = 0, n = 0, out = 0;
  for (let i = 0; i < N * 4; i++) {
    const from = [-(2 + Math.random() * 6), 0.8 + Math.random() * 2.2, (Math.random() - 0.5) * 8];
    const tgt = [1 + Math.random() * 7.5, (Math.random() - 0.5) * 9];
    const sol = solveShot(from, tgt, 16 + Math.random() * 12, 0, 0, { clear: 0.3 });
    if (sol.err > 0.6 || sol.time < 0.45) continue;
    n++;
    const sh = psychicShift((Math.random() * 1e9) | 0, i, sol.land[1]); if (!sh) continue;
    const j = solveJuke({ p: from, v: sol.v, s: 0, t: 0 }, sol.time, sh, RULES.psychic.late);
    if (!j) continue;
    const r = simulate({ p: from, v: sol.v, s: 0, t: 0, j, jt: 0 });
    ok++;
    if (Math.abs(r.land[1]) > COURT.halfW || Math.abs(r.land[0]) > COURT.halfL) out++;
  }
  console.log("gym psychic".padEnd(10), `built ${ok}/${n}`, `out ${out}`);
}
