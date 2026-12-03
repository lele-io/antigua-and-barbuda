// Daily / weekly missions, the weekly Event and the Rally Pass (a free monthly battle pass). Everything lives in the local profile:
//   p.quests = { day, daily: [{ id, n, done, got }], week, weekly: [...] }   p.pass = { season, xp, claimed: [tier, ...], gold, claimedGold }
//   p.event  = { week, id, n: [progress per step], got: [claimed per step], fin }
// Missions are picked from POOL with a date-seeded RNG, so everyone gets the same ones on the same day. A finished mission (or event
// step) is claimed by hand for its XP + Yen; "Claim all" in the header takes every finished mission, event step and pass tier at once.
// Overclock (skills.js) is Rally Pass exclusive: the Free track's tier-30 reward.
import { h } from "./ui.js";
import "./pass.css";
import { profile, update } from "./save.js";
import { sfx } from "./sfx.js";
import { iconEl } from "./icons.js";
import { item, yenAmt, ITEM_NAME } from "./tickets.js";
import { SKILL, skillGlyph } from "./skills.js";

export const TIERS = 30, XP_PER_TIER = 400, GOLD_PRICE = 4000;
const DAILY = { n: 4, xp: 150, yen: 100 }, WEEKLY = { n: 5, xp: 600, yen: 300 };

// m = one finished match: { won, level (bots only), online, size, hits, smashes, longest, myPoints, margin, perfects, swerves, skills,
// dashes, boss, rarity (tier of the racket you used) }. ev = progress from outside matches (questEvent: summon / fuse / scroll).
const COND = {
  play: { text: (n) => `Play ${n} matches`, inc: () => 1 },
  win: { text: (n) => `Win ${n} matches`, inc: (m) => (m.won ? 1 : 0) },
  hard: { text: (n) => `Win ${n} vs Hard bots or tougher`, inc: (m) => (m.won && m.level >= 0.4 ? 1 : 0) },
  expert: { text: (n) => `Win ${n} vs Expert bots or tougher`, inc: (m) => (m.won && m.level >= 0.85 ? 1 : 0) },
  nightmare: { text: (n) => n > 1 ? `Win ${n} matches on Nightmare` : "Win a match on Nightmare", inc: (m) => (m.won && m.level >= 0.95 ? 1 : 0) },
  boss: { text: (n) => n > 1 ? `Beat Ironclad ${n} times` : "Beat Adam Smasher", inc: (m) => (m.won && m.boss ? 1 : 0) },
  smash: { text: (n) => `Land ${n} smashes`, inc: (m) => m.smashes },
  hits: { text: (n) => `Hit the shuttle ${n} times`, inc: (m) => m.hits },
  rally: { max: true, text: (n) => `Reach a ${n}-shot rally`, inc: (m) => m.longest },
  points: { text: (n) => `Score ${n} points`, inc: (m) => m.myPoints },
  crush: { text: (n) => n > 1 ? `Win by 7+ points ${n} times` : "Win a match by 7+ points", inc: (m) => (m.won && m.margin >= 7 ? 1 : 0) },
  flawless: { text: (n) => n > 1 ? `Win ${n} matches without dropping a point` : "Win a match without dropping a point", inc: (m) => (m.won && m.margin === m.myPoints ? 1 : 0) },
  team: { text: (n) => `Play ${n} 2v2 or 3v3 matches`, inc: (m) => (m.size > 1 ? 1 : 0) },
  friends: { text: (n) => `Play ${n} Party matches`, inc: (m) => (m.online ? 1 : 0) },
  perfect: { text: (n) => `Land ${n} PERFECT hits`, inc: (m) => m.perfects || 0 },
  swerve: { text: (n) => `Swerve ${n} shots`, inc: (m) => m.swerves || 0 },
  skill: { text: (n) => `Use your skill ${n} times`, inc: (m) => m.skills || 0 },
  dash: { text: (n) => `Dash ${n} times`, inc: (m) => m.dashes || 0 },
  epicwin: { text: (n) => `Win ${n} matches with an Epic or rarer racket`, inc: (m) => (m.won && m.rarity >= 3 ? 1 : 0) },
  summon: { ev: "summon", text: (n) => `Summon ${n} times`, inc: () => 0 },
  fuse: { ev: "fuse", text: (n) => n > 1 ? `Fuse rackets ${n} times` : "Fuse a racket", inc: () => 0 },
  scroll: { ev: "scroll", text: (n) => `Use ${n} Technique Scrolls`, inc: () => 0 },
};
// d / w = daily / weekly target (null: not offered in that list)
const POOL = [
  ["play", 3, 15], ["win", 2, 10], ["hard", 1, 5], ["expert", null, 3], ["smash", 6, 30], ["hits", 40, 250], ["rally", 12, 20],
  ["points", 25, 120], ["crush", 1, 4], ["team", 2, 8], ["friends", null, 3], ["perfect", 6, 40], ["swerve", 3, 20], ["skill", 3, 20],
  ["dash", 20, 120], ["epicwin", null, 4], ["boss", null, 1], ["flawless", null, 1], ["summon", 5, 30], ["fuse", null, 2], ["scroll", 1, 5],
].map(([c, d, w]) => ({ id: c, d, w }));
const BY_ID = Object.fromEntries(POOL.map((q) => [q.id, q]));

// weekly events (one per week, rotating): every step pays on its own, finishing all of them pays the finale
const EVENTS = [
  { id: "iron", name: "Iron Incursion", color: "#ff4d4d", blurb: "A rogue enforcer unit has been sighted near the courts. Sharpen up.",
    steps: [["play", 5], ["smash", 25], ["hard", 3], ["perfect", 30], ["boss", 1]], fin: { lucky: 2, scrolls: 2 } },
  { id: "swerve", name: "Swerve Festival", color: "#ffb48f", blurb: "Bendy shots, big prizes. Make the shuttle dance.",
    steps: [["swerve", 15], ["win", 4], ["rally", 15], ["skill", 15], ["epicwin", 2]], fin: { lucky: 2, dspins: 2 } },
  { id: "storm", name: "Storm Cup", color: "#7fd8ff", blurb: "A week-long cup on the floating courts. Every win counts.",
    steps: [["win", 6], ["crush", 2], ["dash", 80], ["team", 3], ["expert", 2]], fin: { lucky: 2, spins: 5 } },
  { id: "arcana", name: "Arcana Week", color: "#b98cff", blurb: "The altar hums with old techniques. Summon, fuse, master.",
    steps: [["summon", 20], ["scroll", 3], ["skill", 25], ["fuse", 1], ["win", 5]], fin: { scrolls: 4, lucky: 1 } },
];
const STEP_RW = { xp: 350, yen: 250 };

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
const weekNo = (d = new Date()) => Math.floor((weekStart(d).getTime() + 4 * 864e5) / (7 * 864e5));

function pick(seedStr, key, count) {
  let s = 2166136261;
  for (const c of seedStr) s = Math.imul(s ^ c.charCodeAt(0), 16777619) >>> 0;
  const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x6d2b79f5 >>> 0) / 4294967296);
  const pool = POOL.filter((q) => q[key] != null).map((q) => [rnd(), q]).sort((a, b) => a[0] - b[0]);
  return pool.slice(0, count).map(([, q]) => ({ id: q.id, n: 0, done: false, got: false }));
}
// an old save's finished missions were paid the moment they were done (got undefined)
const isGot = (c) => c.got !== false && c.done;
const ready = (c) => c.done && !isGot(c);

// pass tier rewards
export function tierReward(t) {
  if (t === TIERS) return { skill: "overclock" };
  if (t % 10 === 0) return { lucky: 1, spins: 2 };
  if (t % 5 === 0) return { lucky: 1 };
  if (t % 4 === 0) return { scrolls: 1 };
  if (t % 3 === 0) return { spins: 1 };
  return { yen: 150 + t * 10 };
}
// Gold track (unlocked once per season with Yen, never real money): a bigger reward on every tier
export function goldReward(t) {
  if (t === TIERS) return { lucky: 3, spins: 5, scrolls: 3 };
  if (t % 10 === 0) return { lucky: 2, scrolls: 1 };
  if (t % 7 === 0) return { scrolls: 2 };
  if (t % 5 === 0) return { lucky: 1, spins: 1 };
  if (t % 3 === 0) return { dspins: 1, spins: 1 };
  if (t % 2 === 0) return { spins: 2 };
  return { yen: 300 + t * 15 };
}
const plural = (n, a) => `${n} ${a}${n > 1 ? "s" : ""}`;
export const rewardText = (r) => [r.skill && SKILL[r.skill]?.name, r.yen && `¥${r.yen}`, r.spins && plural(r.spins, "spin"), r.dspins && plural(r.dspins, "daily spin"),
  r.lucky && `${r.lucky} lucky`, r.scrolls && plural(r.scrolls, "scroll")].filter(Boolean).join(" + ");
function grant(p, r) {
  p.yen += r.yen || 0; p.spins += r.spins || 0; p.lucky += r.lucky || 0;
  p.dspins = (p.dspins || 0) + (r.dspins || 0); p.scrolls = (p.scrolls || 0) + (r.scrolls || 0);
  if (r.skill) {
    p.skills = p.skills || {};
    if (p.skills[r.skill]) { p.yen += 2000; p.scrolls += 3; }   // already have it (an earlier season): Yen + scrolls instead
    else { p.skills[r.skill] = 1; if (!p.skill) p.skill = r.skill; }
  }
}
export const tierOfXp = (xp) => Math.min(TIERS, Math.floor(xp / XP_PER_TIER));

// roll over days / weeks / seasons (mutates the profile; call inside update)
function refresh(p) {
  const day = dayKey(), week = dayKey(weekStart()), season = seasonKey();
  if (!p.quests) p.quests = {};
  const q = p.quests;
  if (q.day !== day) { q.day = day; q.daily = pick("d" + day, "d", DAILY.n); }
  if (q.week !== week) { q.week = week; q.weekly = pick("w" + week, "w", WEEKLY.n); }
  if (!p.event || p.event.week !== week) {
    const ev = EVENTS[((weekNo() % EVENTS.length) + EVENTS.length) % EVENTS.length];
    p.event = { week, id: ev.id, n: ev.steps.map(() => 0), got: ev.steps.map(() => false), fin: false };
  }
  if (!p.pass || p.pass.season !== season) {
    // a new month: anything you reached but forgot to claim is paid out, then the pass starts over
    if (p.pass) {
      const top = tierOfXp(p.pass.xp);
      for (let t = 1; t <= top; t++) {
        if (!p.pass.claimed.includes(t)) grant(p, tierReward(t));
        if (p.pass.gold && !(p.pass.claimedGold || []).includes(t)) grant(p, goldReward(t));
      }
    }
    p.pass = { season, xp: 0, claimed: [], gold: false, claimedGold: [] };
  }
  if (!p.pass.claimedGold) p.pass.claimedGold = [];
}
export function state() { update(refresh); return profile(); }
const eventDef = (p) => EVENTS.find((e) => e.id === p.event.id) || EVENTS[0];

// everything that can be claimed right now
function openList(p) {
  const tier = tierOfXp(p.pass.xp), o = { free: [], gold: [], daily: [], weekly: [], ev: [], fin: false };
  for (let t = 1; t <= tier; t++) { if (!p.pass.claimed.includes(t)) o.free.push(t); if (p.pass.gold && !p.pass.claimedGold.includes(t)) o.gold.push(t); }
  p.quests.daily.forEach((c, i) => ready(c) && o.daily.push(i));
  p.quests.weekly.forEach((c, i) => ready(c) && o.weekly.push(i));
  const E = eventDef(p);
  E.steps.forEach(([, n], i) => p.event.n[i] >= n && !p.event.got[i] && o.ev.push(i));
  o.fin = !p.event.fin && E.steps.every(([, n], i) => p.event.n[i] >= n);
  o.count = o.free.length + o.gold.length + o.daily.length + o.weekly.length + o.ev.length + (o.fin ? 1 : 0);
  return o;
}
// for the menu badge
export function claimable() { return openList(state()).count; }

// progress for one condition id `c` by amount `v` on all missions + the event (inside update). Returns texts of newly finished ones.
function bump(p, test) {
  const done = [];
  const step = (list, key) => {
    for (const c of list) {
      if (c.done) continue;
      const def = BY_ID[c.id], C = COND[c.id]; if (!def || !C) continue;
      const v = test(c.id, C) || 0; if (!v) continue;
      c.n = C.max ? Math.max(c.n, v) : c.n + v;
      if (c.n >= def[key]) { c.n = def[key]; c.done = true; c.got = false; done.push(C.text(def[key])); }
    }
  };
  step(p.quests.daily, "d"); step(p.quests.weekly, "w");
  const E = eventDef(p);
  E.steps.forEach(([cid, n], i) => {
    if (p.event.n[i] >= n) return;
    const C = COND[cid], v = test(cid, C) || 0; if (!v) return;
    p.event.n[i] = Math.min(n, C.max ? Math.max(p.event.n[i], v) : p.event.n[i] + v);
    if (p.event.n[i] >= n) done.push(`${E.name}: ${C.text(n)}`);
  });
  return done;
}

// progress from outside matches (summon / fuse / scroll). Returns the texts of missions it finished.
export function questEvent(type, n = 1) {
  let done = [];
  update((p) => { refresh(p); done = bump(p, (id, C) => (C.ev === type ? n : 0)); });
  return done;
}

// a finished match: XP for the pass + mission progress. Returns what happened, for the end screen.
export function recordMatch(m) {
  const out = { xp: 0, done: [], tierFrom: 0, tierTo: 0 };
  update((p) => {
    refresh(p);
    out.tierFrom = tierOfXp(p.pass.xp);
    out.xp = 60 + (m.won ? 50 : 0) + (m.level >= 0.95 ? 100 : m.level >= 0.85 ? 60 : m.level >= 0.4 ? 30 : 0) + (m.online ? 40 : 0) + (m.boss ? 80 : 0);
    out.done = bump(p, (id, C) => (C.ev ? 0 : C.inc(m)));
    p.pass.xp = Math.min(TIERS * XP_PER_TIER, p.pass.xp + out.xp);
    out.tierTo = tierOfXp(p.pass.xp);
  });
  return out;
}

// claim a set (missing parts = nothing): { free, gold, daily, weekly, ev, fin }
function claimSet(o) {
  update((q) => {
    refresh(q);
    for (const t of o.free || []) if (!q.pass.claimed.includes(t)) { q.pass.claimed.push(t); grant(q, tierReward(t)); }
    for (const t of o.gold || []) if (q.pass.gold && !q.pass.claimedGold.includes(t)) { q.pass.claimedGold.push(t); grant(q, goldReward(t)); }
    let xp = 0;
    for (const [list, idx, rw] of [[q.quests.daily, o.daily, DAILY], [q.quests.weekly, o.weekly, WEEKLY]])
      for (const i of idx || []) { const c = list[i]; if (c && ready(c)) { c.got = true; xp += rw.xp; q.yen += rw.yen; } }
    const E = eventDef(q);
    for (const i of o.ev || []) if (q.event.n[i] >= E.steps[i][1] && !q.event.got[i]) { q.event.got[i] = true; xp += STEP_RW.xp; q.yen += STEP_RW.yen; }
    if (o.fin && !q.event.fin && E.steps.every(([, n], i) => q.event.n[i] >= n)) { q.event.fin = true; grant(q, E.fin); }
    q.pass.xp = Math.min(TIERS * XP_PER_TIER, q.pass.xp + xp);
  });
}
export function claimAll() { const o = openList(state()); if (o.count) claimSet(o); return o.count; }

// ---------------------------------------------------------------- Rally Pass page
// A full-screen season page in the style of gacha-game passes: big showcase of the selected reward on the left,
// season header with the tier badge + XP bar + Claim all on top, Rewards / Missions / Event tabs, and a two-row reward track
// (Free above, Gold below) with the next milestone (every 10 tiers) pinned at its right end.
const DESC = {
  skill: (r) => SKILL[r.skill]?.text + " Pass exclusive.",
  lucky: () => "A Lucky Spin summons a racket that is always Rare or better.",
  scrolls: () => "Technique Scrolls summon anime-style skills in the Summon Altar's Techniques section.",
  dspins: () => "A Daily Spin summons a racket that is always Uncommon or better.",
  spins: () => "Summons a racket at the Summon Altar.",
  yen: () => "Yen Crystals buy spins and scrolls at the Summon Altar.",
};
const mainKind = (r) => (r.skill ? "skill" : r.lucky ? "lucky" : r.scrolls ? "scrolls" : r.dspins ? "dspins" : r.spins ? "spins" : "yen");
function rewardName(r) {
  const parts = [];
  if (r.skill) parts.push(SKILL[r.skill]?.name + " (skill)");
  if (r.lucky) parts.push(`Lucky Spin ×${r.lucky}`);
  if (r.scrolls) parts.push(`Technique Scroll ×${r.scrolls}`);
  if (r.dspins) parts.push(`Daily Spin ×${r.dspins}`);
  if (r.spins) parts.push(`Spin ×${r.spins}`);
  if (r.yen) parts.push(`¥${r.yen.toLocaleString()}`);
  return parts.join(" + ");
}
const KIND_ITEM = { lucky: "lucky", scrolls: "scroll", dspins: "daily", spins: "spin", yen: "yen" };
function rewardArt(r, cls, size) {
  const k = mainKind(r);
  if (k === "skill") { const e = h("span", { class: cls + " skart" }); e.append(skillGlyph(r.skill, size)); return e; }
  const e = h("span", { class: cls }); e.append(item(KIND_ITEM[k], size)); return e;
}
const rewardNum = (r) => (r.skill ? "" : r.yen && !r.spins && !r.lucky && !r.scrolls && !r.dspins ? r.yen.toLocaleString() : "×" + (r.lucky || r.scrolls || r.dspins || r.spins));

export function openPass(host, onChange) {
  let tab = 0, sel = null;   // sel = { t, gold }: the reward shown in the showcase
  const page = h("div", { class: "ppage" });
  const close = () => { page.remove(); removeEventListener("keydown", esc); };
  const esc = (e) => { if (e.code === "Escape") api.close(); };
  addEventListener("keydown", esc);
  const api = { close, wrap: page, body: page };

  const draw = () => {
    const p = state(), now = new Date();
    const xp = p.pass.xp, tier = tierOfXp(xp), maxed = tier >= TIERS, gold = !!p.pass.gold;
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    if (!sel) sel = { t: TIERS, gold: false };
    const scroll = page.querySelector(".pp-track")?.scrollLeft;
    page.innerHTML = "";

    const redraw = () => { onChange && onChange(); draw(); };
    const claim = (o) => { claimSet(o); sfx.summon(2); redraw(); };
    const buyGold = () => { if (profile().yen < GOLD_PRICE) return; update((q) => { q.yen -= GOLD_PRICE; q.pass.gold = true; }); sfx.summon(3); redraw(); };
    const status = (t, isGold) => {
      const got = (isGold ? p.pass.claimedGold : p.pass.claimed).includes(t);
      return got ? "got" : isGold && !gold ? "lockd" : t <= tier ? "ready" : "future";
    };
    const open = openList(p);

    // ---- header
    const xpK = maxed ? 1 : (xp % XP_PER_TIER) / XP_PER_TIER;
    const head = h("div", { class: "pp-head" },
      h("div", { class: "pp-title" }, h("div", { class: "pp-name" }, "Rally Pass"), h("div", { class: "pp-season" }, `${seasonName(now)} season · ends in ${untilText(end - now)}`)),
      h("div", { class: "pp-tabs" }, ...["Rewards", "Missions", "Event"].map((n, k) => {
        const dot = k === 1 ? open.daily.length + open.weekly.length : k === 2 ? open.ev.length + (open.fin ? 1 : 0) : open.free.length + open.gold.length;
        return h("button", { class: k === tab ? "on" : "", onclick: () => { tab = k; sfx.ui(); draw(); } }, n, dot ? h("span", { class: "pp-dot" }, String(dot)) : null);
      })),
      h("div", { class: "pp-lvl" },
        h("button", { class: "btn hot pp-claimall", disabled: !open.count, onclick: () => { claimSet(open); sfx.summon(3); redraw(); } }, open.count ? `Claim all (${open.count})` : "Nothing to claim"),
        h("div", { class: "pp-badge" }, h("b", {}, String(tier))),
        h("div", { class: "pp-xp" },
          h("div", { class: "pp-xpt" }, h("span", {}, "Tier"), h("span", {}, maxed ? "MAX" : `${xp % XP_PER_TIER} / ${XP_PER_TIER} XP`)),
          h("div", { class: "pp-bar" }, h("i", { style: `width:${xpK * 100}%` })))),
      h("button", { class: "x", onclick: () => { sfx.ui(); api.close(); } }, "✕"));

    let main;
    if (tab === 0) {
      // ---- showcase (selected reward)
      const sr = sel.gold ? goldReward(sel.t) : tierReward(sel.t), st = status(sel.t, sel.gold);
      const show = h("div", { class: "pp-show " + mainKind(sr) },
        h("div", { class: "pp-art" }, h("div", { class: "pp-halo" }), rewardArt(sr, "pp-artico", 170)),
        h("div", { class: "pp-tag" + (sel.gold ? " gold" : "") }, sel.gold ? "Gold track" : "Free track", h("span", {}, `Tier ${sel.t}`), sr.skill ? h("span", { class: "pp-excl" }, "Exclusive") : null),
        h("div", { class: "pp-iname" }, rewardName(sr)),
        h("div", { class: "pp-idesc" }, DESC[mainKind(sr)](sr)),
        st === "ready" ? h("button", { class: "btn hot", onclick: () => claim(sel.gold ? { gold: [sel.t] } : { free: [sel.t] }) }, "Claim")
          : h("div", { class: "pp-state" }, st === "got" ? "Claimed" : st === "lockd" ? "Unlock the Gold track to claim" : `Reach tier ${sel.t}`));

      // ---- track
      const card = (t, isGold) => {
        const r = isGold ? goldReward(t) : tierReward(t), stt = status(t, isGold);
        const on = sel.t === t && sel.gold === isGold;
        return h("button", {
          class: `pp-card ${stt} ${mainKind(r)}` + (isGold ? " g" : "") + (on ? " sel" : ""), title: rewardName(r),
          onclick: () => { sfx.ui(); sel = { t, gold: isGold }; if (stt === "ready") claim(isGold ? { gold: [t] } : { free: [t] }); else draw(); },
        }, rewardArt(r, "pp-cico", 44), h("div", { class: "pp-cnum" }, rewardNum(r) || "Skill"),
          stt === "got" ? h("div", { class: "pp-ok" }, "✓") : stt === "lockd" ? h("div", { class: "pp-lock" }, iconEl("lock")) : null);
      };
      const cols = h("div", { class: "pp-cols" });
      for (let t = 1; t <= TIERS; t++)
        cols.append(h("div", { class: "pp-col" + (t <= tier ? " done" : "") + (t === tier + 1 ? " next" : "") + (t % 10 === 0 ? " mile" : "") },
          h("div", { class: "pp-tn" }, String(t)), card(t, false), card(t, true)));
      const track = h("div", { class: "pp-track" }, cols);
      track.addEventListener("wheel", (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { track.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
      requestAnimationFrame(() => {
        if (scroll != null) track.scrollLeft = scroll;
        else { const c = cols.children[Math.max(0, tier - 2)]; if (c) track.scrollLeft = c.getBoundingClientRect().left - cols.getBoundingClientRect().left - 12; }
      });
      // pinned at the end of the track: the season's exclusive skill
      const mr = tierReward(TIERS);
      const pin = h("button", { class: "pp-pin skill", onclick: () => { sfx.ui(); sel = { t: TIERS, gold: false }; draw(); } },
        h("div", { class: "pp-pink" }, `Tier ${TIERS} · exclusive`), rewardArt(mr, "pp-pico", 72), h("div", { class: "pp-pinn" }, SKILL[mr.skill].name));

      main = h("div", { class: "pp-main" }, show,
        h("div", { class: "pp-right" },
          h("div", { class: "pp-goldbox" + (gold ? " on" : "") },
            h("div", {}, h("div", { class: "pp-gname" }, gold ? "Gold track unlocked" : "Gold track"),
              h("div", { class: "pp-gsub" }, gold ? "Every tier pays a second, bigger reward this season." : "A second, bigger reward on every tier. Paid for with Yen.")),
            gold ? null : h("button", { class: "btn gold", disabled: p.yen < GOLD_PRICE, onclick: buyGold }, h("div", {}, "Unlock · ", yenAmt(GOLD_PRICE, 16)), h("small", {}, `you have ¥${p.yen.toLocaleString()}`))),
          h("div", { class: "pp-trackrow" },
            h("div", { class: "pp-rows" }, h("div", { class: "pp-rl tn" }), h("div", { class: "pp-rl" }, "Free"), h("div", { class: "pp-rl g" }, "Gold")),
            track, pin),
          h("div", { class: "pp-foot" },
            h("span", { class: "muted" }, "Play matches, finish missions and the weekly event for XP. A new pass starts every month; unclaimed rewards are paid out then."))));
    } else if (tab === 1) {
      // ---- missions
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const nextWeek = weekStart(now); nextWeek.setDate(nextWeek.getDate() + 7);
      const list = (title, items, key, rw, endsAt) => h("div", { class: "pp-mcol" },
        h("div", { class: "pp-mhead" }, h("span", {}, title), h("span", { class: "muted" }, `Resets in ${untilText(endsAt - Date.now())}`)),
        ...items.map((c, i) => {
          const def = BY_ID[c.id], C = COND[c.id]; if (!def || !C) return null;
          const target = def[key], got = isGot(c);
          return h("div", { class: "pp-mis" + (got ? " done" : ready(c) ? " ready" : "") },
            h("div", { class: "pp-mxp" }, h("b", {}, String(rw.xp)), h("small", {}, "XP")),
            h("div", { class: "pp-mtext" }, h("div", {}, C.text(target)),
              h("div", { class: "pp-mbar" }, h("i", { style: `width:${Math.min(1, c.n / target) * 100}%` }))),
            h("div", { class: "pp-mside" }, h("div", { class: "pp-mnum" }, `${c.n}/${target}`),
              ready(c) ? h("button", { class: "btn hot pp-mclaim", onclick: () => claim({ [key === "d" ? "daily" : "weekly"]: [i] }) }, "Claim")
                : h("div", { class: "pp-myen" }, got ? "Claimed" : `+¥${rw.yen}`)));
        }));
      main = h("div", { class: "pp-missions" },
        list("Daily missions", p.quests.daily, "d", DAILY, tomorrow),
        list("Weekly missions", p.quests.weekly, "w", WEEKLY, nextWeek),
        h("div", { class: "muted pp-mnote" }, "Claim finished missions for XP and Yen (or use Claim all). Every match also gives XP: more for wins, harder bots, Party matches and Ironclad."));
    } else {
      // ---- the weekly event
      const E = eventDef(p), nextWeek = weekStart(now); nextWeek.setDate(nextWeek.getDate() + 7);
      const all = E.steps.every(([, n], i) => p.event.n[i] >= n);
      main = h("div", { class: "pp-event", style: `--ev:${E.color}` },
        h("div", { class: "pp-evhead" },
          h("div", {}, h("div", { class: "pp-evtag" }, "Weekly event"), h("div", { class: "pp-evname" }, E.name), h("div", { class: "muted" }, E.blurb)),
          h("div", { class: "pp-evfin" + (p.event.fin ? " got" : all ? " ready" : "") },
            h("div", { class: "pp-evfl" }, "Finale reward"), rewardArt(E.fin, "pp-evico", 64), h("div", { class: "pp-evfn" }, rewardName(E.fin)),
            p.event.fin ? h("div", { class: "pp-myen" }, "Claimed") : all ? h("button", { class: "btn hot", onclick: () => claim({ fin: true }) }, "Claim") : h("div", { class: "muted" }, "Finish every step"),
            h("div", { class: "muted", style: "font-size:12px" }, `Ends in ${untilText(nextWeek - Date.now())}`))),
        h("div", { class: "pp-evsteps" }, ...E.steps.map(([cid, n], i) => {
          const v = p.event.n[i], done = v >= n, got = p.event.got[i];
          return h("div", { class: "pp-mis" + (got ? " done" : done ? " ready" : "") },
            h("div", { class: "pp-mxp" }, h("b", {}, String(STEP_RW.xp)), h("small", {}, "XP")),
            h("div", { class: "pp-mtext" }, h("div", {}, `${i + 1}. ${COND[cid].text(n)}`), h("div", { class: "pp-mbar" }, h("i", { style: `width:${Math.min(1, v / n) * 100}%` }))),
            h("div", { class: "pp-mside" }, h("div", { class: "pp-mnum" }, `${v}/${n}`),
              done && !got ? h("button", { class: "btn hot pp-mclaim", onclick: () => claim({ ev: [i] }) }, "Claim") : h("div", { class: "pp-myen" }, got ? "Claimed" : `+¥${STEP_RW.yen}`)));
        })));
    }
    page.append(head, main);
  };
  draw();
  host.append(page);
  return api;
}

// end-screen summary of recordMatch's result
export function passSummary(res) {
  if (!res) return null;
  return h("div", { class: "endpass" },
    h("div", {}, h("b", {}, `+${res.xp} XP`), res.tierTo > res.tierFrom ? ` · Rally Pass tier ${res.tierTo}!` : " Rally Pass"),
    ...res.done.map((t) => h("div", { class: "endquest" }, "Mission done: ", h("b", {}, t))),
    res.done.length ? h("div", { class: "endquest" }, "Claim it in the Rally Pass.") : null);
}
