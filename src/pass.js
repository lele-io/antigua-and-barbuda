// Daily / weekly challenges and the Rally Pass (a free monthly battle pass). Everything lives in the local profile:
//   p.quests = { day, daily: [{ id, n, done }], week, weekly: [...] }   p.pass = { season, xp, claimed: [tier, ...] }
// Challenges are picked from POOL with a date-seeded RNG, so everyone gets the same ones on the same day.
// Completing one pays Yen + pass XP at once (on the end screen); pass tiers are claimed by hand in the panel.
import { h } from "./ui.js";
import { panel } from "./screens.js";
import { profile, update } from "./save.js";
import { sfx } from "./sfx.js";
import { iconEl } from "./icons.js";

export const TIERS = 30, XP_PER_TIER = 400;
const DAILY = { n: 3, xp: 150, yen: 100 }, WEEKLY = { n: 3, xp: 600, yen: 300 };

// m = one finished match: { won, level (bots only), online, size, hits, smashes, longest, myPoints, margin }
// d / w = daily / weekly target (null: not offered in that list); max = best single match instead of a running total
const POOL = [
  { id: "play", d: 3, w: 15, text: (n) => `Play ${n} matches`, inc: () => 1 },
  { id: "win", d: 2, w: 10, text: (n) => `Win ${n} matches`, inc: (m) => (m.won ? 1 : 0) },
  { id: "hard", d: 1, w: 5, text: (n) => `Win ${n} vs Hard or Expert bots`, inc: (m) => (m.won && m.level >= 0.4 ? 1 : 0) },
  { id: "expert", d: null, w: 3, text: (n) => `Win ${n} vs Expert bots`, inc: (m) => (m.won && m.level >= 0.85 ? 1 : 0) },
  { id: "smash", d: 6, w: 30, text: (n) => `Land ${n} smashes`, inc: (m) => m.smashes },
  { id: "hits", d: 40, w: 250, text: (n) => `Hit the shuttle ${n} times`, inc: (m) => m.hits },
  { id: "rally", d: 12, w: 20, max: true, text: (n) => `Reach a ${n}-shot rally`, inc: (m) => m.longest },
  { id: "points", d: 25, w: 120, text: (n) => `Score ${n} points`, inc: (m) => m.myPoints },
  { id: "crush", d: 1, w: 4, text: (n) => n > 1 ? `Win by 7+ points ${n} times` : "Win a match by 7+ points", inc: (m) => (m.won && m.margin >= 7 ? 1 : 0) },
  { id: "team", d: 2, w: 8, text: (n) => `Play ${n} 2v2 or 3v3 matches`, inc: (m) => (m.size > 1 ? 1 : 0) },
  { id: "friends", d: null, w: 3, text: (n) => `Play ${n} matches with friends`, inc: (m) => (m.online ? 1 : 0) },
];
const BY_ID = Object.fromEntries(POOL.map((q) => [q.id, q]));

// ---- dates (local time)
const pad = (n) => String(n).padStart(2, "0");
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const weekStart = (d = new Date()) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };   // Monday
const seasonKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const seasonName = (d = new Date()) => d.toLocaleString("en", { month: "long" });
function untilText(ms) {
  const hrs = Math.max(0, ms) / 3.6e6;
  return hrs >= 48 ? `${Math.floor(hrs / 24)}d` : hrs >= 1 ? `${Math.floor(hrs)}h` : `${Math.max(1, Math.ceil(hrs * 60))}m`;
}

function pick(seedStr, key, count) {
  let s = 2166136261;
  for (const c of seedStr) s = Math.imul(s ^ c.charCodeAt(0), 16777619) >>> 0;
  const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x6d2b79f5 >>> 0) / 4294967296);
  const pool = POOL.filter((q) => q[key] != null).map((q) => [rnd(), q]).sort((a, b) => a[0] - b[0]);
  return pool.slice(0, count).map(([, q]) => ({ id: q.id, n: 0, done: false }));
}

// pass tier rewards (free track only)
export function tierReward(t) {
  if (t === TIERS) return { lucky: 2, spins: 5 };
  if (t % 10 === 0) return { lucky: 1, spins: 2 };
  if (t % 5 === 0) return { lucky: 1 };
  if (t % 3 === 0) return { spins: 1 };
  return { yen: 150 + t * 10 };
}
export const rewardText = (r) => [r.yen && `¥${r.yen}`, r.spins && `${r.spins} spin${r.spins > 1 ? "s" : ""}`, r.lucky && `${r.lucky} lucky`].filter(Boolean).join(" + ");
function grant(p, r) { p.yen += r.yen || 0; p.spins += r.spins || 0; p.lucky += r.lucky || 0; }
export const tierOfXp = (xp) => Math.min(TIERS, Math.floor(xp / XP_PER_TIER));

// roll over days / weeks / seasons (mutates the profile; call inside update)
function refresh(p) {
  const day = dayKey(), week = dayKey(weekStart()), season = seasonKey();
  if (!p.quests) p.quests = {};
  const q = p.quests;
  if (q.day !== day) { q.day = day; q.daily = pick("d" + day, "d", DAILY.n); }
  if (q.week !== week) { q.week = week; q.weekly = pick("w" + week, "w", WEEKLY.n); }
  if (!p.pass || p.pass.season !== season) {
    // a new month: anything you reached but forgot to claim is paid out, then the pass starts over
    if (p.pass) { const top = tierOfXp(p.pass.xp); for (let t = 1; t <= top; t++) if (!p.pass.claimed.includes(t)) grant(p, tierReward(t)); }
    p.pass = { season, xp: 0, claimed: [] };
  }
}
export function state() { update(refresh); return profile(); }

// rewards claimable right now (pass tiers reached but not claimed): for the menu badge
export function claimable() {
  const p = state();
  let n = 0; for (let t = 1; t <= tierOfXp(p.pass.xp); t++) if (!p.pass.claimed.includes(t)) n++;
  return n;
}

// a finished match: XP for the pass + challenge progress. Returns what happened, for the end screen.
export function recordMatch(m) {
  const out = { xp: 0, yen: 0, done: [], tierFrom: 0, tierTo: 0 };
  update((p) => {
    refresh(p);
    out.tierFrom = tierOfXp(p.pass.xp);
    out.xp = 40 + (m.won ? 40 : 0) + (m.level >= 0.85 ? 40 : m.level >= 0.4 ? 20 : 0) + (m.online ? 20 : 0);
    const step = (list, key, rw) => {
      for (const c of list) {
        if (c.done) continue;
        const def = BY_ID[c.id]; if (!def) continue;
        const v = def.inc(m) || 0;
        c.n = def.max ? Math.max(c.n, v) : c.n + v;
        if (c.n >= def[key]) { c.n = def[key]; c.done = true; out.xp += rw.xp; out.yen += rw.yen; out.done.push(def.text(def[key])); }
      }
    };
    step(p.quests.daily, "d", DAILY);
    step(p.quests.weekly, "w", WEEKLY);
    p.yen += out.yen;
    p.pass.xp = Math.min(TIERS * XP_PER_TIER, p.pass.xp + out.xp);
    out.tierTo = tierOfXp(p.pass.xp);
  });
  return out;
}

// ---------------------------------------------------------------- panel: Challenges | Rally Pass
export function openPass(host, onChange) {
  const body = h("div", {}), bar = h("div", { class: "tabs" });
  let tab = 0;
  const bar2 = (k, cls = "") => h("div", { class: "qbar " + cls }, h("i", { style: `width:${Math.round(Math.min(1, k) * 100)}%` }));

  const challengeList = (title, list, key, rw, endsAt) => h("div", { class: "col", style: "gap:8px" },
    h("div", { class: "qhead" }, h("span", { class: "lbl" }, title), h("span", { class: "muted" }, `Resets in ${untilText(endsAt - Date.now())}`)),
    ...list.map((c) => {
      const def = BY_ID[c.id]; if (!def) return null;
      const target = def[key];
      return h("div", { class: "quest" + (c.done ? " done" : "") },
        h("div", { class: "qtext" }, def.text(target)),
        h("div", { class: "qreward" }, c.done ? "Done" : `+${rw.xp} XP · ¥${rw.yen}`),
        bar2(c.n / target), h("div", { class: "qnum" }, `${c.n} / ${target}`));
    }));

  const draw = () => {
    const p = state(), now = new Date();
    bar.innerHTML = "";
    ["Challenges", "Rally Pass"].forEach((n, k) => bar.append(h("button", { class: k === tab ? "on" : "", onclick: () => { tab = k; sfx.ui(); draw(); } }, n)));
    body.innerHTML = "";
    if (tab === 0) {
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const nextWeek = weekStart(now); nextWeek.setDate(nextWeek.getDate() + 7);
      body.append(h("div", { class: "col", style: "gap:18px" },
        challengeList("Daily", p.quests.daily, "d", DAILY, tomorrow),
        challengeList("Weekly", p.quests.weekly, "w", WEEKLY, nextWeek),
        h("div", { class: "muted", style: "font-size:13px" }, "Challenges pay out as soon as you finish them. Every match also gives Rally Pass XP (more for wins and harder bots).")));
    } else {
      const xp = p.pass.xp, tier = tierOfXp(xp), maxed = tier >= TIERS;
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      const open = []; for (let t = 1; t <= tier; t++) if (!p.pass.claimed.includes(t)) open.push(t);
      const claim = (ts) => { update((q) => { for (const t of ts) if (!q.pass.claimed.includes(t)) { q.pass.claimed.push(t); grant(q, tierReward(t)); } }); sfx.summon(ts.length > 1 ? 2 : 1); onChange && onChange(); draw(); };
      const grid = h("div", { class: "passgrid" });
      for (let t = 1; t <= TIERS; t++) {
        const r = tierReward(t), got = p.pass.claimed.includes(t), ready = t <= tier && !got;
        const big = r.lucky ? "clover" : r.spins ? "shuttle" : null;
        grid.append(h("button", { class: "ptier" + (got ? " got" : ready ? " ready" : " locked") + (r.lucky ? " gold" : ""), disabled: !ready, onclick: () => claim([t]) },
          h("div", { class: "pt-n" }, String(t)),
          big ? iconEl(big, "pt-ico") : h("span", { class: "pt-yen" }, "¥"),
          h("div", { class: "pt-r" }, rewardText(r)),
          h("div", { class: "pt-s" }, got ? "Claimed" : ready ? "Claim" : "")));
      }
      body.append(h("div", { class: "col", style: "gap:12px" },
        h("div", { class: "qhead" }, h("span", { class: "lbl" }, `${seasonName(now)} season · Tier ${tier} / ${TIERS}`), h("span", { class: "muted" }, `Ends in ${untilText(end - now)}`)),
        bar2(maxed ? 1 : (xp % XP_PER_TIER) / XP_PER_TIER, "big"),
        h("div", { class: "row", style: "justify-content:space-between" },
          h("span", { class: "muted" }, maxed ? "Pass complete!" : `${xp % XP_PER_TIER} / ${XP_PER_TIER} XP to tier ${tier + 1}`),
          open.length ? h("button", { class: "btn hot", onclick: () => claim(open) }, `Claim all (${open.length})`) : null),
        grid,
        h("div", { class: "muted", style: "font-size:13px" }, "Free for everyone. A new pass starts every month; rewards you reached but didn't claim are paid out then.")));
    }
  };
  draw();
  return panel(host, "Challenges & Pass", null, bar, body);
}

// end-screen summary of recordMatch's result
export function passSummary(res) {
  if (!res) return null;
  return h("div", { class: "endpass" },
    h("div", {}, h("b", {}, `+${res.xp} XP`), res.tierTo > res.tierFrom ? ` · Rally Pass tier ${res.tierTo}!` : " Rally Pass"),
    ...res.done.map((t) => h("div", { class: "endquest" }, "Challenge done: ", h("b", {}, t))),
    res.yen ? h("div", { class: "endquest" }, h("b", { class: "yen" }, `+¥${res.yen}`), " from challenges") : null);
}
