// Prank convene (owner, 2026-12-18): a random summon sometimes opens like the Cupidium convene (black screen, the three slow
// heartbeats from cupidconvene.js), then cuts to "get pranked lol" in white Comic Sans on black, then the normal reveal goes on.
import { sfx } from "./sfx.js";
import { h } from "./ui.js";

export const PRANK_CHANCE = 1 / 10000;   // per summon
const T = { beats: [0.9, 2.3, 3.7], fade: 4.6, text: 5.2, done: 8.2 };
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const seg = (t, a, b) => ease(Math.max(0, Math.min(1, (t - a) / (b - a))));

export function playPrankConvene() {
  return new Promise((res) => {
    const cv = h("canvas", { class: "hzc-cv" });
    const txt = h("div", { class: "prank-txt" }, "get pranked lol");
    const el = h("div", { class: "hzc prank" }, cv, txt); document.body.append(el);
    const g = cv.getContext("2d"), played = new Set();
    const size = () => { cv.width = innerWidth * Math.min(2, devicePixelRatio || 1); cv.height = innerHeight * Math.min(2, devicePixelRatio || 1); };
    size(); addEventListener("resize", size);
    let t = 0, last = performance.now();
    const frame = (now) => {
      t += Math.min(0.05, (now - last) / 1000); last = now;
      T.beats.forEach((a, i) => { if (t >= a && !played.has(i)) { played.add(i); sfx.cupBeat(i); } });
      const W = cv.width, H = cv.height; g.clearRect(0, 0, W, H);
      const on = seg(t, 0.25, 0.85) * (1 - seg(t, T.fade, T.fade + 0.4));
      if (on > 0) {   // same beat as cupidconvene.js: a quick swell and a smaller second one, then a long rest
        let b = 0; for (const a of T.beats) for (const [d, k] of [[0, 1], [0.3, 0.55]]) { const x = t - a - d; if (x > 0) b += k * Math.min(1, x / 0.09) * Math.exp(-Math.max(0, x - 0.09) * 5.5); }
        const s = H * 0.15 * (1 + 0.17 * b);
        g.save(); g.translate(W / 2, H / 2); g.scale(s, s); g.globalAlpha = on * (0.62 + 0.38 * Math.min(1, b));
        g.beginPath(); g.moveTo(0, 0.92); g.bezierCurveTo(-0.5, 0.48, -1.08, 0.08, -1.08, -0.4); g.bezierCurveTo(-1.08, -0.78, -0.8, -0.98, -0.53, -0.98); g.bezierCurveTo(-0.29, -0.98, -0.09, -0.85, 0, -0.62);
        g.bezierCurveTo(0.09, -0.85, 0.29, -0.98, 0.53, -0.98); g.bezierCurveTo(0.8, -0.98, 1.08, -0.78, 1.08, -0.4); g.bezierCurveTo(1.08, 0.08, 0.5, 0.48, 0, 0.92); g.closePath();
        g.shadowColor = "#ff4f93"; g.shadowBlur = H * (0.035 + 0.06 * Math.min(1, b)); g.fillStyle = "#ff4f93"; g.fill(); g.restore();
      }
      txt.style.opacity = t >= T.text ? "1" : "0";
      if (t >= T.done) { removeEventListener("resize", size); el.remove(); res(); return; }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}
