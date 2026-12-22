// Community polls on the title screen (POLLS). Votes live on the relay (Poll durable object), one per voter id; the id and this browser's
// own choice are kept in localStorage so the card remembers you voted. "Other" opens a text box: the typed answer goes to the
// relay too and only the developer reads it (dev.html → Poll answers, dev-signed POST /poll/<id>/answers).
import { RELAY_URL } from "./net.js";
import { h } from "./ui.js";
import { sfx } from "./sfx.js";
import { profile, acctGet, acctSet } from "./save.js";
import { acctHeaders } from "./account.js";
import { gateQuery } from "./ban.js";
import "./playerpolls.css";

// (owner 2026-12-09) idea board like the old customization one. Older polls were removed on 2026-12-10 (owner: keep only the pass one);
// their votes stay on the relay but nothing lists them any more. dev.html → Social → Poll shows who rated each idea up / down.
// (owner 2026-12-11) second idea board "Ideas for new pass (<top pass-theme idea>)": its title follows the pass-theme idea with the
// best score right now (`titleFrom`). Both cards share the stack's height so neither needs scrolling to.
// (owner 2026-12-16) the board on the title screen right now: type an idea, everyone rates them
export const TITLE_POLL = { id: "next-pass", q: "next battlepass idea?", ideas: true, opts: [] };
// (owner 2026-12-17) second board under it, same mechanic: type a length, everyone rates them
export const LENGTH_POLL = { id: "pass-length", q: "length of battlepass?", ideas: true, opts: [] };
export const POLLS = [
  { id: "pass-theme", q: "Next pass theme?", ideas: true, opts: [] },
  { id: "pass-ideas", q: "Ideas for new pass", ideas: true, opts: [], titleFrom: "pass-theme" },
];
// top idea of each idea poll, for cards whose title follows another poll (titleFrom)
const tops = {}, topSubs = {};
function setTop(id, text) { if (tops[id] === text) return; tops[id] = text; (topSubs[id] || []).forEach((f) => f(text)); }
function onTop(id, f) { (topSubs[id] ||= []).push(f); if (tops[id] !== undefined) f(tops[id]); }

// votes follow the ACCOUNT (synced profile), not the device (owner 2026-12-12): values are kept as the strings this file always used
const store = {
  get(k) { const v = acctGet(k, null); return v == null ? null : typeof v === "string" ? v : JSON.stringify(v); },
  set(k, v) { acctSet(k, String(v)); },
};
function voterId() {
  let id = store.get("rallyriot.voter");
  if (!id) { id = "v" + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); store.set("rallyriot.voter", id); }
  return id;
}

async function call(P, body) {
  const r = await fetch(`${RELAY_URL}/poll/${P.id}`, body
    ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {});
  if (!r.ok) throw new Error("poll " + r.status);
  return (await r.json()).counts || {};
}
// ideas poll: same endpoint, the reply carries the idea list
async function callIdeas(P, body) {
  const r = await fetch(`${RELAY_URL}/poll/${P.id}`, body
    ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {});
  const j = await r.json().catch(() => ({}));
  if (!r.ok && !j.ideas) throw new Error(j.error || "poll " + r.status);
  return { ideas: j.ideas || [], error: r.ok ? "" : j.error || "" };
}
// idea list + input (likes / dislikes); used by the idea-board poll and by the "Like what?" box
function ideasBlock(P, placeholder, tag) {
  const rk = "rallyriot.poll." + P.id + ".rated";
  let ideas = null, note = "", busy = false;
  const rated = (() => { try { return JSON.parse(store.get(rk) || "{}"); } catch (e) { return {}; } })();
  const el = h("div", { class: "pideas" });
  const inp = h("input", { class: "ptext", maxlength: 140, placeholder });
  const send = async () => {
    const t = inp.value.trim(); if (!t || busy) return;
    busy = true; sfx.ui();
    try { const r = await callIdeas(P, { voter: voterId(), idea: t, name: profile().name }); ideas = r.ideas; note = r.error || "Sent!"; if (!r.error) inp.value = ""; } catch (e) { note = "Couldn't reach the server"; }
    busy = false; draw();
  };
  inp.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") send(); });
  el.submit = (t) => { inp.value = t; return send(); };   // for a text box that lives outside this block (inlineIdea poll option)
  const rate = async (id, r) => {
    if (busy) return;
    const now = rated[id] === r ? 0 : r; rated[id] = now; store.set(rk, JSON.stringify(rated)); sfx.ui();
    busy = true; draw();
    try { ideas = (await callIdeas(P, { voter: voterId(), rate: id, r: now, name: profile().name })).ideas; } catch (e) { note = "Couldn't reach the server"; }
    busy = false; draw();
  };
  const list = h("div", { class: "plist" }), foot = h("div", { class: "pfoot" });
  const draw = () => {
    list.innerHTML = "";
    const sorted = (ideas || []).slice().sort((a, b) => (b.up - b.down) - (a.up - a.down) || b.at - a.at);
    if (ideas) setTop(P.id, sorted[0] ? sorted[0].text : "");
    if (!ideas) list.append(h("div", { class: "pfoot" }, "Loading…"));
    else if (!sorted.length) list.append(h("div", { class: "pfoot" }, "Nothing yet. Be the first!"));
    for (const it of sorted) list.append(h("div", { class: "pidea" },
      h("div", { class: "pi-t" }, it.text, h("small", {}, it.name ? " · " + it.name : "")),
      h("div", { class: "pi-v" },
        h("button", { class: "pv up" + (rated[it.id] === 1 ? " on" : ""), title: "I like it", onclick: () => rate(it.id, 1) }, "▲ " + it.up),
        h("button", { class: "pv down" + (rated[it.id] === -1 ? " on" : ""), title: "Not for me", onclick: () => rate(it.id, -1) }, "▼ " + it.down))));
    foot.textContent = note;
  };
  if (tag) el.append(h("div", { class: "pq" }, tag));
  el.append(h("div", { class: "pother" }, inp, h("button", { class: "psend", onclick: send }, "Send")), list, foot);
  draw();
  callIdeas(P).then((r) => { ideas = r.ideas; draw(); }).catch(() => { note = "Couldn't reach the server"; ideas = []; draw(); });
  return el;
}
// who made it (owner 2026-12-22): a player's name, or the developer for the ones from dev.html
const tagOf = (P) => (P.by ? `Poll by ${P.by}${P.showEnd ? " · " + leftText(P) : ""}` : String(P.id).startsWith("c-") ? "Poll by the developer" : "Community poll");
const isOver = (P) => !!P.until && Date.now() >= P.until;
function leftText(P) {
  const ms = P.until - Date.now(); if (ms <= 0) return "Ended";
  const m = Math.ceil(ms / 60e3), hr = Math.floor(m / 60), d = Math.floor(hr / 24);
  return "Ends in " + (d >= 2 ? `${d} days` : hr >= 24 ? `1 day ${hr - 24} h` : hr ? `${hr} h ${m % 60} min` : `${m} min`);
}
function ideasCard(P) {
  const q = h("div", { class: "pq" }, P.q);
  if (P.titleFrom) onTop(P.titleFrom, (t) => { q.textContent = t ? `${P.q} (${t})` : P.q; });
  return h("div", { class: "poll ideas" + (isOver(P) ? " over" : "") }, h("div", { class: "ptag" }, tagOf(P)), q,
    ideasBlock(P, "Type an idea… (Enter to send)"));
}

// title screen: only TITLE_POLL; the older community polls (POLLS, owner 2026-12-11) are on dev.html
// (owner 2026-12-15: the Stands poll is over and off the title screen; dev.html still shows its answers)
// (owner 2026-12-13) Stands poll: should Stands sit next to techniques or replace them? Plain two-option poll, results after voting.
export const STAND_POLL = { id: "stands-slot", q: "Stands (for JJBA)", cls: "stands", opts: [
  ["addition", "Stands should be an addition to techniques (you can equip both simultaneously)"],
  ["replace", "Stands should replace techniques (you can only have either a technique equipped or a stand equipped, never both at the same time)"],
  ["compromise", "Compromise? (Type here)"],   // (owner 2026-12-13) this option IS the text box (inlineIdea)
// (owner 2026-12-13) "Compromise?": picking it opens a text box; typed compromises show to everyone (voted or not), rated up / down (ideas system)
], ideasOn: "compromise", ideasAll: true, inlineIdea: true, ideasQ: "Compromises" };

// the racket ranking vote: over and off the title screen (owner, 2026-12-15: Cupidium is out). Its answers are still read on dev.html (Social → Poll).
export const RANK_POLL = {
  id: "racket-vote", tag: "PLEASE VOTE! URGENT (kinda)",
  q: "rank these racket ideas in order of your favorite ones. one of these rackets will eventually become the rarest racket with the same rarity as golden miku (1/1,562,500).",
  opts: [
    ["supernova", "Supernova / Requiem of a Dying Star / Last Light's Encore"],
    ["leviathan", "Leviathan / Abyssal Hymn / Leviathan's Lullaby"],
    ["storm", "Stormcaller / Stormbearer's Oath / Thousandfold Thunder"],
    ["zero", "Absolute Zero / Frozen Second / Rime-Bound Stillness"],
    ["magma", "Magma Heart / Emberforged Heart / Molten Requiem"],
    ["sovereign", "The Sovereign / Sovereign's Verdict / Crown of Unspoken Law"],
    ["phoenix", "Phoenix / Ashborn Aria / Phoenix's Second Dawn"],
    ["clock", "Grand Clockwork / Twelfth Chime / Midnight Clockwork"],
    ["cupidium", "Cupidium / Heartstring's Pledge / Cupid's Arrow"],
  ],
};
export function pollCard(P = POLLS[0]) {
  if (P.ideas) return ideasCard(P);
  const key = "rallyriot.poll." + P.id;
  let mine = store.get(key), counts = null, busy = false, failed = false, typing = false, sent = store.get(key + ".text") || "", extra = null;
  if (P.inlineIdea && mine === P.ideasOn) mine = null;   // a "compromise" vote from before it stopped being a vote: you haven't voted yet
  const el = h("div", { class: "poll" + (P.ideasOn ? " ideas" : "") + (P.cls ? " " + P.cls : "") });
  // inlineIdea: the P.ideasOn option is itself a text box; Enter votes for it and posts the typed idea. Built once (kept across redraws).
  let ibox = null;
  if (P.inlineIdea) {
    const label = (P.opts.find(([v]) => v === P.ideasOn) || [])[1] || "Type here";
    ibox = h("input", { class: "popt-in", maxlength: 140, placeholder: label });
    ibox.addEventListener("keydown", async (e) => {
      e.stopPropagation(); if (e.key !== "Enter") return;
      const t = ibox.value.trim(); if (!t) return;
      extra ||= ideasBlock(P, "", P.ideasQ);
      await extra.submit(t); ibox.value = "";
    });
  }
  const draw = () => {
    const over = isOver(P);
    el.innerHTML = "";
    // inlineIdea (owner 2026-12-13): the typed-compromise row is NOT a vote: it has no % and is left out of the total
    const voteOpts = ibox ? P.opts.filter(([v]) => v !== P.ideasOn) : P.opts;
    const total = counts ? voteOpts.reduce((a, [v]) => a + (counts[v] || 0), 0) : 0;
    const pct = (n) => (total ? Math.round(((n || 0) / total) * 100) : 0);
    const opt = ([v, label]) => ibox && v === P.ideasOn
      ? h("label", { class: "popt typed" }, ibox)
      : h("button", {
      class: "popt" + (mine === v ? " on" : ""), disabled: busy || over || null,
      onclick: () => (v === "other" ? ((typing = true), draw()) : vote(v)),
    }, h("i", { style: `width:${(mine || over) && counts ? pct(counts[v]) : 0}%` }), h("span", {}, label), (mine || over) && counts ? h("b", {}, pct(counts[v]) + "%") : null);
    const box = typing ? (() => {
      const inp = h("input", { class: "ptext", maxlength: 300, placeholder: "Type your answer…", value: sent });
      const send = () => { const t = inp.value.trim(); if (!t) return; typing = false; vote("other", t); };
      inp.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") send(); if (e.key === "Escape") { typing = false; draw(); } });
      setTimeout(() => inp.focus(), 0);
      return h("div", { class: "pother" }, inp, h("button", { class: "psend", onclick: send }, "Send"));
    })() : null;
    el.append(...[
      h("div", { class: "ptag" }, tagOf(P)),
      h("div", { class: "pq" }, P.q),
      h("div", { class: "popts" }, ...voteOpts.map(opt), ...(ibox ? [opt([P.ideasOn])] : [])),
      box,
      // "Like what?" (optional): only after picking P.ideasOn; built once so its list / typed text survive redraws
      // ideasAll (owner 2026-12-13): the list shows to everyone, voted or not; the text box only after picking P.ideasOn
      P.ideasOn && (mine === P.ideasOn || P.ideasAll) ? (() => { extra ||= ideasBlock(P, "Type it here… (Enter to send)", P.ideasQ); extra.classList.toggle("noinput", !!P.inlineIdea || mine !== P.ideasOn); return extra; })() : null,
      h("div", { class: "pfoot" }, over ? `${total} vote${total === 1 ? "" : "s"} · final result` : failed ? "Couldn't reach the server" : mine === "other" && sent ? "Answer sent · tap Other to change it" : mine ? `${total} vote${total === 1 ? "" : "s"} · tap to change` : "Vote to see results")].filter(Boolean));   // (append(null) would print "null")
  };
  const vote = async (v, text = "") => {
    if (busy) return;
    sfx.ui(); busy = true; mine = v; store.set(key, v);
    if (v === "other") { sent = text; store.set(key + ".text", text); }
    draw();
    try { counts = await call(P, { voter: voterId(), v, text, name: profile().name }); failed = false; } catch (e) { failed = true; }
    busy = false; draw();
  };
  draw();
  call(P).then((c) => { counts = c; draw(); }).catch(() => {});
  return el;
}

// polls made on dev.html → Social → Poll (relay GET /polls = the ones switched on, newest first)
export async function customPolls() {
  try { const r = await fetch(RELAY_URL + "/polls", { cache: "no-store" }); return r.ok ? (await r.json()).list || [] : []; } catch (e) { return []; }
}

// ---------------------------------------------------------------- polls made by players (Social → Polls, owner 2026-12-22)
// relay /polls/player: anyone with an account adds one with an end time and can remove their own; it shows who made it
async function playerApi(body) {
  const r = await fetch(RELAY_URL + "/polls/player" + (body ? "?" + gateQuery().slice(1) : ""), { cache: "no-store", headers: acctHeaders(), ...(body ? { method: "POST", body: JSON.stringify(body) } : {}) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error === "locked" ? "This device can't do that." : j.error || "Couldn't reach the server");
  return (j.list || []).filter((P) => P.until && Array.isArray(P.opts));
}
const SEEN = "rallyriot.pollsSeen";
const markSeen = (L) => { const t = Math.max(0, ...L.map((P) => +P.at || 0)); if (t > (+acctGet(SEEN, 0) || 0)) acctSet(SEEN, t); };
// is there a poll (a player's or the developer's) newer than the last time you opened Social → Polls? (red dots on Social and Polls)
export const unseenPolls = (L) => { const s = +acctGet(SEEN, 0) || 0; return L.some((P) => (+P.at || 0) > s && !isOver(P)); };
export async function newPolls() { const [D, L] = await Promise.all([customPolls(), playerPolls()]); return unseenPolls([...D, ...L]); }

// the running player polls for the title screen, next to the developer's (owner 2026-12-22); the end time sits in the tag there
export async function playerPolls() { try { return (await playerApi()).filter((P) => !isOver(P)).map((P) => ({ ...P, showEnd: true })); } catch (e) { return []; } }

const LASTS = [["1 hour", 1], ["6 hours", 6], ["1 day", 24], ["3 days", 72], ["1 week", 168], ["2 weeks", 336]];
const local = (t) => { const d = new Date(t - new Date(t).getTimezoneOffset() * 60e3); return d.toISOString().slice(0, 16); };   // datetime-local value
export function pollsBody(onSeen) {
  const body = h("div", { class: "ppolls" }), cards = new Map();
  let list = null, dev = [], note = "", busy = false, form = null, armed = "";
  const run = async (b, ok) => { if (busy) return false; busy = true; note = "Saving…"; draw(); let done = false;
    try { list = await playerApi(b); markSeen(list); note = ok; done = true; } catch (e) { note = e.message; } busy = false; draw(); return done; };
  const typing = (e) => e.stopPropagation();
  const field = (o) => { const i = h("input", { class: "ptext", ...o }); i.addEventListener("keydown", typing); i.addEventListener("keyup", typing); return i; };
  const formEl = () => {
    const F = form, kind = (v, t) => h("button", { class: F.ideas === v ? "on" : "", onclick: () => { F.ideas = v; sfx.ui(); draw(); } }, t);
    return h("div", { class: "pp-form" },
      field({ maxlength: 160, placeholder: "Your question", value: F.q, oninput: (e) => { F.q = e.target.value; } }),
      h("div", { class: "seg" }, kind(false, "Pick an option"), kind(true, "Players type ideas")),
      ...(F.ideas ? [h("div", { class: "muted" }, "Players type their own ideas and rate everyone's up or down.")] : [
        ...F.opts.map((t, i) => h("div", { class: "pp-opt" }, field({ maxlength: 100, placeholder: `Option ${i + 1}`, value: t, oninput: (e) => { F.opts[i] = e.target.value; } }),
          F.opts.length > 2 ? h("button", { class: "x", title: "Remove this option", onclick: () => { F.opts.splice(i, 1); draw(); } }, "✕") : null)),
        F.opts.length < 8 ? h("button", { class: "btn sm", onclick: () => { F.opts.push(""); sfx.ui(); draw(); } }, "+ Option") : null]),
      h("b", { class: "pp-lab" }, "How long does it last?"),
      h("div", { class: "seg wrap" }, ...LASTS.map(([t, n]) => h("button", { class: F.hours === n ? "on" : "", onclick: () => { F.hours = n; sfx.ui(); draw(); } }, t)),
        h("button", { class: F.hours === 0 ? "on" : "", onclick: () => { F.hours = 0; F.date ||= local(Date.now() + 864e5); sfx.ui(); draw(); } }, "Pick a date")),
      F.hours === 0 ? field({ type: "datetime-local", min: local(Date.now() + 10 * 60e3), max: local(Date.now() + 30 * 864e5), value: F.date, oninput: (e) => { F.date = e.target.value; } }) : null,
      h("div", { class: "row" }, h("button", { class: "btn hot", disabled: busy || null, onclick: async () => {
        const opts = F.opts.map((t) => t.trim()).filter(Boolean), until = F.hours ? Date.now() + F.hours * 36e5 : new Date(F.date).getTime();
        const bad = !F.q.trim() ? "Type a question first." : !F.ideas && opts.length < 2 ? "Needs at least 2 options." : !(until > Date.now()) ? "Pick an end date in the future." : "";
        if (bad) { note = bad; return draw(); }
        sfx.ui(); if (await run({ act: "add", q: F.q, ideas: F.ideas, opts, until }, "Your poll is up!")) { form = null; draw(); }
      } }, "Post poll"), h("button", { class: "btn", onclick: () => { form = null; note = ""; sfx.ui(); draw(); } }, "Cancel")));
  };
  const item = (P) => {
    const over = isOver(P), k = P.id + over; if (!cards.has(k)) cards.set(k, pollCard(P));   // (kept across redraws: a typed idea survives)
    const del = P.mine ? h("button", { class: "btn sm" + (armed === P.id ? " hot" : ""), disabled: busy || null, onclick: () => {   // two clicks: the first one asks
      sfx.ui(); if (armed !== P.id) { armed = P.id; draw(); setTimeout(() => { if (armed === P.id) { armed = ""; if (body.isConnected) draw(); } }, 3000); return; }
      armed = ""; run({ act: "del", id: P.id }, "Poll removed."); } }, armed === P.id ? "Click again to remove" : "Remove my poll") : null;
    return h("div", { class: "pp-item" + (over ? " over" : "") }, cards.get(k), h("div", { class: "pp-foot" }, P.until ? h("span", { title: new Date(P.until).toLocaleString() }, leftText(P)) : null, del));
  };
  const draw = () => {
    const top = body.scrollTop; body.innerHTML = "";
    body.append(form ? formEl() : h("button", { class: "btn hot pp-add", onclick: () => { form = { q: "", ideas: false, opts: ["", ""], hours: 24, date: "" }; note = ""; sfx.ui(); draw(); } }, "+ Add a poll"));
    if (note) body.append(h("div", { class: "pp-note" }, note));
    if (!list) body.append(h("div", { class: "muted" }, note ? "" : "Loading polls…"));
    else if (!list.length && !dev.length) body.append(h("div", { class: "muted" }, "No polls yet. Add the first one!"));
    else body.append(h("div", { class: "pp-list" }, ...dev.map(item), ...list.slice().sort((a, b) => isOver(a) - isOver(b) || b.at - a.at).map(item)));
    body.scrollTop = top;
  };
  draw();
  Promise.all([playerApi(), customPolls()]).then(([L, D]) => { list = L; dev = D; markSeen([...L, ...D]); onSeen?.(); if (body.isConnected) draw(); }).catch((e) => { note = e.message; list ||= []; if (body.isConnected) draw(); });
  return body;
}
