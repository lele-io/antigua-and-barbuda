// Community poll on the title screen (POLL). Votes live on the relay (Poll durable object), one per voter id; the id and this browser's
// own choice are kept in localStorage so the card remembers you voted. "Other" opens a text box: the typed answer goes to the
// relay too and only the developer reads it (dev.html → Poll answers, dev-signed POST /poll/<id>/answers).
import { RELAY_URL } from "./net.js";
import { h } from "./ui.js";
import { sfx } from "./sfx.js";
import { profile } from "./save.js";

// (owner) dev.html → Poll answers lists who picked what (the relay keeps each voter's name with the vote)
// owner (2026-12-09): domain clash poll. Picking "yes" opens an optional "Like what?" box; those answers are ideas (relay "i:"
// entries, same as the old idea board) that everyone who voted yes can like / dislike.
export const POLL = {
  id: "domain-clash",
  q: "Change domain clashing?",
  opts: [["yes", "Yes, change the mashing"], ["no", "No, keep the mashing"]],
  ideasOn: "yes", ideasQ: "Like what? (optional)",
};
// (owner 2026-12-09) idea board like the old customization one
// (owner 2026-12-09) the domain clash poll is off the title screen; its answers stay on dev.html (PAST_POLLS)
export const POLLS = [{ id: "pass-theme", q: "Next pass theme?", ideas: true, opts: [] }];
// earlier polls, off the title screen but still listed on dev.html → Poll answers
export const PAST_POLLS = [
  POLL,
  { id: "custom-ideas", q: "Ideas for character customization?", ideas: true, opts: [] },
  { id: "awaken-char", q: "Make awakenings turn you into the character?", opts: [["yes", "Yes"], ["no", "No"]] },
];

const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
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
  const rate = async (id, r) => {
    if (busy) return;
    const now = rated[id] === r ? 0 : r; rated[id] = now; store.set(rk, JSON.stringify(rated)); sfx.ui();
    busy = true; draw();
    try { ideas = (await callIdeas(P, { voter: voterId(), rate: id, r: now })).ideas; } catch (e) { note = "Couldn't reach the server"; }
    busy = false; draw();
  };
  const list = h("div", { class: "plist" }), foot = h("div", { class: "pfoot" });
  const draw = () => {
    list.innerHTML = "";
    const sorted = (ideas || []).slice().sort((a, b) => (b.up - b.down) - (a.up - a.down) || b.at - a.at);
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
function ideasCard(P) {
  return h("div", { class: "poll ideas" }, h("div", { class: "ptag" }, "Community poll"), h("div", { class: "pq" }, P.q),
    ideasBlock(P, "Type an idea… (Enter to send)"));
}

// every poll in POLLS, stacked (title screen)
export const pollCards = () => h("div", { class: "polls" }, ...POLLS.map((P) => pollCard(P)));
export function pollCard(P = POLL) {
  if (P.ideas) return ideasCard(P);
  const key = "rallyriot.poll." + P.id;
  let mine = store.get(key), counts = null, busy = false, failed = false, typing = false, sent = store.get(key + ".text") || "", extra = null;
  const el = h("div", { class: "poll" + (P.ideasOn ? " ideas" : "") });
  const draw = () => {
    el.innerHTML = "";
    const total = counts ? Object.values(counts).reduce((a, b) => a + b, 0) : 0;
    const pct = (n) => (total ? Math.round(((n || 0) / total) * 100) : 0);
    const opt = ([v, label]) => h("button", {
      class: "popt" + (mine === v ? " on" : ""), disabled: busy || null,
      onclick: () => (v === "other" ? ((typing = true), draw()) : vote(v)),
    }, h("i", { style: `width:${mine && counts ? pct(counts[v]) : 0}%` }), h("span", {}, label), mine && counts ? h("b", {}, pct(counts[v]) + "%") : null);
    const box = typing ? (() => {
      const inp = h("input", { class: "ptext", maxlength: 300, placeholder: "Type your answer…", value: sent });
      const send = () => { const t = inp.value.trim(); if (!t) return; typing = false; vote("other", t); };
      inp.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") send(); if (e.key === "Escape") { typing = false; draw(); } });
      setTimeout(() => inp.focus(), 0);
      return h("div", { class: "pother" }, inp, h("button", { class: "psend", onclick: send }, "Send"));
    })() : null;
    el.append(...[
      h("div", { class: "ptag" }, "Community poll"),
      h("div", { class: "pq" }, P.q),
      h("div", { class: "popts" }, ...P.opts.map(opt)),
      box,
      // "Like what?" (optional): only after picking P.ideasOn; built once so its list / typed text survive redraws
      P.ideasOn && mine === P.ideasOn ? (extra ||= ideasBlock(P, "Type it here… (Enter to send)", P.ideasQ)) : null,
      h("div", { class: "pfoot" }, failed ? "Couldn't reach the server" : mine === "other" && sent ? "Answer sent · tap Other to change it" : mine ? `${total} vote${total === 1 ? "" : "s"} · tap to change` : "Vote to see results")].filter(Boolean));   // (append(null) would print "null")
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
