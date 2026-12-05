// Summon cutscene (owner: "a better summon animation like the one in WuWa"): an original take on the gacha shooting-star reveal.
// A night sky tilts up, a ring of light opens on the horizon, then a star falls into it. The color of its trail tells the best
// rarity before the result shows (gold = Legendary, prism = Transcendent). A ×10 adds smaller stars, one per extra pull, each in its
// own rarity color. The impact makes a shock ring, a light pillar and a flash. Click to jump to the impact, click again to end it.
// Canvas 2D on a full-screen overlay; no 3D scene needed.
import { h } from "./ui.js";

const T_FALL = 0.75, T_HIT = 2.1, T_END = 3.05;

// o = { color, prism, cols: [colors of the other pulls], onHit }
export function playConvene(host, o, done) {
  const cv = document.createElement("canvas");
  const box = h("div", { class: "cvn" }, cv, h("div", { class: "cvn-skip" }, "Click to skip"));
  host.append(box);
  const ctx = cv.getContext("2d");
  let W = 0, H = 0, dpr = 1;
  const size = () => { dpr = Math.min(2, devicePixelRatio || 1); W = cv.width = Math.round(innerWidth * dpr); H = cv.height = Math.round(innerHeight * dpr); };
  size(); addEventListener("resize", size);
  const rnd = Math.random;
  const stars = Array.from({ length: 260 }, () => ({ x: rnd(), y: rnd(), r: rnd() * 1.3 + 0.3, p: rnd() * 6 }));
  // the smaller stars of a multi-pull: start spread along the top, land around the ring
  const extra = (o.cols || []).slice(0, 9).map((col, i, a) => ({ col, sx: 0.15 + 0.7 * ((i + 0.5) / a.length) + (rnd() - 0.5) * 0.08, ex: (rnd() - 0.5) * 1.6, ey: (rnd() - 0.5) * 0.25, d: 0.1 + rnd() * 0.45 }));
  let t0 = performance.now(), hit = false, over = false;
  const colAt = (t) => (o.prism ? `hsl(${(t * 260) % 360} 100% 72%)` : o.color);
  const end = () => {
    if (over) return; over = true; removeEventListener("resize", size);
    if (!hit) { hit = true; o.onHit?.(); }
    box.classList.add("out"); setTimeout(() => { box.remove(); done(); }, 280);
  };
  box.addEventListener("click", () => { const t = (performance.now() - t0) / 1000; if (t < T_HIT - 0.05) t0 = performance.now() - (T_HIT - 0.05) * 1000; else end(); });
  // a falling star: bright head, long tapering tail, soft glow
  const meteor = (x0, y0, x1, y1, k, col, wd) => {
    const e = k * k * (3 - 2 * k) * 0.35 + k * k * 0.65;          // eases in: speeds up as it falls
    const x = x0 + (x1 - x0) * e, y = y0 + (y1 - y0) * e;
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l;
    const L = Math.min(W, H) * (0.25 + 0.55 * k);
    const g = ctx.createLinearGradient(x, y, x - ux * L, y - uy * L);
    g.addColorStop(0, "#ffffff"); g.addColorStop(0.08, col); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
    ctx.shadowColor = col; ctx.shadowBlur = 24 * dpr;
    ctx.strokeStyle = g; ctx.lineWidth = wd * dpr; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - ux * L, y - uy * L); ctx.stroke();
    ctx.lineWidth = wd * 0.35 * dpr; ctx.stroke();
    const hg = ctx.createRadialGradient(x, y, 0, x, y, wd * 4 * dpr); hg.addColorStop(0, "#fff"); hg.addColorStop(0.3, col); hg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(x, y, wd * 4 * dpr, 0, 7); ctx.fill();
    ctx.restore();
  };
  const frame = (now) => {
    if (over) return;
    const t = (now - t0) / 1000, col = colAt(t);
    const cx = W * 0.5, cy = H * 0.62, R = Math.min(W, H) * 0.17;
    // sky: deep blue at the horizon, black above; the view tilts up (stars drift down) until the impact
    const tilt = Math.min(t, T_HIT) * 0.035;
    const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#020309"); bg.addColorStop(0.62, "#141a36"); bg.addColorStop(1, "#06070f");
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#fff";
    for (const s of stars) {
      const y = ((s.y + tilt) % 1) * H;
      ctx.globalAlpha = 0.25 + 0.75 * Math.abs(Math.sin(s.p + t * 1.7)) * (1 - y / H * 0.6);
      ctx.beginPath(); ctx.arc(s.x * W, y, s.r * dpr, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // the ring on the horizon: opens, slowly turns, brightens as the star comes
    const open = Math.min(1, t / 0.7), glow = t < T_HIT ? Math.max(0, (t - T_FALL) / (T_HIT - T_FALL)) : 1;
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    const hz = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 3); hz.addColorStop(0, `rgba(160,190,255,${0.18 + 0.25 * glow})`); hz.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = hz; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = `rgba(220,230,255,${0.35 * open + 0.4 * glow})`; ctx.lineWidth = 1.6 * dpr;
    for (const [rx, ry, sp] of [[1.7, 0.42, 0.25], [1.15, 0.28, -0.4], [0.62, 0.15, 0.7]]) {
      ctx.beginPath(); ctx.ellipse(cx, cy, R * rx * open, R * ry * open, 0, 0, 7); ctx.stroke();
      // tick marks around each ring
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + t * sp; const px = cx + Math.cos(a) * R * rx * open, py = cy + Math.sin(a) * R * ry * open;
        ctx.beginPath(); ctx.arc(px, py, 1.6 * dpr, 0, 7); ctx.fillStyle = ctx.strokeStyle; ctx.fill(); }
    }
    ctx.restore();
    // the stars fall
    if (t > T_FALL && t < T_HIT) {
      const k = (t - T_FALL) / (T_HIT - T_FALL);
      for (const e of extra) { const kk = Math.min(1, Math.max(0, (k - e.d) / (1 - e.d))); if (kk > 0) meteor(W * e.sx, -H * 0.08, cx + e.ex * R, cy + e.ey * R, kk, e.col, 4); }
      meteor(W * 0.92, -H * 0.12, cx, cy, k, col, 9);
    }
    if (t >= T_HIT && !hit) { hit = true; o.onHit?.(); }
    // the impact: shock rings, a pillar of light, a flash in the star's color
    if (t >= T_HIT) {
      const k = t - T_HIT;
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      for (const [d, w] of [[0, 6], [0.12, 3]]) {
        const kk = Math.max(0, k - d), r = R * (0.4 + kk * 9);
        ctx.strokeStyle = col; ctx.globalAlpha = Math.max(0, 1 - kk * 1.3); ctx.lineWidth = w * dpr;
        ctx.beginPath(); ctx.ellipse(cx, cy, r * 1.6, r * 0.42, 0, 0, 7); ctx.stroke();
      }
      const pw = R * 0.5 * Math.max(0, 1 - k * 0.9);
      const pg = ctx.createLinearGradient(cx - pw, 0, cx + pw, 0); pg.addColorStop(0, "rgba(0,0,0,0)"); pg.addColorStop(0.5, col); pg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.globalAlpha = Math.max(0, 1 - k * 0.9); ctx.fillStyle = pg; ctx.fillRect(cx - pw, 0, pw * 2, cy);
      ctx.globalAlpha = 1; ctx.restore();
      const fl = Math.max(0, 1 - k * 1.8);
      if (fl > 0) { ctx.globalAlpha = fl * 0.85; ctx.fillStyle = col; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = fl * 0.6; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    }
    if (t >= T_END) return end();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return { skip: end };
}
