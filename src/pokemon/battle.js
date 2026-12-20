// Pokémon Season battles: pure, deterministic rules. Both clients run resolve() with the same seed per turn, so they agree
// without a server (same model as the racket game's shuttle). Side 0 = room host / you offline.
import { SPECIES_BY_ID, makeRng } from "./logic.js";
import { TYPE_OF, BEATS, TYPE_MOVES, MOVE_POWER, MOVE_ACC, STAB, BASE_STAT, SIZE_STAT, SIZE_SPEED, VARIANT_STAT, TEAM_MAX } from "./config.js";

export function eff(atk, def) {
  if (atk === "normal" && def === "ghost") return 0;
  if (BEATS[atk]?.includes(def)) return 2;
  if (BEATS[def]?.includes(atk)) return 0.5;
  return 1;
}
export function statsOf(mon) {
  const sp = SPECIES_BY_ID[mon.species], b = BASE_STAT[sp.tier], v = mon.variant ? VARIANT_STAT : 1;
  return { hp: Math.round((b * 2 + 30) * SIZE_STAT[mon.size] * v), atk: Math.round(b * SIZE_STAT[mon.size] * v), spd: Math.round(b * SIZE_SPEED[mon.size] * v) };
}
// moves: 0 quick type move, 1 big type move, 2 Tackle (goes first, normal type), 3 Protect (blocks this turn, not twice in a row)
export function movesOf(mon) {
  const t = TYPE_OF[mon.species], [q, b] = TYPE_MOVES[t];
  return [{ name: q, type: t, kind: "quick" }, { name: b, type: t, kind: "big" }, { name: "Tackle", type: "normal", kind: "tackle" }, { name: "Protect", type: "normal", kind: "protect" }];
}
export function makeBattle(teamA, teamB, seed) {
  const side = (team) => ({ team: team.slice(0, TEAM_MAX).map((m) => ({ ...m, ...statsOf(m), maxHp: statsOf(m).hp, type: TYPE_OF[m.species] })), cur: 0, lastProtect: false });
  return { seed: String(seed), turn: 0, sides: [side(teamA), side(teamB)], log: [], winner: -1 };
}
export const active = (B, s) => B.sides[s].team[B.sides[s].cur];
const alive = (S) => S.team.some((m) => m.hp > 0);
// choices: [c0, c1], each { move: 0..3 } or { swap: index }
export function resolve(B, choices) {
  if (B.winner >= 0) return [];
  const rng = makeRng(B.seed + ":" + B.turn), out = [];
  B.turn++;
  const prot = [false, false];
  // swaps happen first
  for (const s of [0, 1]) { const c = choices[s], S = B.sides[s]; if (c.swap !== undefined && S.team[c.swap]?.hp > 0 && c.swap !== S.cur) { S.cur = c.swap; out.push({ t: "swap", s, name: SPECIES_BY_ID[active(B, s).species].name }); } }
  const acts = [0, 1].filter((s) => choices[s].move !== undefined).map((s) => ({ s, mv: movesOf(active(B, s))[choices[s].move] }));
  const pri = (a) => (a.mv.kind === "protect" ? 3 : a.mv.kind === "tackle" ? 1 : 0);
  const sp = acts.map(() => rng());
  acts.forEach((a, i) => (a.r = sp[i]));
  acts.sort((x, y) => pri(y) - pri(x) || active(B, y.s).spd - active(B, x.s).spd || x.r - y.r);
  for (const a of acts) {
    const me = active(B, a.s), S = B.sides[a.s];
    if (me.hp <= 0) continue;
    const meName = SPECIES_BY_ID[me.species].name;
    if (a.mv.kind === "protect") {
      if (S.lastProtect) out.push({ t: "fail", s: a.s, name: meName, move: "Protect" });
      else { prot[a.s] = true; out.push({ t: "protect", s: a.s, name: meName }); }
      continue;
    }
    const foe = active(B, 1 - a.s);
    if (foe.hp <= 0) continue;
    if (prot[1 - a.s]) { out.push({ t: "blocked", s: a.s, name: meName, move: a.mv.name }); continue; }
    if (rng() > MOVE_ACC[a.mv.kind]) { out.push({ t: "miss", s: a.s, name: meName, move: a.mv.name }); continue; }
    const e = eff(a.mv.type, foe.type), stab = a.mv.type === me.type ? STAB : 1;
    const dmg = e === 0 ? 0 : Math.max(1, Math.floor(MOVE_POWER[a.mv.kind] * me.atk / 100 * e * stab * (0.85 + rng() * 0.15)) + 2);
    foe.hp = Math.max(0, foe.hp - dmg);
    out.push({ t: "hit", s: a.s, name: meName, move: a.mv.name, type: a.mv.type, dmg, eff: e, foeHp: foe.hp });
    if (foe.hp <= 0) out.push({ t: "faint", s: 1 - a.s, name: SPECIES_BY_ID[foe.species].name });
  }
  for (const s of [0, 1]) B.sides[s].lastProtect = prot[s];
  // fainted: next one in order comes out
  for (const s of [0, 1]) {
    const S = B.sides[s];
    if (active(B, s).hp > 0) continue;
    const n = S.team.findIndex((m) => m.hp > 0);
    if (n >= 0) { S.cur = n; out.push({ t: "swap", s, name: SPECIES_BY_ID[S.team[n].species].name }); }
  }
  const a0 = alive(B.sides[0]), a1 = alive(B.sides[1]);
  if (!a0 || !a1) { B.winner = a0 ? 0 : a1 ? 1 : 0; out.push({ t: "over", winner: B.winner }); }   // both out on the same turn: side 0 (whoever moved last) wins ties
  B.log.push(...out);
  return out;
}
// practice trainer: picks the move that does the most expected damage (Protect now and then)
export function botChoice(B, s, rng) {
  const me = active(B, s), foe = active(B, 1 - s), mv = movesOf(me);
  if (!B.sides[s].lastProtect && rng() < 0.12) return { move: 3 };
  let best = 0, bv = -1;
  for (let i = 0; i < 3; i++) { const m = mv[i], v = MOVE_POWER[m.kind] * MOVE_ACC[m.kind] * eff(m.type, foe.type) * (m.type === me.type ? STAB : 1) + (m.kind === "tackle" && foe.hp < 30 ? 80 : 0); if (v > bv) { bv = v; best = i; } }
  return { move: best };
}
