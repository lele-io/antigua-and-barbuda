// Gym Challenge on the Simulation page (modes.js calls these): the match config, the route map centre piece, the stage screen
// (Badge Case + the eight gyms, every choice explained in one sentence), the rules list and the result bookkeeping.
import { h } from "../ui.js";
import { tierOf } from "../bot.js";
import { GYMS, RULES, GYM_RW, GYM_ALL, ELITE_NEED } from "./config.js";
import { gymOpen, badges, eliteOpen, nextGym, recordWin, doneAll } from "./logic.js";
import { replayTok, hazardText, replayBoost, replayYen, techUp, replayOpen, gymRound, gymReplayOpen, recordGymReplay } from "./replay.js";
import { badgeSvg, typeSvg } from "./badges.js";
import { loadGymProps } from "./props.js";
import "./gym.css";

const LV = { easy: "Easy", normal: "Normal", hard: "Hard", expert: "Expert", nightmare: "Nightmare" };
export const gymLevelName = (l) => LV[tierOf(l)];   // by bot.js tier, so any level gets its name
// one match vs gym i (a fresh hazard seed every time; "Again" keeps it); round = replay round (0 = the normal gym)
export function gymCfg(i, round = 0) {
  const G = GYMS[i], B = replayBoost(round, G);
  return { type: "casual", size: 1, level: B.level, points: G.pts, arena: G.arena, foeName: G.leader, foeSkill: G.skill, foeLook: G.look, foeModel: G.model,
    foeAwk: RULES[G.id].kind === "awaken" ? RULES[G.id].awk0 : 0, foeMul: B.foeMul, foeSmash: B.foeSmash,
    gym: G.id, gymSeed: (Math.random() * 2147483647) | 0, sim: { mode: "gym", gym: i, ...(round ? { round } : {}) }, round, rewardLabel: `Gym Challenge: ${G.leader}${round ? ` (round ${round})` : ""}` };
}
// start loading the hero props as soon as the event is on screen (the match waits for them: gymGo)
export const warmGym = () => loadGymProps();
export const gymGo = (go, i, round = 0) => loadGymProps().then(() => go(gymCfg(i, round)));

const el = (html, cls = "", tag = "span") => { const e = h(tag, { class: cls }); e.innerHTML = html; return e; };

// ---------------------------------------------------------------- the info column (modes.infoOf)
export function gymInfo(S, E) {
  const n = badges(S), nx = GYMS[nextGym(S)], R = gymRound(S);
  return { desc: `Eight gym leaders, one after another. Every gym has its own arena and one court rule that changes how you play: a wet floor, lightning, bending shots, falling boulders, a vanishing shuttle, hail, fire and a leader who awakens twice. Beat a leader to earn the badge and open the next gym. Eight badges open the Elite Four's door.`,
    rows: [["Badges", `${n}/${GYMS.length}`], ["Next leader", n >= GYMS.length ? "Elite Four: the door is open" : `${nx.leader} · ${nx.type}`],
      ["Replay", replayOpen(E) ? `Round ${R.n} · ${R.at}/${GYMS.length} beaten` : "Beat the Elite Four to unlock"]],
    replay: replayOpen(E) ? { n: R.n, text: replayPitch(R.n, "Beat all eight leaders again") } : null };
}
// the "you can replay this" text on the Simulation page (both events)
export const replayPitch = (n, what) => `${what}. They get stronger every round, and wins pay more: round ${n} pays ×${replayYen(n)} Yen and ${replayTok(n)} tokens a win.`;
export const gymProgress = (S) => `Badges ${badges(S)}/${GYMS.length}`;
export const gymDesc = "Eight gym leaders in order, each with a court rule and a badge. Eight badges open the Elite Four's door.";
export const gymRulesText = () => [
  "Eight gyms in order: win one to earn its badge and open the next. Replay any gym you have opened.",
  "Every gym has one court rule; it hits both sides the same, and the leader plays around it too.",
  "Hazards always warn you first: a ring fills up on the floor (with a sound) about a second before it hits.",
  "Gym 1 is a Normal bot; the last three are Nightmare with boosted speed, reach and shot power (the × on their row).",
  "Each leader uses a technique of their type on about half the shots coming at them.",
  "Beat all eight gyms and the Elite Four to unlock replays: eight leaders in a row again, stronger every round. Season rewards aren't paid again, but wins pay more Yen and tokens each round.",
  `Rewards pay once per pass season; all eight badges pay a bonus. ${ELITE_NEED} badges open the Elite Four's door (its own event: Elite Four).`,
];

// ---------------------------------------------------------------- route map: the eight gyms along a winding road, the League at the end
const PTS = [[8, 78], [22, 60], [12, 38], [30, 22], [50, 34], [62, 58], [80, 70], [88, 44], [92, 14]];
export function gymCenter(S, open, elite) {
  warmGym();
  const b = badges(S), d = "M" + PTS.map(([x, y]) => `${x} ${y}`).join(" L");
  const map = h("div", { class: "gy-map", onclick: open, title: "Open the Gym Challenge" });
  map.append(el(`<svg class="gy-route" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    <path d="${d}" fill="none" stroke="#f4e2a1" stroke-width="1.6" stroke-dasharray="2 2.2" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`, "", "div").firstChild);
  GYMS.forEach((G, i) => {
    const done = i < b, cur = i === b, open_ = gymOpen(S, i);
    const nd = h("div", { class: "gy-node" + (done ? " done" : "") + (cur ? " cur" : "") + (open_ ? " open" : ""), style: `left:${PTS[i][0]}%;top:${PTS[i][1]}%;--gc:${G.color}` },
      el(done ? badgeSvg(i, 34, true) : typeSvg(G.id, 22), "gy-dot", "div"), h("span", {}, `${G.n}. ${G.leader}`), done ? h("i", { class: "gy-stamp" }, "BEATEN") : null);
    map.append(nd);
  });
  const E = PTS[8], eo = eliteOpen(S);
  map.append(h("div", { class: "gy-node elite" + (eo ? " open" : " locked"), style: `left:${E[0]}%;top:${E[1]}%` }, h("div", { class: "gy-dot" }, eo ? "★" : "🔒"), h("span", {}, "Elite Four")));
  return [map, h("div", { class: "wl-msg" }, replayOpen(elite) ? `Replay Round ${gymRound(S).n}: beat all eight again` : b >= GYMS.length ? "Eight badges! The Elite Four's door is open" : `Next: ${GYMS[b].leader}'s ${GYMS[b].type} gym`)];
}

// ---------------------------------------------------------------- stage: Badge Case left, the gyms right
export function badgeCase(S, openElite) {
  const b = badges(S);
  const felt = h("div", { class: "gy-felt" }, ...GYMS.map((G, i) => { const s = h("div", { class: "gy-slot" + (i < b ? " lit" : ""), style: `--gc:${G.color};--d:${i * 0.4}s`, title: i < b ? G.badge : `${G.badge}: beat ${G.leader}` });
    s.innerHTML = badgeSvg(i, 58, i < b); s.append(h("span", { class: "gy-num" }, String(G.n))); return s; }));
  const eo = eliteOpen(S);
  return h("div", { class: "gy-case" }, h("h3", {}, "Badge Case", h("small", {}, `${b}/${GYMS.length} badges`)), felt,
    h("div", { class: "gy-door" + (eo ? " open" : ""), onclick: eo && openElite ? openElite : null, style: eo && openElite ? "cursor:pointer" : "" }, h("div", { class: "gy-dicon" }, eo ? "★" : "🔒"),
      h("div", {}, h("b", {}, "Elite Four"), h("span", {}, eo ? "The door is open: four elite trainers and the Champion, one life. Click to enter." : `Locked: earn all ${ELITE_NEED} badges to open the door.`))));
}
// Normal / Replay switch (both events), only once replays are open
export const techNote = (round) => techUp(round) > 1 ? ` · technique +${Math.round((techUp(round) - 1) * 100)}%` : "";
export const replaySeg = (on, n, pick) => h("div", { class: "seg gy-seg" }, h("button", { class: on ? "" : "on", onclick: () => pick(false) }, "Normal"), h("button", { class: on ? "on" : "", onclick: () => pick(true) }, `Replay · Round ${n}`));
let replayTab = true;   // which of the two lists is up
// one row per gym: leader + type, the rule in one sentence, opponent level, rewards, Fight / Rematch / Locked
export function gymStage(S, { go, tilesOf, darkPill, rwBtn, openElite, E, redraw }) {
  warmGym();
  const b = badges(S), canRe = replayOpen(E), re = canRe && replayTab, R = gymRound(S);
  const rows = GYMS.map((G, i) => {
    const done = re ? i < R.at : i < b, can = re ? gymReplayOpen(S, i) : gymOpen(S, i), next = i === (re ? R.at : b);
    const fight = () => gymGo(go, i, re ? R.n : 0), B = replayBoost(re ? R.n : 0, G), k = Math.round(B.foeMul.move * 100) / 100;
    return h("div", { class: "gy-row" + (can ? "" : " locked") + (next ? " next" : ""), style: `--gc:${G.color};--gc2:${G.color2}` },
      el(badgeSvg(i, 50, done), "gy-rb", "div"),
      h("div", { class: "gy-tt" }, h("b", {}, h("i", {}, `${G.n}.`), `${G.leader}`, el(typeSvg(G.id, 16) + " " + G.type, "gy-chip", "span")),
        h("span", {}, G.rule), h("small", {}, `${gymLevelName(B.level)} bot${k > 1 ? ` ×${k}` : ""}${techNote(re ? R.n : 0)}${re ? ` · ${hazardText(G.id, RULES[G.id], R.n)}` : ""} · first to ${G.pts}`)),
      re ? h("span") : tilesOf(GYM_RW[i], S.got.includes(i)),
      h("div", { class: "wu-tact" }, can ? (done ? (re ? h("span", { class: "wu-on" }, "Beaten") : darkPill("Rematch", fight)) : h("button", { class: "wu-ypill", onclick: fight }, next ? "Challenge" : "Fight")) : h("span", { class: "wu-on" }, "Locked")));
  });
  const roundRow = () => h("div", { class: "gy-row", style: "--gc:#d9b45a;--gc2:#f4e2a1" }, h("div", { class: "gy-rb" }, "★"),
    h("div", { class: "gy-tt" }, h("b", {}, `Round ${R.n}`), h("span", {}, `Beat all eight again to open round ${R.n + 1}. Every leader gets stronger each round. Wins pay ×${replayYen(R.n)} Yen and ${replayTok(R.n)} tokens (round ${R.n + 1}: ×${replayYen(R.n + 1)} and ${replayTok(R.n + 1)}).${R.n > 1 ? ` Rounds cleared: ${R.n - 1}.` : ""}`)), h("span"), h("div", { class: "wu-tact" }));
  const allRow = h("div", { class: "gy-row" + (S.all ? "" : " locked"), style: "--gc:#d9b45a;--gc2:#f4e2a1" }, h("div", { class: "gy-rb" }, "★"),
    h("div", { class: "gy-tt" }, h("b", {}, "All eight badges"), h("span", {}, "Beat every leader this pass season for a bonus.")), tilesOf(GYM_ALL, !!S.all), h("div", { class: "wu-tact" }));
  return { icon: "Combat", title: "Gym Challenge", sub: re ? `Round ${R.n} · ${R.at}/${GYMS.length} beaten` : `${b}/${GYMS.length} badges`, right: rwBtn ? [rwBtn] : [], body: h("div", { class: "gy-stage" }, badgeCase(S, openElite), h("div", { class: "gy-list" }, canRe ? replaySeg(re, R.n, (v) => { replayTab = v; redraw(); }) : null, re ? roundRow() : null, ...rows, re ? null : allRow)) };
}
// reward list rows (modes rewardGroups)
export const gymRewardRows = (S, row) => [{ name: "Gym Challenge", rows: [...GYMS.map((G, i) => row(`Beat ${G.leader} (${G.badge})`, badges(S), i + 1, GYM_RW[i], S.got.includes(i))), row("Earn all eight badges", badges(S), GYMS.length, GYM_ALL, !!S.all)] }];
export const gymDone = (S) => doneAll(S);

// ---------------------------------------------------------------- results (modes.simResult)
export function gymResult(S, M, won) {
  const G = GYMS[M.gym], out = { lines: [], pay: [], next: null, badge: null };
  if (!G || !won) return out;
  if (M.round) {   // a replay round: the round's progress moves and pays its tokens
    const q = recordGymReplay(S, M.round, M.gym);
    out.lines.push(`${G.leader} defeated!`);
    if (q.stale) { out.lines.push("Already beaten this round."); return out; }
    out.pay.push({ tok: replayTok(M.round) });
    if (q.cleared) out.lines.push(`Round ${M.round} cleared! Round ${M.round + 1} is open, and every leader is stronger.`);
    else out.lines.push(`Round ${M.round}: ${M.gym + 1}/${GYMS.length} beaten`);
    out.next = q.cleared ? gymCfg(0, M.round + 1) : gymCfg(M.gym + 1, M.round);
    return out;
  }
  const r = recordWin(S, M.gym);
  if (r.locked) return out;
  out.lines.push(`${G.leader} defeated!`);
  if (r.badge) { out.lines.push(`You earned the ${G.badge} (${badges(S)}/${GYMS.length})`); out.badge = M.gym; }
  if (r.rw) out.pay.push(r.rw);
  if (r.all) { out.pay.push(r.all); out.lines.push("All eight badges! The Elite Four's door is open."); }
  if (M.gym + 1 < GYMS.length) out.next = gymCfg(M.gym + 1);
  return out;
}
