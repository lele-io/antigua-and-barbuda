// Pokémon Season catch sequence (every hit is a catch). Pacing from video/feel-notes.md:
// hit (hit-stop, stars) -> the Pokémon is pulled into the ball as light -> ball drops, close-up with turning rays ->
// shakes; "1 in N" climbs step by step (species, then × size, then × variant) with size / variant tags slammed in between ->
// the ball bursts open: silhouette -> colour, name typed, tier, income counting up, multipliers one at a time -> click to continue.
// Driven by update(dt) from the page loop; the page's camera reads focus / dist / height.
import * as THREE from "three";
import * as C from "./config.js";
import * as L from "./logic.js";
import { makeMon, glowSprite } from "../../pokemon/models.js";
import { sfx } from "../../pokemon/sfx.js";
import * as fx from "../../pokemon/fx.js";
import { dressVariant } from "./variants.js";

const $ = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const white = new THREE.MeshBasicMaterial({ color: "#ffffff" });
let raysTex = null;
function rays() {
  if (!raysTex) {
    const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d"), g = x.createRadialGradient(128, 128, 10, 128, 128, 128);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)");
    for (let i = 0; i < 14; i++) { x.save(); x.translate(128, 128); x.rotate((i / 14) * Math.PI * 2); x.beginPath(); x.moveTo(0, 0); x.lineTo(-14, 128); x.lineTo(14, 128); x.closePath(); x.fillStyle = g; x.globalAlpha = 0.55; x.fill(); x.restore(); }
    raysTex = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: raysTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  return s;
}
export const monName = (m) => [m.size !== "normal" ? L.SIZE_BY_ID[m.size].name : "", m.variant ? L.VARIANT_BY_ID[m.variant].name : "", L.SPECIES_BY_ID[m.species].name].filter(Boolean).join(" ");

export class CatchSeq {
  // o = { scene, parts, wild: {g, x, y, z}, ball (mesh), res (logic.catchAt result), groundY(x,z), onBanner(res), onDone() }
  constructor(o) {
    Object.assign(this, o);
    this.sp = L.SPECIES_BY_ID[o.res.species]; this.tier = this.sp.tier; this.ti = L.tierIndex(this.tier);
    this.F = C.FEEL.tier[this.tier]; this.col = C.TIERS[this.tier].color;
    this.focus = new THREE.Vector3(o.wild.x, o.wild.y + 1, o.wild.z); this.dist = 7; this.height = 3; this.world = 1;
    this.done = false; this.clicked = false; this.dom = []; this.objs = [];
    this.it = this.run(); this.it.next();
  }
  update(dt) { if (this.done) return; this.anim && this.anim(dt); const r = this.it.next(dt); if (r.done) this.finish(); }
  click() { this.clicked = true; }
  *wait(s) { let t = 0; while (t < s) t += yield; }
  *tw(s, fn) { let t = 0; fn(0); while (t < s) { t += yield; fn(Math.min(1, t / s)); } }
  keep(e) { this.dom.push(e); return e; }
  obj(o) { this.scene.add(o); this.objs.push(o); return o; }
  // the "1 in N" label climbs from a to b, one number per oddsStep, a tick each
  *climb(el, a, b, steps = 6) {
    if (b <= a) { el.textContent = "1 in " + L.fmtNum(b); return; }
    for (let i = 1; i <= steps; i++) {
      const v = Math.round(a * Math.pow(b / a, i / steps)); el.textContent = "1 in " + (v < 1e4 ? v.toLocaleString("en-US") : L.fmtNum(v));
      fx.punch(el); sfx.tick(i * 2 + Math.min(10, Math.log10(v) * 3)); yield* this.wait(C.FEEL.oddsStep);
    }
  }

  *run() {
    const W = this.wild, b = this.ball, F = this.F, P = this.parts, res = this.res;
    // ---- hit: hit-stop, stars, squash
    this.world = 0; sfx.impact(); fx.shake(0.25); fx.kick(6);
    P.emit(b.position.x, b.position.y, b.position.z, 14, { colors: ["#fff6a0", "#ffffff", "#ffd23d"], speed: 6, size: 0.4, life: 0.5, gravity: 3 });
    const s0 = W.g.scale.x; W.g.scale.set(s0 * 1.25, s0 * 0.7, s0 * 1.25);
    this.focus.set(W.x, W.y + 1, W.z); this.dist = 6 + W.h; this.height = 2.5 + W.h * 0.5;
    yield* this.wait(C.FEEL.hitstop);
    this.world = 1;
    // ---- pulled into the ball as light
    const swap = []; W.g.traverse((o) => { if (o.isMesh && o.material?.blending !== THREE.AdditiveBlending) { swap.push([o, o.material]); o.material = white; } });
    sfx.suck(); const bp = b.position.clone(); bp.y = Math.max(bp.y, W.y + W.h * 0.6 + 0.4); const wp = W.g.position.clone();
    b.userData.lid.rotation.x = -1.2;
    yield* this.tw(C.FEEL.suck, (k) => {
      const e = k * k; W.g.scale.setScalar(s0 * (1 - e) + 0.001); W.g.position.lerpVectors(wp, bp, e); b.position.lerp(bp, 0.2);
      if (Math.random() < 0.6) P.emit(W.g.position.x, W.g.position.y + W.h * 0.4 * (1 - e), W.g.position.z, 2, { color: "#ffffff", speed: 1, size: 0.3, life: 0.3, gravity: 0 });
    });
    W.g.visible = false; for (const [o, m] of swap) o.material = m; W.g.scale.setScalar(s0); W.g.position.copy(wp);
    b.userData.lid.rotation.x = 0; sfx.snap(); fx.flash("#ffffff", 0.18, 0.35);
    // ---- drop + bounce
    const gy = this.groundY(bp.x, bp.z) + b.userData.r;
    yield* this.tw(C.FEEL.drop, (k) => { const bounce = Math.abs(Math.sin(k * Math.PI * 2.5)) * (1 - k) * 0.8; b.position.set(bp.x, gy + (bp.y - gy) * Math.pow(1 - k, 2) * (k < 0.4 ? 1 : 0) + bounce, bp.z); });
    b.position.y = gy; sfx.bounce(0.8);
    // ---- close-up: rays + the odds label
    this.focus.set(bp.x, gy + 0.2, bp.z); this.dist = 2.4; this.height = 0.8;
    const ray = this.obj(rays()); ray.position.set(bp.x, gy + 0.15, bp.z); ray.scale.setScalar(2.6); ray.material.color.set(this.ti >= 3 ? this.col : "#ffffff");
    this.anim = (dt) => { ray.material.rotation += dt * 0.6; ray.material.opacity = Math.min(0.8, ray.material.opacity + dt); };
    const box = this.keep($("div", "ps-odds")), oddsEl = $("b", "", ""), tagEl = $("div", "ps-tags"); box.append(oddsEl, tagEl); fx.fxLayer().append(box);
    let shown = Math.min(res.odds[0], C.TIERS.common.odds);   // starts low, climbs to the real odds (rarer = longer climb)
    oddsEl.textContent = "1 in " + shown;
    // ---- shakes, with the odds climbing and the tags slammed in between
    const steps = [["sp", res.odds[0]]]; if (res.odds[1] > 1) steps.push(["size", res.odds[0] * res.odds[1]]); if (res.odds[2] > 1) steps.push(["var", res.total]);
    const shakes = Math.max(F.shakes, steps.length);
    if (F.vig) fx.vignette(F.vig);
    let beat = 0; const heart = F.heart;
    for (let i = 0; i < shakes; i++) {
      const tilt = [0.3, 0.45, 0.6][Math.min(2, i)];
      yield* this.tw(0.55, (k) => { b.rotation.z = Math.sin(k * Math.PI * 2) * tilt * (1 - k * 0.3); b.position.x = bp.x + Math.sin(k * Math.PI * 2) * 0.05; });
      b.rotation.z = 0; sfx.click(i); fx.shake(0.04 * (i + 1));
      this.height += F.push * 0.15; this.dist -= F.push * 0.2;
      const st = steps[i];
      if (st) {
        if (st[0] === "size") { const t = fx.slam(L.SIZE_BY_ID[res.size].name.toUpperCase() + "!", "ps-tag", 0, "#ffd23d"); tagEl.append(t); sfx.slam(); }
        if (st[0] === "var") { const v = L.VARIANT_BY_ID[res.variant]; const t = fx.slam(v.name.toUpperCase() + "!", "ps-tag", 0, v.color); tagEl.append(t); sfx.slam(); }
        yield* this.climb(oddsEl, shown, st[1], st[0] === "sp" ? Math.min(10, 2 + this.ti * 2) : 5); shown = st[1];
      }
      let g = 0; while (g < F.gap) { const d = yield; g += d; beat += d; if (heart && beat > 0.45) { beat = 0; sfx.heartbeat(); fx.punch(oddsEl); } }
    }
    oddsEl.textContent = "1 in " + (res.total < 1e4 ? res.total.toLocaleString("en-US") : L.fmtNum(res.total));
    // ---- burst open: silhouette -> colour
    if (this.ti >= 4) { yield* this.wait(0.35); }   // near silence before the biggest reveals
    fx.vignette(0); fx.flash(this.ti >= 6 ? "#ffd23d" : "#ffffff", 0.3, 0.95); sfx.burst(); fx.shake(0.2 + this.ti * 0.06);
    b.userData.lid.rotation.x = -1.6; P.emit(bp.x, gy + 0.3, bp.z, 30 + this.ti * 15, { colors: ["#ffffff", this.col, "#ffd23d"], speed: 7, size: 0.35, life: 0.8, gravity: 2 });
    const size = L.SIZE_BY_ID[res.size], disp = Math.min(size.scale, 2.2 / Math.max(0.35, this.sp.h));
    const mon = this.obj(makeMon(this.sp, disp, ["shiny", "dark", "light"].includes(res.variant) ? res.variant : null)); dressVariant(mon, res.variant);
    mon.position.set(bp.x, gy - b.userData.r, bp.z + 0.4); mon.rotation.y = Math.atan2(this.camPos.x - bp.x, this.camPos.z - bp.z);
    const H = mon.userData.h; this.focus.set(bp.x, gy + H * 0.5, bp.z); this.dist = 2.2 + H * 1.5; this.height = 0.4 + H * 0.35;
    ray.position.y = gy + H * 0.5; ray.scale.setScalar(2.5 + H * 2.2); b.visible = false;
    const sw = []; mon.traverse((o) => { if (o.isMesh && o.material?.blending !== THREE.AdditiveBlending) { sw.push([o, o.material]); o.material = white; } });
    if (this.ti >= 4) { const a = this.obj(glowSprite(this.col, H * 3, 0.55)); a.position.set(bp.x, gy + H * 0.5, bp.z); }
    let t = 0; this.anim = (dt) => { t += dt; ray.material.rotation += dt * 0.5; ray.material.opacity = 0.8; mon.userData.anim?.(t); mon.position.y = gy - b.userData.r + Math.abs(Math.sin(t * 3)) * 0.05; mon.rotation.y += Math.sin(t) * dt * 0.2; };
    yield* this.wait(0.45);
    for (const [o, m] of sw) o.material = m;
    sfx.jingle(Math.min(5, this.ti)); fx.flash(this.col, 0.25, 0.25);
    if (this.ti >= 2) fx.confetti([0, 0, 40, 80, 150, 200, 260][this.ti], [this.col, "#ffffff", "#ffd23d"]);
    if (C.FEEL.bannerTiers.includes(this.tier)) this.onBanner?.(res);
    // ---- the card: name typed, tier, income + multipliers one at a time
    box.remove();
    const card = this.keep($("div", "ps-card" + (this.ti >= 4 ? " big" : ""))); card.style.setProperty("--c", this.col);
    const nm = $("b", "ps-name"), tl = $("div", "ps-tier", C.TIERS[this.tier].name + " · " + C.BIOMES[L.BIOME_INDEX[this.sp.biome]].name), od = $("div", "ps-co", "1 in " + L.fmtNum(res.total));
    const inc = $("div", "ps-inc"), mul = $("div", "ps-mul"), hint = $("div", "ps-hint", "Click to continue");
    if (res.variant === "rainbow") nm.classList.add("rainbow");
    card.append(nm, tl, od, inc, mul); fx.fxLayer().append(card);
    this.clicked = false; let skip = false;
    const name = monName(res).toUpperCase();
    for (let i = 1; i <= name.length; i++) { nm.textContent = name.slice(0, i); if (i % 2) sfx.type(); yield* this.wait(C.FEEL.typeStep); if (this.clicked) { nm.textContent = name; skip = true; break; } }
    const base = L.baseIncome(this.sp), lines = [["Base", base]];
    if (size.mult !== 1) lines.push([size.name, size.mult, true]); if (res.variant) lines.push([L.VARIANT_BY_ID[res.variant].name, L.VARIANT_BY_ID[res.variant].mult, true]);
    let run = base; inc.textContent = "+" + L.fmtNum(base) + "/s";
    for (const [lab, v, isMul] of lines.slice(1)) {
      if (!skip) yield* this.wait(C.FEEL.lineGap);
      const chip = $("span", "", lab + " ×" + v); mul.append(chip); fx.punch(chip); sfx.coin(mul.children.length);
      const a = run; run *= v; if (!skip) yield* this.tw(0.4, (k) => { inc.textContent = "+" + L.fmtNum(a + (run - a) * k) + "/s"; });
    }
    inc.textContent = "+" + L.fmtNum(res.income) + "/s"; fx.punch(inc);
    card.append(hint);
    { let w = 0; this.clicked = false; while (!this.clicked || w < (skip ? 0.2 : C.FEEL.skipAfter * 0.5)) w += yield; }
    // ---- exit
    sfx.ui();
  }
  finish() {
    if (this.done) return; this.done = true;
    for (const e of this.dom) e.remove(); for (const o of this.objs) { o.removeFromParent(); }
    fx.vignette(0); this.onDone?.();
  }
}
