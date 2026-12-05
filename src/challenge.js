// Play → Challenge (owner's ask): The Ascendant (one boss with every boss technique), Boss Brawl (several bosses on the court at
// once) and Virtual Crisis (AOT:R-style modifiers that raise or lower the rewards; the full page is on Simulation).
import { h } from "./ui.js";
import { sfx } from "./sfx.js";
import { profile } from "./save.js";
import { BOSSES, BOSS_ORDER, bossLive } from "./bosses.js";
import { skillGlyph } from "./skills.js";
import { crisisBody, simState } from "./modes.js";
import { bossClaimable, claimBoss } from "./bossrewards.js";

const brawlPool = () => BOSS_ORDER.filter((id) => BOSSES[id] && bossLive(id) && !BOSSES[id].titans && !BOSSES[id].behind);

export function challengeTab(start) {
  const box = h("div", { class: "col chall", style: "gap:14px;align-items:stretch" });
  let brawl = [], crisis = { foe: "bot", level: 0.85, boss: brawlPool()[0], mods: [] }, open = "";
  const draw = () => {
    box.innerHTML = "";
    const A = BOSSES.omni, beat = (profile().bossBeat || {}).omni || 0, claim = bossClaimable("omni");
    // ---- The Ascendant
    box.append(h("div", { class: "chcard asc", style: `--bc:${A.color}` },
      h("div", { class: "ch-emb" }, ...A.omni.slice(0, 6).map((id) => skillGlyph(id, 18))),
      h("div", { class: "ch-mid" }, h("div", { class: "ch-tag" }, "Final boss"), h("b", {}, A.name, beat ? h("span", { class: "bk-won" }, " ✓") : null),
        h("div", { class: "muted" }, `${A.blurb} Includes the Founding Titan's Rumbling (no wall titans). Nightmare brain, random arena. ¥×${A.mult}.`)),
      claim ? h("button", { class: "btn hot", onclick: () => { sfx.ui(); claimBoss("omni", draw); } }, "Claim")
        : h("button", { class: "btn start", onclick: () => { sfx.ui(); start({ type: "casual", size: 1, level: A.level, boss: "omni" }); } }, "Fight")));
    // ---- Boss Brawl
    const pool = brawlPool();
    const brawlBox = h("div", { class: "chcard brawl" },
      h("div", { class: "ch-mid" }, h("div", { class: "ch-tag" }, "Several bosses at once"), h("b", {}, "Boss Brawl"),
        h("div", { class: "muted" }, "Pick 2 or 3 bosses (or roll random ones). They all take the court together; you get Expert bot teammates to even the numbers. Pays the bosses' average ×1.5."),
        h("div", { class: "seg wrap" }, ...pool.map((id) => h("button", { class: brawl.includes(id) ? "on" : "", style: `--bc:${BOSSES[id].color}`,
          onclick: () => { brawl = brawl.includes(id) ? brawl.filter((x) => x !== id) : [...brawl, id].slice(-3); sfx.ui(); draw(); } }, BOSSES[id].name)))),
      h("div", { class: "col", style: "gap:6px" },
        h("button", { class: "btn start", disabled: brawl.length < 2, onclick: () => start({ type: "casual", size: brawl.length, level: 0.85, bosses: [...brawl], boss: brawl[0], names: ["Your team", "The Bosses"], points: 15 }) }, `Fight ${brawl.length || ""}`),
        h("button", { class: "btn sm", onclick: () => { brawl = [...pool].sort(() => Math.random() - 0.5).slice(0, 2 + (Math.random() < 0.5 ? 1 : 0)); sfx.ui(); draw(); } }, "Random")));
    box.append(brawlBox);
    // ---- Virtual Crisis
    const vc = h("div", { class: "chcard crisis" + (open === "crisis" ? " open" : "") },
      h("div", { class: "ch-mid" }, h("div", { class: "ch-tag" }, "Modifiers"), h("b", {}, "Virtual Crisis"),
        h("div", { class: "muted" }, "Switch on harder modifiers for more Yen and XP, or easier ones for less. Weekly Crisis score on the Simulation page.")),
      open === "crisis" ? null : h("button", { class: "btn", onclick: () => { open = "crisis"; draw(); } }, "Set up"));
    box.append(vc);
    if (open === "crisis") box.append(crisisBody(crisis, simState(), (cfg) => { sfx.ui(); start({ type: "casual", ...cfg }); }, draw, null));
  };
  draw();
  return box;
}
