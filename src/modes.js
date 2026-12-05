// Simulation modes (owner's ask, inspired by Wuthering Waves' endgame modes and AOT:R's mission modifiers). All offline vs bots /
// bosses; their state lives in profile.sim (weekly ones reset on Monday with the weekly event):
//   Virtual Crisis    pick an opponent + stack modifiers (MODS): harder ones raise Yen / XP and the weekly Crisis score, easier ones
//                     lower them. Also on Play → Challenge.
//   Tactical Holograms  every boss at six difficulties (HOLO), first clear of each pays once (permanent).
//   Thousand Gates    a weekly roguelike run: 15 floors of short matches, pick 1 of 3 blessings after every floor, 2 lives.
//   Endstate Gauntlet  the bosses back to back, getting stronger every round; a racket / technique used in one round can't be
//                     used again in the same run. Weekly best + round rewards.
//   Wasteland Rush    2 minutes on the clock: score from points, hits, smashes, PERFECTs and the longest rally (rushScore).
//   Tactical Simulacra  six weekly objectives (SIMU pool), each a match with a goal.
//   Stamp Campaign    daily tasks pay stamps, stamps spin the prize wheel (a 7-day campaign, restarts every Monday).
// Hooks into the match: applyCfgMods (main.startMatch) turns a cfg into player multipliers (Player.mul), start score, pace,
// markers; simResult (main.endScreen) records the result and returns the end-screen box.
import { h } from "./ui.js";
import { profile, update } from "./save.js";
import { sfx } from "./sfx.js";
import { state, grant, weekStart, dayKey, untilText, rewardArt, rewardName, XP_PER_TIER } from "./pass.js";
import { BOSSES, BOSS_ORDER, bossDef, bossLive } from "./bosses.js";
import { RACKET, RARITY } from "./rackets.js";
import { SKILL, skillGlyph } from "./skills.js";
import { racketIcon } from "./screens.js";
import { iconEl } from "./icons.js";
import "./modes.css";

const weekKey = () => dayKey(weekStart());
const LEVELS = [["Normal", 0.3], ["Hard", 0.4], ["Expert", 0.85], ["Nightmare", 1]];
const nextLevel = (l) => (l < 0.3 ? 0.3 : l < 0.4 ? 0.4 : l < 0.85 ? 0.85 : 1);
const liveBosses = () => BOSS_ORDER.filter((id) => BOSSES[id] && bossLive(id) && !BOSSES[id].titans);
const mergeMul = (a, b) => { const o = { ...(a || {}) }; for (const k in b) o[k] = (o[k] || 1) * b[k]; return o; };
// pass XP outside matches (Simulation rewards)
function addXp(p, xp) { if (p.pass) p.pass.xp += xp; }
function giveAll(p, r) { grant(p, r); if (r.xp) addXp(p, r.xp); if (r.tok) { state(); p.event.tok = (p.event.tok || 0) + r.tok; } }
const rwText = (r) => [rewardName(r), r.xp && `${r.xp} pass XP`, r.tok && `${r.tok} tokens`].filter(Boolean).join(" + ");

// ================================================================ Virtual Crisis modifiers
// k: reward change (+0.25 = +25% Yen / XP and 25 Crisis points; negative = easier, pays less)
export const MODS = [
  { id: "elite", name: "Elite Opponents", k: 0.25, text: "Bots play one tier harder." },
  { id: "jugger", name: "Juggernaut", k: 0.3, text: "Opponents run, reach and hit 15% harder." },
  { id: "heavy", name: "Heavy Feet", k: 0.2, text: "You run 15% slower." },
  { id: "short", name: "Short Arm", k: 0.2, text: "Your reach is 15% shorter." },
  { id: "sealed", name: "Sealed", k: 0.2, text: "No technique." },
  { id: "dormant", name: "Dormant", k: 0.15, text: "No awakening." },
  { id: "blind", name: "Blind Spot", k: 0.25, text: "No shuttle ground marker, no landing marker." },
  { id: "rapid", name: "Overclocked Court", k: 0.2, text: "The whole game runs 15% faster." },
  { id: "deficit", name: "Deficit", k: 0.3, text: "Opponents start with 4 points." },
  { id: "outnumbered", name: "Outnumbered", k: 0.4, text: "One more opponent on their side." },
  { id: "frenzy", name: "Frenzy", k: 0.2, text: "Enemy techniques recharge twice as fast." },
  { id: "feather", name: "Featherweight", k: -0.15, text: "You run 15% faster." },
  { id: "long", name: "Long Arm", k: -0.2, text: "20% more reach." },
  { id: "head", name: "Head Start", k: -0.2, text: "You start with 3 points." },
  { id: "slow", name: "Slow Court", k: -0.2, text: "The whole game runs 15% slower." },
  { id: "hawk", name: "Hawk Eye", k: -0.1, text: "See where every enemy shot lands." },
];
export const MOD = Object.fromEntries(MODS.map((m) => [m.id, m]));
export const crisisK = (mods) => Math.max(0.2, 1 + (mods || []).reduce((a, id) => a + (MOD[id]?.k || 0), 0));
export const crisisScore = (mods, foe) => Math.round(((mods || []).reduce((a, id) => a + Math.max(0, MOD[id]?.k || 0), 0) * 100) * (foe === "boss" ? 1.5 : 1));

// main.startMatch: cfg -> player multipliers etc. (mutates players + cfg)
export function applyCfgMods(players, cfg) {
  const me = players.find((q) => q.kind === "local"), foes = () => players.filter((q) => q.team !== (me?.team ?? 0));
  const mods = new Set(cfg.mods || []);
  let start = cfg.startScore ? [...cfg.startScore] : [0, 0];
  if (me) {
    if (cfg.myMul) me.mul = mergeMul(me.mul, cfg.myMul);
    if (cfg.startAwk) me.awk = cfg.startAwk;
  }
  if (cfg.foeMul) for (const q of foes()) q.mul = mergeMul(q.mul, cfg.foeMul);
  if (mods.has("outnumbered")) players.push({ ...players.find((q) => q.team === 1 && !q.boss && q.kind === "bot") || { team: 1, kind: "bot", racket: "storm", look: null },
    id: "bx" + players.length, name: "Reinforcement", team: 1, kind: "bot", level: Math.max(0.4, cfg.level ?? 0.4), boss: undefined, omni: undefined, skill: "" });
  if (mods.has("elite")) for (const q of foes()) if (q.kind === "bot" && !q.boss) q.level = nextLevel(q.level ?? 0.3);
  if (mods.has("jugger")) for (const q of foes()) q.mul = mergeMul(q.mul, { move: 1.15, reach: 1.15, shot: 1.15 });
  if (mods.has("frenzy")) for (const q of foes()) q.mul = mergeMul(q.mul, { cd: 0.5 });
  if (me) {
    if (mods.has("heavy")) me.mul = mergeMul(me.mul, { move: 0.85 });
    if (mods.has("short")) me.mul = mergeMul(me.mul, { reach: 0.85 });
    if (mods.has("feather")) me.mul = mergeMul(me.mul, { move: 1.15 });
    if (mods.has("long")) me.mul = mergeMul(me.mul, { reach: 1.2 });
    if (mods.has("sealed")) me.skill = "";
    if (mods.has("dormant")) me.noAwaken = true;
  }
  if (mods.has("deficit")) start[1] += 4;
  if (mods.has("head")) start[0] += 3;
  if (mods.has("blind")) cfg.noMarker = true;
  if (mods.has("hawk")) cfg.hawkEye = true;
  if (mods.has("rapid")) cfg.paceK = (cfg.paceK || 1) * 1.15;
  if (mods.has("slow")) cfg.paceK = (cfg.paceK || 1) * 0.85;
  if (start[0] || start[1]) cfg.startScore = start;
  if (mods.size) { cfg.rewardK = (cfg.rewardK || 1) * crisisK([...mods]); cfg.rewardLabel = `${mods.size} modifier${mods.size > 1 ? "s" : ""}`; }
}

// ================================================================ state
function sim(p) {
  const w = weekKey();
  p.sim = p.sim || {};
  const S = p.sim;
  S.holo = S.holo || {};
  if (!S.crisis || S.crisis.week !== w) S.crisis = { week: w, best: 0, got: [] };
  if (!S.gate || S.gate.week !== w) S.gate = { week: w, run: null, best: 0, got: [] };
  if (!S.end || S.end.week !== w) S.end = { week: w, run: null, best: 0, got: [] };
  if (S.end.run && S.end.run.idx == null) S.end.run = null;   // a run from the old one-boss-per-round gauntlet
  if (!S.rush || S.rush.week !== w) S.rush = { week: w, best: 0, got: [] };
  if (!S.simu || S.simu.week !== w) S.simu = { week: w, done: {}, got: {}, all: false };
  if (!S.camp || S.camp.week !== w) S.camp = { week: w, day: "", tasks: [], stamps: 1, wheel: 0, log: [] };
  const C = S.camp, d = dayKey();
  if (C.day !== d) { C.day = d; C.tasks = pickTasks(d); C.login = false; }
  return S;
}
export function simState() { let S; update((p) => { S = sim(p); }); return S; }

// ================================================================ Tactical Holograms: every boss at six difficulties
export const HOLO = [
  // (owner: "this is supposed to be hard": level I is the boss at full strength, first to 11; every level adds a big jump)
  { n: "I", level: 0.85, mul: 1, pts: 11, r: { yen: 500 } },
  { n: "II", level: 1, mul: 1.12, pts: 11, r: { yen: 800, spins: 1 } },
  { n: "III", level: 1, mul: 1.25, pts: 11, r: { yen: 1000, scrolls: 1 } },
  { n: "IV", level: 1, mul: 1.4, pts: 11, r: { yen: 1500, lucky: 1 } },
  { n: "V", level: 1, mul: 1.55, pts: 11, r: { yen: 2000, scrolls: 2 } },
  { n: "VI", level: 1, mul: 1.75, pts: 11, r: { lucky: 2, scrolls: 2, yen: 3000 } },
];
// level VI also pays a copy of the boss's signature weapon (a Fuse duplicate; refights pay shards, bossrewards.js)
const holoReward = (id, i) => (i === HOLO.length - 1 && BOSSES[id]?.racketReward && RACKET[BOSSES[id].racketReward] ? { ...HOLO[i].r, racket: BOSSES[id].racketReward } : HOLO[i].r);
const holoCfg = (id, i) => ({ type: "casual", size: 1, level: HOLO[i].level, boss: id, points: HOLO[i].pts, foeMul: { move: HOLO[i].mul, reach: HOLO[i].mul, shot: HOLO[i].mul, cd: 1 / HOLO[i].mul },
  sim: { mode: "holo", boss: id, lv: i }, rewardK: 1 + i * 0.15, rewardLabel: `Hologram ${HOLO[i].n}` });

// ================================================================ Thousand Gates: weekly roguelike run
export const GATE_FLOORS = 15;
const gateFoe = (f) => {   // floor 1..15: bots, a boss every 5th floor, everything scales up
  const bosses = liveBosses();
  if (f % 5 === 0) return { boss: bosses[Math.min(bosses.length - 1, Math.floor((f / 5 - 1) * bosses.length / 3 + Math.random() * 3))], level: f >= 15 ? 1 : 0.85 };
  return { level: f <= 2 ? 0.3 : f <= 4 ? 0.4 : f <= 9 ? 0.85 : 1 };
};
export const BLESS = [
  { id: "soles", name: "Swift Soles", text: "+10% running speed", mul: { move: 1.1 } },
  { id: "reach", name: "Long Shadow", text: "+10% reach", mul: { reach: 1.1 } },
  { id: "power", name: "Heavy Hitter", text: "+8% shot speed", mul: { shot: 1.08 } },
  { id: "spring", name: "Spring Step", text: "+12% jump", mul: { jump: 1.12 } },
  { id: "charge", name: "Quick Charge", text: "Charge 15% faster", mul: { chargeTime: 0.85 } },
  { id: "coil", name: "Dash Coil", text: "Dash recharges 20% sooner", mul: { dashCd: 0.8 } },
  { id: "flow", name: "Technique Flow", text: "Technique recharges 20% sooner", mul: { cd: 0.8 } },
  { id: "awake", name: "Dream Spark", text: "Start every floor with +35% awakening" },
  { id: "lead", name: "Opening Gambit", text: "Start every floor 1 point ahead" },
  { id: "life", name: "Second Wind", text: "+1 life" },
  { id: "gold", name: "Gilded Dream", text: "+25% Yen from this run" },
];
const BL = Object.fromEntries(BLESS.map((b) => [b.id, b]));
const GATE_RW = { 5: { scrolls: 1, yen: 800 }, 10: { lucky: 1, scrolls: 1 }, 15: { lucky: 2, scrolls: 2, yen: 2000 } };
function gateCfg(run) {
  const f = run.floor, foe = gateFoe(f), mul = {}, cnt = (id) => run.bless.filter((b) => b === id).length;
  for (const b of run.bless) if (BL[b]?.mul) Object.assign(mul, mergeMul(mul, BL[b].mul));
  const grow = 1 + Math.max(0, f - 5) * 0.03;
  return { type: "casual", size: 1, level: foe.level, boss: foe.boss, points: 5, myMul: mul, startAwk: Math.min(1, cnt("awake") * 0.35), startScore: cnt("lead") ? [cnt("lead"), 0] : undefined,
    foeMul: { move: grow, reach: grow, shot: grow }, sim: { mode: "gate", floor: f }, rewardK: 1 + cnt("gold") * 0.25, rewardLabel: `Gate ${f}` };
}
const pick3 = () => [...BLESS].sort(() => Math.random() - 0.5).slice(0, 3).map((b) => b.id);

// ================================================================ Endstate Matrix (like WuWa's Matrix): a weekly rotation of
// MATRIX_N bosses. A round = all of them back to back; every round they come back stronger (×MATRIX_STEP stats per round, a
// Nightmare brain from round 3). A racket / technique used in a fight is locked until the round ends. One loss ends the run.
// Weekly best = bosses beaten in one run.
const endBosses = () => liveBosses().filter((id) => !BOSSES[id].behind);
export const MATRIX_N = 5, MATRIX_ROUNDS = 6, MATRIX_STEP = 0.15;   // +15% stats per round (owner: bigger jumps)
export function matrixWeek() {
  const rnd = seeded("matrix" + weekKey()), pool = endBosses();
  const pick = pool.map((id) => [rnd(), id]).sort((a, b) => a[0] - b[0]).slice(0, Math.min(MATRIX_N, pool.length)).map(([, id]) => id);
  return pick.sort((a, b) => BOSS_ORDER.indexOf(a) - BOSS_ORDER.indexOf(b));   // easiest first inside a round
}
export const matK = (round) => 1 + (round - 1) * MATRIX_STEP;
const END_RW = { 5: { scrolls: 1, yen: 800 }, 10: { lucky: 1, yen: 1000 }, 15: { lucky: 1, scrolls: 2 }, 20: { lucky: 2 }, 30: { lucky: 3, scrolls: 3 } };
function endCfg(run, racket, skill) {
  const list = matrixWeek(), id = list[run.idx], k = matK(run.round);
  return { type: "casual", size: 1, level: run.round >= 2 ? 1 : BOSSES[id].level, boss: id, points: 7, racket, skill, foeMul: { move: k, reach: k, shot: k, cd: 1 / k },
    sim: { mode: "end", round: run.round, idx: run.idx, racket, skill }, rewardK: k, rewardLabel: `Matrix ${run.round}-${run.idx + 1}` };
}

// ================================================================ Wasteland Rush: score attack on the clock
export const RUSH_T = 120;
const RUSH_RW = [[1500, { yen: 600 }], [3000, { spins: 2 }], [5000, { scrolls: 1, yen: 800 }], [7500, { lucky: 1 }], [10000, { lucky: 1, scrolls: 2 }]];
const RUSH_K = { 0.4: 1, 0.85: 1.5, 1: 2 };
export function rushScore(r, level) {
  const s = r.stats || {}, mine = r.myPoints ?? 0, theirs = (r.score?.[0] ?? 0) + (r.score?.[1] ?? 0) - mine;
  const raw = mine * 120 + (s.hits || 0) * 6 + (s.smashes || 0) * 35 + (s.perfects || 0) * 25 + (s.longest || 0) * 15 + (s.swerves || 0) * 10 - theirs * 40;
  return Math.max(0, Math.round(raw * (RUSH_K[level] || 1)));
}

// ================================================================ Tactical Simulacra: weekly objectives
const SIMU_POOL = [
  { id: "perf", text: "Win vs a Hard bot with 6+ PERFECT hits", cfg: { size: 1, level: 0.4 }, ok: (r) => r.won && r.stats.perfects >= 6 },
  { id: "notech", text: "Beat an Expert bot without using your technique", cfg: { size: 1, level: 0.85 }, ok: (r) => r.won && !r.stats.skills },
  { id: "smash", text: "Land 8 smashes in a win vs a Normal bot", cfg: { size: 1, level: 0.3 }, ok: (r) => r.won && r.stats.smashes >= 8 },
  { id: "fast", text: "Beat a Hard bot in under 3 minutes of play", cfg: { size: 1, level: 0.4 }, ok: (r) => r.won && r.stats.dur <= 180 },
  { id: "rally", text: "Reach a 20-shot rally vs The Wall", cfg: { size: 1, level: 0.85, wall: true }, ok: (r) => (r.stats.longest || 0) >= 20 },
  { id: "frieza", text: "Beat Frieza conceding 5 points or fewer", cfg: { size: 1, level: 1, boss: "frieza" }, ok: (r) => r.won && (r.score[1] <= 5) },
  { id: "team", text: "Win a 2v2 vs Expert bots", cfg: { size: 2, level: 0.85 }, ok: (r) => r.won },
  { id: "night5", text: "Beat a Nightmare bot, first to 5", cfg: { size: 1, level: 1, points: 5 }, ok: (r) => r.won },
  { id: "swerve", text: "Swerve 5 shots in a win vs a Hard bot", cfg: { size: 1, level: 0.4 }, ok: (r) => r.won && r.stats.swerves >= 5 },
  { id: "streak", text: "Score 6 points in a row vs an Expert bot", cfg: { size: 1, level: 0.85 }, ok: (r) => (r.stats.streak || 0) >= 6 },
  { id: "nodash", text: "Beat a Normal bot without dashing", cfg: { size: 1, level: 0.3 }, ok: (r) => r.won && !r.stats.dashes },
  { id: "heavy", text: "Beat Dio with Heavy Feet on", cfg: { size: 1, level: 0.85, boss: "dio", mods: ["heavy"] }, ok: (r) => r.won },
  { id: "blind", text: "Beat an Expert bot with Blind Spot on", cfg: { size: 1, level: 0.85, mods: ["blind"] }, ok: (r) => r.won },
  { id: "shut", text: "Win vs a Hard bot conceding 2 points or fewer", cfg: { size: 1, level: 0.4 }, ok: (r) => r.won && r.score[1] <= 2 },
];
const SIMU_RW = { yen: 400, xp: 150, tok: 15 }, SIMU_ALL = { lucky: 1, scrolls: 1 };
function seeded(seed) { let s = 2166136261; for (const c of seed) s = Math.imul(s ^ c.charCodeAt(0), 16777619) >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x6d2b79f5 >>> 0) / 4294967296); }
export function simuWeek() { const rnd = seeded("simu" + weekKey()); return SIMU_POOL.map((o) => [rnd(), o]).sort((a, b) => a[0] - b[0]).slice(0, 6).map(([, o]) => o).filter((o) => !o.cfg.boss || bossLive(o.cfg.boss)); }

// ================================================================ Stamp Campaign (daily tasks -> stamps -> prize wheel)
const TASKS = [
  { id: "play2", text: "Play 2 matches", n: 2, st: 1, inc: () => 1 },
  { id: "win1", text: "Win a match", n: 1, st: 1, inc: (r) => (r.won ? 1 : 0) },
  { id: "smash6", text: "Land 6 smashes", n: 6, st: 1, inc: (r) => r.stats.smashes || 0 },
  { id: "perf5", text: "Land 5 PERFECT hits", n: 5, st: 1, inc: (r) => r.stats.perfects || 0 },
  { id: "sim1", text: "Play a Simulation mode", n: 1, st: 2, inc: (r, cfg) => (cfg.sim || cfg.mods?.length ? 1 : 0) },
  { id: "boss1", text: "Beat a boss", n: 1, st: 2, inc: (r, cfg) => (r.won && (cfg.boss || cfg.bosses) ? 1 : 0) },
  { id: "rally15", text: "Reach a 15-shot rally", n: 15, st: 1, max: true, inc: (r) => r.stats.longest || 0 },
  { id: "tech3", text: "Use your technique 3 times", n: 3, st: 1, inc: (r) => r.stats.skills || 0 },
];
const TK = Object.fromEntries(TASKS.map((t) => [t.id, t]));
function pickTasks(d) { const rnd = seeded("camp" + d); return TASKS.map((t) => [rnd(), t]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(([, t]) => ({ id: t.id, n: 0, done: false, got: false })); }
// prize wheel: [weight, reward]
export const WHEEL = [
  [22, { yen: 300 }], [14, { yen: 800 }], [5, { yen: 2000 }], [16, { spins: 1 }], [6, { spins: 3 }], [8, { dspins: 1 }],
  [10, { xp: 300 }], [8, { tok: 30 }], [6, { scrolls: 1 }], [4, { lucky: 1 }], [1, { lucky: 3 }],
];
function spinWheel(p) {
  const tot = WHEEL.reduce((a, [w]) => a + w, 0); let x = Math.random() * tot, i = 0;
  for (; i < WHEEL.length; i++) { x -= WHEEL[i][0]; if (x <= 0) break; }
  i = Math.min(i, WHEEL.length - 1); giveAll(p, WHEEL[i][1]); return i;
}

// ================================================================ results (main.endScreen)
export function simResult(r, cfg) {
  if (r.aborted) return null;
  const lines = []; let rw = null;
  update((p) => {
    const S = sim(p);
    // Stamp Campaign tasks count every finished match
    for (const t of S.camp.tasks) {
      if (t.done) continue; const T = TK[t.id]; if (!T) continue;
      const v = T.inc(r, cfg) || 0; if (!v) continue;
      t.n = T.max ? Math.max(t.n, v) : t.n + v; if (t.n >= T.n) { t.n = T.n; t.done = true; lines.push(`Stamp task done: ${T.text}`); }
    }
    if (cfg.mods?.length && r.won && cfg.crisis) {
      const sc = crisisScore(cfg.mods, cfg.boss ? "boss" : "bot");
      if (sc > S.crisis.best) { S.crisis.best = sc; lines.push(`New Crisis score: ${sc}`); }
    }
    const M = cfg.sim; if (!M) return;
    if (M.mode === "holo" && r.won) {
      const had = S.holo[M.boss] ?? -1;
      if (M.lv > had) { S.holo[M.boss] = M.lv; for (let i = had + 1; i <= M.lv; i++) giveAll(p, holoReward(M.boss, i)); rw = Array.from({ length: M.lv - had }, (_, k) => rwText(holoReward(M.boss, had + 1 + k))).join(", "); lines.push(`Hologram ${HOLO[M.lv].n} cleared!`); }
    }
    if (M.mode === "gate" && S.gate.run) {
      const run = S.gate.run;
      if (r.won) {
        lines.push(`Gate ${run.floor} cleared`);
        if (run.floor > S.gate.best) { S.gate.best = run.floor; const g = { yen: Math.round(120 * run.floor * (1 + run.bless.filter((b) => b === "gold").length * 0.25)) }; giveAll(p, g); rw = rwText(g); if (GATE_RW[run.floor] && !S.gate.got.includes(run.floor)) { S.gate.got.push(run.floor); giveAll(p, GATE_RW[run.floor]); rw += " + " + rwText(GATE_RW[run.floor]); } }
        if (run.floor >= GATE_FLOORS) { lines.push("All gates cleared!"); S.gate.run = null; } else { run.floor++; run.offer = pick3(); run.picked = false; }
      } else { run.lives--; lines.push(run.lives > 0 ? `Lost a life (${run.lives} left)` : "Out of lives: the run is over"); if (run.lives <= 0) S.gate.run = null; }
    }
    if (M.mode === "end" && S.end.run) {
      const run = S.end.run, n = matrixWeek().length;
      run.used.rk.push(M.racket); if (M.skill) run.used.sk.push(M.skill);
      if (r.won) {
        const cleared = (run.round - 1) * n + run.idx + 1;
        lines.push(`Matrix ${run.round}-${run.idx + 1} cleared`);
        if (cleared > S.end.best) {
          S.end.best = cleared; const g = { yen: 120 * run.round, tok: 10 }; giveAll(p, g); rw = rwText(g);
          if (END_RW[cleared] && !S.end.got.includes(cleared)) { S.end.got.push(cleared); giveAll(p, END_RW[cleared]); rw += " + " + rwText(END_RW[cleared]); }
        }
        run.idx++;
        if (run.idx >= n) {
          if (run.round >= MATRIX_ROUNDS) { lines.push("The Matrix is complete!"); S.end.run = null; }
          else { lines.push(`Round ${run.round} complete: the bosses return stronger (×${matK(run.round + 1).toFixed(2)})`); run.round++; run.idx = 0; run.used = { rk: [], sk: [] }; }
        }
      } else { lines.push(`The run ends at ${run.round}-${run.idx + 1} (${(run.round - 1) * n + run.idx} bosses beaten)`); S.end.run = null; }
    }
    if (M.mode === "rush") {
      const sc = rushScore(r, cfg.level);
      lines.push(`Rush score: ${sc.toLocaleString()}`);
      if (sc > S.rush.best) { S.rush.best = sc; lines.push("New weekly best!"); }
      const got = []; RUSH_RW.forEach(([need, g], i) => { if (sc >= need && !S.rush.got.includes(i)) { S.rush.got.push(i); giveAll(p, g); got.push(rwText(g)); } });
      if (got.length) rw = got.join(", ");
    }
    if (M.mode === "simu") {
      const O = SIMU_POOL.find((o) => o.id === M.id);
      if (O && O.ok({ ...r, stats: { ...r.stats } }) && !S.simu.done[O.id]) { S.simu.done[O.id] = 1; lines.push("Objective complete!"); }
      else if (O && !S.simu.done[O.id]) lines.push("Objective not met: try again");
    }
  });
  if (!lines.length && !rw) return null;
  return h("div", { class: "simres" }, ...lines.map((t) => h("div", {}, t)), rw ? h("div", { class: "simrw" }, "Rewards: ", h("b", {}, rw)) : null,
    cfg.sim ? h("div", { class: "muted", style: "font:700 12px Nunito" }, "Continue on the Simulation page.") : null);
}
// is there anything to claim on the Simulation page (title-screen badge)
export function simClaimable() {
  const S = simState(); let n = 0;
  const C = S.camp; n += C.tasks.filter((t) => t.done && !t.got).length + (C.login ? 0 : 1);
  for (const o of simuWeek()) if (S.simu.done[o.id] && !S.simu.got[o.id]) n++;
  return n;
}

// ================================================================ page (title screen → SIMULATION)
// Layout after Wuthering Waves' endgame menus (owner's ask): a hub of tall mode cards; a mode opens a detail view with the
// title, description, reset timer and rewards on the left and the mode itself on the right. Start buttons are .btn.start.
const NAV = [
  ["crisis", "Virtual Crisis", "#ff4d6d", "Modifiers", "Stack modifiers for rewards"],
  ["holo", "Tactical Holograms", "#5ce1ff", "Bosses", "Bosses at six difficulties"],
  ["gate", "Thousand Gates", "#b98cff", "Weekly", "Roguelike run of 15 gates"],
  ["end", "Endstate Matrix", "#ffcf5c", "Weekly", "Boss rotation, harder every round"],
  ["rush", "Wasteland Rush", "#ff9a3d", "Weekly", "Score attack · 2 minutes"],
  ["simu", "Tactical Simulacra", "#7dffb0", "Weekly", "Six objectives"],
  ["camp", "Stamp Campaign", "#ff8fc7", "Daily", "Tasks · prize wheel"],
];
// big line art for the hub cards (24×24 viewBox, stroked)
const ART = {
  crisis: `<path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M12 7v6M12 16v.5"/><path d="M3 7l9 5 9-5" opacity=".4"/>`,
  holo: `<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/><circle cx="12" cy="12" r="2"/>`,
  gate: `<path d="M5 21V9a7 7 0 0 1 14 0v12"/><path d="M9 21v-9a3 3 0 0 1 6 0v9"/><path d="M3 21h18"/>`,
  end: `<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><path d="M10 6.5h4M6.5 10v4M17.5 10v4M10 17.5h4"/>`,
  rush: `<circle cx="12" cy="13" r="8"/><path d="M12 13V8.5M12 13l3.5 2M9 2h6M12 2v3M19 5l1.5-1.5"/>`,
  simu: `<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8l1.5 1.5L12 7M8 13l1.5 1.5L12 12M8 18h.5M14 8h3M14 13h3M14 18h3"/>`,
  camp: `<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4"/><circle cx="12" cy="12" r="2.5"/>`,
};
const artEl = (id, size) => { const e = h("span", { class: "sim-art" }); e.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">${ART[id]}</svg>`; return e; };
// headline rewards shown on each mode's detail
const PREVIEW = {
  crisis: [{ yen: 500 }, { xp: 150 }], holo: [{ lucky: 2 }, { scrolls: 2 }, { yen: 2000 }, { weapon: 1 }], gate: [{ lucky: 2 }, { scrolls: 2 }, { yen: 2000 }],
  end: [{ lucky: 3 }, { scrolls: 3 }, { yen: 1000 }, { tok: 10 }], rush: [{ lucky: 1 }, { scrolls: 2 }, { spins: 2 }], simu: [{ lucky: 1 }, { scrolls: 1 }, { tok: 15 }, { xp: 150 }],
  camp: [{ lucky: 3 }, { spins: 3 }, { yen: 2000 }, { scrolls: 1 }],
};
const rwTile = (r) => h("div", { class: "sd-rw" }, r.xp ? h("span", { class: "sd-rwt" }, "XP") : r.tok ? h("span", { class: "sd-rwt tok" }, "TOK") : r.weapon ? h("span", { class: "sd-rwt wpn" }, "◆") : rewardArt(r, "sd-rwart", 34),
  h("small", {}, r.xp ? `${r.xp} XP` : r.tok ? `${r.tok} tokens` : r.weapon ? "Boss weapon" : rewardName(r)));
let wheelRot = 0;   // the prize wheel's angle (deg) survives redraws
// ---- readable building blocks (owner: "what do the numbers even mean"): every number gets a label and a unit.
// Milestone track (WuWa event / score-attack style): a bar filled to your best, one node per reward threshold with the reward,
// the requirement written out ("1,500 pts") and its state (Claimed / Reached / Locked).
function milestones(title, best, list, unit, gotFn) {
  const max = list[list.length - 1][0];
  return h("div", { class: "ms" },
    h("div", { class: "ms-head" }, h("span", {}, title), h("b", {}, `Your best: ${best.toLocaleString()} ${unit}`)),
    h("div", { class: "ms-track" }, h("div", { class: "ms-bar" }, h("i", { style: `width:${Math.min(100, best / max * 100)}%` })),
      ...list.map(([need, g], i) => { const got = gotFn(i, need), hit = best >= need;
        return h("div", { class: "ms-node" + (got ? " got" : hit ? " hit" : ""), style: `left:${need / max * 100}%` },
          h("div", { class: "ms-rw" }, PREVIEW_TILE(g)), h("i", { class: "ms-dot" }),
          h("div", { class: "ms-need" }, `${need.toLocaleString()} ${unit}`), h("div", { class: "ms-st" }, got ? "✓ Claimed" : hit ? "Reached" : rwText(g))); })));
}
const PREVIEW_TILE = (g) => (g.xp ? h("span", { class: "sd-rwt" }, "XP") : g.tok ? h("span", { class: "sd-rwt tok" }, "TOK") : rewardArt(g, "sd-rwart", 30));
// "how it works" rows: label · value
const rules = (title, rows) => h("div", { class: "rules" }, h("div", { class: "rules-h" }, title), ...rows.map(([a, b, c]) => h("div", { class: "rules-r" + (c ? " " + c : "") }, h("span", {}, a), h("b", {}, b))));
// the action bar at the bottom of the right panel (WuWa puts the Challenge button bottom-right with what you're about to start)
const footer = (info, btn) => h("div", { class: "sd-foot" }, h("div", { class: "sd-fi" }, ...[].concat(info)), btn);

export function openSim(host, play, onChange, start) {
  let sel = start || null, holoBoss = liveBosses()[0], endPick = { rk: null, sk: "" };
  let crisis = { foe: "bot", level: 0.85, boss: liveBosses()[0], mods: [] }, rushLv = 0.4, spinMsg = "", spinning = false;
  const page = h("div", { class: "ppage evpage simpage ws" });
  const esc = (e) => { if (e.code !== "Escape") return; if (sel) { sel = null; sfx.ui(); draw(); } else api.close(); };
  const close = () => { page.remove(); removeEventListener("keydown", esc); };
  addEventListener("keydown", esc);
  const api = { close, wrap: page, body: page };
  const go = (cfg) => { sfx.ui(); play({ type: "casual", ...cfg }); };

  const draw = () => {
    // keep every scrolled box where it was (picking a modifier used to jump the page back to the top)
    const keep = [...page.querySelectorAll("*")].filter((e) => e.scrollTop || e.scrollLeft).map((e) => [e.className, e.scrollTop, e.scrollLeft]);
    const S = simState(), p = profile(), now = new Date(), nextWeek = weekStart(now); nextWeek.setDate(nextWeek.getDate() + 7);
    const redraw = () => { onChange && onChange(); draw(); };
    const ends = `Resets in ${untilText(nextWeek - now)}`;
    const dots = { camp: S.camp.tasks.filter((t) => t.done && !t.got).length + (S.camp.login ? 0 : 1), simu: simuWeek().filter((o) => S.simu.done[o.id] && !S.simu.got[o.id]).length };
    const holoDone = liveBosses().reduce((a, id) => a + (S.holo[id] ?? -1) + 1, 0);
    const prog = {
      crisis: `Weekly best ${S.crisis.best}`, holo: `${holoDone} / ${liveBosses().length * HOLO.length} cleared`, gate: `Best gate ${S.gate.best} / ${GATE_FLOORS}`,
      end: `Best ${S.end.best} / ${matrixWeek().length * MATRIX_ROUNDS} bosses`, rush: `Best ${S.rush.best.toLocaleString()}`,
      simu: `${simuWeek().filter((o) => S.simu.done[o.id]).length} / ${simuWeek().length} done`, camp: `${S.camp.stamps} stamp${S.camp.stamps === 1 ? "" : "s"}`,
    };
    page.innerHTML = "";
    const head = h("div", { class: "ws-head" },
      h("button", { class: "ws-back", title: sel ? "Back" : "Close", onclick: () => { sfx.ui(); if (sel) { sel = null; draw(); } else api.close(); } }, h("i"), sel ? "Back" : "Close"),
      h("div", { class: "ws-title" }, h("b", {}, "SIMULATION"), h("span", {}, sel ? NAV.find((n) => n[0] === sel)[1] : "Endgame modes · rewards reset weekly")),
      h("div", { class: "ws-reset" }, h("small", {}, "Weekly reset"), h("b", {}, untilText(nextWeek - now))));
    if (!sel) {   // ---- hub: tall cards
      const cards = h("div", { class: "ws-cards" }, ...NAV.map(([id, name, col, tag, sub], k) =>
        h("button", { class: "ws-card", style: `--ec:${col};--i:${k}`, onclick: () => { sel = id; sfx.ui(); draw(); } },
          h("div", { class: "wc-glow" }), artEl(id, 150), h("div", { class: "wc-tag" }, tag),
          h("div", { class: "wc-foot" }, h("div", { class: "wc-name" }, name), h("div", { class: "wc-sub" }, sub), h("div", { class: "wc-prog" }, prog[id])),
          dots[id] ? h("span", { class: "pp-dot" }, String(dots[id])) : null)));
      page.append(head, cards);
      restore(); return;
    }
    const [, name, C, tag] = NAV.find((n) => n[0] === sel);
    // left column (WuWa detail): tag, big title, ornament line, description, timer, rewards
    const hero = (col, tg, nm, text, extra) => h("div", { class: "ev-hero sd-left", style: `--ec:${col}` }, h("div", { class: "ev-tag" }, tg), h("div", { class: "ev-name" }, nm),
      h("div", { class: "sd-line" }, h("i"), h("b"), h("i")), h("div", { class: "sd-text" }, text), extra ? h("div", { class: "sd-extra" }, extra) : null,
      h("div", { class: "sd-rwl" }, "Rewards"), h("div", { class: "sd-rws" }, ...(PREVIEW[sel] || []).map(rwTile)));
    let main;

    if (sel === "crisis") main = crisisBody(crisis, S, go, draw, hero);
    else if (sel === "holo") {
      const ids = liveBosses();
      const grid = h("div", { class: "holo-grid" }, ...ids.map((id) => {
        const B = BOSSES[id], lv = S.holo[id] ?? -1;
        return h("button", { class: "holo-boss" + (holoBoss === id ? " on" : ""), style: `--bc:${B.color}`, onclick: () => { holoBoss = id; sfx.ui(); draw(); } },
          skillGlyph(B.skill || "splitter", 26), h("b", {}, B.name), h("span", { class: "holo-pips" }, ...HOLO.map((_, i) => h("i", { class: i <= lv ? "on" : "" }))));
      }));
      const lv = S.holo[holoBoss] ?? -1, B = BOSSES[holoBoss];
      const levels = h("div", { class: "holo-levels" }, ...HOLO.map((L, i) => {
        const done = i <= lv, open = i <= lv + 1;
        return h("div", { class: "holo-lv" + (done ? " done" : "") + (open ? "" : " locked"), style: `--bc:${B.color}` },
          h("div", { class: "holo-n" }, L.n), h("div", { class: "holo-d" }, `${L.level >= 1 ? "Nightmare" : L.level >= 0.85 ? "Expert" : "Hard"} brain · ×${L.mul} stats · first to ${L.pts}`),
          h("div", { class: "holo-r" }, done ? "✓ Cleared" : rwText(holoReward(holoBoss, i))),
          h("button", { class: "btn sm" + (done ? "" : " start"), disabled: !open, onclick: () => go(holoCfg(holoBoss, i)) }, done ? "Replay" : "Fight"));
      }));
      main = h("div", { class: "ev-body" }, hero(C, "Boss challenges", "Tactical Holograms", "Every boss as a hologram at six difficulties. Clear one to open the next; each first clear pays once. Level VI also gives a copy of the boss's signature weapon (a Fuse duplicate)."),
        h("div", { class: "lbl" }, "1 · Pick a boss · bars = levels cleared (of 6)"), grid,
        h("div", { class: "lbl" }, `2 · Pick a level · ${B.name}: stats = the boss's speed, reach and shot power`), levels);
    } else if (sel === "gate") {
      const run = S.gate.run;
      const track = h("div", { class: "gate-track" }, ...Array.from({ length: GATE_FLOORS }, (_, i) => {
        const f = i + 1, cur = run && run.floor === f, done = run ? f < run.floor : f <= S.gate.best;
        return h("div", { class: "gate-f" + (f % 5 === 0 ? " boss" : "") + (cur ? " cur" : "") + (done ? " done" : "") }, String(f));
      }));
      let body;
      if (!run) body = h("div", { class: "col", style: "gap:10px;align-items:flex-start" },
        h("div", {}, `Best this week: gate ${S.gate.best} / ${GATE_FLOORS}`),
        h("button", { class: "btn start", onclick: () => { update((q) => { sim(q).gate.run = { floor: 1, lives: 2, bless: [], offer: pick3(), picked: false }; }); sfx.summon(1); draw(); } }, S.gate.best ? "Start a new run" : "Enter the Gates"));
      else if (!run.picked) body = h("div", { class: "col", style: "gap:10px" },
        h("div", { class: "lbl" }, `Gate ${run.floor} · choose a blessing`),
        h("div", { class: "bless-row" }, ...run.offer.map((id) => h("button", { class: "bless", onclick: () => { update((q) => { const R = sim(q).gate.run; R.bless.push(id); if (id === "life") R.lives++; R.picked = true; }); sfx.summon(2); draw(); } },
          h("b", {}, BL[id].name), h("span", {}, BL[id].text)))));
      else {
        const foe = gateCfg(run);
        body = h("div", { class: "col", style: "gap:10px;align-items:flex-start" },
          h("div", { class: "lbl" }, `Gate ${run.floor}: ${foe.boss ? BOSSES[foe.boss].name : LEVELS.find(([, l]) => l === foe.level)?.[0] + " bot"} · first to 5`),
          h("div", {}, "Lives: ", "♥".repeat(run.lives)),
          h("button", { class: "btn start", onclick: () => { update((q) => { const R = sim(q).gate.run; if (R) R.picked = true; }); go(gateCfg(run)); } }, "Enter gate " + run.floor),
          h("button", { class: "btn sm", onclick: () => { if (confirm("Abandon this run?")) { update((q) => { sim(q).gate.run = null; }); draw(); } } }, "Abandon run"));
      }
      main = h("div", { class: "ev-body" }, hero(C, "Weekly · roguelike", "Thousand Gates", "Fifteen gates of dreams, one continuous run. Every gate is a short match (first to 5); a boss guards every fifth. Before each gate, choose 1 of 3 blessings: they last the whole run. Lose a gate and you lose a life.", h("div", { class: "muted" }, ends)),
        track, run ? h("div", { class: "bless-have" }, "Blessings: ", ...(run.bless.length ? run.bless.map((b) => h("span", { class: "chip" }, BL[b].name)) : [h("span", { class: "muted" }, "none yet")])) : null, body,
        milestones("Gate rewards (once a week) · plus Yen for every new best gate", S.gate.best, Object.entries(GATE_RW).map(([f, g]) => [+f, g]), "gates", (i, need) => S.gate.got.includes(need)));
    } else if (sel === "end") {
      const run = S.end.run, list = matrixWeek(), n = list.length;
      const inv = p.inv || {}, own = p.skills || {};
      // the rotation: this week's bosses, one row per round (stronger every round)
      const curRound = run ? run.round : 0, bestR = Math.floor(S.end.best / n), bestI = S.end.best % n;
      const grid = h("div", { class: "mx-grid", style: `--n:${n}` },
        h("div", { class: "mx-h" }), ...list.map((id) => h("div", { class: "mx-boss", style: `--bc:${BOSSES[id].color}` }, skillGlyph(BOSSES[id].skill || "splitter", 22), h("b", {}, BOSSES[id].name))),
        ...Array.from({ length: MATRIX_ROUNDS }, (_, r) => [
          h("div", { class: "mx-r" + (curRound === r + 1 ? " cur" : "") }, h("b", {}, `Round ${r + 1}`), h("small", {}, `×${matK(r + 1).toFixed(2)}${r + 1 >= 2 ? " · Nightmare" : ""}`)),
          ...list.map((id, i) => {
            const done = run ? r + 1 < run.round || r + 1 === run.round && i < run.idx : r < bestR || r === bestR && i < bestI;
            const cur = run && run.round === r + 1 && run.idx === i;
            return h("div", { class: "mx-c" + (done ? " done" : "") + (cur ? " cur" : ""), style: `--bc:${BOSSES[id].color}` }, done ? "✓" : cur ? "▶" : "");
          })]).flat());
      let body;
      if (!run) body = h("div", { class: "col", style: "gap:10px;align-items:flex-start" }, h("div", {}, `Best this week: ${S.end.best} / ${n * MATRIX_ROUNDS} bosses`),
        h("button", { class: "btn start", onclick: () => { update((q) => { sim(q).end.run = { round: 1, idx: 0, used: { rk: [], sk: [] } }; }); endPick = { rk: null, sk: "" }; sfx.summon(1); draw(); } }, "Enter the Matrix"));
      else {
        const id = list[run.idx], B = BOSSES[id];
        const rks = Object.keys(inv).filter((k) => inv[k] && RACKET[k] && !run.used.rk.includes(k)).sort((a, b) => RARITY[RACKET[b].rarity].tier - RARITY[RACKET[a].rarity].tier);
        const sks = Object.keys(own).filter((k) => own[k] && SKILL[k] && !run.used.sk.includes(k));
        if (!rks.includes(endPick.rk)) endPick.rk = rks[0] || "practice";
        if (endPick.sk && !sks.includes(endPick.sk)) endPick.sk = "";
        body = h("div", { class: "col", style: "gap:10px" },
          h("div", { class: "lbl" }, `Matrix ${run.round}-${run.idx + 1}: ${B.name} · stats ×${matK(run.round).toFixed(2)}${run.round >= 2 ? " · Nightmare brain" : ""}`),
          h("div", { class: "muted", style: "font-size:13px" }, "Pick a racket and a technique you haven't used this round (they unlock again next round)."),
          h("div", { class: "pickrow" }, ...rks.slice(0, 40).map((k) => h("button", { class: "pick" + (endPick.rk === k ? " on" : ""), title: RACKET[k].name, onclick: () => { endPick.rk = k; sfx.ui(); draw(); } }, racketIcon(RACKET[k]), h("small", {}, RACKET[k].name)))),
          h("div", { class: "pickrow" }, h("button", { class: "pick" + (!endPick.sk ? " on" : ""), onclick: () => { endPick.sk = ""; draw(); } }, h("small", {}, "No technique")),
            ...sks.map((k) => h("button", { class: "pick" + (endPick.sk === k ? " on" : ""), title: SKILL[k].name, onclick: () => { endPick.sk = k; sfx.ui(); draw(); } }, skillGlyph(k, 26), h("small", {}, SKILL[k].name)))),
          h("div", { class: "row", style: "justify-content:flex-start" },
            h("button", { class: "btn start", onclick: () => go(endCfg(run, endPick.rk, endPick.sk)) }, `Fight ${B.name}`),
            h("button", { class: "btn sm", onclick: () => { if (confirm("End this Matrix run?")) { update((q) => { sim(q).end.run = null; }); draw(); } } }, "End run")),
          run.used.rk.length ? h("div", { class: "muted", style: "font-size:12px" }, "Used this round: ", [...run.used.rk.map((k) => RACKET[k]?.name), ...run.used.sk.map((k) => SKILL[k]?.name)].join(", ")) : null);
      }
      main = h("div", { class: "ev-body" }, hero(C, "Weekly · boss rotation", "Endstate Matrix", `This week's rotation of ${n} bosses. Beat all of them to clear a round; then they come back stronger (+${Math.round(MATRIX_STEP * 100)}% stats per round, Nightmare brains from round 2). A racket or technique you use is locked until the round ends. One loss ends the run.`, h("div", { class: "muted" }, ends)),
        milestones("Run rewards (once a week) · plus Yen + 10 tokens for every new best", S.end.best, Object.entries(END_RW).map(([f, g]) => [+f, g]), "bosses", (i, need) => S.end.got.includes(need)),
        h("div", { class: "lbl" }, "This week's rotation · rows = rounds (stat boost), ✓ = beaten, ▶ = next fight"), grid, body);
    } else if (sel === "rush") {
      const LV = [["Hard", 0.4, 1], ["Expert", 0.85, 1.5], ["Nightmare", 1, 2]];
      main = h("div", { class: "ev-body" }, hero(C, "Weekly · score attack", "Wasteland Rush", `A ${RUSH_T / 60}-minute match against a bot. Everything you do earns points (see Scoring); every point you lose costs points. Your best score of the week unlocks the rewards on the track. A harder opponent multiplies your whole score.`, h("div", { class: "muted" }, ends)),
        milestones("Score rewards (once a week)", S.rush.best, RUSH_RW, "pts", (i) => S.rush.got.includes(i)),
        h("div", { class: "lbl" }, "1 · Choose your opponent"),
        h("div", { class: "optrow" }, ...LV.map(([n, v, k]) => h("button", { class: "optcard" + (rushLv === v ? " on" : ""), onclick: () => { rushLv = v; sfx.ui(); draw(); } }, h("b", {}, n + " bot"), h("span", {}, `Score ×${k}`)))),
        h("div", { class: "lbl" }, "2 · Scoring"),
        rules("Points per action", [["Point you win", "+120"], ["Hit", "+6"], ["Smash", "+35"], ["PERFECT hit", "+25"], ["Swerve", "+10"], ["Longest rally", "+15 per shot"], ["Point you lose", "−40", "neg"], ["Opponent multiplier", `×${LV.find((l) => l[1] === rushLv)[2]}`, "mul"]]),
        footer([h("small", {}, "Opponent"), h("b", {}, `${LV.find((l) => l[1] === rushLv)[0]} bot · ${RUSH_T / 60} min · score ×${LV.find((l) => l[1] === rushLv)[2]}`)],
          h("button", { class: "btn start big", onclick: () => go({ size: 1, level: rushLv, points: 99, timeLimit: RUSH_T, sim: { mode: "rush" } }) }, "Start challenge")));
    } else if (sel === "simu") {
      const list = simuWeek(), all = list.every((o) => S.simu.done[o.id]);
      main = h("div", { class: "ev-body" }, hero(C, "Weekly objectives", "Tactical Simulacra", "Six training simulations with a goal each. Complete them for Yen, pass XP and tokens; finish all six for a bonus.", h("div", { class: "muted" }, ends)),
        ...list.map((o) => {
          const done = S.simu.done[o.id], got = S.simu.got[o.id];
          return h("div", { class: "simu" + (done ? " done" : "") },
            h("div", {}, h("b", {}, o.text), h("div", { class: "muted", style: "font-size:12px" }, rwText(SIMU_RW))),
            done && !got ? h("button", { class: "btn gold sm", onclick: () => { update((q) => { const s = sim(q).simu; if (s.done[o.id] && !s.got[o.id]) { s.got[o.id] = 1; giveAll(q, SIMU_RW); } }); sfx.summon(2); redraw(); } }, "Claim")
              : got ? h("span", { class: "chip" }, "✓ Done") : h("button", { class: "btn sm start", onclick: () => go({ ...o.cfg, sim: { mode: "simu", id: o.id } }) }, "Start"));
        }),
        h("div", { class: "simu all" + (all ? " done" : "") }, h("div", {}, h("b", {}, "All six complete"), h("div", { class: "muted", style: "font-size:12px" }, rwText(SIMU_ALL))),
          all && !S.simu.all ? h("button", { class: "btn gold sm", onclick: () => { update((q) => { const s = sim(q).simu; if (!s.all) { s.all = true; giveAll(q, SIMU_ALL); } }); sfx.summon(3); redraw(); } }, "Claim") : S.simu.all ? h("span", { class: "chip" }, "✓ Claimed") : null));
    } else if (sel === "camp") {
      main = campBody(S, redraw, C);
    }
    // detail: the hero becomes the left column, everything else sits in the right panel
    const left = main.querySelector(".sd-left"); left?.remove();
    main.classList.add("sd-right");
    page.append(head, h("div", { class: "sd-wrap" + (sel === "camp" ? " camp" : ""), style: `--ec:${C}` }, left || h("div"), main));
    restore();
    function restore() { for (const [cls, t, l] of keep) { const e = [...page.querySelectorAll("*")].find((x) => x.className === cls); if (e) { e.scrollTop = t; e.scrollLeft = l; } } }
  };

  // Stamp Campaign (like WuWa's Lollo Campaign): a real prize wheel in the middle / left, the stamp tasks on the side
  const campBody = (S, redraw, C) => {
    const Cm = S.camp, n = WHEEL.length, seg = 360 / n, tot = WHEEL.reduce((a, [w]) => a + w, 0);
    const cols = ["#ff8fc7", "#fff0f7", "#ffc2e0"];
    const grad = `conic-gradient(${WHEEL.map((_, i) => `${cols[i % 3]} ${i * seg}deg ${(i + 1) * seg}deg`).join(", ")})`;
    const disc = h("div", { class: "wl-disc", style: `background:${grad};transform:rotate(${wheelRot}deg)` },
      ...WHEEL.map(([w, g], i) => h("div", { class: "wl-lab" + (Cm.lastSpin === i ? " hit" : ""), style: `transform:rotate(${(i + 0.5) * seg}deg)`, title: `${Math.round(w / tot * 100)}% · ${rwText(g)}` },
        h("div", { class: "wl-in" }, g.xp ? h("span", { class: "sd-rwt" }, "XP") : g.tok ? h("span", { class: "sd-rwt tok" }, "TOK") : rewardArt(g, "wl-art", 30),
          h("small", {}, g.xp ? `${g.xp} XP` : g.tok ? `${g.tok} tok` : g.yen ? `¥${g.yen}` : rewardName(g).replace(/ ×/, " ×"))))));
    const msg = h("div", { class: "wl-msg" + (spinMsg ? " on" : "") }, spinMsg || "Spend 1 stamp per spin");
    const spinBtn = h("button", { class: "btn start wl-go", disabled: Cm.stamps < 1 || spinning, onclick: () => {
      if (spinning) return;
      let i = -1; update((q) => { const c = sim(q).camp; if (c.stamps < 1) return; c.stamps--; i = spinWheel(q); c.lastSpin = i; c.wheel++; });
      if (i < 0) return;
      spinning = true; spinMsg = ""; sfx.ui();
      const want = 360 - (i + 0.5) * seg + (Math.random() - 0.5) * seg * 0.6;   // land the prize under the pointer at the top
      const from = wheelRot; wheelRot = from + 360 * 6 + (((want - from) % 360) + 360) % 360;
      disc.querySelectorAll(".wl-lab.hit").forEach((e) => e.classList.remove("hit"));
      spinBtn.disabled = true; msg.textContent = "Spinning…"; msg.classList.remove("on");
      requestAnimationFrame(() => { disc.style.transition = "transform 4.2s cubic-bezier(.12,.72,.08,1)"; disc.style.transform = `rotate(${wheelRot}deg)`; });
      // a tick for every segment that passes the pointer (slows down with the wheel)
      let last = 0; const t0 = performance.now(), tick = () => { const k = Math.min(1, (performance.now() - t0) / 4200), e = 1 - Math.pow(1 - k, 3.2), a = (from + (wheelRot - from) * e) / seg | 0; if (a !== last) { last = a; sfx.hit?.(0.15, 0); } if (k < 1 && page.isConnected) requestAnimationFrame(tick); }; tick();
      setTimeout(() => { spinning = false; spinMsg = "You won " + rwText(WHEEL[i][1]) + "!"; sfx.summon(3); if (page.isConnected) redraw(); }, 4400);
    } }, "Spin");
    const wheel = h("div", { class: "wl-box" },
      h("div", { class: "wl-wheel" }, h("div", { class: "wl-rim" }), disc, h("div", { class: "wl-hub" }, h("b", {}, String(Cm.stamps)), h("small", {}, "stamps")), h("div", { class: "wl-ptr" })),
      msg, spinBtn);
    const task = (title, sub, act) => h("div", { class: "simu cp-task" }, h("div", {}, h("b", {}, title), h("div", { class: "muted", style: "font-size:12px" }, sub)), act);
    const side = h("div", { class: "cp-side" },
      h("div", { class: "ev-tag", style: `--ec:${C}` }, "Daily · Lollo-style campaign"), h("div", { class: "ev-name", style: `--ec:${C}` }, "Stamp Campaign"),
      h("div", { class: "sd-line", style: `--ec:${C}` }, h("i"), h("b"), h("i")),
      h("div", { class: "sd-text" }, "Finish today's tasks for stamps; every stamp is one spin of the wheel. New tasks every day, and the campaign (unspent stamps too) restarts every Monday."),
      h("div", { class: "sd-rwl" }, "Today's tasks"),
      task("Daily stamp", "1 stamp, once a day", Cm.login ? h("span", { class: "chip" }, "✓ Claimed") : h("button", { class: "btn gold sm", onclick: () => { update((q) => { const c = sim(q).camp; if (!c.login) { c.login = true; c.stamps++; } }); sfx.summon(1); redraw(); } }, "Claim")),
      ...Cm.tasks.map((t) => { const T = TK[t.id]; return task(T.text, `${t.n}/${T.n} · ${T.st} stamp${T.st > 1 ? "s" : ""}`,
        t.done && !t.got ? h("button", { class: "btn gold sm", onclick: () => { update((q) => { const x = sim(q).camp.tasks.find((y) => y.id === t.id); if (x && x.done && !x.got) { x.got = true; sim(q).camp.stamps += T.st; } }); sfx.summon(1); redraw(); } }, "Claim")
          : t.got ? h("span", { class: "chip" }, "✓") : h("span", { class: "cp-bar" }, h("i", { style: `width:${Math.min(100, t.n / T.n * 100)}%` }))); }),
      h("div", { class: "muted", style: "font-size:12px" }, `Spins this week: ${Cm.wheel}`));
    return h("div", { class: "ev-body cp-body" }, wheel, side);
  };

  draw();
  host.append(page);
  return api;
}

// Virtual Crisis builder (used on the Simulation page and Play → Challenge)
export function crisisBody(st, S, go, redraw, hero) {
  const mods = new Set(st.mods), k = crisisK(st.mods), sc = crisisScore(st.mods, st.foe);
  const toggle = (id) => { if (mods.has(id)) mods.delete(id); else mods.add(id); st.mods = [...mods]; sfx.ui(); redraw(); };
  const card = (m) => h("button", { class: "mod" + (mods.has(m.id) ? " on" : "") + (m.k < 0 ? " easy" : ""), onclick: () => toggle(m.id) },
    h("div", { class: "mod-k" }, (m.k > 0 ? "+" : "") + Math.round(m.k * 100) + "%"), h("b", {}, m.name), h("span", {}, m.text));
  const foeSeg = h("div", { class: "seg" }, ...[["Bot", "bot"], ["Boss", "boss"]].map(([n, v]) => h("button", { class: st.foe === v ? "on" : "", onclick: () => { st.foe = v; redraw(); } }, n)));
  const pickFoe = st.foe === "bot"
    ? h("div", { class: "seg" }, ...LEVELS.map(([n, v]) => h("button", { class: st.level === v ? "on" : "", onclick: () => { st.level = v; redraw(); } }, n)))
    : h("div", { class: "seg wrap" }, ...liveBosses().map((id) => h("button", { class: st.boss === id ? "on" : "", onclick: () => { st.boss = id; redraw(); } }, BOSSES[id].name)));
  const start = () => go(st.foe === "boss" ? { size: 1, level: BOSSES[st.boss].level, boss: st.boss, mods: [...mods], crisis: true } : { size: 1, level: st.level, mods: [...mods], crisis: true });
  const top = h("div", { class: "crisis-sum" },
    h("div", {}, h("small", {}, "Yen & pass XP"), h("b", { class: k >= 1 ? "up" : "down" }, `×${k.toFixed(2)}`), h("em", {}, "what this match pays")),
    h("div", {}, h("small", {}, "Crisis score"), h("b", {}, String(sc)), h("em", {}, `% of hard modifiers on${st.foe === "boss" ? " × 1.5 (boss)" : ""}; counts if you win`)),
    S ? h("div", {}, h("small", {}, "Weekly best"), h("b", {}, String(S.crisis.best)), h("em", {}, "highest Crisis score you won with")) : null,
    h("button", { class: "btn start big", onclick: start }, "Start challenge"));
  return h("div", { class: "ev-body" },
    hero ? hero("#ff4d6d", "Modifiers", "Virtual Crisis", "Pick an opponent and stack modifiers. Harder ones raise the Yen and pass XP you earn (and your Crisis score when you win); easier ones lower them.") : null,
    h("div", { class: "lbl" }, "1 · Opponent"), h("div", { class: "row", style: "justify-content:flex-start;gap:12px;flex-wrap:wrap" }, foeSeg, pickFoe), top,
    h("div", { class: "lbl" }, "Harder modifiers · the % is added to your Yen / XP and to your Crisis score"), h("div", { class: "modgrid" }, ...MODS.filter((m) => m.k > 0).map(card)),
    h("div", { class: "lbl" }, "Easier modifiers · the % is taken off your Yen / XP"), h("div", { class: "modgrid" }, ...MODS.filter((m) => m.k < 0).map(card)));
}
