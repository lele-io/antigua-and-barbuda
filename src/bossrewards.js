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
    h("div", { class: "rw-box" }, h("div", { class: "rw-ic" }, r.icon()), r.count ? h("div", { class: "rw-n" }, "×" + Number(r.count).toLocaleString()) : null, h("i", { class: "rw-bar" })),
    h("div", { class: "rw-name" }, r.name), h("div", { class: "rw-sub2" }, r.sub)));
  const el = h("div", { class: "rwpop" },
    h("div", { class: "rw-rays" }),
    h("div", { class: "rw-head" }, h("i"), h("span", {}, "REWARDS OBTAINED"), h("i")),
    h("div", { class: "rw-sub" }, sub),
    h("div", { class: "rw-items" }, ...tiles),
    h("div", { class: "rw-tap" }, "Click anywhere to close"));
  let ready = false; setTimeout(() => (ready = true), 600);
  el.addEventListener("click", () => { if (!ready) return; sfx.ui(); el.classList.add("out"); setTimeout(() => { el.remove(); onDone?.(); }, 260); });
  document.body.append(el);
}
