// Starts races (race.js) from the Steel Ball Run page (modes.js `sbrStage`): offline against rivals, the nine-stage Full Race, Time Trials, or a
// room with friends (`sbr-<CODE>` on the relay, up to MAX riders, pays nothing). Loaded on demand with the rest of src/sbr/.
import "./race.css";
import * as THREE from "three";
import { h } from "../ui.js";
import { profile } from "../save.js";
import { connect } from "../net.js";
import { chatVisible, chatInGame } from "../chat.js";
import { normalizeLook, randomLook } from "../looks.js";
import { raceResult } from "../modes.js";
import { SbrRace, RIVALS } from "./race.js";
import { STAGES, SPEED, FORMATS, timeOf } from "./stages.js";
import { loadSbrModels } from "./models.js";
import { loadProps } from "./props.js";
import { raceSet, saveRec, setRaceSet, CAMS, getReplay } from "./store.js";
import { ord } from "./hud.js";
import { LAPS, ONOFF, CAMHINT, seg, setting, maps, pic, range } from "./menu.js";
export { STAGES, SPEED, LEVELS, FORMATS } from "./stages.js";

const G = () => window.__game, FIELD = 11, MAX = 10, seed = () => (Math.random() * 1e9) | 0;
const meLook = () => normalizeLook(profile().look || {});
const rivals = (n) => [...RIVALS].sort(() => Math.random() - 0.5).slice(0, Math.max(0, n)).map((name, i) => ({ id: "bot" + i, name, bot: true, look: randomLook() }));
// an empty view between races: the old one is gone before the next map is built (they share materials, and memory)
class Blank { constructor() { this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(); this.scene.background = new THREE.Color("#1d1426"); } update() {} resize() {} dispose() {} }
function loading(o) { const S = STAGES[o.stage], bar = h("i"), el = h("div", { class: "rx-load", style: `--a:${S.sky.low || "#c8553a"}` }, h("small", {}, o.title || S.no), h("b", {}, S.name), h("p", {}, S.text), h("div", { class: "bar" }, bar)); document.body.append(el); return { el, step: (n, k) => (bar.style.width = k * 100 + "%") }; }
let busy = false;
async function open(o) {
  if (busy) return null; busy = true; const g = G(), L = loading(o);
  try {
    g.lobby = null; g.menu = null; g.topbar = null; g.passBtn = null; g.eventsBtn = null; g.matchCfg = null; chatVisible(false); document.activeElement?.blur?.(); g.clearUI(); g.setView(new Blank()); if (!o.spec && !matchMedia("(pointer: coarse)").matches) g.input.setWantLock(true);   // the mouse locks with the click on Start (owner 2026-12-16), race.js frees it for menus and results
    await Promise.race([Promise.all([loadSbrModels(), loadProps()]), new Promise((r) => setTimeout(r, 9000))]); const R = await SbrRace.load({ game: g, onRows: (rows) => { lastOrder = orderOf(rows); }, ...o }, L.step); if (o.dead?.()) { R.dispose(); g.input.setWantLock(false); return null; } g.setView(R); L.step("Graphics", 0.98); await g.prime(R); if (o.dead?.()) { g.setView(new Blank()); g.input.setWantLock(false); return null; } R.mountHud(); chatInGame(true, { onTyping: (on) => { if (on) G().view?.C?.k?.clear(); } }); return R;   // the in-game chat rides along (owner 2026-12-18)
  } catch (e) { console.error("race", e); g.toast("The race could not start. Try again."); g.input.setWantLock(false); home(); return null; } finally { busy = false; L.el.remove(); }
}
function home() { const g = G(); g.goTitle(); g.openMenu("sim", "sbr"); }
const over = (...kids) => { const el = h("div", { class: "sbr-over" }, h("div", { class: "sbr-card" }, ...kids)); document.body.append(el); return el; };
const grid = (me, list, at) => { const l = [...list]; l.splice(at, 0, me); return l; };
// the starting grid follows the finishing order of the last race (owner 2026-12-16): winner on pole, you where you finished. Riders who weren't in
// it line up behind. Rivals are matched by name, players by id; a room keeps its own order.
const gkey = (p) => (p.bot ? "b:" + p.name : "p:" + p.id);
let lastOrder = null;
const byLast = (list, order) => { if (!order) return list; const at = (p) => { const i = order.indexOf(gkey(p)); return i < 0 ? 1e3 + list.indexOf(p) : i; }; return [...list].sort((a, b) => at(a) - at(b)); };
const orderOf = (rows) => [...rows].sort((a, b) => a.place - b.place).map(gkey);
// records + event rewards + pass XP for one finished race
const reward = (c) => (rows) => { const R = G().view, me = rows.find((r) => r.me), rec = saveRec(c.stage, c.cls, { lap: me.best && c.format !== "rally" ? me.best : 0, rally: c.format === "rally" ? me.t : 0, sec: R.me?.bs }); return { rec, ...raceResult({ stage: c.stage, place: me.place, of: rows.length, cls: c.cls, level: c.level, format: c.format, laps: c.format === "rally" ? 1 : c.laps, fastest: me.fastest && rows.length > 1, clean: !me.pen && !(R.me?.falls > 0), record: rec.lap || rec.rally }) }; };

// party rooms pay nothing but still keep your records (best lap / stage time, so the Races leaderboard sees them)
const recOnly = (c) => (rows) => { const me = rows.find((r) => r.me); return { rec: saveRec(c.stage, c.cls, { lap: me.best && c.format !== "rally" ? me.best : 0, rally: c.format === "rally" ? me.t : 0, sec: G().view?.me?.bs }) }; };
// a saved replay (store.js): rebuild its race, then results + replay; Continue goes back to the race page
export async function watchReplay(id) {
  const rep = await getReplay(id).catch(() => null); if (!rep) { G().toast("That replay could not be opened."); return null; }
  return open({ stage: rep.stage, format: rep.format, laps: rep.laps, cls: rep.cls, level: rep.level, seed: rep.seed, bump: rep.bump, players: rep.players, me: rep.me, title: (rep.title ? rep.title + " · " : "") + "Replay", saved: rep, onRows: () => {}, onNext: home, nextLabel: "Back", onQuit: home });
}
// { stage, format: gp | rally | full | tt, laps, cls, level }
export function raceOffline(c) {
  const me = { id: profile().id || "me", name: profile().name || "You", look: meLook() }; if (c.format === "full") return fullRace(c, me);
  const run = () => open({ ...c, bump: raceSet().bump !== false, seed: seed(), players: c.format === "tt" ? [me] : byLast(grid(me, rivals(FIELD), 7), lastOrder), me: me.id, title: `${FORMATS.find((f) => f.id === c.format).name} · ${SPEED[c.cls].name}`, reward: reward(c), onNext: home, nextLabel: "Continue", onAgain: run, onQuit: home }); return run();
}
// all nine stages one after the other, points added up
function fullRace(c, me) {
  const field = grid(me, rivals(FIELD), 7), tot = {}; const run = (k) => { const s = { ...c, stage: k, format: "rally", bump: raceSet().bump !== false }, last = k === STAGES.length - 1; return open({ ...s, seed: seed(), players: byLast(field, lastOrder), me: me.id, title: `Full Race, stage ${k + 1} of ${STAGES.length}`, totals: { ...tot }, reward: reward(s), nextLabel: last ? "Final standings" : "Next stage", onQuit: home, onNext: (rows) => { for (const r of rows) tot[r.id] = (tot[r.id] || 0) + r.pts; if (!last) return run(k + 1); const t = table(field, tot), g = raceResult({ full: true, place: t.findIndex((r) => r.id === me.id) + 1 }); home(); standings(t, me.id, g.give); } }); }; return run(0);
}
const table = (players, tot) => players.map((p) => ({ id: p.id, name: p.name, pts: tot[p.id] || 0 })).sort((a, b) => b.pts - a.pts);
function standings(t, me, give) { const el = over(h("h2", {}, `Steel Ball Run: ${ord(t.findIndex((r) => r.id === me) + 1)} place`), ...t.map((r, i) => h("div", { class: "rx-row" + (r.id === me ? " me" : ""), style: `--i:${i};--c:#fff0;grid-template-columns:28px 1fr auto` }, h("b", {}, String(i + 1)), h("span", {}, r.name), h("u", {}, r.pts + " pts"))), give?.length ? h("div", { class: "rx-give" }, ...give) : null, h("div", { class: "row" }, h("button", { class: "btn start", onclick: () => el.remove() }, "Continue"))); }

// Room: the host opens `sbr-<CODE>` and picks the race; friends join with the code, rivals fill the grid
export async function raceRoom(joinCode = null) {
  const host = !joinCode, code = joinCode || Array.from({ length: 4 }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.random() * 31 | 0]).join(""), me = (profile().id || "p") + "-" + Math.random().toString(36).slice(2, 6), conn = connect("sbr-" + code, me), members = new Map([[me, { name: profile().name || "You", look: meLook() }]]), S = raceSet();
  const pick = { stage: S.map || 0, format: S.format === "full" ? "full" : "gp", laps: S.laps || 3, cls: S.cls ?? 1, level: S.level ?? 1, bump: S.bump !== false }; let order = null, hostId = host ? me : null, racing = false, cur = null, late = null, box = null, lost = false, closed = false, early = null;
  const leave = () => { closed = true; conn.close(); box?.remove(); }, set = (k) => (v) => { pick[k] = v; hi(); draw(); };
  // one card per seat: number, name, what they are (host / you); empty seats say who takes them
  const seat = (i, r) => (r ? h("li", { class: r[0] === me ? "me" : "" }, h("i", {}, String(i + 1)), h("b", {}, r[1].name), r[0] === hostId ? h("em", { class: "host" }, "Host") : null, r[0] === me ? h("em", {}, "You") : null) : h("li", { class: "free" }, h("i", {}, String(i + 1)), h("span", {}, "Open spot")));
  const draw = () => {
    if (racing || closed) return; const list = [...members].sort((a, b) => (b[0] === hostId) - (a[0] === hostId)).slice(0, MAX), M = STAGES[pick.stage], full = pick.format === "full", cam = raceSet().cam || 0, known = host || pick.known, fact = (k, v) => h("div", {}, h("span", {}, k), h("b", {}, v));
    const keep = box?.isConnected ? [...box.querySelectorAll(".sbr-card, .rr-set")].map((e) => e.scrollTop) : null;
    const copy = h("button", { class: "btn", onclick: () => { navigator.clipboard?.writeText(code).then(() => (copy.textContent = "Copied"), () => {}); } }, "Copy code");
    const race = host ? h("div", { class: "rr-set" }, h("h3", {}, "Race settings", h("small", {}, "You pick for everyone.")),
      h("div", { class: "rs-opts" }, setting("Race type", seg([["gp", "Grand Prix"], ["full", "Full Race"]], pick.format, set("format"))), setting("Horse speed", seg(SPEED.map((s, i) => [i, s.name]), pick.cls, set("cls"))), full ? null : setting("Laps", seg(LAPS, pick.laps, set("laps"))), setting("Collisions", seg(ONOFF, pick.bump, set("bump")))),
      full ? null : h("div", { class: "rr-maps" }, h("b", {}, "Map"), maps(pick.stage, set("stage"), (i) => [range(timeOf(i, pick.cls)) + " a lap", ""])))
      : h("div", { class: "rr-set" }, h("h3", {}, "Race settings", h("small", {}, "The host picks these.")), known ? h("div", { class: "rs-about" }, full ? null : pic(M), h("div", {}, h("h4", {}, full ? "Full Race, all nine maps" : M.name), h("p", {}, full ? "Most points wins." : `${M.from} to ${M.to}`), h("div", { class: "rs-facts" }, full ? null : fact("Race type", "Grand Prix"), full ? null : fact("Laps", String(pick.laps)), fact("Horse speed", SPEED[pick.cls].name), fact("Collisions", pick.bump ? "On" : "Off")))) : h("p", {}, lost ? "The host left. Nobody can start this race." : "Waiting for the host."));
    const lateBox = !host && late ? h("div", { class: "rr-late" }, h("span", {}, `A race is on${late.c.full ? " (Full Race)" : ""}: ${STAGES[late.c.stage]?.name || ""}. You ride in the next one.`), h("button", { class: "btn start", onclick: () => spec(late) }, "Spectate")) : null;
    const card = h("div", { class: "sbr-card room" },
      h("header", {}, h("h2", {}, "Race room"), h("div", { class: "rr-code" }, h("span", {}, "Room code"), h("b", { class: "sbr-codebig" }, code), copy), h("p", {}, "Friends type this code on the Steel Ball Run page and press Join room."), lateBox),
      h("div", { class: "rr-cols" }, h("div", { class: "rr-who" }, h("h3", {}, "Riders", h("small", {}, `${list.length} of ${MAX}`)), h("ol", { class: "sbr-mem" }, ...Array.from({ length: MAX }, (_, i) => seat(i, list[i]))), h("p", {}, "Computer rivals ride in the open spots.")),
        h("div", { class: "rr-right" }, race, h("div", { class: "rs-opts" }, setting("Your camera", seg(CAMS.map((n, i) => [i, n]), cam, (i) => { setRaceSet({ cam: i }); draw(); }), "Only for you. " + CAMHINT(cam))))),
      h("footer", {}, h("button", { class: "btn", onclick: leave }, "Leave room"), host ? h("span", {}, list.length > 1 ? `${list.length} riders are here.` : "Nobody has joined yet. You can start anyway.") : h("span", { class: "wait" }, lost ? "The host left." : hostId ? "Waiting for the host to start the race." : "Looking for the host."), host ? h("button", { class: "btn start", onclick: go }, "Start race") : null));
    if (box?.isConnected) box.replaceChildren(card); else { box = h("div", { class: "sbr-over" }, card); document.body.append(box); } keep && [...box.querySelectorAll(".sbr-card, .rr-set")].forEach((e, i) => (e.scrollTop = keep[i] || 0));
  };
  const hi = (to) => conn.send({ k: "hi", id: me, name: profile().name, look: meLook(), host, ...(host ? { bump: pick.bump, pick: { ...pick } } : {}) }, to);
  conn.on((m) => {
    if (m.k === "hello") hi(); else if (m.k === "join") { hi(m.id); tellLate(m.id); }
    else if (m.k === "late" && !host && !racing) { late = { c: m.c, t: +m.t || 0, at: performance.now() }; draw(); }
    else if (m.k === "hi") { members.set(m.id, { name: String(m.name || "?").slice(0, 16), look: normalizeLook(m.look || {}) }); if (m.host) { hostId = m.id; lost = false; if (typeof m.bump === "boolean") pick.bump = m.bump; const q = m.pick; if (!host && q && STAGES[q.stage] && SPEED[q.cls]) Object.assign(pick, { stage: q.stage, cls: q.cls, laps: +q.laps || 3, format: q.format === "full" ? "full" : "gp", known: true }); } draw(); }
    else if (m.k === "leave") { members.delete(m.id); if (m.id === hostId) { hostId = null; lost = true; pick.known = false; } draw(); early?.push(m); } else if (m.k === "go2" && !host) { late = null; if (m.players?.some((q) => q.id === me)) run(m); else if (spectating) spec({ c: m, t: null }); } else if (/^(rdy|clk|fin)$/.test(m.k)) early?.push(m);
  });
  // members who joined after the start take a rival's place from the next stage on (the field stays at MAX)
  const withLate = (list) => { const out = [...list]; for (const [id, m] of members) if (!out.some((p) => p.id === id)) { const b = out.map((p, i) => [p, i]).reverse().find(([p]) => p.bot); if (!b) break; out[b[1]] = { id, name: m.name, look: m.look }; } return out; };
  const go = () => { const riders = [...members].slice(0, MAX).map(([id, m]) => ({ id, name: m.name, look: m.look })), c = { k: "go2", ...pick, full: pick.format === "full", at: 0, seed: seed(), players: byLast([...rivals(MAX - riders.length), ...riders], order), totals: {} }; if (c.full) { c.stage = 0; c.format = "rally"; } conn.send(c); run(c); };
  // somebody joined while the host is racing: tell them which race is on and how far it is, so they can watch it (they ride in the next one)
  const tellLate = (id) => { if (!host || !racing || !cur) return; const R = G().view; if (!R || R.dead || R.o?.net !== conn) return; conn.send({ k: "late", c: cur, t: R.t }, id); };
  let spectating = false;
  const spec = async (L) => {
    const c = L.c; late = null; racing = true; spectating = true; box?.remove(); early = []; const ev = early; while (busy) await new Promise((r) => setTimeout(r, 60));
    const t0 = L.t == null ? null : L.t + (performance.now() - (L.at || performance.now())) / 1000, end = () => { spectating = false; back(null, {}); };
    await open({ stage: c.stage, format: c.format, laps: c.laps, cls: c.cls, level: c.level, bump: c.bump !== false, seed: c.seed, players: c.players, me, net: conn, host: false, hostId, spec: true, t0, early: ev, onRows: () => {}, reward: null, title: `Spectating · Room ${code}`, totals: null, nextLabel: "Back to the room", dead: () => closed, onQuit: end, onSpecEnd: end, onNext: end }); if (early === ev) early = null;
  };
  const back = (rows, c) => { racing = false; home(); draw(); if (c.full && rows) { const tot = { ...c.totals }; for (const r of rows) tot[r.id] = (tot[r.id] || 0) + r.pts; standings(table(c.players, tot), me); } };
  const run = async (c) => {
    racing = true; spectating = false; cur = c; box?.remove(); const last = !c.full || c.at >= STAGES.length - 1; early = []; const ev = early; while (busy) await new Promise((r) => setTimeout(r, 60));
    await open({ stage: c.stage, format: c.format, laps: c.laps, cls: c.cls, level: c.level, bump: c.bump !== false, seed: c.seed, players: c.players, me, net: conn, host, hostId, early: ev, onRows: (rows) => { order = orderOf(rows); }, reward: recOnly(c), title: (c.full ? `Full Race, stage ${c.at + 1} of ${STAGES.length}` : FORMATS.find((f) => f.id === c.format).name) + ` · Room ${code}`, totals: c.full ? c.totals : null, nextLabel: !last && host ? "Next stage" : last && c.full ? "Final standings" : "Back to the room", dead: () => closed, onQuit: () => { closed = true; conn.close(); home(); },
      onNext: !last && !host ? null : (rows) => { if (!last) { const tot = { ...c.totals }; for (const r of rows) tot[r.id] = (tot[r.id] || 0) + r.pts; const n = { ...c, at: c.at + 1, stage: c.at + 1, seed: seed(), totals: tot, players: byLast(withLate(c.players), orderOf(rows)) }; conn.send(n); return run(n); } back(rows, c); } }); if (early === ev) early = null;
  };
  conn.ready.then(draw).catch(() => { conn.close(); G().toast("Could not reach the server."); });
}
