// Elite Four on the Simulation page (modes.js calls these) + the end-screen pieces: the match config of a fight, the hub centre
// piece (run strip), the stage (locked door / item pick / next fight, run panel, Hall of Fame list), reward rows, rules text,
// result bookkeeping and the Hall of Fame ceremony. Every choice is explained in one sentence.
import { h } from "../ui.js";
import { profile, update } from "../save.js";
import { SKILL, skillGlyph } from "../skills.js";
import { lookPic } from "../portrait.js";
import { normalizeLook } from "../looks.js";
import { E4, E4_RULES, ITEMS, E4_RW, E4_CLEAR, CHAMP_TITLE, CHAMP_TRAIL } from "./config.js";
import { doorOpen, startRun, pickItem, fightMods, recordFight, abandonRun, doneAll } from "./logic.js";
import { replayTok, hazardText, firstElite, replayBoost, replayYen, replayOpen, eliteRound } from "../gym/replay.js";
import { replaySeg, techNote, replayPitch } from "../gym/page.js";
import { eliteCrest, itemSvg, leagueSvg } from "./art.js";
import { loadGymProps } from "../gym/props.js";
import { badges } from "../gym/logic.js";
import { gymAudio } from "../gym/audio.js";
import { ELITE_NEED } from "../gym/config.js";
import "./elite.css";

const el = (html, cls = "", tag = "span") => { const e = h(tag, { class: cls }); e.innerHTML = html; return e; };
const plural = (n, a, b = a + "s") => `${n} ${n === 1 ? a : b}`;
const dateText = (t) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

// ---------------------------------------------------------------- one fight of the run (fresh hazard seed each time)
export function eliteCfg(i, run) {
  const M = E4[i], R = E4_RULES[M.id], fm = fightMods(run), round = run?.round || 0, B = replayBoost(round, M);
  return { type: "casual", size: 1, level: B.level, points: M.pts, arena: M.arena, foeName: M.leader, foeSkill: M.skill, foeOmni: M.omni, foeLook: M.look, foeModel: M.model,
    foeAwk: R.kind === "awaken" ? R.awk0 : 0, foeMul: B.foeMul, foeSmash: B.foeSmash, round, ...(fm.mul ? { myMul: fm.mul } : {}), ...(fm.start ? { startScore: [fm.start, 0] } : {}),
    gym: M.id, gymSeed: (Math.random() * 2147483647) | 0, e4: { items: (run?.items || []).slice(), lives: run?.lives ?? 1 },
    sim: { mode: "elite", at: i, ...(round ? { round } : {}) }, rewardLabel: `Elite Four: ${M.leader}` };
}
export const eliteGo = (go, i, run) => loadGymProps().then(() => go(eliteCfg(i, run)));

// ---------------------------------------------------------------- hub (modes.infoOf / centerOf)
export function eliteInfo(E, G) {
  const open = doorOpen(G), run = E.run;
  return { desc: `The Pokémon League. Four Elite trainers and the Champion, one after another, with ONE life: lose once and the run starts over at Will. After every win, pick 1 of 3 items for the next fight. Every room has its own court rule. ${open ? "The door is open." : `Earn all ${ELITE_NEED} gym badges to open the door.`}`,
    rows: [["Door", open ? "Open" : `Locked (${badges(G)}/${ELITE_NEED} badges)`], ["Current run", run ? `${E4[run.at].leader} · ${plural(run.lives, "life", "lives")}${run.revive ? " + Revive" : ""}${run.round ? ` · Round ${run.round}` : ""}` : "Not started"],
      ["Season best", E.champ ? `Champion ×${E.clears}` : `${E.best}/${E4.length} beaten`],
      ["Replay", replayOpen(E) ? `Round ${eliteRound(E)} is open` : "Become Champion to unlock"]],
    replay: replayOpen(E) ? { n: eliteRound(E), text: replayPitch(eliteRound(E), "Beat all five again in one run") } : null };
}
export const eliteProgress = (E) => (E.champ ? `Champion this season (${E.clears}×)` : `Best run ${E.best}/${E4.length}`);
export const eliteDesc = "Four Elite trainers and the Champion in one run with one life. Pick an item after every win. Needs all eight gym badges.";

// the run strip: five crests on a rail, beaten ones stamped, the current one pulsing (hub centre piece + stage header)
export function runStrip(E, big = false) {
  const run = E.run, at = run ? run.at : -1;
  const strip = h("div", { class: "e4-strip" + (big ? " big" : "") });
  E4.forEach((M, i) => {
    const done = run ? i < at : false, cur = i === at, best = !run && i < E.best;
    if (i) strip.append(h("i", { class: "e4-rail" + (done ? " done" : "") }));
    strip.append(h("div", { class: "e4-node" + (done ? " done" : "") + (cur ? " cur" : "") + (best ? " best" : "") + (i === 4 ? " champ" : ""), style: `--gc:${M.color};--gc2:${M.color2}` },
      el(eliteCrest(i + 1, big ? 64 : 48, done || cur || best), "e4-crest", "div"),
      h("b", {}, M.leader), h("small", {}, i === 4 ? "Champion" : M.type), done ? h("em", { class: "e4-stamp" }, "DEFEATED") : null));
  });
  return strip;
}
// lives (hearts), Revive token, this fight's items
export function runBits(run) {
  if (!run) return h("div", { class: "e4-bits" }, h("span", { class: "e4-none" }, "No run in progress"));
  const hearts = h("span", { class: "e4-lives", title: "Lives: a loss costs one; at 0 the run ends" }, ...Array.from({ length: run.lives }, () => h("i", { class: "e4-heart" })), h("b", {}, plural(run.lives, "life", "lives")));
  return h("div", { class: "e4-bits" }, hearts,
    run.revive ? h("span", { class: "e4-tok", title: ITEMS.revive.text }, el(itemSvg("revive", 22)), "Revive ready") : run.revUsed ? h("span", { class: "e4-tok used" }, "Revive used") : null,
    ...run.items.map((id) => h("span", { class: "e4-tok", style: `--ic:${ITEMS[id].color}`, title: ITEMS[id].text }, el(itemSvg(id, 22)), ITEMS[id].name)));
}
export function eliteCenter(E, G, open) {
  const run = E.run, door = doorOpen(G);
  return [h("div", { class: "e4-hub", onclick: open, title: "Open the Elite Four" }, el(leagueSvg(70), "e4-hub-em", "div"), runStrip(E, true), runBits(run)),
    h("div", { class: "wl-msg" }, !door ? `The League's door opens with all ${ELITE_NEED} gym badges (${badges(G)}/${ELITE_NEED})` : run ? (run.offer ? "Choose your item, then face " + E4[run.at].leader : `Next: ${E4[run.at].leader}`) : E.champ ? `You are the Champion! Replay Round ${eliteRound(E)} is open` : "Start your run at Will")];
}

// ---------------------------------------------------------------- stage
// api: { go, tilesOf, darkPill, rwBtn, redraw }
export function eliteStage(E, G, api) {
  const door = doorOpen(G), run = E.run;
  const body = h("div", { class: "e4-stage" });
  const side = h("div", { class: "e4-side" },
    h("div", { class: "e4-sidehead" }, el(leagueSvg(54), "", "div"), h("div", {}, h("b", {}, "Pokémon League"), h("small", {}, door ? "Door open" : `Locked · ${badges(G)}/${ELITE_NEED} badges`))),
    h("div", { class: "e4-sec" }, run?.round ? `This run · Round ${run.round}` : "This run"), runBits(run),
    run?.picks.length ? h("div", { class: "e4-picks" }, h("small", {}, "Items picked"), h("div", {}, ...run.picks.map((id) => el(itemSvg(id, 30), "e4-pk", "span")))) : null,
    run ? (() => { let armed = false; const b = api.darkPill("Abandon run", () => {   // two clicks: the first one asks
      if (!armed) { armed = true; b.textContent = "Click again: end this run"; setTimeout(() => { armed = false; b.textContent = "Abandon run"; }, 2500); return; }
      update((p) => abandonRun(p.sim.elite)); api.redraw(); }); return b; })() : null,
    h("div", { class: "e4-sec" }, "Hall of Fame"), fameList(E));
  let main;
  if (!door) main = lockedDoor(G);
  else if (run?.offer) main = pickView(run, api);
  else main = fightView(E, run, api);
  body.append(h("div", { class: "e4-main" }, runStrip(E), main), side);
  return { icon: "Combat", title: "Elite Four", sub: run ? `Run: ${E4[run.at].leader} next · ${plural(run.lives, "life", "lives")}` : door ? "One life · five fights" : "Locked", right: api.rwBtn ? [api.rwBtn] : [], body };
}
function lockedDoor(G) {
  const b = badges(G);
  return h("div", { class: "e4-door" }, h("div", { class: "e4-gate" }, h("i", { class: "e4-gl" }), h("i", { class: "e4-gr" }), el(leagueSvg(96), "e4-gem", "div"), h("div", { class: "e4-lock" }, "🔒")),
    h("b", {}, "The League's door is shut"), h("span", {}, `Earn all ${ELITE_NEED} gym badges this pass season to open it. You have ${b}.`),
    h("div", { class: "e4-badgebar" }, h("i", { style: `width:${(b / ELITE_NEED) * 100}%` })));
}
let replayTab = true;   // Champion, no run going: start a replay round or a normal run
function fightView(E, run, api) {
  const i = run ? run.at : 0, M = E4[i], R = E4_RULES[M.id];
  const canRe = replayOpen(E), round = run ? run.round || 0 : canRe && replayTab ? eliteRound(E) : 0, k = Math.round(replayBoost(round, M).foeMul.move * 100) / 100;
  const techs = (M.omni || [M.skill]).map((id) => SKILL[id]).filter(Boolean);
  const portrait = lookPic(M.id, normalizeLook(M.look), M.color, 120, "e4-por", el(eliteCrest(i + 1, 96)));
  const start = () => {
    if (!run) update((p) => startRun(p.sim.elite, (Math.random() * 2147483647) | 0, round));
    eliteGo(api.go, i, profile().sim.elite.run);
  };
  const got = E.got.includes(i);
  return h("div", { class: "e4-foe", style: `--gc:${M.color};--gc2:${M.color2}` },
    h("div", { class: "e4-foe-art" }, portrait, h("span", { class: "e4-seat" }, M.seat)),
    h("div", { class: "e4-foe-tx" },
      h("small", {}, `${M.title} · ${M.type} type`), h("h2", {}, M.leader), h("q", {}, M.taunt),
      h("div", { class: "e4-rule" }, h("em", {}, "COURT RULE"), h("span", {}, M.rule)),
      h("div", { class: "e4-techs" }, ...techs.map((S) => h("div", { class: "e4-tech" }, skillGlyph(S.id, 30), h("div", {}, h("b", {}, `${S.mon}: ${S.name}`), h("span", {}, S.text))))),
      M.omni ? h("div", { class: "e4-note" }, "Two techniques: after each use he switches to the other one.") : null,
      h("div", { class: "e4-stat" }, `${round ? `Round ${round} · ` : ""}Nightmare bot ×${k} speed / reach / power${techNote(round)}${round ? ` · ${hazardText(M.id, R, round)}` : ""} · first to ${M.pts}${R.kind === "awaken" ? (round ? "" : " · awakens twice") : ""}`),
      canRe && !run ? replaySeg(replayTab, eliteRound(E), (v) => { replayTab = v; api.redraw(); }) : null,
      round ? h("div", { class: "e4-note" }, `Clear this run to open round ${round + 1}. Every member gets stronger each round. Wins pay ×${replayYen(round)} Yen and ${replayTok(round)} tokens (round ${round + 1}: ×${replayYen(round + 1)} and ${replayTok(round + 1)}).`) : h("div", { class: "e4-rw" }, h("small", {}, got ? "Reward (claimed this season)" : "First win this season pays"), api.tilesOf(E4_RW[i], got)),
      h("div", { class: "e4-go" },
        h("button", { class: "btn start big", onclick: start }, run ? (i === 4 ? "Challenge the Champion" : `Fight ${M.leader}`) : round ? `Start round ${round}` : "Start the run"),
        h("span", {}, run ? (run.items.length ? `Your items: ${run.items.map((id) => ITEMS[id].name).join(" + ")}` : "No item for this fight") : "One life. Lose once and you start again at Will."))));
}
// pick 1 of 3: cards deal in, the chosen one flips up and glows, the rest fall away; then the save is updated
function pickView(run, api) {
  const next = E4[run.at];
  const row = h("div", { class: "e4-cards" });
  let busy = false;
  run.offer.forEach((id, k) => {
    const I = ITEMS[id], rare = id === "fullrestore" || id === "revive";
    const card = h("button", { class: "e4-card" + (rare ? " rare" : ""), style: `--ic:${I.color};--d:${k * 0.12}s`, onclick: () => {
      if (busy) return; busy = true;
      gymAudio.play("flip"); setTimeout(() => gymAudio.play("item"), 160);
      card.classList.add("picked"); for (const c of row.children) if (c !== card) c.classList.add("gone");
      setTimeout(() => { update((p) => pickItem(p.sim.elite.run, id)); api.redraw(); }, 820);
    } },
      h("i", { class: "e4-cshine" }), rare ? h("span", { class: "e4-rare" }, "RARE") : null,
      el(itemSvg(id, 96), "e4-cart", "div"), h("b", {}, I.name), h("span", {}, I.text),
      h("small", {}, I.next ? "Next fight only" : I.life ? "Rest of the run" : "Once per run"));
    row.append(card);
  });
  return h("div", { class: "e4-pick" }, h("div", { class: "e4-pickh" }, h("b", {}, "Choose 1 item"), h("span", {}, `for the road to ${next.leader}. Items don't carry over to a new run.`)), row);
}
function fameList(E) {
  if (!E.fame.length) return h("div", { class: "e4-fame empty" }, "No Champion yet this season. Be the first.");
  return h("div", { class: "e4-fame" }, ...E.fame.map((F, k) => h("button", { class: "e4-fe", onclick: () => showHallOfFame(F, { n: E.fame.length - k }) },
    h("b", {}, `#${E.fame.length - k}`), h("span", {}, dateText(F.at)), h("span", { class: "e4-fpk" }, ...F.picks.map((id) => el(itemSvg(id, 18)))))));
}

// ---------------------------------------------------------------- rewards, rules, results (modes.js)
export const eliteRewardRows = (E, row) => [{ name: "Elite Four", rows: [...E4.map((M, i) => row(`Beat ${M.leader}${i === 4 ? " (Champion)" : ""} in a run`, E.best, i + 1, E4_RW[i], E.got.includes(i))),
  row(`Become Champion: "${CHAMP_TITLE.name}" title + ${CHAMP_TRAIL.name} trail`, E.champ ? 1 : 0, 1, E4_CLEAR, E.champ)] }];
export const eliteDone = (E) => doneAll(E);
export const eliteRulesText = () => [
  `Needs all ${ELITE_NEED} gym badges of this pass season.`,
  "One run = Will, Koga, Bruno, Karen, then the Champion Lance, in that order. Every one is a Nightmare bot, first to 11.",
  "One life: a loss ends the run and the next one starts again at Will (items don't carry over).",
  "After every win, pick 1 of 3 items: Potion (start 1 point up), X Attack (+10% shot power), X Speed (+10% speed) work for the next fight only; Full Restore (rare) adds a life; Revive replays a lost fight once per run.",
  "Once you are Champion you can replay the run in rounds. Every cleared round makes all five stronger for the next one. Season rewards aren't paid again, but wins pay more Yen and tokens each round.",
  "Every room has a court rule that hits both sides; the member plays around it too.",
  "Each member pays once per pass season; your first clear also gives the Champion title and trail.",
];
// a finished fight (modes.simResult): bookkeeping on the season state + what the end screen shows
export function eliteResult(E, M, won) {
  const r = recordFight(E, M.at, won), m = E4[M.at], out = { lines: [], pay: [], e4: { ...r, at: M.at } };
  if (r.stale || !m) return out;
  if (won) {
    out.lines.push(M.at === 4 ? `Champion ${m.leader} defeated!` : `${m.leader} defeated (${M.at + 1}/${E4.length})`);
    if (r.rw) out.pay.push(r.rw);
    if (M.round && firstElite(E, M.round, M.at)) out.pay.push({ tok: replayTok(M.round) });
    if (r.clear) out.lines.push("Replay rounds unlocked for the Gym Challenge and the Elite Four: stronger every round, more Yen and tokens.");
    if (r.champion) { if (r.round) out.lines.push(`Round ${r.round} cleared! Round ${r.round + 1} is open, and everyone is stronger.`); out.lines.push(r.clear ? `You are the Champion! "${CHAMP_TITLE.name}" title and ${CHAMP_TRAIL.name} trail unlocked.` : "Champion again! Your run is in the Hall of Fame."); if (r.clear) out.pay.push(r.clear); out.e4.fame = E.fame[0]; }
    else out.lines.push(`Pick an item, then face ${E4[M.at + 1].leader}.`);
  } else if (r.revived) out.lines.push(`Revive! The run goes on: face ${m.leader} again.`);
  else if (r.retry) out.lines.push(`You lost a life (${plural(E.run.lives, "life", "lives")} left): face ${m.leader} again.`);
  else out.lines.push(`Run over at ${m.leader}. The next run starts again at Will.`);
  return out;
}

// ---------------------------------------------------------------- Hall of Fame ceremony (end screen after the Champion, or a list entry)
export function showHallOfFame(F, { n = 1, then } = {}) {
  const p = profile();
  const pic = lookPic("me:" + JSON.stringify(p.look || {}), normalizeLook(p.look), "#ffcf6a", 220, "e4-hof-pic", el(leagueSvg(160)));
  const root = h("div", { class: "e4hof" }, h("div", { class: "e4h-rays" }), h("div", { class: "e4h-floor" }),
    h("div", { class: "e4h-box" },
      el(`<svg viewBox="0 0 420 70" width="420" height="70"><text x="210" y="52" text-anchor="middle" font-family="'RR Display', sans-serif" font-size="52" font-weight="700" fill="#ffcf6a" stroke="#3a1a0a" stroke-width="6" paint-order="stroke" letter-spacing="4">HALL OF FAME</text></svg>`, "e4h-title", "div"),
      h("small", { class: "e4h-sub" }, `Pokémon League · clear #${n} this season${F.round ? ` · Round ${F.round}` : ""}`),
      h("div", { class: "e4h-stage" }, h("div", { class: "e4h-ring" }), pic),
      h("h2", {}, p.name || "Champion"), h("div", { class: "e4h-champ" }, CHAMP_TITLE.name),
      h("div", { class: "e4h-rows" },
        h("div", {}, h("span", {}, "Date"), h("b", {}, dateText(F.at))),
        h("div", {}, h("span", {}, "Items picked"), h("b", {}, ...(F.picks.length ? F.picks.map((id) => el(itemSvg(id, 26), "", "i")) : ["none"]))),
        h("div", {}, h("span", {}, "Lives left"), h("b", {}, String(F.lives))),
        h("div", {}, h("span", {}, "Defeated"), h("b", {}, ...E4.map((M, i) => el(eliteCrest(i + 1, 26), "", "i"))))),
      h("em", {}, "Click to continue")));
  for (let k = 0; k < 26; k++) root.append(h("i", { class: "e4h-conf", style: `--x:${Math.random() * 100}%;--d:${(Math.random() * 2.5).toFixed(2)}s;--c:${["#ffcf6a", "#d83a3f", "#fff", "#c03a8a", "#3aa8ff"][k % 5]}` }));
  document.body.append(root);
  gymAudio.play("champion");
  let done = false;
  const close = () => { if (done) return; done = true; root.classList.add("out"); setTimeout(() => { root.remove(); then?.(); }, 380); };
  setTimeout(() => root.addEventListener("click", close), 900);
}
