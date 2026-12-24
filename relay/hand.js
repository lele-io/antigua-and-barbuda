// Bare Hand check. Saves are made in the player's browser, so anyone could type themselves a Bare Hand of any rank in the console
// (2026-12-23: an R100020). The relay keeps what each account may have and takes the rest off every save that comes in.
// Allowance (Store "bh" per account): {rank: highest rank given on dev.html (-1 = never given), base: copies allowed without a gift
// (luck, trades), spins: tickets given on dev.html, ok: the save stored before this check existed was looked at}.
// Fusing turns a copy into a rank, so copies + rank only grows by pulling, trading or a gift.
export const HAND = "barehand", HAND_TOP = 99, HAND_BASE = 2;   // HAND_TOP = R100, the highest rank dev.html can give
const count = (v) => { const n = Number(v); return n > 0 ? Math.ceil(n) : 0; };
export const nameKey = (u) => String(u || "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 16);

export function handLimit(b) {
  const m = (b.spins || 0) / 1e9;   // expected pulls from the given tickets (1 in 1,000,000,000), plus very good luck
  return (b.rank >= 0 ? b.rank + 1 : 0) + b.base + Math.floor(m + 4 * Math.sqrt(m));
}
// first look at an account: what the dev page's log says it was given
export function handFromLog(list, key) {
  const b = { rank: -1, base: HAND_BASE, spins: 0, tix: 0, scr: 0, r: {}, v: 2 };
  for (const x of list) {
    if (nameKey(x.u) !== key || x.undone || x.undoOf) continue;
    if (Array.isArray(x.rk)) for (const id of x.rk) {   // newest first: what happened last to a racket decides
      if (!Object.hasOwn(ODDS, id)) continue;
      const o = b.r[id] || (b.r[id] = { rank: -1, base: RARE_BASE, from: 0 });
      if (o.done) continue;
      if (x.took) { o.done = true; if (o.rank < 0) o.base = 0; } else o.rank = Math.max(o.rank, Math.min(4, x.rank || 0));
    }
    if (x.took) continue;
    if (x.n > 0 && x.k === "scrolls") b.scr += x.n;
    if (Array.isArray(x.rk) && x.rk.includes(HAND) && x.rank <= HAND_TOP) b.rank = Math.max(b.rank, x.rank || 0);
    if (x.n > 0 && ["spins", "dspins", "lucky"].includes(x.k)) { const n = x.n * (x.k === "lucky" ? 5 : 1); b.spins += n; b.tix += n; }
  }
  return b;
}
export function dropRackets(p, ids) {
  p.inv = p.inv || {}; p.ranks = p.ranks || {};
  for (const id of ids) { delete p.inv[id]; delete p.ranks[id]; }
  if (!Object.keys(p.inv).some((k) => p.inv[k] > 0)) p.inv.practice = 1;
  if (!(p.inv[p.equipped] > 0)) p.equipped = Object.keys(p.inv).find((k) => p.inv[k] > 0);
}
// true = the save held more than allowed and was put back to what was given (or to none)
export function fixHand(p, b) {
  if (count(p.inv?.[HAND]) + count(p.ranks?.[HAND]) <= handLimit(b)) return false;
  if (b.rank >= 0) { p.inv = { ...p.inv, [HAND]: 1 }; p.ranks = { ...p.ranks, [HAND]: b.rank }; } else dropRackets(p, [HAND]);
  return true;
}
// the leaderboard card is sent apart from the save: it can't claim more than the save holds
export function handPub(pub, p) {
  if (!pub) return pub;
  // every number on the card comes from the checked save, not from what the browser wrote on the card
  const s = p.stats || {}, m = count(s.matches);
  pub = { ...pub, m, w: Math.min(m, count(s.wins)), sm: count(s.smashes), br: count(s.best), wl: count(s.wallBest), bw: count(s.bossWins), nw: count(s.nightmareWins), pf: count(s.perfects), sw: count(s.swerves),
    c: Math.min(pub.c || 0, Object.keys(p.inv || {}).filter((k) => count(p.inv[k])).length), pt: Math.min(pub.pt || 0, Math.floor(count(p.pass?.xp) / 300)) };
  for (let i = 0; i < 9; i++) for (const [k, f] of [["rl", "lap"], ["rs", "rally"]]) { const v = Math.round((Number(p.races?.[i + ":1"]?.[f]) || 0) * 1000); if (v > 0) pub[k + i] = v; else delete pub[k + i]; }
  if (pub.rk !== HAND) return { ...pub, rr: Math.min(4, pub.rr || 0) };
  return count(p.inv?.[HAND]) ? { ...pub, rr: Math.min(pub.rr || 0, count(p.ranks?.[HAND])) } : { ...pub, rk: p.equipped === HAND ? "practice" : p.equipped, rr: 0 };
}

// ---- the rest of the save (2026-12-24: a player typed themself ~10 trillion Spins, pulled 72,727,498 Event Horizons and chat announced it).
// Same allowance record: tix / scr = Spins / Technique Scrolls given on dev.html, r[id] = {rank given (-1 = none), base, from: spins that no longer count}.
// The limits sit far above what play can earn (a 50 min Wall run with Penny Pincher buys ~260,000 Spins), so only made-up numbers hit them.
export const ODDS = { horizon: 137500, cupidium: 1562500 }, RARE_BASE = 5;   // RARE_BASE: one R5 (gifts from before the log, trades)
const EARN_SPINS = 1e6, EARN_YEN = 3e8;
const lucky = (m) => Math.floor(m + 4 * Math.sqrt(m));   // expected pulls plus very good luck
const ticketLimit = (b) => EARN_SPINS + 2 * (b.tix || 0);   // x2: duplicates pay Yen, which buys more Spins
export const rareOf = (b, id) => b.r?.[id] || { rank: -1, base: RARE_BASE, from: 0 };

// the allowance, made from the dev page's log the first time (or when it predates the checks below)
export async function handOf(env, key, acct) {
  let b = await acct.handGet();
  if (!b || b.v !== 2) {
    const n = handFromLog(await env.STORE.get(env.STORE.idFromName("__grants__")).grantList(), key);
    b = b ? { ...b, tix: n.tix, scr: n.scr, r: n.r, v: 2, ok: false } : n;
    await acct.handSet(b);
  }
  return b;
}
// how many of racket `id` one summon can bring (chat announcements)
export const pullLimit = (b, id) => Math.max(1, lucky(ticketLimit(b) / (ODDS[id] || 1e9)));

// losses never go down (2026-12-24: a player typed themself a 100% win rate): old = the save stored before this one
export function fixRecord(p, old) {
  const lost = (s) => Math.max(0, count(s?.matches) - count(s?.wins)), was = lost(old?.stats);
  if (lost(p.stats) >= was) return false;
  p.stats = { ...p.stats, matches: count(p.stats?.wins) + was }; return true;
}
// puts made-up numbers back in range -> { hand: the Bare Hand was fixed, any: something was }
export function fixSave(p, b) {
  let any = false;
  const used = count(p.spinCount), held = count(p.spins) + count(p.dspins) + 5 * count(p.lucky);
  if (used + held > ticketLimit(b)) {
    any = true; p.spins = 0; p.dspins = 0; p.lucky = 0; p.spinCount = Math.min(used, b.tix || 0);
    for (const id of Object.keys(p.inv || {})) if (id !== HAND && !Object.hasOwn(ODDS, id)) p.inv[id] = Math.min(count(p.inv[id]), 100);
  }
  if (count(p.yen) > EARN_YEN + 160 * (b.tix || 0)) { any = true; p.yen = 100000; }
  if (count(p.scrolls) > EARN_SPINS + (b.scr || 0) + (b.tix || 0)) { any = true; p.scrolls = 0; }
  for (const [id, odds] of Object.entries(ODDS)) {
    const o = rareOf(b, id), have = count(p.inv?.[id]), rank = count(p.ranks?.[id]);
    const max = (o.rank >= 0 ? o.rank + 1 : 0) + o.base + lucky(Math.max(0, count(p.spinCount) - (o.from || 0)) / odds);
    if (have + rank <= max && rank <= 4) continue;
    any = true;
    if (!max) { dropRackets(p, [id]); continue; }
    const r = Math.min(rank, 4, max - 1);
    p.ranks = { ...p.ranks, [id]: r }; p.inv = { ...p.inv, [id]: Math.min(have, max - r) };
  }
  const hand = fixHand(p, b);
  return { hand, any: any || hand };
}
