// Clip trimmer (owner 2026-12-18: "like Medal where you can edit trim clips"), shared by match clips (replay.js) and Steel Ball Run
// replays (sbr/show.js). A timeline of the whole recording with a start and an end handle; the part between them is what the clip keeps.
// Trimming never deletes frames: the clip stores `cut` = [start, end] and plays only that part, so it can be trimmed again or untrimmed.
// The preview loops the kept part. Keys: I = start here, O = end here, Space / K = play / pause.
// p: { dur, a, b, getT(), seek(t), paused(), setPaused(on), onSave(a, b) (may be async), onCancel(), saveLabel, title }
import { h } from "./ui.js";

const MIN = 1;   // shortest clip, seconds
const fmt = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60), x = s - m * 60; return `${m}:${x < 10 ? "0" : ""}${x.toFixed(1)}`; };

export function trimmer(p) {
  const dur = Math.max(MIN, p.dur);
  let a = Math.max(0, Math.min(dur - MIN, p.a ?? 0)), b = Math.max(a + MIN, Math.min(dur, p.b ?? dur)), drag = null, busy = false;
  const sel = h("div", { class: "tr-sel" }), ha = h("div", { class: "tr-h a" }, h("i")), hb = h("div", { class: "tr-h b" }, h("i")), ph = h("div", { class: "tr-ph" });
  const ticks = h("div", { class: "tr-ticks" }, ...Array.from({ length: Math.min(60, Math.floor(dur)) + 1 }, (_, i) => { const s = (i / Math.min(60, Math.floor(dur))) * dur; return h("i", { style: `left:${(s / dur) * 100}%` }); }));
  const line = h("div", { class: "tr-line" }, ticks, h("div", { class: "tr-shade l" }), sel, h("div", { class: "tr-shade r" }), ha, hb, ph);
  const info = h("div", { class: "tr-info" }), play = h("button", { class: "tr-b play" }, "▶");
  const save = h("button", { class: "btn hot tr-save" }, p.saveLabel || "Save clip");
  const el = h("div", { class: "trim" },
    h("div", { class: "tr-top" }, h("b", {}, p.title || "Trim clip"), info),
    line,
    h("div", { class: "tr-row" }, play,
      h("button", { class: "tr-b", title: "I", onclick: () => setA(p.getT()) }, "Start here ", h("kbd", {}, "I")),
      h("button", { class: "tr-b", title: "O", onclick: () => setB(p.getT()) }, "End here ", h("kbd", {}, "O")),
      h("button", { class: "tr-b", onclick: () => { a = 0; b = dur; draw(); } }, "Reset"),
      h("span", { class: "tr-sp" }),
      h("button", { class: "btn tr-cancel", onclick: () => { stop(); p.onCancel?.(); } }, "Cancel"), save));
  const setA = (t) => { a = Math.max(0, Math.min(b - MIN, t)); if (p.getT() < a) p.seek(a); draw(); };
  const setB = (t) => { b = Math.min(dur, Math.max(a + MIN, t)); if (p.getT() > b) p.seek(a); draw(); };
  const x2t = (x) => { const r = line.getBoundingClientRect(); return Math.max(0, Math.min(1, (x - r.left) / r.width)) * dur; };
  const pct = (t) => `${(t / dur) * 100}%`;
  const draw = () => {
    ha.style.left = pct(a); hb.style.left = pct(b); sel.style.left = pct(a); sel.style.width = pct(b - a);
    line.querySelector(".l").style.width = pct(a); const r = line.querySelector(".r"); r.style.left = pct(b); r.style.width = pct(dur - b);
    info.textContent = `${fmt(a)} – ${fmt(b)}  ·  ${fmt(b - a)} long${a > 0.05 || b < dur - 0.05 ? `  (was ${fmt(dur)})` : ""}`;
  };
  line.addEventListener("pointerdown", (e) => {
    e.preventDefault(); line.setPointerCapture(e.pointerId); const t = x2t(e.clientX), px = line.getBoundingClientRect().width / dur;
    drag = e.target.closest(".tr-h.a") ? "a" : e.target.closest(".tr-h.b") ? "b" : Math.abs(t - a) * px < 10 ? "a" : Math.abs(t - b) * px < 10 ? "b" : "ph";
    if (drag === "ph") p.seek(t); else p.setPaused(true);
  });
  line.addEventListener("pointermove", (e) => { if (!drag) return; const t = x2t(e.clientX); if (drag === "a") { setA(t); p.seek(a); } else if (drag === "b") { setB(t); p.seek(b); } else p.seek(t); });
  line.addEventListener("pointerup", () => { if (drag === "a" || drag === "b") p.seek(a); drag = null; });
  const toggle = () => { if (p.paused()) { const t = p.getT(); if (t < a || t >= b - 0.05) p.seek(a); p.setPaused(false); } else p.setPaused(true); };
  play.onclick = toggle;
  save.onclick = async () => {
    if (busy) return; busy = true; save.disabled = true; save.textContent = "Saving…";
    try { await p.onSave(a, b); stop(); } catch (e) { busy = false; save.disabled = false; save.textContent = e?.message || "Could not save: try again"; }
  };
  const key = (e) => {
    if (e.target.closest?.("input, textarea")) return; const c = e.code;
    if (c === "KeyI") setA(p.getT()); else if (c === "KeyO") setB(p.getT()); else if (c === "Space" || c === "KeyK") toggle(); else return;
    e.preventDefault(); e.stopImmediatePropagation();
  };
  addEventListener("keydown", key, true);
  let raf = 0;
  const tick = () => {
    if (!el.isConnected && raf > 1) return stop(); raf++;
    const t = p.getT(); if (!p.paused() && !drag && t >= b) p.seek(a);   // the preview loops the kept part
    ph.style.left = pct(Math.min(dur, t)); play.textContent = p.paused() ? "▶" : "❚❚";
    requestAnimationFrame(tick);
  };
  const stop = () => { removeEventListener("keydown", key, true); };
  draw(); requestAnimationFrame(tick);
  return el;
}
