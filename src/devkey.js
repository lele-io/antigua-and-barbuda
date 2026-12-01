// The developer's signing key on this device (same key the Cupidium dev page stores: both games share the GitHub Pages
// origin, so localStorage "otc.devKey" is shared). Used for chat moderation (chat.js) and the dev page (dev.js).
const KEY = "otc.devKey";
const read = () => { try { const v = localStorage.getItem(KEY); return v ? JSON.parse(v) : ""; } catch (e) { return ""; } };
const parse = (raw) => { try { const j = JSON.parse(atob(String(raw || "").replace(/^\s*OIC-DEVKEY:/, "").trim())); return j && j.d ? j : null; } catch (e) { return null; } };
export function devJwk() { return parse(read()); }
// save a pasted key ("OIC-DEVKEY:..."); returns false if it isn't one
export function setDevKey(raw) { if (!parse(raw)) return false; try { localStorage.setItem(KEY, JSON.stringify(String(raw).trim())); } catch (e) { return false; } return true; }
export function clearDevKey() { try { localStorage.removeItem(KEY); } catch (e) {} }
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export async function devSign(obj) {
  const j = devJwk(); if (!j) throw new Error("nokey");
  const k = await crypto.subtle.importKey("jwk", { kty: j.kty, crv: j.crv, x: j.x, y: j.y, d: j.d }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const p = JSON.stringify(obj), sg = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, new TextEncoder().encode(p));
  return { p, sig: b64u(sg) };
}
