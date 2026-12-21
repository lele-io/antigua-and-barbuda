// Password gate + device bans for Rally Riot. One Durable Object ("__gate__") holds everything:
//   "cfg"        {h, s, v}  password hash (PBKDF2-SHA256, salt s) and version v (bumped on every change: everyone re-enters it)
//   "d:<device>" {id, n, ip, first, last, t, v, g?: device code, ban?:{at, why}}  every device that has opened the game (device = profile.id)
//   "k:<code>"   {id, n, ip, first, last}  devices that hit the "not approved" page (device code = rallyriot.device), max KNOCK_MAX
//   "ip:<ip>"    {at, why, d}  IP bans (a ban can cover the device's last IP too, so clearing the browser doesn't dodge it)
// Routes (worker side, gateRoute):
//   POST /gate        {d, t, n, g}   -> {ok} | {ok:false, need:true} (password needed) | {ok:false, ban:{why, at}}
//   POST /gate/knock  {g, n}      a blocked device reports itself (dev.html → Access → Recently seen, not allowed)
//   POST /gate/unlock {d, pw, n}  -> {ok, t} | {ok:false, wrong:true} | {ok:false, slow:true} | {ok:false, ban}
//   POST /gate/dev    {p, sig}    developer actions (every answer also lists the chat usernames: {i, n, t = first claimed}), p signed with the dev key (devOk in chat.js), fresh within 5 min:
//        {act:"list"} | {act:"ban", d?, ip?, why, withIp} | {act:"unban", d?, ip?} | {act:"setpw", pw} (pw "" = no password)
// Until a password is set the gate is open (bans still apply).
import { DurableObject } from "cloudflare:workers";
import { devOk } from "./chat.js";

const enc = new TextEncoder();
const DEV_RE = /^[A-Za-z0-9_-]{4,40}$/, TOK_RE = /^[a-f0-9]{32}$/;
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const rnd = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const clean = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, n);
async function pwHash(pw, salt) {
  const k = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 100000 }, k, 256));
}
const KNOCK_MAX = 200;
const ipOf = (req) => req.headers.get("CF-Connecting-IP") || "";
const stub = (env) => env.GATE.get(env.GATE.idFromName("__gate__"));

// for the WebSocket routes: is this device allowed in? (unlocked with the current password and not banned)
export async function gateAdmit(env, req, d, t) {
  if (!DEV_RE.test(d || "")) return false;
  try { return await stub(env).admit(d, t || "", ipOf(req)); } catch (e) { return false; }   // gate error: fail CLOSED (keep intruders out; the client retries)
}

export async function gateRoute(req, env, parts, json) {
  if (parts[0] !== "gate") return null;
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const body = await req.text(); if (body.length > 4096) return json({ error: "too large" }, 413);
  let j; try { j = JSON.parse(body); } catch (e) { return json({ error: "bad json" }, 400); }
  if (!j || typeof j !== "object") return json({ error: "bad body" }, 400);
  const g = stub(env), ip = ipOf(req), sub = parts[1] || "";
  if (sub === "dev") {
    if (typeof j.p !== "string" || typeof j.sig !== "string" || !(await devOk(j.p, j.sig))) return json({ error: "not the developer" }, 403);
    let p; try { p = JSON.parse(j.p); } catch (e) { return json({ error: "bad payload" }, 400); }
    if (!p || Math.abs(Date.now() - (+p.ts || 0)) > 5 * 60e3) return json({ error: "stale signature (check your clock)" }, 403);
    return json(await g.dev(p));
  }
  if (sub === "knock") {
    const gc = String(j.g || "");
    if (!/^[a-z0-9]{12}$/.test(gc)) return json({ error: "bad device" }, 400);
    await g.knock(gc, ip, clean(j.n, 16)); return json({ ok: true });
  }
  const d = String(j.d || "");
  if (!DEV_RE.test(d)) return json({ error: "bad device" }, 400);
  if (sub === "unlock") return json(await g.unlock(d, String(j.pw || "").slice(0, 200), ip, clean(j.n, 16)));
  if (sub === "") return json(await g.check(d, String(j.t || ""), ip, clean(j.n, 16), /^[a-z0-9]{12}$/.test(j.g || "") ? j.g : ""));
  return json({ error: "not found" }, 404);
}

export class Gate extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.fails = new Map(); }
  async cfg() { if (this.c === undefined) this.c = (await this.ctx.storage.get("cfg")) || null; return this.c; }
  async rec(d) { return (await this.ctx.storage.get("d:" + d)) || null; }

  // ban that applies to this device / IP, if any
  async banFor(r, ip) {
    if (r && r.ban) return r.ban;
    if (ip) { const b = await this.ctx.storage.get("ip:" + ip); if (b) return { why: b.why, at: b.at, ip: true }; }
    return null;
  }
  // seen: remember who opened the game (name, IP, last time); written at most once a minute per device
  async seen(d, ip, n, g) {
    const now = Date.now(), r = (await this.rec(d)) || { id: d, first: now, n: "", ip: "", last: 0 };
    const changed = (n && n !== r.n) || (ip && ip !== r.ip) || (g && g !== r.g) || now - r.last > 60e3;
    if (n) r.n = n; if (ip) r.ip = ip; if (g) r.g = g;
    if (changed) { r.last = now; await this.ctx.storage.put("d:" + d, r); }
    return r;
  }
  async check(d, t, ip, n, g) {
    const r = await this.seen(d, ip, n, g), ban = await this.banFor(r, ip);
    if (ban) return { ok: false, ban };
    return { ok: true, open: true };   // the client has no password screen any more (device approval replaced it): bans only
  }
  // blocked device seen (at most one write a minute per device; the oldest are dropped past KNOCK_MAX)
  async knock(g, ip, n) {
    const st = this.ctx.storage, now = Date.now(), old = await st.get("k:" + g);
    if (old && now - old.last < 60e3 && (!n || n === old.n)) return;
    if (!old) {
      const all = [...(await st.list({ prefix: "k:" })).values()];
      if (all.length >= KNOCK_MAX) await st.delete(all.sort((a, b) => a.last - b.last).slice(0, all.length - KNOCK_MAX + 1).map((x) => "k:" + x.id));
    }
    await st.put("k:" + g, { id: g, n: n || old?.n || "", ip, first: old?.first || now, last: now });
  }
  async admit(d, t, ip) {
    const r = await this.rec(d);
    // bans only: a password left set from the old password gate used to lock every device out of chat and online play
    return !(await this.banFor(r, ip));
  }
  async unlock(d, pw, ip, n) {
    const r = await this.seen(d, ip, n), ban = await this.banFor(r, ip);
    if (ban) return { ok: false, ban };
    // 8 wrong tries per IP (or device) per 10 minutes
    const now = Date.now(), key = ip || d, f = (this.fails.get(key) || []).filter((x) => now - x < 10 * 60e3);
    if (f.length >= 8) return { ok: false, slow: true };
    const c = await this.cfg();
    if (c && c.h && (await pwHash(pw, c.s)) !== c.h) { f.push(now); this.fails.set(key, f); return { ok: false, wrong: true }; }
    r.t = rnd(16); r.v = c ? c.v : 0; r.last = now;
    await this.ctx.storage.put("d:" + d, r);
    return { ok: true, t: r.t };
  }

  async dev(p) {
    const st = this.ctx.storage, now = Date.now(), why = clean(p.why, 120);
    if (p.act === "setpw") {
      const pw = String(p.pw || "");
      if (pw && pw.length < 3) return { error: "password too short" };
      const old = await this.cfg(), s = rnd(16);
      this.c = pw ? { h: await pwHash(pw, s), s, v: ((old && old.v) || 0) + 1 } : { h: "", s: "", v: ((old && old.v) || 0) + 1 };
      await st.put("cfg", this.c);
    } else if (p.act === "ban") {
      const d = String(p.d || ""), ip = clean(p.ip, 64);
      if (d) {
        if (!DEV_RE.test(d)) return { error: "bad device id" };
        const r = (await this.rec(d)) || { id: d, first: now, last: 0, n: "", ip: "" };
        r.ban = { at: now, why }; await st.put("d:" + d, r);
        if (p.withIp && r.ip) await st.put("ip:" + r.ip, { at: now, why, d });
      } else if (ip) await st.put("ip:" + ip, { at: now, why, d: "" });
      else return { error: "give a device id or an IP" };
    } else if (p.act === "unban") {
      const d = String(p.d || ""), ip = clean(p.ip, 64);
      if (d) {
        const r = await this.rec(d);
        if (r) { delete r.ban; await st.put("d:" + d, r); }
        // lift the IP bans that came with this device's ban
        for (const [k, b] of await st.list({ prefix: "ip:" })) if (b.d === d || (r && k === "ip:" + r.ip)) await st.delete(k);
      }
      if (ip) await st.delete("ip:" + ip);
    } else if (p.act === "knockclear") { await st.delete([...(await st.list({ prefix: "k:" })).keys()]);
    } else if (p.act !== "list") return { error: "unknown action" };
    // every action answers with the current state, so the dev page just redraws
    const c = await this.cfg();
    const devices = [...(await st.list({ prefix: "d:" })).values()].sort((a, b) => b.last - a.last).slice(0, 1000)
      .map(({ t, v, ...r }) => ({ ...r, ok: true }));
    const ips = [...(await st.list({ prefix: "ip:" }))].map(([k, b]) => ({ ip: k.slice(3), ...b }));
    // usernames from the chat registry (people who set a name, including before the gate existed)
    let names = [];
    try { names = await this.env.CHAT.get(this.env.CHAT.idFromName("__names__")).nameList(); } catch (e) {}
    const knocks = [...(await st.list({ prefix: "k:" })).values()].sort((a, b) => b.last - a.last).slice(0, 100);
    return { ok: true, pw: !!(c && c.h), devices, ips, names, knocks };
  }
}
