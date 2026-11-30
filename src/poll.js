// Community yes/no poll on the title screen. Votes live on the relay (Poll durable object), one per voter id;
// the id and this browser's own choice are kept in localStorage so the card remembers you voted.
import { RELAY_URL } from "./net.js";
import { h } from "./ui.js";
import { sfx } from "./sfx.js";

export const POLL = { id: "anime-racket-rivals", q: "Add anime style things from Racket Rivals?" };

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
  return r.json();
}

export function pollCard() {
  const key = "rallyriot.poll." + POLL.id;
  let mine = store.get(key), counts = null, busy = false, failed = false;
  const el = h("div", { class: "poll" });
  const draw = () => {
    el.innerHTML = "";
    const total = counts ? counts.yes + counts.no : 0;
    const pct = (n) => (total ? Math.round((n / total) * 100) : 0);
    const opt = (v, label) => h("button", {
      class: "popt " + v + (mine === v ? " on" : ""), disabled: busy || null,
      onclick: () => vote(v),
    }, h("i", { style: `width:${mine && counts ? pct(counts[v]) : 0}%` }), h("span", {}, label), mine && counts ? h("b", {}, pct(counts[v]) + "%") : null);
    el.append(
      h("div", { class: "ptag" }, "Community poll"),
      h("div", { class: "pq" }, POLL.q),
      h("div", { class: "popts" }, opt("yes", "Yes"), opt("no", "No")),
      h("div", { class: "pfoot" }, failed ? "Couldn't reach the server" : mine ? `${total} vote${total === 1 ? "" : "s"} · tap to change` : "Vote to see results"));
  };
  const vote = async (v) => {
    if (busy) return;
    sfx.ui(); busy = true; mine = v; store.set(key, v); draw();
    try { counts = await call({ voter: voterId(), v }); failed = false; } catch (e) { failed = true; }
    busy = false; draw();
  };
  draw();
  call().then((c) => { counts = c; draw(); }).catch(() => {});
  return el;
}
