// Device gate + accounts for Rally Riot (same protocol as the Cupidium relay's /gate and /acct, own Durable Object).
//   GET  /approved           the developer's signed allow-list {p, sig, at} (everyone); POST /approved {p, sig} replaces it (signed with the dev key)
//   Accounts: the browser stretches the password (PBKDF2) and sends only that key. Headers: x-acct-u (username, URL-encoded),
//   x-acct-k (64 hex), x-acct-i (device id: /new and /load), x-acct-nk (new key: /pw).
//   GET  /acct/ping       accounts are available
//   POST /acct/new        (body = gzipped save) create the account, claim the name for that device
//   POST /acct/save       (body = gzipped save) replace the stored save;  GET /acct/load  the stored save (also moves the name to this device)
//   POST /acct/pw         change the key.  8 wrong keys lock an account for 15 minutes.
//   POST /acct/setpw      dev.html: set an account's password. Dev-signed {t:"setpw", at, u, k (new key), pw (plaintext, shown
//                          on the dev page)}; never creates an account (404 if none). The plaintext is stored only for passwords
//                          the developer sets here (players' own passwords are never recorded).
//   POST /acct/passwords  dev-signed {t:"pwread", at} -> the passwords the developer set (dev.html → Passwords); {..., del: key} forgets one
//   Saves are versioned by the relay's save time `sat` (header x-acct-at on /new, /save, /load). /save with x-acct-base = the sat
//   the device last saw is refused (409 "stale") when another device saved since, so a stale device can't overwrite newer progress.
//   GET /acct/load with x-acct-since = that sat answers 204 when nothing changed.  x-acct-pub (URL-encoded JSON, /new and /save)
//   = the public stats card for the leaderboard.
//   GET  /board            public stats of every account (leaderboard / players page)
//   GET  /bimg             the custom image for the blocked pages (404 = none); POST /bimg (raw bytes, headers x-dev-p / x-dev-sig:
//                          dev-signed {t:"bimg", at, h: sha256 hex of the bytes, ct} or {t:"bimg", at, del:true}) replaces / removes it
//   GET  /bmodel           the custom Ironclad model (.glb, same upload format with t:"bmodel", 12 MB max);
//                          ?info -> {at, size} (404 = none); ?v=<at> -> the file, cached for good (the at changes on every upload)
//   GET  /bmodel/<boss id>  the same for any boss (payload carries id); GET /bmodels -> {id: at} of every uploaded boss model
//   GET  /clips            every saved match replay's info, newest first (?o=<owner id> marks yours: `mine`; the owner id itself is never sent)
//   GET  /clips/<id>       the replay (gzipped JSON);  POST /clips (body = gzipped replay, header x-clip = URL-encoded JSON
//                          {o, by, names, score, dur, mode}) saves one (unposted, 30 per owner);  POST /clips/<id> {o, act: post|unpost|del}
//                          changes your own; dev-signed {p, sig} with {t:"clipdel", at, id} deletes anyone's (dev.html)
//   GET  /flags            game switches set on dev.html, e.g. {founder: false}; POST /flags {p, sig}: dev-signed {t:"flags", at, flags}
//   POST /grant            dev-signed {t:"grant", at, u, rk: {racket id: rank 0..4}}: gives rackets to an account (dev.html)
//                         {t:"spins", at, u, k: "spins"|"lucky"|"dspins"|"scrolls", n} gives / takes tickets, {t:"spinundo", at, id} reverses one,
//                         {t:"grants", at} -> {list}: the log of all of them
//                         {t:"rackets", at, u} -> {inv, ranks, equipped}: what the account owns; {t:"unrack", at, u, ids} takes rackets away
//   GET  /trades?u=<name>  trade offers to or from that username (open ones + finished ones from the last 7 days)
//   POST /trades           {act:"new", from, fk, to, give:{rk:[],sk:[]}, want:{rk:[],sk:[]}} -> {id}; the sender's client already
//                          took the `give` items out of its save (escrow). POST /trades/<id> {act, by, k}: accept / decline (the
//                          receiver), cancel / collect (the sender, k must match fk). Items move in the clients' saves.
import { DurableObject } from "cloudflare:workers";
import { devOk, chatMask, PULLS } from "./chat.js";
import { gateAdmit } from "./gate.js";
import { rlSwitch } from "./index.js";
import { pksOp } from "./pks.js";
import { HAND, HAND_TOP, HAND_BASE, ODDS, RARE_BASE, nameKey, handOf, rareOf, fixSave, fixRecord, handPub, dropRackets } from "./hand.js";
import { fixGrowth } from "./growth.js";
// Cloudflare Turnstile token check (account creation)
async function turnstileOk(secret, token, ip) {
  if (!token || token.length > 4096) return false;
  try {
    const body = new FormData(); body.append("secret", secret); body.append("response", token); if (ip && ip !== "?") body.append("remoteip", ip);
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
    return !!(await r.json()).success;
  } catch (e) { return false; }
}


const hex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, "0")).join("");
const enc = new TextEncoder();
const cat = (parts) => { const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };

const BOARD_KEYS = { w: 1, m: 1, sm: 1, br: 1, c: 1, rk: 2, rr: 1, tr: 1, pt: 1, sk: 2, bw: 1, nw: 1, pf: 1, sw: 1, wl: 1, ti: 2, rl0: 1, rl1: 1, rl2: 1, rl3: 1, rl4: 1, rl5: 1, rl6: 1, rl7: 1, rl8: 1, rs0: 1, rs1: 1, rs2: 1, rs3: 1, rs4: 1, rs5: 1, rs6: 1, rs7: 1, rs8: 1 };   // ti = equipped title id (leaderboard shows it next to the name); rl0-8 = best race lap per Steel Ball Run map in ms
function cleanPub(raw) {
  let j; try { j = JSON.parse(decodeURIComponent(raw || "")); } catch (e) { return null; }
  if (!j || typeof j !== "object") return null;
  const out = {};
  for (const [k, t] of Object.entries(BOARD_KEYS)) {
    if (t === 1 && Number.isFinite(+j[k])) out[k] = Math.max(0, Math.min(1e9, Math.floor(+j[k])));
    if (t === 2 && typeof j[k] === "string") out[k] = j[k].replace(/[^a-z0-9_-]/gi, "").slice(0, 24);
  }
  return out;
}
async function sha256hex(buf) { return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", buf))); }

const clipStr = (v, n) => String(v ?? "").slice(0, n);
// a clip is yours if your signed-in account saved it (ou), or (older clips, saved before ou existed) it carries your username
const clipAcctMine = (c, ak) => !!ak && (c.ou ? c.ou === ak : String(c.by || "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 16) === ak);
function cleanClip(raw) {
  let j; try { j = JSON.parse(decodeURIComponent(raw || "")); } catch (e) { return null; }
  if (!j || typeof j !== "object" || !/^[A-Za-z0-9_-]{4,40}$/.test(String(j.o || ""))) return null;
  const names = Array.isArray(j.names) ? j.names.slice(0, 2).map((s) => clipStr(s, 24)) : ["?", "?"];
  const score = Array.isArray(j.score) ? j.score.slice(0, 2).map((s) => Math.max(0, Math.min(999, Math.floor(+s || 0)))) : [0, 0];
  return { o: j.o, by: clipStr(j.by, 24), names, score, dur: Math.max(0, Math.min(36000, Math.floor(+j.dur || 0))), mode: clipStr(j.mode, 40), ...(j.rally != null ? { rally: Math.max(0, Math.min(9999, Math.floor(+j.rally || 0))) } : {}), posted: false, at: Date.now() };
}

// change an account's stored save: read, edit, write back only if the player didn't save in between (else start over)
const SPIN_KEYS = ["spins", "lucky", "dspins", "scrolls"];
const zip = async (o) => new Uint8Array(await new Response(new Blob([JSON.stringify(o)]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
async function unzip(raw) {   // null = not a save (or one that unpacks to something absurd)
  try {
    const rd = new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip")).getReader(), parts = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > 2e7) { rd.cancel(); return null; } parts.push(value); }
    const save = JSON.parse(new TextDecoder().decode(cat(parts))); return save && save.p && typeof save.p === "object" ? save : null;
  } catch (e) { return null; }
}
const grantsLog = (env) => env.STORE.get(env.STORE.idFromName("__grants__"));
async function editSave(env, u, fn) {
  const key = nameKey(u);
  if (key.length < 2) return { error: "no username", st: 400 };
  const acct = env.STORE.get(env.STORE.idFromName("__acct__" + key));
  if (!(await acct.acctExists())) return { error: "No account called " + u + ".", st: 404 };
  for (let i = 0; i < 4; i++) {
    const base = await acct.acctAt(), raw = await acct.acctGet(); if (!raw) return { error: "That account has no save yet.", st: 404 };
    const save = await unzip(raw); if (!save) return { error: "That save looks broken.", st: 500 };
    fn(save.p); save.at = Date.now();
    const buf = await zip(save);
    const r = await acct.acctPutIf(buf, base);
    if (r.ok) return { name: save.p.name || String(u), id: save.p.id || "", at: r.at };
  }
  return { error: "The player kept saving at the same moment. Try again.", st: 409 };
}

export async function storeRoute(req, env, url, parts, json, CORS) {
  if (parts[0] === "clips") {
    const b = env.STORE.get(env.STORE.idFromName("__clips__")), id = parts[1] || "";
    // signed in? then clips belong to the account too (a new device / site address has a new profile id; owner lost his clips)
    let ak = ""; {
      let au = ""; try { au = decodeURIComponent(req.headers.get("x-acct-u") || ""); } catch (e) {}
      const k0 = au.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 16), kk = req.headers.get("x-acct-k") || "";
      if (k0.length >= 2 && /^[0-9a-f]{64}$/.test(kk) && (await env.STORE.get(env.STORE.idFromName("__acct__" + k0)).acctAuth(kk)).ok) ak = k0;
    }
    if (id && !/^[a-z0-9]{6,24}$/.test(id)) return json({ error: "bad id" }, 400);
    if (req.method === "GET" && !id) {
      const o = url.searchParams.get("o") || "";
      const clips = (await b.clipList()).map(({ o: own, ou, ...c }) => ({ ...c, mine: (!!o && own === o) || clipAcctMine({ ou, by: c.by }, ak) }));
      return new Response(JSON.stringify({ clips }), { headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });
    }
    if (req.method === "GET") {
      const d = await b.clipGet(id); if (!d) return json({ error: "gone" }, 404);
      return new Response(d, { headers: { ...CORS, "content-type": "application/octet-stream", "cache-control": "public, max-age=31536000, immutable" } });
    }
    if (req.method !== "POST") return json({ error: "method" }, 405);
    if (!id) {
      const ip = req.headers.get("cf-connecting-ip") || "?";
      if (!(await env.STORE.get(env.STORE.idFromName("__rate__")).clipRate(ip))) return json({ error: "too many uploads, try again later" }, 429);
      const meta = cleanClip(req.headers.get("x-clip")); if (!meta) return json({ error: "bad clip" }, 400);
      const buf = new Uint8Array(await req.arrayBuffer());
      if (!buf.length || buf.length > 6e6) return json({ error: "That replay is too big to save." }, 413);
      meta.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      if (ak) meta.ou = ak;
      return json(await b.clipPut(meta, buf));
    }
    let j; try { j = await req.json(); } catch (e) { return json({ error: "bad json" }, 400); }
    if (j && typeof j.p === "string" && typeof j.sig === "string") {
      if (!(await devOk(j.p, j.sig))) return json({ error: "not allowed" }, 403);
      let q; try { q = JSON.parse(j.p); } catch (e) { return json({ error: "bad payload" }, 400); }
      if (q.t !== "clipdel" || q.id !== id || Math.abs(Date.now() - q.at) > 10 * 60e3) return json({ error: "bad payload" }, 400);
      return json(await b.clipSet(id, "", "del", true));
    }
    if (!j || !["post", "unpost", "del"].includes(j.act)) return json({ error: "bad act" }, 400);
    return json(await b.clipSet(id, String(j.o || ""), j.act, false, ak));
  }
  if (parts[0] === "trades") {
    const b = env.STORE.get(env.STORE.idFromName("__trades__")), id = parts[1] || "";
    if (req.method === "GET") return new Response(JSON.stringify({ trades: await b.tradeList(String(url.searchParams.get("u") || "").slice(0, 24)) }), { headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });
    if (req.method !== "POST") return json({ error: "method" }, 405);
    // the actor must be signed in to the account they claim, so trades can't be forged/hijacked by username alone
    let au = ""; try { au = decodeURIComponent(req.headers.get("x-acct-u") || ""); } catch (e) {}
    const akey = au.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 16), ak = req.headers.get("x-acct-k") || "";
    if (akey.length < 2 || !/^[0-9a-f]{64}$/.test(ak)) return json({ error: "sign in to trade" }, 401);
    const who = await env.STORE.get(env.STORE.idFromName("__acct__" + akey)).acctAuth(ak);
    if (!who.ok) return json({ error: who.locked ? "too many tries, wait 15 minutes" : "sign in to trade" }, who.locked ? 429 : 401);
    const meName = au.trim();
    let j; try { j = await req.json(); } catch (e) { return json({ error: "bad json" }, 400); }
    if (!j || typeof j !== "object") return json({ error: "bad" }, 400);
    if (!id) return json(await b.tradeNew(j, meName));
    if (!/^[a-z0-9]{6,24}$/.test(id)) return json({ error: "bad id" }, 400);
    return json(await b.tradeAct(id, j, meName));
  }
  if (parts[0] === "board" && req.method === "GET") {
    const b = env.STORE.get(env.STORE.idFromName("__board__"));
    return new Response(JSON.stringify({ list: await b.boardList() }), { headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });
  }
  if (parts[0] === "bmodels" && req.method === "GET") {
    const b = env.STORE.get(env.STORE.idFromName("__bmodel__"));
    return new Response(JSON.stringify(await b.bmodelIndex()), { headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });
  }
  if (parts[0] === "bimg" || parts[0] === "bmodel") {
    const kind = parts[0], model = kind === "bmodel";
    const bid = model && parts[1] && /^[a-z0-9_]{2,32}$/.test(parts[1]) && parts[1] !== "ironclad" ? parts[1] : "";
    const b = env.STORE.get(env.STORE.idFromName("__" + kind + "__" + bid));
    const index = model ? env.STORE.get(env.STORE.idFromName("__bmodel__")) : null;
    if (req.method === "GET") {
      const u = new URL(req.url);
      if (u.searchParams.has("info")) { const m = await b.bimgMeta(); return m ? json(m) : json({ error: "none" }, 404); }
      const g = await b.bimgGet(); if (!g) return json({ error: "none" }, 404);
      const keep = model && u.searchParams.has("v");
      return new Response(g.data, { headers: { ...CORS, "content-type": g.ct, "cache-control": keep ? "public, max-age=31536000, immutable" : "no-store" } });
    }
    if (req.method !== "POST") return json({ error: "method" }, 405);
    const p = req.headers.get("x-dev-p") || "", sig = req.headers.get("x-dev-sig") || "";
    let pd = ""; try { pd = decodeURIComponent(p); } catch (e) { return json({ error: "bad payload" }, 400); }
    if (!pd || !sig || !(await devOk(pd, sig))) return json({ error: "not allowed" }, 403);
    let q; try { q = JSON.parse(pd); } catch (e) { return json({ error: "bad payload" }, 400); }
    if (q.t !== kind || typeof q.at !== "number" || Math.abs(Date.now() - q.at) > 10 * 60e3) return json({ error: "bad payload" }, 400);
    if (model && (q.id || "ironclad") !== (bid || "ironclad")) return json({ error: "bad payload" }, 400);
    if (q.del) { const r = await b.bimgSet(q.at, null, ""); if (r.ok && index) await index.bmodelMark(bid || "ironclad", 0); return json(r); }
    const buf = new Uint8Array(await req.arrayBuffer());
    const max = model ? 12e6 : 4e6;
    if (!buf.length || buf.length > max) return json({ error: `file too large (${max / 1e6} MB max)` }, 413);
    if ((await sha256hex(buf)) !== q.h) return json({ error: "hash mismatch" }, 400);
    if (model && !(buf[0] === 0x67 && buf[1] === 0x6c && buf[2] === 0x54 && buf[3] === 0x46)) return json({ error: "not a .glb file" }, 400);
    const ct = model ? "model/gltf-binary" : /^image\/(png|jpeg|webp|gif)$/.test(q.ct) ? q.ct : "image/png";
    const r = await b.bimgSet(q.at, buf, ct);
    if (r.ok && index) await index.bmodelMark(bid || "ironclad", q.at);
    return json(r);
  }
  // reaction-time pool (domain clash "Reaction time" bots, owner 2026-12-14): every player's valid reaction presses go in, the bots
  // react at the average. GET /rt -> {avg, n}; POST /rt {i: device id, v: [seconds]} folds them into that device's running mean (one
  // device = one vote, so a single player can't drag the average). Times outside 0.1-1.2 s are dropped.
  if (parts[0] === "rt") {
    const st = env.STORE.get(env.STORE.idFromName("__rt__"));
    if (req.method === "GET") return new Response(JSON.stringify(await st.rtGet()), { headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });
    if (req.method !== "POST") return json({ error: "method" }, 405);
    const body = await req.text(); if (body.length > 2000) return json({ error: "too large" }, 413);
    let j; try { j = JSON.parse(body); } catch (e) { return json({ error: "bad json" }, 400); }
    const id = String(j?.i || ""), v = Array.isArray(j?.v) ? j.v.filter((x) => typeof x === "number" && x >= 0.1 && x <= 1.2).slice(0, 10) : [];
    if (!/^[A-Za-z0-9_-]{4,64}$/.test(id) || !v.length) return json({ error: "bad" }, 400);
    return json(await st.rtAdd(id, v));
  }
  // polls made by players (Social → Polls, owner 2026-12-22). Needs a signed-in account (x-acct-u / x-acct-k):
  // GET /polls/player -> {list: [{id, q, ideas, opts, by, at, until, mine}]} (running ones + the ones that ended in the last 3 days);
  // POST {act:"add", q, ideas, opts, other, until (ms)} (2 running per account, 10 minutes to 30 days) or {act:"del", id} (your own only)
  if (parts[0] === "polls" && parts[1] === "player") {
    const st = env.STORE.get(env.STORE.idFromName("__polls__"));
    let u = ""; try { u = decodeURIComponent(req.headers.get("x-acct-u") || ""); } catch (e) {}
    u = u.trim().replace(/\s+/g, " ").slice(0, 16);
    const key = u.toLowerCase(), k = req.headers.get("x-acct-k") || "";
    const ok = key.length >= 2 && /^[0-9a-f]{64}$/.test(k) && (await env.STORE.get(env.STORE.idFromName("__acct__" + key)).acctAuth(k)).ok;
    const out = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });
    if (req.method === "GET") return out({ list: await st.ppList(ok ? key : "") });
    if (req.method !== "POST") return json({ error: "method" }, 405);
    if (!ok) return json({ error: "Log in to your account first." }, 401);
    if (!(await gateAdmit(env, req, url.searchParams.get("dv"), url.searchParams.get("t")))) return json({ error: "locked" }, 403);
    const body = await req.text(); if (body.length > 4000) return json({ error: "too large" }, 413);
    let j; try { j = JSON.parse(body); } catch (e) { return json({ error: "bad json" }, 400); }
    const r = j?.act === "add" ? await st.ppAdd(key, u, j) : j?.act === "del" ? await st.ppDel(key, String(j.id || "")) : { error: "bad action" };
    return out(r.error ? r : { ok: true, list: await st.ppList(key) }, r.error ? 400 : 200);
  }
  // community polls made on dev.html → Social → Poll. GET /polls -> {list: the ones on the title screen}; POST dev-signed {t:"polls", at, act}:
  // "list" (all), "add" {q, ideas, opts: [labels], other}, "set" {id, on}, "del" {id}, "pdel" {id} (a player's poll) -> {ok, list, players}. Votes stay in the Poll object of that id.
  if (parts[0] === "polls") {
    const st = env.STORE.get(env.STORE.idFromName("__polls__"));
    if (req.method === "GET") return new Response(JSON.stringify({ list: (await st.pollsGet()).filter((x) => x.on) }), { headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });
    if (req.method !== "POST") return json({ error: "method" }, 405);
    const body = await req.text(); if (body.length > 8000) return json({ error: "too large" }, 413);
    let j; try { j = JSON.parse(body); } catch (e) { return json({ error: "bad json" }, 400); }
    if (!j || typeof j.p !== "string" || typeof j.sig !== "string" || !(await devOk(j.p, j.sig))) return json({ error: "not allowed" }, 403);
    let p; try { p = JSON.parse(j.p); } catch (e) { return json({ error: "bad payload" }, 400); }
    if (p.t !== "polls" || typeof p.at !== "number" || Math.abs(Date.now() - p.at) > 10 * 60e3) return json({ error: "bad payload" }, 400);
    const r = await st.pollsAct(p); return json(r, r.error ? 400 : 200);
  }
  if (parts[0] === "flags") {
    const st = env.STORE.get(env.STORE.idFromName("__flags__"));
    if (req.method === "GET") return new Response(JSON.stringify((await st.flagsGet()) || {}), { headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });
    if (req.method !== "POST") return json({ error: "method" }, 405);
    const body = await req.text(); if (body.length > 4000) return json({ error: "too large" }, 413);
    let j; try { j = JSON.parse(body); } catch (e) { return json({ error: "bad json" }, 400); }
    if (!j || typeof j.p !== "string" || typeof j.sig !== "string" || !(await devOk(j.p, j.sig))) return json({ error: "not allowed" }, 403);
    let p; try { p = JSON.parse(j.p); } catch (e) { return json({ error: "bad payload" }, 400); }
    if (p.t !== "flags" || typeof p.at !== "number" || !p.flags || typeof p.flags !== "object" || Math.abs(Date.now() - p.at) > 10 * 60e3) return json({ error: "bad payload" }, 400);
    const flags = {}; for (const [k, v] of Object.entries(p.flags)) if (/^[a-z_]{2,24}$/.test(k)) flags[k] = !!v;
    const res = await st.flagsSet(flags);
    if (res.flags && "rl_off" in flags) rlSwitch(res.flags.rl_off);   // this instance follows the rate-limit switch at once
    return json(res);
  }
  if (parts[0] === "approved") {
    const gate = env.STORE.get(env.STORE.idFromName("__approved__"));
    if (req.method === "GET") return new Response(JSON.stringify((await gate.approvedGet()) || {}), { headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });
    if (req.method !== "POST") return json({ error: "method" }, 405);
    const body = await req.text(); if (body.length > 40000) return json({ error: "too large" }, 413);
    let j; try { j = JSON.parse(body); } catch (e) { return json({ error: "bad json" }, 400); }
    if (!j || typeof j.p !== "string" || typeof j.sig !== "string" || !(await devOk(j.p, j.sig))) return json({ error: "not allowed" }, 403);
    let p; try { p = JSON.parse(j.p); } catch (e) { return json({ error: "bad payload" }, 400); }
    if (p.t !== "gate" || typeof p.at !== "number") return json({ error: "bad payload" }, 400);
    return json(await gate.approvedSet({ p: j.p, sig: j.sig, at: p.at }));
  }
  // dev.html "Give rackets": dev-signed {t:"grant", at, u, rk: {id: rank 0..4}} puts rackets straight into that account's stored save
  // (1 copy if they don't own it, fuse rank raised to at least `rank`). The player's game picks it up on its next pull.
  if (parts[0] === "grant" && req.method === "POST") {
    const body = await req.text(); if (body.length > 8000) return json({ error: "too large" }, 413);
    let j; try { j = JSON.parse(body); } catch (e) { return json({ error: "bad json" }, 400); }
    if (!j || typeof j.p !== "string" || typeof j.sig !== "string" || !(await devOk(j.p, j.sig))) return json({ error: "not allowed" }, 403);
    let q; try { q = JSON.parse(j.p); } catch (e) { return json({ error: "bad payload" }, 400); }
    if (typeof q.at !== "number" || Math.abs(Date.now() - q.at) > 10 * 60e3) return json({ error: "bad payload" }, 400);
    const log = grantsLog(env);
    if (q.t === "grants") return json({ ok: true, list: await log.grantList(), refused: await log.refuseList() });
    if (q.t === "pullcard") {   // put a deleted pull card back in public chat
      const n = String(q.n || "").trim().slice(0, 16), c = Math.floor(+q.c || 1), t = +q.when;
      if (n.length < 2 || !Object.hasOwn(PULLS, q.r) || !(c >= 1 && c <= 1e9) || !(t > 0 && t <= Date.now() + 60e3)) return json({ error: "Check the username, racket, count and time." }, 400);
      const r = await env.CHAT.get(env.CHAT.idFromName("__chat__")).pullBack({ n, r: q.r, c, t });
      return json(r, r.ok ? 200 : 409);
    }
    if (q.t === "spins" || q.t === "spinundo") {   // give (n > 0) or take (n < 0) tickets; undo reverses one logged change, once
      let { u, k, n } = q, undo = null;
      if (q.t === "spinundo") {
        undo = await log.grantUndo(String(q.id || ""), true); if (!undo) return json({ error: "That one can't be undone (already undone?)." }, 409);
        u = undo.u; k = undo.k; n = -undo.n;
      }
      if (!SPIN_KEYS.includes(k) || !Number.isInteger(n) || !n || Math.abs(n) > 1e9) return json({ error: "bad payload" }, 400);
      let e;
      const r = await editSave(env, u, (p) => { const was = Math.max(0, Math.floor(+p[k] || 0)), now = Math.max(0, was + n); p[k] = now; e = { k, n: now - was, was, now }; });
      if (r.error) { if (undo) await log.grantUndo(undo.id, false); return json({ error: r.error }, r.st); }
      if (e.n > 0 && k === "scrolls") { const key = nameKey(u), acct = env.STORE.get(env.STORE.idFromName("__acct__" + key)), b = await handOf(env, key, acct); await acct.handSet({ ...b, scr: (b.scr || 0) + e.n }); }
      if (e.n > 0 && k !== "scrolls") { const key = nameKey(u), acct = env.STORE.get(env.STORE.idFromName("__acct__" + key)), b = await handOf(env, key, acct); const n5 = e.n * (k === "lucky" ? 5 : 1); await acct.handSet({ ...b, spins: b.spins + n5, tix: (b.tix || 0) + n5 }); }
      await log.grantAdd({ u: r.name, ...e, ...(undo ? { undoOf: undo.id } : {}) });
      return json({ ok: true, name: r.name, ...e });
    }
    const key = nameKey(q.u), acct = env.STORE.get(env.STORE.idFromName("__acct__" + key));
    if (q.t === "rackets") {
      const raw = key.length >= 2 && (await acct.acctExists()) ? await acct.acctGet() : null, save = raw && (await unzip(raw));
      if (!save) return json({ error: raw ? "That save looks broken." : "No account called " + q.u + "." }, 404);
      return json({ ok: true, name: save.p.name || String(q.u), inv: save.p.inv || {}, ranks: save.p.ranks || {}, equipped: save.p.equipped || "" });
    }
    if (q.t === "unrack") {   // every copy and the fuse rank; the Practice racket always stays
      const ids = (Array.isArray(q.ids) ? q.ids : []).filter((id) => typeof id === "string" && id !== "practice" && /^[a-z0-9_-]{2,24}$/.test(id)).slice(0, 80);
      if (!ids.length) return json({ error: "Pick at least one racket." }, 400);
      let gone, eq, rank, spun = 0;
      const r = await editSave(env, q.u, (p) => { gone = ids.filter((id) => p.inv?.[id] || p.ranks?.[id]); rank = Math.max(0, ...gone.map((id) => +p.ranks?.[id] || 0)); dropRackets(p, ids); eq = p.equipped; spun = +p.spinCount || 0; });
      if (r.error) return json({ error: r.error }, r.st);
      if (ids.includes(HAND)) await acct.handSet({ ...(await handOf(env, key, acct)), rank: -1, base: 0, spins: 0 });   // can't come back on its own: only a new gift allows it again
      const rare = ids.filter((id) => Object.hasOwn(ODDS, id));   // same for Event Horizon / Cupidium: only new pulls or a gift bring them back
      if (rare.length) { const b = await handOf(env, key, acct); await acct.handSet({ ...b, r: { ...b.r, ...Object.fromEntries(rare.map((id) => [id, { rank: -1, base: 0, from: spun }])) } }); }
      await env.STORE.get(env.STORE.idFromName("__board__")).boardUnrack(key, ids, eq);
      if (gone.length) await log.grantAdd({ u: r.name, rk: gone, rank, took: true });
      return json({ ok: true, gone, name: r.name });
    }
    if (q.t !== "grant" || !q.rk || typeof q.rk !== "object") return json({ error: "bad payload" }, 400);
    let given;
    if (HAND in q.rk && key.length >= 2 && (await acct.acctExists())) {
      const b = await handOf(env, key, acct);
      await acct.handSet({ ...b, rank: Math.max(b.rank, Math.min(HAND_TOP, Math.max(0, Math.floor(+q.rk[HAND] || 0)))), base: HAND_BASE });
    }
    const rare = Object.keys(q.rk).filter((id) => Object.hasOwn(ODDS, id));
    if (rare.length && key.length >= 2 && (await acct.acctExists())) {
      const b = await handOf(env, key, acct);
      await acct.handSet({ ...b, r: { ...b.r, ...Object.fromEntries(rare.map((id) => { const o = rareOf(b, id); return [id, { ...o, rank: Math.max(o.rank, Math.min(4, Math.max(0, Math.floor(+q.rk[id] || 0)))), base: RARE_BASE }]; })) } });
    }
    const r = await editSave(env, q.u, (p) => {
      p.inv = p.inv || {}; p.ranks = p.ranks || {}; given = [];
      for (const [id, v] of Object.entries(q.rk).slice(0, 80)) {
        if (!/^[a-z0-9_-]{2,24}$/.test(id)) continue;
        const rank = Math.max(0, Math.min(id === HAND ? HAND_TOP : 4, Math.floor(+v || 0)));
        if (!p.inv[id]) p.inv[id] = 1;
        p.ranks[id] = Math.max(p.ranks[id] || 0, rank);
        given.push(id);
      }
    });
    if (r.error) return json({ error: r.error }, r.st);
    await log.grantAdd({ u: r.name, rk: given, rank: Math.max(0, ...Object.values(q.rk).map((v) => +v || 0)) });
    return json({ ok: true, given, id: r.id, name: r.name, at: r.at });
  }
  if (parts[0] === "acct") {
    const op = parts[1] || "";
    if (op === "ping") return json({ ok: true });
    // dev.html → Passwords: list / forget the passwords the developer set (dev-signed {t:"pwread", at} [, del: account key])
    if (op === "passwords" && req.method === "POST") {
      let j; try { j = await req.json(); } catch (e) { return json({ error: "bad json" }, 400); }
      if (!j || typeof j.p !== "string" || typeof j.sig !== "string" || !(await devOk(j.p, j.sig))) return json({ error: "not allowed" }, 403);
      let q; try { q = JSON.parse(j.p); } catch (e) { return json({ error: "bad payload" }, 400); }
      if (q.t !== "pwread" || typeof q.at !== "number" || Math.abs(Date.now() - q.at) > 10 * 60e3) return json({ error: "bad payload" }, 400);
      const pws = env.STORE.get(env.STORE.idFromName("__pws__"));
      if (typeof q.del === "string") return json(await pws.pwDel(q.del));
      return json({ list: await pws.pwList() });
    }
    // dev.html → Passwords: set an account's password (dev-signed {t:"setpw", at, u, k, pw}); never creates an account
    if (op === "setpw" && req.method === "POST") {
      let j; try { j = await req.json(); } catch (e) { return json({ error: "bad json" }, 400); }
      if (!j || typeof j.p !== "string" || typeof j.sig !== "string" || !(await devOk(j.p, j.sig))) return json({ error: "not allowed" }, 403);
      let q; try { q = JSON.parse(j.p); } catch (e) { return json({ error: "bad payload" }, 400); }
      if (q.t !== "setpw" || typeof q.at !== "number" || Math.abs(Date.now() - q.at) > 10 * 60e3 || !/^[0-9a-f]{64}$/.test(q.k || "")) return json({ error: "bad payload" }, 400);
      const skey = String(q.u || "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 16);
      if (skey.length < 2) return json({ error: "no username" }, 400);
      const sa = env.STORE.get(env.STORE.idFromName("__acct__" + skey));
      if (!(await sa.acctExists())) return json({ error: "No account called " + q.u + "." }, 404);
      await sa.acctDevSet(q.k);
      await env.STORE.get(env.STORE.idFromName("__pws__")).pwPut(skey, String(q.u || "").trim().slice(0, 16), String(q.pw || "").slice(0, 128));
      return json({ ok: true });
    }
    let u = ""; try { u = decodeURIComponent(req.headers.get("x-acct-u") || ""); } catch (e) {}
    const key = u.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 16), k = req.headers.get("x-acct-k") || "";
    if (key.length < 2 || !/^[0-9a-f]{64}$/.test(k)) return json({ error: "bad request" }, 400);
    const acct = env.STORE.get(env.STORE.idFromName("__acct__" + key));
    const names = env.CHAT.get(env.CHAT.idFromName("__names__"));
    const dev = req.headers.get("x-acct-i") || "";
    const board = env.STORE.get(env.STORE.idFromName("__board__"));
    const pub = cleanPub(req.headers.get("x-acct-pub"));
    const withAt = (o, at, extra, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "content-type": "application/json", "x-acct-at": String(at || 0), ...(extra || {}) } });
    const bad = (a) => json({ error: a.locked ? "too many tries, wait 15 minutes" : "wrong username or password" }, a.locked ? 429 : 401);
    if (op === "new" && req.method === "POST") {
      if (!/^[A-Za-z0-9_-]{4,40}$/.test(dev)) return json({ error: "bad device" }, 400);
      let buf = new Uint8Array(await req.arrayBuffer()); if (!buf.length || buf.length > 3e6) return json({ error: "too large" }, 413);
      const save = await unzip(buf); if (!save) return json({ error: "that save looks broken" }, 400);
      const ip = req.headers.get("cf-connecting-ip") || "?";
      // Turnstile (Cloudflare's free bot check): only once the secret is set (npx wrangler secret put TURNSTILE_SECRET)
      // dev.html → Game switches → Bot check (flag ts_off) skips it
      const tsOff = !!((await env.STORE.get(env.STORE.idFromName("__flags__")).flagsGet()) || {}).ts_off;
      if (env.TURNSTILE_SECRET && !tsOff && !(await turnstileOk(env.TURNSTILE_SECRET, req.headers.get("x-ts"), ip))) return json({ error: "bot check failed, try again" }, 403);
      if (!(await env.STORE.get(env.STORE.idFromName("__rate__")).rate(ip))) return json({ error: "too many accounts, try again in an hour" }, 429);
      if (await acct.acctExists()) return json({ error: "that username already has an account" }, 409);
      const c = await names.nameClaim(dev, u.trim());
      if (!c.ok) return json({ error: "that username belongs to another device" }, 409);
      const b = await handOf(env, key, acct); const g0 = fixGrowth(save.p, null, {}), f0 = fixSave(save.p, b);
      if (f0.any || g0.why.length) buf = await zip(save);
      const r = await acct.acctNew(k, buf); if (!r.ok) return json({ error: "that username already has an account" }, 409);
      await acct.bkSet(g0.bk); if (f0.hand) await acct.handSet({ ...b, base: 0 });
      if (g0.why.length) await grantsLog(env).refuseAdd(u.trim().slice(0, 16), g0.why);
      if (pub) await board.boardPut(key, { ...handPub(pub, save.p), n: u.trim().slice(0, 16) });
      return withAt({ ok: true, at: r.at }, r.at);
    }
    const a = await acct.acctAuth(k); if (!a.ok) return bad(a);
    // the developer set this account's password: the device is still using the old one, so hand it the new key (x-acct-rk) to adopt silently
    const rk = a.rekey ? { "x-acct-rk": a.rekey } : {};
    if (op === "save" && req.method === "POST") {
      let buf = new Uint8Array(await req.arrayBuffer()); if (!buf.length || buf.length > 3e6) return json({ error: "too large" }, 413);
      const save = await unzip(buf); if (!save) return json({ error: "that save looks broken" }, 400);
      const b = await handOf(env, key, acct), prev = await acct.acctGet(), old = prev && (await unzip(prev)), grow = fixGrowth(save.p, old?.p, await acct.bkGet()), rec = fixRecord(save.p, old?.p), fix = fixSave(save.p, b), fixed = fix.any || rec || grow.why.length > 0; if (fixed) buf = await zip(save);
      const base = req.headers.get("x-acct-base");
      const r = await acct.acctPutIf(buf, base ? +base : null);
      if (!r.ok) return new Response(JSON.stringify({ error: "stale", at: r.at }), { status: 409, headers: { ...CORS, "content-type": "application/json", "x-acct-at": String(r.at), ...rk } });
      if (pub) await board.boardPut(key, { ...handPub(pub, save.p), n: u.trim().slice(0, 16) });
      await acct.bkSet(grow.bk); if (fix.hand) await acct.handSet({ ...b, base: 0 });
      if (fixed) {   // stored without the made-up numbers; "stale" makes the device load that save over its own
        await grantsLog(env).refuseAdd(u.trim().slice(0, 16), [...grow.why, ...(rec ? ["losses erased"] : []), ...(fix.any ? ["over the limits"] : [])]);
        return withAt({ error: "stale", at: r.at }, r.at, rk, 409);
      }
      return withAt({ ok: true, at: r.at }, r.at, rk);
    }
    if (op === "load" && req.method === "GET") {
      const b = await handOf(env, key, acct);
      if (!b.ok) {   // once per account: the save stored before the checks existed
        const at = await acct.acctAt(), raw = await acct.acctGet(), save = raw && (await unzip(raw)), fix = save ? fixSave(save.p, b) : { hand: false, any: false }, fixed = fix.any;
        if (!fixed || (await acct.acctPutIf(await zip(save), at)).ok) await acct.handSet({ ...b, ok: true, ...(fix.hand ? { base: 0 } : {}) });
        if (fix.hand && !(save.p.inv || {})[HAND]) await board.boardUnrack(key, [HAND], save.p.equipped);
      }
      const sat = await acct.acctAt(), since = req.headers.get("x-acct-since");
      if (since && +since === sat) return new Response(null, { status: 204, headers: { ...CORS, "x-acct-at": String(sat), ...rk } });
      const d = await acct.acctGet(); if (!d) return json({ error: "no saved data yet" }, 404);
      if (/^[A-Za-z0-9_-]{4,40}$/.test(dev) && !since) await names.nameTake(dev, u.trim());
      return new Response(d, { headers: { ...CORS, "content-type": "application/octet-stream", "cache-control": "no-store", "x-acct-at": String(sat), ...rk } });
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
      const hand = await handOf(env, key, acct);
      const r = await na.acctNew(nk, data); if (!r.ok) return json({ error: "that username is taken" }, 409);
      await na.handSet(hand); await na.bkSet(await acct.bkGet());
      await acct.acctDelete(); await board.boardMove(key, nkey, nu.trim().slice(0, 16));
      await env.STORE.get(env.STORE.idFromName("__polls__")).ppMove(key, nkey, nu.trim().slice(0, 16)); return json({ ok: true });
    }
    if (op === "pw" && req.method === "POST") {
      const nk = req.headers.get("x-acct-nk") || ""; if (!/^[0-9a-f]{64}$/.test(nk)) return json({ error: "bad request" }, 400);
      await acct.acctPw(nk); return json({ ok: true });
    }
    return json({ error: "method" }, 405);
  }
  return null;
}

// "__approved__": { gate: {p, sig, at} }.  "__acct__<name>": { a: {s: salt, h: sha256(salt+key)}, f: failures, s0.. / sn: gzipped save pieces }.
// "__rate__": at most 10 new accounts per hour per network.
export class Store extends DurableObject {
  // "__pks__": Pokémon Season trades + board (pks.js)
  async pks(op, me, name, j) { return pksOp(this.ctx.storage, op, me, name, j || {}); }
  // reaction-time pool: d = {deviceId: [mean, count, last seen]}; avg = mean of the device means (max 2000 devices, oldest dropped)
  async rtGet() {
    const d = (await this.ctx.storage.get("d")) || {}, m = Object.values(d).map((x) => x[0]);
    return { avg: m.length ? m.reduce((t, x) => t + x, 0) / m.length : null, n: m.length };
  }
  async rtAdd(id, v) {
    const d = (await this.ctx.storage.get("d")) || {}, o = d[id] || [0, 0, 0];
    const w = Math.max(0, Math.min(o[1], 50 - v.length)), mean = (o[0] * w + v.reduce((t, x) => t + x, 0)) / (w + v.length), n = w + v.length;   // last ~50 presses weigh in
    d[id] = [+mean.toFixed(4), n, Date.now()];
    const ids = Object.keys(d); if (ids.length > 2000) ids.sort((a, b) => d[a][2] - d[b][2]).slice(0, ids.length - 2000).forEach((k) => delete d[k]);
    await this.ctx.storage.put("d", d);
    return { ok: true, ...(await this.rtGet()) };
  }
  // "__grants__": everything given from dev.html, "g:<id>" = {id, at, u, k, n, was, now} (tickets; n < 0 = taken) or {.., rk: [ids], rank, took: true if removed}
  async grantAdd(e) { const at = Date.now(), id = at.toString(36).padStart(9, "0") + Math.random().toString(36).slice(2, 6); await this.ctx.storage.put("g:" + id, { id, at, ...e }); return { ok: true }; }
  async grantList() { return [...(await this.ctx.storage.list({ prefix: "g:", reverse: true, limit: 500 })).values()]; }
  // "r:<id>" = {id, at, u, why: [..]}: made-up numbers the save checks refused (newest 200 kept), apart from the gifts so they can't push those out
  async refuseAdd(u, why) {
    const at = Date.now(), last = [...(await this.ctx.storage.list({ prefix: "r:", reverse: true, limit: 20 })).values()].find((x) => x.u === u);
    if (last && at - last.at < 10 * 60e3 && String(last.why) === String(why)) return;   // same thing again within 10 min: one line
    const id = at.toString(36).padStart(9, "0") + Math.random().toString(36).slice(2, 6); await this.ctx.storage.put("r:" + id, { id, at, u, why });
    const l = [...(await this.ctx.storage.list({ prefix: "r:", reverse: true, limit: 260 })).keys()].slice(200); if (l.length) await this.ctx.storage.delete(l.slice(0, 128));
  }
  async refuseList() { return [...(await this.ctx.storage.list({ prefix: "r:", reverse: true, limit: 200 })).values()]; }
  async grantUndo(id, on) {   // marks it undone (on) or puts it back (the save couldn't be changed); null = can't
    const g = await this.ctx.storage.get("g:" + id); if (!g || !g.k || !g.n || g.undoOf || !!g.undone === on) return null;
    await this.ctx.storage.put("g:" + id, { ...g, undone: on }); return g;
  }
  // "__polls__" pp = polls made by players: [{id, u: account key, by, q, ideas, opts, at, until}] (dropped 3 days after they end)
  async ppAll() { return ((await this.ctx.storage.get("pp")) || []).filter((x) => x.until > Date.now() - 3 * 864e5); }
  async ppList(me) { return (await this.ppAll()).map(({ u, ...x }) => ({ ...x, mine: !!me && u === me })); }
  async ppLive(id) { return (await this.ppAll()).some((x) => x.id === id && x.until > Date.now()); }
  async ppAdd(u, by, p) {
    const now = Date.now(), list = await this.ppAll(), clean = (t, n) => chatMask(String(t ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n));
    const q = clean(p.q, 160), ideas = !!p.ideas, L = ideas ? [] : (Array.isArray(p.opts) ? p.opts : []).map((t) => clean(t, 100)).filter(Boolean);
    const until = Math.round(+p.until || 0);
    if (!q) return { error: "Type a question first." };
    if (!ideas && L.length < 2) return { error: "Needs at least 2 options." };
    if (L.length > 8) return { error: "8 options at most." };
    if (until < now + 9 * 60e3) return { error: "Pick an end time at least 10 minutes from now." };
    if (until > now + 30.1 * 864e5) return { error: "A poll can run for 30 days at most." };
    const live = list.filter((x) => x.until > now);
    if (live.filter((x) => x.u === u).length >= 2) return { error: "You already have 2 polls running. Remove one first." };
    if (live.length >= 60) return { error: "Too many polls are running right now. Try again later." };
    const opts = L.map((t, i) => ["o" + (i + 1), t]);
    await this.ctx.storage.put("pp", [{ id: "p-" + now.toString(36) + Math.random().toString(36).slice(2, 8), u, by, q, ideas, opts, at: now, until }, ...list]);
    return { ok: true };
  }
  async ppDel(u, id, dev) {
    const list = await this.ppAll(), x = list.find((y) => y.id === id);
    if (!x) return { error: "That poll is already gone." };
    if (!dev && x.u !== u) return { error: "Only the player who made it can remove it." };
    await this.ctx.storage.put("pp", list.filter((y) => y !== x)); return { ok: true };
  }
  async ppMove(u, nu, by) { const list = await this.ppAll(); if (list.some((x) => x.u === u)) await this.ctx.storage.put("pp", list.map((x) => (x.u === u ? { ...x, u: nu, by } : x))); }
  async pollsGet() { return (await this.ctx.storage.get("polls")) || []; }
  async pollsAct(p) {
    let list = await this.pollsGet();
    const clean = (t, n) => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, n);
    if (p.act === "add") {
      const q = clean(p.q, 160), ideas = !!p.ideas, L = ideas ? [] : (Array.isArray(p.opts) ? p.opts : []).map((t) => clean(t, 100)).filter(Boolean);
      const opts = L.slice(0, 8).map((t, i) => ["o" + (i + 1), t]); if (!ideas && p.other) opts.push(["other", "Other"]);
      if (!q) return { error: "type a question" };
      if (!ideas && L.length < 2) return { error: "needs at least 2 options" };
      if (L.length > 8) return { error: "max 8 options" };
      if (list.length >= 40) return { error: "too many polls, delete an old one" };
      list = [{ id: "c-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), q, ideas, opts, on: true, at: Date.now() }, ...list];
    } else if (p.act === "set") list = list.map((x) => (x.id === p.id ? { ...x, on: !!p.on } : x));
    else if (p.act === "del") list = list.filter((x) => x.id !== p.id);
    else if (p.act === "pdel") await this.ppDel("", String(p.id || ""), true);
    else if (p.act !== "list") return { error: "bad action" };
    if (p.act !== "list" && p.act !== "pdel") await this.ctx.storage.put("polls", list);
    return { ok: true, list, players: await this.ppList("") };
  }
  async flagsGet() { return (await this.ctx.storage.get("flags")) || {}; }
  async flagsSet(f) { const cur = (await this.ctx.storage.get("flags")) || {}; const next = { ...cur, ...f }; await this.ctx.storage.put("flags", next); return { ok: true, flags: next }; }
  async approvedGet() { return (await this.ctx.storage.get("gate")) || null; }
  async approvedSet(g) { const cur = await this.ctx.storage.get("gate"); if (cur && cur.at >= g.at) return { ok: false, error: "older" }; await this.ctx.storage.put("gate", g); return { ok: true }; }

  async acctHash(salt, k) { return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(salt + k)))); }
  async acctExists() { return !!(await this.ctx.storage.get("a")); }
  async acctNew(k, buf) {
    if (await this.ctx.storage.get("a")) return { ok: false };
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    await this.ctx.storage.put("a", { s: salt, h: await this.acctHash(salt, k), at: Date.now() }); const at = await this.acctPut(buf); return { ok: true, at };
  }
  async acctAuth(k) {
    const a = await this.ctx.storage.get("a"); if (!a) return { ok: false };
    const f = (await this.ctx.storage.get("f")) || { n: 0, until: 0 };
    if (f.until > Date.now()) return { ok: false, locked: true };
    const clear = async () => { if (f.n || f.until) await this.ctx.storage.put("f", { n: 0, until: 0 }); };
    if ((await this.acctHash(a.s, k)) === a.h) { await clear(); return { ok: true }; }
    // a device still using the password from before a dev set-password: let it in during the handoff window and hand it the
    // new key (rekey) so it adopts the new password on its own instead of being logged out ("go on their day")
    if (a.prev && a.prev.exp > Date.now() && (await this.acctHash(a.prev.s, k)) === a.prev.h) { await clear(); return { ok: true, rekey: a.rk || "" }; }
    f.n++; if (f.n >= 8) { f.n = 0; f.until = Date.now() + 15 * 60e3; } await this.ctx.storage.put("f", f);
    return { ok: false, locked: f.until > Date.now() };
  }
  async acctPut(buf) {
    const old = (await this.ctx.storage.get("sn")) || 0, n = Math.ceil(buf.length / 1e5);
    for (let i = 0; i < n; i++) await this.ctx.storage.put("s" + i, buf.slice(i * 1e5, (i + 1) * 1e5));
    for (let i = n; i < old; i++) await this.ctx.storage.delete("s" + i);
    // strictly increasing save time (two saves in the same millisecond still get different versions)
    const at = Math.max(Date.now(), ((await this.ctx.storage.get("sat")) || 0) + 1);
    await this.ctx.storage.put("sn", n); await this.ctx.storage.put("sat", at);
    return at;
  }
  async handGet() { return (await this.ctx.storage.get("bh")) || null; }   // Bare Hand allowance (hand.js)
  async bkGet() { return (await this.ctx.storage.get("bk")) || {}; }   // what this account may still gain right now (growth.js); apart from "bh" so a save never overwrites a gift
  async bkSet(b) { await this.ctx.storage.put("bk", b); }
  async handSet(b) { await this.ctx.storage.put("bh", b); }
  async acctAt() { return (await this.ctx.storage.get("sat")) || 0; }
  // save only if nobody saved since `base` (null = old client without versioning: always save)
  async acctPutIf(buf, base) {
    const sat = (await this.ctx.storage.get("sat")) || 0;
    if (base != null && base !== sat) return { ok: false, at: sat };
    return { ok: true, at: await this.acctPut(buf) };
  }

  // "__board__": one public stats card per account under "b:<key>" ({n, w, m, ..., t}); at most 3000 (the oldest drop off)
  async boardPut(key, e) {
    await this.ctx.storage.put("b:" + key, { ...e, t: Date.now() });
    const n = ((await this.ctx.storage.get("bn")) || 0) + 1;
    if (n % 50 === 0) {   // now and then: trim the oldest cards past 3000
      const all = [...(await this.ctx.storage.list({ prefix: "b:" }))];
      if (all.length > 3000) for (const [k] of all.sort((x, y) => x[1].t - y[1].t).slice(0, all.length - 3000)) await this.ctx.storage.delete(k);
    }
    await this.ctx.storage.put("bn", n);
  }
  // rackets were taken away: the card must not keep showing one of them
  async boardUnrack(key, ids, eq) {
    const e = await this.ctx.storage.get("b:" + key);
    if (e && ids.includes(e.rk)) await this.ctx.storage.put("b:" + key, { ...e, rk: eq || "practice", rr: 0 });
  }
  async boardMove(from, to, name) {
    const e = await this.ctx.storage.get("b:" + from);
    if (e) { await this.ctx.storage.put("b:" + to, { ...e, n: name, t: Date.now() }); await this.ctx.storage.delete("b:" + from); }
  }
  // "__clips__": match replays. "c:<id>" = info, "cd:<id>:<i>" = the gzipped recording in 100 kB pieces
  // "__trades__": "t:<id>" = one trade offer
  async tradeList(u) {
    const week = Date.now() - 7 * 864e5, lc = u.toLowerCase();
    const all = [...(await this.ctx.storage.list({ prefix: "t:" })).values()];
    for (const t of all) if (t.at < Date.now() - 30 * 864e5) await this.ctx.storage.delete("t:" + t.id);   // tidy very old ones
    return all.filter((t) => (t.from.toLowerCase() === lc || t.to.toLowerCase() === lc) && (t.st === "open" || t.st === "accepted" || t.st === "declined" || t.st === "cancelled" || t.at > week))
      .map(({ fk, ...t }) => t).sort((a, b) => b.at - a.at);
  }
  async tradeNew(j, meName) {
    const ids = (a) => (Array.isArray(a) ? a.slice(0, 8).map((x) => String(x).replace(/[^a-z0-9_-]/gi, "").slice(0, 24)).filter(Boolean) : []);
    const side = (o) => ({ rk: ids(o?.rk), sk: ids(o?.sk) });
    const from = String(meName || "").slice(0, 24), to = String(j.to || "").slice(0, 24), fk = String(j.fk || "").slice(0, 80);
    if (!from || !to || !fk || from.toLowerCase() === to.toLowerCase()) return { ok: false, error: "Pick another player to trade with." };
    const give = side(j.give), want = side(j.want);
    if (!give.rk.length && !give.sk.length) return { ok: false, error: "Offer at least one item." };
    const mine = [...(await this.ctx.storage.list({ prefix: "t:" })).values()].filter((t) => t.from === from && t.st === "open").length;
    if (mine >= 10) return { ok: false, error: "You have 10 open offers: cancel one first." };
    const t = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), from, to, fk, give, want, st: "open", at: Date.now() };
    await this.ctx.storage.put("t:" + t.id, t);
    return { ok: true, id: t.id };
  }
  async tradeAct(id, j, meName) {
    const t = await this.ctx.storage.get("t:" + id); if (!t) return { ok: false, error: "That offer is gone." };
    const me = String(meName || "").toLowerCase(), act = j.act, sender = me === t.from.toLowerCase();
    if ((act === "accept" || act === "decline") && t.st === "open" && me === t.to.toLowerCase()) t.st = act === "accept" ? "accepted" : "declined";
    else if (act === "cancel" && t.st === "open" && sender) t.st = "cancelled";
    else if (act === "collect" && sender && ["accepted", "declined", "cancelled"].includes(t.st)) { t.got = t.st; t.st = "done"; }
    else return { ok: false, error: t.st === "open" || (act === "collect" && !sender) ? "Not allowed." : "That offer was already " + (t.st === "done" ? "finished" : t.st) + "." };
    t.at2 = Date.now(); await this.ctx.storage.put("t:" + id, t);
    const { fk, ...out } = t; return { ok: true, trade: out };
  }
  async clipList() { return [...(await this.ctx.storage.list({ prefix: "c:" })).values()].sort((a, b) => b.at - a.at); }
  async clipPut(meta, buf) {
    const mine = (await this.clipList()).filter((c) => c.o === meta.o).length;
    if (mine >= 30) return { ok: false, error: "You have 30 saved clips: delete one first (Clips → My clips)." };
    const n = Math.ceil(buf.length / 1e5);
    for (let i = 0; i < n; i++) await this.ctx.storage.put(`cd:${meta.id}:${i}`, buf.slice(i * 1e5, (i + 1) * 1e5));
    await this.ctx.storage.put("c:" + meta.id, { ...meta, n, size: buf.length });
    return { ok: true, id: meta.id };
  }
  async clipGet(id) {
    const m = await this.ctx.storage.get("c:" + id); if (!m) return null;
    const parts = []; for (let i = 0; i < m.n; i++) parts.push(await this.ctx.storage.get(`cd:${id}:${i}`));
    return cat(parts);
  }
  async clipSet(id, o, act, dev, ak) {
    const m = await this.ctx.storage.get("c:" + id); if (!m) return { ok: false, error: "That clip is gone." };
    if (!dev && m.o !== o && !clipAcctMine(m, ak)) return { ok: false, error: "That clip isn't yours." };
    if (act === "del") { for (let i = 0; i < m.n; i++) await this.ctx.storage.delete(`cd:${id}:${i}`); await this.ctx.storage.delete("c:" + id); return { ok: true }; }
    m.posted = act === "post"; if (m.posted) m.pAt = Date.now(); await this.ctx.storage.put("c:" + id, m);   // pAt: the title screen's "new clip" dot
    return { ok: true, posted: m.posted };
  }
  async boardList() { return [...(await this.ctx.storage.list({ prefix: "b:" })).values()]; }

  // "__bimg__" / "__bmodel__": the blocked-page image / the custom Ironclad model in 100 kB pieces
  async bimgGet() {
    const m = await this.ctx.storage.get("im"); if (!m || !m.n) return null;
    const parts = []; for (let i = 0; i < m.n; i++) parts.push(await this.ctx.storage.get("i" + i));
    return { data: cat(parts), ct: m.ct };
  }
  // boss model index (kept in "__bmodel__"): id -> upload time
  async bmodelIndex() {
    const idx = (await this.ctx.storage.get("idx")) || {};
    if (!("ironclad" in idx)) { const m = await this.bimgMeta(); if (m) idx.ironclad = m.at; }
    return idx;
  }
  async bmodelMark(id, at) {
    const idx = (await this.ctx.storage.get("idx")) || {};
    if (at) idx[id] = at; else delete idx[id];
    await this.ctx.storage.put("idx", idx);
  }
  async bimgMeta() { const m = await this.ctx.storage.get("im"); return m && m.n ? { at: m.at, size: m.size || 0 } : null; }
  async bimgSet(at, buf, ct) {
    const m = (await this.ctx.storage.get("im")) || { n: 0, at: 0 };
    if (at <= m.at) return { ok: false, error: "older" };
    const n = buf ? Math.ceil(buf.length / 1e5) : 0;
    for (let i = 0; i < n; i++) await this.ctx.storage.put("i" + i, buf.slice(i * 1e5, (i + 1) * 1e5));
    for (let i = n; i < m.n; i++) await this.ctx.storage.delete("i" + i);
    await this.ctx.storage.put("im", { n, at, ct, size: buf ? buf.length : 0 });
    return { ok: true };
  }
  async acctGet() {
    const n = await this.ctx.storage.get("sn"); if (!n) return null;
    const parts = []; for (let i = 0; i < n; i++) parts.push(await this.ctx.storage.get("s" + i));
    return cat(parts);
  }
  async acctPw(k) {
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    // a normal password change (the user knows the old one) clears any pending dev handoff
    const a = await this.ctx.storage.get("a"); await this.ctx.storage.put("a", { ...a, s: salt, h: await this.acctHash(salt, k), prev: null, rk: null });
  }
  // developer set-password: rotate to the new key but keep the account's current password valid for 14 days so devices that
  // are already signed in migrate to the new key on their next sync (x-acct-rk) instead of being logged out
  async acctDevSet(k) {
    const a = await this.ctx.storage.get("a"); if (!a) return;
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    const prev = a.prev && a.prev.exp > Date.now() ? a.prev : { s: a.s, h: a.h, exp: Date.now() + 14 * 864e5 };
    await this.ctx.storage.put("a", { ...a, s: salt, h: await this.acctHash(salt, k), prev, rk: k });
  }
  // "__pws__": the plaintext passwords the developer set on dev.html, one per account under "p:<key>" = {key, u, pw, at}
  async pwPut(key, u, pw) { await this.ctx.storage.put("p:" + key, { key, u, pw, at: Date.now() }); return { ok: true }; }
  async pwList() { return [...(await this.ctx.storage.list({ prefix: "p:" })).values()].sort((a, b) => b.at - a.at); }
  async pwDel(key) { await this.ctx.storage.delete("p:" + String(key || "").slice(0, 16)); return { ok: true }; }
  async acctDelete() { await this.ctx.storage.deleteAll(); }
  async clipRate(ip) {   // at most 20 clip uploads per hour per network (stops owner-id spoofing from flooding storage)
    const hour = Math.floor(Date.now() / 36e5), r = (await this.ctx.storage.get("cr")) || {};
    for (const k in r) if (!k.startsWith(hour + ":")) delete r[k];
    const k = hour + ":" + ip; if ((r[k] || 0) >= 20) return false; r[k] = (r[k] || 0) + 1; await this.ctx.storage.put("cr", r); return true;
  }
  async rate(ip) {
    const hour = Math.floor(Date.now() / 36e5), r = (await this.ctx.storage.get("r")) || {};
    for (const k in r) if (!k.startsWith(hour + ":")) delete r[k];
    const k = hour + ":" + ip; if ((r[k] || 0) >= 10) return false; r[k] = (r[k] || 0) + 1; await this.ctx.storage.put("r", r); return true;
  }
}
