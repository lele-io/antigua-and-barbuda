// Password gate + device bans (relay/gate.js). Runs before the game loads: the device (profile.id) asks the relay whether
// it may play; if a password is set it has to be entered once per device (again after the developer changes it).
// A banned device (or a wrong password) gets the same blocked page One in a Cupidium uses. While playing it re-checks every few minutes (only when
// the tab is visible), so a ban from the dev page takes effect without a reload.
// The relay returns a token on unlock; game sockets and name claims carry it (gateQuery / gateToken) and are refused
// without it. If the relay can't be reached at all the game still starts (the online parts just won't connect).
import { h } from "./ui.js";
import { profile } from "./save.js";
import "./gate.css";

const RELAY = (import.meta.env.VITE_RELAY_URL || "http://localhost:8787").replace(/\/$/, "");
const TKEY = "rallyriot.gate";
const RECHECK = 3 * 60e3;
let tok = (() => { try { return localStorage.getItem(TKEY) || ""; } catch (e) { return ""; } })();
const keep = (t) => { tok = t || ""; try { t ? localStorage.setItem(TKEY, t) : localStorage.removeItem(TKEY); } catch (e) {} };

export const gateToken = () => tok;
export const gateQuery = () => "&dv=" + encodeURIComponent(profile().id) + "&t=" + encodeURIComponent(tok);

async function post(path, body) {
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(RELAY + path, { method: "POST", body: JSON.stringify(body), signal: ctl.signal });
    if (r.status === 404) return null;          // older relay without the gate
    return await r.json();
  } catch (e) { return null; } finally { clearTimeout(to); }
}
const name = () => (profile().named ? profile().name : "");
const check = () => post("/gate", { d: profile().id, t: tok, n: name() });

// blocked page, the same one One in a Cupidium shows to devices that aren't allowed (a plain browser-style error page).
// code: DEVICE_NOT_ALLOWED (banned) | ACCESS_DENIED (wrong password) | TOO_MANY_ATTEMPTS. Reload starts over.
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const devCode = () => String(profile().id || "").toUpperCase().replace(/(.{4})(?=.)/g, "$1-");
function blockScreen(code, again) {
  document.getElementById("passGate")?.remove();
  document.getElementById("gateBlock")?.remove();
  const url = (location.origin && location.origin !== "null" ? location.origin : "") + location.pathname;
  const line = code === "DEVICE_NOT_ALLOWED" ? "This device isn\u2019t allowed to open"
    : code === "TOO_MANY_ATTEMPTS" ? "Too many wrong passwords were entered for" : "The password entered isn\u2019t correct for";
  const help = code === "DEVICE_NOT_ALLOWED" ? "If you should have access, ask the site owner to allow your device."
    : code === "TOO_MANY_ATTEMPTS" ? "Wait a few minutes, then reload and try again." : "Ask the site owner for the password, then reload and try again.";
  const d = document.createElement("div"); d.id = "gateBlock";
  d.innerHTML = `<div class="nx"><svg class="nxico" viewBox="0 0 16 16" width="44" height="44" shape-rendering="crispEdges" aria-hidden="true"><path fill="#5f6368" d="M5 2h6v1H5zM4 3h1v4H4zM11 3h1v4h-1zM3 7h10v1H3zM3 8h1v6H3zM12 8h1v6h-1zM3 14h10v1H3zM7 9h2v3H7z"/></svg>
    <h1>This page isn\u2019t available</h1>
    <p>${line} <span class="nxurl">${esc(url || location.host || "this site")}</span></p>
    <p>${help}</p>
    <p class="nxcode">${code}</p>
    <button class="nxbtn">Reload</button></div><div class="wfid">${esc(devCode())}</div>`;
  document.body.classList.add("gated"); document.body.append(d);
  d.querySelector(".nxbtn").onclick = () => { if (again) { d.remove(); document.body.classList.remove("gated"); again(); } else location.reload(); };
  try { window.__game?.renderer?.setAnimationLoop(null); } catch (e) {}
}
const banScreen = () => blockScreen("DEVICE_NOT_ALLOWED");

function passScreen() {
  return new Promise((done) => {
    const retry = () => passScreen().then(done);
    const inp = h("input", { type: "password", maxlength: 200, placeholder: "password", autocomplete: "current-password" });
    const err = h("div", { class: "ng-err" }, "");
    const go = h("button", { class: "btn hot", style: "font-size:20px;padding:12px 34px" }, "Enter");
    const el = h("div", { id: "passGate" }, h("div", { class: "card ng-card" },
      h("div", { class: "logo" }, h("span", { class: "l1" }, "RALLY"), h("span", { class: "l2" }, "RIOT")),
      h("div", { class: "ng-q" }, "Enter the password"), inp, err, go,
      h("div", { class: "muted", style: "font-size:12px" }, "You only need it once on this device.")));
    let busy = false;
    const submit = async () => {
      if (busy) return;
      const pw = inp.value; if (!pw) { err.textContent = "Type the password first."; inp.focus(); return; }
      busy = true; go.disabled = true; err.textContent = "";
      const r = await post("/gate/unlock", { d: profile().id, pw, n: name() });
      busy = false; go.disabled = false;
      if (!r) { err.textContent = "Couldn't reach the server. Try again."; return; }
      if (r.ban) { banScreen(); return; }
      if (r.slow) { blockScreen("TOO_MANY_ATTEMPTS", retry); return; }
      if (!r.ok) { blockScreen("ACCESS_DENIED", retry); return; }
      keep(r.t); el.remove(); done();
    };
    go.onclick = submit;
    inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") submit(); };
    document.body.append(el); setTimeout(() => inp.focus(), 50);
  });
}

function watch() {
  setInterval(async () => {
    if (document.hidden) return;
    const r = await check();
    if (r && r.ban) banScreen();   // a password change only asks again on the next launch, not mid-match
  }, RECHECK);
}

// resolves when the game may start; never resolves for a banned device
export async function passGate() {
  const r = await check();
  if (r && r.ban) { banScreen(); return new Promise(() => {}); }
  if (r && !r.ok && r.need) { keep(""); await passScreen(); }
  if (r && r.open && tok) keep("");     // no password any more: drop the old token
  watch();
}
