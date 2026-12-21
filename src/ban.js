// Device bans (relay/gate.js). Runs after the approval gate (gate.js): the device (profile.id) asks the relay whether
// it is banned. A banned device gets the same blocked page One in a Cupidium uses. While playing it re-checks every few minutes (only when
// the tab is visible), so a ban from the dev page takes effect without a reload.
// The relay returns a token on unlock; game sockets and name claims carry it (gateQuery / gateToken) and are refused
// without it. If the relay can't be reached at all the game still starts (the online parts just won't connect).
import { profile } from "./save.js";
import { blockedImage, codePill, deviceId } from "./gate.js";
import "./gate.css";

const RELAY = (import.meta.env.VITE_RELAY_URL || "http://localhost:8787").replace(/\/$/, "");
const TKEY = "rallyriot.gatetoken";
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
const check = () => post("/gate", { d: profile().id, t: tok, n: name(), g: deviceId() });

// blocked page, the same one One in a Cupidium shows to devices that aren't allowed (a plain browser-style error page).
// code: DEVICE_NOT_ALLOWED (banned).
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const devCode = () => String(profile().id || "").toUpperCase().replace(/(.{4})(?=.)/g, "$1-");
function blockScreen(code, again) {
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
    <p class="nxcode">${code}</p></div>${codePill(devCode())}`;
  document.body.classList.add("gated"); document.body.append(d); blockedImage(d);
  void again;
  try { window.__game?.renderer?.setAnimationLoop(null); } catch (e) {}
}
const banScreen = () => blockScreen("DEVICE_NOT_ALLOWED");

function watch() {
  setInterval(async () => {
    if (document.hidden) return;
    const r = await check();
    if (r && r.ban) { remember(true); banScreen(); }   // a password change only asks again on the next launch, not mid-match
  }, RECHECK);
}

// resolves when the game may start; never resolves for a banned device
// (rallyriot.banned: remembered so index.html can show the ban page instantly on the next load)
const remember = (b) => { try { if (b) localStorage.setItem("rallyriot.banned", "1"); else localStorage.removeItem("rallyriot.banned"); } catch (e) {} };
export async function banGate() {
  const r = await check();
  if (r) remember(!!r.ban);
  if (r && r.ban) { banScreen(); return new Promise(() => {}); }
  watch();
}
