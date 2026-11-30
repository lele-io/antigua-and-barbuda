import { iconEl } from "./icons.js";
// Yen and buying spins. Everything is stored in the local profile (save.js).
// (There is no separate Shop any more: spins are bought right in the Summon panel, see `buySpins`.)
import { h } from "./ui.js";
import { profile, update } from "./save.js";
import { sfx } from "./sfx.js";
import { recordMatch, passSummary } from "./pass.js";

export const PRICES = { spin: 250, spin10: 2250, lucky: 1200 };

// Bot difficulty multiplier for Yen (Easy / Normal / Hard / Expert = 0.2 / 0.3 / 0.4 / 0.85). Online matches pay ×1.5.
export function difficultyMult(cfg) {
  if (cfg.type === "online") return { mult: 1.5, label: "Online" };
  const l = cfg.level ?? 0.3;
  if (l >= 0.85) return { mult: 2.5, label: "Expert" };
  if (l >= 0.4) return { mult: 1.6, label: "Hard" };
  if (l >= 0.3) return { mult: 1, label: "Normal" };
  return { mult: 0.6, label: "Easy" };
}

// every match pays, win or lose. Winning, and winning by more, is what pays: the score margin dominates and a
// shutout gets a bonus. Long rallies / smashes only add a little (they used to outweigh the margin, so a close
// 11-3 with long rallies paid more than an 11-0 against the same bot).
export function payout(r, cfg) {
  const mine = r.myPoints ?? 0, theirs = (r.score?.[0] ?? 0) + (r.score?.[1] ?? 0) - mine;
  let yen;
  if (r.won) yen = 100 + Math.max(0, mine - theirs) * 12 + (theirs === 0 ? 60 : 0);
  else yen = 30 + mine * 5;
  yen += Math.min(10, r.stats.smashes) * 3 + Math.min(15, r.stats.longest);
  const { mult, label } = difficultyMult(cfg);
  return { yen: Math.round(yen * mult), mult, label };
}

// the buy row inside the Summon panel: Spin / 10 spins / Lucky spin + the free daily spin
export function buySpins(onBuy) {
  const box = h("div", { class: "col", style: "gap:10px" });
  const draw = () => {
    const p = profile(), today = new Date().toISOString().slice(0, 10);
    box.innerHTML = "";
    const buy = (label, sub, cost, fn, icon) => h("button", { class: "btn shopitem", disabled: p.yen < cost, onclick: () => { update((q) => { q.yen -= cost; fn(q); }); sfx.summon(0); onBuy(); draw(); } },
      iconEl(icon, "si-ico"), h("div", { class: "si-name" }, label), h("small", {}, sub), h("div", { class: "price" }, "¥" + cost.toLocaleString()));
    box.append(
      h("div", { class: "qhead" }, h("span", { class: "lbl" }, "Buy spins"), h("span", { class: "chip yen" }, "¥" + p.yen.toLocaleString())),
      h("div", { class: "shopgrid" },
        buy("Spin", "1 summon", PRICES.spin, (q) => q.spins++, "shuttle"),
        buy("10 spins", "10% off", PRICES.spin10, (q) => (q.spins += 10), "shuttles"),
        buy("Lucky spin", "Rare or better", PRICES.lucky, (q) => q.lucky++, "clover")),
      p.daily === today
        ? h("div", { class: "muted" }, "Free daily spin claimed · back tomorrow")
        : h("button", { class: "btn hot", style: "align-self:flex-start", onclick: () => { update((q) => { q.daily = today; q.spins++; }); sfx.summon(1); onBuy(); draw(); } }, "Claim free daily spin"));
  };
  draw();
  box.redraw = draw;
  return box;
}

export function matchRewards(r, cfg) {
  if (r.aborted) return null;
  const { yen, mult, label } = payout(r, cfg);
  update((p) => { p.yen += yen; });
  const mine = r.myPoints ?? 0, theirs = (r.score?.[0] ?? 0) + (r.score?.[1] ?? 0) - mine;
  const res = recordMatch({
    won: !!r.won, level: cfg.type === "online" ? null : cfg.level ?? 0.3, online: cfg.type === "online", size: cfg.size || 1,
    hits: r.stats.hits, smashes: r.stats.smashes, longest: r.stats.longest, myPoints: mine, margin: mine - theirs,
  });
  return h("div", { class: "endreward" },
    h("div", {}, h("b", {}, `+¥${yen.toLocaleString()}`), "earned", mult !== 1 ? h("span", { class: "chip mult" }, `${label} ×${mult}`) : null),
    passSummary(res));
}
