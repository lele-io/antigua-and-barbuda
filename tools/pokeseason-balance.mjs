// Pokémon Season balance curve: a simulated player, prints when each biome opens.
// node tools/pokeseason-balance.mjs [catchShare 0..1 = 0.5] [hours = 300]
// Player: alternates 60 s blocks of catching (one catch per CATCH_S in the deepest open biome) and training (one target hit per
// TRAIN_GAP), presses Equip Best after every catch, buys the cheapest next ball / target / Ranch slot whenever it can.
import * as C from "../src/events/pokemon-season/config.js";
import * as L from "../src/events/pokemon-season/logic.js";

const share = +(process.argv[2] ?? 0.5), hours = +(process.argv[3] ?? 300), CATCH_S = 9;
const S = L.freshState(0); S.research = null; const rng = L.makeRng(7);
const hit = 1 / C.TRAIN_GAP, opened = [0];
let t = 0, catchT = 0;
const fmtT = (s) => (s < 3600 ? (s / 60).toFixed(0) + " min" : (s / 3600).toFixed(1) + " h");
while (t < hours * 3600 && opened.length < C.BIOMES.length) {
  const catching = (t % 120) < 120 * share;
  if (catching) { catchT += 1; if (catchT >= CATCH_S) { catchT = 0; const n = L.biomesOpen(L.effRange(S)); L.catchAt(S, C.BIOMES[n - 1].id, rng, t * 1000, L.rollDice(rng).k); L.equipBest(S); } }
  else L.train(S, hit, t * 1000);
  S.dollars += L.incomePerSec(S); S.earned += L.incomePerSec(S);
  // buy the cheapest upgrade you can afford
  const opts = [];
  const nb = C.BALLS.find((b) => !S.balls.includes(b.id)); if (nb) opts.push([nb.cost, () => L.buyBall(S, nb.id)]);
  const nt = C.TARGETS.find((x) => !S.targets.includes(x.id)); if (nt) opts.push([nt.cost, () => L.buyTarget(S, nt.id)]);
  if (S.slots < C.RANCH_MAX) opts.push([C.slotCost(S.slots), () => { L.buySlot(S); L.equipBest(S); }]);
  opts.sort((a, b) => a[0] - b[0]); if (opts.length && opts[0][0] <= S.dollars) opts[0][1]();
  const n = L.biomesOpen(L.effRange(S));
  while (opened.length < n) { opened.push(t); console.log(`${C.BIOMES[opened.length - 1].name.padEnd(18)} ${fmtT(t).padStart(9)}   range ${L.fmtNum(S.range)} ×${L.ballOf(S).rangeK}  income ${L.fmtNum(L.incomePerSec(S))}/s  ball ${S.ball}  target ${S.target}  slots ${S.slots}`); }
  t++;
}
console.log(`end ${fmtT(t)}: ${opened.length}/${C.BIOMES.length} biomes, income ${L.fmtNum(L.incomePerSec(S))}/s, catches ${S.catches}`);
