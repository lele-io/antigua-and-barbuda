// First-clear boss rewards (owner's ask): beating a boss for the first time makes its rewards CLAIMABLE (Play → Bosses card, or the
// end screen); claiming grants them and shows a full-screen "rewards obtained" reveal in the style of gacha-RPG claim screens
// (dark veil, ornamented title, square item tiles with a rarity bar, staggered pop-in, click anywhere to close).
// Rewards: the boss's technique, its signature weapon (racketReward), Yen (300 × the boss's Yen multiplier) and Technique Scrolls.
// Saves from before this existed already got the technique on their first win: those count as claimed (no double rewards).
import { BOSSES, BOSS_ORDER } from "./bosses.js";
import { SKILL, skillGlyph } from "./skills.js";
import { RACKET, RARITY } from "./rackets.js";
import { profile, update } from "./save.js";
import { item } from "./tickets.js";
import { racketIcon } from "./screens.js";
import { h } from "./ui.js";
import { sfx } from "./sfx.js";


export function bossRewards(id) {
  const B = BOSSES[id], S = B.special ? null : SKILL[B.skill], R = RACKET[B.racketReward], out = [];
  if (B.special) out.push({ name: "Lucky Spin", sub: "Summon", count: 3, color: RARITY.mythical.color, icon: () => item("lucky", 54), give: (q) => { q.lucky += 3; } });
  if (S) out.push({ name: S.name, sub: "Technique", color: RARITY[S.rarity]?.color || S.color, icon: () => skillGlyph(S.id, 54), give: (q) => { q.skills = q.skills || {}; q.skills[S.id] = 1; } });
  if (R) out.push({ name: R.name, sub: "Signature weapon", color: RARITY[R.rarity]?.color || R.accent, icon: () => racketIcon(R), give: (q) => { q.inv[R.id] = 1; } });
  const yen = Math.round(300 * (B.mult || 3) / 50) * 50, scrolls = B.level >= 0.95 ? 2 : 1;
  out.push({ name: "Yen", sub: "Currency", count: yen, color: RARITY.legendary.color, icon: () => item("yen", 54), give: (q) => { q.yen += yen; } });
  out.push({ name: "Technique Scroll", sub: "Summon", count: scrolls, color: RARITY.epic.color, icon: () => item("scroll", 54), give: (q) => { q.scrolls = (q.scrolls || 0) + scrolls; } });
  return out;
}

// Duplicate boss weapons (for Fuse): every refight win (once the weapon is yours) has SHARD_CHANCE to drop 1 shard of THAT boss
// (each boss has its own shards, p.shards = { bossId: n }); SHARDS_FOR shards make one copy. Tactical Holograms VI gives a copy too.
export const SHARDS_FOR = 20, SHARD_CHANCE = 0.5;
export const shardName = (id) => `${BOSSES[id]?.name || "Boss"} Shard`;
export function addShards(q, id, n = 1) {
  const R = BOSSES[id]?.racketReward; if (!R || !RACKET[R] || !(q.inv || {})[R]) return null;
  if (Math.random() >= SHARD_CHANCE) return null;
  q.shards = q.shards || {};
  let have = (q.shards[id] || 0) + n, made = 0;
  while (have >= SHARDS_FOR) { have -= SHARDS_FOR; made++; }
  q.shards[id] = have; if (made) q.inv[R] = (q.inv[R] || 0) + made;
  return { id, n, have, made, weapon: RACKET[R].name, name: shardName(id) };
}
export const shardsOf = (id, p = profile()) => (p.shards || {})[id] || 0;
// shard icon (owner: like AOT:R's titan shards): a faceted crystal splinter in the boss's color, glowing core + chip
export function shardIcon(id, size = 48) {
  const c = BOSSES[id]?.color || "#ffd166", e = document.createElement("span");
  e.className = "shardic"; e.style.cssText = `width:${size}px;height:${size}px;--sc:${c}`;
  e.innerHTML = `<svg viewBox="0 0 48 48"><defs><linearGradient id="sg-${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="${c}"/><stop offset="1" stop-color="#16121c"/></linearGradient></defs>
    <path d="M22 3l9 12-3 24-8 6-6-14z" fill="url(#sg-${id})" stroke="#fff8" stroke-width="1" stroke-linejoin="round"/>
    <path d="M22 3l-2 28 8 8 3-24z" fill="${c}" opacity=".55"/><path d="M22 3l-6 28 4 0z" fill="#fff" opacity=".35"/>
    <path d="M33 22l8 4-2 13-7 2 1-12z" fill="url(#sg-${id})" stroke="#fff6" stroke-width="1" stroke-linejoin="round"/>
    <path d="M12 30l-5 4 3 7 6 1z" fill="${c}" stroke="#fff5" stroke-width="1" stroke-linejoin="round"/></svg>`;
  return e;
}
// end-screen card for a shard drop: big glowing shard, the boss name, a progress bar toward the next duplicate
export function shardCard(s) {
  const B = BOSSES[s.id], pct = Math.round((s.made ? SHARDS_FOR : s.have) / SHARDS_FOR * 100), from = Math.round(Math.max(0, s.have - s.n) / SHARDS_FOR * 100);
  return h("div", { class: "shardcard" + (s.made ? " made" : ""), style: `--sc:${B?.color || "#ffd166"};--p0:${from}%;--p1:${pct}%` },
    h("div", { class: "sc-ic" }, shardIcon(s.id, 72), h("b", {}, "+" + s.n)),
    h("div", { class: "sc-txt" }, h("small", {}, "Shard dropped"), h("b", {}, s.name),
      h("div", { class: "sc-bar" }, h("i")),
      h("span", {}, s.made ? `Duplicate ${s.weapon} forged! Fuse it in the Loadout.` : `${s.have}/${SHARDS_FOR} toward a duplicate ${s.weapon}`)));
}

export function bossClaimable(id, p = profile()) {
  if (!(p.bossBeat || {})[id] || (p.bossClaimed || {})[id]) return false;
  const S = BOSSES[id].special ? null : SKILL[BOSSES[id].skill];
  return !(S && (p.skills || {})[S.id]);   // old saves got the technique automatically on the first win
}
export const anyBossClaimable = () => Object.keys(BOSSES).some((id) => bossClaimable(id));

export function claimBoss(id, onDone) {
  if (!bossClaimable(id)) return;
  const list = bossRewards(id);
  update((q) => { for (const r of list) r.give(q); q.bossClaimed = { ...(q.bossClaimed || {}), [id]: 1 }; });
  window.__game?.drawTopbar?.();   // Yen / scroll counts in the title-screen top bar
  showRewards(list, `${BOSSES[id].name} · First clear`, onDone);
}

export function showRewards(list, sub, onDone) {
  sfx.summon(4);
  const tiles = list.map((r, i) => h("div", { class: "rw-tile", style: `--rc:${r.color};--d:${0.35 + i * 0.12}s` },
    h("div", { class: "rw-box" }, h("div", { class: "rw-ic" }, r.icon()), r.count ? h("div", { class: "rw-n" }, "x" + Number(r.count).toLocaleString()) : null, h("i", { class: "rw-bar" })),
    h("div", { class: "rw-name" }, r.name), h("div", { class: "rw-sub2" }, r.sub)));
  const el = h("div", { class: "rwpop" },
    h("div", { class: "rw-rays" }),
    h("div", { class: "rw-band" }, h("span", {}, "Items Obtained")),
    sub ? h("div", { class: "rw-sub" }, sub) : null,
    h("div", { class: "rw-items" }, ...tiles),
    h("div", { class: "rw-tap" }, "Click anywhere to continue"));
  let ready = false; setTimeout(() => (ready = true), 600);
  el.addEventListener("click", () => { if (!ready) return; sfx.ui(); el.classList.add("out"); setTimeout(() => { el.remove(); onDone?.(); }, 260); });
  document.body.append(el);
}
