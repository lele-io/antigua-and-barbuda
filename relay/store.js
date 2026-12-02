// Device gate + accounts for Rally Riot (same protocol as the Cupidium relay's /gate and /acct, own Durable Object).
//   GET  /gate            the developer's signed allow-list {p, sig, at} (everyone); POST /gate {p, sig} replaces it (signed with the dev key)
//   Accounts: the browser stretches the password (PBKDF2) and sends only that key. Headers: x-acct-u (username, URL-encoded),
//   x-acct-k (64 hex), x-acct-i (device id: /new and /load), x-acct-nk (new key: /pw).
//   GET  /acct/ping       accounts are available
//   POST /acct/new        (body = gzipped save) create the account, claim the name for that device
//   POST /acct/save       (body = gzipped save) replace the stored save;  GET /acct/load  the stored save (also moves the name to this device)
//   POST /acct/pw         change the key.  8 wrong keys lock an account for 15 minutes.
import { DurableObject } from "cloudflare:workers";
import { devOk } from "./chat.js";

const hex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, "0")).join("");
const enc = new TextEncoder();
const cat = (parts) => { const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };

export async function storeRoute(req, env, url, parts, json, CORS) {
  if (parts[0] === "gate") {
    const gate = env.STORE.get(env.STORE.idFromName("__gate__"));
    if (req.method === "GET") return new Response(JSON.stringify((await gate.gateGet()) || {}), { headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });
    if (req.method !== "POST") return json({ error: "method" }, 405);
    const body = await req.text(); if (body.length > 40000) return json({ error: "too large" }, 413);
    let j; try { j = JSON.parse(body); } catch (e) { return json({ error: "bad json" }, 400); }
    if (!j || typeof j.p !== "string" || typeof j.sig !== "string" || !(await devOk(j.p, j.sig))) return json({ error: "not allowed" }, 403);
    let p; try { p = JSON.parse(j.p); } catch (e) { return json({ error: "bad payload" }, 400); }
    if (p.t !== "gate" || typeof p.at !== "number") return json({ error: "bad payload" }, 400);
    return json(await gate.gateSet({ p: j.p, sig: j.sig, at: p.at }));
  }
  if (parts[0] === "acct") {
    const op = parts[1] || "";
    if (op === "ping") return json({ ok: true });
    let u = ""; try { u = decodeURIComponent(req.headers.get("x-acct-u") || ""); } catch (e) {}
    const key = u.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 16), k = req.headers.get("x-acct-k") || "";
    if (key.length < 2 || !/^[0-9a-f]{64}$/.test(k)) return json({ error: "bad request" }, 400);
    const acct = env.STORE.get(env.STORE.idFromName("__acct__" + key));
    const names = env.CHAT.get(env.CHAT.idFromName("__names__"));
    const dev = req.headers.get("x-acct-i") || "";
    const bad = (a) => json({ error: a.locked ? "too many tries, wait 15 minutes" : "wrong username or password" }, a.locked ? 429 : 401);
    if (op === "new" && req.method === "POST") {
      if (!/^[A-Za-z0-9_-]{4,40}$/.test(dev)) return json({ error: "bad device" }, 400);
      const buf = new Uint8Array(await req.arrayBuffer()); if (!buf.length || buf.length > 3e6) return json({ error: "too large" }, 413);
      const ip = req.headers.get("cf-connecting-ip") || "?";
      if (!(await env.STORE.get(env.STORE.idFromName("__rate__")).rate(ip))) return json({ error: "too many accounts, try again in an hour" }, 429);
      if (await acct.acctExists()) return json({ error: "that username already has an account" }, 409);
      const c = await names.nameClaim(dev, u.trim());
      if (!c.ok) return json({ error: "that username belongs to another device" }, 409);
      const r = await acct.acctNew(k, buf); return r.ok ? json({ ok: true }) : json({ error: "that username already has an account" }, 409);
    }
    const a = await acct.acctAuth(k); if (!a.ok) return bad(a);
    if (op === "save" && req.method === "POST") {
      const buf = new Uint8Array(await req.arrayBuffer()); if (!buf.length || buf.length > 3e6) return json({ error: "too large" }, 413);
      await acct.acctPut(buf); return json({ ok: true, at: Date.now() });
    }
    if (op === "load" && req.method === "GET") {
      const d = await acct.acctGet(); if (!d) return json({ error: "no saved data yet" }, 404);
      if (/^[A-Za-z0-9_-]{4,40}$/.test(dev)) await names.nameTake(dev, u.trim());
      return new Response(d, { headers: { ...CORS, "content-type": "application/octet-stream", "cache-control": "no-store" } });
    }
    if (op === "rename" && req.method === "POST") {
      // new username: move the whole account (save + password key, derived with the new name) to the new name
      let nu = ""; try { nu = decodeURIComponent(req.headers.get("x-acct-nu") || ""); } catch (e) {}
      const nkey = nu.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 16), nk = req.headers.get("x-acct-nk") || "";
      if (nkey.length < 2 || !/^[0-9a-f]{64}$/.test(nk) || !/^[A-Za-z0-9_-]{4,40}$/.test(dev)) return json({ error: "bad request" }, 400);
      const c = await names.nameClaim(dev, nu.trim());
      if (!c.ok) return json({ error: "that username is taken" }, 409);
      if (nkey === key) { await acct.acctPw(nk); return json({ ok: true }); }   // only the capitals changed
      const na = env.STORE.get(env.STORE.idFromName("__acct__" + nkey));
      if (await na.acctExists()) return json({ error: "that username is taken" }, 409);
      const data = await acct.acctGet(); if (!data) return json({ error: "no saved data yet" }, 404);
      const r = await na.acctNew(nk, data); if (!r.ok) return json({ error: "that username is taken" }, 409);
      await acct.acctDelete(); return json({ ok: true });
    }
    if (op === "pw" && req.method === "POST") {
      const nk = req.headers.get("x-acct-nk") || ""; if (!/^[0-9a-f]{64}$/.test(nk)) return json({ error: "bad request" }, 400);
      await acct.acctPw(nk); return json({ ok: true });
    }
    return json({ error: "method" }, 405);
  }
  return null;
}

// "__gate__": { gate: {p, sig, at} }.  "__acct__<name>": { a: {s: salt, h: sha256(salt+key)}, f: failures, s0.. / sn: gzipped save pieces }.
// "__rate__": at most 10 new accounts per hour per network.
export class Store extends DurableObject {
  async gateGet() { return (await this.ctx.storage.get("gate")) || null; }
  async gateSet(g) { const cur = await this.ctx.storage.get("gate"); if (cur && cur.at >= g.at) return { ok: false, error: "older" }; await this.ctx.storage.put("gate", g); return { ok: true }; }

  async acctHash(salt, k) { return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(salt + k)))); }
  async acctExists() { return !!(await this.ctx.storage.get("a")); }
  async acctNew(k, buf) {
    if (await this.ctx.storage.get("a")) return { ok: false };
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    await this.ctx.storage.put("a", { s: salt, h: await this.acctHash(salt, k), at: Date.now() }); await this.acctPut(buf); return { ok: true };
  }
  async acctAuth(k) {
    const a = await this.ctx.storage.get("a"); if (!a) return { ok: false };
    const f = (await this.ctx.storage.get("f")) || { n: 0, until: 0 };
    if (f.until > Date.now()) return { ok: false, locked: true };
    if ((await this.acctHash(a.s, k)) !== a.h) { f.n++; if (f.n >= 8) { f.n = 0; f.until = Date.now() + 15 * 60e3; } await this.ctx.storage.put("f", f); return { ok: false, locked: f.until > Date.now() }; }
    if (f.n || f.until) await this.ctx.storage.put("f", { n: 0, until: 0 });
    return { ok: true };
  }
  async acctPut(buf) {
    const old = (await this.ctx.storage.get("sn")) || 0, n = Math.ceil(buf.length / 1e5);
    for (let i = 0; i < n; i++) await this.ctx.storage.put("s" + i, buf.slice(i * 1e5, (i + 1) * 1e5));
    for (let i = n; i < old; i++) await this.ctx.storage.delete("s" + i);
    await this.ctx.storage.put("sn", n); await this.ctx.storage.put("sat", Date.now());
  }
  async acctGet() {
    const n = await this.ctx.storage.get("sn"); if (!n) return null;
    const parts = []; for (let i = 0; i < n; i++) parts.push(await this.ctx.storage.get("s" + i));
    return cat(parts);
  }
  async acctPw(k) {
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    const a = await this.ctx.storage.get("a"); await this.ctx.storage.put("a", { ...a, s: salt, h: await this.acctHash(salt, k) });
  }
  async acctDelete() { await this.ctx.storage.deleteAll(); }
  async rate(ip) {
    const hour = Math.floor(Date.now() / 36e5), r = (await this.ctx.storage.get("r")) || {};
    for (const k in r) if (!k.startsWith(hour + ":")) delete r[k];
    const k = hour + ":" + ip; if ((r[k] || 0) >= 10) return false; r[k] = (r[k] || 0) + 1; await this.ctx.storage.put("r", r); return true;
  }
}

// The deployed worker already has Durable Objects of this class from an earlier deploy; exporting it keeps them (and their data) alive.
export class Gate extends DurableObject {}
