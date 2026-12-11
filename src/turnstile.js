// Cloudflare Turnstile (free bot check) on account creation. Off until VITE_TURNSTILE_SITEKEY is set (.env.production);
// the relay checks the token only when its TURNSTILE_SECRET is set (relay/store.js turnstileOk).
import { FLAGS } from "./flags.js";
const SITEKEY = import.meta.env.VITE_TURNSTILE_SITEKEY || "";
export const tsOn = () => !!SITEKEY && !FLAGS.ts_off;   // dev.html → Game switches → Bot check
let script = null;
const loadScript = () => (script ||= new Promise((ok, no) => {
  const s = document.createElement("script");
  s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"; s.async = true;
  s.onload = () => ok(window.turnstile); s.onerror = () => { script = null; no(new Error("bot check didn't load")); };
  document.head.append(s);
}));
// a widget element + its current token ("" until solved / after expiry); reset() after a failed request (tokens are single use)
export function tsWidget(onErr) {
  const el = document.createElement("div"); el.className = "ts-box";
  let token = "", id = null;
  loadScript().then((t) => {
    id = t.render(el, { sitekey: SITEKEY, theme: "dark", callback: (v) => { token = v; }, "expired-callback": () => { token = ""; }, "error-callback": (c) => { token = ""; el.dataset.err = String(c || "?"); onErr && onErr(el.dataset.err); return true; } });
  }).catch(() => { el.textContent = "Couldn't load the bot check (it may be blocked on this network). Reload the page."; });
  return { el, token: () => token, reset: () => { token = ""; try { if (id != null) window.turnstile.reset(id); } catch (e) {} } };
}
