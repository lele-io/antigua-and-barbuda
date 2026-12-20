// Pokémon Season playtest page (pokemon.html). Catch Pokémon on a long field (biomes by distance), sell nothing: every catch pays
// Poké Dollars, buy better balls in the Poké Mart, fill the Research Board, then battle other players with your catches.
// Save = its own localStorage key (SAVE_KEY): the racket game's profile is not touched while this is a playtest.
import * as THREE from "three";
import * as C from "./config.js";
import * as L from "./logic.js";
import { makeMon, animateMon, makeBall } from "./models.js";
import { makeBattle, resolve, botChoice, movesOf, active, statsOf } from "./battle.js";
import { connect } from "../net.js";

const $ = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const k in attrs) { if (attrs[k] == null) continue; if (k.startsWith("on")) e[k] = attrs[k]; else if (k === "style") e.style.cssText = attrs[k]; else e.setAttribute(k, attrs[k]); } for (const c of kids.flat()) if (c != null && c !== false) e.append(c); return e; };
const fmt = (n) => Math.round(n).toLocaleString("en-US");

// ---- season gate (flag + dates; ?force skips the dates for playtests)
const now = Date.now(), force = new URLSearchParams(location.search).has("force");
if (!C.POKEMON_SEASON_ENABLED || (!force && (now < Date.parse(C.SEASON.start) || now >= Date.parse(C.SEASON.end)))) {
  document.body.innerHTML = `<div class="pk-closed">The Pokémon Season is not on right now.<small>${C.SEASON.start.slice(0, 10)} → ${C.SEASON.end.slice(0, 10)}</small></div>`;
  throw new Error("season closed");
}

// ---- save
let S;
try { S = { ...L.freshState(), ...JSON.parse(localStorage.getItem(C.SAVE_KEY) || "{}") }; } catch (e) { S = L.freshState(); }
const save = () => { try { localStorage.setItem(C.SAVE_KEY, JSON.stringify(S)); } catch (e) {} };
L.ensureResearch(S); save();
const rng = L.makeRng();

// ---- three.js
const canvas = $("canvas", { id: "pkc" }); document.body.append(canvas);
const R = new THREE.WebGLRenderer({ canvas, antialias: true }); R.setPixelRatio(Math.min(2, devicePixelRatio)); R.shadowMap.enabled = true;
const scene = new THREE.Scene(); scene.background = new THREE.Color("#9fd6ff"); scene.fog = new THREE.Fog("#bfe4ff", 120, 420);
const cam = new THREE.PerspectiveCamera(55, 1, 0.1, 1200);
scene.add(new THREE.HemisphereLight("#e8f4ff", "#5a7a3a", 1.4));
const sun = new THREE.DirectionalLight("#fff2d8", 2.2); sun.position.set(30, 60, 20); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, far: 200 }); scene.add(sun, sun.target);
const resize = () => { R.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); };
addEventListener("resize", resize); resize();

// field: -Z is away from the throwing line. One ground strip per biome + props.
const at = (m, x, y, z) => (m.position.set(x, y, z), m);
const W = C.FIELD_HALF_W, toon = (c) => new THREE.MeshToonMaterial({ color: c });
const field = new THREE.Group(); scene.add(field);
for (const b of C.BIOMES) {
  const len = b.to - b.from;
  for (let z = b.from; z < b.to; z += 10) {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, Math.min(10, b.to - z)), toon(((z / 10) | 0) % 2 ? b.ground : b.ground2));
    g.rotation.x = -Math.PI / 2; g.position.set(0, 0, -(z + Math.min(10, b.to - z) / 2)); g.receiveShadow = true; field.add(g);
  }
  // sign at the start of each biome
  const cv = document.createElement("canvas"); cv.width = 512; cv.height = 128; const x = cv.getContext("2d");
  x.fillStyle = "#3a2a1a"; x.fillRect(0, 0, 512, 128); x.fillStyle = "#ffe8b0"; x.font = "bold 54px sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(b.name, 256, 52);
  x.font = "bold 30px sans-serif"; x.fillStyle = "#ffd23d"; x.fillText(`${b.from}–${b.to} m`, 256, 102);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv) }));
  sign.position.set(-W + 8, 4, -b.from - 1); field.add(sign);
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4, 0.4), toon("#5a3a20")); post.position.set(-W + 8, 1.5, -b.from - 1.1); field.add(post);
  void len;
}
// plaza behind the throwing line (the camera looks over it)
{ const g = new THREE.Mesh(new THREE.PlaneGeometry(W * 4, 120), toon("#d8c89a")); g.rotation.x = -Math.PI / 2; g.position.set(0, -0.01, 60); g.receiveShadow = true; field.add(g);
  const sides = new THREE.Mesh(new THREE.PlaneGeometry(400, 800), toon("#5aa83a")); sides.rotation.x = -Math.PI / 2; sides.position.set(0, -0.05, -200); field.add(sides); }
// distance markers every 20 m
for (let d = 20; d <= 320; d += 20) {
  const cv = document.createElement("canvas"); cv.width = 128; cv.height = 64; const x = cv.getContext("2d");
  x.fillStyle = "#fff"; x.font = "bold 44px sans-serif"; x.textAlign = "center"; x.fillText(d + "m", 64, 48);
  for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true })); m.rotation.x = -Math.PI / 2; m.position.set(s * (W - 3), 0.03, -d); field.add(m); }
}
// biome props (instanced, cheap)
const scatter = (n, from, to, make) => { for (let i = 0; i < n; i++) { const o = make(); const side = rng() < 0.5 ? -1 : 1; o.position.set(side * (W - 2 - rng() * 6), 0, -(from + rng() * (to - from))); o.rotation.y = rng() * 6; field.add(o); } };
const tree = () => { const g = new THREE.Group(); g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.8, 4, 0.8), toon("#6a4428")), 0, 2, 0)); const top = new THREE.Mesh(new THREE.ConeGeometry(2.6, 6, 6), toon("#2a7a3a")); top.position.y = 6; g.add(top); g.traverse((o) => (o.castShadow = true)); return g; };
const rock = (c) => () => { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1 + rng() * 2, 0), toon(c)); m.position.y = 0.5; m.castShadow = true; return m; };
const pillar = () => { const g = new THREE.Group(), h = 6 + rng() * 10; g.add(at(new THREE.Mesh(new THREE.BoxGeometry(2, h, 2), toon("#b8bccc")), 0, h / 2, 0)); return g; };
const flower = () => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 0.3), toon(["#ff6a8a", "#ffd23d", "#fff"][(rng() * 3) | 0])); m.position.y = 0.25; return m; };
scatter(40, 0, 40, flower); scatter(50, 40, 90, tree); scatter(30, 90, 180, rock("#5a3028")); scatter(24, 180, 320, pillar);
// lava cracks in the crater
for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 6 + rng() * 8), new THREE.MeshBasicMaterial({ color: "#ff7a1a" })); m.rotation.set(-Math.PI / 2, 0, rng() * 3); m.position.set((rng() - 0.5) * W * 1.6, 0.02, -(95 + rng() * 80)); field.add(m); }
// throwing line + trainer
const line = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, 0.3), new THREE.MeshBasicMaterial({ color: "#fff" })); line.rotation.x = -Math.PI / 2; line.position.y = 0.02; scene.add(line);
const trainer = new THREE.Group();
[[0.5, 0.7, 0.3, "#2a4a8a", 0.45], [0.5, 0.5, 0.35, "#e8303a", 1.05], [0.4, 0.4, 0.4, "#f2c8a0", 1.55], [0.46, 0.14, 0.46, "#e8303a", 1.8]].forEach(([w, h, d, c, y]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon(c)); m.position.y = y; m.castShadow = true; trainer.add(m); });
scene.add(trainer);

// ---- wild Pokémon (each biome keeps its count; a caught one comes back after RESPAWN_S)
const mons = [];
function spawnMon(b) {
  const roll = L.spawn(b.id, rng), sp = L.SPECIES_BY_ID[roll.species], sz = L.SIZE_BY_ID[roll.size];
  const g = makeMon(sp, sz.scale * C.MON_VIS, roll.variant);
  const m = { ...roll, biome: b, g, x: (rng() - 0.5) * (W * 2 - 16), z: -(b.from + 3 + rng() * (b.to - b.from - 6)), tx: 0, tz: 0, t: rng() * 9, busy: false };
  m.tx = m.x; m.tz = m.z; g.position.set(m.x, 0, m.z); scene.add(g); mons.push(m); return m;
}
for (const b of C.BIOMES) for (let i = 0; i < b.count; i++) spawnMon(b);
function moveMons(dt) {
  for (const m of mons) {
    m.t += dt; if (m.busy) { animateMon(m.g, m.t, false); continue; }
    const dx = m.tx - m.x, dz = m.tz - m.z, d = Math.hypot(dx, dz);
    if (d < 0.3) { if (rng() < dt * 0.4) { m.tx = Math.max(-W + 6, Math.min(W - 6, m.x + (rng() - 0.5) * 16)); m.tz = Math.max(-m.biome.to + 3, Math.min(-m.biome.from - 3, m.z + (rng() - 0.5) * 16)); } }
    else { const v = Math.min(d, C.WANDER_SPEED * dt); m.x += dx / d * v; m.z += dz / d * v; m.g.rotation.y = Math.atan2(dx, dz); }
    m.g.position.set(m.x, 0, m.z); animateMon(m.g, m.t, d >= 0.3);
  }
}

// ---- aiming + throwing: mouse x = direction, hold = power meter (oscillates), release = throw
let yaw = 0, holding = false, holdT = 0, power = 0, flying = null, lastAim = { x: 0, z: -20 };
const ballOf = () => L.BALL_BY_ID[S.ball];
const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.1, 32), new THREE.MeshBasicMaterial({ color: "#fff", transparent: true, opacity: 0.9, depthWrite: false }));
ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; scene.add(ring);
const arcGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 40 }, () => new THREE.Vector3()));
const arc = new THREE.Line(arcGeo, new THREE.LineDashedMaterial({ color: "#fff", dashSize: 0.8, gapSize: 0.5, transparent: true, opacity: 0.8 })); scene.add(arc);
const aimAt = (p) => { const d = Math.max(3, p * ballOf().range); return { x: Math.sin(yaw) * d, z: -Math.cos(yaw) * d, d }; };
const arcPos = (a, u, out) => { const h = 2 + a.d * 0.22; return out.set(a.x * u, 1.6 + (0 - 1.6) * u + 4 * h * u * (1 - u), a.z * u); };
canvas.addEventListener("pointermove", (e) => { yaw = Math.max(-0.5, Math.min(0.5, ((e.clientX / innerWidth) - 0.5) * 1.2)); });
canvas.addEventListener("pointerdown", (e) => { if (e.button === 0 && !flying && !battleOpen()) { holding = true; holdT = 0; } });
addEventListener("pointerup", () => { if (holding) { holding = false; throwBall(); } });
function targetOf(a) {   // the wild Pokémon the ring is over (scaled hit radius)
  let best = null, bd = 1e9;
  for (const m of mons) { if (m.busy) continue; const r = Math.max(1, C.HIT_RADIUS * L.SIZE_BY_ID[m.size].scale * C.MON_VIS), d = Math.hypot(m.x - a.x, m.z - a.z); if (d < r && d < bd) { bd = d; best = m; } }
  return best;
}
function throwBall() {
  const a = aimAt(power), mesh = makeBall(ballOf(), 0.22); scene.add(mesh);
  flying = { a, mesh, t: 0, dur: 0.5 + a.d / 70 };
  S.throws++; L.researchEvent(S, { type: "throw" }); save(); hud();
}
const tmp = new THREE.Vector3();
function tickBall(dt) {
  if (!flying) return;
  const f = flying; f.t += dt;
  if (f.phase === "shake") {
    f.st += dt; const k = Math.floor(f.st / (C.SHAKE_S / 3));
    f.mesh.rotation.z = Math.sin(f.st * 18) * 0.5 * (k < 3 ? 1 : 0);
    if (f.st >= C.SHAKE_S) finishCatch(f);
    return;
  }
  const u = Math.min(1, f.t / f.dur); arcPos(f.a, u, f.mesh.position); f.mesh.rotation.x -= dt * 14;
  if (u < 1) return;
  const m = targetOf(f.a);
  if (!m) { toast("Missed!", "#ffffff"); scene.remove(f.mesh); flying = null; return; }
  // in the ball: shrink the Pokémon, shake, then the result
  m.busy = true; f.m = m; f.res = L.attempt(m, S.ball, rng); f.phase = "shake"; f.st = 0;
  f.mesh.position.set(m.x, 0.22, m.z); m.g.visible = false;
}
function finishCatch(f) {
  const m = f.m, sp = L.SPECIES_BY_ID[m.species];
  if (f.res.caught) {
    const mon = { uid: "m" + (S.uid++), species: m.species, size: m.size, variant: m.variant, at: Date.now() };
    S.collection.push(mon); S.catches++; S.dollars += f.res.pay; S.earned += f.res.pay;
    S.dex[m.species] = (S.dex[m.species] || 0) + 1;
    if (!S.best || L.rarityScore(mon) > L.rarityScore(S.best)) S.best = mon;
    L.researchEvent(S, { type: "catch", mon, pay: f.res.pay });
    save();
    const tier = C.TIERS[sp.tier];
    toast(`Gotcha! ${monName(m)} · +${fmt(f.res.pay)} ₽`, tier.color);
    if (C.TIER_ORDER.indexOf(sp.tier) >= 2) bigCatch(m, f.res.pay);
    scene.remove(m.g); mons.splice(mons.indexOf(m), 1);
    setTimeout(() => spawnMon(m.biome), C.RESPAWN_S * 1000);
  } else {
    toast(`${sp.name} broke free! (1 in ${fmt(f.res.odds)})`, "#ff8a8a");
    m.g.visible = true; m.busy = false; m.tx = Math.max(-W + 6, Math.min(W - 6, m.x + (rng() - 0.5) * 20));
  }
  scene.remove(f.mesh); flying = null; hud();
}
const monName = (m) => { const sp = L.SPECIES_BY_ID[m.species], sz = L.SIZE_BY_ID[m.size]; return [m.variant && L.VARIANT_BY_ID[m.variant].name, sz.id !== "normal" && sz.name, sp.name].filter(Boolean).join(" "); };

// ---- DOM HUD
const ui = $("div", { id: "pkui" }); document.body.append(ui);
const top = $("div", { class: "pk-top" }), card = $("div", { class: "pk-card" }), meter = $("div", { class: "pk-meter" }, $("i")), toasts = $("div", { class: "pk-toasts" });
const nav = $("div", { class: "pk-nav" });
ui.append(top, card, meter, toasts, nav);
const PANELS = { mart: "Poké Mart", dex: "Collection", research: "Research", battle: "Battle" };
for (const k in PANELS) nav.append($("button", { onclick: () => openPanel(k) }, PANELS[k]));
nav.append($("button", { class: "dev", title: "Playtest only", onclick: () => { S.dollars += 100000; save(); hud(); } }, "+100,000 ₽ (playtest)"));
function hud() {
  const R0 = L.ensureResearch(S), ready = R0.tasks.filter((t) => t.done && !t.claimed).length;
  top.replaceChildren(...[
    $("b", {}, `₽ ${fmt(S.dollars)}`),
    $("span", {}, `Ball: `, $("select", { onchange: (e) => { S.ball = e.target.value; save(); hud(); } }, ...C.BALLS.filter((b) => S.balls.includes(b.id)).map((b) => { const o = $("option", { value: b.id }, `${b.name} (×${b.luck} luck, ${b.range} m)`); if (b.id === S.ball) o.selected = true; return o; }))),
    $("span", {}, `Caught ${fmt(S.catches)} · Throws ${fmt(S.throws)}`),
    S.best ? $("span", { class: "best" }, `Best: ${monName(S.best)}`) : null].filter(Boolean));
  nav.children[2].classList.toggle("dot", ready > 0);
}
function toast(t, c = "#fff") { const e = $("div", { style: `--c:${c}` }, t); toasts.prepend(e); setTimeout(() => e.remove(), 3200); while (toasts.children.length > 5) toasts.lastChild.remove(); }
function bigCatch(m, pay) {
  const sp = L.SPECIES_BY_ID[m.species], tier = C.TIERS[sp.tier];
  const e = $("div", { class: "pk-big", style: `--c:${tier.color}` }, $("small", {}, tier.name.toUpperCase() + " CATCH!"), $("b", {}, monName(m)), $("span", {}, `+${fmt(pay)} ₽`));
  ui.append(e); setTimeout(() => e.remove(), 3500);
}
function drawCard(a) {
  const m = targetOf(a);
  card.style.display = m ? "" : "none"; if (!m) return;
  const sp = L.SPECIES_BY_ID[m.species], tier = C.TIERS[sp.tier], sz = L.SIZE_BY_ID[m.size], v = m.variant && L.VARIANT_BY_ID[m.variant];
  card.style.setProperty("--c", tier.color);
  card.replaceChildren($("b", {}, L.oddsLabel(m, S.ball)), $("span", {}, `${sz.name} ×${sz.mult}${v ? ` · ${v.name} ×${v.mult}` : ""} · pays ${fmt(L.payout(sp.tier, m.size, m.variant))} ₽`));
}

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
    for (const sp of C.SPECIES) { const n = S.dex[sp.id] || 0, t = C.TIERS[sp.tier]; grid.append($("div", { class: "pk-dx" + (n ? "" : " no"), style: `--c:${t.color}` }, $("b", {}, n ? sp.name : "???"), $("small", {}, `${t.name} · ${C.BIOMES.find((b) => b.id === sp.biome).name}`), $("span", {}, n ? `×${n}` : `1 in ${fmt(t.odds)}`))); }
    body.append(grid, $("h4", {}, "Rarest catches"));
    for (const m of [...S.collection].sort((a, b) => L.rarityScore(b) - L.rarityScore(a)).slice(0, 12)) body.append($("div", { class: "pk-row small" }, $("b", {}, monName(m)), $("small", {}, `${C.TIERS[L.SPECIES_BY_ID[m.species].tier].name} · ${C.TYPE_OF[m.species]} · HP ${statsOf(m).hp} ATK ${statsOf(m).atk} SPD ${statsOf(m).spd}`)));
  }
  if (k === "research") {
    const R0 = L.ensureResearch(S), next = new Date(Date.UTC(...R0.day.split("-").map((x, i) => +x - (i === 1 ? 1 : 0))) + 864e5);
    body.append($("p", {}, `New tasks at 00:00 UTC (in ${Math.max(0, Math.ceil((next - Date.now()) / 36e5))} h)`));
    for (const t of R0.tasks) { const T = C.RESEARCH_POOL.find((x) => x.id === t.id);
      body.append($("div", { class: "pk-row" }, $("div", {}, $("b", {}, T.text), $("small", {}, `${fmt(t.n)} / ${fmt(T.n)} · ${fmt(T.pay)} ₽`), $("div", { class: "bar" }, $("i", { style: `width:${100 * t.n / T.n}%` }))),
        $("button", { disabled: t.done && !t.claimed ? null : "", onclick: () => { const p = L.claimResearch(S, t.id); if (p) { save(); hud(); toast(`+${fmt(p)} ₽`, "#ffd23d"); drawPanel(); } } }, t.claimed ? "Claimed" : t.done ? "Claim" : "…"))); }
  }
  if (k === "battle") drawBattle(body);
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
let last = performance.now(), T = 0;
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t; T += dt;
  moveMons(dt);
  if (BT.view) {
    for (const k of ["a", "b"]) { const v = BT.view[k]; if (!v) continue; animateMon(v.g, T + (k === "a" ? 0 : 1.3), false); v.hit = Math.max(0, (v.hit || 0) - dt); v.g.position.x = v.hit ? Math.sin(T * 60) * 0.25 : 0; }
    cam.position.lerp(tmp.set(400 + 6, 3.5, 7.5), 0.1); cam.lookAt(400 - 1.5, 0.8, 0);
    ring.visible = arc.visible = false; card.style.display = "none"; meter.style.display = "none";
  } else {
    if (holding) { holdT += dt; power = (1 - Math.cos(holdT * 2.4)) / 2; }
    const a = flying ? flying.a : aimAt(holding ? power : 0.5);
    if (!flying) lastAim = a;
    ring.visible = true; ring.position.set(a.x, 0.05, a.z); ring.scale.setScalar(Math.max(1, a.d / 30));
    arc.visible = holding; if (holding) { const p = arcGeo.attributes.position; for (let i = 0; i < 40; i++) { arcPos(a, i / 39, tmp); p.setXYZ(i, tmp.x, tmp.y, tmp.z); } p.needsUpdate = true; arc.computeLineDistances(); }
    meter.style.display = holding ? "" : "none"; meter.firstChild.style.width = (power * 100) + "%";
    meter.dataset.d = `${Math.round(a.d)} m · ${C.BIOMES.find((b) => a.d >= b.from && a.d < b.to)?.name || ""}`;
    trainer.rotation.y = -yaw;
    const look = flying ? flying.mesh.position : tmp.set(lastAim.x * 0.6, 0, lastAim.z * 0.6);
    const back = 8 + lastAim.d * 0.1, h = 6 + lastAim.d * 0.16;
    cam.position.lerp(new THREE.Vector3(-Math.sin(yaw) * back, h, Math.cos(yaw) * back), 0.08); cam.lookAt(look.x, 0, look.z);
    sun.position.set(cam.position.x + 30, 60, lastAim.z * 0.6 + 20); sun.target.position.set(lastAim.x * 0.6, 0, lastAim.z * 0.6);
    drawCard(a);
  }
  tickBall(dt);
  R.render(scene, cam);
  requestAnimationFrame(frame);
}
hud(); requestAnimationFrame(frame);
window.__pk = { S, mons, BT, choose, throwAt(x, z) { if (flying) return false; yaw = Math.atan2(x, -z); power = Math.hypot(x, z) / ballOf().range; lastAim = aimAt(power); throwBall(); }, openPanel };
