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
  { n: "I", level: 0.4, mul: 0.85, pts: 7, r: { yen: 300 } },
  { n: "II", level: 0.85, mul: 0.95, pts: 9, r: { yen: 500, spins: 1 } },
  { n: "III", level: 0.85, mul: 1, pts: 11, r: { yen: 700, scrolls: 1 } },
  { n: "IV", level: 1, mul: 1.08, pts: 11, r: { yen: 1000, lucky: 1 } },
  { n: "V", level: 1, mul: 1.16, pts: 11, r: { yen: 1500, scrolls: 2 } },
  { n: "VI", level: 1, mul: 1.25, pts: 11, r: { lucky: 2, scrolls: 2, yen: 2000 } },
];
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

// ================================================================ Endstate Gauntlet: bosses back to back, no repeats
const endBosses = () => liveBosses().filter((id) => !BOSSES[id].behind);
const END_RW = { 3: { scrolls: 1 }, 6: { lucky: 1, yen: 1000 }, 9: { lucky: 2, scrolls: 2 } };
function endCfg(run, racket, skill) {
  const id = endBosses()[run.round - 1], k = 1 + (run.round - 1) * 0.06;
  return { type: "casual", size: 1, level: BOSSES[id].level, boss: id, points: 7, racket, skill, foeMul: { move: k, reach: k, shot: k, cd: 1 / k },
    sim: { mode: "end", round: run.round, racket, skill }, rewardK: k, rewardLabel: `Round ${run.round}` };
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
      if (M.lv > had) { S.holo[M.boss] = M.lv; for (let i = had + 1; i <= M.lv; i++) giveAll(p, HOLO[i].r); rw = HOLO.slice(had + 1, M.lv + 1).map((x) => rwText(x.r)).join(", "); lines.push(`Hologram ${HOLO[M.lv].n} cleared!`); }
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
      const run = S.end.run;
      run.used.rk.push(M.racket); if (M.skill) run.used.sk.push(M.skill);
      if (r.won) {
        lines.push(`Round ${run.round} cleared`);
        if (run.round > S.end.best) { S.end.best = run.round; const g = { yen: 150 * run.round, tok: 10 }; giveAll(p, g); rw = rwText(g); if (END_RW[run.round] && !S.end.got.includes(run.round)) { S.end.got.push(run.round); giveAll(p, END_RW[run.round]); rw += " + " + rwText(END_RW[run.round]); } }
        if (run.round >= endBosses().length) { lines.push("Gauntlet complete!"); S.end.run = null; } else run.round++;
      } else { lines.push(`The gauntlet ends at round ${run.round}`); S.end.run = null; }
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
const NAV = [
  ["crisis", "Virtual Crisis", "#ff4d6d", "Stack modifiers for rewards"],
  ["holo", "Tactical Holograms", "#5ce1ff", "Bosses at six difficulties"],
  ["gate", "Thousand Gates", "#b98cff", "Weekly roguelike run"],
  ["end", "Endstate Gauntlet", "#ffcf5c", "Boss gauntlet, no repeats"],
  ["rush", "Wasteland Rush", "#ff9a3d", "Score attack · 2 minutes"],
  ["simu", "Tactical Simulacra", "#7dffb0", "Weekly objectives"],
  ["camp", "Stamp Campaign", "#ff8fc7", "Daily tasks · prize wheel"],
];
export function openSim(host, play, onChange, start) {
  let sel = start || "crisis", holoBoss = liveBosses()[0], endPick = { rk: null, sk: "" };
  let crisis = { foe: "bot", level: 0.85, boss: liveBosses()[0], mods: [] }, rushLv = 0.4, spinMsg = "";
  const page = h("div", { class: "ppage evpage simpage" });
  const esc = (e) => { if (e.code === "Escape") api.close(); };
  const close = () => { page.remove(); removeEventListener("keydown", esc); };
  addEventListener("keydown", esc);
  const api = { close, wrap: page, body: page };
  const go = (cfg) => { sfx.ui(); play({ type: "casual", ...cfg }); };

  const draw = () => {
    const S = simState(), p = profile(), now = new Date(), nextWeek = weekStart(now); nextWeek.setDate(nextWeek.getDate() + 7);
    const redraw = () => { onChange && onChange(); draw(); };
    const ends = `Resets in ${untilText(nextWeek - now)}`;
    const dots = { camp: S.camp.tasks.filter((t) => t.done && !t.got).length + (S.camp.login ? 0 : 1), simu: simuWeek().filter((o) => S.simu.done[o.id] && !S.simu.got[o.id]).length };
    const nav = h("div", { class: "ev-nav" }, ...NAV.map(([id, name, col, sub]) =>
      h("button", { class: "ev-tab" + (sel === id ? " on" : ""), style: `--ec:${col}`, onclick: () => { sel = id; sfx.ui(); draw(); } },
        h("div", { class: "ev-tn" }, name), h("div", { class: "ev-ts" }, sub), dots[id] ? h("span", { class: "pp-dot" }, String(dots[id])) : null)));
    const hero = (col, tag, name, text, extra) => h("div", { class: "ev-hero" + (extra ? " row2" : ""), style: `--ec:${col}` }, h("div", {}, h("div", { class: "ev-tag" }, tag), h("div", { class: "ev-name" }, name), h("div", { class: "muted" }, text)), extra || null);
    const C = NAV.find((n) => n[0] === sel)[2];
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
          h("div", { class: "holo-r" }, done ? "✓ Cleared" : rwText(L.r)),
          h("button", { class: "btn sm" + (done ? "" : " hot"), disabled: !open, onclick: () => go(holoCfg(holoBoss, i)) }, done ? "Replay" : "Fight"));
      }));
      main = h("div", { class: "ev-body" }, hero(C, "Boss challenges", "Tactical Holograms", "Every boss as a hologram at six difficulties. Clear one to open the next; each first clear pays once."), grid,
        h("div", { class: "lbl" }, B.name + " · " + B.title), levels);
    } else if (sel === "gate") {
      const run = S.gate.run;
      const track = h("div", { class: "gate-track" }, ...Array.from({ length: GATE_FLOORS }, (_, i) => {
        const f = i + 1, cur = run && run.floor === f, done = run ? f < run.floor : f <= S.gate.best;
        return h("div", { class: "gate-f" + (f % 5 === 0 ? " boss" : "") + (cur ? " cur" : "") + (done ? " done" : "") }, String(f));
      }));
      let body;
      if (!run) body = h("div", { class: "col", style: "gap:10px;align-items:flex-start" },
        h("div", {}, `Best this week: gate ${S.gate.best} / ${GATE_FLOORS}`),
        h("button", { class: "btn hot", onclick: () => { update((q) => { sim(q).gate.run = { floor: 1, lives: 2, bless: [], offer: pick3(), picked: false }; }); sfx.summon(1); draw(); } }, S.gate.best ? "Start a new run" : "Enter the Gates"));
      else if (!run.picked) body = h("div", { class: "col", style: "gap:10px" },
        h("div", { class: "lbl" }, `Gate ${run.floor} · choose a blessing`),
        h("div", { class: "bless-row" }, ...run.offer.map((id) => h("button", { class: "bless", onclick: () => { update((q) => { const R = sim(q).gate.run; R.bless.push(id); if (id === "life") R.lives++; R.picked = true; }); sfx.summon(2); draw(); } },
          h("b", {}, BL[id].name), h("span", {}, BL[id].text)))));
      else {
        const foe = gateCfg(run);
        body = h("div", { class: "col", style: "gap:10px;align-items:flex-start" },
          h("div", { class: "lbl" }, `Gate ${run.floor}: ${foe.boss ? BOSSES[foe.boss].name : LEVELS.find(([, l]) => l === foe.level)?.[0] + " bot"} · first to 5`),
          h("div", {}, "Lives: ", "♥".repeat(run.lives)),
          h("button", { class: "btn hot", onclick: () => { update((q) => { const R = sim(q).gate.run; if (R) R.picked = true; }); go(gateCfg(run)); } }, "Enter gate " + run.floor),
          h("button", { class: "btn sm", onclick: () => { if (confirm("Abandon this run?")) { update((q) => { sim(q).gate.run = null; }); draw(); } } }, "Abandon run"));
      }
      // after each cleared floor a fresh offer waits (picked = false)
      main = h("div", { class: "ev-body" }, hero(C, "Weekly · roguelike", "Thousand Gates", "Fifteen gates of dreams, one continuous run. Every gate is a short match (first to 5); a boss guards every fifth. Before each gate, choose 1 of 3 blessings: they last the whole run. Lose a gate and you lose a life.", h("div", { class: "muted" }, ends)),
        track, run ? h("div", { class: "bless-have" }, "Blessings: ", ...(run.bless.length ? run.bless.map((b) => h("span", { class: "chip" }, BL[b].name)) : [h("span", { class: "muted" }, "none yet")])) : null, body,
        h("div", { class: "muted", style: "font-size:13px" }, `Rewards: Yen for every new best gate, plus ${Object.entries(GATE_RW).map(([f, g]) => `gate ${f}: ${rwText(g)}`).join(" · ")} (once a week).`));
    } else if (sel === "end") {
      const run = S.end.run, list = endBosses();
      const inv = p.inv || {}, own = p.skills || {};
      let body;
      if (!run) body = h("div", { class: "col", style: "gap:10px;align-items:flex-start" }, h("div", {}, `Best this week: round ${S.end.best} / ${list.length}`),
        h("button", { class: "btn hot", onclick: () => { update((q) => { sim(q).end.run = { round: 1, used: { rk: [], sk: [] } }; }); endPick = { rk: null, sk: "" }; sfx.summon(1); draw(); } }, "Start the gauntlet"));
      else {
        const id = list[run.round - 1], B = BOSSES[id];
        const rks = Object.keys(inv).filter((k) => inv[k] && RACKET[k] && !run.used.rk.includes(k)).sort((a, b) => RARITY[RACKET[b].rarity].tier - RARITY[RACKET[a].rarity].tier);
        const sks = Object.keys(own).filter((k) => own[k] && SKILL[k] && !run.used.sk.includes(k));
        if (!rks.includes(endPick.rk)) endPick.rk = rks[0] || "practice";
        if (endPick.sk && !sks.includes(endPick.sk)) endPick.sk = "";
        body = h("div", { class: "col", style: "gap:10px" },
          h("div", { class: "lbl" }, `Round ${run.round} / ${list.length}: ${B.name} · stats ×${(1 + (run.round - 1) * 0.06).toFixed(2)}`),
          h("div", { class: "muted", style: "font-size:13px" }, "Pick a racket and a technique you haven't used in this run."),
          h("div", { class: "pickrow" }, ...rks.slice(0, 40).map((k) => h("button", { class: "pick" + (endPick.rk === k ? " on" : ""), title: RACKET[k].name, onclick: () => { endPick.rk = k; sfx.ui(); draw(); } }, racketIcon(RACKET[k]), h("small", {}, RACKET[k].name)))),
          h("div", { class: "pickrow" }, h("button", { class: "pick" + (!endPick.sk ? " on" : ""), onclick: () => { endPick.sk = ""; draw(); } }, h("small", {}, "No technique")),
            ...sks.map((k) => h("button", { class: "pick" + (endPick.sk === k ? " on" : ""), title: SKILL[k].name, onclick: () => { endPick.sk = k; sfx.ui(); draw(); } }, skillGlyph(k, 26), h("small", {}, SKILL[k].name)))),
          h("div", { class: "row", style: "justify-content:flex-start" },
            h("button", { class: "btn hot", onclick: () => go(endCfg(run, endPick.rk, endPick.sk)) }, `Fight ${B.name}`),
            h("button", { class: "btn sm", onclick: () => { if (confirm("End this gauntlet run?")) { update((q) => { sim(q).end.run = null; }); draw(); } } }, "End run")),
          run.used.rk.length ? h("div", { class: "muted", style: "font-size:12px" }, "Used: ", [...run.used.rk.map((k) => RACKET[k]?.name), ...run.used.sk.map((k) => SKILL[k]?.name)].join(", ")) : null);
      }
      main = h("div", { class: "ev-body" }, hero(C, "Weekly · boss gauntlet", "Endstate Gauntlet", "Every boss, one after another, each stronger than the last. A racket or technique you use in one round is locked for the rest of the run, so build a deep collection.", h("div", { class: "muted" }, ends)),
        h("div", { class: "gate-track" }, ...list.map((id, i) => h("div", { class: "gate-f boss" + (run && run.round === i + 1 ? " cur" : "") + ((run ? i + 1 < run.round : i + 1 <= S.end.best) ? " done" : ""), title: BOSSES[id].name, style: `--bc:${BOSSES[id].color}` }, String(i + 1)))),
        body, h("div", { class: "muted", style: "font-size:13px" }, `Rewards: Yen + tokens for every new best round, plus ${Object.entries(END_RW).map(([f, g]) => `round ${f}: ${rwText(g)}`).join(" · ")} (once a week).`));
    } else if (sel === "rush") {
      main = h("div", { class: "ev-body" }, hero(C, "Weekly · score attack", "Wasteland Rush", `${RUSH_T / 60} minutes on the clock. Points, hits, smashes, PERFECTs, swerves and your longest rally all score; points you give away cost you. Harder bots multiply the score.`, h("div", { class: "muted" }, ends)),
        h("div", { class: "rush-best" }, h("small", {}, "Weekly best"), h("b", {}, S.rush.best.toLocaleString())),
        h("div", { class: "seg" }, ...[["Hard ×1", 0.4], ["Expert ×1.5", 0.85], ["Nightmare ×2", 1]].map(([n, v]) => h("button", { class: rushLv === v ? "on" : "", onclick: () => { rushLv = v; draw(); } }, n))),
        h("button", { class: "btn hot", style: "align-self:flex-start", onclick: () => go({ size: 1, level: rushLv, points: 99, timeLimit: RUSH_T, sim: { mode: "rush" } }) }, "Start the rush"),
        h("div", { class: "rush-ms" }, ...RUSH_RW.map(([need, g], i) => h("div", { class: "rush-m" + (S.rush.got.includes(i) ? " got" : "") }, h("b", {}, need.toLocaleString()), h("span", {}, rwText(g))))),
        h("div", { class: "muted", style: "font-size:13px" }, "Score = 120 per point + 6 per hit + 35 per smash + 25 per PERFECT + 10 per swerve + 15 × longest rally − 40 per point lost."));
    } else if (sel === "simu") {
      const list = simuWeek(), all = list.every((o) => S.simu.done[o.id]);
      main = h("div", { class: "ev-body" }, hero(C, "Weekly objectives", "Tactical Simulacra", "Six training simulations with a goal each. Complete them for Yen, pass XP and tokens; finish all six for a bonus.", h("div", { class: "muted" }, ends)),
        ...list.map((o) => {
          const done = S.simu.done[o.id], got = S.simu.got[o.id];
          return h("div", { class: "simu" + (done ? " done" : "") },
            h("div", {}, h("b", {}, o.text), h("div", { class: "muted", style: "font-size:12px" }, rwText(SIMU_RW))),
            done && !got ? h("button", { class: "btn hot sm", onclick: () => { update((q) => { const s = sim(q).simu; if (s.done[o.id] && !s.got[o.id]) { s.got[o.id] = 1; giveAll(q, SIMU_RW); } }); sfx.summon(2); redraw(); } }, "Claim")
              : got ? h("span", { class: "chip" }, "✓ Done") : h("button", { class: "btn sm", onclick: () => go({ ...o.cfg, sim: { mode: "simu", id: o.id } }) }, "Start"));
        }),
        h("div", { class: "simu all" + (all ? " done" : "") }, h("div", {}, h("b", {}, "All six complete"), h("div", { class: "muted", style: "font-size:12px" }, rwText(SIMU_ALL))),
          all && !S.simu.all ? h("button", { class: "btn hot sm", onclick: () => { update((q) => { const s = sim(q).simu; if (!s.all) { s.all = true; giveAll(q, SIMU_ALL); } }); sfx.summon(3); redraw(); } }, "Claim") : S.simu.all ? h("span", { class: "chip" }, "✓ Claimed") : null));
    } else if (sel === "camp") {
      const Cm = S.camp;
      const wheel = h("div", { class: "wheel" }, ...WHEEL.map(([w, g], i) => h("div", { class: "wh-slot" + (Cm.lastSpin === i ? " hit" : ""), title: `${Math.round(w)}% · ${rwText(g)}` }, rewardArt(g.xp ? { yen: 1 } : g.tok ? { yen: 1 } : g, "wh-art", 30), h("small", {}, g.xp ? `${g.xp} XP` : g.tok ? `${g.tok} tok` : rewardName(g)))));
      main = h("div", { class: "ev-body" }, hero(C, "Weekly campaign", "Stamp Campaign", "Finish today's tasks for stamps, then spend a stamp per spin on the prize wheel. New tasks every day; the campaign (and unspent stamps) restart every Monday.", h("div", { class: "camp-st" }, h("b", {}, String(Cm.stamps)), h("small", {}, "stamps"))),
        h("div", { class: "simu" + (Cm.login ? " done" : "") }, h("div", {}, h("b", {}, "Daily stamp"), h("div", { class: "muted", style: "font-size:12px" }, "1 stamp, once a day")),
          Cm.login ? h("span", { class: "chip" }, "✓ Claimed") : h("button", { class: "btn hot sm", onclick: () => { update((q) => { const c = sim(q).camp; if (!c.login) { c.login = true; c.stamps++; } }); sfx.summon(1); redraw(); } }, "Claim")),
        ...Cm.tasks.map((t) => { const T = TK[t.id]; return h("div", { class: "simu" + (t.got ? " done" : "") },
          h("div", {}, h("b", {}, T.text), h("div", { class: "muted", style: "font-size:12px" }, `${t.n}/${T.n} · ${T.st} stamp${T.st > 1 ? "s" : ""}`)),
          t.done && !t.got ? h("button", { class: "btn hot sm", onclick: () => { update((q) => { const x = sim(q).camp.tasks.find((y) => y.id === t.id); if (x && x.done && !x.got) { x.got = true; sim(q).camp.stamps += T.st; } }); sfx.summon(1); redraw(); } }, "Claim")
            : t.got ? h("span", { class: "chip" }, "✓") : h("span", { class: "muted" }, "in progress")); }),
        h("div", { class: "lbl" }, "Prize wheel"), wheel,
        h("div", { class: "row", style: "justify-content:flex-start;align-items:center" },
          h("button", { class: "btn hot", disabled: Cm.stamps < 1, onclick: () => { let i = -1; update((q) => { const c = sim(q).camp; if (c.stamps < 1) return; c.stamps--; i = spinWheel(q); c.lastSpin = i; c.wheel++; }); if (i >= 0) { spinMsg = "You won " + rwText(WHEEL[i][1]) + "!"; sfx.summon(3); } redraw(); } }, "Spin (1 stamp)"),
          spinMsg ? h("b", { class: "spinmsg" }, spinMsg) : null));
    }
    page.innerHTML = "";
    page.append(h("div", { class: "pp-head" }, h("div", { class: "pp-title" }, h("div", { class: "pp-name" }, "Simulation"), h("div", { class: "pp-season" }, "Endgame modes · rewards reset weekly")),
      h("button", { class: "x", onclick: () => { sfx.ui(); api.close(); } }, "✕")), h("div", { class: "ev-main" }, nav, main));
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
  const top = h("div", { class: "crisis-sum" }, h("div", {}, h("small", {}, "Rewards"), h("b", { class: k >= 1 ? "up" : "down" }, `×${k.toFixed(2)}`)),
    h("div", {}, h("small", {}, "Crisis score"), h("b", {}, String(sc))), S ? h("div", {}, h("small", {}, "Weekly best"), h("b", {}, String(S.crisis.best))) : null,
    h("button", { class: "btn hot", onclick: start }, "Start"));
  return h("div", { class: "ev-body" },
    hero ? hero("#ff4d6d", "Modifiers", "Virtual Crisis", "Pick an opponent and stack modifiers. Harder ones raise the Yen and pass XP you earn (and your Crisis score when you win); easier ones lower them.") : null,
    h("div", { class: "row", style: "justify-content:flex-start;gap:12px;flex-wrap:wrap" }, foeSeg, pickFoe), top,
    h("div", { class: "lbl" }, "Harder (more rewards)"), h("div", { class: "modgrid" }, ...MODS.filter((m) => m.k > 0).map(card)),
    h("div", { class: "lbl" }, "Easier (fewer rewards)"), h("div", { class: "modgrid" }, ...MODS.filter((m) => m.k < 0).map(card)));
}
