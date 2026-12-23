// Prank convene (owner, 2026-12-18): a random summon sometimes opens like the Cupidium convene (black screen, the three slow
// heartbeats from cupidconvene.js), then cuts to "get pranked lol" in white Comic Sans on black, then the normal reveal goes on.
import { sfx } from "./sfx.js";
import { h, skipMark } from "./ui.js";

export const PRANK_CHANCE = 1 / 10000;   // per racket pulled
export const PRANK_SEEN = "rallyriot.cv1";   // account kv: this player had it, never again
const T = { beats: [0.9, 2.3, 3.7], fade: 4.6, text: 5.2, done: 9.2 };
const COLS = ["#ff4f93", "#ffd23d", "#4ab0ff", "#7dff8a", "#c77dff", "#ff8a3d", "#ffffff"];
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const seg = (t, a, b) => ease(Math.max(0, Math.min(1, (t - a) / (b - a))));

export function playPrankConvene() {
  return new Promise((res) => {
    let t = 0, last = performance.now(), over = false;
    const cv = h("canvas", { class: "hzc-cv" });
    const txt = h("div", { class: "prank-txt" }, "get pranked lol 😂");
    const el = h("div", { class: "hzc prank" }, cv, txt, skipMark(() => { removeEventListener("resize", size); el.remove(); over = true; res(); })); document.body.append(el);
    const g = cv.getContext("2d"), played = new Set(), bits = [];
    // confetti: two cannons from the bottom corners plus a rain from the top, all thrown at once when the text lands
    const throwConfetti = () => { const W = cv.width, H = cv.height, u = H / 600;
      for (let i = 0; i < 260; i++) { const side = i % 3, x = side === 2 ? Math.random() * W : side ? W + 10 : -10, y = side === 2 ? -20 - Math.random() * H * 0.4 : H + 10, a = side === 2 ? Math.PI / 2 : side ? -Math.PI / 2 - 0.25 - Math.random() * 0.6 : -Math.PI / 2 + 0.25 + Math.random() * 0.6, v = side === 2 ? 60 * u : (1100 + Math.random() * 700) * u;
        bits.push({ x, y, vx: Math.cos(a) * v + (side === 2 ? (Math.random() - 0.5) * 80 * u : 0), vy: Math.sin(a) * v, r: Math.random() * 6, vr: (Math.random() - 0.5) * 14, w: (6 + Math.random() * 8) * u, hh: (10 + Math.random() * 10) * u, c: COLS[i % COLS.length], f: Math.random() * 6 }); } };
    const size = () => { cv.width = innerWidth * Math.min(2, devicePixelRatio || 1); cv.height = innerHeight * Math.min(2, devicePixelRatio || 1); };
    size(); addEventListener("resize", size);
    const frame = (now) => {
      if (over) return;
      const dt = Math.min(0.05, (now - last) / 1000); t += dt; last = now;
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
      if (t >= T.text && !played.has("boom")) { played.add("boom"); throwConfetti(); sfx.cupBurst(); sfx.cupPetals(); }
      const dtc = dt, u = H / 600; for (const b of bits) { b.vy += 900 * u * dtc; b.vx *= 0.4 ** dtc; b.vy *= 0.4 ** dtc; b.x += b.vx * dtc; b.y += b.vy * dtc; b.r += b.vr * dtc; b.f += dtc * 9;
        g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.scale(Math.cos(b.f), 1); g.fillStyle = b.c; g.fillRect(-b.w / 2, -b.hh / 2, b.w, b.hh); g.restore(); }
      // the text spins in (two full turns while it grows), overshoots, then keeps wobbling and bouncing
      const k = Math.max(0, Math.min(1, (t - T.text) / 0.9)), out = 1 - (1 - k) ** 3, tt = t - T.text;
      const spin = (1 - out) * 720 + (k >= 1 ? Math.sin(tt * 5) * 8 : 0), sc = out * (1 + Math.sin(k * Math.PI) * 0.25) * (k >= 1 ? 1 + Math.sin(tt * 9) * 0.05 : 1), hue = (tt * 220) % 360;
      txt.style.opacity = t >= T.text ? String(Math.min(1, k * 3) * (1 - Math.max(0, Math.min(1, (t - T.done + 0.4) / 0.4)))) : "0";
      txt.style.transform = `rotate(${spin.toFixed(1)}deg) scale(${sc.toFixed(3)})`; txt.style.textShadow = t >= T.text ? `0 0 24px hsl(${hue.toFixed(0)} 100% 60%), 4px 4px 0 hsl(${((hue + 180) % 360).toFixed(0)} 100% 55%)` : "none";
      if (t >= T.done) { removeEventListener("resize", size); el.remove(); res(); return; }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}
