// Gym Challenge badge award (end screen, first win of a gym): the badge spins in over rays with sparks and a fanfare; a click (or
// BADGE_SPIN + 2 s) closes it and the "Items Obtained" pop-up shows what the gym paid (bossrewards.showRewards).
import { h } from "../ui.js";
import { GYMS, BADGE_SPIN } from "./config.js";
import { badgeSvg } from "./badges.js";
import { gymAudio } from "./audio.js";
import "./gym.css";

export function showBadgeAward(i, then) {
  const G = GYMS[i]; if (!G) { then?.(); return; }
  const badge = h("div", {}); badge.innerHTML = badgeSvg(i, 200, true); badge.append(h("i", { class: "gya-shine" }));
  const root = h("div", { class: "gyaward", style: `--gc:${G.color};--gc2:${G.color2};--bs:${BADGE_SPIN}s` }, h("div", { class: "gya-rays" }),
    h("div", { class: "gya-box" }, h("div", { class: "gya-badge" }, badge), h("small", {}, `Gym ${G.n} · ${G.type}`), h("h2", {}, G.badge),
      h("p", {}, `${G.leader}: "You earned it. Take this badge."`), h("em", {}, "Click to continue")));
  for (let k = 0; k < 18; k++) { const a = (k / 18) * Math.PI * 2, d = 160 + Math.random() * 140; root.append(h("i", { class: "gya-spark", style: `--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px;animation-delay:${0.9 + Math.random() * 0.4}s` })); }
  document.body.append(root);
  gymAudio.play("badge"); setTimeout(() => gymAudio.play("shine"), BADGE_SPIN * 600);
  let done = false;
  const close = () => { if (done) return; done = true; root.classList.add("out"); setTimeout(() => { root.remove(); then?.(); }, 380); };
  setTimeout(() => root.addEventListener("click", close), 700);
  setTimeout(close, (BADGE_SPIN + 2.4) * 1000);
}
