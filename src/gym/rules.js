// Gym Challenge court rules inside a Match (offline only; match.js makes one when opts.gym is set and there is no net).
// Generic hooks, all driven by RULES[gym] in config.js:
//   tick(dt)            rally clock -> seeded waves (logic.schedule / spotFor) -> telegraphed hazards; lifecycle + effects on players
//   acc / dashK / steer player.update: floor grip (slick / frost), dash start, paralysis jitter
//   botGoal / blindFor  bot.js: step out of telegraphs and fires, brake early on a slick floor, no re-read while the shuttle is hidden
//   shot(p, H)          match.computeShot: the Psychic bend (a seeded swerve solved by solveJuke, so it always lands inside)
//   hides()             match.render: the Ghost fade for the receiving team (shuttle + ground marker)
//   awkK(p)             match.gainAwk: Clair's second awakening
//   holdIntro()         match.tick: the leader card holds the intro (INTRO_T)
// Replays: every hazard spawn is recorded (`rec.event("gz", kind, x, z, n)`), ReplayDriver calls event() and replayTick() draws them.
import * as THREE from "three";
import { GYM, RULES, GYM_DEBUFF, INTRO_T, BOT_SEE, BOT_MARGIN, ROCK_FALL } from "./config.js";
import { schedule, spotFor, psychicShift, ghostFade, awkGain, avoid, inZone } from "./logic.js";
import { replayRule, hazardK } from "./replay.js";
import { DEBUFF } from "../skills.js";
import { simulate, solveJuke, COURT } from "../shuttle.js";
import { h } from "../ui.js";
import { toonRamp, outlineMaterial } from "../assets.js";
import { gymAudio } from "./audio.js";
import { badgeSvg, typeSvg } from "./badges.js";
import { gymProp } from "./props.js";
import "./gym.css";
import { E4_BY, E4_RULES, E4_DEBUFF, ITEMS, MIRROR_TINT } from "../elite/config.js";
import { mirrorMove } from "../elite/logic.js";
import { eliteCrest } from "../elite/art.js";

const PARALYZED = { name: "Paralyzed", color: "#ffd23d", dur: 2, fx: "40% slower, slow dash", m: { move: 0.6, dashCd: 2 } };
const WARN_SND = { strike: "warnZap", rock: "warnRock", hail: "warnHail", burn: "warnFire", poison: "warnPoison", mirror: "warnMirror" };
const basic = (c, op = 1, add = false) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthWrite: false, toneMapped: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });

// one shared frost texture (white crystal scratches on a soft disc)
let frostTex = null;
function frostTexture() {
  if (frostTex) return frostTex;
  const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d");
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, "rgba(235,250,255,0.85)"); g.addColorStop(0.7, "rgba(200,240,255,0.55)"); g.addColorStop(1, "rgba(200,240,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); x.strokeStyle = "rgba(255,255,255,0.9)"; x.lineWidth = 1.4;
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 14; i++) { const a = r() * 6.28, l = 20 + r() * 38; x.beginPath(); x.moveTo(64, 64); const ex = 64 + Math.cos(a) * l, ey = 64 + Math.sin(a) * l; x.lineTo(ex, ey);
    for (const b of [-0.6, 0.6]) { x.moveTo(64 + Math.cos(a) * l * 0.6, 64 + Math.sin(a) * l * 0.6); x.lineTo(64 + Math.cos(a) * l * 0.6 + Math.cos(a + b) * 9, 64 + Math.sin(a) * l * 0.6 + Math.sin(a + b) * 9); } x.stroke(); }
  frostTex = new THREE.CanvasTexture(c); frostTex.colorSpace = THREE.SRGBColorSpace; return frostTex;
}
// burning floor: animated noise flames (additive), radius 1
const FIRE_COL = { fire: ["vec3(0.9, 0.15, 0.02)", "vec3(1.0, 0.85, 0.3)"], poison: ["vec3(0.42, 0.08, 0.7)", "vec3(0.72, 1.0, 0.36)"] };
function fireMat(look = "fire") {
  const [c0, c1] = FIRE_COL[look] || FIRE_COL.fire;
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { t: { value: 0 }, k: { value: 0 } },
    vertexShader: `varying vec2 vU; void main(){ vU = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float t, k; varying vec2 vU;
      float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); }
      void main(){ float r = length(vU); if (r > 1.0) discard;
        float f = n(vU * 3.0 + vec2(0.0, -t * 2.2)) * 0.6 + n(vU * 7.0 + vec2(t * 0.7, -t * 3.5)) * 0.4;
        float edge = smoothstep(1.0, 0.55, r), hot = smoothstep(0.35, 0.95, f * edge + 0.15);
        vec3 c = mix(${c0}, ${c1}, hot);
        gl_FragColor = vec4(c * (0.6 + hot), (0.25 + hot * 0.75) * edge * k); }` });
}

export class GymRules {
  constructor(m, id, seed) {
    this.m = m; this.id = id; this.G = GYM[id] || E4_BY[id]; this.R0 = RULES[id] || E4_RULES[id]; this.round = m.opts.round || 0; this.R = replayRule(this.R0, this.round); this.hazK = hazardK(this.R0, this.round); this.leadAcc = 1; this.seed = seed >>> 0;   // (Elite Four members run on the same rules: elite/config.js)
    this.elite = !!this.G.elite; this.look = this.R.look || this.R.kind;
    this.replay = !!m.opts.replay;
    Object.assign(DEBUFF, GYM_DEBUFF, E4_DEBUFF); if (!DEBUFF.paralyzed) DEBUFF.paralyzed = PARALYZED;
    this.waves = this.replay ? [] : schedule(this.seed, this.R); this.wi = 0; this.rt = 0;
    this.haz = []; this.patches = []; this.ambT = 0; this.splT = 0; this.awkN = 0; this.wasAw = false; this.hidden = false;
    this.leader = m.players.find((q) => q.team === 1) || null;
    if (this.R.kind === "awaken" && this.leader && !this.replay) this.leader.awk = Math.max(this.leader.awk || 0, this.R.awk0);
    this.geo = { ring: new THREE.RingGeometry(0.9, 1, 48), disc: new THREE.CircleGeometry(1, 40), rock: new THREE.DodecahedronGeometry(1, 0), stone: new THREE.IcosahedronGeometry(0.16, 0) };
    this.rockMat = new THREE.MeshToonMaterial({ color: "#8a7a64", gradientMap: toonRamp() });
    this.iceMat = new THREE.MeshToonMaterial({ color: "#dff6ff", emissive: new THREE.Color("#6ac8ff"), emissiveIntensity: 0.4, gradientMap: toonRamp() });
    this.hud();
    if (!this.replay) this.showIntro();
  }

  // ---------------------------------------------------------------- HUD: the rule is always on screen
  hud() {
    const ui = this.m.ui; if (!ui?.root) return;
    const G = this.G;
    this.chip = h("div", { class: "gyrule", style: `--gc:${G.color};--gc2:${G.color2}` });
    this.chip.innerHTML = this.elite ? `<span class="gy-ic">${eliteCrest(G.n, 18)}</span><b>${G.n === 5 ? "Champion" : "Elite Four"} · ${G.leader}</b><span class="gy-rt">${G.rule}</span>`
      : `<span class="gy-ic">${typeSvg(G.id, 18)}</span><b>${G.type} Gym · ${G.leader}</b><span class="gy-rt">${G.rule}</span>`;
    if (this.R.kind === "mirror") { this.tint = h("div", { class: "e4tint", style: `--mt:${MIRROR_TINT}` }, h("div", { class: "e4t-tag" }, h("b", {}, "⇄"), h("span", {}, "LEFT ↔ RIGHT"))); ui.root.append(this.tint); }
    ui.root.append(this.chip);
  }
  showIntro() {
    const ui = this.m.ui; if (!ui?.root) return;
    const G = this.G;
    const el = this.introEl = h("div", { class: "gyintro" + (this.elite ? " e4" : ""), style: `--gc:${G.color};--gc2:${G.color2};--it:${INTRO_T}s` });
    if (this.elite) {   // Elite Four card: the seat instead of the gym number, the run's items for this fight instead of the badge
      const items = (this.m.opts.e4?.items || []).map((id) => ITEMS[id]).filter(Boolean), lives = this.m.opts.e4?.lives;
      el.innerHTML = `<div class="gyi-slab"><span class="gyi-type">${eliteCrest(G.n, 64)}</span><b>${G.type.toUpperCase()}</b><small>${G.n === 5 ? "CHAMPION" : `ELITE FOUR · ${G.n} OF 4`}</small></div>
      <div class="gyi-main"><small>${G.seat} · ${G.title}${this.m.opts.round ? ` · ROUND ${this.m.opts.round}` : ""}</small><h1>${G.leader}</h1><q>${G.taunt}</q>
        <div class="gyi-rule"><em>COURT RULE</em><span>${G.rule}</span></div></div>
      <div class="gyi-badge e4"><div class="gyi-bspin">${eliteCrest(G.n, 110, true)}</div><span>${items.length ? "This fight: " + items.map((I) => I.name).join(" + ") : "No item this fight"}${lives != null ? ` · ${lives} ${lives === 1 ? "life" : "lives"}` : ""}</span></div>`;
      ui.root.append(el);
      gymAudio.play("e4intro"); setTimeout(() => { gymAudio.play("slam"); this.m.fx?.shake(0.3); this.m.fovKick = Math.max(this.m.fovKick || 0, 9); }, 420);
      setTimeout(() => el.classList.add("out"), (INTRO_T - 0.45) * 1000);
      setTimeout(() => el.remove(), INTRO_T * 1000 + 200);
      return;
    }
    el.innerHTML = `<div class="gyi-slab"><span class="gyi-type">${typeSvg(G.id, 64)}</span><b>${G.type.toUpperCase()}</b><small>GYM ${G.n} OF 8</small></div>
      <div class="gyi-main"><small>${G.title}${this.m.opts.round ? ` · ROUND ${this.m.opts.round}` : ""}</small><h1>${G.leader}</h1><q>${G.taunt}</q>
        <div class="gyi-rule"><em>COURT RULE</em><span>${G.rule}</span></div></div>
      <div class="gyi-badge"><div class="gyi-bspin">${badgeSvg(G.n - 1, 120, true)}</div><span>Win the ${G.badge}</span></div>`;
    ui.root.append(el);
    gymAudio.play("intro"); setTimeout(() => { gymAudio.play("slam"); this.m.fx?.shake(0.25); this.m.fovKick = Math.max(this.m.fovKick || 0, 8); }, 380);
    setTimeout(() => el.classList.add("out"), (INTRO_T - 0.45) * 1000);
    setTimeout(() => el.remove(), INTRO_T * 1000 + 200);
  }
  holdIntro() { return !this.replay && this.m.stateT < INTRO_T; }

  // ---------------------------------------------------------------- the clock and the waves
  tick(dt) {
    const m = this.m, R = this.R;
    if (m.state === "rally") {
      this.rt += dt;
      while (this.wi < this.waves.length && this.rt >= this.waves[this.wi]) this.wave(this.wi++);
    }
    this.step(dt, true);
    // Ice: hail on everyone for the whole match (both teams), a light slow (lighter than Frost Lock)
    if (R.aura) for (const q of m.players) { const was = q.buffs[R.aura]; q.buffs[R.aura] = Math.max(was || 0, 0.5); if (!was) q.refreshD(); }
    // Dragon: count the leader's awakenings; after the first one the bar comes back part full
    if (R.kind === "awaken" && this.leader) {
      const aw = !!this.leader.buffs.awaken;
      if (aw && !this.wasAw) { this.awkN++; this.dragonRoar(); }
      if (!aw && this.wasAw && this.awkN < (R.times || 2)) this.leader.awk = Math.max(this.leader.awk || 0, R.awk0);
      this.wasAw = aw;
    }
    this.ambient(dt);
  }
  replayTick(dt) { this.step(dt, false); this.ambient(dt); }
  seek() { for (const H of this.haz) this.drop(H); this.haz = []; for (const P of this.patches) this.m.scene.remove(P.g); this.patches = []; }

  wave(n) {
    const m = this.m, R = this.R;
    if (R.kind === "mirror") { this.spawn("mirror", 0, 0, n); return; }   // Will: one event for the whole court (everyone swaps)
    // replay rounds: the extra waves only fall on your half; the leader's half keeps the normal rate
    this.leadAcc += 1 / this.hazK; const both = this.leadAcc >= 1; if (both) this.leadAcc -= 1;
    for (const side of [-1, 1]) {
      if (!both && this.leader && side === this.leader.side) continue;
      // the nearest player on that half (both halves get one: the rule hurts both teams)
      const on = m.players.filter((q) => q.side === side && !q.behind);
      const q = on.length ? on[Math.floor(n / 2) % on.length] : null;
      const spot = (k) => spotFor(this.seed, n + k * 997, side, R, q ? { x: q.pos.x, z: q.pos.z, vx: q.vel.x, vz: q.vel.z } : null, { halfL: COURT.halfL, halfW: COURT.halfW });
      let at = spot(0);
      const live = this.haz.filter((H) => H.kind === R.kind);
      // replay rounds: a boulder whose spot is taken lands on another one, so more of them really do fall
      if (this.round && R.kind === "rock") for (let k = 1; k < 8 && inZone(at[0], at[1], live.map((H) => ({ x: H.x, z: H.z, r: R.rockR * 2 })), 0); k++) at = spot(k);
      if (R.kind === "rock" && (live.length >= R.maxRocks || inZone(at[0], at[1], live.map((H) => ({ x: H.x, z: H.z, r: R.rockR * 2 })), 0))) continue;
      if (R.kind === "burn" && live.length >= R.maxZones) continue;
      this.spawn(R.kind, at[0], at[1], n);
    }
  }
  // a telegraph appears; `n` keeps the recorded event unique (replays)
  spawn(kind, x, z, n = 0) {
    const R = this.R, m = this.m, col = this.G.color;
    if (kind === "mirror") {   // Will: screen tint + chime now, the swap after warn s (no floor decal: it hits everyone)
      const H = { kind, x: 0, z: 0, n, t: 0, warn: R.warn, hit: false, done: false };
      this.haz.push(H); m.rec?.event("gz", kind, 0, 0, n);
      this.tint?.classList.add("warn"); gymAudio.play("warnMirror");
      m.ui?.pop("MIRROR INCOMING!", this.G.color);
      return H;
    }
    const H = { kind, x, z, n, t: 0, r: R.r, warn: R.warn, g: new THREE.Group(), hit: false, done: false };
    H.g.position.set(x, 0, z);
    // decal: an outer ring that pulses, a disc that fills up to the ring as the hit gets closer, a dark core (readable on any floor)
    H.ring = new THREE.Mesh(this.geo.ring, basic(col, 0.95)); H.fill = new THREE.Mesh(this.geo.disc, basic(col, 0.32)); H.core = new THREE.Mesh(this.geo.disc, basic("#140c18", 0.28));
    for (const o of [H.core, H.fill, H.ring]) { o.rotation.x = -Math.PI / 2; o.scale.setScalar(H.r); o.renderOrder = 6; H.g.add(o); }
    H.core.position.y = 0.055; H.fill.position.y = 0.06; H.ring.position.y = 0.065;
    if (kind === "rock") {   // a shadow under the falling boulder grows instead of a coloured fill
      H.fill.material.color.set("#120a06"); H.fill.material.opacity = 0.5;
      H.rock = gymProp("GymBoulder") || (() => { const g = new THREE.Group(), r = new THREE.Mesh(this.geo.rock, this.rockMat); r.scale.set(R.rockR, R.rockH * 0.55, R.rockR); r.position.y = R.rockH * 0.5; r.castShadow = true; const ol = new THREE.Mesh(this.geo.rock, outlineMaterial()); ol.userData.outline = true; r.add(ol); g.add(r); return g; })();
      H.rock.rotation.y = ((n * 2.39) % 6.28); H.rock.visible = false; H.g.add(H.rock);
    }
    if (kind === "hail") { H.stone = new THREE.Mesh(this.geo.rock, this.iceMat); H.stone.scale.setScalar(0.32); H.stone.visible = false; H.g.add(H.stone); }
    if (kind === "burn") { H.flame = new THREE.Mesh(this.geo.disc, fireMat(this.look)); H.flame.rotation.x = -Math.PI / 2; H.flame.position.y = 0.07; H.flame.scale.setScalar(H.r); H.flame.renderOrder = 7; H.g.add(H.flame); }
    m.scene.add(H.g); this.haz.push(H);
    m.rec?.event("gz", kind, x, z, n);
    // sound: louder when it is on your half
    const near = m.local ? Math.max(0.35, 1 - Math.hypot(m.local.pos.x - x, m.local.pos.z - z) / 14) : 0.6;
    gymAudio.play(WARN_SND[this.look] || WARN_SND[kind] || "warn", { v: near });
    if (m.local && Math.hypot(m.local.pos.x - x, m.local.pos.z - z) < H.r + 1.2) m.ui?.pop({ strike: "LIGHTNING! Move!", rock: "BOULDER! Move!", hail: "HAILSTONE!", burn: "FIRE! Get out!", poison: "POISON! Get out!" }[this.look === "poison" ? "poison" : kind] || "MOVE!", this.G.color);
    return H;
  }
  drop(H) { if (H.kind === "mirror") { this.tint?.classList.remove("warn", "on"); return; } this.m.scene.remove(H.g); if (H.col) { try { this.m.world.removeCollider(H.col, false); } catch (e) { /* world gone */ } H.col = null; } H.flame?.material.dispose(); }

  // every hazard's life: warn -> hit -> (rock stays / fire burns) -> gone. live = apply effects (not in replays)
  step(dt, live) {
    const m = this.m, R = this.R, now = m.clock();
    for (const H of this.haz) {
      H.t += dt;
      if (H.kind === "mirror") {   // telegraph -> swapped for dur s -> normal
        if (!H.hit && H.t >= H.warn) { H.hit = true; H.hitT = H.t; this.impact(H, live); }
        if (H.hit && H.t - H.hitT >= R.dur) { H.done = true; gymAudio.play("unmirror", { v: 0.7 }); }
        continue;
      }
      const k = Math.min(1, H.t / H.warn), pulse = 0.5 + 0.5 * Math.sin(now * (10 + k * 18));
      if (!H.hit) {
        H.fill.scale.setScalar(H.r * Math.max(0.08, k)); H.ring.material.opacity = 0.55 + 0.45 * pulse; H.ring.scale.setScalar(H.r * (1.06 - 0.06 * k));
        if (H.rock) { const fall = Math.max(0, 1 - (H.warn - H.t) / 0.4); H.rock.visible = fall > 0; H.rock.position.y = ROCK_FALL * (1 - fall * fall); H.rock.rotation.x = (1 - fall) * 2; }
        if (H.stone) { const fall = Math.max(0, 1 - (H.warn - H.t) / 0.32); H.stone.visible = fall > 0; H.stone.position.y = 10 * (1 - fall * fall) + 0.3; }
        if (H.flame) H.flame.material.uniforms.k.value = 0.12 + 0.1 * pulse;   // smouldering before it bursts
        if (H.t >= H.warn) { H.hit = true; H.hitT = H.t; this.impact(H, live); }
        continue;
      }
      const a = H.t - H.hitT;
      if (H.kind === "strike") { const f = Math.max(0, 1 - a / 0.5); H.ring.material.opacity = f; H.fill.material.opacity = 0.32 * f; H.core.material.opacity = 0.5 * f; if (a > 0.5) H.done = true; }
      if (H.kind === "hail") { H.g.visible = a < 0.3; if (a > 0.3) H.done = true; }
      if (H.kind === "rock") {
        H.ring.visible = H.fill.visible = H.core.visible = false;
        const left = R.stay - a;
        if (left < 0.6) { H.rock.scale.setScalar(Math.max(0.05, left / 0.6)); H.rock.position.y = -(1 - left / 0.6) * 0.4; if (!H.crumbled) { H.crumbled = true; gymAudio.play("crumble", { v: 0.6 }); m.fx.emit(new THREE.Vector3(H.x, 0.6, H.z), "#a89070", 26, 3, 0.6, 1, 8); } }
        if (left < 0.3 && H.col) { try { m.world.removeCollider(H.col, false); } catch (e) { /* */ } H.col = null; }
        if (left <= 0) H.done = true;
      }
      if (H.kind === "burn") {
        const left = R.burn - a, f = Math.min(1, a / 0.15) * Math.min(1, left / 0.5);
        H.flame.material.uniforms.t.value = now; H.flame.material.uniforms.k.value = Math.max(0, f);
        H.ring.material.opacity = 0.7 * f; H.fill.material.opacity = 0.12 * f;
        if ((H.emT = (H.emT || 0) - dt) <= 0) { H.emT = 0.12; m.fx.emit(new THREE.Vector3(H.x + (Math.random() - 0.5) * H.r, 0.2, H.z + (Math.random() - 0.5) * H.r), this.look === "poison" ? (Math.random() < 0.5 ? "#b06aff" : "#c8ff7a") : Math.random() < 0.5 ? "#ff8a2a" : "#ffd27a", 3, 1.2, 0.9, 3, -1.5); }
        if (live) for (const q of m.players) if (Math.hypot(q.pos.x - H.x, q.pos.z - H.z) < H.r && q.pos.y < 1.2) this.debuff(q, R.debuff, R.linger, a > 0.05 && !(q.buffs[R.debuff] > 0));
        if (left <= 0) H.done = true;
      }
    }
    for (const H of this.haz) if (H.done) this.drop(H);
    this.haz = this.haz.filter((H) => !H.done);
    for (const P of this.patches) { P.t += dt; const left = R.patch - P.t; P.m.material.opacity = 0.8 * Math.min(1, P.t / 0.2) * Math.min(1, left / 1); if (left <= 0) { m.scene.remove(P.g); P.done = true; } }
    if (this.patches.some((P) => P.done)) this.patches = this.patches.filter((P) => !P.done);
    // Ghost: wisps when the shuttle goes / comes back (the hidden state itself is drawn by match.render)
    const hid = this.hides();
    if (hid !== this.hidden) { this.hidden = hid; const sp = this.m.shuttleObj?.position; if (sp) { m.fx.emit(sp.clone(), this.G.color, 30, 3, 0.5); m.fx.ring(sp.clone(), this.G.color2, 1.4, 0.35, false); } gymAudio.play(hid ? "fade" : "unfade", { v: 0.7 }); }
  }

  impact(H, live) {
    const m = this.m, R = this.R, at = new THREE.Vector3(H.x, 0.1, H.z), col = this.G.color;
    if (H.kind === "mirror") {
      this.tint?.classList.remove("warn"); this.tint?.classList.add("on");
      gymAudio.play("mirror"); m.fx.shake(0.18); m.fovKick = Math.max(m.fovKick || 0, 5);
      m.ui?.banner?.("MIRRORED!", this.G.color, R.dur, "left and right are swapped");
      for (const q of m.players) if (!q.behind) { m.fx.ring(q.pos.clone().setY(0.1), this.G.color2, 1.8, 0.4, false); m.fx.emit(q.pos.clone().setY(1.2), this.G.color, 14, 3, 0.5); }
      return;
    }
    const near = m.local ? Math.max(0, 1 - Math.hypot(m.local.pos.x - H.x, m.local.pos.z - H.z) / 10) : 0.3;
    const hits = live ? m.players.filter((q) => Math.hypot(q.pos.x - H.x, q.pos.z - H.z) < H.r + 0.15 && !q.behind) : [];
    if (H.kind === "strike") {
      m.vfx.bolt(new THREE.Vector3(H.x + (Math.random() - 0.5) * 2, 16, H.z + (Math.random() - 0.5) * 2), at.clone().setY(0.1), "#fff6a0", 0.35);
      m.vfx.bolt(new THREE.Vector3(H.x, 14, H.z), at.clone().setY(0.1), col, 0.28);
      m.fx.emit(at.clone().setY(0.3), "#fff6a0", 60, 7, 0.45, 2, 6); m.fx.emit(at.clone().setY(0.2), col, 30, 4, 0.6, 1, 4); m.fx.ring(at, col, H.r * 2.6, 0.4);
      m.fx.shake(0.15 + 0.4 * near); if (near > 0.5) m.fovKick = Math.max(m.fovKick || 0, 6);
      this.flash(at, "#fff2a0", 6, 0.18);
      gymAudio.play("zap", { v: 0.5 + 0.5 * near }); gymAudio.play("thunder", { v: 0.6 });
      for (const q of hits) { for (const [k, d] of Object.entries(R.debuffs)) this.debuff(q, k, d, k === "paralyzed"); q.kick?.(0.25); }
    }
    if (H.kind === "rock") {
      H.rock.position.y = 0; H.rock.rotation.x = 0; H.rock.visible = true;
      m.fx.emit(at.clone().setY(0.3), "#b8a080", 50, 5, 0.7, 1.5, 9); m.fx.ring(at, "#e8d0a0", H.r * 2.8, 0.45); m.fx.shake(0.2 + 0.5 * near);
      if (near > 0.4) m.fovKick = Math.max(m.fovKick || 0, 5);
      gymAudio.play("rock", { v: 0.5 + 0.5 * near });
      if (live) {   // a solid boulder: Rapier blocks every character controller
        const RA = m.RAPIER; H.col = m.world.createCollider(RA.ColliderDesc.cylinder(R.rockH / 2, R.rockR).setTranslation(H.x, R.rockH / 2, H.z));
        for (const q of m.players) {   // anyone under it is shoved out (and flinches)
          const dx = q.pos.x - H.x, dz = q.pos.z - H.z, d = Math.hypot(dx, dz), need = R.rockR + 0.5;
          if (d >= need || q.behind) continue;
          const ux = d > 1e-3 ? dx / d : -Math.sign(H.x) || 1, uz = d > 1e-3 ? dz / d : 0, nx = H.x + ux * need, nz = H.z + uz * need;
          const t = q.body.translation(); q.body.setTranslation({ x: nx, y: t.y, z: nz }, true); q.body.setNextKinematicTranslation({ x: nx, y: t.y, z: nz });
          q.pos.x = nx; q.pos.z = nz; q.prevPos.x = nx; q.prevPos.z = nz; q.vel.x = ux * R.knock; q.vel.z = uz * R.knock;
          for (const [k, dd] of Object.entries(R.debuffs)) this.debuff(q, k, dd, true);
          q.kick?.(0.3);
        }
      }
    }
    if (H.kind === "hail") {
      m.fx.emit(at.clone().setY(0.3), "#eafaff", 40, 4, 0.5, 1.5, 9); m.fx.emit(at.clone().setY(0.2), "#8ae0ff", 18, 2.5, 0.6, 1, 6); m.fx.ring(at, "#ffffff", H.r * 2.4, 0.35);
      m.fx.shake(0.08 + 0.25 * near); gymAudio.play("hail", { v: 0.5 + 0.5 * near });
      for (const q of hits) this.debuff(q, "frostbit", R.debuffs.frostbit, true);
      // frost stays behind and is slippery (acc)
      if (this.patches.length >= R.maxPatches) { const old = this.patches.shift(); m.scene.remove(old.g); }
      const P = { x: H.x, z: H.z, r: R.patchR, t: 0, g: new THREE.Group() };
      P.m = new THREE.Mesh(this.geo.disc, new THREE.MeshBasicMaterial({ map: frostTexture(), transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
      P.m.rotation.x = -Math.PI / 2; P.m.rotation.z = H.n * 1.7; P.m.position.y = 0.045; P.m.scale.setScalar(R.patchR); P.m.renderOrder = 4;
      P.g.position.set(H.x, 0, H.z); P.g.add(P.m); m.scene.add(P.g); this.patches.push(P);
    }
    if (H.kind === "burn") {
      const P = this.look === "poison", c0 = P ? "#9a4ae0" : "#ff6a2a", c1 = P ? "#c8ff7a" : "#ffd27a";
      m.fx.emit(at.clone().setY(0.3), c0, 50, 5, 0.6, 3, -1); m.fx.emit(at.clone().setY(0.6), c1, 30, 3, 0.8, 4, -2); m.fx.ring(at, c0, H.r * 2.6, 0.45);
      m.fx.shake(0.1 + 0.3 * near); this.flash(at, P ? "#a65aff" : "#ff7a2a", 5, 0.3); gymAudio.play(P ? "poison" : "ignite", { v: 0.5 + 0.5 * near });
    }
  }
  // a gym debuff (each client its own player; offline = everyone), with the HUD chip + banner for the local player
  debuff(q, k, dur, announce) {
    const D = DEBUFF[k]; if (!D || q.buffs.armored) return;
    const was = q.buffs[k] > 0; q.buffs[k] = Math.max(q.buffs[k] || 0, dur); if (!was) q.refreshD();
    if (!announce) return;
    this.m.vfx.hitOn(q, D.color);
    if (q === this.m.local) { this.m.ui?.debuffHit?.(k); this.m.fx.shake(0.25); }
    if (k === "burned" && q === this.m.local) gymAudio.play("burn");
    if (k === "poisoned" && q === this.m.local) gymAudio.play("bubble");
  }
  flash(at, color, intensity, life) {
    const L = new THREE.PointLight(color, intensity, 12, 1.6); L.position.copy(at).setY(2); this.m.scene.add(L);
    const t0 = performance.now(); const fade = () => { const k = 1 - (performance.now() - t0) / (life * 1000); if (k <= 0) { this.m.scene.remove(L); return; } L.intensity = intensity * k; requestAnimationFrame(fade); }; requestAnimationFrame(fade);
  }
  dragonRoar() {
    const m = this.m, L = this.leader; if (!L) return;
    gymAudio.play("dragon"); m.fx.shake(0.6);
    m.ui?.banner(this.awkN > 2 ? "AWAKENS AGAIN!" : this.awkN >= 2 ? "SECOND AWAKENING!" : "DRAGON'S AWAKENING!", this.G.color, 1.6, this.awkN >= 2 ? `${this.G.leader} awakens again` : this.R.times > 2 ? `${this.G.leader} will awaken up to ${this.R.times} times` : `${this.G.leader} will awaken twice`);
  }
  // per-type life on the court (cheap: a few particles at a time)
  ambient(dt) {
    const m = this.m, id = this.id; this.ambT -= dt; this.splT -= dt;
    if (id === "water") for (const q of m.players) {   // splashes when running on the wet floor
      const sp = Math.hypot(q.vel.x, q.vel.z); if (!q.onGround || sp < 3.5 || Math.random() > this.R.splash) continue;
      m.fx.emit(new THREE.Vector3(q.pos.x, 0.08, q.pos.z), Math.random() < 0.5 ? "#bff0ff" : "#3aa8ff", 5, 1.6, 0.35, 1.5, 9);
      if (q === m.local && this.splT <= 0) { this.splT = 0.32; gymAudio.play("splash", { v: Math.min(1, sp / 9) }); }
    }
    if (this.ambT > 0) return;
    this.ambT = 0.12;
    const rx = () => (Math.random() - 0.5) * COURT.halfL * 2.4, rz = () => (Math.random() - 0.5) * COURT.halfW * 2.6;
    if (id === "ice") m.fx.emit(new THREE.Vector3(rx(), 9, rz()), "#f4fbff", 2, 0.4, 1.4, -3, 4);
    if (id === "ghost" && Math.random() < 0.4) m.fx.emit(new THREE.Vector3(rx(), 0.4, rz()), "#a88aff", 2, 0.4, 1.6, 1.2, -0.4);
    if (id === "fire" && Math.random() < 0.5) m.fx.emit(new THREE.Vector3(rx() * 1.4, 0.2, rz() * 1.4), "#ff8a2a", 2, 0.6, 1.6, 2.2, -0.6);
    if (id === "electric" && Math.random() < 0.25) m.fx.emit(new THREE.Vector3(rx() * 1.2, 0.1, (Math.random() < 0.5 ? -1 : 1) * (COURT.halfW + 0.6)), "#fff6a0", 6, 3, 0.2, 2, 4);
    if (id === "psychic" && Math.random() < 0.4) m.fx.emit(new THREE.Vector3(rx(), 0.2, rz()), "#ff9af0", 2, 0.3, 1.8, 0.8, -0.2);
    if (id === "e4_will" && Math.random() < 0.35) m.fx.emit(new THREE.Vector3(rx(), 0.3, rz()), Math.random() < 0.5 ? "#ff8ad8" : "#ffd0f0", 2, 0.3, 1.8, 0.9, -0.2);
    if (id === "e4_koga" && Math.random() < 0.4) m.fx.emit(new THREE.Vector3(rx() * 1.3, 0.1, rz() * 1.3), Math.random() < 0.5 ? "#9a4ae0" : "#c8ff7a", 2, 0.4, 1.4, 1, -0.6);
    if (id === "e4_bruno" && Math.random() < 0.25) m.fx.emit(new THREE.Vector3(rx() * 1.2, 0.2, rz() * 1.2), "#d8c0a0", 2, 0.6, 1.2, 0.5, 2);
    if (id === "e4_karen" && Math.random() < 0.35) m.fx.emit(new THREE.Vector3(rx(), 0.4, rz()), Math.random() < 0.7 ? "#3a2a5a" : "#ffd84a", 2, 0.3, 1.8, 0.8, -0.3);
    if (id === "e4_lance" && Math.random() < 0.35) m.fx.emit(new THREE.Vector3(rx() * 1.3, 0.2, rz() * 1.3), Math.random() < 0.5 ? "#ff7a3a" : "#ffcf6a", 2, 0.5, 1.6, 1.8, -0.5);
    if (id === "dragon" && Math.random() < 0.3) m.fx.emit(new THREE.Vector3(rx() * 1.3, 0.2, rz() * 1.3), "#7affd0", 2, 0.5, 1.6, 1.6, -0.5);
  }

  // ---------------------------------------------------------------- player hooks (player.js)
  // ground acceleration (normal 70): the wet floor, and frost patches in the ice gym
  acc(p, a) {
    if (!p.onGround) return a;
    const R = this.ruleOf(p);
    if (R.kind === "slick") return Math.min(a, R.acc);
    if (R.kind === "hail" && this.patches.length && inZone(p.pos.x, p.pos.z, this.patches, 0)) return Math.min(a, R.acc);
    return a;
  }
  // the leader plays by the normal rule in a replay round, everyone else by the round's harder one
  ruleOf(p) { return p === this.leader ? this.R0 : this.R; }
  dashK(p) { return this.R.kind === "slick" ? this.ruleOf(p).dashK : 1; }
  // paralysis: the stick input wanders (a new twitch every ~0.12 s)
  steer(p, mx, mz) {
    if (this.mirrored() && (mx || mz) && !(this.round && p === this.leader)) [mx, mz] = mirrorMove(mx, mz, p === this.m.local && this.m.cam ? this.m.cam.yaw : null);   // Will: everyone, bots too
    if (!this.R.jitter || !(p.buffs.paralyzed > 0) || (!mx && !mz)) return [mx, mz];
    const J = p.gymJit ||= { a: 0, k: 1, t: 0 };
    if ((J.t -= 1 / 60) <= 0) { J.t = 0.12; J.a = (Math.random() - 0.5) * 2 * this.R.jitter; J.k = 0.55 + Math.random() * 0.45; }
    const c = Math.cos(J.a), s = Math.sin(J.a);
    return [(mx * c - mz * s) * J.k, (mx * s + mz * c) * J.k];
  }

  // Will: left / right are swapped right now (a mirror wave past its telegraph, during a rally)
  mirrored() { return this.R.kind === "mirror" && this.m.state === "rally" && this.haz.some((H) => H.kind === "mirror" && H.hit && !H.done); }

  // ---------------------------------------------------------------- bot hooks (bot.js)
  // circles a bot of this level has noticed (telegraphs after BOT_SEE, burning fires, standing boulders)
  dangers(level) {
    const see = Math.max(0.08, BOT_SEE[0] - BOT_SEE[1] * level), R = this.R, out = [];
    for (const H of this.haz) {
      if (H.kind === "mirror") continue;   // (no floor circle)
      if (!H.hit && H.t >= see) out.push({ x: H.x, z: H.z, r: H.r });
      else if (H.hit && H.kind === "burn") out.push({ x: H.x, z: H.z, r: H.r });
      else if (H.hit && H.kind === "rock" && H.col) out.push({ x: H.x, z: H.z, r: R.rockR + 0.35 });
    }
    return out;
  }
  botGoal(p, goal, level) {
    const zones = this.dangers(level), R = this.R;
    let [x, z] = zones.length ? avoid(goal.x, goal.z, zones, BOT_MARGIN) : [goal.x, goal.z];
    if (zones.length && inZone(p.pos.x, p.pos.z, zones, 0.15)) [x, z] = avoid(p.pos.x, p.pos.z, zones, BOT_MARGIN + 0.3);   // standing in one: step out first
    const slick = R.kind === "slick" || (R.kind === "hail" && inZone(p.pos.x, p.pos.z, this.patches, 0));
    if (slick && p.onGround) { const b = R.brake ?? 0.3; x -= p.vel.x * b; z -= p.vel.z * b; }   // brake early: aim short by the slide
    return { x, z };
  }
  // the bot can't re-read the shuttle while it is hidden from its team (Ghost)
  blindFor(p) { return this.R.kind === "ghost" && this.hiddenFor(p.team); }

  // ---------------------------------------------------------------- shots (match.computeShot): the Psychic bend
  shot(p, H, serving) {
    const R = p === this.leader ? this.R : this.R0;   // (replay rounds: only the leader's shots bend more)
    if (R.kind !== "swerve" || serving || !H || H.j) return H;
    const st = { p: [...H.p], v: [...H.v], s: H.s, t: H.t, dv: H.dv || 0 }, base = simulate(st, 6);
    if (base.hitNet || base.time < 0.4) return H;
    const shift = psychicShift(this.seed, H.seq, base.land[1], R, COURT.halfW - 0.45); if (!shift) return H;
    const j = solveJuke(st, base.time, shift, R.late);
    if (j) { H.j = j; H.gb = 1; }
    return H;
  }
  onBend(at) { this.m.fx.emit(at, this.G.color, 24, 4, 0.5); this.m.fx.ring(at, this.G.color2, 1.6, 0.3, false); gymAudio.play("bend", { v: 0.7 }); }

  // ---------------------------------------------------------------- Ghost: hidden for the team the shot flies at
  hiddenFor(team) {
    const m = this.m, lh = m.lastHit, sh = m.shuttle, ld = m.landing;
    if (this.R.kind !== "ghost" || !lh || lh.kind === "serve" || !sh.flying || !ld || lh.team === team || m.state !== "rally") return false;
    return ghostFade(m.flightT / Math.max(0.2, ld.t), this.leader?.team === team ? this.R0 : this.R) > 0.5;
  }
  hides() { return !!this.m.local && this.hiddenFor(this.m.local.team); }

  // ---------------------------------------------------------------- Dragon: Clair's second awakening
  awkK(p) { return p === this.leader ? awkGain(this.R, this.awkN) : 1; }

  dispose() {
    this.seek(); this.chip?.remove(); this.introEl?.remove(); this.tint?.remove();
    for (const g of Object.values(this.geo)) g.dispose();
  }
}
