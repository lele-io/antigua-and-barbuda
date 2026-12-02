// Device gate: only approved devices (or devices holding the developer key) get into the game.
// The "not approved" page is put up first thing, before anything else loads, and only comes down once
// the developer's signed allow-list (relay /gate, signed with the dev key) names this device.
// Developer page (#dev): paste a player's device code to admit them. Needs the dev key on this device (no passcode).
import { RELAY_URL } from "./net.js";

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
const DEV_PUB = { kty: "EC", crv: "P-256", x: "GUnin72STfQA7UfCbR1f-bZ0gl1gcSgVof-IPYYcPaA", y: "ONl_ZN4fD3L-iT8sF9MgFtwt0cOxWl1eo0MwQCMWR1Y" };
const te = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const ub64 = (t) => { t = t.replace(/-/g, "+").replace(/_/g, "/"); while (t.length % 4) t += "="; return Uint8Array.from(atob(t), (c) => c.charCodeAt(0)); };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ---- this device's code (stays when the profile is replaced by an account login)
export function deviceId() {
  let id = store.get("rallyriot.device", "");
  if (!/^[a-z0-9]{12}$/.test(id)) { id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join(""); store.set("rallyriot.device", id); }
  return id;
}
export const deviceCode = (id) => String(id || "").toUpperCase().replace(/(.{4})(?=.)/g, "$1-");
const cleanId = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12);

// ---- developer key (shared with the Cupidium dev page: same GitHub Pages origin)
function devJwk() { try { const raw = store.get("otc.devKey", ""); const j = JSON.parse(atob(String(raw || "").replace(/^\s*OIC-DEVKEY:/, "").trim())); return j && j.d ? j : null; } catch (e) { return null; } }
export const isDev = () => !!devJwk();
async function devSign(obj) {
  const j = devJwk(); if (!j) throw new Error("nokey");
  const k = await crypto.subtle.importKey("jwk", { kty: j.kty, crv: j.crv, x: j.x, y: j.y, d: j.d }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const p = JSON.stringify(obj);
  return { p, sig: b64u(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, te.encode(p))) };
}
let pub = null;
async function verify(p, sig) {
  try { pub = pub || (await crypto.subtle.importKey("jwk", DEV_PUB, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]));
    return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, ub64(sig), te.encode(p)); } catch (e) { return false; }
}
// accept a signed list only if the dev key signed it and it is not older than what we have
let LIST = null;   // {at, allow:[[id,label]]}
async function take(m) {
  if (!m || typeof m.p !== "string" || typeof m.sig !== "string" || !(await verify(m.p, m.sig))) return false;
  let q; try { q = JSON.parse(m.p); } catch (e) { return false; }
  if (q.t !== "gate" || !Array.isArray(q.allow)) return false;
  if (LIST && LIST.at > q.at) return true;
  LIST = { at: q.at, allow: q.allow }; store.set("rallyriot.gate", { p: m.p, sig: m.sig });
  return true;
}
const allowed = () => isDev() || (!!LIST && LIST.allow.some((a) => a[0] === deviceId()));
async function fetchList() {
  try { const r = await fetch(RELAY_URL + "/gate", { cache: "no-store" }); if (!r.ok) return false; const j = await r.json(); return j && j.p ? take(j) : false; } catch (e) { return false; }
}

// ---- the "not approved" page
function block(msg) {
  let el = document.getElementById("gateBlock");
  if (!el) {
    el = document.createElement("div"); el.id = "gateBlock";
    const host = location.host || "this site", url = (location.origin !== "null" ? location.origin : "") + location.pathname;
    el.innerHTML = `<div class="nx"><svg class="nxico" viewBox="0 0 16 16" width="44" height="44" shape-rendering="crispEdges" aria-hidden="true"><path fill="#5f6368" d="M5 2h6v1H5zM4 3h1v4H4zM11 3h1v4h-1zM3 7h10v1H3zM3 8h1v6H3zM12 8h1v6h-1zM3 14h10v1H3zM7 9h2v3H7z"/></svg>
      <h1>This page isn’t available</h1>
      <p>This device hasn’t been approved to open <span class="nxurl">${esc(url || host)}</span></p>
      <p>If you should have access, send the site owner the device code below.</p>
      <p class="nxcode">DEVICE_NOT_APPROVED</p>
      <button class="nxbtn" id="gbRe">Reload</button><p class="nxmsg" id="gbMsg"></p></div><div class="wfid">${esc(deviceCode(deviceId()))}</div>`;
    document.body.append(el);
    el.querySelector("#gbRe").onclick = async () => { const m = el.querySelector("#gbMsg"); m.textContent = "Checking…"; await fetchList(); if (allowed()) location.reload(); else m.textContent = "Still not approved."; };
  }
  if (msg) el.querySelector("#gbMsg").textContent = msg;
}
const unblock = () => document.getElementById("gateBlock")?.remove();

// Resolves once this device is approved. The blocked page is already on screen by then and never goes away otherwise.
export function gateBoot() {
  if (import.meta.env.DEV) return Promise.resolve();   // local dev server: no gate
  block();
  return new Promise(async (done) => {
    const cached = store.get("rallyriot.gate", null);
    if (cached) await take(cached);
    if (allowed()) { unblock(); done(); fetchList().then(() => { if (!allowed()) { block("Your access was removed."); setTimeout(() => location.reload(), 1500); } }); return; }
    const ok = await fetchList();
    if (allowed()) { unblock(); done(); return; }
    block(ok ? "" : "Couldn't reach the server.");
    setInterval(async () => { await fetchList(); if (allowed()) location.reload(); }, 60e3);   // approved while waiting: come in
  });
}

// ---- developer page (#dev)
let draft = null;
function drawDev(box, note) {
  const d = draft, cur = LIST && LIST.at ? new Date(LIST.at).toLocaleString() : "never";
  box.innerHTML = `<div class="devcard"><h2>Approved devices</h2>
    <p class="devhint">Only devices on this list (and devices with the developer key) can open the game. Ask a player for the code shown on their “This page isn’t available” screen.</p>
    <div class="devadd"><input id="dvId" placeholder="device code" autocomplete="off" spellcheck="false"><input id="dvLbl" placeholder="label (optional)" maxlength="20" autocomplete="off"><button id="dvAdd">Admit</button></div>
    <div class="devlist">${d.length ? d.map(([i, l]) => `<div class="devrow"><b>${esc(l || "(no label)")}</b><span>${esc(deviceCode(i))}${i === deviceId() ? " · this device" : ""}</span><button data-rm="${esc(i)}">Remove</button></div>`).join("") : `<p class="devhint">Nobody admitted yet.</p>`}</div>
    <div class="devsave"><button id="dvSave">Save and apply</button><span id="dvMsg">${esc(note || "Last saved: " + cur)}</span></div></div>`;
  const msg = (t) => { box.querySelector("#dvMsg").textContent = t; };
  const add = () => {
    const i = cleanId(box.querySelector("#dvId").value), l = box.querySelector("#dvLbl").value.trim();
    if (i.length !== 12) return msg("Device codes have 12 letters/digits (like ABCD-EFGH-1234).");
    const hit = draft.find((a) => a[0] === i); if (hit) hit[1] = l || hit[1]; else draft.push([i, l]);
    drawDev(box, "Not saved yet.");
  };
  box.querySelector("#dvAdd").onclick = add;
  for (const inp of box.querySelectorAll("input")) { inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") add(); }; inp.onkeyup = (e) => e.stopPropagation(); }
  for (const b of box.querySelectorAll("[data-rm]")) b.onclick = () => { draft = draft.filter((a) => a[0] !== b.dataset.rm); drawDev(box, "Not saved yet."); };
  box.querySelector("#dvSave").onclick = async () => {
    msg("Saving…");
    try {
      const m = await devSign({ t: "gate", at: Date.now(), mode: "list", allow: draft.slice(0, 300).map(([i, l]) => [String(i).slice(0, 12), String(l || "").slice(0, 20)]) });
      const r = await fetch(RELAY_URL + "/gate", { method: "POST", body: JSON.stringify(m) });
      if (!r.ok) throw new Error("relay said " + r.status);
      LIST = null; await take(m); draft = LIST.allow.map((a) => a.slice()); drawDev(box, "Saved. Devices pick it up within a minute.");
    } catch (e) { msg("Couldn't save: " + (e.message || e)); }
  };
}
async function openDev() {
  if (document.getElementById("devPage")) return;
  const page = document.createElement("div"); page.id = "devPage";
  document.body.append(page);
  if (!isDev()) { page.innerHTML = `<div class="devcard"><h2>Developer page</h2><p class="devhint">No developer key on this device. Add it in the Cupidium developer page (same site), then come back.</p><button id="dvX">Close</button></div>`; page.querySelector("#dvX").onclick = closeDev; return; }
  page.innerHTML = `<div class="devcard"><h2>Approved devices</h2><p class="devhint">Loading…</p></div>`;
  await fetchList();
  draft = LIST ? LIST.allow.map((a) => a.slice()) : [];
  const box = document.createElement("div"); page.innerHTML = ""; page.append(box); drawDev(box);
  const x = document.createElement("button"); x.id = "dvX"; x.textContent = "Close"; x.onclick = closeDev; page.append(x);
}
function closeDev() { document.getElementById("devPage")?.remove(); if (location.hash === "#dev") history.replaceState(null, "", location.pathname + location.search); }
const route = () => { if (location.hash === "#dev") openDev(); };
addEventListener("hashchange", route);
setTimeout(route, 300);
