// Race setup on the Steel Ball Run page: map cards (a drawing of each course), format, speed class, rivals, laps, rooms. Small on purpose: the race
// itself (Three.js world, sounds, horses) only downloads when a race starts.
import "./race.css";
import { h } from "../ui.js";
import { STAGES, SPEED, LEVELS, FORMATS, timeOf } from "./stages.js";
import { raceSet, setRaceSet, recOf, CAMS, listReplays, deleteReplay } from "./store.js";

const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`;
// the course from above over the stage's own sky and ground colours
function art(S) {
  const P = S.pts, n = P.length, x = P.map((p) => p[0]), z = P.map((p) => -p[1]), x0 = Math.min(...x), x1 = Math.max(...x), z0 = Math.min(...z), z1 = Math.max(...z), k = Math.min(168 / (x1 - x0), 74 / (z1 - z0)), X = (i) => (100 + (x[(i + n) % n] - (x0 + x1) / 2) * k), Y = (i) => (47 + (z[(i + n) % n] - (z0 + z1) / 2) * k); let d = `M${X(0).toFixed(1)} ${Y(0).toFixed(1)}`;
  for (let i = 0; i < n; i++) d += `C${[X(i) + (X(i + 1) - X(i - 1)) / 6, Y(i) + (Y(i + 1) - Y(i - 1)) / 6, X(i + 1) - (X(i + 2) - X(i)) / 6, Y(i + 1) - (Y(i + 2) - Y(i)) / 6, X(i + 1), Y(i + 1)].map((v) => v.toFixed(1)).join(" ")}`;
  return `<svg viewBox="0 0 200 94" aria-hidden="true"><rect x="-300" width="800" height="94" fill="${S.sky.low}"/><path d="M-300 60Q-250 46 -200 60T-100 58T0 60T100 60T200 56T300 60T500 58V94H-300z" fill="${S.sky.gnd}"/><path d="${d}" fill="none" stroke="#1d1426" stroke-width="9" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#fff6e0" stroke-width="4.500" stroke-linejoin="round"/><circle cx="${X(0)}" cy="${Y(0)}" r="5" fill="#ff5a4a" stroke="#1d1426" stroke-width="2.500"/></svg>`;
}
// every choice says in one plain sentence what it does (owner 2026-12-16: "it doesn't even explain them")
const TYPES = { gp: "Ride laps around one map. First to finish wins.", full: "All nine maps in a row. Most points wins.", tt: "Ride alone and beat your own best time." };
const SPEEDS = ["Slowest horses. Easiest to steer.", "Normal speed. Good for most races.", "Fastest horses. Hard to steer in corners."];
const RIVAL = ["They ride slowly and make mistakes. Rewards ×0.8.", "A fair race. Normal rewards.", "They rarely make mistakes. Rewards ×1.25.", "The best riders there are. Rewards ×1.5."];
// "1 to 1.5 min": a range in half minutes, never an exact number
const half = (s) => Math.max(0.5, Math.round(s / 30) / 2); export const range = ([a, b]) => { const x = half(a), y = Math.max(x + 0.5, half(b)); return y <= 1 ? "Up to 1 min" : `${x} to ${y} min`; };
// shared with the race room (play.js)
export const LAPS = [1, 2, 3, 5].map((v) => [v, String(v)]), ONOFF = [[true, "On"], [false, "Off"]], BUMP = (on) => (on ? "Riders bump and shove each other." : "Riders pass straight through each other."), CAMHINT = (i) => ["Behind your rider.", "Right behind your rider.", "Through your rider's eyes."][i] + " C changes it while you ride.";
export const seg = (list, v, fn) => h("div", { class: "rs-seg" }, ...list.map(([x, n]) => h("button", { class: v === x ? "on" : "", "aria-pressed": String(v === x), onclick: () => fn(x) }, n)));
export const setting = (name, body, hint) => h("div", { class: "rs-opt" }, h("b", {}, name), body, hint ? h("p", {}, hint) : null);
export const pic = (S) => { const e = h("div", { class: "rs-pic" }); e.innerHTML = art(S); return e; };
// the nine maps as picture cards; on = the picked one (-1 = none), fn null = only to look at, info(i) = [line under the name, badge]
export const maps = (on, fn, info) => h("div", { class: "rs-maps" }, ...STAGES.map((s, i) => { const [line, got] = info(i); return h(fn ? "button" : "div", { class: "rs-map" + (fn ? "" : " fix") + (on === i ? " on" : ""), title: s.text, ...(fn ? { "aria-pressed": String(on === i), onclick: () => fn(i) } : {}) }, pic(s), h("div", {}, h("b", {}, `${i + 1}. ${s.name}`), h("span", {}, line)), got ? h("em", {}, got) : null); }));
// Saved replays (results card → Save replay): watch or delete; filled once the list comes out of IndexedDB
function savedList(o) {
  const box = h("section", { class: "rs-part rs-reps" }), fill = () => listReplays().then((list) => {
    box.replaceChildren(h("h3", {}, h("i", {}, "▶"), "Saved replays", h("small", {}, list.length ? "On this device. The newest 25 are kept." : null)), list.length ? h("ul", {}, ...list.map((r) => h("li", {}, h("div", {}, h("b", {}, r.name || STAGES[r.stage]?.name || "Race"), h("span", {}, [r.of > 1 ? `${o.ord(r.place)} of ${r.of}` : "Time Trial", r.t ? fmt(r.t) : "", new Date(r.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })].filter(Boolean).join(" · "))),
      h("button", { class: "btn start", onclick: () => o.watch?.(r.id) }, "Watch"), h("button", { class: "btn", onclick: () => deleteReplay(r.id).then(fill) }, "Delete")))) : h("p", {}, "After a race, press Save replay on the results card to keep it here."));
  }, () => box.replaceChildren(h("p", {}, "Replays can't be saved in this browser."))); fill(); return box;
}
const part = (n, name, note, body) => h("section", { class: "rs-part" }, h("h3", {}, h("i", {}, String(n)), name, note ? h("small", {}, note) : null), body);
export function raceMenu(o) {
  const S = raceSet(), c = { stage: S.map, format: FORMATS.some((f) => f.id === S.format) ? S.format : "gp", cls: S.cls, level: S.level, laps: S.laps, bump: S.bump !== false, cam: S.cam || 0 }, el = h("div", { class: "rs" });
  const save = () => setRaceSet({ map: c.stage, format: c.format, cls: c.cls, level: c.level, laps: c.laps, bump: c.bump, cam: c.cam }), set = (k, v) => { c[k] = v; save(); draw(); };
  const opt = (name, k, list, hint) => setting(name, seg(list, c[k], (v) => set(k, v)), hint);
  let draw = () => {
    const full = c.format === "full", tt = c.format === "tt", M = STAGES[c.stage], best = recOf(c.stage, c.cls).lap, lap = timeOf(c.stage, c.cls), legs = STAGES.map((_, i) => timeOf(i, c.cls, true)), sum = legs.reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]), tot = full ? `${Math.round(sum[0] / 60)} to ${Math.round(sum[1] / 60) + 2} min` : range([lap[0] * c.laps, lap[1] * c.laps]);
    const keep = el.parentElement?.scrollTop, fact = (k, v) => h("div", {}, h("span", {}, k), h("b", {}, v));
    const about = full ? null : h("div", { class: "rs-about" }, pic(M), h("div", {}, h("h4", {}, M.name), h("p", {}, `${M.from} to ${M.to}`), h("div", { class: "rs-facts" }, fact("One lap", range(lap)), fact("Your record lap", best ? fmt(best) : "None yet"), fact("Your best place", o.best[c.stage] ? o.ord(o.best[c.stage]) : "Not raced yet"))));
    el.replaceChildren(
      part(1, "Choose a race type", null, h("div", { class: "rs-types" }, ...FORMATS.map((f) => h("button", { class: "rs-type" + (c.format === f.id ? " on" : ""), "aria-pressed": String(c.format === f.id), onclick: () => set("format", f.id) }, h("b", {}, f.name), h("span", {}, TYPES[f.id]))))),
      part(2, full ? "The route" : "Choose a map", full ? "You ride all nine in this order." : null, h("div", { class: "rs-pick" + (full ? " full" : "") }, about, maps(full ? -1 : c.stage, full ? null : (i) => set("stage", i), (i) => [range(timeOf(i, c.cls, full)) + (full ? "" : " a lap"), o.got(i) ? "Top 3" : ""]))),
      part(3, "Settings", null, h("div", { class: "rs-opts" }, opt("Horse speed", "cls", SPEED.map((s, i) => [i, s.name]), SPEEDS[c.cls]), tt ? null : opt("Rivals", "level", LEVELS.map((s, i) => [i, s.name]), RIVAL[c.level]), full ? null : opt("Laps", "laps", LAPS, `One lap takes ${range(lap).toLowerCase()}.`), tt ? null : opt("Collisions", "bump", ONOFF, BUMP(c.bump)), opt("Camera", "cam", CAMS.map((n, i) => [i, n]), CAMHINT(c.cam)))),
      h("div", { class: "rs-go" },
        h("div", { class: "rs-solo" }, h("div", { class: "rs-sum" }, h("b", {}, full ? "Full Race, all nine maps" : `${FORMATS.find((f) => f.id === c.format).name} on ${M.name}`), h("span", {}, full ? `Takes ${tot}.` : `${c.laps === 1 ? "1 lap" : c.laps + " laps"}, takes ${tot.toLowerCase()}.${tt ? " No rivals, no items." : ""}`)), h("button", { class: "btn start", onclick: () => o.start({ ...c }) }, "Start race")),
        h("div", { class: "rs-room" }, h("b", {}, "Ride with friends"), h("button", { class: "btn", onclick: o.room }, "Make a room"), h("span", {}, "or"), o.code, h("button", { class: "btn", onclick: o.join }, "Join room")))); if (keep) el.parentElement.scrollTop = keep;
  };
  const reps = savedList(o), draw0 = draw; draw = () => { draw0(); el.append(reps); };
  draw(); return el;
}
