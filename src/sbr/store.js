// What races remember: settings (Settings → Racing), personal bests per map and speed class (both in the account save), and the Time Trial ghost
// (on this device only: a few KB per map).
import { profile, update } from "../save.js";
import { gfx } from "../gfx.js";

export const RACE_DEF = { gfx: 1, calm: false, sfx: 0.8, music: 0.6, crowd: 0.6, cam: 0, format: "gp", cls: 1, level: 1, laps: 3, map: 0, bump: true };
export const CAMS = ["Chase", "Close", "First person"];   // race setting `cam` (C while racing)
export const raceSet = () => ({ ...RACE_DEF, ...(gfx().low || gfx().perf ? { gfx: 0 } : {}), ...(profile().settings?.race || {}) });
export const setRaceSet = (o) => update((p) => { (p.settings ||= {}).race = { ...(p.settings.race || {}), ...o }; });
// p.races["<map>:<class>"] = { lap, rally, sec: [3] } in seconds
export const recOf = (map, cls) => profile().races?.[`${map}:${cls}`] || {};
export function saveRec(map, cls, o) {
  const was = recOf(map, cls), out = {}; update((p) => { const R = ((p.races ||= {})[`${map}:${cls}`] ||= {}); for (const k of ["lap", "rally"]) if (o[k] && !(R[k] <= o[k])) { R[k] = Math.round(o[k] * 1000) / 1000; out[k] = true; } if (o.sec) R.sec = [0, 1, 2].map((i) => Math.min(R.sec?.[i] ?? 1e9, o.sec[i] ?? 1e9)).map((v) => (v < 1e9 ? Math.round(v * 1000) / 1000 : undefined)); }); return { ...out, was };
}
// Time Trial ghost = your fastest whole run on a map / speed class / lap count (owner 2026-12-18), IndexedDB on this device
const GDB = "rallyriot-ghosts", GOS = "ghosts", GK = (m, c, l) => `${m}.${c}.${l}`;
const gdb = () => new Promise((ok, no) => { const q = indexedDB.open(GDB, 1); q.onupgradeneeded = () => q.result.createObjectStore(GOS, { keyPath: "id" }); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
export async function loadGhost(m, c, l) { try { const d = await gdb(); return await new Promise((ok) => { const q = d.transaction(GOS).objectStore(GOS).get(GK(m, c, l)); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); }); } catch (e) { return null; } }
export async function saveGhost(m, c, l, g) { try { const d = await gdb(); d.transaction(GOS, "readwrite").objectStore(GOS).put({ id: GK(m, c, l), ...g }); } catch (e) { /* no storage: no ghost next time */ } }

// Saved replays (owner 2026-12-17: "make it so you can save the replays"): the recorder's frames + one-off moves and what the race needs to be
// rebuilt (map, riders, seed), kept in IndexedDB on this device (a 3-lap race is ~0.5-1 MB, too big for localStorage). Newest first, KEEP at most.
const DB = "rallyriot-races", OS = "replays", KEEP = 25;
const db = () => new Promise((ok, no) => { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => q.result.createObjectStore(OS, { keyPath: "id" }); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(OS, mode), s = t.objectStore(OS), r = fn(s); t.oncomplete = () => { d.close(); ok(r?.result); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; }); };
// summaries only (no frames): [{ id, at, stage, title, place, of, t }]
export async function listReplays() {
  const all = await tx("readonly", (s) => s.getAll()); return (all || []).map(({ f, e, players, rows, ...m }) => m).sort((a, b) => b.at - a.at);
}
export const getReplay = (id) => tx("readonly", (s) => s.get(id));
export const deleteReplay = (id) => tx("readwrite", (s) => s.delete(id));
export async function saveReplay(rep) {
  await tx("readwrite", (s) => s.put(rep)); const old = (await listReplays()).slice(KEEP); for (const r of old) await deleteReplay(r.id); return rep.id;
}
