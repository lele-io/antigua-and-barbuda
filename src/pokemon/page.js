// Pokémon Season playtest page (pokemon.html). Catch Pokémon on a long field (biomes by distance), every catch pays Poké Dollars,
// buy better balls in the Poké Mart, fill the Research Board, then battle other players with your catches.
// Save = its own localStorage key (SAVE_KEY): the racket game's profile is not touched while this is a playtest.
// Art / feel: world.js (biomes), models.js (Pokémon rigs + animation), catch.js (the catch sequence), fx.js (juice), sfx.js (sounds).
import * as THREE from "three";
import * as C from "./config.js";
import * as L from "./logic.js";
import { makeMon, animateMon, makeBall, nameplate } from "./models.js";
import { makeBattle, resolve, botChoice, movesOf, active, statsOf } from "./battle.js";
import { World, groundY } from "./world.js";
import { CatchSeq } from "./catch.js";
import { loadPkModels } from "./pkmodels.js";
import { sfx, meter as meterTone, meterOff, setSound } from "./sfx.js";
import * as fx from "./fx.js";
import { connect } from "../net.js";

const $ = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const k in attrs) { if (attrs[k] == null) continue; if (k.startsWith("on")) e[k] = attrs[k]; else if (k === "style") e.style.cssText = attrs[k]; else e.setAttribute(k, attrs[k]); } for (const c of kids.flat()) if (c != null && c !== false) e.append(c); return e; };
const fmt = (n) => Math.round(n).toLocaleString("en-US");
const DEV = import.meta.env.DEV;

// ---- season gate (flag + dates; ?force skips the dates for playtests)
const now = Date.now(), force = new URLSearchParams(location.search).has("force");
if (!C.POKEMON_SEASON_ENABLED || (!force && (now < Date.parse(C.SEASON.start) || now >= Date.parse(C.SEASON.end)))) {
  document.body.innerHTML = `<div class="pk-closed">The Pokémon Season is not on right now.<small>${C.SEASON.start.slice(0, 10)} → ${C.SEASON.end.slice(0, 10)}</small></div>`;
  throw new Error("season closed");
}

// ---- save + settings
let S;
try { S = { ...L.freshState(), ...JSON.parse(localStorage.getItem(C.SAVE_KEY) || "{}") }; } catch (e) { S = L.freshState(); }
S.settings = { gfx: "medium", reduce: false, sound: true, ...(S.settings || {}) }; S.seenBiome = S.seenBiome || ["meadow"];
const save = () => { try { localStorage.setItem(C.SAVE_KEY, JSON.stringify(S)); } catch (e) {} };
L.ensureResearch(S); save();
const rng = L.makeRng();
const G = C.GFX[S.settings.gfx] || C.GFX.medium;
fx.opts.reduce = S.settings.reduce; fx.opts.particles = G.particles; setSound(S.settings.sound);
const myName = (() => { try { return JSON.parse(localStorage.getItem("rallyriot.profile.v1") || "{}").name || "A trainer"; } catch (e) { return "A trainer"; } })();

// ---- three.js
const canvas = $("canvas", { id: "pkc" }); document.body.append(canvas);
const R = new THREE.WebGLRenderer({ canvas, antialias: S.settings.gfx !== "low" }); R.setPixelRatio(Math.min(2, devicePixelRatio * G.pixelRatio));
R.shadowMap.enabled = G.shadows; R.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.fog = new THREE.Fog("#cfeaff", 140, 420);
const BASE_FOV = 55, cam = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.1, 2000); cam.position.set(0, 7, 9);
const resize = () => { R.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); };
addEventListener("resize", resize); resize();
const world = new World(scene, G);
const parts = new fx.Particles(scene), smoke = new fx.Particles(scene, false);
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

// trainer on the deck behind the line; the right arm winds up and follows through
const trainer = new THREE.Group(), arm = new THREE.Group(), toon = (c) => new THREE.MeshToonMaterial({ color: c });
[[0.5, 0.7, 0.3, "#2a4a8a", 0.45], [0.5, 0.5, 0.35, "#e8303a", 1.05], [0.4, 0.4, 0.4, "#f2c8a0", 1.55], [0.46, 0.14, 0.46, "#e8303a", 1.8], [0.5, 0.06, 0.25, "#e8303a", 1.76, 0.2]].forEach(([w, h, d, c, y, z = 0]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon(c)); m.position.set(0, y, z); m.castShadow = true; trainer.add(m); });
arm.position.set(0.33, 1.25, 0); const am = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.14), toon("#f2c8a0")); am.position.y = -0.22; arm.add(am); trainer.add(arm);
trainer.position.set(0, 0.4, 1.4); scene.add(trainer);

// ---- floating letters ("!" when startled, "Z" while asleep)
const letterTex = {};
const letter = (ch, col) => { const k = ch + col; if (!letterTex[k]) { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"); x.font = "900 54px system-ui, sans-serif"; x.textAlign = "center"; x.lineWidth = 8; x.strokeStyle = "#1c2a44"; x.strokeText(ch, 32, 52); x.fillStyle = col; x.fillText(ch, 32, 52); letterTex[k] = new THREE.CanvasTexture(c); } return letterTex[k]; };
const floaters = [];
function float(ch, col, x, y, z, size, life, vy = 0.6) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: letter(ch, col), transparent: true, depthWrite: false })); s.scale.setScalar(size); s.position.set(x, y, z); scene.add(s); floaters.push({ s, t: 0, life, vy, size, x0: x }); }
function tickFloaters(dt) {
  for (let i = floaters.length - 1; i >= 0; i--) { const f = floaters[i]; f.t += dt; const k = f.t / f.life;
    f.s.position.y += f.vy * dt; f.s.position.x = f.x0 + Math.sin(f.t * 3) * 0.2 * (f.vy > 0.3 ? 1 : 0);
    f.s.scale.setScalar(f.size * (k < 0.15 ? k / 0.15 * 1.2 : 1)); f.s.material.opacity = k > 0.7 ? (1 - k) / 0.3 : 1;
    if (k >= 1) { f.s.removeFromParent(); f.s.material.dispose(); floaters.splice(i, 1); } }
}

// ---- wild Pokémon (each biome keeps its count; a caught one comes back after RESPAWN_S)
const mons = [];
const VICON = { shiny: "✦", dark: "☾", light: "☀" };
let arceusUp = false;
function spawnMon(b, o = {}) {
  const roll = o.roll || L.spawn(b.id, rng), sp = L.SPECIES_BY_ID[roll.species], sz = L.SIZE_BY_ID[roll.size];
  const g = makeMon(sp, sz.scale * C.MON_VIS, roll.variant), tier = C.TIERS[sp.tier], ti = C.TIER_ORDER.indexOf(sp.tier);
  const x = o.x ?? (rng() - 0.5) * (C.FIELD_HALF_W * 2 - 16), z = o.z ?? -(b.from + 3 + rng() * (b.to - b.from - 6));
  const m = { ...roll, biome: b, g, x, z, tx: x, tz: z, t: rng() * 9, busy: false, state: "idle", stT: 0, fxT: rng(), zT: 0 };
  m.plate = nameplate(`${roll.variant ? "" : ""}${sp.name}`, `${sz.name} · ${tier.name}`, tier.color, ti >= 3, VICON[roll.variant]);
  m.plateFancy = ti >= 3; scene.add(m.plate);
  g.position.set(x, groundY(x, z), z); g.rotation.y = rng() * 6; scene.add(g); mons.push(m);
  if (!o.quiet && roll.size === "colossal") colossalSpawn(m);
  if (roll.species === "arceus") arceusSpawn(m, o.quiet);
  return m;
}
function removeMon(m) { m.g.removeFromParent(); m.plate.removeFromParent(); m.plate.material.map.dispose(); m.plate.material.dispose(); mons.splice(mons.indexOf(m), 1); if (m.species === "arceus" && !mons.some((x) => x.species === "arceus")) world.arceusOn = false; }
function colossalSpawn(m) {
  sfx.rumble(); fx.shake(C.FEEL.shake.colossal * Math.max(0.3, 1 - Math.abs(m.z) / 200));
  const y = groundY(m.x, m.z);
  for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283; smoke.emit(m.x + Math.cos(a) * 1.5, y + 0.3, m.z + Math.sin(a) * 1.5, 1, { color: "#c8b08a", speed: 0.1, size: 2.2, life: 1.4, gravity: -0.4 }); }
  parts.emit(m.x, y + 0.5, m.z, 40, { color: "#e8d8b0", speed: 6, size: 0.5, life: 1, gravity: 6, spread: 0.4 });
  toast(`A COLOSSAL ${L.SPECIES_BY_ID[m.species].name.toUpperCase()} appeared!`, "#ffd23d");
}
function arceusSpawn(m, quiet) {
  world.arceusOn = true;
  if (quiet) return;
  sfx.chime(true); setTimeout(() => sfx.arceus(), 400); fx.flash("#ffe8a0", 1, 0.6); fx.shake(0.4);
  fx.banner("ARCEUS HAS APPEARED", "SKY PILLAR RUINS", "#ffd23d", 6);
}
await loadPkModels();
for (const b of C.BIOMES) for (let i = 0; i < b.count; i++) spawnMon(b, { quiet: true });
let twinkleT = 0, stompT = 0;
function moveMons(dt, T) {
  const movers = [];
  for (const m of mons) {
    m.t += dt; const U = m.g.userData, d2 = m.g.position.distanceTo(cam.position), far = d2 > G.animDist;
    if (m.busy) { m.plate.visible = false; continue; }
    // brain: wander / idle / sleep / react
    m.stT -= dt;
    if (m.hold > 0) { m.hold -= dt; m.tx = m.x; m.tz = m.z; if (m.state !== "sleep") m.state = "idle"; }
    const dx = m.tx - m.x, dz = m.tz - m.z, d = Math.hypot(dx, dz);
    if (m.state === "sleep") { if (m.stT < 0) m.state = "idle"; }
    else if (m.state === "react") { if (m.stT < 0) m.state = "idle"; }
    else if (d < 0.3) { m.state = "idle"; if (m.hold > 0) {} else if (rng() < dt * 0.35) { m.tx = Math.max(-C.FIELD_HALF_W + 6, Math.min(C.FIELD_HALF_W - 6, m.x + (rng() - 0.5) * 16)); m.tz = Math.max(-m.biome.to + 3, Math.min(-m.biome.from - 3, m.z + (rng() - 0.5) * 16)); }
      else if (!U.high && rng() < dt * 0.025) { m.state = "sleep"; m.stT = 6 + rng() * 9; } }
    else m.state = "walk";
    if (m.state === "walk" || m.state === "react") {
      const sp = C.WANDER_SPEED * U.speedK * (m.state === "react" ? 3 : 1) * (U.heavy ? 0.6 : 1), v = Math.min(d, sp * dt);
      if (d > 0.01) { m.x += dx / d * v; m.z += dz / d * v; const want = Math.atan2(dx, dz); m.g.rotation.y += Math.atan2(Math.sin(want - m.g.rotation.y), Math.cos(want - m.g.rotation.y)) * Math.min(1, dt * 6); }
      if (d < 0.3 && m.state === "react") m.state = "idle";
    }
    m.g.position.set(m.x, groundY(m.x, m.z), m.z);
    const out = animateMon(m.g, m.t, dt, m.state, far);
    if (out?.step && !far) { smoke.emit(m.x, m.g.position.y + 0.1, m.z, 3, { color: "#c8b08a", speed: 1.2, size: 0.6 * U.scale, life: 0.8, gravity: -0.2, spread: 0.3 });
      if (d2 < 45) { fx.shake(C.FEEL.shake.stomp * (1 - d2 / 45) * Math.min(2, U.h / 2)); if (d2 < 18 && stompT <= 0) { sfx.stomp(); stompT = C.FEEL.stompGap; } } }
    if (d < 0.3 && m.state !== "walk") {}
    if (m.state === "walk" && d2 < 60) movers.push({ x: m.x, z: m.z, r: Math.max(0.8, U.h * 0.6), d: d2 });
    // nameplate: above the head, bobbing; keeps about the same size on screen
    const bob = Math.sin(T * 2 + m.fxT * 6) * (m.plateFancy ? 0.15 : 0.08);
    m.plate.visible = d2 < (m.plateFancy ? 400 : 150); m.plate.position.set(m.x, m.g.position.y + U.h + 0.5 + U.h * 0.1 + bob, m.z);
    const ps = Math.max(0.5, Math.min(7, d2 * 0.05)) * (m.plateFancy ? 1.15 : 1); m.plate.scale.set(2.4 * ps / 2.4, 0.675 * ps / 2.4, 1);
    // Zzz, variant / aura particles (near ones only)
    if (far) continue;
    const y = m.g.position.y;
    if (m.state === "sleep" && (m.zT -= dt) < 0) { m.zT = 1.1; float("Z", "#cfe6ff", m.x + 0.3, y + U.h * 0.9, m.z, 0.5 + U.h * 0.2, 1.8, 0.5); }
    m.fxT -= dt; if (m.fxT > 0) continue;
    if (m.variant === "shiny") { m.fxT = 0.9 + rng(); parts.emit(m.x + (rng() - 0.5) * U.h, y + rng() * U.h, m.z + (rng() - 0.5) * U.h, 6, { colors: ["#fff6a0", "#ffffff", "#ffd23d"], speed: 1.5, size: 0.25, life: 0.6, gravity: 0 }); if (d2 < 25 && twinkleT <= 0) { sfx.twinkle(); twinkleT = C.FEEL.twinkle; } }
    else if (m.variant === "dark") { m.fxT = 0.12; smoke.emit(m.x + (rng() - 0.5) * U.h * 0.6, y + U.h * 0.3, m.z + (rng() - 0.5) * U.h * 0.6, 1, { color: "#2a1840", speed: 0.4, up: 0.9, size: 0.6 + U.h * 0.4, life: 1.3, gravity: -0.3 }); }
    else if (m.variant === "light") { m.fxT = 0.3; parts.emit(m.x, y + U.h * 0.5, m.z, 2, { color: "#fff6c8", speed: 1.2, size: 0.25, life: 0.8, gravity: -0.5, jitter: U.h }); }
    else m.fxT = 0.15;
    if (U.high) parts.emit(m.x, y + 0.2, m.z, 2, { color: C.TIERS[L.SPECIES_BY_ID[m.species].tier].color, speed: 0.5, up: 1.5, size: 0.3, life: 1.2, gravity: -0.2, jitter: U.h * 0.8 });
  }
  twinkleT -= dt; stompT -= dt;
  movers.sort((a, b) => a.d - b.d); world.setMovers(movers.slice(0, 8));
}
// startled: Pokémon near a ball that missed pop a "!" and scurry away
function startle(x, z) {
  for (const m of mons) { if (m.busy) continue; const d = Math.hypot(m.x - x, m.z - z); if (d > 7) continue;
    const U = m.g.userData; float("!", "#ffd23d", m.x, m.g.position.y + U.h + 0.4, m.z, 0.7 + U.h * 0.2, 0.9, 0.3); sfx.pop();
    const a = Math.atan2(m.x - x, m.z - z) + (rng() - 0.5) * 0.6; m.state = "react"; m.stT = 1.6;
    m.tx = Math.max(-C.FIELD_HALF_W + 6, Math.min(C.FIELD_HALF_W - 6, m.x + Math.sin(a) * 8)); m.tz = Math.max(-m.biome.to + 3, Math.min(-m.biome.from - 3, m.z + Math.cos(a) * 8)); }
}

// ---- aiming + throwing: mouse x = direction, hold = power meter (oscillates), release = throw
let yaw = 0, holding = false, holdT = 0, power = 0, flying = null, seq = null, windup = 0, follow = 0, lastAim = { x: 0, z: -20, d: 20, y: 0 };
const ballOf = () => L.BALL_BY_ID[S.ball];
const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.1, 32), new THREE.MeshBasicMaterial({ color: "#fff", transparent: true, opacity: 0.9, depthWrite: false }));
ring.rotation.x = -Math.PI / 2; scene.add(ring);
const ARC_N = 48, arcGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: ARC_N }, () => new THREE.Vector3()));
const arc = new THREE.Line(arcGeo, new THREE.LineDashedMaterial({ color: "#fff", dashSize: 0.7, gapSize: 0.45, transparent: true, opacity: 0.9 })); arc.frustumCulled = false; scene.add(arc);
let rangeLine = null;
function drawRange() {   // max-range arc on the ground for the current ball
  if (rangeLine) { rangeLine.geometry.dispose(); rangeLine.removeFromParent(); }
  const r = ballOf().range, pts = [];
  for (let i = 0; i <= 80; i++) { const a = -0.62 + 1.24 * i / 80, x = Math.sin(a) * r, z = -Math.cos(a) * r; pts.push(new THREE.Vector3(x, groundY(x, z) + 0.25, z)); }
  rangeLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: "#ffd23d", dashSize: 1.6, gapSize: 1, transparent: true, opacity: 0.85 }));
  rangeLine.computeLineDistances(); scene.add(rangeLine);
}
drawRange();
const aimAt = (p) => { const d = Math.max(3, p * ballOf().range), x = Math.sin(yaw) * d, z = -Math.cos(yaw) * d; return { x, z, d, y: groundY(x, z) }; };
const START = new THREE.Vector3(0.35, 2.4, 1.3);
const arcPos = (a, u, out) => { const h = 2 + a.d * 0.22; return out.set(START.x + (a.x - START.x) * u, START.y + (a.y + 0.22 - START.y) * u + 4 * h * u * (1 - u), START.z + (a.z - START.z) * u); };
const busy = () => flying || seq || windup > 0;
canvas.addEventListener("pointermove", (e) => { if (!seq) yaw = Math.max(-0.6, Math.min(0.6, ((e.clientX / innerWidth) - 0.5) * 1.3)); });
const ray = new THREE.Raycaster();
canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  if (seq) return seq.click();
  ray.setFromCamera({ x: (e.clientX / innerWidth) * 2 - 1, y: -(e.clientY / innerHeight) * 2 + 1 }, cam);
  const hit = ray.intersectObjects(world.clickables, false)[0];
  if (hit) { sfx.ui(); return openPanel(hit.object.userData.click); }
  if (!busy() && !battleOpen()) { holding = true; holdT = 0; }
});
addEventListener("pointerup", () => { if (holding) { holding = false; meterOff(); startThrow(); } });
function targetOf(a) {   // the wild Pokémon the ring is over (scaled hit radius)
  let best = null, bd = 1e9;
  for (const m of mons) { if (m.busy) continue; const r = Math.max(1.8, C.HIT_RADIUS * Math.sqrt(L.SIZE_BY_ID[m.size].scale * C.MON_VIS)), d = Math.hypot(m.x - a.x, m.z - a.z); if (d < r && d < bd) { bd = d; best = m; } }
  return best;
}
// lock-on (owner: "catching is too hard"): the nearest Pokémon around the aim point is the target, stops walking, and the ball homes in
let curLock = null, throwLock = null;
function lockOn(a) {
  let best = null, bd = C.LOCK_R + a.d * 0.05;
  for (const m of mons) { if (m.busy) continue; const d = Math.hypot(m.x - a.x, m.z - a.z), far = Math.hypot(m.x, m.z); if (d < bd && far <= ballOf().range + 2) { bd = d; best = m; } }
  return best;
}
const aimOnMon = (m) => ({ x: m.x, z: m.z, d: Math.hypot(m.x, m.z), y: groundY(m.x, m.z) });
function startThrow() { windup = C.FEEL.windup; throwLock = curLock; lastAim = curLock ? aimOnMon(curLock) : aimAt(power); }
function throwBall() {
  const a = lastAim, def = ballOf(), mesh = makeBall(def, 0.22); scene.add(mesh); mesh.position.copy(START);
  flying = { a, mesh, t: 0, dur: 0.5 + a.d / 70, def, lastTen: 0, biome: null, lock: throwLock }; throwLock = null;
  sfx.whoosh(); follow = 0.3;
  S.throws++; researchEv({ type: "throw" }); save(); hud();
}
function biomeOf(d) { return C.BIOMES.find((b) => d >= b.from && d < b.to) || C.BIOMES[C.BIOMES.length - 1]; }
function tickBall(dt) {
  if (!flying) return;
  const f = flying; f.t += dt;
  if (f.lock && !f.lock.busy) { f.lock.hold = 0.5; f.a = aimOnMon(f.lock); }
  const u = Math.min(1, f.t / f.dur); arcPos(f.a, u, f.mesh.position); f.mesh.rotation.x -= dt * 18; f.mesh.rotation.z += dt * 5;
  parts.emit(f.mesh.position.x, f.mesh.position.y, f.mesh.position.z, 1, { color: C.FEEL.trail[f.def.id], speed: 0.2, size: 0.35, life: 0.35, gravity: 0 });
  // the distance ticks up while it flies (10 m steps), biome name as it passes
  const dd = f.a.d * u, ten = Math.floor(dd / 10);
  if (ten > f.lastTen) { f.lastTen = ten; sfx.tick(Math.min(20, ten)); }
  const bio = biomeOf(dd); f.biome = bio;
  meter.style.display = ""; meter.classList.add("fly"); meter.firstChild.style.width = (100 * dd / f.def.range) + "%"; meter.dataset.d = `${Math.round(dd)} m · ${bio.name}`;
  if (u < 1) return;
  meter.classList.remove("fly"); meter.style.display = "none";
  unlockBiome(biomeOf(f.a.d));
  const m = f.lock && !f.lock.busy ? f.lock : targetOf(f.a);
  flying = null;
  if (!m) {   // miss: bounce, roll, poof; nearby Pokémon get startled
    toast("Missed!", "#ffffff"); sfx.bounce(0.7); startle(f.a.x, f.a.z);
    const mesh = f.mesh, p0 = mesh.position.clone(), dir = tmp2.set(f.a.x, 0, f.a.z).normalize().clone(); let t = 0;
    misses.push((dt) => { t += dt; const k = Math.min(1, t / 0.6); mesh.position.set(p0.x + dir.x * k * 2, groundY(mesh.position.x, mesh.position.z) + 0.22 + Math.abs(Math.sin(k * Math.PI * 2)) * 0.5 * (1 - k), p0.z + dir.z * k * 2); mesh.rotation.x -= dt * 10;
      if (k >= 1) { sfx.pop(); parts.emit(mesh.position.x, mesh.position.y, mesh.position.z, 12, { color: "#ffffff", speed: 2.5, size: 0.35, life: 0.4, gravity: 0 }); mesh.removeFromParent(); return true; } });
    return;
  }
  m.busy = true; m.plate.visible = false;
  let res = L.attempt(m, S.ball, rng);
  if (devForce !== null) res = { ...res, caught: devForce, pay: devForce ? L.payout(L.SPECIES_BY_ID[m.species].tier, m.size, m.variant) : 0 };
  seq = new CatchSeq({ scene, parts, mon: m, ball: f.mesh, ballDef: f.def, res, name: monName(m),
    onPay: (pay) => payChip(pay),
    onBanner: () => hub?.send({ k: "brag", from: BT.me, who: myName, mon: monName(m), tier: L.SPECIES_BY_ID[m.species].tier }),
    onDone: (caught) => { seq = null; finishCatch(m, res, caught); } });
}
const misses = [];
function unlockBiome(b) {
  if (S.seenBiome.includes(b.id)) return;
  S.seenBiome.push(b.id); save();
  sfx.fanfare(); fx.nameCard(`${b.name.toUpperCase()} UNLOCKED`, `${b.from}–${b.to} m`); fx.flash("#ffffff", 0.3, 0.3);
}
function finishCatch(m, res, caught) {
  const sp = L.SPECIES_BY_ID[m.species];
  if (caught) {
    const mon = { uid: "m" + (S.uid++), species: m.species, size: m.size, variant: m.variant, at: Date.now() };
    S.collection.push(mon); S.catches++; S.dollars += res.pay; S.earned += res.pay;
    S.dex[m.species] = (S.dex[m.species] || 0) + 1;
    if (!S.best || L.rarityScore(mon) > L.rarityScore(S.best)) S.best = mon;
    researchEv({ type: "catch", mon, pay: res.pay });
    save();
    toast(`Gotcha! ${monName(m)} · +${fmt(res.pay)} ₽`, C.TIERS[sp.tier].color);
    removeMon(m);
    setTimeout(() => spawnMon(m.biome), C.RESPAWN_S * 1000);
  } else {
    m.busy = false; m.state = "idle"; m.hold = 1.5; m.tx = m.x; m.tz = m.z;   // stays put: throw again
  }
  hud();
}
const monName = (m) => { const sp = L.SPECIES_BY_ID[m.species], sz = L.SIZE_BY_ID[m.size]; return [m.variant && L.VARIANT_BY_ID[m.variant].name, sz.id !== "normal" && sz.name, sp.name].filter(Boolean).join(" "); };
// research progress: a task that finishes gets a "COMPLETE" stamp with a thump
function researchEv(ev) {
  const R0 = L.ensureResearch(S), before = R0.tasks.filter((t) => t.done).length;
  L.researchEvent(S, ev);
  if (L.ensureResearch(S).tasks.filter((t) => t.done).length > before) { setTimeout(() => { fx.slam("RESEARCH COMPLETE", "stamp", 1.8, "#5ad85a"); sfx.stamp(); fx.shake(0.12); }, seq ? 0 : 0); }
  boardDirty = true;
}
let boardDirty = true;
function drawBoard() {
  const R0 = L.ensureResearch(S);
  world.setBoard(R0.tasks.map((t) => { const T = C.RESEARCH_POOL.find((x) => x.id === t.id); return { text: T.text, sub: `${fmt(t.n)} / ${fmt(T.n)} · ${fmt(T.pay)} ₽${t.claimed ? " · claimed" : t.done ? " · CLAIM!" : ""}`, done: t.done }; }));
  boardDirty = false;
}

// ---- DOM HUD
const ui = $("div", { id: "pkui" }); document.body.append(ui);
const top = $("div", { class: "pk-top" }), card = $("div", { class: "pk-card" }), meter = $("div", { class: "pk-meter" }, $("i")), toasts = $("div", { class: "pk-toasts" });
const nav = $("div", { class: "pk-nav" });
ui.append(top, card, meter, toasts, nav);
const PANELS = { mart: "Poké Mart", dex: "Collection", research: "Research", battle: "Battle", settings: "Settings" };
for (const k in PANELS) nav.append($("button", { "data-k": k, onclick: () => { sfx.ui(); openPanel(k); } }, PANELS[k]));
if (DEV) nav.append($("button", { class: "dev", title: "Playtest only", onclick: () => { S.dollars += 100000; save(); hud(); } }, "+100,000 ₽ (dev)"));
let shownMoney = S.dollars, moneyEl = null, coinT = 0;
function hud() {
  const R0 = L.ensureResearch(S), ready = R0.tasks.filter((t) => t.done && !t.claimed).length;
  moneyEl = $("b", { class: "money" }, `₽ ${fmt(shownMoney)}`);
  top.replaceChildren(...[
    moneyEl,
    $("span", {}, `Ball: `, $("select", { onchange: (e) => { S.ball = e.target.value; save(); hud(); drawRange(); sfx.ui(); } }, ...C.BALLS.filter((b) => S.balls.includes(b.id)).map((b) => { const o = $("option", { value: b.id }, `${b.name} (×${b.luck} luck, ${b.range} m)`); if (b.id === S.ball) o.selected = true; return o; }))),
    $("span", {}, `Caught ${fmt(S.catches)} · Throws ${fmt(S.throws)}`),
    S.best ? $("span", { class: "best" }, `Best: ${monName(S.best)}`) : null].filter(Boolean));
  nav.querySelector('[data-k="research"]').classList.toggle("dot", ready > 0);
  boardDirty = true;
}
function tickMoney(dt) {   // the money counts up / down to the real value
  if (!moneyEl || shownMoney === S.dollars) return;
  const diff = S.dollars - shownMoney, step = Math.sign(diff) * Math.max(1, Math.abs(diff) * Math.min(1, dt * 6));
  shownMoney = Math.abs(step) >= Math.abs(diff) ? S.dollars : shownMoney + step;
  moneyEl.textContent = `₽ ${fmt(shownMoney)}`; moneyEl.classList.toggle("up", diff > 0);
  if (diff > 0 && (coinT -= dt) < 0) { sfx.coin((Math.random() * 5) | 0); coinT = 0.07; }
}
function payChip(pay) { const e = $("div", { class: "pk-paychip" }, `+₽ ${fmt(pay)}`); ui.append(e); setTimeout(() => e.remove(), 1300); }
function toast(t, c = "#fff") { const e = $("div", { style: `--c:${c}` }, t); toasts.prepend(e); setTimeout(() => e.remove(), 3200); while (toasts.children.length > 5) toasts.lastChild.remove(); }
function drawCard(a) {
  const m = !flying && !seq && (curLock || targetOf(a));
  card.style.display = m ? "" : "none"; if (!m) return;
  const sp = L.SPECIES_BY_ID[m.species], tier = C.TIERS[sp.tier], sz = L.SIZE_BY_ID[m.size], v = m.variant && L.VARIANT_BY_ID[m.variant];
  card.style.setProperty("--c", tier.color);
  const key = m.uid0 || (m.uid0 = Math.random());
  if (card.dataset.key == key + S.ball) return; card.dataset.key = key + S.ball;
  card.replaceChildren($("b", {}, L.oddsLabel(m, S.ball)), $("span", {}, `${sz.name} ×${sz.mult}${v ? ` · ${v.name} ×${v.mult}` : ""} · pays ${fmt(L.payout(sp.tier, m.size, m.variant))} ₽`));
  card.classList.remove("pop"); void card.offsetWidth; card.classList.add("pop");
}

// ---- hub: Legendary+ catches show a banner for everyone on the page
let hub = null;
try { hub = connect("pk-hub", "p" + Math.random().toString(36).slice(2, 9)); hub.ready.catch(() => (hub = null)); hub.on((m) => { if (m.k === "brag" && m.from !== BT.me) { fx.banner(m.mon, `${m.who} caught a ${C.TIERS[m.tier]?.name || ""}!`, C.TIERS[m.tier]?.color || "#ffd23d"); sfx.chime(); } }); } catch (e) { hub = null; }
// dev-only: force the next result / spawn a tier right in front (for recordings)
let devForce = null, devPow = null, devCam = null;
// ---- panels
let panel = null;
const battleOpen = () => panel && panel.dataset.k === "battle" && BT.live;
function openPanel(k) {
  if (panel) { const same = panel.dataset.k === k; closePanel(); if (same) return; }
  panel = $("div", { class: "pk-panel", "data-k": k }, $("div", { class: "pk-ph" }, $("b", {}, PANELS[k]), $("button", { onclick: closePanel }, "✕")), $("div", { class: "pk-pb" }));
  ui.append(panel); drawPanel();
}
function closePanel() { if (BT.live && !BT.over) return toast("Finish or forfeit the battle first", "#ffd23d"); if (BT.conn) { BT.conn.close(); BT.conn = null; } BT.live = false; BT.view && hideBattle(); panel?.remove(); panel = null; }
function drawPanel() {
  if (!panel) return; const body = panel.querySelector(".pk-pb"), k = panel.dataset.k; body.replaceChildren();
  if (k === "mart") for (const b of C.BALLS) {
    const own = S.balls.includes(b.id);
    body.append($("div", { class: "pk-row" }, $("i", { class: "ball", style: `--a:${b.c1};--b:${b.c2}` }), $("div", {}, $("b", {}, b.name), $("small", {}, `Luck ×${b.luck} · range ${b.range} m (${C.BIOMES.filter((z) => z.from < b.range).map((z) => z.name).join(", ")})`)),
      own ? $("button", { disabled: "" }, S.ball === b.id ? "Using" : "Owned") : $("button", { onclick: () => { if (S.dollars < b.cost) return toast("Not enough Poké Dollars", "#ff8a8a"); S.dollars -= b.cost; S.balls.push(b.id); S.ball = b.id; save(); hud(); drawPanel(); } }, b.cost ? `${fmt(b.cost)} ₽` : "Free")));
  }
  if (k === "dex") {
    body.append($("p", {}, `${Object.keys(S.dex).length} / ${C.SPECIES.length} species · ${S.collection.length} Pokémon`));
    const grid = $("div", { class: "pk-dex" });
    C.SPECIES.forEach((sp, i) => { const n = S.dex[sp.id] || 0, t = C.TIERS[sp.tier]; grid.append($("div", { class: "pk-dx" + (n ? "" : " no"), style: `--c:${t.color};--i:${i}` }, $("b", {}, n ? sp.name : "???"), $("small", {}, `${t.name} · ${C.BIOMES.find((b) => b.id === sp.biome).name}`), $("span", {}, n ? `×${n}` : `1 in ${fmt(t.odds)}`))); });
    body.append(grid, $("h4", {}, "Rarest catches"));
    for (const m of [...S.collection].sort((a, b) => L.rarityScore(b) - L.rarityScore(a)).slice(0, 12)) body.append($("div", { class: "pk-row small" }, $("b", {}, monName(m)), $("small", {}, `${C.TIERS[L.SPECIES_BY_ID[m.species].tier].name} · ${C.TYPE_OF[m.species]} · HP ${statsOf(m).hp} ATK ${statsOf(m).atk} SPD ${statsOf(m).spd}`)));
  }
  if (k === "research") {
    const R0 = L.ensureResearch(S), next = new Date(Date.UTC(...R0.day.split("-").map((x, i) => +x - (i === 1 ? 1 : 0))) + 864e5);
    body.append($("p", {}, `New tasks at 00:00 UTC (in ${Math.max(0, Math.ceil((next - Date.now()) / 36e5))} h)`));
    for (const t of R0.tasks) { const T = C.RESEARCH_POOL.find((x) => x.id === t.id);
      body.append($("div", { class: "pk-row" }, $("div", {}, $("b", {}, T.text), $("small", {}, `${fmt(t.n)} / ${fmt(T.n)} · ${fmt(T.pay)} ₽`), $("div", { class: "bar" }, $("i", { style: `width:${100 * t.n / T.n}%` }))),
        $("button", { disabled: t.done && !t.claimed ? null : "", onclick: (e) => { const p = L.claimResearch(S, t.id); if (p) { save(); payChip(p); sfx.stamp(); fx.shake(0.1); const row = e.target.closest(".pk-row"); row.append($("div", { class: "pk-stamp" }, "COMPLETE")); setTimeout(() => { hud(); drawPanel(); }, 900); } } }, t.claimed ? "Claimed" : t.done ? "Claim" : "…"),
        t.claimed ? $("div", { class: "pk-stamp still" }, "COMPLETE") : null)); }
  }
  if (k === "battle") drawBattle(body);
  if (k === "settings") {
    const seg = (label, key, opts, onSet) => $("div", { class: "pk-row" }, $("div", {}, $("b", {}, label)), ...opts.map(([v, t]) => $("button", { class: S.settings[key] === v ? "on" : "", onclick: () => { S.settings[key] = v; save(); sfx.ui(); onSet && onSet(v); drawPanel(); } }, t)));
    body.append(
      seg("Graphics", "gfx", [["low", "Low"], ["medium", "Medium"], ["high", "High"]], () => location.reload()),
      $("p", { class: "note" }, "Low: no shadows or tall grass, fewer particles. Changing it reloads the page."),
      seg("Screen shake & flashes", "reduce", [[false, "Full"], [true, "Reduced"]], (v) => (fx.opts.reduce = v)),
      seg("Sound", "sound", [[true, "On"], [false, "Off"]], (v) => setSound(v)));
  }
}

// ---- battles
const BT = { live: false, team: [], conn: null, code: "", host: false, B: null, mine: null, theirs: null, picks: {}, over: false, view: null, me: "p" + Math.random().toString(36).slice(2, 9) };
function drawBattle(body) {
  if (BT.live) return drawFight(body);
  body.append($("p", {}, `Pick up to ${C.TEAM_MAX} Pokémon, then fight a practice trainer or another player with a room code.`));
  const list = $("div", { class: "pk-team" });
  const sorted = [...S.collection].sort((a, b) => L.rarityScore(b) - L.rarityScore(a));
  if (!sorted.length) body.append($("p", { class: "warn" }, "Catch some Pokémon first."));
  for (const m of sorted.slice(0, 60)) { const on = BT.team.includes(m.uid), st = statsOf(m);
    list.append($("button", { class: on ? "on" : "", style: `--c:${C.TYPE_COLOR[C.TYPE_OF[m.species]]}`, onclick: () => { if (on) BT.team = BT.team.filter((u) => u !== m.uid); else if (BT.team.length < C.TEAM_MAX) BT.team.push(m.uid); drawPanel(); } },
      $("b", {}, monName(m)), $("small", {}, `${C.TYPE_OF[m.species]} · HP ${st.hp} · ATK ${st.atk} · SPD ${st.spd}`))); }
  body.append(list);
  const team = () => BT.team.map((u) => S.collection.find((m) => m.uid === u)).filter(Boolean).map(({ species, size, variant }) => ({ species, size, variant }));
  const codeIn = $("input", { placeholder: "Room code", maxlength: "6" });
  body.append($("div", { class: "pk-row" },
    $("button", { disabled: BT.team.length ? null : "", onclick: () => startPractice(team()) }, "Practice trainer"),
    $("button", { disabled: BT.team.length ? null : "", onclick: () => hostRoom(team()) }, "Create room"),
    codeIn, $("button", { disabled: BT.team.length ? null : "", onclick: () => joinRoom(codeIn.value.trim().toUpperCase(), team()) }, "Join")));
  if (BT.status) body.append($("p", { class: "warn" }, BT.status));
}
function startPractice(team) {
  const foe = team.map((m) => { const b = L.SPECIES_BY_ID[m.species].biome; return L.spawn(b, rng); });   // trainer from the same biomes as your team
  begin(team, foe, "practice:" + Date.now(), 0, true);
}
function hostRoom(team) {
  BT.code = Array.from({ length: 5 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[(rng() * 31) | 0]).join(""); BT.host = true; BT.mine = team;
  BT.status = `Room ${BT.code}: waiting for a player…`; drawPanel(); openRoom();
}
function joinRoom(code, team) { if (!code) return; BT.code = code; BT.host = false; BT.mine = team; BT.status = `Joining ${code}…`; drawPanel(); openRoom(); }
function openRoom() {
  const c = connect("pk-" + BT.code, BT.me); BT.conn = c;
  const send0 = c.send.bind(c); c.send = (o, to) => send0({ ...o, from: BT.me }, to);   // the relay passes messages as they are: say who sent it
  c.ready.catch(() => { BT.status = "Could not reach the relay."; drawPanel(); });
  c.on((m) => {
    if (m.k === "hello" || m.k === "join") c.send({ k: "team", team: BT.mine, host: BT.host });
    if (m.k === "team" && m.from && m.from !== BT.me && !BT.live) {
      if (m.host === BT.host) { BT.status = "Both players picked the same role, try again."; drawPanel(); return; }
      BT.theirs = m.team; BT.foe = m.from; c.send({ k: "team", team: BT.mine, host: BT.host }, m.from);
      const [a, b] = BT.host ? [BT.mine, BT.theirs] : [BT.theirs, BT.mine];
      begin(a, b, "room:" + BT.code, BT.host ? 0 : 1, false);
    }
    if (m.k === "pick" && m.from === BT.foe && BT.B) { BT.picks[m.turn] = BT.picks[m.turn] || {}; BT.picks[m.turn][1 - BT.side] = m.c; step(); }
    if (m.k === "leave" && m.id === BT.foe && BT.live && !BT.over) { log("Your opponent left. You win!"); finish(BT.side); }
  });
}
function begin(a, b, seed, side, practice) {
  BT.B = makeBattle(a, b, seed); BT.side = side; BT.practice = practice; BT.live = true; BT.over = false; BT.picks = {}; BT.lines = []; BT.status = "";
  showBattle(); drawPanel();
}
function choose(c) {
  const t = BT.B.turn; BT.picks[t] = BT.picks[t] || {}; if (BT.picks[t][BT.side]) return;
  BT.picks[t][BT.side] = c;
  if (BT.practice) BT.picks[t][1] = botChoice(BT.B, 1, L.makeRng(BT.B.seed + "bot" + t));
  else BT.conn?.send({ k: "pick", turn: t, c }, BT.foe);
  step();
}
function step() {
  const t = BT.B.turn, p = BT.picks[t];
  if (!p || !p[0] || !p[1]) { drawPanel(); return; }
  const out = resolve(BT.B, [p[0], p[1]]);
  for (const e of out) {
    const who = e.s === BT.side ? "Your" : "Foe's";
    if (e.t === "hit") { log(`${who} ${e.name} used ${e.move}! ${e.eff > 1 ? "It's super effective! " : e.eff === 0 ? "It had no effect… " : e.eff < 1 ? "Not very effective… " : ""}(${e.dmg})`); flash(1 - e.s); }
    if (e.t === "miss") log(`${who} ${e.name} used ${e.move}, but it missed!`);
    if (e.t === "protect") log(`${who} ${e.name} protected itself!`);
    if (e.t === "blocked") log(`${who} ${e.name}'s ${e.move} was blocked!`);
    if (e.t === "fail") log(`${who} ${e.name} tried Protect again… it failed!`);
    if (e.t === "faint") log(`${e.s === BT.side ? "Your" : "Foe's"} ${e.name} fainted!`);
    if (e.t === "swap") log(`${e.s === BT.side ? "Go" : "Foe sends out"} ${e.name}!`);
    if (e.t === "over") finish(e.winner);
  }
  showBattle(); drawPanel();
}
function finish(w) {
  if (BT.over) return; BT.over = true; const won = w === BT.side;
  const pay = BT.practice ? (won ? C.BATTLE_PAY.practiceWin : 0) : (won ? C.BATTLE_PAY.win : C.BATTLE_PAY.loss);
  S.dollars += pay; S.earned += pay; S.wins = (S.wins || 0) + (won && !BT.practice ? 1 : 0); save(); hud();
  log(won ? `You won! +${fmt(pay)} ₽` : `You lost.${pay ? ` +${fmt(pay)} ₽` : ""}`); drawPanel();
}
const log = (t) => { BT.lines.push(t); if (BT.lines.length > 40) BT.lines.shift(); };
function drawFight(body) {
  const B = BT.B, me = active(B, BT.side), foe = active(B, 1 - BT.side), sp = (m) => L.SPECIES_BY_ID[m.species];
  const bar = (m) => $("div", { class: "hp" }, $("i", { style: `width:${100 * m.hp / m.maxHp}%;background:${m.hp / m.maxHp > 0.5 ? "#5ad85a" : m.hp / m.maxHp > 0.2 ? "#ffd23d" : "#ff5a5a"}` }));
  body.append($("div", { class: "pk-vs" },
    $("div", {}, $("b", {}, `Foe: ${monName(foe)}`), $("small", {}, `${foe.type} · ${foe.hp}/${foe.maxHp}`), bar(foe)),
    $("div", {}, $("b", {}, `You: ${monName(me)}`), $("small", {}, `${me.type} · ${me.hp}/${me.maxHp}`), bar(me))));
  const waiting = BT.picks[B.turn]?.[BT.side];
  if (!BT.over) {
    const mv = $("div", { class: "pk-moves" });
    movesOf(me).forEach((m, i) => mv.append($("button", { style: `--c:${C.TYPE_COLOR[m.type]}`, onclick: () => choose({ move: i }) }, m.name)));
    B.sides[BT.side].team.forEach((m, i) => { if (i !== B.sides[BT.side].cur && m.hp > 0) mv.append($("button", { class: "sw", onclick: () => choose({ swap: i }) }, `Switch: ${sp(m).name}`)); });
    if (waiting) mv.querySelectorAll("button").forEach((b) => (b.disabled = true));
    body.append(mv); if (waiting) body.append($("p", {}, "Waiting for the other player…"));
  } else body.append($("button", { onclick: () => { BT.live = false; BT.conn?.close(); BT.conn = null; hideBattle(); drawPanel(); } }, "Back"));
  body.append($("div", { class: "pk-log" }, ...[...BT.lines].reverse().map((l) => $("div", {}, l))));
}
// battle stage: both active Pokémon face each other far off to the side; the camera moves there while a battle is live
const stage = new THREE.Group(); stage.position.set(400, 0, 0); scene.add(stage);
{ const g = new THREE.Mesh(new THREE.CircleGeometry(14, 40), toon("#8ad86a")); g.rotation.x = -Math.PI / 2; stage.add(g); for (const z of [-4, 4]) { const p = new THREE.Mesh(new THREE.CircleGeometry(2.6, 30), toon("#e8e0c0")); p.rotation.x = -Math.PI / 2; p.position.set(0, 0.02, z); stage.add(p); } }
function showBattle() {
  const B = BT.B; BT.view = BT.view || { a: null, b: null, flash: [0, 0] };
  for (const [k, s, z] of [["a", BT.side, 4], ["b", 1 - BT.side, -4]]) {
    const m = active(B, s), key = s + ":" + B.sides[s].cur;
    if (BT.view[k]?.key !== key) { if (BT.view[k]) stage.remove(BT.view[k].g); const sp = L.SPECIES_BY_ID[m.species], g = makeMon(sp, Math.min(1.6, 1.8 / Math.max(0.6, sp.h)) * Math.min(1.6, L.SIZE_BY_ID[m.size].scale), m.variant); g.position.z = z; g.rotation.y = z > 0 ? Math.PI : 0; stage.add(g); BT.view[k] = { g, key, s }; }
    BT.view[k].g.visible = m.hp > 0;
  }
}
function hideBattle() { if (!BT.view) return; for (const k of ["a", "b"]) if (BT.view[k]) stage.remove(BT.view[k].g); BT.view = null; }
function flash(s) { if (!BT.view) return; for (const k of ["a", "b"]) if (BT.view[k]?.s === s) BT.view[k].hit = 0.4; }


// ---- loop
let last = performance.now(), T = 0, WT = 0;
const camGoal = new THREE.Vector3(), lookGoal = new THREE.Vector3(), look = new THREE.Vector3(0, 0, -12);
const cRed = new THREE.Color("#ff5a3a"), cYel = new THREE.Color("#ffd23d"), cGrn = new THREE.Color("#5ad85a");
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t; T += dt;
  const ws = seq ? seq.world : 1, wdt = dt * ws; WT += wdt;
  moveMons(wdt, WT);
  for (let i = misses.length - 1; i >= 0; i--) if (misses[i](dt)) misses.splice(i, 1);
  // trainer: wind-up, then throw, then follow-through
  if (windup > 0) { windup -= dt; arm.rotation.x = -2.6 * (1 - Math.max(0, windup) / C.FEEL.windup); trainer.children[1].rotation.y = 0.3; if (windup <= 0) { windup = 0; throwBall(); } }
  else if (follow > 0) { follow -= dt; arm.rotation.x = -2.6 + 3.8 * (1 - follow / 0.3); trainer.children[1].rotation.y = -0.2; }
  else { arm.rotation.x *= 0.85; trainer.children[1].rotation.y *= 0.85; }
  if (BT.view) {
    for (const k of ["a", "b"]) { const v = BT.view[k]; if (!v) continue; animateMon(v.g, T + (k === "a" ? 0 : 1.3), dt, "idle"); v.hit = Math.max(0, (v.hit || 0) - dt); v.g.position.x = v.hit ? Math.sin(T * 60) * 0.25 : 0; }
    cam.position.lerp(tmp.set(400 + 6, 3.5, 7.5), 0.1); cam.lookAt(400 - 1.5, 0.8, 0);
    ring.visible = arc.visible = false; card.style.display = "none"; meter.style.display = "none";
    lookGoal.set(0, 0, -10);
  } else {
    if (holding) { holdT += dt; power = (1 - Math.cos(holdT * C.METER_SPEED)) / 2; meterTone(power); }
    let a = flying ? flying.a : seq ? lastAim : aimAt(holding ? power : devPow ?? 0.5);
    curLock = !flying && !seq && windup <= 0 ? lockOn(a) : null;
    if (curLock) { a = aimOnMon(curLock); curLock.hold = 0.3; }
    if (!flying && !seq && windup <= 0) lastAim = a;
    const tg = curLock || (!flying && !seq && targetOf(a));
    ring.visible = !seq; ring.position.set(a.x, a.y + 0.12, a.z); ring.scale.setScalar(Math.max(1, a.d / 30) * (1 + Math.sin(T * 6) * 0.06));
    ring.material.color.set(tg ? C.TIERS[L.SPECIES_BY_ID[tg.species].tier].color : "#ffffff");
    arc.visible = holding; if (holding) { const p = arcGeo.attributes.position; for (let i = 0; i < ARC_N; i++) { arcPos(a, i / (ARC_N - 1), tmp); p.setXYZ(i, tmp.x, tmp.y, tmp.z); } p.needsUpdate = true; arc.computeLineDistances();
      arc.material.color.copy(power < 0.5 ? cGrn.clone().lerp(cYel, power * 2) : cYel.clone().lerp(cRed, (power - 0.5) * 2)); }
    if (!flying) { meter.style.display = holding ? "" : "none"; meter.firstChild.style.width = (power * 100) + "%"; meter.classList.toggle("max", power > 0.97);
      meter.dataset.d = power > 0.97 ? "MAX RANGE!" : `${Math.round(a.d)} m · ${biomeOf(a.d).name}`; }
    trainer.rotation.y = -yaw;
    // camera: behind the trainer while aiming, chasing the ball in flight, close on the ball during a catch
    if (seq) { const f = seq.focus, d = seq.dist; camGoal.set(f.x + 0.25 * d, f.y + d * 0.42, f.z + d); lookGoal.copy(f); }
    else if (flying) { const p = flying.mesh.position; camGoal.set(p.x * 0.7, p.y + 3 + flying.a.d * 0.04, p.z + 8 + flying.a.d * 0.06); lookGoal.copy(p); }
    else { const back = 8 + lastAim.d * 0.1, h = 6 + lastAim.d * 0.16; camGoal.set(-Math.sin(yaw) * back, h, Math.cos(yaw) * back + 1.5); lookGoal.set(lastAim.x * 0.6, lastAim.y * 0.6, lastAim.z * 0.6); }
    if (devCam) { camGoal.copy(devCam[0]); lookGoal.copy(devCam[1]); }
    const k = seq ? 0.07 : flying ? 0.12 : 0.08;
    cam.position.lerp(camGoal, k); look.lerp(lookGoal, k * 1.5); cam.lookAt(look);
    drawCard(a);
  }
  fx.applyCam(cam, BASE_FOV, T, dt);
  tickBall(dt); if (seq) seq.update(dt);
  parts.update(wdt || dt * 0.02); smoke.update(wdt || dt * 0.02); tickFloaters(wdt);
  world.update(WT, wdt, Math.max(0, -look.z), cam);
  if (boardDirty) drawBoard();
  tickMoney(dt);
  R.render(scene, cam);
  raf = requestAnimationFrame(frame);
}
let raf = 0;
hud(); raf = requestAnimationFrame(frame);
// leaving the page: free the GPU and sockets
addEventListener("pagehide", () => { cancelAnimationFrame(raf); meterOff(); hub?.close(); BT.conn?.close(); world.dispose(); parts.dispose(); smoke.dispose(); R.dispose(); });
window.__pk = { S, mons, BT, choose, openPanel, world, cam,
  get seq() { return seq; },
  throwAt(x, z) { if (busy()) return false; yaw = Math.atan2(x, -z); power = Math.hypot(x, z) / ballOf().range; lastAim = aimAt(power); startThrow(); return true; },
};
if (DEV) Object.assign(window.__pk, {
  force(v) { devForce = v; },
  view(p, l) { devCam = p ? [new THREE.Vector3(...p), new THREE.Vector3(...l)] : null; },
  aim(d, y = 0) { if (!S.balls.includes("master")) S.balls.push("master"); S.ball = "master"; drawRange(); yaw = y; devPow = d / ballOf().range; hud(); },   // true = next throws catch, false = break free, null = real odds
  spawnTier(tier, o = {}) {      // put a Pokémon of that tier right in front of the line
    const sp = C.SPECIES.find((s) => s.tier === tier && (!o.species || s.id === o.species)) || C.SPECIES.find((s) => s.tier === tier);
    const b = biomeOf(-(o.z ?? -14));
    return spawnMon(b, { roll: { species: sp.id, size: o.size || "normal", variant: o.variant || null }, x: o.x ?? 0, z: o.z ?? -14 });
  },
});
