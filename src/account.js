// Accounts: a username + personal password keeps the whole profile on the relay (same protocol as One in a Cupidium's accounts).
// The password never leaves the device: it is stretched with PBKDF2 and only that key is sent (the relay stores a salted hash of it).
// Creating the account uploads the current profile (so earlier progress is kept); after that every change is uploaded.
import { h } from "./ui.js";
import { profile, update, onSave, replaceProfile } from "./save.js";
import { RELAY_URL } from "./net.js";
import { deviceId } from "./gate.js";
import { sfx } from "./sfx.js";

const KEY = "rallyriot.acct";
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
const norm = (u) => String(u || "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 16);
const hex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
export const acct = () => store.get(KEY, null);
export const hasAccount = () => !!acct();

async function stretch(u, pw) {
  const te = new TextEncoder(), raw = await crypto.subtle.importKey("raw", te.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", iterations: 200000, salt: te.encode("rallyriot-acct:" + norm(u)) }, raw, 256));
}
const hdr = (u, k, extra) => ({ "x-acct-u": encodeURIComponent(u), "x-acct-k": k, ...extra });
async function err(r) { const j = await r.json().catch(() => ({})); return new Error(j.error || "HTTP " + r.status); }
async function pack() {
  const txt = JSON.stringify({ v: 1, at: Date.now(), p: profile() });
  return await new Response(new Blob([txt]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
}

// ---- keeping the save up to date: a few seconds after a change, when the tab hides, and every 5 minutes
let dirty = false, timer = null, busy = false;
export async function sync(force) {
  const a = acct(); if (!a || busy || (!dirty && !force)) return false;
  busy = true;
  try {
    const r = await fetch(RELAY_URL + "/acct/save", { method: "POST", headers: hdr(a.u, a.k), body: await pack(), keepalive: false });
    if (!r.ok) throw await err(r);
    dirty = false; store.set(KEY, { u: a.u, k: a.k, at: Date.now() }); return true;
  } catch (e) { store.set(KEY, { u: a.u, k: a.k, at: a.at || 0, err: String(e.message || e).slice(0, 80) }); return false; }
  finally { busy = false; }
}
onSave(() => { if (!acct()) return; dirty = true; clearTimeout(timer); timer = setTimeout(() => sync(), 8000); });
setInterval(() => { if (acct() && !document.hidden) sync(); }, 5 * 60e3);
document.addEventListener("visibilitychange", () => { if (document.hidden) sync(); });

// ---- the create / log in screen. Mandatory: there is no way past it without an account.
export function accountGate(done, why) {
  if (document.getElementById("acctGate")) return;
  const named = !!profile().named;
  let mode = "new";
  const card = h("div", { class: "card ag-card" });
  const root = h("div", { id: "acctGate" }, card);
  const draw = () => {
    const mk = mode === "new";
    const u = h("input", { id: "agU", maxlength: 16, placeholder: "username", autocomplete: "username", spellcheck: "false", value: mk && named ? profile().name : "" });
    const p = h("input", { id: "agP", type: "password", maxlength: 64, placeholder: mk ? "pick a password" : "password", autocomplete: mk ? "new-password" : "current-password" });
    const p2 = mk ? h("input", { id: "agP2", type: "password", maxlength: 64, placeholder: "type it again", autocomplete: "new-password" }) : null;
    const msg = h("div", { class: "ng-err" }, why || "");
    const go = h("button", { class: "btn hot", style: "font-size:20px;padding:12px 34px" }, mk ? "Create account" : "Log in");
    const sw = h("a", { href: "#", class: "ag-sw", onclick: (e) => { e.preventDefault(); mode = mk ? "in" : "new"; why = ""; draw(); } }, mk ? "I already have an account" : "Make a new account");
    card.innerHTML = "";
    card.append(...[
      h("div", { class: "logo" }, h("span", { class: "l1" }, "RALLY"), h("span", { class: "l2" }, "RIOT")),
      h("div", { class: "ng-q" }, mk ? "Create your account" : "Log in"),
      h("div", { class: "muted", style: "font-size:12.5px" }, mk
        ? "Your username shows in chat and online matches. Your password saves all your progress (what you have now and everything after) so you can get it back on any device. Write it down: it can't be reset."
        : "This replaces the progress on this device with your saved progress."),
      u, p, p2, msg, go, sw].filter(Boolean));
    let working = false;
    const bad = (t) => { msg.textContent = t; go.classList.remove("shake"); void go.offsetWidth; go.classList.add("shake"); };
    const submit = async () => {
      if (working) return;
      const name = u.value.trim().slice(0, 16), pw = p.value;
      if (norm(name).length < 2) return bad("Username needs at least 2 letters.");
      if (mk) { if (pw.length < 6) return bad("Use at least 6 characters for the password."); if (pw !== p2.value) return bad("The two passwords don't match."); }
      else if (!pw) return bad("Type your password.");
      working = true; go.disabled = true; msg.textContent = mk ? "Creating…" : "Logging in…";
      try {
        const k = await stretch(name, pw);
        if (mk) {
          update((q) => { q.name = name; q.named = true; });
          const r = await fetch(RELAY_URL + "/acct/new", { method: "POST", headers: hdr(name, k, { "x-acct-i": profile().id }), body: await pack() });
          if (!r.ok) throw await err(r);
          store.set(KEY, { u: name, k, at: Date.now() });
          root.remove(); sfx.ui(); done && done(true);
        } else {
          const r = await fetch(RELAY_URL + "/acct/load", { headers: hdr(name, k, { "x-acct-i": profile().id }) });
          if (!r.ok) throw await err(r);
          const j = JSON.parse(await new Response((await r.blob()).stream().pipeThrough(new DecompressionStream("gzip"))).text());
          if (!j || j.v !== 1 || !j.p) throw new Error("that save looks broken");
          replaceProfile({ ...j.p, name, named: true });
          store.set(KEY, { u: name, k, at: Date.now() });
          msg.textContent = "Logged in! Loading…"; setTimeout(() => location.reload(), 500);
        }
      } catch (e) { working = false; go.disabled = false; bad(String(e.message || e)); }
    };
    go.onclick = submit;
    for (const i of [u, p, p2].filter(Boolean)) { i.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") submit(); }); i.addEventListener("keyup", (e) => e.stopPropagation()); }
    setTimeout(() => (mk && named ? p : u).focus(), 50);
  };
  draw();
  document.body.append(root);
}

// settings helpers (title screen): save now / change password / log out
export async function changePassword(oldPw, newPw) {
  const a = acct(); if (!a) throw new Error("no account");
  if (newPw.length < 6) throw new Error("Use at least 6 characters.");
  const ok = await stretch(a.u, oldPw); if (ok !== a.k) throw new Error("current password is wrong");
  const nk = await stretch(a.u, newPw), r = await fetch(RELAY_URL + "/acct/pw", { method: "POST", headers: hdr(a.u, ok, { "x-acct-nk": nk }) });
  if (!r.ok) throw await err(r);
  store.set(KEY, { u: a.u, k: nk, at: a.at });
}
// new username (needs the password: the key is derived from it and the name). Throws with a readable message.
export async function renameAccount(newName, pw) {
  const a = acct(); if (!a) throw new Error("no account");
  newName = String(newName || "").trim().slice(0, 16);
  if (norm(newName).length < 2) throw new Error("Names need at least 2 letters.");
  const ok = await stretch(a.u, pw); if (ok !== a.k) throw new Error("wrong password");
  await sync(true);
  const nk = await stretch(newName, pw);
  const r = await fetch(RELAY_URL + "/acct/rename", { method: "POST", headers: hdr(a.u, ok, { "x-acct-nu": encodeURIComponent(newName), "x-acct-nk": nk, "x-acct-i": profile().id }) });
  if (!r.ok) throw await err(r);
  store.set(KEY, { u: newName, k: nk, at: Date.now() });
  update((q) => { q.name = newName; q.named = true; });
}
export function logOut() { store.set(KEY, null); try { localStorage.removeItem(KEY); } catch (e) {} location.reload(); }
