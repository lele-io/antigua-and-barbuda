// Daily / weekly challenges and the Rally Pass (a free monthly battle pass). Everything lives in the local profile:
//   p.quests = { day, daily: [{ id, n, done }], week, weekly: [...] }   p.pass = { season, xp, claimed: [tier, ...] }
// Challenges are picked from POOL with a date-seeded RNG, so everyone gets the same ones on the same day.
// Completing one pays Yen + pass XP at once (on the end screen); pass tiers are claimed by hand in the panel.
import { h } from "./ui.js";
import "./pass.css";
import { profile, update } from "./save.js";
import { sfx } from "./sfx.js";
import { iconEl } from "./icons.js";

export const TIERS = 30, XP_PER_TIER = 400, GOLD_PRICE = 4000;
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
// Gold track (unlocked once per season with Yen, never real money): a bigger reward on every tier
export function goldReward(t) {
  if (t === TIERS) return { lucky: 3, spins: 5 };
  if (t % 10 === 0) return { lucky: 2 };
  if (t % 5 === 0) return { lucky: 1, spins: 1 };
  if (t % 2 === 0) return { spins: 2 };
  return { yen: 300 + t * 15 };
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

// rewards claimable right now (pass tiers reached but not claimed): for the menu badge
export function claimable() {
  const p = state();
  let n = 0;
  for (let t = 1; t <= tierOfXp(p.pass.xp); t++) n += (!p.pass.claimed.includes(t)) + (p.pass.gold && !p.pass.claimedGold.includes(t));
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

// ---------------------------------------------------------------- Rally Pass page
// A full-screen season page in the style of gacha-game passes: big showcase of the selected reward on the left,
// season header with the tier badge + XP bar on top, Rewards / Missions tabs, and a two-row reward track
// (Free above, Gold below) with the next milestone (every 10 tiers) pinned at its right end.
const DESC = {
  lucky: "Summons a racket that is always Rare or better.",
  spins: "Summons a racket at the Summon Altar.",
  yen: "Spend it on spins at the Summon Altar.",
};
const mainKind = (r) => (r.lucky ? "lucky" : r.spins ? "spins" : "yen");
function rewardName(r) {
  const parts = [];
  if (r.lucky) parts.push(`Lucky Spin ×${r.lucky}`);
  if (r.spins) parts.push(`Spin ×${r.spins}`);
  if (r.yen) parts.push(`¥${r.yen.toLocaleString()}`);
  return parts.join(" + ");
}
const rewardArt = (r, cls) => r.lucky ? iconEl("clover", cls) : r.spins ? iconEl(r.spins > 1 ? "shuttles" : "shuttle", cls) : h("span", { class: cls + " yenart" }, "¥");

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
    if (!sel) sel = { t: Math.min(TIERS, Math.ceil((tier + 1) / 10) * 10), gold: true };
    const scroll = page.querySelector(".pp-track")?.scrollLeft;
    page.innerHTML = "";

    const redraw = () => { onChange && onChange(); draw(); };
    const claim = (free, golds) => {
      update((q) => {
        for (const t of free) if (!q.pass.claimed.includes(t)) { q.pass.claimed.push(t); grant(q, tierReward(t)); }
        for (const t of golds) if (q.pass.gold && !q.pass.claimedGold.includes(t)) { q.pass.claimedGold.push(t); grant(q, goldReward(t)); }
      });
      sfx.summon(free.length + golds.length > 1 ? 2 : 1); redraw();
    };
    const buyGold = () => { if (profile().yen < GOLD_PRICE) return; update((q) => { q.yen -= GOLD_PRICE; q.pass.gold = true; }); sfx.summon(3); redraw(); };
    const status = (t, isGold) => {
      const got = (isGold ? p.pass.claimedGold : p.pass.claimed).includes(t);
      return got ? "got" : isGold && !gold ? "lockd" : t <= tier ? "ready" : "future";
    };

    // ---- header
    const xpK = maxed ? 1 : (xp % XP_PER_TIER) / XP_PER_TIER;
    const head = h("div", { class: "pp-head" },
      h("div", { class: "pp-title" }, h("div", { class: "pp-name" }, "Rally Pass"), h("div", { class: "pp-season" }, `${seasonName(now)} season · ends in ${untilText(end - now)}`)),
      h("div", { class: "pp-tabs" }, ...["Rewards", "Missions"].map((n, k) => h("button", { class: k === tab ? "on" : "", onclick: () => { tab = k; sfx.ui(); draw(); } }, n))),
      h("div", { class: "pp-lvl" },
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
        h("div", { class: "pp-art" }, h("div", { class: "pp-halo" }), rewardArt(sr, "pp-artico")),
        h("div", { class: "pp-tag" + (sel.gold ? " gold" : "") }, sel.gold ? "Gold track" : "Free track", h("span", {}, `Tier ${sel.t}`)),
        h("div", { class: "pp-iname" }, rewardName(sr)),
        h("div", { class: "pp-idesc" }, DESC[mainKind(sr)]),
        st === "ready" ? h("button", { class: "btn hot", onclick: () => (sel.gold ? claim([], [sel.t]) : claim([sel.t], [])) }, "Claim")
          : h("div", { class: "pp-state" }, st === "got" ? "Claimed" : st === "lockd" ? "Unlock the Gold track to claim" : `Reach tier ${sel.t}`));

      // ---- track
      const card = (t, isGold) => {
        const r = isGold ? goldReward(t) : tierReward(t), stt = status(t, isGold);
        const on = sel.t === t && sel.gold === isGold;
        return h("button", {
          class: `pp-card ${stt} ${mainKind(r)}` + (isGold ? " g" : "") + (on ? " sel" : ""), title: rewardName(r),
          onclick: () => { sfx.ui(); sel = { t, gold: isGold }; if (stt === "ready") { if (isGold) claim([], [t]); else claim([t], []); } else draw(); },
        }, rewardArt(r, "pp-cico"), h("div", { class: "pp-cnum" }, r.yen && !r.spins && !r.lucky ? r.yen.toLocaleString() : "×" + (r.lucky || r.spins)),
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
      // pinned at the end of the track: the next milestone (tier 10 / 20 / 30)
      const mt = Math.min(TIERS, Math.ceil((tier + 1) / 10) * 10), mr = goldReward(mt);
      const pin = h("button", { class: "pp-pin " + mainKind(mr), onclick: () => { sfx.ui(); sel = { t: mt, gold: true }; draw(); } },
        h("div", { class: "pp-pink" }, `Tier ${mt}`), rewardArt(mr, "pp-pico"), h("div", { class: "pp-pinn" }, rewardName(mr)));

      const openFree = [], openGold = [];
      for (let t = 1; t <= tier; t++) { if (!p.pass.claimed.includes(t)) openFree.push(t); if (gold && !p.pass.claimedGold.includes(t)) openGold.push(t); }
      const nOpen = openFree.length + openGold.length;
      main = h("div", { class: "pp-main" }, show,
        h("div", { class: "pp-right" },
          h("div", { class: "pp-goldbox" + (gold ? " on" : "") },
            h("div", {}, h("div", { class: "pp-gname" }, gold ? "Gold track unlocked" : "Gold track"),
              h("div", { class: "pp-gsub" }, gold ? "Every tier pays a second, bigger reward this season." : "A second, bigger reward on every tier. Paid for with Yen.")),
            gold ? null : h("button", { class: "btn gold", disabled: p.yen < GOLD_PRICE, onclick: buyGold }, h("div", {}, `Unlock · ¥${GOLD_PRICE.toLocaleString()}`), h("small", {}, `you have ¥${p.yen.toLocaleString()}`))),
          h("div", { class: "pp-trackrow" },
            h("div", { class: "pp-rows" }, h("div", { class: "pp-rl tn" }), h("div", { class: "pp-rl" }, "Free"), h("div", { class: "pp-rl g" }, "Gold")),
            track, pin),
          h("div", { class: "pp-foot" },
            h("span", { class: "muted" }, "Play matches and finish missions for XP. A new pass starts every month; unclaimed rewards are paid out then."),
            nOpen ? h("button", { class: "btn hot", onclick: () => claim(openFree, openGold) }, `Claim all (${nOpen})`) : null)));
    } else {
      // ---- missions
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const nextWeek = weekStart(now); nextWeek.setDate(nextWeek.getDate() + 7);
      const list = (title, items, key, rw, endsAt) => h("div", { class: "pp-mcol" },
        h("div", { class: "pp-mhead" }, h("span", {}, title), h("span", { class: "muted" }, `Resets in ${untilText(endsAt - Date.now())}`)),
        ...items.map((c) => {
          const def = BY_ID[c.id]; if (!def) return null;
          const target = def[key];
          return h("div", { class: "pp-mis" + (c.done ? " done" : "") },
            h("div", { class: "pp-mxp" }, h("b", {}, String(rw.xp)), h("small", {}, "XP")),
            h("div", { class: "pp-mtext" }, h("div", {}, def.text(target)),
              h("div", { class: "pp-mbar" }, h("i", { style: `width:${Math.min(1, c.n / target) * 100}%` }))),
            h("div", { class: "pp-mside" }, h("div", { class: "pp-mnum" }, `${c.n}/${target}`), h("div", { class: "pp-myen" }, c.done ? "Done" : `+¥${rw.yen}`)));
        }));
      main = h("div", { class: "pp-missions" },
        list("Daily missions", p.quests.daily, "d", DAILY, tomorrow),
        list("Weekly missions", p.quests.weekly, "w", WEEKLY, nextWeek),
        h("div", { class: "muted pp-mnote" }, "Missions pay out the moment you finish them. Every match also gives XP: more for wins and harder bots."));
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
    ...res.done.map((t) => h("div", { class: "endquest" }, "Challenge done: ", h("b", {}, t))),
    res.yen ? h("div", { class: "endquest" }, h("b", { class: "yen" }, `+¥${res.yen}`), " from challenges") : null);
}
