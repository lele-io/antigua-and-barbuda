// Pokémon Season online trades: relay escrow (relay/pks.js pksOp on an in-memory store) + the browser's settling
// (logic.js takeMons / receiveMons, the same steps page.js tradeSync does). node --test tools/pks-trade-test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { pksOp } from "../relay/pks.js";
import * as L from "../src/events/pokemon-season/logic.js";

class Mem {   // the bits of Durable Object storage pksOp uses
  constructor() { this.m = new Map(); }
  async get(k) { return structuredClone(this.m.get(k)); }
  async put(k, v) { this.m.set(k, structuredClone(v)); }
  async delete(k) { this.m.delete(k); }
  async list({ prefix }) { return new Map([...this.m].filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k, structuredClone(v)])); }
}
const save = (n) => { const S = L.freshState(0); for (let i = 0; i < n; i++) L.addMon(S, { species: ["pidgey", "rattata", "caterpie"][i % 3] || "pidgey", size: "normal", variant: null }, 0); return S; };
const species = (S) => S.mons.map((m) => m.species).sort().join(",");
// a player: save + the page.js settling loop, talking to the relay
function player(st, key) {
  const P = { S: save(3), key, done: [], dev: "save-" + key };
  P.S.escrow = null;
  P.op = (op, j) => pksOp(st, op, key, key, j || {});
  P.sync = async () => {
    const { trades } = await P.op("list");
    for (const t of trades) {
      if (t.st === "invite" || t.st === "open" || t.owe[t.me] == null || (t.dv && t.dv !== P.dev)) continue;
      if (!P.done.includes(t.id)) {
        const r = await P.op("one", { id: t.id, act: "collect", dev: P.dev });
        if (P.S.escrow?.id === t.id && !t.dep[t.me]) L.receiveMons(P.S, P.S.escrow.mons, false);
        L.receiveMons(P.S, r.items, t.st === "done");
        if (P.S.escrow?.id === t.id) P.S.escrow = null;
        P.done.push(t.id);
      }
      await P.op("one", { id: t.id, act: "ack", dev: P.dev });
    }
    if (P.S.escrow) { const t = trades.find((x) => x.id === P.S.escrow.id); if (!t || ((t.st === "invite" || t.st === "open") && !t.dep[t.me])) { L.receiveMons(P.S, P.S.escrow.mons, false); P.S.escrow = null; } }
    return trades;
  };
  P.offer = (id, uids) => P.op("one", { id, act: "offer", mons: P.S.mons.filter((m) => uids.includes(m.uid)) });
  P.confirm = async (id, uids, { lose } = {}) => {   // lose = the request never reaches the relay
    const mons = L.takeMons(P.S, uids); P.S.escrow = { id, mons };
    if (lose) return null;
    const r = await P.op("one", { id, act: "confirm", mons, dev: P.dev });
    if (!r.ok) { L.receiveMons(P.S, mons, false); P.S.escrow = null; }
    return r;
  };
  return P;
}
async function pair() {
  const st = new Mem(), A = player(st, "ash"), B = player(st, "misty");
  await A.op("boardPut", { c: 3, e: 0, d: 3 }); await B.op("boardPut", { c: 3, e: 0, d: 3 });
  const { trade } = await A.op("new", { to: "misty" });
  assert.ok((await B.op("one", { id: trade.id, act: "accept" })).ok);
  return { st, A, B, id: trade.id };
}

test("both confirm: the Pokémon swap, nothing is copied", async () => {
  const { A, B, id } = await pair();
  await A.offer(id, [1]); await B.offer(id, [2, 3]);
  await A.confirm(id, [1]);
  assert.equal(A.S.mons.length, 2, "confirmed Pokémon left the save");
  assert.ok((await B.confirm(id, [2, 3])).ok);
  await A.sync(); await B.sync(); await A.sync(); await B.sync();
  assert.equal(A.S.mons.length + B.S.mons.length, 6);
  assert.deepEqual(species(A.S), "caterpie,caterpie,rattata,rattata"); assert.deepEqual(species(B.S), "pidgey,pidgey");
  assert.equal(A.S.catches, 3, "traded Pokémon are not catches");
  assert.equal(A.S.escrow, null); assert.equal(B.S.escrow, null);
  assert.equal((await A.op("list")).trades.length, 0, "finished trade is gone after both acks");
});

test("cancel after one side confirmed: its Pokémon come back, the other side's never moved", async () => {
  const { A, B, id } = await pair();
  await A.offer(id, [1]); await B.offer(id, [2]);
  await A.confirm(id, [1]);
  assert.equal((await A.offer(id, [1, 2])).ok, false, "offers lock once someone confirmed");
  await B.op("one", { id, act: "cancel" });
  await A.sync(); await B.sync();
  assert.equal(A.S.mons.length, 3); assert.equal(B.S.mons.length, 3);
  assert.equal(species(A.S), "caterpie,pidgey,rattata");
});

test("a confirm that never reached the relay is given back, never lost or doubled", async () => {
  const { A, B, id } = await pair();
  await A.offer(id, [1]); await B.offer(id, [2]);
  await A.confirm(id, [1], { lose: true });
  assert.equal(A.S.mons.length, 2);
  await A.sync();   // relay: still open, no deposit from A -> back in the save
  assert.equal(A.S.mons.length, 3); assert.equal(A.S.escrow, null);
  // now confirm for real on both sides: still exactly one copy of everything
  await A.confirm(id, [1]); await B.confirm(id, [2]);
  await A.sync(); await B.sync();
  assert.equal(A.S.mons.length + B.S.mons.length, 6);
});

test("tab closed between collect and ack: collecting again doesn't add twice", async () => {
  const { A, B, id } = await pair();
  await A.offer(id, [1]); await A.confirm(id, [1]); await B.confirm(id, []);
  const r = await B.op("one", { id, act: "collect", dev: B.dev });
  L.receiveMons(B.S, r.items, true); B.done.push(id);   // saved, then the tab closed before ack
  await B.sync(); await B.sync();
  assert.equal(B.S.mons.length, 4, "the gift arrived once");
  await A.sync();
  assert.equal(A.S.mons.length, 2); assert.equal(A.S.escrow, null, "gift giver settled");
});

test("timed-out trade returns deposits; one live trade per trainer", async () => {
  const { st, A, B, id } = await pair();
  await A.offer(id, [1]); await A.confirm(id, [1]);
  assert.equal((await A.op("new", { to: "misty" })).ok, false);
  const t = await st.get("t:" + id); t.at -= 11 * 60e3; await st.put("t:" + id, t);
  await A.sync(); await B.sync();
  assert.equal(A.S.mons.length, 3);
  assert.equal((await A.op("new", { to: "nobody" })).ok, false, "unknown trainer");
});

test("bad offers are refused", async () => {
  const { A, id } = await pair();
  assert.equal((await A.op("one", { id, act: "offer", mons: [{ uid: 1, species: "<script>", size: "normal" }] })).ok, false);
  assert.equal((await A.op("one", { id, act: "offer", mons: Array.from({ length: 7 }, (_, i) => ({ uid: i, species: "pidgey", size: "normal" })) })).ok, false);
  await A.offer(id, [1]);
  assert.equal((await A.op("one", { id, act: "confirm", mons: [{ uid: 2, species: "pidgey", size: "normal" }] })).ok, false, "must confirm exactly the offer");
  assert.equal((await pksOp(new Mem(), "one", "brock", "brock", { id, act: "accept" })).ok, false);
});

test("leaderboards rank catches, rarest find, earned", () => {
  const list = [
    { n: "a", c: 10, e: 500, b: { species: "pidgey", size: "normal", variant: null }, t: 1 },
    { n: "b", c: 30, e: 50, b: { species: "pidgey", size: "large", variant: "shiny" }, t: 2 },
    { n: "c", c: 20, e: 9000, b: { species: "arceus", size: "normal", variant: null }, t: 3 },
  ];
  assert.deepEqual(L.rankBoard(list, "c").map((e) => e.n), ["b", "c", "a"]);
  assert.deepEqual(L.rankBoard(list, "b").map((e) => e.n), ["c", "b", "a"]);
  assert.deepEqual(L.rankBoard(list, "e").map((e) => e.n), ["c", "a", "b"]);
});

test("same account on a second browser can't take the first browser's trade", async () => {
  const { st, A, B, id } = await pair();
  const A2 = player(st, "ash"); A2.dev = "save-ash-2";   // ash's other browser, its own save
  await A.offer(id, [1]); await B.offer(id, [2]);
  await A.confirm(id, [1]); await B.confirm(id, [2]);
  await A2.sync(); await A2.sync();
  assert.equal(A2.S.mons.length, 3, "second browser got nothing");
  assert.equal((await A2.op("one", { id, act: "collect", dev: A2.dev })).ok, false);
  await A.sync(); await B.sync();
  assert.equal(A.S.mons.length + B.S.mons.length, 6);
  assert.equal(A.S.mons.filter((m) => m.species === "rattata").length, 2, "ash got misty's rattata");
});

test("board card keeps the best of every field across browsers", async () => {
  const st = new Mem();
  await pksOp(st, "boardPut", "ash", "Ash", { c: 40, e: 900, d: 5, b: { species: "pidgey", size: "large", variant: "shiny" }, br: 305 });
  await pksOp(st, "boardPut", "ash", "Ash", { c: 0, e: 0, d: 0, b: null, br: -1 });
  const [e] = await pksOp(st, "boardGet");
  assert.equal(e.c, 40); assert.equal(e.e, 900); assert.equal(e.b.species, "pidgey");
  await pksOp(st, "boardPut", "ash", "Ash", { c: 41, e: 950, d: 6, b: { species: "arceus", size: "normal", variant: null }, br: 60200 });
  const [f] = await pksOp(st, "boardGet"); assert.equal(f.b.species, "arceus"); assert.equal(f.c, 41);
});
