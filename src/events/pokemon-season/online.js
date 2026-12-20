// Pokémon Season online: leaderboard + live trades through the relay (relay/pks.js). No DOM here; page.js draws.
// Signed in = the Rally Riot account on this browser (localStorage rallyriot.acct, same headers as src/trade.js).
import { RELAY_URL } from "../../net.js";

const acct = () => { try { return JSON.parse(localStorage.getItem("rallyriot.acct") || "null"); } catch (e) { return null; } };
export const signedIn = () => !!acct()?.u;
export const myAcct = () => acct()?.u || "";
const norm = (u) => String(u || "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 16);
export const meKey = () => norm(myAcct());

async function call(path, body) {
  const a = acct(), headers = { "content-type": "application/json", ...(a ? { "x-acct-u": encodeURIComponent(a.u), "x-acct-k": a.k } : {}) };
  const r = await fetch(RELAY_URL + path, body === undefined ? { headers, cache: "no-store" } : { method: "POST", headers, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
  return j;
}
export const getBoard = () => call("/pks/board").then((j) => j.list || []);
export const putBoard = (card) => call("/pks/board", card);
export const listTrades = () => call("/pks/trades").then((j) => j.trades || []);
export const newTrade = (to) => call("/pks/trades", { to });
// dev = this save's id (S.dev): a deposit can only be collected back into the save it left
export const tradeAct = (id, act, mons, dev) => call("/pks/trades/" + encodeURIComponent(id), { act, ...(mons ? { mons } : {}), ...(dev ? { dev } : {}) });
