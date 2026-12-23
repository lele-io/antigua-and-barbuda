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
  const b = { rank: -1, base: HAND_BASE, spins: 0 };
  for (const x of list) {
    if (nameKey(x.u) !== key || x.undone || x.undoOf || x.took) continue;
    if (Array.isArray(x.rk) && x.rk.includes(HAND) && x.rank <= HAND_TOP) b.rank = Math.max(b.rank, x.rank || 0);
    if (x.n > 0 && ["spins", "dspins", "lucky"].includes(x.k)) b.spins += x.n * (x.k === "lucky" ? 5 : 1);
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
  if (pub.rk !== HAND) return { ...pub, rr: Math.min(4, pub.rr || 0) };
  return count(p.inv?.[HAND]) ? { ...pub, rr: Math.min(pub.rr || 0, count(p.ranks?.[HAND])) } : { ...pub, rk: p.equipped === HAND ? "practice" : p.equipped, rr: 0 };
}
