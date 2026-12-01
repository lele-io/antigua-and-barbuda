// Password gate + device bans (relay/gate.js). Runs before the game loads: the device (profile.id) asks the relay whether
// it may play; if a password is set it has to be entered once per device (again after the developer changes it).
// A banned device gets a full-screen notice and nothing else. While playing it re-checks every few minutes (only when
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

function banScreen(ban) {
  document.getElementById("passGate")?.remove();
  if (document.getElementById("banGate")) return;
  const when = ban.at ? new Date(ban.at).toLocaleDateString() : "";
  document.body.append(h("div", { id: "banGate" }, h("div", { class: "card ng-card" },
    h("div", { class: "logo" }, h("span", { class: "l1" }, "RALLY"), h("span", { class: "l2" }, "RIOT")),
    h("div", { class: "ng-q" }, "This device is banned"),
    ban.why ? h("div", { class: "gt-why" }, ban.why) : null,
    h("div", { class: "muted", style: "font-size:12px" }, when ? `Since ${when}.` : "")
  )));
  try { window.__game?.renderer?.setAnimationLoop(null); } catch (e) {}
}

function passScreen() {
  return new Promise((done) => {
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
      if (r.ban) { el.remove(); banScreen(r.ban); return; }
      if (r.slow) { err.textContent = "Too many wrong tries. Wait a few minutes."; return; }
      if (!r.ok) { err.textContent = "Wrong password."; inp.select(); el.querySelector(".card").classList.remove("shake"); void el.offsetWidth; el.querySelector(".card").classList.add("shake"); return; }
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
    if (r && r.ban) banScreen(r.ban);   // a password change only asks again on the next launch, not mid-match
  }, RECHECK);
}

// resolves when the game may start; never resolves for a banned device
export async function passGate() {
  const r = await check();
  if (r && r.ban) { banScreen(r.ban); return new Promise(() => {}); }
  if (r && !r.ok && r.need) { keep(""); await passScreen(); }
  if (r && r.open && tok) keep("");     // no password any more: drop the old token
  watch();
}
