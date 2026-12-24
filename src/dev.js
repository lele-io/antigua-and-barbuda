// Developer page (dev.html): approve devices by their device code, ban / unban devices, see usernames. Every request is signed with the dev key
// (devkey.js, the same key used for chat moderation); the relay (relay/gate.js) refuses anything else.
import { AWAKEN } from "./skills.js";
import { h } from "./ui.js";
import { devJwk, setDevKey, clearDevKey, devSign } from "./devkey.js";
import { approvedList, deviceId, deviceCode, cleanId, playerTag } from "./gate.js";
import { BOSS_IDS } from "./bosses.js";
import { STAND_MODEL_IDS } from "./jojo/data.js";
import { GYM_MODEL_IDS } from "./gym/config.js";
import { E4_MODEL_IDS } from "./elite/config.js";
import { SPECIES } from "./pokemon/config.js";
import { POLLS, RANK_POLL, STAND_POLL, TITLE_POLL, LENGTH_POLL } from "./poll.js";
import { RACKETS, RARITY, isBossWeapon } from "./rackets.js";
import { UPDATES } from "./flags.js";
import { SITES, siteKey, thisSite } from "./sites.js";
import "./dev.css";

const RELAY = (import.meta.env.VITE_RELAY_URL || "http://localhost:8787").replace(/\/$/, "");
// derive an account's key from its username + a password, exactly as account.js does (PBKDF2). MUST match account.js stretch().
const acctKey = async (u, pw) => {
  const te = new TextEncoder(), norm = String(u || "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 16);
  const raw = await crypto.subtle.importKey("raw", te.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return Array.from(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", iterations: 200000, salt: te.encode("rallyriot-acct:" + norm) }, raw, 256)), (x) => x.toString(16).padStart(2, "0")).join("");
};
const myId = (() => { try { return JSON.parse(localStorage.getItem("rallyriot.profile.v1") || "{}").id || ""; } catch (e) { return ""; } })();
const S = { ap: null, apNote: "", data: null, filter: "all", q: "", nf: "today", busy: false, msg: "", err: false };
const app = document.getElementById("app");

async function act(p) {
  if (S.busy) return;
  S.busy = true; say("Working…");
  try {
    const signed = await devSign({ ...p, ts: Date.now() });
    const r = await fetch(RELAY + "/gate/dev", { method: "POST", body: JSON.stringify(signed) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(r.status === 404 ? "The relay doesn't have the gate yet — redeploy it (cd relay && npx wrangler deploy)." : j.error || "Request failed (" + r.status + ")");
    S.data = j; S.busy = false; say(p.act === "list" ? "" : "Done."); return true;
  } catch (e) {
    S.busy = false; say(e.message === "nokey" ? "No dev key on this device." : e.message || "Couldn't reach the relay.", true); return false;
  }
}
function say(t, err) { S.msg = t; S.err = !!err; render(); }

const ago = (t) => {
  if (!t) return "never";
  const s = (Date.now() - t) / 1000;
  if (s < 90) return "just now"; if (s < 3600) return Math.round(s / 60) + " min ago";
  if (s < 86400) return Math.round(s / 3600) + " h ago"; return Math.round(s / 86400) + " d ago";
};
const fmt = (t) => (t ? new Date(t).toLocaleString() : "—");

function keyCard() {
  if (devJwk()) return h("div", { class: "card row", style: "justify-content:space-between" },
    h("div", {}, h("b", {}, "Dev key loaded"), h("div", { class: "sub" }, "Requests from this page are signed with it.")),
    // (owner: moving to a custom domain = a new origin with empty localStorage: copy the key here, paste it on the new site)
    h("button", { onclick: async (e) => { try { await navigator.clipboard.writeText(JSON.parse(localStorage.getItem("otc.devKey"))); e.target.textContent = "Copied!"; } catch (err) { prompt("Copy your dev key:", JSON.parse(localStorage.getItem("otc.devKey"))); } } }, "Copy key"),
    h("button", { onclick: () => { if (confirm("Remove the dev key from this browser? Chat moderation here stops working too.")) { clearDevKey(); S.data = null; S.ap = null; render(); } } }, "Forget key"));
  const ta = h("textarea", { placeholder: "OIC-DEVKEY:…", spellcheck: "false" });
  return h("div", { class: "card" }, h("h2", {}, "Dev key"),
    h("div", { class: "sub", style: "margin-bottom:8px" }, "Paste your developer key (the same one the Cupidium dev page uses). It stays in this browser."),
    ta, h("div", { class: "row", style: "margin-top:8px" },
      h("button", { class: "hot", onclick: async () => { if (!setDevKey(ta.value)) return say("That isn't a valid dev key.", true); loadApproved(); await act({ act: "list" }); } }, "Save key")));
}

// approved devices: only these (and devices with the dev key) can open the game. Paste a player's device code (shown on their "This page isn't available" screen).
async function loadApproved() { S.ap = await approvedList(); render(); }
async function publishList(ap) {
  const short = (l, n) => l.slice(0, 300).map(([i, x]) => [String(i).slice(0, n), String(x || "").slice(0, 20)]);
  const m = await devSign({ t: "gate", at: Date.now(), mode: ap.mode === "all" ? "all" : "list", allow: short(ap.allow, 12), people: short(ap.people, 24) });
  const r = await fetch(RELAY + "/approved", { method: "POST", body: JSON.stringify(m) });
  if (!r.ok) throw new Error(r.status === 404 ? "The relay doesn't have /approved yet — redeploy it." : "relay said " + r.status);
  if ((await r.json().catch(() => ({}))).ok === false) throw new Error("a newer list was saved somewhere else, try again");
}

// Players (owner, like the Cupidium dev page): every known username with Allow / Remove, plus a drop-down. Applies at once, on top of the
// saved list (unsaved edits in the Approved devices card stay unsaved). A player counts as allowed by their tag (playerTag of profile.id),
// or by an approved device code that is theirs (the code they last played with, or one labelled with their name). One row per username, all its browsers together.
const TAGS = new Map();   // profile.id -> tag
let tagging = false;
async function loadTags(list) {
  const todo = list.filter((x) => !TAGS.has(x.i)); if (!todo.length || tagging) return;
  tagging = true; try { for (const x of todo) TAGS.set(x.i, await playerTag(x.i)); } finally { tagging = false; } render();
}
const sameName = (a, b) => nameKey(a) === nameKey(b) && !!nameKey(a);
const nameKey = (n) => String(n || "").trim().toLowerCase().replace(/\s+/g, " ");
// one row per username (owner): `b` = every browser that played under it {i: profile.id, g: device code, last, ban}
function knownPlayers() {
  const m = new Map(), d = S.data;
  for (const x of d.names || []) if (x.i && x.n) m.set(x.i, { i: x.i, n: x.n, last: x.t || 0 });
  for (const dv of d.devices) { const p = m.get(dv.id); if (p) Object.assign(p, { last: dv.last || p.last, g: dv.g, ban: dv.ban }); else if (dv.n) m.set(dv.id, { i: dv.id, n: dv.n, last: dv.last, g: dv.g, ban: dv.ban }); }
  const by = new Map();
  for (const x of m.values()) {
    const k = nameKey(x.n), p = by.get(k) || { k, n: x.n, last: 0, b: [] };
    p.b.push(x); p.last = Math.max(p.last, x.last); by.set(k, p);
  }
  return [...by.values()].sort((a, b) => a.n.localeCompare(b.n, undefined, { sensitivity: "base" }));
}
// a player's approved device codes: a code one of their browsers reported, or one labelled with their name
const ownCode = (p) => (a) => p.b.some((x) => x.g && x.g === a[0]) || sameName(a[1], p.n);
// device codes known for some browsers under a username: reported when they get into the game, tried from the blocked page, or approved with that name as label
function codesOf(n, browsers) {
  const m = new Map(), put = (c, last, why) => { if (c && !m.has(c)) m.set(c, { c, last, why }); };
  for (const x of browsers) put(x.g, x.last, x.ban ? "banned" : "");
  if (nameKey(n)) {
    for (const k of (S.data && S.data.knocks) || []) if (sameName(k.n, n)) put(k.id, k.last, "blocked page");
    for (const [i, l] of (S.ap && S.ap.allow) || []) if (sameName(l, n)) put(i, 0, "approved device");
  }
  return [...m.values()];
}
const codeLines = (list) => (list.length ? list.map((x) => h("div", { class: "mono" }, deviceCode(x.c), h("span", { class: "why" }, [x.last ? ago(x.last) : "", x.why].filter(Boolean).map((t) => " · " + t).join(""))))
  : [h("div", { class: "why" }, "No device code yet: it shows once they open the game")]);
// "ban" = every browser banned, "all" / "some" / "none" = how many of the others may play
function accessOf(ap, p) {
  const live = p.b.filter((x) => !x.ban); if (!live.length) return "ban";
  const n = live.filter((x) => ap.people.some((a) => a[0] === TAGS.get(x.i)) || (x.g && ap.allow.some((a) => a[0] === x.g))).length;
  return n === live.length ? "all" : n || ap.allow.some(ownCode(p)) ? "some" : "none";
}
async function setAccess(p, on) {
  if (S.plBusy) return;
  S.plBusy = true; S.plNote = "Saving…"; render();
  try {
    const all = new Set(), add = [];
    for (const x of p.b) { const t = TAGS.get(x.i) || await playerTag(x.i); TAGS.set(x.i, t); all.add(t); if (!x.ban) add.push([t, p.n]); }
    const cur = await approvedList(), own = ownCode(p);
    if (!cur.fresh) throw new Error("couldn't load the current list");
    const edit = (ap) => { ap.people = ap.people.filter((a) => !all.has(a[0]) && (on || !sameName(a[1], p.n))); if (on) ap.people.push(...add); else ap.allow = ap.allow.filter((a) => !own(a)); };
    edit(cur);
    if (cur.people.length > 300) throw new Error("the list is full (300 browsers)");
    await publishList(cur);
    if (S.ap) edit(S.ap); else S.ap = cur;
    S.plNote = on ? `${p.n} can play now.` : `${p.n} was removed.`; S.pick = "";
  } catch (e) { S.plNote = e.message === "nokey" ? "No dev key on this device." : "Couldn't save: " + (e.message || e); }
  S.plBusy = false; render();
}
function playersCard() {
  const ap = S.ap;
  if (!ap || !S.data) return h("div", { class: "card" }, h("h2", {}, "Players"), h("div", { class: "sub" }, "Loading…"));
  const all = knownPlayers(); loadTags(all.flatMap((p) => p.b));
  const st = new Map(all.map((p) => [p, accessOf(ap, p)]));
  const out = all.filter((p) => st.get(p) === "none" || st.get(p) === "some"), nIn = all.filter((p) => st.get(p) === "all" || st.get(p) === "some").length;
  const sel = h("select", { "aria-label": "Player", style: "flex:1;min-width:180px", onchange: () => { S.pick = sel.value; go.disabled = S.plBusy || !sel.value; } },
    h("option", { value: "" }, out.length ? "Pick a player…" : "Everyone is allowed"), ...out.map((p) => h("option", { value: p.k }, `${p.n} · ${ago(p.last)}`)));
  sel.value = out.some((p) => p.k === S.pick) ? S.pick : "";
  const go = h("button", { class: "hot", onclick: () => { const p = out.find((x) => x.k === sel.value); if (p) setAccess(p, true); } }, "Allow");
  go.disabled = S.plBusy || !sel.value;
  const btn = (cls, text, fn) => { const b = h("button", { class: cls, onclick: fn }, text); b.disabled = !!(S.plBusy || S.busy); return b; };
  const CHIP = { ban: ["ban", "Banned"], all: ["ok", "Allowed"], some: ["lock", "Partly allowed"], none: ["lock", "Not allowed"] };
  const unban = async (p) => { for (const x of p.b) if (x.ban && !(await act({ act: "unban", d: x.i }))) return; };
  return h("div", { class: "card" }, h("h2", {}, `Players (${nIn} of ${all.length} allowed)`),
    h("div", { class: "sub", style: "margin-bottom:8px" }, ap.mode === "all"
      ? "Every device can play right now, so this list only matters once you switch to \"Only allowed devices\" below."
      : "Allow and Remove apply right away, to every browser the player has used. A new one shows up under \"Recently seen, not allowed\"."),
    h("div", { class: "row", style: "margin-bottom:8px" }, sel, go),
    h("div", { class: "msg", role: "status" }, S.plNote || ""),
    all.length ? h("div", { class: "scroll plist" }, h("table", { class: "tbl" }, h("tbody", {}, ...all.map((p) => {
      const s = st.get(p), nBan = p.b.filter((x) => x.ban).length;
      const info = [p.b.length > 1 ? p.b.length + " browsers" : "", nBan && s !== "ban" ? nBan + " banned" : ""].filter(Boolean).join(" · ");
      return h("tr", { class: s === "ban" ? "banned" : "" },
        h("td", {}, h("b", {}, p.n), p.b.some((x) => x.i === myId) ? h("span", { class: "me" }, "THIS BROWSER") : null, info ? h("div", { class: "why" }, info) : null, ...codeLines(codesOf(p.n, p.b))),
        h("td", { class: "sub hide-sm" }, ago(p.last)),
        h("td", {}, h("span", { class: "chip " + CHIP[s][0] }, CHIP[s][1])),
        h("td", {}, h("div", { class: "row", style: "justify-content:flex-end" }, s === "ban" ? btn("good", "Unban", () => unban(p)) : null,
          s === "none" || s === "some" ? btn("hot", "Allow", () => setAccess(p, true)) : null, s === "all" || s === "some" ? btn("bad", "Remove", () => setAccess(p, false)) : null)));
    })))) : h("div", { class: "sub" }, "No usernames yet."));
}
function approvedCard() {
  const ap = S.ap;
  if (!ap) return h("div", { class: "card" }, h("h2", {}, "Approved devices"), h("div", { class: "sub" }, "Loading…"));
  const id = h("input", { placeholder: "device code (ABCD-EFGH-1234)", style: "flex:1", autocomplete: "off", spellcheck: "false" }), lbl = h("input", { placeholder: "label (optional)", maxlength: 20, style: "flex:1" });
  const add = (i, l) => {
    i = cleanId(i); if (i.length !== 12) { S.apNote = "Device codes have 12 letters/digits."; return render(); }
    const hit = ap.allow.find((a) => a[0] === i); if (hit) hit[1] = l || hit[1]; else ap.allow.push([i, l || ""]);
    S.apNote = "Not saved yet."; render();
  };
  id.onkeydown = lbl.onkeydown = (e) => { if (e.key === "Enter") add(id.value, lbl.value.trim()); };
  const save = async () => {
    S.apNote = "Saving…"; render();
    try {
      if (ap.mode === "list" && !ap.allow.length && !ap.people.length && !confirm("Only allowed devices, and the list is empty: nobody without the dev key can play. Save anyway?")) { S.apNote = "Not saved."; return render(); }
      await publishList(ap);
      S.apNote = "Saved. Devices pick it up within a minute."; S.ap = await approvedList();
    } catch (e) { S.apNote = e.message === "nokey" ? "No dev key on this device." : "Couldn't save: " + (e.message || e); S.err = true; }
    render();
  };
  // (owner: like the Cupidium dev page) who may play: every device, or only the list; blocked devices that tried show below with Allow
  const modeBtn = (m, label) => h("button", { class: ap.mode === m ? "hot" : "", onclick: () => { ap.mode = m; S.apNote = "Not saved yet."; render(); } }, label);
  const inBy = new Set(((S.data && S.data.devices) || []).filter((dv) => dv.g && ap.people.some((a) => a[0] === TAGS.get(dv.id))).map((dv) => dv.g));   // let in by username
  const knocks = ((S.data && S.data.knocks) || []).filter((k) => !inBy.has(k.id) && !ap.allow.some((a) => a[0] === k.id)).slice(0, 30);
  return h("div", { class: "card" }, h("h2", {}, `Approved devices (${ap.allow.length})`),
    h("div", { class: "row", style: "margin-bottom:8px" }, modeBtn("all", "Every device can play"), modeBtn("list", "Only allowed devices")),
    h("div", { class: "sub", style: "margin-bottom:8px" }, ap.mode === "all"
      ? "Anyone with the link can open the game (bans still apply). The list below is kept for when you switch back."
      : "Only these devices, the players allowed above and any device with the dev key can open the game. Everyone else sees the not-approved page with their device code."),
    h("div", { class: "row", style: "margin-bottom:10px" }, id, lbl, h("button", { class: "hot", onclick: () => add(id.value, lbl.value.trim()) }, "Admit"),
      ap.allow.some((a) => a[0] === deviceId()) ? null : h("button", { onclick: () => add(deviceId(), "me (dev)") }, "Admit this device")),
    ap.allow.length ? h("div", { class: "scroll" }, h("table", { class: "tbl" }, h("tbody", {}, ...ap.allow.map(([i, l]) => h("tr", {},
      h("td", {}, h("b", {}, l || "(no label)"), i === deviceId() ? h("span", { class: "me" }, "THIS BROWSER") : null, h("div", { class: "mono" }, deviceCode(i))),
      h("td", { style: "text-align:right" }, h("button", { class: "bad", onclick: () => { ap.allow = ap.allow.filter((a) => a[0] !== i); S.apNote = "Not saved yet."; render(); } }, "Remove")))))))
      : h("div", { class: "sub" }, "Nobody admitted yet."),
    h("div", { class: "row", style: "justify-content:space-between;margin:14px 0 4px" }, h("b", {}, `Recently seen, not allowed (${knocks.length})`),
      knocks.length ? h("button", { onclick: () => { if (confirm("Clear this list?")) act({ act: "knockclear" }); } }, "Clear") : null),
    knocks.length ? h("div", { class: "scroll" }, h("table", { class: "tbl" }, h("tbody", {}, ...knocks.map((k) => h("tr", {},
      h("td", {}, h("b", {}, k.n || "(no name)"), h("div", { class: "mono" }, deviceCode(k.id))),
      h("td", { class: "sub" }, ago(k.last), k.ip ? h("div", { class: "mono" }, k.ip) : null),
      h("td", { style: "text-align:right" }, h("button", { class: "hot", onclick: () => add(k.id, k.n || "") }, "Allow")))))))
      : h("div", { class: "sub" }, "Nobody has hit the blocked page yet."),
    h("div", { class: "row", style: "margin-top:10px" }, h("button", { class: "hot", onclick: save }, "Save and apply"), h("span", { class: "sub" }, S.apNote || (ap.at ? "Last saved " + new Date(ap.at).toLocaleString() + (ap.mode === "all" ? " · open to every device" : "") : "Not saved yet: nobody can play."))));
}

// the image the blocked pages show (not approved / banned). Stored on the relay (POST /bimg, dev-signed); empty = the text page
// (or public/blocked.png if that file is deployed).
async function sha256hex(buf) { return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", buf)), (b) => b.toString(16).padStart(2, "0")).join(""); }
async function shrink(file) {
  // big photos are scaled down to 1920 px and re-encoded (keeps uploads small); GIFs are sent as they are
  if (file.type === "image/gif") return { buf: await file.arrayBuffer(), ct: "image/gif" };
  const bmp = await createImageBitmap(file), k = Math.min(1, 1920 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  const ct = file.type === "image/png" && file.size < 2.5e6 ? "image/png" : "image/jpeg";
  const blob = await new Promise((r) => c.toBlob(r, ct, 0.9));
  return { buf: await blob.arrayBuffer(), ct };
}
async function bimgPost(body, payload) {
  const m = await devSign(payload);
  const r = await fetch(RELAY + "/" + payload.t, { method: "POST", headers: { "x-dev-p": encodeURIComponent(m.p), "x-dev-sig": m.sig }, body });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(r.status === 404 ? "The relay doesn't have /bimg yet — redeploy it." : j.error || "relay said " + r.status);
}
// the title-screen poll + past polls: vote counts, who voted what, typed "Other" answers and ideas (relay POST /poll/<id>/answers, dev-signed)
// (TITLE_POLL is the one on the title screen; POLLS, the Stands poll and the racket vote are over)
function pollCards() { return [STAND_POLL, ...POLLS].map((P0) => pollCard(P0, false)); }
// racket ranking vote: who submitted (newest first) + the average rank of each idea; click a name to see their whole form
function rankVoteCard() {
  S.polls ||= {}; const st = (S.polls[RANK_POLL.id] ||= {});
  const load = async () => {
    st.note = "Loading…"; render();
    try {
      const m = await devSign({ t: "pollread", at: Date.now(), id: RANK_POLL.id });
      const r = await fetch(RELAY + "/poll/" + RANK_POLL.id + "/answers", { method: "POST", body: JSON.stringify(m) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "relay said " + r.status);
      st.data = j; st.note = j.ranks ? "" : "The relay doesn't return rankings yet: redeploy it.";
    } catch (e) { st.note = e.message === "nokey" ? "No dev key on this device." : "Couldn't load: " + (e.message || e); }
    render();
  };
  if (!st.data && !st.note) load();
  const ranks = (st.data && st.data.ranks) || [], label = Object.fromEntries(RANK_POLL.opts);
  const avg = RANK_POLL.opts.map(([id]) => {
    const L = ranks.map((x) => x.order.indexOf(id) + 1).filter((n) => n > 0);
    const fv = [0, 1, 2].map((k) => ranks.filter((x) => x.names?.[id] === k).length);   // votes for each of its 3 names
    return { id, n: L.length, avg: L.length ? L.reduce((a, b) => a + b, 0) / L.length : 99, firsts: ranks.filter((x) => x.order[0] === id).length, fv };
  }).sort((a, b) => a.avg - b.avg);
  const sel = ranks.find((x) => x.at + ":" + x.name === st.sel);
  const field = (q, a) => h("div", { class: "pan", style: "margin-top:8px" }, h("div", { class: "sub" }, q), h("div", { style: "white-space:pre-wrap;margin-top:4px" }, a));
  return h("div", { class: "card" }, h("h2", {}, "Racket vote · on the title screen"),
    h("div", { class: "sub", style: "margin-bottom:8px" }, `"${RANK_POLL.tag}" · ${ranks.length} submission${ranks.length === 1 ? "" : "s"}`),
    h("div", { class: "row" }, h("button", { onclick: load }, "Refresh")),
    ranks.length ? h("div", { style: "margin-top:10px" }, h("div", { class: "sub", style: "margin-bottom:4px" }, "Average rank (lower = more loved)"),
      ...avg.map((a, i) => h("div", { class: "row", style: "gap:8px;margin:2px 0" }, h("b", { style: "width:22px" }, String(i + 1)),
        h("span", { style: "flex:1" }, ...label[a.id].split(" / ").map((nm, k) => h("span", { style: k ? "opacity:.85" : "" }, (k ? " / " : "") + nm + (a.fv[k] ? ` (${a.fv[k]})` : "")))),
        h("span", { class: "chip" }, a.n ? "avg " + a.avg.toFixed(2) : "-"), h("span", { class: "chip ok" }, `#1 × ${a.firsts}`)))) : "",
    ranks.length ? h("div", { class: "sub", style: "margin-top:4px" }, "(n) = how many picked that name as the racket's best name") : "",
    h("div", { class: "sub", style: "margin:12px 0 4px" }, "Who submitted (click one)"),
    ranks.length ? h("div", { class: "row", style: "flex-wrap:wrap;gap:6px" }, ...ranks.map((x) => h("button", {
      class: st.sel === x.at + ":" + x.name ? "hot" : "", title: new Date(x.at).toLocaleString(),
      onclick: () => { st.sel = st.sel === x.at + ":" + x.name ? null : x.at + ":" + x.name; render(); } }, x.name || "anonymous"))) : h("div", { class: "sub" }, "Nobody yet."),
    sel ? h("div", { class: "pans", style: "margin-top:12px" },
      h("div", { class: "pan" }, h("b", {}, sel.name || "anonymous"), h("span", { class: "sub" }, " · " + new Date(sel.at).toLocaleString())),
      field(RANK_POLL.q, h("ol", { style: "margin:4px 0 0 18px;padding:0" }, ...sel.order.map((id) => h("li", {}, label[id] || id,
        sel.names?.[id] >= 0 ? h("b", { style: "margin-left:8px;color:#ffd36b" }, "★ " + (label[id] || "").split(" / ")[sel.names[id]]) : null)))),
      field("Any other ideas?", sel.other + (sel.between?.length === 2 ? `\nI rank this in between ranking ${sel.between[0]} and ${sel.between[1]}` : "")),
      field("Any questions?", sel.q)) : "",
    h("div", { class: "sub" }, st.note || ""));
}
// make your own polls (owner 2026-12-21): relay /polls keeps the list; a poll that is on shows on the title screen, answers are below each one
async function pollsAct(body) {
  S.cpNote = body.act === "list" ? "Loading…" : "Saving…"; render();
  try {
    const m = await devSign({ t: "polls", at: Date.now(), ...body });
    const r = await fetch(RELAY + "/polls", { method: "POST", body: JSON.stringify(m) }), j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(r.status === 404 ? "the relay doesn't have /polls yet, redeploy it" : j.error || "relay said " + r.status);
    S.cPolls = j.list; S.pPolls = j.players || []; S.cpNote = { add: "Added. It's on the title screen now.", set: "Saved.", del: "Deleted.", pdel: "Deleted." }[body.act] || "";
    if (body.act === "add") S.np = null;
  } catch (e) { S.cpNote = e.message === "nokey" ? "No dev key on this device." : "Couldn't do that: " + (e.message || e); }
  render();
}
function addPollCard() {
  if (!S.cPolls && !S.cpNote) pollsAct({ act: "list" });
  const N = (S.np ||= { q: "", ideas: false, opts: ["", ""], other: false }), full = "width:100%;box-sizing:border-box";
  const kind = (v, name) => h("button", { class: N.ideas === v ? "hot" : "", onclick: () => { N.ideas = v; render(); } }, name);
  return h("div", { class: "card" }, h("h2", {}, "Add a poll"),
    h("input", { style: full, maxlength: 160, placeholder: "Question", value: N.q, oninput: (e) => { N.q = e.target.value; } }),
    h("div", { class: "row", style: "margin:8px 0" }, kind(false, "Pick an option"), kind(true, "Players type ideas")),
    ...(N.ideas ? [h("div", { class: "sub" }, "Players type their own ideas and rate everyone's up or down.")] : [
      ...N.opts.map((t, i) => h("div", { class: "row", style: "margin-bottom:6px;flex-wrap:nowrap" },
        h("input", { style: "flex:1;min-width:0", maxlength: 100, placeholder: `Option ${i + 1}`, value: t, oninput: (e) => { N.opts[i] = e.target.value; } }),
        N.opts.length > 2 ? h("button", { title: "Remove this option", onclick: () => { N.opts.splice(i, 1); render(); } }, "✕") : null)),
      h("div", { class: "row" }, N.opts.length < 8 ? h("button", { onclick: () => { N.opts.push(""); render(); } }, "+ Option") : null,
        h("label", { class: "cb" }, h("input", { type: "checkbox", checked: N.other || null, onchange: (e) => { N.other = e.target.checked; } }), "Add \"Other\" (players type an answer)"))]),
    h("div", { class: "row", style: "margin-top:10px" }, h("button", { class: "good", onclick: () => {
      const opts = N.opts.map((t) => t.trim()).filter(Boolean);
      if (!N.q.trim()) { S.cpNote = "Type a question first."; return render(); }
      if (!N.ideas && opts.length < 2) { S.cpNote = "Needs at least 2 options."; return render(); }
      pollsAct({ act: "add", q: N.q, ideas: N.ideas, opts, other: N.other });
    } }, "Add poll")),
    h("div", { class: "sub", style: "margin-top:6px" }, S.cpNote || ""));
}
// polls players made in Social → Polls (owner 2026-12-22): see their answers, delete any of them
const playerPollCards = () => (S.pPolls || []).map((P) => { const c = pollCard(P, false);
  c.append(h("div", { class: "row", style: "margin-top:10px" }, h("span", { class: "sub" }, `Made by ${P.by} · ${P.until > Date.now() ? "ends" : "ended"} ${new Date(P.until).toLocaleString()}`),
    h("button", { class: "bad", onclick: () => { if (confirm(`Delete ${P.by}'s poll "${P.q}"?`)) pollsAct({ act: "pdel", id: P.id }); } }, "Delete poll")));
  return c; });
const myPollCards = () => (S.cPolls || []).map((P) => { const c = pollCard(P, P.on);
  c.append(h("div", { class: "row", style: "margin-top:10px" },
    h("button", { onclick: () => pollsAct({ act: "set", id: P.id, on: !P.on }) }, P.on ? "Take off the title screen" : "Put on the title screen"),
    h("button", { class: "bad", onclick: () => { if (confirm(`Delete the poll "${P.q}"?`)) pollsAct({ act: "del", id: P.id }); } }, "Delete poll")));
  return c; });
function pollCard(POLL, live) {
  S.polls ||= {}; const st = (S.polls[POLL.id] ||= {});
  const load = async () => {
    st.note = "Loading…"; render();
    try {
      const m = await devSign({ t: "pollread", at: Date.now(), id: POLL.id });
      const r = await fetch(RELAY + "/poll/" + POLL.id + "/answers", { method: "POST", body: JSON.stringify(m) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(r.status === 404 ? "The relay doesn't have poll answers yet — redeploy it." : j.error || "relay said " + r.status);
      st.data = j; st.note = "";
    } catch (e) { st.note = e.message === "nokey" ? "No dev key on this device." : "Couldn't load: " + (e.message || e); }
    render();
  };
  if (!st.data && !st.note) load();
  const P = st.data, c = (P && P.counts) || {}, total = Object.values(c).reduce((a, b) => a + b, 0);
  const title = h("h2", {}, "Poll answers" + (live ? " · on the title screen" : ""));
  // ideas (idea board, or the "Like what?" answers): every idea with its likes / dislikes; Delete removes one for everyone
  const del = async (id) => {
    if (!confirm("Delete this for everyone?")) return;
    try { const m = await devSign({ t: "pollread", at: Date.now(), id: POLL.id, del: id }); await fetch(RELAY + "/poll/" + POLL.id + "/answers", { method: "POST", body: JSON.stringify(m) }); } catch (e) { st.note = "Couldn't delete: " + (e.message || e); }
    load();
  };
  const ideaList = ((P && P.ideas) || []).slice().sort((a, b) => (b.up - b.down) - (a.up - a.down) || b.at - a.at);
  // who rated each idea up / down (relay "raters"; ratings from before names were kept show as "anonymous")
  const raters = (P && P.raters) || [];
  const whoRated = (id, r) => { const L = raters.filter((x) => x.idea === id && x.r === r);
    return h("div", { class: "row", style: "flex-wrap:wrap;gap:4px;margin-top:4px" }, h("span", { class: "sub" }, r === 1 ? "▲ Up:" : "▼ Down:"),
      ...(L.length ? L.map((x) => h("span", { class: "chip" + (r === 1 ? " ok" : " lock") }, x.name || "anonymous")) : [h("span", { class: "sub" }, "nobody")])); };
  const ideasEl = (label) => h("div", {}, h("div", { class: "sub", style: "margin:10px 0 4px" }, `${label} (${ideaList.length})`),
    ideaList.length ? h("div", { class: "pans" }, ...ideaList.map((x) => h("div", { class: "pan" },
      h("b", {}, x.name || "anonymous"), h("span", { class: "sub" }, ` · ${new Date(x.at).toLocaleString()} · ▲ ${x.up}  ▼ ${x.down}`),
      h("div", {}, x.text), whoRated(x.id, 1), whoRated(x.id, -1),
      h("button", { class: "bad", style: "margin-top:4px", onclick: () => del(x.id) }, "Delete"))))
      : h("div", { class: "sub" }, "None yet."));
  if (POLL.ideas) return h("div", { class: "card" }, title,
    h("div", { class: "sub", style: "margin-bottom:8px" }, POLL.q + (POLL.titleFrom ? ` (+ the top "${(POLLS.find((x) => x.id === POLL.titleFrom) || {}).q}" idea)` : "")),
    h("div", { class: "row" }, h("button", { onclick: load }, "Refresh")),
    ideasEl("Ideas"), h("div", { class: "sub" }, st.note || ""));
  return h("div", { class: "card" }, title,
    h("div", { class: "sub", style: "margin-bottom:8px" }, POLL.q),
    h("div", { class: "row" }, ...POLL.opts.map(([v, l]) => h("span", { class: "chip" }, `${l}: ${c[v] || 0}${total ? ` (${Math.round(((c[v] || 0) / total) * 100)}%)` : ""}`)),
      h("button", { onclick: load }, "Refresh")),
    // who voted for which option (votes cast before the relay kept names have no entry here)
    ...POLL.opts.filter(([v]) => v !== "other").map(([v, l]) => {
      const who = ((P && P.voters) || []).filter((x) => x.v === v);
      return h("div", { style: "margin-top:10px" }, h("div", { class: "sub", style: "margin-bottom:4px" }, `${l} (${who.length})`),
        who.length ? h("div", { class: "row", style: "flex-wrap:wrap;gap:6px" }, ...who.map((x) => h("span", { class: "chip", title: new Date(x.at).toLocaleString() }, x.name || "anonymous")))
          : h("div", { class: "sub" }, "Nobody yet."));
    }),
    POLL.ideasOn ? ideasEl(`"${POLL.ideasQ}" answers`) : "",
    POLL.opts.some(([v]) => v === "other") ? h("div", {}, h("div", { class: "sub", style: "margin:10px 0 4px" }, `"Other" answers (${(P && P.answers ? P.answers.length : 0)})`),
    P && P.answers && P.answers.length
      ? h("div", { class: "pans" }, ...P.answers.map((a) => h("div", { class: "pan" }, h("b", {}, a.name || "anonymous"), h("span", { class: "sub" }, " · " + new Date(a.at).toLocaleString()), h("div", {}, a.text))))
      : h("div", { class: "sub" }, "None yet.")) : "",
    h("div", { class: "sub" }, st.note || ""));
}

// every saved match replay (posted or not): watch (opens the game with ?replay=<id>) or delete (dev-signed {t:"clipdel"})
function clipsCard() {
  const load = async () => {
    S.clipNote = "Loading…"; render();
    try { const r = await fetch(RELAY + "/clips", { cache: "no-store" }); if (!r.ok) throw new Error("relay said " + r.status); S.clips = (await r.json()).clips || []; S.clipNote = ""; }
    catch (e) { S.clipNote = "Couldn't load: " + (e.message || e); }
    render();
  };
  const del = async (c) => {
    if (!confirm(`Delete the replay ${c.names?.[0]} vs ${c.names?.[1]} saved by ${c.by}?`)) return;
    try {
      const m = await devSign({ t: "clipdel", at: Date.now(), id: c.id });
      const r = await fetch(RELAY + "/clips/" + c.id, { method: "POST", body: JSON.stringify(m) });
      const j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) throw new Error(j.error || "relay said " + r.status);
      S.clips = S.clips.filter((x) => x.id !== c.id); say("Replay deleted.");
    } catch (e) { say("Couldn't delete: " + (e.message || e), true); }
  };
  if (!S.clips && !S.clipNote) load();
  const L = S.clips || [], kb = (n) => (n > 1e6 ? (n / 1e6).toFixed(1) + " MB" : Math.round(n / 1e3) + " kB");
  const dur = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  return h("div", { class: "card" }, h("div", { class: "row", style: "justify-content:space-between" }, h("h2", {}, `Replays (${L.length})`), h("button", { onclick: load }, "Refresh")),
    h("div", { class: "sub", style: "margin-bottom:8px" }, "Every saved replay, posted or not. Total " + kb(L.reduce((a, c) => a + (c.size || 0), 0)) + "."),
    L.length ? h("table", { class: "tbl" },
      h("tr", {}, h("th", {}, "Match"), h("th", {}, "Saved by"), h("th", {}, "When"), h("th", {}, "Status"), h("th", {}, "")),
      ...L.map((c) => h("tr", {},
        h("td", {}, h("b", {}, `${c.names?.[0]} ${c.score?.[0]} – ${c.score?.[1]} ${c.names?.[1]}`), h("div", { class: "why" }, `${c.mode} · ${dur(c.dur || 0)} · ${kb(c.size || 0)}`)),
        h("td", {}, c.by || "?"), h("td", { class: "sub" }, new Date(c.at).toLocaleString()),
        h("td", {}, h("span", { class: "chip " + (c.posted ? "ok" : "lock") }, c.posted ? "Posted" : "Not posted")),
        h("td", {}, h("div", { class: "row" }, h("a", { href: "./?replay=" + c.id, target: "_blank" }, h("button", {}, "Watch")), h("button", { class: "bad", onclick: () => del(c) }, "Delete"))))))
      : h("div", { class: "sub" }, S.clipNote || "No replays saved yet."),
    S.clipNote && L.length ? h("div", { class: "sub" }, S.clipNote) : null);
}

// game switches (relay /flags): switches that apply to everyone (UI style)
function loadFlagsOnce() {
  if (!S.flags) {
    S.flags = {};
    fetch(RELAY + "/flags", { cache: "no-store" }).then((r) => (r.ok ? r.json() : {})).then((f) => { S.flags = f || {}; render(); }).catch(() => { S.flagNote = "Couldn't read the switches (relay down or not redeployed yet)."; render(); });
  }
}
async function setFlag(k, v) {
    S.flagNote = "Saving…"; render();
    try {
      const m = await devSign({ t: "flags", at: Date.now(), flags: { [k]: v } });
      const r = await fetch(RELAY + "/flags", { method: "POST", body: JSON.stringify(m) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(r.status === 404 ? "The relay doesn't have /flags yet — redeploy it." : j.error || "relay said " + r.status);
      S.flags = j.flags; S.flagNote = "Saved. Players get it the next time they load the game.";
    } catch (e) { S.flagNote = e.message === "nokey" ? "No dev key on this device." : "Couldn't save: " + (e.message || e); }
    render();
}
// Sites (owner, 2026-12-11): turn each copy of the game on / off (relay flag site_<id>_off). Off = that site shows "not available
// here" with links to the sites still on; devices with the dev key get an "Open anyway" button there.
function sitesCard() {
  loadFlagsOnce();
  const here = thisSite(), off = (x) => !!S.flags[siteKey(x.id)], nOn = SITES.filter((x) => !off(x)).length;
  return h("div", { class: "card" }, h("h2", {}, "Sites"),
    h("div", { class: "sub", style: "margin-bottom:8px" }, "Where the game can be played. A site that's off shows \"This page isn't available\" with links to the sites that are on. Your devices with the dev key see that page too, with an \"Open anyway\" button."),
    ...SITES.map((x) => h("div", { class: "row" },
      h("b", {}, x.name + (x === here ? " (this site)" : "")),
      h("span", { class: "sub" }, off(x) ? "OFF: players see the not-available page" : "ON: players can play here"),
      h("button", { class: "", disabled: off(x), onclick: () => { if (nOn === 1 && !confirmOff()) return; setFlag(siteKey(x.id), true); } }, "Off"),
      h("button", { class: "hot", disabled: !off(x), onclick: () => setFlag(siteKey(x.id), false) }, "On"))),
    nOn === 0 ? h("div", { class: "sub", style: "color:#e88" }, "Every site is off: nobody without the dev key can play.") : "",
    h("div", { class: "sub" }, S.flagNote || ""));
}
// turning off the last site that's on closes the game for everyone; the note under the card says so instead of a browser dialog
let lastOffWarned = 0;
function confirmOff() { if (Date.now() - lastOffWarned < 8000) return true; lastOffWarned = Date.now(); S.flagNote = "That's the last site that's on: press Off again to close the game everywhere."; render(); return false; }
function flagsCard() {
  loadFlagsOnce(); const set = setFlag;
  // (the Founding Titan switch was removed at the owner's ask; he stays off)
  const toy = !!S.flags.toyui, forms = S.flags.awforms !== false, art = S.flags.simart !== false, rl = !S.flags.rl_off, ts = !S.flags.ts_off;
  return h("div", { class: "card" }, h("h2", {}, "Game switches"),
    h("div", { class: "row" }, h("b", {}, "Prank cutscene"), h("span", { class: "sub" }, "1 in 10,000 per racket pulled, once per player ever. This button opens the game and plays it (doesn't count)."), h("a", { href: "./?prank", target: "_blank" }, h("button", { class: "hot" }, "Play it"))),
    h("div", { class: "row" }, h("b", {}, "UI style"), h("span", { class: "sub" }, toy ? "TOY: the sprite-sheet buttons and logo (cream, amaranth, cocoa)" : "CLASSIC: the original slanted buttons"),
      h("button", { class: "", disabled: !toy, onclick: () => set("toyui", false) }, "Classic"),
      h("button", { class: "hot", disabled: toy, onclick: () => set("toyui", true) }, "Toy")),
    h("div", { class: "row" }, h("b", {}, "Awakening transformations"), h("span", { class: "sub" }, forms ? "ON: awakening turns the player into the technique's character (aw_<technique> models) with their weapon (aww_<technique>)" : "OFF: players keep their own avatar and racket while awakened"),
      h("button", { class: "", disabled: !forms, onclick: () => set("awforms", false) }, "Off"),
      h("button", { class: "hot", disabled: forms, onclick: () => set("awforms", true) }, "On")),
    h("div", { class: "row" }, h("b", {}, "Simulation key art"), h("span", { class: "sub" }, art ? "ON: Simulation modes show their painted images (public/ui/sim/<mode>.jpg)" : "OFF: Simulation modes show the plain line-art backdrops"),
      h("button", { class: "", disabled: !art, onclick: () => set("simart", false) }, "Off"),
      h("button", { class: "hot", disabled: art, onclick: () => set("simart", true) }, "On")),
    h("div", { class: "row" }, h("b", {}, "Rate limiting"), h("span", { class: "sub" }, rl ? "ON: the relay refuses an IP past 600 requests / 120 writes a minute (stops bot floods; takes up to 30 s to switch)" : "OFF: the relay lets any number of requests through"),
      h("button", { class: "", disabled: !rl, onclick: () => set("rl_off", true) }, "Off"),
      h("button", { class: "hot", disabled: rl, onclick: () => set("rl_off", false) }, "On")),
    h("div", { class: "row" }, h("b", {}, "Bot check"), h("span", { class: "sub" }, ts ? "ON: making an account needs the Cloudflare Turnstile check (needs the relay's TURNSTILE_SECRET)" : "OFF: accounts are made without the bot check"),
      h("button", { class: "", disabled: !ts, onclick: () => set("ts_off", true) }, "Off"),
      h("button", { class: "hot", disabled: ts, onclick: () => set("ts_off", false) }, "On")),
    h("div", { class: "sub" }, S.flagNote || ""));
}

// Updates (owner): one switch per big update + sub-switches; off = the game as it was right before that update (flags.js UPDATES)
function updatesCard() {
  loadFlagsOnce();
  const on = (k) => S.flags[k] !== false;
  const sw = (k, label, sub, big) => h("div", { class: "row" }, h(big ? "b" : "span", { style: big ? "" : "font-weight:700;padding-left:18px" }, label),
    h("span", { class: "sub" }, (on(k) ? "ON: " : "OFF: ") + sub),
    h("button", { class: "", disabled: !on(k), onclick: () => setFlag(k, false) }, "Off"),
    h("button", { class: "hot", disabled: on(k), onclick: () => setFlag(k, true) }, "On"));
  return UPDATES.map((U) => h("div", { class: "card" }, h("h2", {}, U.name),
    sw(U.id, "Whole update", "everything in this update (turning it off brings back the previous version)", true),
    ...U.subs.map(([k, label, sub]) => sw(k, label, sub + (on(U.id) ? "" : " (the whole update is off)"))),
    h("div", { class: "sub" }, S.flagNote || "")));
}

function imageCard() {
  const prev = h("img", { class: "bprev", alt: "", src: RELAY + "/bimg?v=" + (S.bimgV || 0) });
  prev.onerror = () => { prev.replaceWith(h("div", { class: "sub bnone" }, "No custom image: blocked devices see the plain \"This page isn't available\" text page.")); };
  const file = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/gif" });
  const note = h("span", { class: "sub" }, S.bimgNote || "");
  const upload = async () => {
    const f = file.files && file.files[0]; if (!f) { S.bimgNote = "Pick an image first."; return render(); }
    S.bimgNote = "Uploading…"; render();
    try {
      const { buf, ct } = await shrink(f);
      await bimgPost(buf, { t: "bimg", at: Date.now(), h: await sha256hex(buf), ct });
      S.bimgNote = "Saved. Blocked pages show it from now on."; S.bimgV = Date.now();
    } catch (e) { S.bimgNote = e.message === "nokey" ? "No dev key on this device." : "Couldn't upload: " + (e.message || e); }
    render();
  };
  const remove = async () => {
    if (!confirm("Remove the custom image? Blocked pages go back to the text page.")) return;
    try { await bimgPost("", { t: "bimg", at: Date.now(), del: true }); S.bimgNote = "Removed."; S.bimgV = Date.now(); } catch (e) { S.bimgNote = "Couldn't remove: " + (e.message || e); }
    render();
  };
  return h("div", { class: "card" }, h("h2", {}, "Blocked page image"),
    h("div", { class: "sub", style: "margin-bottom:8px" }, "Shown full-screen to devices that aren't approved or are banned (their device code and Reload button stay on top)."),
    h("div", { class: "bwrap" }, prev),
    h("div", { class: "row", style: "margin-top:10px" }, file, h("button", { class: "hot", onclick: upload }, "Upload"), h("button", { class: "bad", onclick: remove }, "Remove"), note));
}

// boss models (relay /bmodel/<id>, index /bmodels): a .glb per boss that replaces its default look in every match. Models
// ripped from games live only here, never in the repo. Several files at once: each file named <boss id>.glb goes to that boss.
// aw_<technique id> = awakening transformation: the player turns into that model while the technique is awakened
// (owner: "i uploaded it and it's not showing up": the extra Perona looks, her ghost and Lucy's tablet were missing here, so the
// files were refused). Extra looks aw_<id>_2.._5 (keep in step with FORM_VARIANTS in bossmodel.js), plus every other id the game asks for.
const BOSS_MODEL_IDS = [...BOSS_IDS, "dio_stand", "wall_titan", "founder", ...Object.keys(AWAKEN).map((k) => "aw_" + k), ...Object.keys(AWAKEN).map((k) => "aww_" + k),
  ...[].flatMap((k) => [2, 3, 4, 5].map((n) => "aw_" + k + "_" + n)), "awt_quickhack", "perona_ghost", "kumacy", "mahoraga", "aww_asura_l", "aww_asura_m",
  "ab_lion", "ab_mikasa", "ab_susanoo", "ab_yoyo", "ab_hecate",   // awakening ability helpers (keep in step with AB_MODELS in bossmodel.js)
  "sbr_valkyrie", "sbr_slowdancer", "sbr_gyro", "sbr_johnny",   // Steel Ball Run horses + riders (SBR_MODEL_IDS in bossmodel.js)
  ...E4_MODEL_IDS,   // Elite Four members (elite/config.js): optional, like the gym leaders
  ...GYM_MODEL_IDS,   // Gym Challenge leaders (gym/config.js): optional, the avatar look stays until one is uploaded
  ...SPECIES.map((sp) => "pk_" + sp.id),   // Pokémon Season: real Pokémon models (pokemon/pkmodels.js), the blocky look stays for species without one
  ...STAND_MODEL_IDS];   // JoJo pass Stands (jojo/data.js): upload them any time, the game uses them once the JoJo season starts
function modelCard() {
  const status = h("div", { class: "sub", style: "line-height:1.6" }, S.bmNote || "Checking…");
  if (!S.bmIdx) fetch(RELAY + "/bmodels", { cache: "no-store" }).then((r) => (r.ok ? r.json() : {})).then((m) => { S.bmIdx = m; render(); }).catch(() => { status.textContent = "Couldn't reach the relay."; });
  const list = S.bmIdx ? BOSS_MODEL_IDS.map((id) => `${id}: ${S.bmIdx[id] ? "custom model (" + new Date(S.bmIdx[id]).toLocaleDateString() + ")" : "default look"}`).join(" · ") : "";
  const pick = h("select", {}, ...BOSS_MODEL_IDS.map((id) => h("option", { value: id }, id)));
  const file = h("input", { type: "file", accept: ".glb,model/gltf-binary", multiple: true });
  const send = async (id, buf, del) => {
    const pay = del ? { t: "bmodel", id, at: Date.now(), del: true } : { t: "bmodel", id, at: Date.now(), h: await sha256hex(buf), ct: "model/gltf-binary" };
    const m = await devSign(pay);
    const r = await fetch(RELAY + "/bmodel" + (id === "ironclad" ? "" : "/" + id), { method: "POST", headers: { "x-dev-p": encodeURIComponent(m.p), "x-dev-sig": m.sig }, body: del ? "" : buf });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || "relay said " + r.status);
  };
  const upload = async () => {
    const fs = [...(file.files || [])]; if (!fs.length) { S.bmNote = "Pick .glb files first."; return render(); }
    const done = [];
    for (const f of fs) {
      const base = f.name.replace(/\.glb$/i, "").toLowerCase(), id = BOSS_MODEL_IDS.includes(base) ? base : fs.length === 1 ? pick.value : null;
      if (!id) { done.push(`${f.name}: name it <boss id>.glb`); continue; }
      if (f.size > 12e6) { done.push(`${f.name}: over 12 MB`); continue; }
      S.bmNote = `Uploading ${f.name} as ${id}…`; status.textContent = S.bmNote;
      try { await send(id, await f.arrayBuffer()); done.push(`${id}: saved`); } catch (e) { done.push(`${id}: ${e.message === "nokey" ? "no dev key on this device" : e.message || e}`); }
    }
    S.bmNote = done.join(" · ") + ". Matches started after a page reload use them."; S.bmIdx = null; render();
  };
  const remove = async () => {
    if (!confirm(`Remove the custom model of ${pick.value}? It goes back to its default look.`)) return;
    try { await send(pick.value, null, true); S.bmNote = "Removed."; } catch (e) { S.bmNote = "Couldn't remove: " + (e.message || e); }
    S.bmIdx = null; render();
  };
  return h("div", { class: "card" }, h("h2", {}, "Boss models"),
    h("div", { class: "sub", style: "margin-bottom:8px;line-height:1.5" },
      "Upload .glb files (12 MB max each). Pick several at once if they are named after the boss (akaza.glb, dio.glb, dio_stand.glb…), or one file for the boss picked here. ",
      "Scaled to the boss's height, feet on the floor, facing +Z (Blender: -Y). To animate, the skeleton needs the game's bone names: ",
      "Hips, Spine, Chest, Neck, Head, ArmL/R, ForearmL/R, HandL/R, LegL/R, ShinL/R, FootL/R."),
    h("div", { class: "row" }, pick, file, h("button", { class: "hot", onclick: upload }, "Upload"), h("button", { class: "bad", onclick: remove }, "Remove")),
    h("div", { style: "margin-top:8px" }, status), h("div", { class: "sub", style: "margin-top:6px;font-size:12px" }, list));
}

function manualCard() {
  const id = h("input", { placeholder: "device id or IP address", style: "flex:1" }), why = h("input", { placeholder: "reason (only you see it)", style: "flex:1" });
  return h("div", { class: "card" }, h("h2", {}, "Ban by hand"),
    h("div", { class: "sub", style: "margin-bottom:8px" }, "For a device or IP that isn't in the list yet."),
    h("div", { class: "row" }, id, why, h("button", { class: "bad", onclick: () => {
      const v = id.value.trim(); if (!v) return say("Enter a device id or an IP.", true);
      const isIp = /[.:]/.test(v); act({ act: "ban", [isIp ? "ip" : "d"]: v, why: why.value.trim() });
    } }, "Ban")));
}

// ban dialog: reason + whether to ban the device's last IP too
function banDialog(dv) {
  const why = h("input", { placeholder: "reason (optional, only you see it)" }), ipBox = h("input", { type: "checkbox", checked: !!dv.ip });
  const dlg = h("dialog", {}, h("div", { class: "col" },
    h("h2", { style: "margin:0" }, "Ban " + (dv.n || dv.id)),
    h("div", { class: "mono" }, dv.id + (dv.ip ? " · " + dv.ip : "")),
    why,
    dv.ip ? h("label", { class: "cb" }, ipBox, "Also ban their IP (stops them clearing the browser to get back in; can catch others on the same network)") : null,
    h("div", { class: "row", style: "justify-content:flex-end" },
      h("button", { onclick: () => dlg.close() }, "Cancel"),
      h("button", { class: "bad", onclick: async () => { dlg.close(); await act({ act: "ban", d: dv.id, why: why.value.trim(), withIp: ipBox.checked }); } }, "Ban"))));
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg); dlg.showModal(); why.focus();
}

function devicesCard() {
  const d = S.data, ipBanned = new Set(d.ips.map((x) => x.ip));
  const status = (dv) => (dv.ban ? "ban" : ipBanned.has(dv.ip) ? "ipban" : dv.ok ? "ok" : "lock");
  const q = S.q.toLowerCase();
  const list = d.devices.filter((dv) => {
    const s = status(dv);
    if (S.filter === "banned" && s !== "ban" && s !== "ipban") return false;
    if (S.filter === "recent" && Date.now() - dv.last > 864e5) return false;
    return !q || [dv.n, dv.id, dv.ip, dv.g && deviceCode(dv.g)].some((x) => String(x || "").toLowerCase().includes(q));
  });
  const search = h("input", { placeholder: "search name, id, code or IP", value: S.q, style: "flex:1;min-width:180px" });
  search.oninput = () => { S.q = search.value; const p = search.selectionStart; render(); const s2 = app.querySelector("input[data-s]"); if (s2) { s2.focus(); s2.setSelectionRange(p, p); } };
  search.dataset.s = "1";
  const tab = (k, label) => h("button", { class: "tab" + (S.filter === k ? " on" : ""), onclick: () => { S.filter = k; render(); } }, label);
  const nBan = d.devices.filter((dv) => dv.ban).length;
  const chip = (s) => s === "ban" ? h("span", { class: "chip ban" }, "Banned") : s === "ipban" ? h("span", { class: "chip ban" }, "IP banned")
    : s === "ok" ? h("span", { class: "chip ok" }, "Can play") : h("span", { class: "chip lock" }, "Not unlocked");
  const rows = list.map((dv) => {
    const s = status(dv);
    return h("tr", { class: s === "ban" || s === "ipban" ? "banned" : "" },
      h("td", {}, h("b", {}, dv.n || "—"), dv.id === myId ? h("span", { class: "me" }, "THIS BROWSER") : null,
        h("div", { class: "mono" }, dv.id), h("div", { class: "why" }, "Device code: ", h("span", { class: "mono" }, dv.g ? deviceCode(dv.g) : "not known yet")), dv.ban && dv.ban.why ? h("div", { class: "why" }, "Reason: " + dv.ban.why) : null),
      h("td", { class: "mono hide-sm" }, dv.ip || "—"),
      h("td", { title: fmt(dv.last) }, ago(dv.last), h("div", { class: "why hide-sm" }, "first " + fmt(dv.first))),
      h("td", {}, chip(s)),
      h("td", { style: "text-align:right" }, dv.ban || s === "ipban"
        ? h("button", { class: "good", onclick: () => act({ act: "unban", d: dv.id, ip: s === "ipban" ? dv.ip : "" }) }, "Unban")
        : h("button", { class: "bad", onclick: () => banDialog(dv) }, "Ban")));
  });
  return h("div", { class: "card" },
    h("div", { class: "row", style: "justify-content:space-between;margin-bottom:10px" },
      h("h2", { style: "margin:0" }, `Devices (${d.devices.length})`),
      h("button", { onclick: () => act({ act: "list" }) }, "Refresh")),
    h("div", { class: "row", style: "margin-bottom:10px" }, tab("all", "All"), tab("recent", "Last 24 h"), tab("banned", `Banned (${nBan})`), search),
    list.length ? h("div", { class: "scroll" }, h("table", { class: "tbl" },
      h("thead", {}, h("tr", {}, h("th", {}, "Player"), h("th", { class: "hide-sm" }, "IP"), h("th", {}, "Last seen"), h("th", {}, "Status"), h("th", {}, ""))),
      h("tbody", {}, ...rows)))
      : h("div", { class: "sub" }, d.devices.length ? "Nothing matches." : "No devices yet. They show up here the first time someone opens the game."));
}

// usernames from the chat registry; "Today" = first took a name today (this computer's date)
function namesCard() {
  const d = S.data, names = (d.names || []).slice().sort((a, b) => b.t - a.t);
  const day0 = new Date(); day0.setHours(0, 0, 0, 0);
  const shown = S.nf === "today" ? names.filter((x) => x.t >= day0.getTime()) : names;
  const byId = new Map(d.devices.map((dv) => [dv.id, dv]));
  const tab = (k, label) => h("button", { class: "tab" + (S.nf === k ? " on" : ""), onclick: () => { S.nf = k; render(); } }, label);
  const nToday = names.filter((x) => x.t >= day0.getTime()).length;
  return h("div", { class: "card" },
    h("div", { class: "row", style: "justify-content:space-between;margin-bottom:10px" },
      h("h2", { style: "margin:0" }, "Usernames"),
      h("div", { class: "row" }, tab("today", `Joined today (${nToday})`), tab("all", `All (${names.length})`))),
    h("div", { class: "sub", style: "margin-bottom:8px" }, "Everyone who set a chat username, newest first. The time is when their device first took a name."),
    shown.length ? h("div", { class: "scroll" }, h("table", { class: "tbl" },
      h("thead", {}, h("tr", {}, h("th", {}, "Username"), h("th", {}, "Joined"), h("th", {}, "Status"), h("th", {}, ""))),
      h("tbody", {}, ...shown.map((x) => {
        const dv = byId.get(x.i) || { id: x.i, n: x.n, ip: "" }, banned = !!(dv.ban);
        return h("tr", { class: banned ? "banned" : "" },
          h("td", {}, h("b", {}, x.n), x.i === myId ? h("span", { class: "me" }, "THIS BROWSER") : null, h("div", { class: "mono" }, x.i), ...codeLines(codesOf(x.n, [dv]))),
          h("td", { title: fmt(x.t) }, x.t ? new Date(x.t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "unknown"),
          h("td", {}, banned ? h("span", { class: "chip ban" }, "Banned") : byId.has(x.i) ? h("span", { class: "chip ok" }, "Seen") : h("span", { class: "chip lock" }, "Not back yet")),
          h("td", { style: "text-align:right" }, banned
            ? h("button", { class: "good", onclick: () => act({ act: "unban", d: x.i }) }, "Unban")
            : h("button", { class: "bad", onclick: () => banDialog({ ...dv, n: dv.n || x.n }) }, "Ban")));
      }))))
      : h("div", { class: "sub" }, S.nf === "today" ? "Nobody set a username today." : "No usernames yet."));
}

function ipCard() {
  const d = S.data; if (!d.ips.length) return null;
  return h("div", { class: "card" }, h("h2", {}, `IP bans (${d.ips.length})`),
    h("table", { class: "tbl" }, h("tbody", {}, ...d.ips.map((b) => h("tr", {},
      h("td", { class: "mono" }, b.ip), h("td", {}, b.why || h("span", { class: "sub" }, "no reason"), b.d ? h("div", { class: "why" }, "with device " + b.d) : null),
      h("td", { class: "hide-sm" }, ago(b.at)),
      h("td", { style: "text-align:right" }, h("button", { class: "good", onclick: () => act({ act: "unban", ip: b.ip }) }, "Unban")))))));
}

// give rackets (relay /grant): picks go straight into that account's save; their game takes it on its next load / tab switch
function giveCard() {
  const G = S.give || (S.give = { u: "", pick: {}, rank: 4, note: "" });
  const list = RACKETS.slice().sort((a, b) => RARITY[b.rarity].tier - RARITY[a.rarity].tier);
  const u = h("input", { placeholder: "username", maxlength: 16, style: "flex:1", value: G.u, autocomplete: "off", spellcheck: "false", oninput: (e) => { G.u = e.target.value; } });
  const rank = h("select", { onchange: (e) => { G.rank = +e.target.value; } }, ...[0, 1, 2, 3, 4, 9, 24, 49, 99].map((n) => h("option", { value: n, selected: G.rank === n }, "R" + (n + 1) + (n > 4 ? " (Bare Hand only)" : ""))));
  const pickAll = (f) => { G.pick = {}; for (const r of list) if (f(r)) G.pick[r.id] = true; render(); };
  const n = Object.keys(G.pick).filter((k) => G.pick[k]).length;
  const go = async () => {
    const name = G.u.trim(), ids = Object.keys(G.pick).filter((k) => G.pick[k]);
    if (name.length < 2) { G.note = "Type a username."; return render(); }
    if (!ids.length) { G.note = "Pick at least one racket."; return render(); }
    if (!confirm(`Give ${ids.length} racket${ids.length > 1 ? "s" : ""} at R${G.rank + 1} to ${name}?`)) return;
    G.note = "Giving…"; render();
    try {
      const m = await devSign({ t: "grant", at: Date.now(), u: name, rk: Object.fromEntries(ids.map((id) => [id, id === "barehand" ? G.rank : Math.min(4, G.rank)])) });
      const r = await fetch(RELAY + "/grant", { method: "POST", body: JSON.stringify(m) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(r.status === 404 && !j.error ? "The relay doesn't have /grant yet — redeploy it." : j.error || "relay said " + r.status);
      G.note = `Gave ${j.given.length} racket${j.given.length > 1 ? "s" : ""} at R${G.rank + 1} to ${j.name} (profile id ${j.id || "?"}). They get them the next time the game loads or they switch back to its tab.`;
    } catch (e) { G.note = e.message === "nokey" ? "No dev key on this device." : "Couldn't give: " + (e.message || e); }
    render();
  };
  const tag = (r) => (isBossWeapon(r) ? " · boss" : r.exclusive === "pass" ? " · pass" : "");
  return h("div", { class: "card" }, h("h2", {}, "Give rackets"),
    h("div", { class: "sub", style: "margin-bottom:8px" }, "Puts rackets into a player's account save (1 copy if they don't own it, fuse rank raised to the rank you pick; never lowered)."),
    h("div", { class: "row" }, u, h("b", {}, "Rank"), rank),
    h("div", { class: "row", style: "flex-wrap:wrap;gap:6px;margin:8px 0" },
      h("button", { onclick: () => pickAll((r) => !isBossWeapon(r)) }, "All except boss weapons"),
      h("button", { onclick: () => pickAll(() => true) }, "Everything"),
      h("button", { onclick: () => pickAll(() => false) }, "None"),
      h("span", { class: "sub" }, n + " picked")),
    h("div", { style: "display:grid;gap:4px;grid-template-columns:repeat(auto-fill,minmax(220px,1fr))" },
      ...list.map((r) => h("label", { class: "cb" },
        h("input", { type: "checkbox", checked: !!G.pick[r.id], onchange: (e) => { G.pick[r.id] = e.target.checked; render(); } }),
        h("span", { style: "color:" + RARITY[r.rarity].color }, r.name), h("span", { class: "sub" }, RARITY[r.rarity].name + tag(r))))),
    h("div", { class: "row", style: "margin-top:10px" }, h("button", { class: "hot", disabled: !n, onclick: go }, "Give")),
    h("div", { class: "sub" }, G.note || ""));
}

// put a pull card deleted by mistake back in public chat (relay /grant "pullcard"), at the time it was posted
function pullCardBack() {
  const pad = (v) => String(v).padStart(2, "0"), d = new Date(), G = S.pullb || (S.pullb = { n: "", r: "horizon", c: 1, note: "", when: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` });
  const go = async () => {
    if (G.busy) return; G.busy = true; G.note = "Saving…"; render();
    try { const j = await grantPost({ t: "pullcard", n: G.n.trim(), r: G.r, c: Math.floor(+G.c) || 1, when: new Date(G.when).getTime() }); G.note = `Back in chat for ${j.n}. Players see it once their game reloads.`; }
    catch (e) { G.note = e.message === "nokey" ? "No dev key on this device." : "Didn't work: " + (e.message || e); }
    G.busy = false; render();
  };
  return h("div", { class: "card" }, h("h2", {}, "Put back a pull card"),
    h("div", { class: "sub", style: "margin-bottom:8px" }, "For a pull message you deleted by mistake. It only changes chat, not the player's rackets."),
    h("div", { class: "row" },
      h("input", { placeholder: "username", maxlength: 16, style: "flex:1", value: G.n, autocomplete: "off", spellcheck: "false", oninput: (e) => { G.n = e.target.value; } }),
      h("select", { "aria-label": "Racket", onchange: (e) => { G.r = e.target.value; } }, ...["horizon", "cupidium", "barehand"].map((id) => h("option", { value: id, selected: G.r === id }, RACKETS.find((r) => r.id === id).name))),
      h("input", { type: "number", "aria-label": "How many", title: "How many (x2, x3...)", min: 1, style: "width:80px", value: G.c, oninput: (e) => { G.c = e.target.value; } }),
      h("input", { type: "datetime-local", "aria-label": "When it was pulled", value: G.when, oninput: (e) => { G.when = e.target.value; } }),
      h("button", { class: "hot", disabled: G.busy, onclick: go }, "Put back")),
    h("div", { class: "sub" }, G.note));
}

// take rackets away (relay /grant "rackets" + "unrack"): look a player up, tick what goes. Every copy and the fuse rank are removed.
function removeCard() {
  const G = S.unrack || (S.unrack = { u: "", who: null, pick: {}, note: "", busy: false });
  const fail = (e) => { G.note = e.message === "nokey" ? "No dev key on this device." : "Didn't work: " + (e.message || e); };
  const load = async () => { const j = await grantPost({ t: "rackets", u: G.u.trim() }); G.who = { ...j, u: G.u.trim() }; G.pick = {}; };
  const run = async (f) => { if (G.busy) return; G.busy = true; G.note = "Loading…"; render(); try { await f(); } catch (e) { fail(e); } G.busy = false; render(); };
  const look = () => {
    if (G.u.trim().length < 2) { G.note = "Type a username."; return render(); }
    G.who = null; run(async () => { await load(); G.note = ""; });
  };
  const u = h("input", { placeholder: "username", maxlength: 16, style: "flex:1", value: G.u, autocomplete: "off", spellcheck: "false", oninput: (e) => { G.u = e.target.value; }, onkeydown: (e) => { if (e.key === "Enter") look(); } });
  const W = G.who, name = (id) => RACKETS.find((r) => r.id === id)?.name || id, tier = (id) => { const r = RACKETS.find((x) => x.id === id); return r ? RARITY[r.rarity].tier : -1; };
  const own = W ? [...new Set([...Object.keys(W.inv), ...Object.keys(W.ranks)])].filter((id) => id !== "practice" && (W.inv[id] || W.ranks[id])).sort((a, b) => tier(b) - tier(a)) : [];
  const ids = own.filter((id) => G.pick[id]);
  const go = () => {
    if (!confirm(`Remove ${ids.map(name).join(", ")} from ${W.name}? Every copy and the fuse rank are deleted. This can't be undone.`)) return;
    run(async () => {
      const j = await grantPost({ t: "unrack", u: W.u, ids });
      const said = `Removed ${j.gone.map(name).join(", ") || "nothing"} from ${j.name}. Their game updates the next time it loads, saves or they switch back to its tab.`;
      G.who = null; G.note = said; await load().catch(() => {}); loadLog();
    });
  };
  return h("div", { class: "card" }, h("h2", {}, "Remove rackets"),
    h("div", { class: "sub", style: "margin-bottom:8px" }, "Takes rackets out of a player's account save: every copy and the fuse rank. A removed Bare Hand only comes back if you give it again; Event Horizon and Cupidium only by a gift or new pulls."),
    h("div", { class: "row" }, u, h("button", { disabled: G.busy, onclick: look }, "Show rackets")),
    W ? h("div", { class: "sub", style: "margin:8px 0" }, own.length ? `${W.name} owns ${own.length} racket${own.length === 1 ? "" : "s"}:` : `${W.name} only has the Practice racket.`) : null,
    own.length ? h("div", { style: "display:grid;gap:4px;grid-template-columns:repeat(auto-fill,minmax(220px,1fr))" },
      ...own.map((id) => h("label", { class: "cb" },
        h("input", { type: "checkbox", checked: !!G.pick[id], onchange: (e) => { G.pick[id] = e.target.checked; render(); } }),
        h("span", { style: "color:" + (RARITY[RACKETS.find((r) => r.id === id)?.rarity]?.color || "inherit") }, name(id)),
        h("span", { class: "sub" }, `R${((+W.ranks[id] || 0) + 1).toLocaleString("en-US")} · ×${(+W.inv[id] || 0).toLocaleString("en-US")}${W.equipped === id ? " · equipped" : ""}`)))) : null,
    own.length ? h("div", { class: "row", style: "margin-top:10px" }, h("button", { class: "bad", disabled: !ids.length || G.busy, onclick: go }, ids.length ? `Remove ${ids.length}` : "Remove")) : null,
    h("div", { class: "sub" }, G.note));
}

// Passwords (relay /acct/setpw + /acct/passwords): set a password for any existing account by username. The list shows only
// the passwords set here (players' own passwords are never stored); setting one here replaces that account's password.
function passwordsCard() {
  const P = S.pw || (S.pw = { u: "", pw: "", note: "" });
  const load = async () => {
    S.pwNote = "Loading…"; render();
    try {
      const m = await devSign({ t: "pwread", at: Date.now() });
      const r = await fetch(RELAY + "/acct/passwords", { method: "POST", body: JSON.stringify(m) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(r.status === 404 ? "The relay doesn't have passwords yet — redeploy it (cd relay && npx wrangler deploy)." : j.error || "relay said " + r.status);
      S.pws = j.list || []; S.pwNote = "";
    } catch (e) { S.pwNote = e.message === "nokey" ? "No dev key on this device." : "Couldn't load: " + (e.message || e); }
    render();
  };
  if (!S.pws && !S.pwNote) load();
  const u = h("input", { placeholder: "username", maxlength: 16, style: "flex:1", value: P.u, autocomplete: "off", spellcheck: "false", oninput: (e) => { P.u = e.target.value; } });
  // passwords stay hidden (****) until Show is pressed (owner 2026-12-14)
  const shown = S.pwShown || (S.pwShown = new Set());
  const pw = h("input", { type: P.show ? "text" : "password", placeholder: "new password", maxlength: 64, style: "flex:1", autocomplete: "new-password", spellcheck: "false", value: P.pw, oninput: (e) => { P.pw = e.target.value; } });
  const pwShow = h("button", { onclick: () => { P.show = !P.show; pw.type = P.show ? "text" : "password"; pwShow.textContent = P.show ? "Hide" : "Show"; } }, P.show ? "Hide" : "Show");
  const set = async () => {
    const name = P.u.trim(), pass = P.pw;
    if (name.length < 2) { P.note = "Type a username."; return render(); }
    if (pass.length < 8) { P.note = "Use at least 8 characters for the password."; return render(); }
    if (!confirm(`Set ${name}'s password to "${pass}"?`)) return;
    P.note = "Setting…"; render();
    try {
      const k = await acctKey(name, pass);
      const m = await devSign({ t: "setpw", at: Date.now(), u: name, k, pw: pass });
      const r = await fetch(RELAY + "/acct/setpw", { method: "POST", body: JSON.stringify(m) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(r.status === 404 && !j.error ? "The relay doesn't have /acct/setpw yet — redeploy it." : j.error || "relay said " + r.status);
      P.note = `Set ${name}'s password. If they're signed in, they keep playing; they'll only need it to log in on a new device.`; P.pw = "";
    } catch (e) { P.note = e.message === "nokey" ? "No dev key on this device." : "Couldn't set it: " + (e.message || e); }
    load();
  };
  u.onkeydown = pw.onkeydown = (e) => { if (e.key === "Enter") set(); };
  const forget = async (x) => {
    if (!confirm(`Forget the saved password for ${x.u}? (Their account password isn't changed — this only removes it from this list.)`)) return;
    try { const m = await devSign({ t: "pwread", at: Date.now(), del: x.key }); await fetch(RELAY + "/acct/passwords", { method: "POST", body: JSON.stringify(m) }); } catch (e) { S.pwNote = "Couldn't forget: " + (e.message || e); }
    load();
  };
  const L = S.pws || [];
  return h("div", { class: "card" }, h("h2", {}, "Set a password"),
    h("div", { class: "sub", style: "margin-bottom:8px" }, "Set the password for an existing account by username (it won't create a new one). A player who's already signed in keeps playing without logging in again — the new password is only needed to log in on a new device (or after logging out)."),
    h("div", { class: "row" }, u, pw, pwShow, h("button", { class: "hot", onclick: set }, "Set password")),
    h("div", { class: "sub" }, P.note || ""),
    h("div", { class: "row", style: "justify-content:space-between;margin:14px 0 6px" }, h("h2", { style: "margin:0" }, `Passwords you set (${L.length})`), h("button", { onclick: load }, "Refresh")),
    h("div", { class: "sub", style: "margin-bottom:8px" }, "Only passwords set here are shown — players' own passwords are never stored."),
    L.length ? h("div", { class: "scroll" }, h("table", { class: "tbl" },
      h("thead", {}, h("tr", {}, h("th", {}, "Username"), h("th", {}, "Password"), h("th", {}, "Set"), h("th", {}, ""))),
      h("tbody", {}, ...L.map((x) => h("tr", {},
        h("td", {}, h("b", {}, x.u || "—")),
        h("td", { class: "mono" }, shown.has(x.key) ? (x.pw || "—") : "••••••••", " ",
          h("button", { onclick: () => { shown.has(x.key) ? shown.delete(x.key) : shown.add(x.key); render(); } }, shown.has(x.key) ? "Hide" : "Show")),
        h("td", { class: "sub", title: fmt(x.at) }, ago(x.at)),
        h("td", { style: "text-align:right" }, h("button", { class: "bad", onclick: () => forget(x) }, "Forget")))))))
      : h("div", { class: "sub" }, S.pwNote || "You haven't set any passwords yet."),
    S.pwNote && L.length ? h("div", { class: "sub" }, S.pwNote) : null);
}

// give / take tickets + the log of everything given (relay /grant, owner 2026-12-15). Undo reverses one entry once.
const TICKETS = { spins: "Spins", dspins: "Daily Spins", scrolls: "Technique Scrolls" };
const tkName = (k) => TICKETS[k] || (k === "lucky" ? "Lucky Spins (old)" : k);   // the log still holds Lucky Spin entries
async function grantPost(p) {
  const m = await devSign({ at: Date.now(), ...p });
  const r = await fetch(RELAY + "/grant", { method: "POST", body: JSON.stringify(m) }), j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.error || "relay said " + r.status);
  return j;
}
const spinS = () => S.spin || (S.spin = { u: "", k: "spins", n: 10, note: "", log: null, busy: false });
async function loadLog() { const G = spinS(); try { const j = await grantPost({ t: "grants" }); G.log = [...j.list, ...(j.refused || [])].sort((a, b) => b.at - a.at); G.logErr = ""; } catch (e) { G.log ||= []; G.logErr = "Couldn't load: " + (e.message || e); } render(); }
function spinsPage() {
  const G = spinS(); if (!G.log && !G.loading) { G.loading = true; loadLog(); }
  const run = async (p, ok) => {
    if (G.busy) return; G.busy = true; G.note = "Saving…"; render();
    try { G.note = ok(await grantPost(p)); } catch (e) { G.note = e.message === "nokey" ? "No dev key on this device." : "Didn't work: " + (e.message || e); }
    G.busy = false; loadLog();
  };
  const said = (j) => `${j.n > 0 ? "Gave" : "Took"} ${Math.abs(j.n).toLocaleString("en-US")} ${tkName(j.k)} ${j.n > 0 ? "to" : "from"} ${j.name}: ${j.was.toLocaleString("en-US")} before, ${j.now.toLocaleString("en-US")} now.`;
  const go = (sign) => {
    const u = G.u.trim(), n = Math.floor(+G.n);
    if (u.length < 2) { G.note = "Type a username."; return render(); }
    if (!(n >= 1 && n <= 1e9)) { G.note = "Amount: 1 to 1,000,000,000."; return render(); }
    if (confirm(sign > 0 ? `Give ${n.toLocaleString("en-US")} ${TICKETS[G.k]} to ${u}?` : `Take ${n.toLocaleString("en-US")} ${TICKETS[G.k]} from ${u}?`)) run({ t: "spins", u, k: G.k, n: sign * n }, said);
  };
  const what = (x) => x.why ? `Refused (typed into the save?): ${x.why.join(" · ")}` : x.rk ? `${x.took ? "Removed " : ""}${x.rk.length} racket${x.rk.length === 1 ? "" : "s"} (R${(x.rank || 0) + 1}): ${x.rk.map((id) => RACKETS.find((r) => r.id === id)?.name || id).join(", ")}` : `${x.n > 0 ? "+" : ""}${x.n} ${tkName(x.k)}`;
  const f = (G.q || "").trim().toLowerCase(), list = (G.log || []).filter((x) => !f || String(x.u).toLowerCase().includes(f));
  // the log comes in pages and can be folded away (remembered on this device)
  const PER = 15, pages = Math.max(1, Math.ceil(list.length / PER)), pg = Math.min(G.page || 0, pages - 1), shut = localStorage.getItem("rallyriot.devlog") === "shut";
  const turn = (n) => { G.page = n; render(); };
  const find = h("input", { placeholder: "filter by player", value: G.q || "", onchange: (e) => { G.q = e.target.value; G.page = 0; render(); } });
  return [h("div", { class: "card" }, h("h2", {}, "Give or remove spins"),
    h("div", { class: "row" },
      h("input", { placeholder: "username", maxlength: 16, style: "flex:1", value: G.u, autocomplete: "off", spellcheck: "false", oninput: (e) => { G.u = e.target.value; } }),
      h("select", { "aria-label": "Ticket", onchange: (e) => { G.k = e.target.value; } }, ...Object.entries(TICKETS).map(([k, n]) => h("option", { value: k, selected: G.k === k }, n))),
      h("input", { type: "number", "aria-label": "Amount", min: 1, max: 1000000000, style: "width:130px", value: G.n, oninput: (e) => { G.n = e.target.value; } }),
      h("button", { class: "hot", disabled: G.busy, onclick: () => go(1) }, "Give"), h("button", { class: "bad", disabled: G.busy, onclick: () => go(-1) }, "Remove")),
    h("div", { class: "sub" }, G.note || "The player gets it the next time the game loads or they switch back to its tab.")),
  h("div", { class: "card" }, h("div", { class: "row", style: "justify-content:space-between" + (shut ? "" : ";margin-bottom:10px") }, h("h2", { style: "margin:0" }, `Transactions${G.log ? ` (${list.length})` : ""}`), h("div", { class: "row" }, shut ? null : find, shut ? null : h("button", { onclick: loadLog }, "Refresh"),
      h("button", { "aria-expanded": String(!shut), onclick: () => { localStorage.setItem("rallyriot.devlog", shut ? "open" : "shut"); render(); } }, shut ? "Show" : "Hide"))),
    ...(shut ? [] : [G.logErr ? h("div", { class: "sub" }, G.logErr) : null,
    !G.log ? h("div", { class: "sub" }, "Loading…") : !list.length ? h("div", { class: "sub" }, "Nothing here yet.") : h("div", { class: "scroll" }, h("table", { class: "tbl" },
      h("thead", {}, h("tr", {}, ...["Time", "Player", "What", "Before / after", ""].map((t) => h("th", {}, t)))),
      h("tbody", {}, ...list.slice(pg * PER, (pg + 1) * PER).map((x) => h("tr", {}, h("td", {}, new Date(x.at).toLocaleString([], { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })), h("td", {}, x.u),
        h("td", {}, what(x), x.undoOf ? h("span", { class: "sub" }, " (undo)") : null), h("td", {}, x.k ? `${x.was} / ${x.now}` : ""),
        h("td", { style: "text-align:right" }, x.undone ? h("span", { class: "sub" }, "Undone") : x.k && x.n && !x.undoOf ? h("button", { disabled: G.busy, onclick: () => { if (confirm(`Undo "${what(x)}" for ${x.u}?`)) run({ t: "spinundo", id: x.id }, said); } }, "Undo") : null)))))),
    pages > 1 ? h("div", { class: "row", style: "justify-content:center;margin-top:10px" }, h("button", { disabled: !pg, onclick: () => turn(pg - 1) }, "Previous"), h("span", { class: "sub" }, `Page ${pg + 1} of ${pages}`), h("button", { disabled: pg >= pages - 1, onclick: () => turn(pg + 1) }, "Next")) : null]))];
}

// categories (owner: like the Cupidium dev page): a sidebar, one category's cards at a time; the choice is remembered
const CATS = [
  ["game", "Game", "Game switches", () => [flagsCard()]],
  ["social", "Social", "Poll answers and clips", () => socialPage()],
  ["updates", "Updates", "Turn recent updates (or parts of them) on / off", () => updatesCard()],
  ["players", "Players", "Usernames, devices and bans", () => (S.data ? [namesCard(), manualCard(), devicesCard(), ipCard()] : [h("div", { class: "card sub" }, "Loading players…")])],
  ["spins", "Give", "Give or remove spins and rackets, and everything you gave", () => { const [give, log] = spinsPage(); return [give, giveCard(), removeCard(), pullCardBack(), log]; }],
  ["passwords", "Passwords", "Set and view account passwords", () => [passwordsCard()]],
  ["access", "Access", "Which players, devices and sites may open the game", () => [playersCard(), sitesCard(), approvedCard()]],
  ["assets", "Assets", "Boss models and the blocked-page image", () => [modelCard(), imageCard()]],
  ["key", "Dev key", "This device's developer key", () => [keyCard()]],
];
// Social (owner): a row of buttons, each opens one page (remembered in rallyriot.devsocial)
const SOCIAL = [
  ["poll", "Poll", "Add your own polls; the closed ones are at the bottom", () => [addPollCard(), ...myPollCards(), ...playerPollCards(), pollCard(TITLE_POLL, false), pollCard(LENGTH_POLL, false), rankVoteCard(), ...pollCards()]],
  ["clips", "Clips", "Every saved match replay", () => [clipsCard()]],
  ["names", "Usernames", "Who joined, newest first", () => (S.data ? [namesCard()] : [h("div", { class: "card sub" }, "Loading…")])],
];
function socialPage() {
  let sub = S.social || localStorage.getItem("rallyriot.devsocial") || "poll";
  if (!SOCIAL.some((x) => x[0] === sub)) sub = "poll";
  const P = SOCIAL.find((x) => x[0] === sub);
  return [h("div", { class: "row", style: "flex-wrap:wrap;gap:8px;margin-bottom:12px" }, ...SOCIAL.map(([id, name, why]) => h("button", {
    class: id === sub ? "hot" : "", title: why, onclick: () => { S.social = id; localStorage.setItem("rallyriot.devsocial", id); render(); },
  }, name))), h("div", { class: "sub", style: "margin-bottom:8px" }, P[2]), ...P[3]()];
}
let shownCat = "";
function render() {
  // a redraw of the same page keeps the scroll positions (page + player list)
  const y = window.scrollY, ly = app.querySelector(".plist")?.scrollTop || 0;
  app.innerHTML = "";
  const head = h("header", {}, h("h1", {}, "RALLY ", h("span", {}, "RIOT"), " · dev"));
  const msg = h("div", { class: "msg" + (S.err ? " err" : "") }, S.msg);
  if (!devJwk()) { app.append(head, keyCard(), msg); return; }
  let cat = S.cat || localStorage.getItem("rallyriot.devcat") || "game";
  if (!CATS.some((c) => c[0] === cat)) cat = "game";
  const C = CATS.find((c) => c[0] === cat);
  const nav = h("nav", { class: "dnav" }, ...CATS.map(([id, name, sub]) => h("button", {
    class: "dcat" + (id === cat ? " on" : ""), onclick: () => { S.cat = id; localStorage.setItem("rallyriot.devcat", id); render(); },
  }, h("b", {}, name), h("span", {}, sub))));
  const main = h("div", { class: "dmain" }, h("div", { class: "dtitle" }, h("h2", {}, C[1]), h("span", { class: "sub" }, C[2])), msg, ...C[3]().filter(Boolean));
  app.append(head, h("div", { class: "dlayout" }, nav, main));
  if (cat === shownCat) { const l = app.querySelector(".plist"); if (l) l.scrollTop = ly; window.scrollTo(0, y); }
  shownCat = cat;
}

render();
if (devJwk()) { loadApproved(); act({ act: "list" }); }
