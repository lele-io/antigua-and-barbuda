// Pokémon Season (pokeseason.html / pokemon.html): live trades + leaderboards. Everything lives in ONE Durable Object
// ("__pks__", class Store, method `pks`), so every trade step runs one at a time = atomic.
// Saves stay in the browser (owner's pick), so the relay holds the ESCROW: a side's Pokémon leave its save when it confirms
// and wait here. Both confirmed = each side is owed the other's; cancelled / timed out = each side is owed its own back.
// Owed Pokémon are handed out by `collect` and stay owed until the client says it saved them (`ack`), so a tab closed at any
// moment never loses or duplicates a Pokémon. A confirm carries the save's id (`dev`): only that save may collect / ack that
// side afterwards (the same account open on another browser has another save; it must not take the Pokémon).
//   GET  /pks/board                         -> {list: [{n, c, e, b, d, t}]}   (c catches, e Poké Dollars earned, b rarest {species,size,variant}, d Pokédex)
//   POST /pks/board  {c, e, b, d}           (signed in) -> {ok}
//   GET  /pks/trades                        (signed in) -> {trades}  my live trades + finished ones that still owe me Pokémon
//   POST /pks/trades {to}                   (signed in) -> {trade}   invite a trainer (they must be on the board)
//   POST /pks/trades/<id> {act, mons?}      (signed in) act = accept | decline | offer | confirm | cancel | collect | ack
//                                           -> {trade} (+ items on collect)
// Signed in = x-acct-u + x-acct-k of a Rally Riot account (same check as /trades).

const MAX_OFFER = 6;
const IDLE_MS = 10 * 60e3;          // an invite / open trade nobody touched for this long is cancelled (escrow goes back)
const KEEP_MS = 30 * 864e5;         // finished trades are deleted after this even if something is still owed (safety net)
const BOARD_MAX = 3000;

const norm = (u) => String(u || "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 16);
const ID = /^[a-z0-9_-]{1,24}$/, WORD = /^[a-z]{1,12}$/;
function cleanMon(m) {
  if (!m || typeof m !== "object") return null;
  const species = String(m.species || ""), size = String(m.size || ""), variant = m.variant == null ? null : String(m.variant);
  if (!ID.test(species) || !WORD.test(size) || (variant !== null && !WORD.test(variant))) return null;
  const uid = Math.floor(Number(m.uid)); if (!Number.isFinite(uid) || uid < 0 || uid > 1e12) return null;
  return { uid, species, size, variant };
}
function cleanMons(a) {
  if (!Array.isArray(a) || a.length > MAX_OFFER) return null;
  const out = a.map(cleanMon); if (out.some((m) => !m)) return null;
  if (new Set(out.map((m) => m.uid)).size !== out.length) return null;
  return out;
}
const num = (v, max) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : 0; };

// ---- inside the Durable Object (storage = this.ctx.storage)
const sideOf = (t, me) => (t.a.k === me ? "a" : t.b.k === me ? "b" : null);
const other = (s) => (s === "a" ? "b" : "a");
// done = swap, off = everyone gets their own back. Both sides stay listed (owe = [] at least) until they ack, so each browser
// learns how it ended and can settle its escrow (a gift's giver learns its Pokémon are gone).
function finish(t, st) {
  t.st = st; t.end = Date.now();
  t.owe = st === "done" ? { a: t.dep.b || [], b: t.dep.a || [] } : { a: t.dep.a || [], b: t.dep.b || [] };
}
const live = (t) => t.st === "invite" || t.st === "open";
async function expire(st, t) {
  if (live(t) && Date.now() - t.at > IDLE_MS) { finish(t, "off"); t.why = "timed out"; await st.put("t:" + t.id, t); }
  return t;
}
async function tidy(st, t) {   // nothing left owed -> forget it
  if (!live(t) && ((t.owe.a == null && t.owe.b == null) || Date.now() - t.end > KEEP_MS)) { await st.delete("t:" + t.id); return true; }
  return false;
}
const view = (t, me) => { const s = sideOf(t, me); const { dev, ...o } = t; return { ...o, me: s, dv: dev?.[s] || null }; };
const DEV = /^[A-Za-z0-9_-]{6,40}$/;

export async function pksOp(st, op, me, name, j) {
  if (op === "boardGet") return [...(await st.list({ prefix: "b:" })).values()];
  if (op === "boardPut") {
    // one card per ACCOUNT, but each browser has its own save: keep the best of every field (an empty second browser can't wipe it).
    // br = the client's rarity score of b (tier, then size, then variant) so the relay can keep the rarer find.
    const b = j.b ? cleanMon({ ...j.b, uid: 0 }) : null, br = b ? num(j.br, 1e9) : -1, old = (await st.get("b:" + me)) || {};
    const keepOld = old.b && (old.br ?? -1) >= br;
    await st.put("b:" + me, { n: name, c: Math.max(old.c || 0, Math.floor(num(j.c, 1e12))), e: Math.max(old.e || 0, num(j.e, 1e300)), d: Math.max(old.d || 0, Math.floor(num(j.d, 999))),
      b: keepOld ? old.b : b && { species: b.species, size: b.size, variant: b.variant }, br: keepOld ? old.br : br, t: Date.now() });
    const n = ((await st.get("bn")) || 0) + 1; await st.put("bn", n);
    if (n % 50 === 0) {
      const all = [...(await st.list({ prefix: "b:" }))];
      if (all.length > BOARD_MAX) for (const [k] of all.sort((x, y) => x[1].t - y[1].t).slice(0, all.length - BOARD_MAX)) await st.delete(k);
    }
    return { ok: true };
  }
  if (op === "list") {
    const out = [];
    for (const t0 of (await st.list({ prefix: "t:" })).values()) {
      const t = await expire(st, t0); if (await tidy(st, t)) continue;
      const s = sideOf(t, me); if (!s) continue;
      if (live(t) || t.owe[s] != null) out.push(view(t, me));
    }
    return { ok: true, trades: out.sort((x, y) => y.at - x.at) };
  }
  if (op === "new") {
    const to = norm(j.to);
    if (!to || to === me) return { ok: false, error: "Pick another trainer." };
    const them = await st.get("b:" + to); if (!them) return { ok: false, error: "That trainer hasn't played Pokémon Season yet." };
    for (const t0 of (await st.list({ prefix: "t:" })).values()) {
      const t = await expire(st, t0);
      if (live(t) && sideOf(t, me)) return { ok: false, error: "Finish or cancel your current trade first." };
      if (live(t) && sideOf(t, to) && t.st === "open") return { ok: false, error: them.n + " is already trading with someone." };
    }
    const t = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), a: { k: me, n: name }, b: { k: to, n: them.n }, st: "invite",
      offer: { a: [], b: [] }, conf: { a: false, b: false }, dep: { a: null, b: null }, owe: { a: null, b: null }, rev: 0, at: Date.now() };
    await st.put("t:" + t.id, t);
    return { ok: true, trade: view(t, me) };
  }
  // one trade
  const t0 = await st.get("t:" + String(j.id || "")); if (!t0) return { ok: false, error: "That trade is gone." };
  const t = await expire(st, t0), s = sideOf(t, me);
  if (!s) return { ok: false, error: "Not your trade." };
  const act = j.act, save = async () => { t.rev++; t.at = Date.now(); await st.put("t:" + t.id, t); return { ok: true, trade: view(t, me) }; };
  if (act === "accept") { if (t.st !== "invite" || s !== "b") return { ok: false, error: "That invite is no longer open." }; t.st = "open"; return save(); }
  if (act === "decline" || act === "cancel") {
    if (!live(t)) return { ok: false, error: "That trade already ended.", trade: view(t, me) };
    finish(t, "off"); t.why = (act === "decline" ? "declined by " : "cancelled by ") + t[s].n; return save();
  }
  if (act === "offer") {
    if (t.st !== "open") return { ok: false, error: "The trade isn't open." };
    if (t.conf.a || t.conf.b) return { ok: false, error: "Offers are locked: someone already confirmed." };
    const mons = cleanMons(j.mons); if (!mons) return { ok: false, error: "Offer up to " + MAX_OFFER + " Pokémon." };
    t.offer[s] = mons; return save();
  }
  if (act === "confirm") {
    if (t.st !== "open") return { ok: false, error: "The trade isn't open.", trade: view(t, me) };
    if (t.conf[s]) return { ok: true, trade: view(t, me) };   // repeated confirm (lost answer): already deposited
    if (!t.offer.a.length && !t.offer.b.length) return { ok: false, error: "Nobody is offering anything yet." };
    // the client must send exactly what it offers (it already took those Pokémon out of its save)
    const mons = cleanMons(j.mons), key = (a) => a.map((m) => m.uid).sort((x, y) => x - y).join(",");
    if (!mons || key(mons) !== key(t.offer[s])) return { ok: false, error: "Your offer changed: look again before confirming." };
    if (!DEV.test(String(j.dev || ""))) return { ok: false, error: "bad save id" };
    t.conf[s] = true; t.dep[s] = t.offer[s]; (t.dev ||= {})[s] = j.dev;
    if (t.conf[other(s)]) finish(t, "done");
    return save();
  }
  if ((act === "collect" || act === "ack") && t.dev?.[s] && t.dev[s] !== j.dev) return { ok: false, error: "Another browser made this deposit." };
  if (act === "collect") return { ok: true, trade: view(t, me), items: live(t) ? [] : t.owe[s] || [] };
  if (act === "ack") {
    if (!live(t) && t.owe[s] != null) { t.owe[s] = null; await st.put("t:" + t.id, t); }
    if (await tidy(st, t)) return { ok: true, trade: null };
    return { ok: true, trade: view(t, me) };
  }
  return { ok: false, error: "bad act" };
}

// ---- the Worker side
export async function pksRoute(req, env, url, parts, json, CORS) {
  if (parts[0] !== "pks") return null;
  const b = env.STORE.get(env.STORE.idFromName("__pks__"));
  const nostore = (o) => new Response(JSON.stringify(o), { headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });
  if (parts[1] === "board" && req.method === "GET") return nostore({ list: await b.pks("boardGet") });
  // everything else needs the account
  let au = ""; try { au = decodeURIComponent(req.headers.get("x-acct-u") || ""); } catch (e) {}
  const me = norm(au), k = req.headers.get("x-acct-k") || "";
  if (me.length < 2 || !/^[0-9a-f]{64}$/.test(k)) return json({ error: "sign in first" }, 401);
  const who = await env.STORE.get(env.STORE.idFromName("__acct__" + me)).acctAuth(k);
  if (!who.ok) return json({ error: who.locked ? "too many tries, wait 15 minutes" : "sign in first" }, who.locked ? 429 : 401);
  const name = au.trim().slice(0, 16);
  if (parts[1] === "trades" && req.method === "GET") return nostore(await b.pks("list", me, name, {}));
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let j; try { j = await req.json(); } catch (e) { return json({ error: "bad json" }, 400); }
  if (!j || typeof j !== "object") return json({ error: "bad json" }, 400);
  if (parts[1] === "board") return json(await b.pks("boardPut", me, name, j));
  if (parts[1] === "trades" && !parts[2]) return json(await b.pks("new", me, name, j));
  if (parts[1] === "trades") return json(await b.pks("one", me, name, { ...j, id: String(parts[2]).slice(0, 40) }));
  return json({ error: "not found" }, 404);
}
