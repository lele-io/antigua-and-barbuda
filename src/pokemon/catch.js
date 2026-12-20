// The catch, beat by beat (timing after art-src/refs/pokemon-season/video/notes.md, numbers in FEEL in config.js).
// The result is decided BEFORE any of this runs (logic.attempt); the sequence only shows it.
// hit (hitstop, stars, squash) -> ball pops up + opens -> light beam, the Pokémon turns into a white silhouette and shrinks into the
// ball -> snap shut, drop, bounce -> big "1 in N" + size / variant tags -> 1..3 shakes (each tilts further, higher click; Epic vignette,
// Legendary+ slow motion, push-in, heartbeat, glowing ball, pulsing odds) -> CATCH (click, star burst, confetti, jingle, the Pokémon
// pops out as a silhouette then colours in, card with typed name + payout that counts up while the multipliers stack) or BREAK FREE
// (ball bursts, it hops out, shakes itself off, "womp").
// Driven by a generator: page.js calls update(dt) every frame and reads `world` (time scale for everything else), `focus` / `dist` (camera).
import * as THREE from "three";
import { FEEL, TIERS, TIER_ORDER } from "./config.js";
import * as L from "./logic.js";
import { sfx } from "./sfx.js";
import * as fx from "./fx.js";
import { groundY } from "./world.js";
import { glowSprite } from "./models.js";

const fmt = (n) => Math.round(n).toLocaleString("en-US");
const white = new THREE.MeshBasicMaterial({ color: "#ffffff" });
const easeOut = (k) => 1 - Math.pow(1 - k, 3), back = (k) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);

export class CatchSeq {
  // o = { scene, parts, mon (page's wild mon record), ball (mesh), ballDef, res ({odds, caught, pay}), name, onPay(pay), onBanner(), onDone(caught) }
  constructor(o) {
    Object.assign(this, o);
    const sp = L.SPECIES_BY_ID[o.mon.species];
    this.sp = sp; this.tier = sp.tier; this.ti = TIER_ORDER.indexOf(sp.tier); this.F = FEEL.tier[sp.tier]; this.col = TIERS[sp.tier].color;
    this.world = 1; this.focus = new THREE.Vector3(o.mon.x, 1, o.mon.z); this.dist = 7; this.done = false; this.clicked = false;
    this.dom = []; this.loop = null; this.swapped = null;
    this.it = this.run(); this.it.next();
  }
  update(dt) { if (this.done) return; this.loop && this.loop(dt); const r = this.it.next(dt); if (r.done) this.finish(); }
  click() { this.clicked = true; }
  *wait(s) { let t = 0; while (t < s) t += yield; }
  *tw(s, fn) { let t = 0; fn(0); while (t < s) { t += yield; fn(Math.min(1, t / s)); } }
  silhouette(on) {
    const g = this.mon.g;
    if (on && !this.swapped) { this.swapped = []; g.traverse((o) => { if (o.isMesh && !Array.isArray(o.material) && o.material.blending !== THREE.AdditiveBlending) { this.swapped.push([o, o.material]); o.material = white; } }); }
    if (!on && this.swapped) { for (const [o, m] of this.swapped) o.material = m; this.swapped = null; }
  }
  keep(e) { this.dom.push(e); return e; }

  *run() {
    const m = this.mon, g = m.g, b = this.ball, F = this.F, U = g.userData, s0 = U.scale, h = U.h;
    const gy = groundY(m.x, m.z), above = new THREE.Vector3(m.x, gy + h + 0.9, m.z), P = this.parts;
    // ---- hit: hitstop + stars + squash
    this.world = 0; sfx.impact(); fx.shake(FEEL.shake.hit); fx.kick(FEEL.fovKick);
    P.emit(b.position.x, b.position.y, b.position.z, FEEL.stars, { colors: ["#fff6a0", "#ffffff", "#ffd23d"], speed: 6, size: 0.4, life: 0.5, gravity: 3 });
    g.scale.set(s0 * 1.25, s0 * 0.7, s0 * 1.25);
    this.focus.set(m.x, gy + h * 0.5, m.z); this.dist = 5 + h * 1.6;
    yield* this.wait(FEEL.hitstop);
    this.world = 1;
    // ---- ball pops up above it and opens
    const from = b.position.clone();
    yield* this.tw(0.22, (k) => { b.position.lerpVectors(from, above, easeOut(k)); b.position.y += Math.sin(k * Math.PI) * 0.6; b.rotation.x *= 0.8; g.scale.set(s0 * (1.25 - 0.25 * k), s0 * (0.7 + 0.3 * k), s0 * (1.25 - 0.25 * k)); });
    b.rotation.set(0, 0, 0); b.lookAt(this.focus.x, b.position.y, this.focus.z + 10);
    sfx.pop();
    yield* this.tw(0.12, (k) => (b.userData.lid.rotation.x = -1.3 * k));
    // ---- light beam + white silhouette shrinking into the ball
    const beamLen = above.y - gy, beam = new THREE.Mesh(new THREE.CylinderGeometry(0.15, Math.max(0.6, h * 0.5), beamLen, 14, 1, true),
      new THREE.MeshBasicMaterial({ color: "#ffe9a0", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.set(m.x, gy + beamLen / 2, m.z); this.scene.add(beam); this.beam = beam;
    sfx.suck(); this.silhouette(true); fx.flash("#ffffff", 0.18, 0.35);
    const gp = g.position.clone();
    yield* this.tw(FEEL.suck, (k) => { const e = k * k; beam.material.opacity = Math.sin(k * Math.PI) * 0.35 + 0.05; g.scale.setScalar(s0 * (1 - e) + 0.001); g.position.lerpVectors(gp, above, e); g.rotation.y += 0.3; });
    g.visible = false; this.scene.remove(beam); beam.geometry.dispose(); beam.material.dispose(); this.beam = null;
    // ---- snap shut, drop, bounce
    sfx.snap(); yield* this.tw(0.08, (k) => (b.userData.lid.rotation.x = -1.3 * (1 - k)));
    const r = b.userData.r, floor = gy + r;
    yield* this.tw(FEEL.drop, (k) => (b.position.y = above.y + (floor - above.y) * k * k));
    sfx.bounce(1); fx.shake(0.08); P.emit(b.position.x, floor - r, b.position.z, 10, { color: "#e8dcc0", speed: 2, size: 0.3, life: 0.5, gravity: 2, spread: 0.3 });
    yield* this.tw(0.2, (k) => (b.position.y = floor + Math.sin(k * Math.PI) * 0.35));
    sfx.bounce(0.6);
    this.focus.set(b.position.x, floor, b.position.z); this.dist = 3.2;
    // ---- big "1 in N" + tags
    const odds = this.keep(fx.slam("", "odds" + (F.heart ? " pulse" : ""), 0, this.col));
    odds.append(Object.assign(document.createElement("b"), { textContent: "1 in " + fmt(this.res.odds) }), Object.assign(document.createElement("small"), { textContent: [TIERS[this.tier].name, this.sp.stage !== TIERS[this.tier].name && this.sp.stage, this.sp.name].filter(Boolean).join(" · ") }));
    if (this.ballDef.luck > 1) odds.append(Object.assign(document.createElement("em"), { textContent: `${this.ballDef.name} luck ×${this.ballDef.luck}` }));
    sfx.slam(); fx.shake(0.1);
    const tags = [];
    if (m.size !== "normal") { const z = L.SIZE_BY_ID[m.size]; tags.push([z.name.toUpperCase(), "#ffd23d"]); }
    if (m.variant) { const v = L.VARIANT_BY_ID[m.variant]; tags.push([v.name.toUpperCase(), { shiny: "#ffe36a", dark: "#b06aff", light: "#fff6c8" }[v.id]]); }
    for (const [t, c] of tags) { yield* this.wait(FEEL.tagGap); this.keep(fx.slam(t, "tag n" + this.dom.length, 0, c)); sfx.slam(); fx.shake(0.06); }
    // ---- suspense by tier
    if (F.vig) fx.vignette(F.vig, F.heart ? "#1a0820" : "#000");
    if (F.slow < 1) {
      this.world = F.slow; this.dist = 3.2 * (1 - F.push); b.userData.glow(this.col, 1.5);
      // glowing ball: a pulsing aura + sparkles rising around it (pulse kicks on every heartbeat)
      const aura = glowSprite(this.col, 1.4, 0.7); aura.position.copy(b.position); this.scene.add(aura); this.aura = aura; this.beat = 0;
      let st = 0;
      this.loop = (dt) => { this.beat = Math.max(0, this.beat - dt * 2.5); aura.scale.setScalar(1.3 + this.beat * 1.2 + Math.sin(performance.now() / 180) * 0.1); aura.position.copy(b.position);
        if ((st -= dt) < 0) { st = 0.06; this.parts.emit(b.position.x + (Math.random() - 0.5) * 1.2, b.position.y, b.position.z + (Math.random() - 0.5) * 1.2, 1, { colors: [this.col, "#ffffff"], speed: 0.3, up: 1.6, size: 0.22, life: 1, gravity: -0.4 }); } };
    }
    else if (F.push) this.dist = 3.2 * (1 - F.push);
    // ---- shakes (a break-free happens on a random shake; the result is already known)
    const n = this.res.caught ? F.shakes : 1 + Math.floor(Math.random() * F.shakes);
    for (let i = 0; i < n; i++) {
      yield* this.wait(i ? F.gap : F.gap * 0.6);
      if (F.heart) sfx.heartbeat();
      sfx.click(i); const tilt = FEEL.shakeTilt[Math.min(i, FEEL.shakeTilt.length - 1)];
      if (F.heart) { fx.punch(odds); b.userData.glow(this.col, 2 + i); this.beat = 1; fx.kick(2); }
      yield* this.tw(FEEL.shakeT, (k) => { b.rotation.z = Math.sin(k * Math.PI * 3) * tilt * (1 - k * 0.4); b.position.x = this.focus.x + Math.sin(k * Math.PI * 3) * tilt * 0.12; });
      b.rotation.z = 0; b.position.x = this.focus.x;
    }
    yield* this.wait(F.gap * 0.7);
    this.world = 1; this.loop = null; if (this.aura) { this.aura.removeFromParent(); this.aura = null; }
    if (this.res.caught) yield* this.caught(odds); else yield* this.brokeFree(odds);
  }

  *caught(odds) {
    const m = this.mon, g = m.g, b = this.ball, U = g.userData, P = this.parts, F = this.F;
    sfx.snap(); sfx.click(3); b.userData.glow(this.col, 3);
    P.emit(b.position.x, b.position.y + 0.2, b.position.z, 40 + this.ti * 15, { colors: [this.col, "#ffffff", "#ffd23d"], speed: 7, size: 0.45, life: 0.9, gravity: 2 });
    fx.flash(this.col, 0.35, this.ti >= 2 ? 0.6 : 0.3); fx.shake(FEEL.shake.catch);
    fx.confetti(FEEL.confetti[this.tier], [this.col, "#ffffff", "#ffd23d", "#ff6a8a", "#4ac0ff"]);
    sfx.jingle(this.ti);
    if (m.species === "arceus") { fx.flash("#ffd23d", 1.2, 1); sfx.arceus(); }
    odds.classList.add("away"); this.dom.slice(1).forEach((e) => e.classList.add("away"));
    fx.vignette(0);
    // the Pokémon pops back out above the ball as a silhouette, then colours in
    const show = new THREE.Vector3(b.position.x, b.position.y + 0.4, b.position.z), disp = Math.min(U.scale, 2.6 / Math.max(0.3, (U.h / U.scale)));
    g.visible = true; g.position.copy(show); g.rotation.y = 0;
    this.focus.set(show.x, show.y + disp * (U.h / U.scale) * 0.5, show.z); this.dist = 2.6 + disp * (U.h / U.scale) * 1.4;
    yield* this.tw(0.3, (k) => g.scale.setScalar(disp * back(k) + 0.001));
    yield* this.wait(FEEL.reveal);
    this.silhouette(false); sfx.pop(); fx.flash("#ffffff", 0.2, 0.4);
    P.emit(show.x, show.y + (U.h / U.scale) * disp * 0.5, show.z, 30, { colors: ["#ffffff", this.col], speed: 4, size: 0.35, life: 0.7, gravity: 0.5 });
    this.loop = (dt) => (g.rotation.y += dt * 0.8);
    // card: GOTCHA! + typed name + tier line + payout with stacking multipliers
    const card = this.keep(document.createElement("div")); card.className = "pkfx-catch t-" + this.tier; card.style.setProperty("--c", this.col);
    const head = document.createElement("small"); head.textContent = "GOTCHA!";
    const nm = document.createElement("b"), line = document.createElement("span"), pay = document.createElement("div"), mul = document.createElement("div"), hint = document.createElement("i");
    line.textContent = [TIERS[this.tier].name, this.sp.stage !== TIERS[this.tier].name && this.sp.stage].filter(Boolean).join(" · "); pay.className = "pay"; mul.className = "muls";
    card.append(head, nm, line, mul, pay); fx.fxLayer().append(card);
    yield* this.wait(0.15);
    yield* this.co(fx.typeText(nm, this.name, FEEL.typeStep, () => sfx.type()));
    // payout: base -> × size -> × variant
    const sz = L.SIZE_BY_ID[m.size], v = m.variant && L.VARIANT_BY_ID[m.variant];
    let val = TIERS[this.tier].pay; pay.textContent = "₽ 0";
    yield* this.co(fx.rollNumber(pay, 0, val, FEEL.countUp * 0.6, (x) => "₽ " + fmt(x), (i) => sfx.coin(i)));
    for (const [label, k] of [sz.mult !== 1 && [sz.name, sz.mult], v && [v.name, v.mult]].filter(Boolean)) {
      yield* this.wait(FEEL.lineGap);
      const chip = document.createElement("span"); chip.textContent = `${label} ×${k}`; mul.append(chip); sfx.slam(); fx.punch(chip);
      const nv = val * k; yield* this.co(fx.rollNumber(pay, val, nv, FEEL.countUp * 0.5, (x) => "₽ " + fmt(x), (i) => sfx.coin(i))); val = nv; fx.punch(pay);
    }
    pay.textContent = "₽ " + fmt(this.res.pay); pay.classList.add("final"); sfx.coin(6);
    this.onPay && this.onPay(this.res.pay);
    if (FEEL.bannerTiers.includes(this.tier)) { fx.banner(this.name, `${TIERS[this.tier].name.toUpperCase()} CATCH!`, this.col); this.onBanner && this.onBanner(); }
    // continue: commons / rares go on by themselves, Epic+ wait for a click
    hint.textContent = "Click to continue"; card.append(hint); this.clicked = false;
    { let t = 0; while (!this.clicked && (!F.auto || t < F.auto)) t += yield; }
    card.classList.add("away"); this.loop = null;
    sfx.pop(); P.emit(g.position.x, g.position.y + 0.3, g.position.z, 20, { color: "#ffffff", speed: 3, size: 0.4, life: 0.5, gravity: 0 });
    yield* this.tw(0.2, (k) => { g.scale.setScalar(disp * (1 - k) + 0.001); b.scale.setScalar(1 - k + 0.001); });
    g.visible = false; b.visible = false;
    yield* this.wait(0.2);
  }
  *brokeFree(odds) {
    const m = this.mon, g = m.g, b = this.ball, U = g.userData, P = this.parts, s0 = U.scale, gy = groundY(m.x, m.z);
    sfx.burst(); fx.shake(0.2);
    P.emit(b.position.x, b.position.y, b.position.z, 30, { colors: [this.ballDef.c1, "#ffffff", "#1c1c1c"], speed: 6, size: 0.35, life: 0.6, gravity: 8 });
    b.visible = false; odds.classList.add("away"); this.dom.slice(1).forEach((e) => e.classList.add("away")); fx.vignette(0);
    this.silhouette(false); g.visible = true; g.position.set(m.x, gy, m.z); g.rotation.set(0, 0, 0);
    this.focus.set(m.x, gy + U.h * 0.5, m.z); this.dist = 4 + U.h * 1.6;
    // hop out with overshoot
    yield* this.tw(0.35, (k) => { g.scale.setScalar(s0 * back(k) + 0.001); g.position.y = gy + Math.sin(k * Math.PI) * (0.6 + U.h * 0.3); });
    sfx.bounce(0.8); P.emit(m.x, gy, m.z, 12, { color: "#e8dcc0", speed: 2, size: 0.35, life: 0.5, gravity: 2, spread: 0.3 });
    // shake itself off
    sfx.womp();
    const t = this.keep(fx.slam("BROKE FREE!", "free", 0, "#ff8a6a"));
    const sub = document.createElement("small"); sub.textContent = `1 in ${fmt(this.res.odds)} · so close!`; t.append(sub);
    yield* this.tw(0.6, (k) => { g.rotation.z = Math.sin(k * Math.PI * 6) * 0.3 * (1 - k); g.scale.set(s0 * (1 + Math.sin(k * 30) * 0.05), s0, s0); });
    P.emit(m.x, gy + U.h * 0.8, m.z, 8, { color: "#8ad8ff", speed: 3, size: 0.25, life: 0.6, gravity: 6, additive: false });
    g.rotation.z = 0; g.scale.setScalar(s0);
    yield* this.wait(FEEL.freeWait);
    t.classList.add("away");
    yield* this.wait(0.2);
  }
  // wait for a promise inside the generator
  *co(p) { let d = false; p.then(() => (d = true)); while (!d) yield; }
  finish() {
    this.done = true; this.world = 1; fx.vignette(0); this.silhouette(false);
    if (this.beam) this.scene.remove(this.beam);
    if (this.aura) this.aura.removeFromParent();
    this.ball.removeFromParent();
    setTimeout(() => this.dom.forEach((e) => e.remove()), 400);
    this.onDone && this.onDone(this.res.caught);
  }
}
