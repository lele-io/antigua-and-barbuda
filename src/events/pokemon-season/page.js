// Rally Riot: Pokémon Season (pokeseason.html). Throw Poké Balls at wild Pokémon down a long field; every hit is a catch
// (the one you hit: wild spawns are rolled with your ball's luck); caught Pokémon earn Poké Dollars on your Ranch; train Range at the
// targets to open farther biomes; buy balls / targets / Ranch slots / Eggs in the Poké Mart.
// Rules: logic.js (pure). Numbers: config.js. Scene: world.js. Catch reveal: catch.js. Save: localStorage SAVE_KEY.
import * as THREE from "three";
import * as C from "./config.js";
import * as L from "./logic.js";
import { World, loadProps, groundY, DROP, THROW_ZONE, RANCH, TRAIN, MART, CHEST, RANGER, DEX, FIELD_END } from "./world.js";
import { CatchSeq, monName } from "./catch.js";
import { dressVariant } from "./variants.js";
import { makeMon, animateMon, makeBall, nameplate, glowSprite, toonRamp } from "../../pokemon/models.js";
import { loadPkModels } from "../../pokemon/pkmodels.js";
import { sfx, meter as meterTone, meterOff, setSound } from "../../pokemon/sfx.js";
import * as fx from "../../pokemon/fx.js";
import { connect } from "../../net.js";
import * as O from "./online.js";

const DEV = import.meta.env.DEV;
const $ = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const k in attrs) { const v = attrs[k]; if (v == null || v === false) continue; if (k.startsWith("on")) e[k] = v; else if (k === "style") e.style.cssText = v; else if (k === "class") e.className = v; else e.setAttribute(k, v); } for (const c of kids.flat()) if (c != null && c !== false) e.append(c); return e; };
const N = L.fmtNum, now = () => Date.now();
const clock = (s) => { s = Math.max(0, Math.ceil(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0"); };

// ---- season gate: flag + dates (?force skips the dates for playtests)
const force = new URLSearchParams(location.search).has("force");
if (!C.POKEMON_SEASON_ENABLED || (!force && (now() < Date.parse(C.SEASON.start) || now() >= Date.parse(C.SEASON.end)))) {
  document.body.innerHTML = `<div class="ps-closed">Pokémon Season is not on right now.<small>${C.SEASON.start.slice(0, 10)} → ${C.SEASON.end.slice(0, 10)}</small></div>`;
  throw new Error("season closed");
}

// ---- save
let S;
try { const raw = JSON.parse(localStorage.getItem(C.SAVE_KEY) || "null"); S = raw ? { ...L.freshState(), ...raw } : L.freshState(); } catch (e) { S = L.freshState(); }
S.settings = { gfx: "medium", reduce: false, sound: true, ...(S.settings || {}) };
const save = () => { S.last = now(); try { localStorage.setItem(C.SAVE_KEY, JSON.stringify(S)); } catch (e) {} };
L.ensureResearch(S);
const away = L.offlineEarnings(S);
const rng = L.makeRng(now());
const G = C.GFX[S.settings.gfx] || C.GFX.medium;
fx.opts.reduce = S.settings.reduce; fx.opts.particles = G.particles; setSound(S.settings.sound);
const myName = (() => { try { return JSON.parse(localStorage.getItem("rallyriot.profile.v1") || "{}").name || "A trainer"; } catch (e) { return "A trainer"; } })();

// ---- renderer / scene
const canvas = $("canvas", { id: "psc" }); document.body.append(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: S.settings.gfx !== "low" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * G.pixelRatio);
renderer.shadowMap.enabled = !!G.shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, 0.1, 2000);
const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener("resize", resize); resize();
const world = new World(scene, G, await loadProps());
const parts = new fx.Particles(scene, true);
const toon = (c, o = {}) => new THREE.MeshToonMaterial({ color: c, gradientMap: toonRamp(), ...o });

// ---- the trainer: blocky, cap, glove holding the ball
const trainer = new THREE.Group(), arm = new THREE.Group();
{
  const B = (w, h, d, c, x, y, z, p = trainer) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon(c)); m.position.set(x, y, z); m.castShadow = true; p.add(m); return m; };
  for (const s of [-1, 1]) B(0.22, 0.7, 0.24, "#2a3a6a", s * 0.13, 0.35, 0);
  B(0.55, 0.62, 0.32, "#e8303a", 0, 1.0, 0); B(0.56, 0.12, 0.33, "#f4f4f4", 0, 0.78, 0);
  B(0.44, 0.44, 0.4, "#f2c8a0", 0, 1.55, 0);
  B(0.48, 0.14, 0.44, "#e8303a", 0, 1.8, 0); B(0.5, 0.05, 0.28, "#e8303a", 0, 1.74, -0.3); B(0.16, 0.1, 0.05, "#f4f4f4", 0, 1.82, -0.22);
  for (const s of [-1, 1]) B(0.07, 0.07, 0.02, "#1a1a2a", s * 0.1, 1.58, -0.21);
  B(0.12, 0.5, 0.14, "#e8303a", -0.34, 1.0, 0);
  arm.position.set(0.34, 1.25, 0); trainer.add(arm);
  B(0.13, 0.5, 0.14, "#e8303a", 0, -0.22, 0, arm); B(0.18, 0.18, 0.2, "#3a3a4a", 0, -0.5, 0, arm);   // glove
}
scene.add(trainer);
let held = null;
// your own Rally Riot avatar replaces the blocky stand-in once the game's models are in (loaded in the background, cached from the main game)
let av = null, rig = null, hand = null, poseRun = null;
async function loadAvatar() {
  try {
    const [A, M] = await Promise.all([import("../../assets.js"), import("../../anim.js")]); await A.loadAssets();
    let look = null; try { look = JSON.parse(localStorage.getItem("rallyriot.profile.v1") || "{}").look || null; } catch (e) {}
    av = A.makeAvatar(look || {}, "#e8303a"); av.rotation.y = Math.PI; rig = new M.Rig(av); poseRun = M.poseAthlete; if (!rig.ok) { av = rig = null; return; }
    hand = av.getObjectByName("HandR");
    for (const c of [...trainer.children]) if (c !== arm) c.visible = false; arm.children.forEach((c) => (c.visible = c === held));
    trainer.add(av); holdBall();
    // the Ranger: a fixed ranger outfit on the same avatar (cap, green / khaki)
    const rv = A.makeAvatar({ hat: "cap", hatColor: "#8a6a3a", hatBand: "#3a7a4a", c1: "#3a7a4a", c2: "#c8a870", hair: "short", mouth: "smile" }, "#3a7a4a");
    rv.rotation.y = Math.PI; for (const c of ranger.children) if (c.isMesh) c.visible = false; ranger.add(rv);
    const rr = new M.Rig(rv); if (rr.ok) { rr.set("ArmL", 0.2, 0, 0.3); rr.set("ArmR", -1.6, 0, -0.6); rr.set("ForearmR", -1.2); }
  } catch (e) { console.warn("avatar", e); }
}
function holdBall() {
  if (held) held.removeFromParent(); held = makeBall(L.ballOf(S), 0.13);
  if (hand) { held.position.set(0, 0.1, 0.06); held.scale.setScalar(1 / (hand.getWorldScale(new THREE.Vector3()).x || 1)); hand.add(held); } else { held.position.set(0, -0.62, -0.05); arm.add(held); }
}
// arm.rotation.x drives the throwing arm (−1.2 = ball raised to aim, 0 = rest, +1 = follow-through); the rest of the body breathes / leans
function poseTrainer(t) {
  if (!rig) return; const a = arm.rotation.x;
  rig.reset();
  if (thrU != null) { throwPose(thrU); return; }
  if (walk.run > 0.02 || walk.air) { poseRun(rig, { run: walk.run, phase: walk.ph, air: walk.air }); rig.set("ArmR", a < 0 ? a * 2.2 : a * 0.9 - Math.sin(walk.ph) * 0.6 * walk.run, 0, a < 0 ? 0.25 : -0.1); return; }
  rig.set("ArmR", a < 0 ? a * 2.2 : a * 0.9, 0, a < 0 ? 0.25 : -0.1); rig.set("ForearmR", a < 0 ? -0.9 * -a : 0.2);
  rig.set("ArmL", 0.1 + Math.sin(t * 1.6) * 0.03 + (a < 0 ? 0.5 * -a : 0), 0, 0.15);
  rig.set("Spine", 0.04 + Math.max(0, a) * 0.25, a < 0 ? 0.2 * a : a * 0.25, 0); rig.set("Chest", Math.sin(t * 1.6) * 0.02);
  rig.bob(Math.sin(t * 1.6) * 0.006);
}
holdBall();
// overhand throw, u: 0 ready (ball up in front) .. 0.55 wound up (ball behind the head, front leg up) .. 0.85 release .. 1 follow-through
let thrU = null;
const KEYS = [   // [u, armR x, forearm, spine twist, spine lean, armL x, front thigh, front shin, back thigh]
  [0, 4.45, 1.1, -0.05, 0.02, -0.4, 0, 0.05, 0], [0.55, 2.6, 1.25, -0.3, -0.18, -1.5, -0.6, 0.95, 0.15],
  [0.85, 4.25, 0.1, 0.25, 0.34, 0.2, -0.4, 0.25, 0.45], [1, 5.55, 0.25, 0.3, 0.42, 0.4, -0.25, 0.2, 0.5]];
function throwPose(u) {
  let i = 0; while (i < KEYS.length - 2 && u > KEYS[i + 1][0]) i++;
  const A = KEYS[i], B = KEYS[i + 1], k0 = Math.max(0, Math.min(1, (u - A[0]) / (B[0] - A[0]))), k = k0 * k0 * (3 - 2 * k0), m = (j) => A[j] + (B[j] - A[j]) * k;
  rig.set("ArmR", m(1), 0, 0.3); rig.set("ForearmR", m(2)); rig.set("Spine", m(4), m(3), 0); rig.set("Chest", m(4) * 0.4, m(3) * 0.5, 0);
  rig.set("ArmL", m(5), 0, 0.2); rig.set("LegL", m(6), 0, 0.05); rig.set("ShinL", m(7)); rig.set("LegR", m(8), 0, -0.04); rig.set("ShinR", 0.2 + m(8) * 0.4);
  rig.bob(-0.02 * Math.sin(Math.min(1, u) * Math.PI));
}

const THROW_T = 1.75, THR_WIND = 1.05;   // throw cutscene length / when the wind-up starts (the dice finish rolling first)
// ---- wild Pokémon: per biome, SPAWN_PER_BIOME walkers whose species / path come from the shared clock (same for every player)
const SEG = 6, WALK = 4;   // a walker walks WALK s then stands, per SEG s segment
const wild = [];
for (let b = 0; b < C.BIOMES.length; b++) for (let j = 0; j < C.SPAWN_PER_BIOME; j++) wild.push({ b, j, slot: -1, g: null, x: 0, z: 0, y: 0, h: 1, gone: -2, busy: false, path: null, st: "idle" });
function plan(w, slot) {
  const B = C.BIOMES[w.b], r = L.makeRng(L.hash("wild", w.b, w.j, slot)), luck = L.spawnLuck(S), sp = L.rollSpecies(B.id, luck, r).sp, size = L.rollSize(r);
  const near = w.b === 0 && w.j < C.NEAR_SPAWNS, z0 = -w.b * C.BIOME_LEN - 4, z1 = near ? -C.MIN_THROW + 3 : -(w.b + 1) * C.BIOME_LEN + 4, hw = near ? 12 : C.FIELD_HALF_W - 3;
  let x = (r() * 2 - 1) * hw, z = z0 + (z1 - z0) * r(); const segs = [];
  for (let k = 0; k < C.SPAWN_SLOT_S / SEG + 1; k++) { const a = r() * Math.PI * 2, v = C.WANDER_SPEED * (0.6 + r() * 0.8); segs.push({ x, z, a, v }); x = Math.max(-hw, Math.min(hw, x + Math.sin(a) * v * WALK)); z = Math.max(z1, Math.min(z0, z + Math.cos(a) * v * WALK)); }
  return { sp, size, luck, segs, z0, z1, hw };
}
function wildPos(w, tau) {
  const k = Math.min(w.path.segs.length - 1, Math.floor(tau / SEG)), s = w.path.segs[k], into = tau - k * SEG, wk = Math.min(WALK, into);
  w.x = Math.max(-w.path.hw, Math.min(w.path.hw, s.x + Math.sin(s.a) * s.v * wk)); w.z = Math.max(w.path.z1, Math.min(w.path.z0, s.z + Math.cos(s.a) * s.v * wk));
  w.st = into < WALK ? "walk" : "idle"; w.face = s.a;
}
function disposeG(g) { g.removeFromParent(); g.traverse((o) => { o.geometry?.dispose?.(); }); }
let open = L.biomesOpen(L.effRange(S));
function updateWild(dt, t, camZ) {
  const tt = now() / 1000;
  for (const w of wild) {
    if (w.b > open) { if (w.g) { disposeG(w.g); w.g = null; } continue; }   // biomes past the next gate stay empty
    const off = (w.j / C.SPAWN_PER_BIOME) * C.SPAWN_SLOT_S, slot = Math.floor((tt + off) / C.SPAWN_SLOT_S), tau = tt + off - slot * C.SPAWN_SLOT_S;
    if (slot !== w.slot) {
      if (w.busy) continue;
      w.slot = slot; w.path = plan(w, slot); if (w.g) { disposeG(w.g); w.g = null; }
    }
    if (w.gone === w.slot || w.busy) continue;
    wildPos(w, tau);
    const near = w.z > camZ - 270 && w.z < camZ + 30;
    if (near && !w.g) {
      w.g = makeMon(w.path.sp, C.MON_VIS * L.SIZE_BY_ID[w.path.size].scale); w.h = w.g.userData.h; scene.add(w.g);
      parts.emit(w.x, groundY(w.x, w.z) + 0.5, w.z, 8, { color: "#ffffff", speed: 2, size: 0.5, life: 0.5, gravity: 0 });
    }
    if (!w.g) continue;
    w.g.visible = near; if (!near) continue;
    w.y = groundY(w.x, w.z); w.g.position.set(w.x, w.y, w.z);
    const want = w.face ?? 0; let d = want - w.g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); w.g.rotation.y += d * Math.min(1, dt * 5);
    animateMon(w.g, t, dt, w.st, Math.abs(w.z - camZ) > G.animDist);
  }
}
const hitR = (w) => Math.max(1.8, C.HIT_RADIUS * Math.sqrt(w.g?.userData.scale || 1));

// ---- Ranch Pokémon: the ones on your Ranch wander in the pen with an income bubble
const ranchMons = new Map();   // uid -> { g, bub, x, z, tx, tz, wait }
function bubble(text, color = "#8aff6a") {
  const c = document.createElement("canvas"); c.width = 256; c.height = 64; const x = c.getContext("2d");
  x.fillStyle = "rgba(16,24,20,0.8)"; x.beginPath(); x.roundRect(4, 4, 248, 56, 26); x.fill();
  x.font = "900 36px system-ui, sans-serif"; x.textAlign = "center"; x.fillStyle = color; x.fillText(text, 128, 45);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(2, 0.5, 1); return s;
}
function syncRanch() {
  const want = new Set(S.ranch), by = new Map(S.mons.map((m) => [m.uid, m]));
  for (const [u, r] of ranchMons) if (!want.has(u)) { disposeG(r.g); r.bub.material.map.dispose(); ranchMons.delete(u); }
  for (const u of S.ranch) {
    if (ranchMons.has(u) || !by.has(u)) continue;
    const m = by.get(u), sp = L.SPECIES_BY_ID[m.species], k = Math.min(L.SIZE_BY_ID[m.size].scale, 2.4 / Math.max(0.4, sp.h));
    const g = makeMon(sp, k, ["shiny", "dark", "light"].includes(m.variant) ? m.variant : null); dressVariant(g, m.variant);
    const x = RANCH.x0 + 2 + Math.random() * (RANCH.x1 - RANCH.x0 - 4), z = RANCH.z0 + 2 + Math.random() * (RANCH.z1 - RANCH.z0 - 4);
    g.position.set(x, 0, z); scene.add(g);
    const bub = bubble("+" + N(L.incomeOf(m) * L.incomeK(S)) + "/s"); bub.position.y = g.userData.h + 0.6; scene.add(bub);
    ranchMons.set(u, { g, bub, x, z, tx: x, tz: z, wait: Math.random() * 3 });
  }
}
function updateRanch(dt, t) {
  for (const r of ranchMons.values()) {
    r.wait -= dt; let st = "idle";
    if (r.wait < 0) { r.tx = RANCH.x0 + 2 + Math.random() * (RANCH.x1 - RANCH.x0 - 4); r.tz = RANCH.z0 + 2 + Math.random() * (RANCH.z1 - RANCH.z0 - 4); r.wait = 4 + Math.random() * 5; }
    const dx = r.tx - r.x, dz = r.tz - r.z, d = Math.hypot(dx, dz);
    if (d > 0.3) { const v = Math.min(d, dt * 1.1); r.x += dx / d * v; r.z += dz / d * v; st = "walk"; r.g.rotation.y = Math.atan2(dx, dz); }
    r.g.position.set(r.x, 0, r.z); r.bub.position.set(r.x, r.g.userData.h + 0.6 + Math.sin(t * 2 + r.x) * 0.08, r.z);
    animateMon(r.g, t, dt, st, false); r.g.userData.anim?.(t);
  }
}

// ---- NPCs / props you can click
const ranger = new THREE.Group();
{
  const B = (w, h, d, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon(c)); m.position.set(x, y, z); m.castShadow = true; ranger.add(m); };
  for (const s of [-1, 1]) B(0.22, 0.7, 0.24, "#3a4a2a", s * 0.13, 0.35, 0);
  B(0.56, 0.64, 0.34, "#3a7a4a", 0, 1.0, 0); B(0.44, 0.44, 0.4, "#c89a78", 0, 1.55, 0); B(0.7, 0.08, 0.7, "#8a6a3a", 0, 1.8, 0); B(0.4, 0.24, 0.4, "#8a6a3a", 0, 1.92, 0);
  const ex = nameplate("!", "Ranger", "#ffd23d", true); ex.position.y = 2.5; ex.scale.set(1.1, 0.31, 1); ranger.add(ex);
  ranger.position.copy(RANGER); ranger.rotation.y = Math.PI * 0.85; scene.add(ranger);
}
const clickables = [[world.mart, () => openPanel("mart")], [world.chest, () => claimChest()], [world.dex, () => openPanel("dex")], [ranger, () => openPanel("ranch")], [world.target, () => setMode("train")]];

// ---- HUD
const hud = $("div", { class: "ps-hud" }); document.body.append(hud);
const top = $("div", { class: "ps-top" }), rangeNum = $("b"), nextBar = $("i"), nextTxt = $("span");
top.append($("small", {}, "RANGE"), rangeNum, $("div", { class: "ps-bar" }, nextBar), nextTxt); hud.append(top);
const money = $("div", { class: "ps-money" }), monNum = $("b"), incNum = $("span"); money.append($("i", {}, "₽"), monNum, incNum); hud.append(money);
const side = $("div", { class: "ps-side" }); hud.append(side);
const btn = (label, icon, fn, cls = "") => { const b = $("button", { class: "ps-btn " + cls, onclick: (e) => { e.stopPropagation(); sfx.ui(); fn(); } }, $("span", { class: "ic" }, icon), $("span", {}, label)); return b; };
const bMart = btn("Poké Mart", "🛒", () => openPanel("mart")), bRanch = btn("Ranch", "🏡", () => openPanel("ranch")), bDex = btn("Pokédex", "📕", () => openPanel("dex"));
const bRes = btn("Research", "📋", () => openPanel("research")), bTrain = btn("Train range", "🎯", () => setMode(mode === "train" ? "aim" : "train")), bChest = btn("Free chest", "🎁", () => claimChest(), "chest");
const bSet = btn("Settings", "⚙", () => openPanel("settings"));
const bTrade = btn("Trade", "🔁", () => { openPanel("trade"); syncT = 0; }), bBoard = btn("Leaderboards", "🏆", () => openPanel("board"));
const bExit = btn("Back to Rally Riot", "🏸", () => { save(); location.href = import.meta.env.BASE_URL; });
side.append(bMart, bRanch, bDex, bRes, bTrain, bChest, bTrade, bBoard, bSet, bExit);
const hint = $("div", { class: "ps-hint" }); hud.append(hint);
const meterEl = $("div", { class: "ps-meter" }), meterFill = $("i"), meterTxt = $("b"), meterZone = $("small"); meterEl.append($("div", { class: "ps-mbar" }, meterFill), meterTxt, meterZone); hud.append(meterEl);
const rangerCard = $("div", { class: "ps-ranger", onclick: () => openPanel("ranch") }); hud.append(rangerCard);
const ballChip = $("div", { class: "ps-ball" }); hud.append(ballChip);
const playerBub = bubble("+0/s"); scene.add(playerBub);

let lastHud = "";
function drawHud() {
  const er = L.effRange(S), nb = L.nextGate(er), inc = L.incomePerSec(S);
  monNum.textContent = N(S.dollars); incNum.textContent = "+" + N(inc) + "/s";
  rangeNum.textContent = N(er);
  if (nb) { const prev = C.BIOMES[L.BIOME_INDEX[nb.id] - 1].gate || C.RANGE_START, f = Math.max(0, Math.min(1, Math.log(er / Math.max(1, prev)) / Math.log(nb.gate / Math.max(1, prev)))); nextBar.style.width = (f * 100).toFixed(1) + "%"; nextTxt.textContent = "NEXT: " + nb.name.toUpperCase() + "  " + N(er) + " / " + N(nb.gate); }
  else { nextBar.style.width = "100%"; nextTxt.textContent = "EVERY AREA OPEN"; }
  const ready = L.chestReady(S); bChest.classList.toggle("ready", ready); bChest.lastChild.textContent = ready ? "Free chest!" : "Chest " + clock((S.chestAt - now()) / 1000);
  bRes.classList.toggle("dot", !!S.research?.tasks.some((t) => t.done && !t.claimed));
  const better = (() => { const on = new Set(S.ranch); const best = [...S.mons].sort((a, b) => L.incomeOf(b) - L.incomeOf(a)).slice(0, S.slots); return best.some((m) => !on.has(m.uid)); })();
  bRanch.classList.toggle("dot", better);
  bTrain.lastChild.textContent = mode === "train" ? "Back to the line" : "Train range";
  const q = L.rangerAt(S); ranger.visible = !!q && !q.done;
  if (q && !q.done) { rangerCard.style.display = ""; rangerCard.innerHTML = ""; rangerCard.append($("b", {}, "Ranger bounty"), $("span", {}, "Wants: " + (q.size ? "Large+ " : "") + L.SPECIES_BY_ID[q.species].name), $("small", {}, "leaves in " + clock(q.left))); }
  else rangerCard.style.display = "none";
  const ball = L.ballOf(S), key = ball.id + inc;
  ballChip.innerHTML = ""; ballChip.append($("i", { style: `background:linear-gradient(${ball.c1} 50%, #f4f4f4 50%)` }), $("b", {}, ball.name), $("span", {}, "Luck ×" + (L.luckOf(S)) + " · Range ×" + ball.rangeK));
  if (key !== lastHud) { lastHud = key; const t = bubble("+" + N(inc) + "/s", "#ffe36a"); playerBub.material.map.dispose(); playerBub.material.map = t.material.map; }
}

// ---- panels
let panel = null;
function closePanel() { panel?.remove(); panel = null; }
function openPanel(kind, tab) {
  closePanel(); if (seq) return; try { document.exitPointerLock?.(); } catch (er) {}
  panel = $("div", { class: "ps-panel ps-" + kind, onclick: (e) => e.stopPropagation(), onpointerdown: (e) => e.stopPropagation() });
  const body = $("div", { class: "ps-body" });
  const title = { mart: "Poké Mart", ranch: "Ranch", dex: "Pokédex", research: "Research Board", settings: "Settings", trade: "Trade", board: "Leaderboards" }[kind];
  panel.append($("div", { class: "ps-ph" }, $("b", {}, title), $("button", { class: "ps-x", onclick: () => { sfx.ui(); closePanel(); } }, "✕")), body);
  document.body.append(panel);
  ({ mart: drawMart, ranch: drawRanch, dex: drawDex, research: drawResearch, settings: drawSettings, trade: drawTrade, board: drawBoard })[kind](body, tab);
}
const redraw = () => { if (!panel) return; const k = [...panel.classList].find((c) => c.startsWith("ps-") && c !== "ps-panel").slice(3); const tab = panel.dataset.tab; openPanel(k, tab); };
const price = (n) => $("span", { class: "ps-price" }, "₽ " + N(n));

function drawMart(body, tab = "balls") {
  panel.dataset.tab = tab;
  const tabs = $("div", { class: "ps-tabs" }); for (const [id, l] of [["balls", "Balls"], ["targets", "Targets"], ["slots", "Ranch slots"], ["eggs", "Eggs"]]) tabs.append($("button", { class: id === tab ? "on" : "", onclick: () => { sfx.ui(); openPanel("mart", id); } }, l));
  const grid = $("div", { class: "ps-grid" }); body.append(tabs, grid);
  if (tab === "balls") for (const b of C.BALLS) {
    const own = S.balls.includes(b.id), eq = S.ball === b.id, can = S.dollars >= b.cost;
    grid.append($("div", { class: "ps-item" + (eq ? " eq" : "") },
      $("i", { class: "ps-orb", style: `background:linear-gradient(${b.c1} 48%, #1c1c1c 48% 54%, #f4f4f4 54%)` }), $("b", {}, b.name),
      $("div", { class: "ps-stats" }, $("span", {}, "Luck ×" + b.luck), $("span", {}, "Range ×" + b.rangeK)),
      own ? $("button", { class: "ps-go" + (eq ? " off" : ""), disabled: eq, onclick: () => { S.ball = b.id; holdBall(); save(); redraw(); } }, eq ? "Equipped" : "Equip")
        : $("button", { class: "ps-go buy", disabled: !can, onclick: () => { if (L.buyBall(S, b.id)) { sfx.jingle(1); holdBall(); save(); redraw(); } } }, "Buy ", price(b.cost))));
  }
  if (tab === "targets") for (const t of C.TARGETS) {
    const own = S.targets.includes(t.id), eq = S.target === t.id, can = S.dollars >= t.cost;
    grid.append($("div", { class: "ps-item" + (eq ? " eq" : "") }, $("i", { class: "ps-orb tgt", style: `--c:${t.color}` }), $("b", {}, t.name),
      $("div", { class: "ps-stats" }, $("span", {}, "+" + N(t.gain) + " range a hit")),
      own ? $("button", { class: "ps-go" + (eq ? " off" : ""), disabled: eq, onclick: () => { S.target = t.id; world.setTarget(t.color); save(); redraw(); } }, eq ? "In use" : "Use")
        : $("button", { class: "ps-go buy", disabled: !can, onclick: () => { if (L.buyTarget(S, t.id)) { sfx.jingle(1); world.setTarget(L.targetOf(S).color); save(); redraw(); } } }, "Buy ", price(t.cost))));
  }
  if (tab === "slots") {
    const c = C.slotCost(S.slots), max = S.slots >= C.RANCH_MAX;
    grid.append($("div", { class: "ps-item wide" }, $("b", {}, "Ranch slots: " + S.slots + " / " + C.RANCH_MAX), $("div", { class: "ps-stats" }, $("span", {}, "More Pokémon earning at once")),
      max ? $("button", { class: "ps-go off", disabled: true }, "Full") : $("button", { class: "ps-go buy", disabled: S.dollars < c, onclick: () => { if (L.buySlot(S)) { L.equipBest(S); syncRanch(); sfx.jingle(1); save(); redraw(); } } }, "Buy slot ", price(c))));
  }
  if (tab === "eggs") C.BIOMES.forEach((B, i) => {
    const ok = i < open, c = C.eggCost(i);
    const top3 = L.speciesOf(B.id).filter((s) => L.tierIndex(s.tier) >= 2).map((s) => s.name).slice(0, 3).join(", ");
    grid.append($("div", { class: "ps-item" + (ok ? "" : " locked") }, $("i", { class: "ps-orb egg", style: `--c:${B.ground[0]}` }), $("b", {}, B.name + " Egg"),
      $("div", { class: "ps-stats" }, $("span", {}, "Luck ×" + C.EGG_LUCK), $("span", {}, ok ? "Rare: " + top3 : "Open " + B.name + " first")),
      $("button", { class: "ps-go buy", disabled: !ok || S.dollars < c, onclick: () => { const r = L.buyEgg(S, B.id, rng); if (r) { save(); closePanel(); hatch(r); } } }, "Buy ", price(c))));
  });
}
function monRow(m, on, q) {
  const sp = L.SPECIES_BY_ID[m.species], T = C.TIERS[sp.tier], row = $("div", { class: "ps-row" + (on ? " on" : "") });
  row.append($("i", { class: "ps-dot", style: `--c:${T.color}` }), $("div", { class: "ps-rn" }, $("b", { class: m.variant === "rainbow" ? "rainbow" : "" }, monName(m)), $("small", { style: `color:${T.color}` }, T.name + (m.variant ? " · " + L.VARIANT_BY_ID[m.variant].name : ""))),
    $("span", { class: "ps-ri" }, "+" + N(L.incomeOf(m) * L.incomeK(S)) + "/s"));
  if (L.rangerMatches(q, m)) row.append($("button", { class: "ps-go buy", onclick: () => { const v = L.rangerTurnIn(S, m.uid); if (v) { sfx.fanfare(); fx.banner("Bounty paid!", "+₽ " + N(v) + " · Luck ×2 for 5 min", "#ffd23d"); L.equipBest(S); syncRanch(); save(); redraw(); } } }, "Give to Ranger"));
  row.append($("button", { class: "ps-go", onclick: () => { if (on) S.ranch = S.ranch.filter((u) => u !== m.uid); else if (S.ranch.length < S.slots) S.ranch.push(m.uid); else return; syncRanch(); save(); redraw(); } }, on ? "Store" : "Place"));
  row.append($("button", { class: "ps-go red", title: "Release for ₽ " + N(L.incomeOf(m) * C.SELL_K), onclick: () => { if (on && S.ranch.length <= 1) return; const v = L.release(S, m.uid); sfx.coin(); fx.slam("+₽ " + N(v), "ps-pop", 1); syncRanch(); save(); redraw(); } }, "Release"));
  return row;
}
function drawRanch(body) {
  const inc = L.incomePerSec(S), q = L.rangerAt(S), on = new Set(S.ranch);
  body.append($("div", { class: "ps-rh" }, $("div", {}, $("b", {}, "+" + N(inc) + "/s"), $("small", {}, S.ranch.length + " / " + S.slots + " on the Ranch · " + S.mons.length + " caught" + (L.pagesDone(S) ? " · Pokédex ×" + L.incomeK(S).toFixed(1) : ""))),
    $("button", { class: "ps-go buy big", onclick: () => { L.equipBest(S); syncRanch(); sfx.jingle(0); save(); redraw(); } }, "Equip Best")));
  if (q && !q.done) body.append($("div", { class: "ps-note" }, "Ranger bounty: a " + (q.size ? "Large or bigger " : "") + L.SPECIES_BY_ID[q.species].name + " (" + clock(q.left) + " left). Pays ₽ " + N(Math.max(C.RANGER_MIN, inc * C.RANGER_PAY_S)) + " + Luck ×2."));
  const list = $("div", { class: "ps-list" }); body.append(list);
  const sorted = [...S.mons].sort((a, b) => (on.has(b.uid) - on.has(a.uid)) || L.incomeOf(b) - L.incomeOf(a));
  for (const m of sorted.slice(0, 120)) list.append(monRow(m, on.has(m.uid), q));
  if (!S.mons.length) list.append($("div", { class: "ps-empty" }, "No Pokémon yet. Throw a ball at one on the field!"));
}
function drawDex(body) {
  const total = C.SPECIES.length, have = L.dexCount(S);
  body.append($("div", { class: "ps-rh" }, $("div", {}, $("b", {}, have + " / " + total), $("small", {}, "A finished area page: +10% income, +10% training, and its ball trail"))));
  const list = $("div", { class: "ps-dex" }); body.append(list);
  C.BIOMES.forEach((B, i) => {
    const done = L.pageDone(S, B.id), sec = $("div", { class: "ps-page" + (done ? " done" : "") });
    sec.append($("h4", {}, B.name, done ? $("span", {}, "✓ COMPLETE") : $("span", {}, L.speciesOf(B.id).filter((s) => S.dex[s.id]).length + " / " + L.speciesOf(B.id).length)));
    const g = $("div", { class: "ps-dg" });
    for (const sp of L.speciesOf(B.id)) { const d = S.dex[sp.id], T = C.TIERS[sp.tier];
      g.append($("div", { class: "ps-dc" + (d ? "" : " no"), style: `--c:${T.color}` }, $("b", {}, d ? sp.name : "???"), $("small", {}, T.name + (d ? " · ×" + d.n : "")), d?.v.length ? $("div", { class: "ps-vd" }, d.v.map((v) => $("i", { title: L.VARIANT_BY_ID[v].name, style: `background:${L.VARIANT_BY_ID[v].color}` }))) : null)); }
    sec.append(g); list.append(sec);
  });
}
function drawResearch(body) {
  const R = L.ensureResearch(S), left = (Date.parse(R.day + "T00:00:00Z") + 86400e3 - now()) / 1000;
  body.append($("div", { class: "ps-note" }, "New tasks in " + clock(left) + " (00:00 UTC)"));
  const pool = Object.fromEntries(C.RESEARCH_POOL.map((t) => [t.id, t]));
  for (const t of R.tasks) {
    const d = pool[t.id], need = t.need || (d.kind === "earn" ? Math.max(1, Math.round(L.incomePerSec(S) * d.earnSecs)) || 1000 : 1), f = Math.min(1, t.n / need);
    body.append($("div", { class: "ps-task" + (t.claimed ? " claimed" : t.done ? " done" : "") }, $("b", {}, d.text), $("div", { class: "ps-bar" }, $("i", { style: `width:${f * 100}%` })),
      $("small", {}, N(t.n) + " / " + N(need)),
      t.claimed ? $("span", { class: "ps-ok" }, "✓ Claimed") : $("button", { class: "ps-go buy", disabled: !t.done, onclick: () => { const v = L.claimResearch(S, t.id); if (v) { sfx.jingle(2); fx.confetti(40, ["#ffd23d", "#fff", "#4aa8ff"]); fx.slam("+₽ " + N(v), "ps-pop", 1.2); save(); redraw(); } } }, "Claim ", price(L.researchPay(S, t.id)))));
  }
}
function drawSettings(body) {
  const row = (label, el) => $("div", { class: "ps-set" }, $("b", {}, label), el);
  const seg = (opts, cur, fn) => $("div", { class: "ps-tabs" }, opts.map(([v, l]) => $("button", { class: v === cur ? "on" : "", onclick: () => { sfx.ui(); fn(v); } }, l)));
  body.append(
    row("Graphics", seg([["low", "Low"], ["medium", "Medium"], ["high", "High"]], S.settings.gfx, (v) => { S.settings.gfx = v; save(); location.reload(); })),
    row("Reduce shake and flashes", seg([[false, "Off"], [true, "On"]], S.settings.reduce, (v) => { S.settings.reduce = v; fx.opts.reduce = v; save(); redraw(); })),
    row("Sound", seg([[true, "On"], [false, "Off"]], S.settings.sound, (v) => { S.settings.sound = v; setSound(v); save(); redraw(); })),
    $("div", { class: "ps-note" }, "Season: " + C.SEASON.start.slice(0, 10) + " → " + C.SEASON.end.slice(0, 10) + ". Progress is saved in this browser."));
}

// ---- free chest
function claimChest() {
  if (!L.chestReady(S)) { fx.slam("Next chest in " + clock((S.chestAt - now()) / 1000), "ps-pop small", 1.2); return; }
  const r = L.openChest(S, rng); if (!r) return;
  world.chestLid.rotation.x = -1.2; setTimeout(() => (world.chestLid.rotation.x = 0), 1500);
  parts.emit(CHEST.x, 1.2, CHEST.z, 40, { colors: ["#ffd23d", "#fff", "#ff6a8a"], speed: 5, size: 0.35, life: 0.9, gravity: 4 });
  sfx.fanfare(); fx.banner(r.kind === "dollars" ? "+₽ " + N(r.value) : r.text, "Free chest", "#ffd23d", 3); save();
}

// ---- modes: aim (at the line) / train (at the target) / flight (ball in the air) / seq (catch reveal)
let mode = "aim", seq = null, flight = null, holding = false, holdT = 0, power = 0, aimYaw = 0, lock = null, trainT = 0;
const lockRing = new THREE.Mesh(new THREE.RingGeometry(1, 1.25, 36), new THREE.MeshBasicMaterial({ color: "#ffd23d", transparent: true, depthWrite: false, side: THREE.DoubleSide }));
lockRing.rotation.x = -Math.PI / 2; scene.add(lockRing);
const landRing = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.8, 28), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
landRing.rotation.x = -Math.PI / 2; scene.add(landRing);
const maxRing = new THREE.Mesh(new THREE.RingGeometry(0.98, 1, 120, 1, Math.PI * 0.5, Math.PI), new THREE.MeshBasicMaterial({ color: "#ff5a5a", transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
maxRing.rotation.x = -Math.PI / 2; maxRing.position.y = 0.15; scene.add(maxRing);
const arcN = 40, arcGeo = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(arcN * 3), 3));
const arcLine = new THREE.Line(arcGeo, new THREE.LineDashedMaterial({ color: "#ffffff", dashSize: 0.6, gapSize: 0.4, transparent: true, opacity: 0.8 })); scene.add(arcLine);
const lockPlate = nameplate("", "", "#ffd23d", false); lockPlate.visible = false; scene.add(lockPlate);
let lockPlateKey = "";

// ---- scope: hold click = look through it (W / S / wheel zoom), release = throw at the crosshair
const scope = $("div", { class: "ps-scope" }), scRail = $("i"), scRead = $("div", { class: "ps-sc-read" }), scTags = $("div", { class: "ps-sc-tags" });
scope.append($("div", { class: "ps-sc-ring" }), $("div", { class: "ps-sc-cross" }), $("div", { class: "ps-sc-title out" }, "THROW AT A POKÉMON!"),
  $("div", { class: "ps-sc-zoom" }, $("b", {}, "W"), $("small", {}, "zoom in"), $("div", { class: "ps-sc-rail" }, scRail), $("small", {}, "zoom out"), $("b", {}, "S")), scRead, scTags);
hud.append(scope);
const dot = $("div", { class: "ps-dot" }); hud.append(dot);
const tagEls = [];
let zoom = C.SCOPE_FOV[0], pitch = -0.08, aimMax = false, aimFar = 0, scoping = false;
const aimPt = new THREE.Vector3(), keys = new Set();
// walking the plateau (WASD, camera-relative; Space hops; right-drag or Q / E turns the camera); throws measure range from the line in front of you
const walk = { run: 0, ph: 0, air: false, vy: 0, face: 0 }, SPAWN = new THREE.Vector3(0, 0, 2.4);
let camYaw = 0, camPitch = -0.12, near = null;
const locked = () => document.pointerLockElement === canvas;
const inZone = () => Math.abs(trainer.position.x) <= THROW_ZONE.x && trainer.position.z <= THROW_ZONE.z1 && !walk.air;
function grabMouse() { try { const r = canvas.requestPointerLock?.(); r?.catch?.(() => {}); } catch (er) {} }
const lineO = () => new THREE.Vector3(trainer.position.x, 0, 0);
// things you bump into: [x, z, radius]; the Ranch pen is a box you walk around
const SOLID = [[MART.x, MART.z, 2.8], [CHEST.x, CHEST.z, 1], [DEX.x, DEX.z, 1.8], [RANGER.x, RANGER.z, 0.6], [TRAIN.target.x, TRAIN.target.z, 1.1],
  [(RANCH.x0 + RANCH.x1) / 2 - 3, RANCH.z1 + 4.5, 4.5], [-9, 6, 0.3], [8.5, 4, 0.3], [10, 18, 0.3], [-4, 20, 0.3], [20, 6, 0.3]];
const NEAR = () => [[MART, 3.8, "Poké Mart", () => openPanel("mart")], [CHEST, 2.2, "Free chest", () => claimChest()], [DEX, 3, "Pokédex", () => openPanel("dex")],
  [RANGER, 2.2, "Ranger · Ranch", () => openPanel("ranch")], [TRAIN.stand, 2.4, "Train range", () => setMode("train")]];
function walkTick(dt) {
  const f = (keys.has("w") || keys.has("arrowup") ? 1 : 0) - (keys.has("s") || keys.has("arrowdown") ? 1 : 0), r = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
  const p = trainer.position, mv = new THREE.Vector3(Math.sin(camYaw) * f + Math.cos(camYaw) * r, 0, -Math.cos(camYaw) * f + Math.sin(camYaw) * r);
  const on = mv.lengthSq() > 0 && !panel; walk.run += ((on ? 1 : 0) - walk.run) * Math.min(1, dt * 10);
  if (on) {
    mv.normalize().multiplyScalar(7.5 * dt); p.add(mv);
    const fy = Math.atan2(mv.x, -mv.z); let d = fy - walk.face; d = Math.atan2(Math.sin(d), Math.cos(d)); walk.face += d * Math.min(1, dt * 14);
    walk.ph += dt * 11;
  }
  // stay on the plateau, off the buildings, out of the pen
  p.x = Math.max(-HUB_W, Math.min(HUB_W, p.x)); p.z = Math.max(0.6, Math.min(44, p.z));
  for (const [x, z, rr] of SOLID) { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), m = rr + 0.4; if (d < m && d > 1e-4) { p.x = x + (dx / d) * m; p.z = z + (dz / d) * m; } }
  const R = RANCH, m = 0.5; if (p.x > R.x0 - m && p.x < R.x1 + m && p.z > R.z0 - m && p.z < R.z1 + m) {
    const o = [[p.x - (R.x0 - m), 0], [(R.x1 + m) - p.x, 1], [p.z - (R.z0 - m), 2], [(R.z1 + m) - p.z, 3]].sort((a, b) => a[0] - b[0])[0][1];
    if (o === 0) p.x = R.x0 - m; else if (o === 1) p.x = R.x1 + m; else if (o === 2) p.z = R.z0 - m; else p.z = R.z1 + m;
  }
  // hop
  if (walk.air) { walk.vy -= 26 * dt; p.y += walk.vy * dt; if (p.y <= 0) { p.y = 0; walk.air = false; walk.vy = 0; } }
  trainer.rotation.y = -walk.face; aimYaw = walk.face;
  // E near something = use it
  near = null; let nd = 1e9; for (const n of NEAR()) { const d = Math.hypot(p.x - n[0].x, p.z - n[0].z); if (d < n[1] && d < nd) { nd = d; near = n; } }
}
const HUB_W = 52;
// walking onto the throwing area: a short cutscene (swoop from a side close-up up over the shoulder to the field) + the edge lights up
let intro = null, zoneArmed = false, zoneLit = 0;
function zoneWatch() {
  const p = trainer.position, Z = THROW_ZONE, inside = inZone();
  if (!inside && (Math.abs(p.x) > Z.x + 1.2 || p.z > Z.z1 + 1.2)) zoneArmed = true;
  if (inside && zoneArmed && !intro && !scoping && mode === "aim") {
    zoneArmed = false; intro = { t: 0, from: camPos.clone(), look: camLook.clone(), z: Math.min(p.z, 2.2) };
    fx.slam("THROWING AREA", "ps-pop", 1.3, "#ffd23d"); sfx.whoosh(); zoneLit = 2.2; keys.clear();
  }
}
const INTRO_T = 1.5;
function introTick(dt) {
  const I = intro, p = trainer.position; I.t += dt;
  // step up to the edge, turn to the field
  const tz = Math.max(THROW_ZONE.z0 + 1.2, I.z - 0.8), dz = tz - p.z; if (Math.abs(dz) > 0.03 && I.t < 1) { p.z += Math.sign(dz) * Math.min(Math.abs(dz), dt * 3.5); walk.run += (0.6 - walk.run) * Math.min(1, dt * 10); walk.ph += dt * 9; } else walk.run *= Math.exp(-dt * 10);
  let d = -walk.face; d = Math.atan2(Math.sin(d), Math.cos(d)); walk.face += d * Math.min(1, dt * 6); trainer.rotation.y = -walk.face;
  arm.rotation.x += (-0.7 * Math.min(1, I.t / 0.6) - arm.rotation.x) * Math.min(1, dt * 8);
  if (I.t >= INTRO_T) { intro = null; camYaw = 0; camPitch = -0.12; fx.slam("Click to aim", "ps-pop small", 1.1); }
}
const eye = () => new THREE.Vector3(trainer.position.x, 1.75, trainer.position.z - 0.3);
const aimDir = () => new THREE.Vector3(Math.sin(aimYaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(aimYaw) * Math.cos(pitch));
function scopeAim() {
  // crosshair target: the Pokémon nearest the centre (snap grows with its size on screen) within range, else the ground (capped at max range)
  const e = eye(), md = maxDist(), th = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), v = new THREE.Vector3(), R = Math.min(innerWidth, innerHeight) * 0.44;
  let best = null, bd = 1e9, n = 0;
  for (const w of wild) {
    if (!w.g || !w.g.visible || w.busy || w.gone === w.slot) continue;
    v.set(w.x, w.y + w.h * 0.5, w.z).project(camera); if (v.z > 1) continue;
    const px = (v.x * 0.5 + 0.5) * innerWidth, py = (-v.y * 0.5 + 0.5) * innerHeight; if (Math.hypot(px - innerWidth / 2, py - innerHeight / 2) > R) continue;
    const dist = Math.hypot(w.x - e.x, w.z - e.z), far = Math.hypot(w.x - trainer.position.x, w.z);
    const r = Math.max(C.SCOPE_SNAP, (w.h * 0.6) / (dist * th)), d = Math.hypot(v.x * camera.aspect, v.y) / 2, inR = far <= md + 2;
    if (inR && d < r && d < bd) { bd = d; best = w; }
    const busyTag = tagEls.slice(0, n).some((o) => Math.abs(parseFloat(o.style.left) - px) < 70 && Math.abs(parseFloat(o.style.top) - (py - 18)) < 60);
    if (n < 10 && !busyTag && py > innerHeight / 2 - R + 30) { const el = tagEls[n] || (tagEls[n] = scTags.appendChild($("div", { class: "ps-sc-tag" }))); const T0 = C.TIERS[w.path.sp.tier];
      el.style.display = ""; el.style.left = px + "px"; el.style.top = py - Math.min(160, (w.h * innerHeight) / (dist * th * 2)) * 0.6 - 18 + "px";
      el.style.setProperty("--c", T0.color); el.textContent = inR ? T0.name.toUpperCase() : "OUT OF RANGE"; el.classList.toggle("far", !inR); el.dataset.w = w.b + ":" + w.j; n++; }
  }
  for (let i = n; i < tagEls.length; i++) tagEls[i].style.display = "none";
  for (const el of tagEls) el.classList.toggle("on", !!best && el.dataset.w === best.b + ":" + best.j);
  const dir = aimDir(); let t = md * 1.6;
  for (let q = 0.5; q < md * 1.6; q += Math.max(0.5, q * 0.02)) { const p = e.clone().addScaledVector(dir, q); if (p.y <= groundY(p.x, p.z)) { t = q; break; } }
  const p = e.clone().addScaledVector(dir, t), O = lineO(), fl = Math.hypot(p.x - O.x, Math.min(0, p.z));
  aimMax = !best && fl > md; if (aimMax) { const k = md / fl; p.set(O.x + (p.x - O.x) * k, 0, Math.min(0, p.z) * k); }
  p.y = groundY(p.x, p.z); aimPt.copy(p); aimFar = best ? Math.hypot(best.x - O.x, best.z) : Math.min(fl, md);
  return best;
}
// luck roll shown right after a throw: base luck, then each die multiplies, then they merge
function luckShow(base, dice) {
  const box = $("div", { class: "ps-luck" }), num = $("b", { class: "out" }, "Shiny luck ×" + N(base)), row = $("div", { class: "ps-dice" }); box.append(num, row); fx.fxLayer().append(box);
  sfx.pop();
  dice.faces.forEach((f, i) => setTimeout(() => { const d = $("div", { class: "ps-die" + (f > 1 ? " good" : "") }, $("i", {}, String(f === 2 ? 6 : f === 1.5 ? 5 : f === 1.2 ? 4 : 1 + Math.floor(Math.random() * 3))), $("span", {}, "×" + f)); row.append(d); sfx.tick(4 + i * 3); }, 300 + i * 260));
  const tot = base * dice.k, end = 300 + dice.faces.length * 260;
  setTimeout(() => { row.classList.add("merge"); fx.rollNumber(num, base * 10, tot * 10, 0.35, (v) => "Shiny luck ×" + N(v / 10)); }, end + 120);
  setTimeout(() => { fx.punch(num); num.classList.toggle("big", dice.k >= 2); if (dice.k >= 2) { sfx.slam(); fx.kick(3); } }, end + 520);
  setTimeout(() => box.classList.add("gone"), 1750); setTimeout(() => box.remove(), 2100);
}
const leaveBtn = $("button", { class: "ps-leave", onclick: (e) => { e.stopPropagation(); sfx.ui(); setMode("aim"); } }, "LEAVE"); hud.append(leaveBtn);

function setMode(m) {
  if (seq || flight) return; mode = m; closePanel();
  if (m === "train") { backAt.copy(trainer.position); trainer.position.copy(TRAIN.stand); trainer.rotation.y = 0; fx.slam("Training! Range goes up by itself", "ps-pop small", 1.6); }
  else { trainer.position.copy(backAt); trainer.rotation.y = -walk.face; }
}
const backAt = SPAWN.clone();
const camRay = new THREE.Raycaster(), camBlock = [world.mart, world.dex, world.chest].filter(Boolean);
setMode("aim");
const maxDist = () => L.throwDist(L.effRange(S));
const handPos = () => hand ? hand.getWorldPosition(new THREE.Vector3()) : arm.localToWorld(new THREE.Vector3(0, -0.62, -0.05));
function landingPoint() { const d = Math.max(3, power * maxDist()); return new THREE.Vector3(trainer.position.x + Math.sin(aimYaw) * d, 0, trainer.position.z - Math.cos(aimYaw) * d); }
function findLock(p) {
  let best = null, bd = C.LOCK_R + p.length() * 0.05;
  for (const w of wild) { if (!w.g || !w.g.visible || w.busy || w.gone === w.slot) continue; const d = Math.hypot(w.x - p.x, w.z - p.z), far = Math.hypot(w.x - trainer.position.x, w.z); if (d < bd && far <= maxDist() + 2) { bd = d; best = w; } }
  return best;
}

function startThrow() {
  const target = lock ? new THREE.Vector3(lock.x, lock.y + lock.h * 0.5, lock.z) : aimPt.clone();
  const ball = makeBall(L.ballOf(S), 0.16); const from = handPos(); ball.position.copy(from); ball.visible = false; scene.add(ball);
  const d = Math.hypot(target.x - from.x, target.z - from.z), T = 0.55 + Math.sqrt(d) * 0.13, apex = Math.min(42, 1.6 + d * 0.2);
  const pages = C.BIOMES.filter((B) => L.pageDone(S, B.id));   // a finished Pokédex page = that area's ball trail (the farthest one wins)
  const dice = L.rollDice(rng);
  flight = { ball, from, target, lock, d, T, t: 0, apex, maxed: aimMax, zone: 0, trail: pages.length ? pages.at(-1).sun : L.ballOf(S).trail, dice, wait: THROW_T, age: 0 };
  if (lock) lock.busy = true;
  S.stats.throws++; thrU = 0; walk.run = 0; trainer.rotation.y = -Math.atan2(target.x - trainer.position.x, -(target.z - trainer.position.z)); walk.face = -trainer.rotation.y;
  luckShow(1, dice);   // (the dice only boost the variant now: the species is the one you aim at)
  mode = "flight";
}
function updateFlight(dt) {
  const f = flight;
  if (f.wait > 0) {   // throw cutscene: ready with the ball up while the luck dice roll, wind up, whip, the ball leaves the hand at the release
    f.wait -= dt; f.age += dt; const a = f.age;
    thrU = a < THR_WIND ? 0 : a < THROW_T ? 0.85 * (a - THR_WIND) / (THROW_T - THR_WIND) : 0.85;
    const hp = handPos(); if (Math.random() < dt * (a < THR_WIND ? 25 : 60)) parts.emit(hp.x, hp.y, hp.z, 1, { color: f.trail, speed: 1.2, size: 0.18, life: 0.4, gravity: -1, drag: 2 });
    if (f.wait <= 0) {
      held.visible = false; f.ball.visible = true; f.from = hp.clone(); f.ball.position.copy(hp); f.rel = 0;
      sfx.whoosh(); fx.kick(3); fx.flash("#ffffff", 0.14, 0.35); parts.emit(hp.x, hp.y, hp.z, 22, { colors: ["#ffffff", f.trail], speed: 6, size: 0.35, life: 0.45, gravity: 0, drag: 4 });
      if (f.maxed) { fx.slam("MAX RANGE", "ps-max", 1.1, "#ff4a4a"); sfx.slam(); }
    }
    return;
  }
  if (thrU != null) { f.rel = (f.rel || 0) + dt; thrU = 0.85 + 0.15 * Math.min(1, f.rel / 0.3); if (f.rel > 0.7) thrU = null; }
  f.t += dt; const k = Math.min(1, f.t / f.T);
  if (f.lock && f.lock.g) f.target.set(f.lock.x, f.lock.y + f.lock.h * 0.45, f.lock.z);
  const p = new THREE.Vector3().lerpVectors(f.from, f.target, k); p.y += 4 * f.apex * k * (1 - k); f.ball.position.copy(p);
  f.ball.rotation.x -= dt * 18; f.ball.rotation.z += dt * 4;
  parts.emit(p.x, p.y, p.z, 1, { color: f.trail, speed: 0.3, size: 0.32, life: 0.45, gravity: 0, drag: 3 });
  const zi = Math.floor(-p.z / C.BIOME_LEN); if (p.z < 0 && zi !== f.zone && zi >= 0 && zi < C.BIOMES.length) { f.zone = zi; const z = $("div", { class: "ps-zone" }, C.BIOMES[zi].name); fx.fxLayer().append(z); setTimeout(() => z.remove(), 1100); sfx.tick(zi * 2); }
  if (k < 1) return;
  // landed
  let hit = f.lock && f.lock.g && f.lock.gone !== f.lock.slot ? f.lock : null;
  if (!hit) for (const w of wild) { if (w.g && w.g.visible && !w.busy && w.gone !== w.slot && Math.hypot(w.x - p.x, w.z - p.z) < hitR(w)) { hit = w; break; } }
  if (f.lock) f.lock.busy = false;
  if (!hit) {
    sfx.bounce(0.6); parts.emit(p.x, groundY(p.x, p.z) + 0.2, p.z, 10, { color: "#d8c8a0", speed: 2, size: 0.4, life: 0.5, gravity: 4 });
    fx.slam("Missed!", "ps-pop small", 0.9);
    const ball = f.ball; flight = null; setTimeout(() => { ball.removeFromParent(); }, 700);
    setTimeout(() => { if (mode === "flight") { mode = "aim"; held.visible = true; } }, 750); return;
  }
  hit.busy = true;
  const B = C.BIOMES[hit.b], res = devForce ? forced(B.id) : L.catchWild(S, { species: hit.path.sp.id, size: hit.path.size, luck: hit.path.luck }, rng, Date.now(), f.dice.k);   // the one you hit
  if (devForce) devForce = null;
  save();
  const ball = f.ball; flight = null; mode = "seq";
  seq = new CatchSeq({ scene, parts, wild: hit, ball, res, groundY, camPos: camera.position.clone(),
    onBanner: (r) => { const nm = monName(r); fx.banner(nm, "You caught a " + C.TIERS[L.SPECIES_BY_ID[r.species].tier].name + "!", C.TIERS[L.SPECIES_BY_ID[r.species].tier].color); hub?.send({ k: "brag", who: myName, mon: nm, tier: L.SPECIES_BY_ID[r.species].tier }); if (r.species === "arceus") { fx.flash("#ffd23d", 1.2, 1); sfx.arceus(); } },
    onDone: () => {
      hit.busy = false; hit.gone = hit.slot; if (hit.g) { disposeG(hit.g); hit.g = null; }
      ball.removeFromParent(); seq = null; mode = "aim"; held.visible = true; syncRanch(); afterCatch(res);
    } });
}
function afterCatch(res) {
  const q = L.rangerAt(S), m = S.mons.find((x) => x.uid === res.uid);
  if (m && L.rangerMatches(q, m)) fx.banner("The Ranger wants this one!", "Open the Ranch to hand it over", "#4ae86a", 3.5);
  const on = new Set(S.ranch); if (m && !on.has(m.uid)) { const worst = Math.min(...S.ranch.map((u) => L.incomeOf(S.mons.find((x) => x.uid === u)))); if (L.incomeOf(m) > worst) fx.slam("Better than one on your Ranch: Equip Best!", "ps-pop small", 2); }
  const firsts = L.SPECIES_BY_ID[res.species]; if (S.dex[res.species]?.n === 1) fx.slam("NEW in the Pokédex: " + firsts.name, "ps-pop small dex", 1.8);
  const B = firsts.biome; if (L.pageDone(S, B) && !S.seen.includes("dex:" + B)) { S.seen.push("dex:" + B); sfx.fanfare(); fx.banner(C.BIOMES[L.BIOME_INDEX[B]].name + " page complete!", "+10% income, +10% training, new ball trail", "#ffd23d", 4.5); save(); }
}

// ---- eggs: hatch in front of the Ranch with the same reveal as a catch
function hatch(res) {
  mode = "seq"; const egg = new THREE.Group(), lid = new THREE.Group(), B = C.BIOMES[L.BIOME_INDEX[res.biome]];
  const bot = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon("#f4f0e0")); bot.scale.y = 1.3;
  const tp = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon(B.ground[0])); tp.scale.y = 1.3; lid.add(tp);
  egg.add(bot, lid); egg.userData = { lid, r: 0.4 }; const at = new THREE.Vector3(-4, 0.4, 6); egg.position.copy(at); scene.add(egg);
  const ghost = { g: new THREE.Group(), x: at.x, y: 0, z: at.z, h: 0.5 }; ghost.g.position.copy(at); scene.add(ghost.g);
  fx.slam("Hatching…", "ps-pop small", 1.2);
  seq = new CatchSeq({ scene, parts, wild: ghost, ball: egg, res, groundY, camPos: new THREE.Vector3(-4, 3, 14), onBanner: () => fx.banner(monName(res), "Hatched from an egg!", C.TIERS[L.SPECIES_BY_ID[res.species].tier].color),
    onDone: () => { egg.removeFromParent(); ghost.g.removeFromParent(); seq = null; mode = "aim"; syncRanch(); afterCatch(res); } });
}

// ---- input
let mx = innerWidth / 2, my = innerHeight / 2;
addEventListener("pointermove", (e) => { mx = e.clientX; my = e.clientY; });
const ray = new THREE.Raycaster();
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
// mouse look like the main game: click grabs the mouse (Esc / Alt frees it); throwing only from the paved throwing area at the edge
canvas.addEventListener("pointerdown", (e) => {
  if (e.button === 2 && scoping) { cancelScope(); return; }
  if (e.button !== 0) return;
  if (seq) { seq.click(); return; }
  if (intro) return;
  if (scoping) { if (holdT > 0.15 && mode === "aim") { scoping = holding = false; camYaw = aimYaw; startThrow(); } return; }
  if (panel) { closePanel(); return; }
  if (!locked()) {   // free cursor: a click on a building still opens it, anything else grabs the mouse
    ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
    for (const [o, fn] of clickables) { if (!o.visible) continue; if (ray.intersectObject(o, true).length) { sfx.ui(); fn(); return; } }
    if (mode === "aim") grabMouse();
  }
  if (mode !== "aim") return;
  if (!inZone()) { fx.slam("Go to the throwing area to throw!", "ps-pop small", 1.2); return; }
  holding = true; holdT = 0; scoping = true; aimYaw = Math.max(-1.2, Math.min(1.2, camYaw)); walk.run = 0; sfx.pop();
});
function cancelScope() { scoping = holding = false; camYaw = aimYaw; }
addEventListener("pointermove", (e) => {
  if (!scoping) { if (locked() && mode === "aim") { camYaw += e.movementX * 0.0026; camPitch = Math.max(-0.55, Math.min(0.4, camPitch - e.movementY * 0.002)); } return; }
  const k = 0.0021 * (camera.fov / C.SCOPE_FOV[0]);
  aimYaw = Math.max(-1.2, Math.min(1.2, aimYaw + e.movementX * k)); pitch = Math.max(-0.6, Math.min(0.12, pitch - e.movementY * k));
});
addEventListener("wheel", (e) => { if (scoping) zoom = Math.max(C.SCOPE_FOV[1], Math.min(C.SCOPE_FOV[0], zoom * Math.exp(e.deltaY * 0.0015))); }, { passive: true });
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
document.addEventListener("pointerlockchange", () => { if (!locked() && scoping && lockedOnce) cancelScope(); if (locked()) lockedOnce = true; });
let lockedOnce = false;
addEventListener("keydown", (e) => {
  if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  keys.add(e.key.toLowerCase());
  if (e.key === "Alt") { e.preventDefault(); try { document.exitPointerLock?.(); } catch (er) {} }
  if (e.key === " " && mode === "aim" && !scoping && !walk.air && !panel) { walk.air = true; walk.vy = 8.5; e.preventDefault(); }
  if ((e.key === "e" || e.key === "E") && near && mode === "aim" && !scoping && !panel && !e.repeat) { sfx.ui(); near[3](); }
  if (e.key === "Escape") { closePanel(); if (scoping) cancelScope(); }
  if (e.key === "t" || e.key === "T") setMode(mode === "train" ? "aim" : "train");
});

// ---- training: hold = one throw every TRAIN_GAP at the target (silent hits: the owner hates repeating sounds; a ding only when an area opens)
const minis = [];
function trainTick(dt) {
  trainT -= dt; if (trainT > 0 || panel) return; trainT = C.TRAIN_GAP;
  const b = makeBall(L.ballOf(S), 0.12), from = handPos(); b.position.copy(from); scene.add(b);
  minis.push({ b, from, to: new THREE.Vector3(TRAIN.target.x + (Math.random() - 0.5) * 0.5, 2.2 + (Math.random() - 0.5) * 0.5, TRAIN.target.z + 0.2), t: 0 });
  arm.rotation.x = 1.1;
}
function updateMinis(dt) {
  for (let i = minis.length - 1; i >= 0; i--) {
    const m = minis[i]; m.t += dt / 0.35; const k = Math.min(1, m.t);
    m.b.position.lerpVectors(m.from, m.to, k); m.b.position.y += Math.sin(k * Math.PI) * 1.2; m.b.rotation.x -= dt * 14;
    if (k >= 1) {
      m.b.removeFromParent(); minis.splice(i, 1);
      const r = L.train(S, 1);
      parts.emit(m.to.x, m.to.y, m.to.z, 6, { colors: ["#ffffff", L.targetOf(S).color], speed: 3, size: 0.3, life: 0.4, gravity: 3 });
      world.target.rotation.x = 0.25;
      const pop = $("div", { class: "ps-gain" }, "+" + N(r.gain)); pop.style.left = 48 + (Math.random() - 0.5) * 12 + "%"; fx.fxLayer().append(pop); setTimeout(() => pop.remove(), 900);
      fx.punch(rangeNum);
      if (r.opened) opened(r.opened);
    }
  }
  world.target.rotation.x *= Math.exp(-dt * 8);
}
function opened(B) {
  open = L.biomesOpen(L.effRange(S));
  sfx.fanfare(); fx.nameCard(B.name, "NEW AREA OPEN"); fx.confetti(80, [B.sun, "#ffffff", "#ffd23d"]);
  if (!S.seen.includes(B.id)) S.seen.push(B.id); save();
}

// ---- shared hub: big catches announced to everyone on the page
let hub = null;
try { hub = connect("pks-hub", "p" + Math.random().toString(36).slice(2, 9)); hub.ready.catch(() => (hub = null)); hub.on((m) => { if (m.k === "brag" && m.who !== myName) { fx.banner(m.mon, `${m.who} caught a ${C.TIERS[m.tier]?.name || ""}!`, C.TIERS[m.tier]?.color || "#ffd23d"); sfx.chime(); } }); } catch (e) { hub = null; }

// ---- online: Leaderboards + live Trades (relay escrow: online.js, relay/pks.js; rules: L.takeMons / L.receiveMons)
// S.escrow = {id, mons}: Pokémon taken out of the save for a confirm, kept until the relay says how that trade ended.
// S.tradeDone = ids already collected (so a lost "ack" can never add the same Pokémon twice). Every relay step runs through
// `tq` one at a time, so a background check never races a confirm.
S.tradeDone ||= []; S.escrow ||= null; S.dev ||= "s" + Math.random().toString(36).slice(2, 12) + now().toString(36);   // this save's id (relay ties deposits to it)
const TRADE_TRAINER_ON = 150e3;          // a trainer whose card was posted this recently shows as online
let trades = [], board = null, boardT = 0, boardTab = "c", cardT = 0, syncT = 0, tradeKey = "", seenInv = new Set(), tq = Promise.resolve(), offerBusy = false;
const liveT = (t) => t.st === "invite" || t.st === "open";
const tq1 = (fn, quiet) => (tq = tq.then(fn).catch((e) => { if (!quiet) fx.slam(String(e.message || e), "ps-pop small", 1.6); }));   // quiet: background checks fail silently (relay down)
const myTrade = () => trades.find((t) => liveT(t) && (t.st === "open" || t.me === "a")) || null;
const invites = () => trades.filter((t) => t.st === "invite" && t.me === "b");
const them = (t) => t[t.me === "a" ? "b" : "a"];
function softRedraw(kind) {   // redraw a panel that is open, keeping its scroll
  if (!panel || !panel.classList.contains("ps-" + kind)) return;
  const sc = panel.querySelector(".ps-body")?.scrollTop || 0, lst = panel.querySelector(".ps-tpick")?.scrollTop || 0; redraw();
  const b = panel?.querySelector(".ps-body"); if (b) b.scrollTop = sc; const l = panel?.querySelector(".ps-tpick"); if (l) l.scrollTop = lst;
}
async function postCard() {
  if (!O.signedIn()) return; cardT = now();
  try { await O.putBoard(L.boardCard(S)); } catch (e) {}
}
async function loadBoard(force) {
  if (!force && board && now() - boardT < 15e3) return;
  boardT = now(); try { board = await O.getBoard(); } catch (e) { board ||= []; }
  softRedraw("board"); softRedraw("trade");
}
const monsLine = (list) => list.map((m) => monName(m)).join(", ");
// one relay check: settle finished trades (collect what is owed, then ack), settle a stuck escrow, notice invites
function tradeSync() {
  if (!O.signedIn()) return tq;
  return tq1(async () => {
    trades = await O.listTrades();
    for (const t of trades) {
      if (liveT(t) || t.owe?.[t.me] == null || (t.dv && t.dv !== S.dev)) continue;   // another browser's deposit: its save settles it
      if (!S.tradeDone.includes(t.id)) {
        const r = await O.tradeAct(t.id, "collect", null, S.dev), items = r.items || [];
        let got = [];
        if (S.escrow?.id === t.id && !t.dep?.[t.me]) got = L.receiveMons(S, S.escrow.mons, false);   // our confirm never reached the relay
        got = got.concat(L.receiveMons(S, items, t.st === "done"));
        if (S.escrow?.id === t.id) S.escrow = null;
        S.tradeDone = [...S.tradeDone, t.id].slice(-60);
        if (!S.ranch.length && S.mons.length) L.equipBest(S);
        syncRanch(); save(); cardT = 0;   // post the board card on the next tick
        const p = them(t).n;
        if (t.st === "done") { sfx.fanfare(); fx.confetti(70, ["#ffd23d", "#fff", "#4aa8ff", "#ff6a8a"]); fx.banner("Trade complete!", items.length ? "From " + p + ": " + monsLine(items) : "Your gift went to " + p, "#4ae86a", 5); }
        else if (t.dep?.[t.me]) fx.banner("Trade ended", (t.why || "cancelled") + " · your Pokémon came back", "#ffb84a", 4);
        else fx.slam("Trade with " + p + " ended (" + (t.why || "cancelled") + ")", "ps-pop small", 2);
      }
      await O.tradeAct(t.id, "ack", null, S.dev);
    }
    // an escrow the relay never got (answer lost, trade gone or still open without our deposit): give the Pokémon back
    if (S.escrow) {
      const t = trades.find((x) => x.id === S.escrow.id);
      if (!t || (liveT(t) && !t.dep?.[t.me])) { L.receiveMons(S, S.escrow.mons, false); S.escrow = null; syncRanch(); save(); }
    }
    for (const t of invites()) if (!seenInv.has(t.id)) { seenInv.add(t.id); sfx.chime(); fx.banner(t.a.n + " wants to trade!", "Open Trade to answer", "#4aa8ff", 4); }
    const mt = myTrade(); bTrade.classList.toggle("dot", invites().length > 0 || !!(mt && mt.conf[mt.me === "a" ? "b" : "a"] && !mt.conf[mt.me]));
    const k = JSON.stringify(trades.map((t) => [t.id, t.rev, t.st]));
    if (k !== tradeKey) { tradeKey = k; softRedraw("trade"); }
  }, true);
}
// every second: post the board card each minute, check trades every 1.2 s while one is live or the panel is open, else every 6 s
setInterval(() => {
  if (document.hidden || !O.signedIn()) return;
  if (now() - cardT > 60e3) postCard();
  const fast = !!myTrade() || panel?.classList.contains("ps-trade");
  if (now() - syncT > (fast ? 1200 : 6000)) { syncT = now(); tradeSync(); }
}, 1000);

function drawTrade(body) {
  if (!O.signedIn()) { body.append($("div", { class: "ps-empty" }, "Sign in to your Rally Riot account (open the game once on this browser) to trade.")); return; }
  for (const t of invites()) body.append($("div", { class: "ps-tinv" }, $("b", {}, t.a.n + " wants to trade with you"),
    $("button", { class: "ps-go buy", onclick: () => { sfx.ui(); tq1(async () => { await O.tradeAct(t.id, "accept"); }).then(tradeSync); } }, "Accept"),
    $("button", { class: "ps-go red", onclick: () => { sfx.ui(); tq1(async () => { await O.tradeAct(t.id, "decline"); }).then(tradeSync); } }, "Decline")));
  const t = myTrade();
  if (t) return drawTradeWindow(body, t);
  // trainers: everyone on the board, online first
  loadBoard();
  body.append($("div", { class: "ps-note" }, "Pick a trainer. Both of you add Pokémon, then both press Confirm. Nothing moves until both confirm, and closing the page never loses a Pokémon."));
  const me = O.meKey(), list = $("div", { class: "ps-list" }); body.append(list);
  const rows = (board || []).filter((e) => String(e.n).toLowerCase() !== me).sort((a, b) => b.t - a.t);
  if (!board) list.append($("div", { class: "ps-empty" }, "Loading trainers…"));
  else if (!rows.length) list.append($("div", { class: "ps-empty" }, "No other trainers yet."));
  for (const e of rows.slice(0, 60)) {
    const on = now() - e.t < TRADE_TRAINER_ON, sp = e.b && L.SPECIES_BY_ID[e.b.species];
    list.append($("div", { class: "ps-row" }, $("i", { class: "ps-dot", style: `--c:${on ? "#4ae86a" : "#a8acb8"}` }),
      $("div", { class: "ps-rn" }, $("b", {}, e.n), $("small", {}, (on ? "Online · " : "Offline · ") + N(e.c) + " caught" + (sp ? " · best: " + monName(e.b) : ""))),
      $("button", { class: "ps-go buy", onclick: () => { sfx.ui(); tq1(async () => { await O.newTrade(e.n); }).then(tradeSync); } }, "Trade")));
  }
}
function tMon(m, cls, onclick) {
  const sp = L.SPECIES_BY_ID[m.species], T = sp ? C.TIERS[sp.tier] : C.TIERS.common;
  return $("div", { class: "ps-tmon " + cls + (onclick ? " click" : ""), style: `--c:${T.color}`, onclick, title: onclick ? "Take back" : null }, $("b", { class: m.variant === "rainbow" ? "rainbow" : "" }, sp ? monName(m) : m.species), $("small", {}, T.name));
}
function drawTradeWindow(body, t) {
  const s = t.me, o = s === "a" ? "b" : "a", p = t[o].n, locked = t.conf.a || t.conf.b, mine = t.offer[s], theirs = t.offer[o];
  const status = t.st === "invite" ? "Waiting for " + p + " to accept…"
    : t.conf[s] && t.conf[o] ? "Both confirmed!" : t.conf[s] ? "You confirmed. Waiting for " + p + "…" : t.conf[o] ? p + " confirmed. Offers are locked: confirm or cancel." : "Add Pokémon, then confirm.";
  body.append($("div", { class: "ps-tstat" + (t.conf[o] && !t.conf[s] ? " hot" : "") }, $("b", {}, "Trading with " + p), $("span", {}, status)));
  const col = (title, list, me, conf) => $("div", { class: "ps-tcol" + (conf ? " ok" : "") }, $("h4", {}, title, conf ? $("span", {}, "✓ CONFIRMED") : null),
    $("div", { class: "ps-tslots" }, Array.from({ length: 6 }, (_, i) => list[i] ? tMon(list[i], "", me && !locked ? () => setOffer(t, mine.filter((x) => x.uid !== list[i].uid)) : null) : $("div", { class: "ps-tmon empty" }))));
  body.append($("div", { class: "ps-tw" }, col("You give", mine, true, t.conf[s]), $("div", { class: "ps-tarrow" }, "⇄"), col(p + " gives", theirs, false, t.conf[o])));
  const can = t.st === "open" && !t.conf[s] && (mine.length || theirs.length);
  body.append($("div", { class: "ps-tbtns" },
    $("button", { class: "ps-go buy big", disabled: !can || offerBusy, onclick: () => confirmTrade(t) }, t.conf[s] ? "Confirmed" : "Confirm trade"),
    $("button", { class: "ps-go red big", onclick: () => { sfx.ui(); tq1(async () => { await O.tradeAct(t.id, "cancel"); }).then(tradeSync); } }, t.st === "invite" ? "Cancel invite" : "Cancel trade")));
  if (t.st !== "open" || locked) return;
  // your Pokémon to add (rarest first)
  const on = new Set(mine.map((m) => m.uid)), ranch = new Set(S.ranch), pick = $("div", { class: "ps-list ps-tpick" });
  body.append($("div", { class: "ps-note" }, "Click a Pokémon to add it (up to 6). Click it in your offer to take it back."), pick);
  for (const m of [...S.mons].sort((a, b) => L.rarityScore(b) - L.rarityScore(a)).slice(0, 150)) {
    const sp = L.SPECIES_BY_ID[m.species], T = C.TIERS[sp.tier], inOffer = on.has(m.uid);
    pick.append($("div", { class: "ps-row" + (inOffer ? " on" : "") }, $("i", { class: "ps-dot", style: `--c:${T.color}` }),
      $("div", { class: "ps-rn" }, $("b", { class: m.variant === "rainbow" ? "rainbow" : "" }, monName(m)), $("small", { style: `color:${T.color}` }, T.name + (ranch.has(m.uid) ? " · on the Ranch" : ""))),
      $("button", { class: "ps-go" + (inOffer ? "" : " buy"), disabled: offerBusy || (!inOffer && mine.length >= 6), onclick: () => setOffer(t, inOffer ? mine.filter((x) => x.uid !== m.uid) : [...mine, m]) }, inOffer ? "Take back" : "Add")));
  }
  if (!S.mons.length) pick.append($("div", { class: "ps-empty" }, "You have no Pokémon to offer. You can still receive a gift."));
}
function setOffer(t, list) {
  sfx.ui(); offerBusy = true; softRedraw("trade");
  const mons = list.map((m) => ({ uid: m.uid, species: m.species, size: m.size, variant: m.variant || null }));
  tq1(async () => { await O.tradeAct(t.id, "offer", mons); }).then(() => { offerBusy = false; return tradeSync(); });
}
function confirmTrade(t) {
  const mine = t.offer[t.me];
  offerBusy = true; softRedraw("trade");
  tq1(async () => {
    const mons = L.takeMons(S, mine.map((m) => m.uid));
    if (!mons) { offerBusy = false; throw new Error("One of your offered Pokémon is gone: take it out of the offer."); }
    S.escrow = { id: t.id, mons }; syncRanch(); save();   // gone from the save BEFORE the relay hears of it
    let r;
    try { r = await O.tradeAct(t.id, "confirm", mons, S.dev); }
    catch (e) {
      // the relay answered no: nothing was deposited, give them back now (a lost answer is settled by tradeSync instead)
      if (!/fetch|network/i.test(String(e.message))) { L.receiveMons(S, mons, false); S.escrow = null; syncRanch(); save(); }
      throw e;
    }
    if (!r.ok) { L.receiveMons(S, mons, false); S.escrow = null; syncRanch(); save(); throw new Error(r.error || "Couldn't confirm."); }
    sfx.jingle(1);
  }).then(() => { offerBusy = false; return tradeSync(); });
}

function drawBoard(body, tab = boardTab) {
  boardTab = tab; panel.dataset.tab = tab; loadBoard();
  const tabs = $("div", { class: "ps-tabs" }); for (const B of L.BOARDS) tabs.append($("button", { class: B.id === tab ? "on" : "", onclick: () => { sfx.ui(); openPanel("board", B.id); } }, B.name));
  body.append(tabs);
  if (!board) { body.append($("div", { class: "ps-empty" }, "Loading…")); return; }
  const me = O.meKey(), B = L.BOARDS.find((b) => b.id === tab);
  const rel = board.find((e) => String(e.n).toLowerCase() === me), loc = L.boardCard(S);   // your card = best of this save and the relay's (other browsers)
  const mine = { n: O.myAcct() || myName, ...loc, t: now() };
  if (rel) { mine.c = Math.max(mine.c, rel.c || 0); mine.e = Math.max(mine.e, rel.e || 0); if (rel.b && (rel.br ?? -1) > loc.br) mine.b = rel.b; }
  const list = L.rankBoard([...board.filter((e) => String(e.n).toLowerCase() !== me), mine], tab);
  const val = (e) => {
    if (tab !== "b") return $("span", { class: "ps-ri" }, B.fmt(e));
    const sp = L.SPECIES_BY_ID[e.b.species], T = C.TIERS[sp.tier];
    return $("span", { class: "ps-ri", style: `color:${T.color}` }, monName(e.b), $("small", {}, " " + T.name));
  };
  const box = $("div", { class: "ps-list ps-board" }); body.append(box);
  const row = (e, i) => $("div", { class: "ps-row ps-brow" + (e === mine ? " me" : "") + (i < 3 ? " top" + i : "") }, $("b", { class: "ps-rank" }, "#" + (i + 1)),
    $("div", { class: "ps-rn" }, $("b", {}, e.n + (e === mine ? " (you)" : ""))), val(e));
  list.slice(0, 50).forEach((e, i) => box.append(row(e, i)));
  const at = list.indexOf(mine); if (at >= 50) box.append(row(mine, at));
  if (!list.length) box.append($("div", { class: "ps-empty" }, "Nobody on this board yet."));
  if (!O.signedIn()) body.append($("div", { class: "ps-note" }, "Sign in to your Rally Riot account (open the game once on this browser) to appear here."));
}

// ---- dev: force the next catch to a tier (catch sequence tests)
let devForce = null, devCam = null;
function forced(biomeId) {
  const pool = C.SPECIES.filter((s) => s.tier === devForce.tier), sp = pool.find((s) => s.biome === biomeId) || pool[0];
  const size = devForce.size || "normal", variant = devForce.variant || null, odds = [L.effectiveOdds(L.baseOdds(sp), L.luckOf(S)), L.sizeOdds(size), L.variantOdds(variant)];
  const m = L.addMon(S, { species: sp.id, size, variant }); return { species: sp.id, size, variant, biome: sp.biome, odds, total: odds[0] * odds[1] * odds[2], uid: m.uid, income: L.incomeOf(m) };
}

// ---- main loop
let slowK = 1, last = performance.now(), T = 0, saveT = 0, hudT = 0;
const camPos = new THREE.Vector3(0, 5, 10), camLook = new THREE.Vector3(0, 1, -20);
function frame() {
  if (stopped) return;
  requestAnimationFrame(frame);
  const tn = performance.now(), dt = Math.min(0.05, (tn - last) / 1000); last = tn; T += dt;
  const wdt = dt * (seq ? seq.world : 1) * slowK;
  // money
  const inc = L.incomePerSec(S); if (inc) L.earn(S, inc * dt);
  open = L.biomesOpen(L.effRange(S));
  // aim: free look behind the trainer; holding = the scope
  if (mode === "aim") {
    landRing.visible = arcLine.visible = lockRing.visible = lockPlate.visible = false; meterEl.classList.remove("on");
    const md = maxDist(); maxRing.visible = !scoping; maxRing.scale.setScalar(md); maxRing.position.set(trainer.position.x, -DROP + 0.25, 0);
    if (scoping) {
      holdT += dt; const zin = (keys.has("s") ? 1 : 0) - (keys.has("w") ? 1 : 0); if (zin) zoom = Math.max(C.SCOPE_FOV[1], Math.min(C.SCOPE_FOV[0], zoom * Math.exp(zin * dt * 1.8)));
      lock = scopeAim();
      scRail.style.height = (100 * Math.log(C.SCOPE_FOV[0] / zoom) / Math.log(C.SCOPE_FOV[0] / C.SCOPE_FOV[1])).toFixed(1) + "%";
      scRead.innerHTML = ""; scRead.append(...[lock ? $("b", {}, lock.path.sp.name) : null, $("span", {}, Math.round(aimFar) + " m · " + L.biomeAtDist(Math.max(0, -aimPt.z)).name), aimMax ? $("em", {}, "MAX RANGE") : null].filter(Boolean));
      scope.classList.toggle("lock", !!lock);
    } else { lock = null; if (intro) introTick(dt); else walkTick(dt); zoneWatch(); }
    if (scoping) { trainer.rotation.y = -aimYaw; walk.face = aimYaw; } trainer.visible = !scoping;
    arm.rotation.x += ((scoping ? -1.2 : 0) - arm.rotation.x) * Math.min(1, dt * 8);
    hint.textContent = intro ? "" : scoping ? (lock ? "Click to throw!" : "Move the mouse to aim · W / S zoom · click to throw · Esc cancels") : near ? "E · " + near[2]
      : !locked() ? "Click to look around · WASD walk" : inZone() ? "Click to aim" : "Walk to the throwing area at the edge to throw";
    dot.classList.toggle("on", locked() && !scoping);
  } else { trainer.visible = true; landRing.visible = arcLine.visible = lockRing.visible = lockPlate.visible = false; maxRing.visible = false; meterEl.classList.remove("on"); }
  scope.classList.toggle("on", scoping && mode === "aim"); leaveBtn.classList.toggle("on", mode === "train");
  if (mode === "train") { arm.rotation.x += (0 - arm.rotation.x) * Math.min(1, dt * 6); trainTick(dt); hint.textContent = "Training… +" + N(L.trainGain(S)) + " Range a hit · LEAVE or T to go back"; }
  if (mode === "seq" || mode === "flight") hint.textContent = "";
  document.body.classList.toggle("ps-seq", mode === "seq" || mode === "flight" || (mode === "aim" && scoping));
  poseTrainer(T);
  updateMinis(dt);
  if (flight) updateFlight(wdt);
  if (seq) seq.update(dt);
  updateWild(wdt, T, camPos.z);
  updateRanch(dt, T);
  parts.update(dt);
  // camera
  let wantPos, wantLook, fov = 55;
  if (mode === "seq" && seq) {
    const f = seq.focus, dir = new THREE.Vector3(seq.camPos ? seq.camPos.x - f.x : 0, 0, seq.camPos ? seq.camPos.z - f.z : 1).normalize();
    wantPos = f.clone().addScaledVector(dir, seq.dist).setY(f.y + seq.height); wantLook = f.clone(); fov = 45;
  } else if (mode === "flight" && flight) {
    const b = flight.ball.position, dir = new THREE.Vector3(flight.target.x - flight.from.x, 0, flight.target.z - flight.from.z).normalize(), side = new THREE.Vector3(-dir.z, 0, dir.x);
    if (flight.wait > 0) {   // front 3/4 on the player while the dice roll, then swing round behind the shoulder for the throw
      const tp = trainer.position, a = flight.age, k0 = Math.max(0, Math.min(1, (a - THR_WIND + 0.25) / 0.55)), k = k0 * k0 * (3 - 2 * k0);
      const P0 = tp.clone().addScaledVector(dir, 3.1).addScaledVector(side, 1.7).setY(tp.y + 1.55), L0 = tp.clone().setY(tp.y + 1.3);
      const P1 = tp.clone().addScaledVector(dir, -3.2).addScaledVector(side, 1.15).setY(tp.y + 2.1), L1 = tp.clone().addScaledVector(dir, 9).setY(tp.y + 0.2);
      wantPos = P0.lerp(P1, k).add(new THREE.Vector3(0, Math.sin(k * Math.PI) * 0.6, 0)); wantLook = L0.lerp(L1, k); fov = 46 + k * 8; camPos.copy(wantPos); camLook.copy(wantLook);
    }
    else { wantPos = b.clone().addScaledVector(dir, -4.5).addScaledVector(side, 1.2).setY(b.y + 1.6); wantLook = b.clone().addScaledVector(dir, 8); fov = 64; }
  } else if (mode === "train") {
    wantPos = new THREE.Vector3(TRAIN.stand.x + 2.5, 3.6, TRAIN.stand.z + 6); wantLook = new THREE.Vector3(TRAIN.target.x, 1.8, TRAIN.target.z);
  } else if (intro) {
    const p = trainer.position, k0 = Math.min(1, intro.t / INTRO_T), k = k0 * k0 * (3 - 2 * k0), s0 = Math.min(1, intro.t / 0.35);
    const close = new THREE.Vector3(p.x + 3.1, 1.45, p.z - 1.9), closeL = new THREE.Vector3(p.x, 1.35, p.z);
    const over = new THREE.Vector3(p.x + 0.9, 3.2, p.z + 3.6), overL = new THREE.Vector3(p.x, -DROP + 1, p.z - 26);
    const k2 = Math.max(0, (k - 0.35) / 0.65), e2 = k2 * k2 * (3 - 2 * k2);
    wantPos = intro.from.clone().lerp(close, s0).lerp(over, e2).add(new THREE.Vector3(0, Math.sin(e2 * Math.PI) * 1.4, 0)); wantLook = intro.look.clone().lerp(closeL, s0).lerp(overL, e2); fov = 48 + e2 * 7;
    camPos.copy(wantPos); camLook.copy(wantLook);
  } else if (scoping) {
    const e = eye(); wantPos = e; wantLook = e.clone().add(aimDir()); fov = zoom; camPos.copy(wantPos); camLook.copy(wantLook);
  } else {
    const p = trainer.position, el = 0.42 - camPitch, cd = 6.5, fw = new THREE.Vector3(Math.sin(camYaw), 0, -Math.cos(camYaw));
    wantPos = new THREE.Vector3(p.x - fw.x * Math.cos(el) * cd, p.y * 0.5 + 1.6 + Math.sin(el) * cd, p.z - fw.z * Math.cos(el) * cd);
    wantLook = new THREE.Vector3(p.x + fw.x * 6, p.y * 0.5 + 1.6 + Math.tan(camPitch) * 6, p.z + fw.z * 6);
    // keep the camera out of the buildings: pull it in front of whatever is between it and you
    const head = p.clone().setY(p.y + 1.6), to = wantPos.clone().sub(head), dl = to.length(); camRay.set(head, to.normalize()); camRay.far = dl;
    const hit = camRay.intersectObjects(camBlock, true)[0]; if (hit) wantPos = head.addScaledVector(to, Math.max(1.2, hit.distance - 0.4));
    fov = 55;
  }
  if (devCam) { wantPos = devCam[0]; wantLook = devCam[1]; fov = devCam[2] || 55; }
  const ck = scoping ? 1 : Math.min(1, dt * (mode === "flight" ? 9 : mode === "aim" ? 14 : 4));
  camPos.lerp(wantPos, ck); camLook.lerp(wantLook, ck);
  camera.position.copy(camPos); camera.lookAt(camLook);
  camera.fov += (fov - camera.fov) * (scoping ? 1 : Math.min(1, dt * 4)); camera.updateProjectionMatrix();
  fx.applyCam(camera, camera.fov, T, dt);
  world.update(dt, mode === "seq" && seq ? seq.focus.z : camLook.z, camPos);
  world.setGates(L.effRange(S));
  zoneLit = Math.max(0, zoneLit - dt * 1.6); if (world.zoneMat) world.zoneMat.emissiveIntensity = (mode === "aim" && inZone() ? 0.45 + Math.sin(T * 4) * 0.2 : 0) + zoneLit;
  world.chest.rotation.y = Math.sin(T * 2) * 0.05; world.chest.position.y = L.chestReady(S) ? Math.abs(Math.sin(T * 3)) * 0.15 : 0;
  ranger.position.y = Math.abs(Math.sin(T * 2)) * 0.05;
  playerBub.position.set(trainer.position.x, 2.5 + Math.sin(T * 2) * 0.05, trainer.position.z); playerBub.visible = inc > 0 && mode === "aim" && !scoping && !intro; playerBub.scale.set(1.2, 0.3, 1);
  hudT -= dt; if (hudT < 0) { hudT = 0.25; drawHud(); }
  saveT += dt; if (saveT > 5) { saveT = 0; save(); }
  renderer.render(scene, camera);
}

// ---- boot
let stopped = false;
const loading = $("div", { class: "ps-loading" }, $("b", {}, "Pokémon Season"), $("small", {}, "loading…")); document.body.append(loading);
await Promise.all([loadPkModels(6000, C.SPECIES), Promise.race([loadAvatar(), new Promise((r) => setTimeout(r, 20000))])]);
loading.remove();
world.setTarget(L.targetOf(S).color); syncRanch(); drawHud();
if (away.pay > 1) { L.earn(S, away.pay); save(); fx.banner("+₽ " + N(away.pay), "While you were away (" + clock(away.secs) + ", " + Math.round(C.OFFLINE_RATE * 100) + "% rate)", "#8aff6a", 5); }
if (!S.mons.length) setTimeout(() => fx.banner("Pokémon Season", "WASD walks, the mouse looks. Stand on the throwing area at the edge, hold click to aim, release to throw!", "#ffd23d", 5), 600);
frame();
addEventListener("pagehide", () => { save(); stopped = true; hub?.close?.(); world.dispose(); parts.dispose(); renderer.dispose(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });

if (DEV) window.__ps = { S, L, C, world, wild, get seq() { return seq; }, get mode() { return mode; },
  force: (tier, size, variant) => { devForce = { tier, size, variant }; },
  throwAt: (w) => { lock = w; aimMax = false; startThrow(); },
  KEYS, get flight() { return flight; }, poseAt: (u) => { thrU = u; if (rig) throwPose(u); }, slow: (k) => { slowK = k; },
  cam: (yaw, p) => { camYaw = yaw; if (p != null) camPitch = p; },
  go: (x, z) => { trainer.position.set(x, 0, z); },
  scope: (on, yaw = 0, p = -0.07, z = 42) => { scoping = holding = on; aimYaw = yaw; pitch = p; zoom = z; },
  setRange: (r) => { S.range = r; },
  money: (n) => { S.dollars += n; },
  view: (pos, look, fov) => { devCam = pos ? [new THREE.Vector3(...pos), new THREE.Vector3(...look), fov] : null; if (pos) { camPos.set(...pos); camLook.set(...look); } } };
