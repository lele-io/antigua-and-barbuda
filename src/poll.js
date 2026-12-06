// Community poll on the title screen. Votes live on the relay (Poll durable object), one per voter id; the id and this browser's
// own choice are kept in localStorage so the card remembers you voted. "Other" opens a text box: the typed answer goes to the
// relay too and only the developer reads it (dev.html → Poll answers, dev-signed POST /poll/<id>/answers).
import { RELAY_URL } from "./net.js";
import { h } from "./ui.js";
import { sfx } from "./sfx.js";
import { profile } from "./save.js";

// (owner) dev.html → Poll answers lists who picked what (the relay keeps each voter's name with the vote)
export const POLL = {
  id: "custom-ideas",
  q: "Ideas for character customization?",
  ideas: true,   // (owner) type an idea; every idea shows on the card for everyone to like / dislike (relay "i:" entries)
  opts: [],
};
// the previous poll (kept for dev.html history): { id: "awaken-char", q: "Make awakenings turn you into the character? ...", opts: [["yes", "Yes"], ["no", "No"]] }

const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
};
function voterId() {
  let id = store.get("rallyriot.voter");
  if (!id) { id = "v" + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); store.set("rallyriot.voter", id); }
  return id;
}

async function call(body) {
  const r = await fetch(`${RELAY_URL}/poll/${POLL.id}`, body
    ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {});
  if (!r.ok) throw new Error("poll " + r.status);
  return (await r.json()).counts || {};
}
// ideas poll: same endpoint, the reply carries the idea list
async function callIdeas(body) {
  const r = await fetch(`${RELAY_URL}/poll/${POLL.id}`, body
    ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {});
  const j = await r.json().catch(() => ({}));
  if (!r.ok && !j.ideas) throw new Error(j.error || "poll " + r.status);
  return { ideas: j.ideas || [], error: r.ok ? "" : j.error || "" };
}
function ideasCard() {
  const rk = "rallyriot.poll." + POLL.id + ".rated";
  let ideas = null, note = "", busy = false;
  const rated = (() => { try { return JSON.parse(store.get(rk) || "{}"); } catch (e) { return {}; } })();
  const el = h("div", { class: "poll ideas" });
  const inp = h("input", { class: "ptext", maxlength: 140, placeholder: "Type an idea… (Enter to send)" });
  const send = async () => {
    const t = inp.value.trim(); if (!t || busy) return;
    busy = true; sfx.ui();
    try { const r = await callIdeas({ voter: voterId(), idea: t, name: profile().name }); ideas = r.ideas; note = r.error || "Idea posted!"; if (!r.error) inp.value = ""; } catch (e) { note = "Couldn't reach the server"; }
    busy = false; draw();
  };
  inp.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") send(); });
  const rate = async (id, r) => {
    if (busy) return;
    const now = rated[id] === r ? 0 : r; rated[id] = now; store.set(rk, JSON.stringify(rated)); sfx.ui();
    busy = true; draw();
    try { ideas = (await callIdeas({ voter: voterId(), rate: id, r: now })).ideas; } catch (e) { note = "Couldn't reach the server"; }
    busy = false; draw();
  };
  const list = h("div", { class: "plist" });
  const draw = () => {
    list.innerHTML = "";
    const sorted = (ideas || []).slice().sort((a, b) => (b.up - b.down) - (a.up - a.down) || b.at - a.at);
    if (!ideas) list.append(h("div", { class: "pfoot" }, "Loading ideas…"));
    else if (!sorted.length) list.append(h("div", { class: "pfoot" }, "No ideas yet. Be the first!"));
    for (const it of sorted) list.append(h("div", { class: "pidea" },
      h("div", { class: "pi-t" }, it.text, h("small", {}, it.name ? " · " + it.name : "")),
      h("div", { class: "pi-v" },
        h("button", { class: "pv up" + (rated[it.id] === 1 ? " on" : ""), title: "I like it", onclick: () => rate(it.id, 1) }, "▲ " + it.up),
        h("button", { class: "pv down" + (rated[it.id] === -1 ? " on" : ""), title: "Not for me", onclick: () => rate(it.id, -1) }, "▼ " + it.down))));
    foot.textContent = note;
  };
  const foot = h("div", { class: "pfoot" });
  el.append(h("div", { class: "ptag" }, "Community poll"), h("div", { class: "pq" }, POLL.q),
    h("div", { class: "pother" }, inp, h("button", { class: "psend", onclick: send }, "Send")), list, foot);
  draw();
  callIdeas().then((r) => { ideas = r.ideas; draw(); }).catch(() => { note = "Couldn't reach the server"; ideas = []; draw(); });
  return el;
}

export function pollCard() {
  if (POLL.ideas) return ideasCard();
  const key = "rallyriot.poll." + POLL.id;
  let mine = store.get(key), counts = null, busy = false, failed = false, typing = false, sent = store.get(key + ".text") || "";
  const el = h("div", { class: "poll" });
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
      h("div", { class: "pq" }, POLL.q),
      h("div", { class: "popts" }, ...POLL.opts.map(opt)),
      box,
      h("div", { class: "pfoot" }, failed ? "Couldn't reach the server" : mine === "other" && sent ? "Answer sent · tap Other to change it" : mine ? `${total} vote${total === 1 ? "" : "s"} · tap to change` : "Vote to see results")].filter(Boolean));   // (append(null) would print "null")
  };
  const vote = async (v, text = "") => {
    if (busy) return;
    sfx.ui(); busy = true; mine = v; store.set(key, v);
    if (v === "other") { sent = text; store.set(key + ".text", text); }
    draw();
    try { counts = await call({ voter: voterId(), v, text, name: profile().name }); failed = false; } catch (e) { failed = true; }
    busy = false; draw();
  };
  draw();
  call().then((c) => { counts = c; draw(); }).catch(() => {});
  return el;
}
