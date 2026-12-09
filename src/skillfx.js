// Skill visuals: Overclock afterimages (a trail of solid-color copies of the player, frozen mid-pose, cycling through acid
// green / yellow / magenta / cyan) and Ironclad's chrome armor + red visor.
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { toonRamp } from "./assets.js";
import { BFX } from "./bfx.js";
import { upd } from "./flags.js";

const GHOST_COLORS = ["#3dff8a", "#d8ff3d", "#ff3df2", "#3dfcff", "#ffe23d", "#7a3dff"];
const POOL = 9, EVERY = 0.055, LIFE = 0.55;

export class Afterimages {
  constructor(scene, player) {
    this.scene = scene; this.p = player; this.pool = []; this.i = 0; this.acc = 0;
  }
  build() {
    const src = this.p.root;
    for (let k = 0; k < POOL; k++) {
      const g = cloneSkinned(src);
      const mat = new THREE.MeshBasicMaterial({ color: GHOST_COLORS[k % GHOST_COLORS.length], transparent: true, opacity: 0, depthWrite: false, toneMapped: true });
      const drop = [];
      g.traverse((o) => {
        if (!o.isMesh && !o.isPoints) return;
        if (o.userData.outline || o.isPoints || o.geometry?.type === "RingGeometry") { drop.push(o); return; }
        o.material = mat; o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; o.renderOrder = 3;
      });
      for (const o of drop) o.removeFromParent();
      const bones = {}; g.traverse((o) => { if (o.isBone) bones[o.name] = o; });
      g.visible = false; this.scene.add(g);
      this.pool.push({ g, mat, bones, t: 1 });
    }
    this.srcBones = []; src.traverse((o) => { if (o.isBone) this.srcBones.push(o); });
  }
  // emitting: spawn new copies; always fades the old ones
  update(dt, emitting) {
    if (emitting && !this.pool.length) this.build();
    if (emitting) {
      this.acc += dt;
      // only leave a copy once the player has moved (standing still would stack them into one bright blob)
      const pos = this.p.root.position;
      while (this.acc >= EVERY) { this.acc -= EVERY; if (!this.last || this.last.distanceToSquared(pos) > 0.04) { this.spawn(); (this.last ||= new THREE.Vector3()).copy(pos); } }
    } else this.acc = EVERY;
    for (const e of this.pool) {
      if (e.t >= 1) continue;
      e.t += dt / LIFE;
      e.mat.opacity = Math.max(0, 0.38 * (1 - e.t));
      if (e.t >= 1) e.g.visible = false;
    }
  }
  spawn() {
    if (!this.pool.length) return;
    const e = this.pool[this.i]; this.i = (this.i + 1) % this.pool.length;
    const src = this.p.root;
    e.g.position.copy(src.position); e.g.quaternion.copy(src.quaternion); e.g.scale.copy(src.scale);
    for (const b of this.srcBones) { const d = e.bones[b.name]; if (d) { d.position.copy(b.position); d.quaternion.copy(b.quaternion); d.scale.copy(b.scale); } }
    e.t = 0; e.mat.opacity = 0.38; e.g.visible = true;
  }
  dispose() { for (const e of this.pool) { this.scene.remove(e.g); e.mat.dispose(); } this.pool = []; }
}

// Ironclad armor: built in the avatar's own space, then re-parented to the bones (attach keeps the world transform)
export function armorUp(avatar) {
  avatar.updateMatrixWorld(true);
  const chrome = new THREE.MeshToonMaterial({ color: "#a9b3c2", gradientMap: toonRamp(), emissive: new THREE.Color("#1b2230"), emissiveIntensity: 0.6 });
  const dark = new THREE.MeshToonMaterial({ color: "#23252d", gradientMap: toonRamp() });
  const red = new THREE.MeshBasicMaterial({ color: "#ff2238", toneMapped: false });
  const inv = new THREE.Matrix4().copy(avatar.matrixWorld).invert();
  const local = (o) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld).applyMatrix4(inv);
  // (avatar.add + attach: the mesh is placed in the avatar's model space first; the avatar sits at the origin unrotated here)
  const put = (bone, mesh, pos) => { if (!bone) return; mesh.position.copy(pos); avatar.add(mesh); mesh.updateMatrixWorld(true); bone.attach(mesh); };
  const head = avatar.getObjectByName("Head"), chest = avatar.getObjectByName("Chest");
  if (head) {
    const hp = local(head), top = 1.62, r = Math.max(0.18, (top - hp.y) / 2), cy = hp.y + r * 0.95;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(r * 1.55, r * 0.22, r * 0.25), red); visor.name = "BossVisor";
    put(head, visor, new THREE.Vector3(0, cy + r * 0.05, r * 0.86));
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(r * 1.2, r * 0.42, r * 0.5), chrome);
    put(head, jaw, new THREE.Vector3(0, cy - r * 0.55, r * 0.62));
    for (let k = -1; k <= 1; k += 2) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(r * 0.1, r * 0.05, r * 0.05), red);
      put(head, vent, new THREE.Vector3(k * r * 0.35, cy - r * 0.62, r * 0.88));
    }
  }
  if (chest) {
    const cp = local(chest);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.12), chrome);
    put(chest, plate, new THREE.Vector3(0, cp.y + 0.08, 0.17));
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 16), red); core.rotation.x = Math.PI / 2;
    put(chest, core, new THREE.Vector3(0, cp.y + 0.1, 0.24));
  }
  for (const side of ["L", "R"]) {
    const arm = avatar.getObjectByName("Arm" + side); if (!arm) continue;
    const ap = local(arm);
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), chrome);
    pad.scale.set(1.15, 0.8, 1);
    put(arm, pad, ap.clone().add(new THREE.Vector3(0, 0.03, 0)));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 6, 20), dark); rim.rotation.x = Math.PI / 2; rim.scale.set(1.15, 1, 1);
    put(arm, rim, ap.clone().add(new THREE.Vector3(0, 0.03, 0)));
    const fore = avatar.getObjectByName("Forearm" + side);
    if (fore) {
      const fp = local(fore);
      const hp2 = local(avatar.getObjectByName("Hand" + side) || fore), dir = hp2.clone().sub(fp);
      const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, Math.max(0.1, dir.length() * 0.8), 10), chrome);
      if (dir.lengthSq() > 1e-6) guard.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      put(fore, guard, fp.clone().lerp(hp2, 0.5));
    }
  }
  avatar.traverse((o) => { if (o.isMesh && o.material === red) o.castShadow = false; });
  return { visor: avatar.getObjectByName("BossVisor") };
}

// ---------------------------------------------------------------- technique VFX (anime-style)
// Activation: a magic sigil spins open under the player, a light pillar erupts, shockwaves + a particle spiral, lightning /
// fire / frost extras by skill (`fx` in skills.js) and a screen cut-in. While a buff lasts: an aura (glow, rotating floor
// sigil, scrolling flame shell). An armed next-shot skill glows on the racket; a skill shot carries a halo + spiral and
// explodes where it lands. All additive, short-lived and pooled per player; no lights are added (that would recompile shaders).
const texCache = {};
function canvasTex(key, w, h, draw) {
  if (texCache[key]) return texCache[key];
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (texCache[key] = t);
}
const sigilTex = () => canvasTex("sigil", 512, 512, (x, w) => {
  const c = w / 2; x.translate(c, c); x.strokeStyle = "#fff"; x.fillStyle = "#fff"; x.lineCap = "round";
  const circ = (r, lw, a = 1) => { x.globalAlpha = a; x.lineWidth = lw; x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.stroke(); };
  circ(246, 8); circ(226, 3, 0.8); circ(170, 5); circ(112, 3, 0.9); circ(62, 6);
  x.globalAlpha = 0.9;
  for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2, l = i % 6 ? 8 : 18; x.lineWidth = i % 6 ? 2 : 4; x.beginPath(); x.moveTo(Math.cos(a) * (224 - l), Math.sin(a) * (224 - l)); x.lineTo(Math.cos(a) * 224, Math.sin(a) * 224); x.stroke(); }
  // hexagram
  x.lineWidth = 4;
  for (const off of [0, Math.PI]) { x.beginPath(); for (let k = 0; k <= 3; k++) { const a = off - Math.PI / 2 + k * Math.PI * 2 / 3; x.lineTo(Math.cos(a) * 170, Math.sin(a) * 170); } x.stroke(); }
  // rune marks between the two outer circles
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2 + 0.13; x.save(); x.rotate(a); x.translate(0, -198); x.lineWidth = 3;
    x.beginPath(); x.moveTo(-7, -8); x.lineTo(7, 8); x.moveTo(-7, 8); x.lineTo(0, -10); x.lineTo(7, 4); x.stroke();
    x.beginPath(); x.arc(0, 0, 13, 0, Math.PI * 2); x.globalAlpha = 0.5; x.stroke(); x.globalAlpha = 0.9; x.restore();
  }
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; x.beginPath(); x.arc(Math.cos(a) * 140, Math.sin(a) * 140, 12, 0, Math.PI * 2); x.fill(); }
  const g = x.createRadialGradient(0, 0, 0, 0, 0, 120); g.addColorStop(0, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.globalAlpha = 1; x.fillStyle = g; x.beginPath(); x.arc(0, 0, 120, 0, Math.PI * 2); x.fill();
});
const beamTex = () => canvasTex("beam", 128, 256, (x, w, h) => {
  const g = x.createLinearGradient(0, h, 0, 0); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.globalCompositeOperation = "lighter";
  for (let i = 0; i < 26; i++) { const sx = Math.random() * w, sw = 1 + Math.random() * 4, top = Math.random() * h * 0.6;
    const g2 = x.createLinearGradient(0, h, 0, top); g2.addColorStop(0, "rgba(255,255,255,.7)"); g2.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g2; x.fillRect(sx, top, sw, h - top); }
});
const glowTex = () => canvasTex("glow", 128, 128, (x, w) => {
  const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,.65)"); g.addColorStop(0.6, "rgba(255,255,255,.15)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, w, w);
});
// (dark colors - Haki's black lightning - vanish when added: those are drawn normally)
const dark = (c) => { if (!upd("vfx")) return false; const k = new THREE.Color(c); return k.r * 0.3 + k.g * 0.59 + k.b * 0.11 < 0.12; };
const addMat = (color, map, extra = {}) => new THREE.MeshBasicMaterial({ color, map, transparent: true, depthWrite: false, blending: dark(color) ? THREE.NormalBlending : THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, ...extra });
const easeOut = (t) => 1 - Math.pow(1 - Math.min(1, t), 3);

export class SkillVFX {
  constructor(scene, fx) {
    this.scene = scene; this.fx = fx; this.items = []; this.auras = new Map();
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: "#fff", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.halo.visible = false; this.halo.renderOrder = 4; scene.add(this.halo);
    this.bfx = new BFX(this); this.bx = upd("vfx");   // Blox Fruits-style layers on top (dev.html → Updates → VFX)
  }
  add(obj, life, upd) { this.scene.add(obj); this.items.push({ obj, t: 0, life, upd }); return obj; }

  sigil(at, color, R = 3.4, life = 1.3, spin = 1.6) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), addMat(color, sigilTex()));
    m.rotation.x = -Math.PI / 2; m.position.copy(at).setY(Math.max(0.04, at.y)); m.renderOrder = 2;
    return this.add(m, life, (k, t, dt) => { m.scale.setScalar(0.1 + (R - 0.1) * easeOut(t / 0.3)); m.rotation.z += dt * spin; m.material.opacity = k < 0.5 ? 1 : 1 - (k - 0.5) * 2; });
  }
  pillar(at, color, r = 0.75, hgt = 8, life = 0.85) {
    const geo = new THREE.CylinderGeometry(r, r * 1.15, hgt, 28, 1, true); geo.translate(0, hgt / 2, 0);
    const outer = new THREE.Mesh(geo, addMat(color, beamTex()));
    const inner = new THREE.Mesh(geo, addMat("#ffffff", beamTex())); inner.scale.set(0.45, 1, 0.45);
    const g = new THREE.Group(); g.add(outer, inner); g.position.copy(at).setY(0);
    return this.add(g, life, (k) => {
      const w = 0.3 + 1.5 * easeOut(k * 2.5); outer.scale.set(w, 0.6 + 0.6 * easeOut(k * 3), w);
      inner.scale.set(w * 0.4 * (1 - k), 0.6 + 0.6 * easeOut(k * 3), w * 0.4 * (1 - k));
      outer.material.opacity = 1 - k; inner.material.opacity = Math.max(0, 1 - k * 2.2);
    });
  }
  // jagged lightning bolt from a to b (thick core + wide glow)
  bolt(a, b, color, life = 0.32) {
    const pts = [], n = 10, side = new THREE.Vector3();
    for (let i = 0; i <= n; i++) {
      const p = a.clone().lerp(b, i / n);
      if (i && i < n) { side.set(Math.random() - 0.5, (Math.random() - 0.5) * 0.3, Math.random() - 0.5).multiplyScalar(1.4); p.add(side); }
      pts.push(p);
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.1);
    const core = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.05, 5), addMat(dark(color) ? "#ff1f3d" : "#ffffff"));   // (black lightning keeps a red core)
    const glow = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.22, 6), addMat(color, null, { opacity: 0.6 }));
    const g = new THREE.Group(); g.add(glow, core);
    this.fx.emit(b, dark(color) ? "#ff1f3d" : color, 30, 6, 0.5, 2, 4);
    return this.add(g, life, (k) => { const f = k < 0.15 || (k > 0.35 && k < 0.5) ? 1 : 0.35 * (1 - k); core.material.opacity = f; glow.material.opacity = 0.6 * f; });
  }
  // a straight thin energy beam a -> b (Frieza's finger beam): white core, colored glow, flicker out
  beam(a, b, color, life = 0.3) {
    const curve = new THREE.LineCurve3(a.clone(), b.clone());
    const core = new THREE.Mesh(new THREE.TubeGeometry(curve, 2, 0.025, 6), addMat("#ffffff"));
    const glow = new THREE.Mesh(new THREE.TubeGeometry(curve, 2, 0.11, 8), addMat(color, null, { opacity: 0.7 }));
    const g = new THREE.Group(); g.add(glow, core);
    this.fx.emit(a, color, 12, 2, 0.25, 0, 0);
    return this.add(g, life, (k) => { core.material.opacity = 1 - k; glow.material.opacity = 0.7 * (1 - k); glow.scale.set(1, 1, 1); });
  }
  // a rising helix of sparks around a point for `life` seconds
  spiral(at, color, life = 0.7, r = 1.1) {
    const o = new THREE.Object3D(); let ang = Math.random() * 6;
    return this.add(o, life, (k, t, dt) => {
      for (let i = 0; i < 6; i++) {
        ang += dt * 14 / 6 * 6;
        for (const s of [0, Math.PI]) { const p = new THREE.Vector3(at.x + Math.cos(ang + s) * r * (1 - k * 0.5), 0.1 + k * 4.5, at.z + Math.sin(ang + s) * r * (1 - k * 0.5)); this.fx.emit(p, i % 2 ? "#ffffff" : color, 1, 0.6, 0.55, 1.5, 0); }
      }
    });
  }

  // a technique goes off
  activate(p, S, mine) {
    const base = p.pos.clone().setY(0.05), chest = p.pos.clone().setY(1.2), col = S.color;
    this.sigil(base, col, 3.6, 1.4);
    this.sigil(base.clone().setY(0.06), "#ffffff", 2.0, 0.7, -3);
    this.pillar(base, col);
    this.spiral(base, col, 0.75, 1.2);
    this.fx.ring(base, col, 7, 0.75); this.fx.ring(base, "#ffffff", 4, 0.4); this.fx.ring(chest, col, 3.2, 0.5, false);
    this.fx.emit(chest, col, 150, 10, 0.9, 2, 1.5); this.fx.emit(chest, "#ffffff", 50, 6, 0.45, 3, 0);
    if (S.fx === "bolt") for (let i = 0; i < 3; i++) setTimeout(() => this.bolt(chest.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, 13 + Math.random() * 3, (Math.random() - 0.5) * 6)), chest.clone().setY(0.6 + Math.random()), col), i * 70);
    if (S.fx === "fire") { this.fx.emit(base, "#ff7a3d", 120, 7, 1.1, 7, -2); this.fx.emit(base, "#ffd23d", 60, 5, 0.8, 5, -1); }
    if (S.fx === "frost") { this.fx.emit(chest, "#e8ffff", 90, 9, 1.0, 0, 6); this.sigil(base, "#e8ffff", 6, 1.2, 0.6); }
    if (this.bx) {   // recent-fruit style: layered energy burst (dark under-tone, saturated, white core), shockwave shell, ground glow, glints
      const B = this.bfx; B.burst(chest, col, 2, 0.7); B.shell(chest, col, 4.5, 0.45); B.groundRing(base, col, 6, 0.7);
    }
    this.fx.shake(mine ? 0.6 : 0.25);
  }
  // a debuff technique (Frost Lock, King's Pressure, Domain, Anti-Magic) lands on someone
  hitOn(q, col = "#9ff3ff") {
    const at = q.pos.clone().setY(0.05);
    this.sigil(at, col, 2.2, 1.0, 2.5); this.pillar(at, col, 0.5, 4, 0.6);
    this.fx.emit(q.pos.clone().setY(1.1), "#ffffff", 40, 5, 0.9, 0, 5); this.fx.emit(q.pos.clone().setY(1.1), col, 40, 5, 0.9, 0, 3); this.fx.ring(at, col, 3, 0.5);
    if (this.bx) { this.bfx.burst(q.pos.clone().setY(1.1), col, 1.3, 0.5); this.bfx.groundRing(at, col, 3, 0.5); }
  }
  frostHit(q) { this.hitOn(q, "#9ff3ff"); }
  // a skill shot leaves the racket
  launch(at, S) {
    this.fx.emit(at, S.color, 110, 12, 0.7, 0, 2); this.fx.emit(at, "#ffffff", 40, 7, 0.35);
    this.fx.ring(at, S.color, 4.5, 0.5, false); this.fx.ring(at, "#ffffff", 2.4, 0.3, false);
    this.sigil(at.clone(), S.color, 2.2, 0.6, 5).rotation.set(0, Math.PI / 2, 0);
    if (S.fx === "bolt") this.bolt(at.clone().add(new THREE.Vector3(0, 12, 0)), at, S.color);
    if (this.bx) { this.bfx.burst(at, S.color, 1.5, 0.5); this.bfx.crescent(at, new THREE.Vector3(1, 0, 0), S.color, 3, 0.3, (Math.random() - 0.5) * 1.2); }
    this.fx.shake(0.45);
  }
  // where a skill shot comes down
  impact(at, S) {
    const g = at.clone().setY(0.05);
    this.sigil(g, S.color, 3.2, 1.1, 3); this.pillar(g, S.color, 0.5, 5, 0.6);
    this.fx.emit(g, S.color, 130, 9, 0.9, 5, 6); this.fx.emit(g, "#ffffff", 40, 6, 0.5, 3, 4);
    this.fx.ring(g, S.color, 6, 0.6); this.fx.ring(g, "#ffffff", 3.4, 0.4);
    if (S.fx === "bolt") this.bolt(g.clone().setY(14), g, S.color);
    if (this.bx) { this.bfx.burst(g.clone().setY(0.6), S.color, 2.6, 0.8); this.bfx.shell(g.clone().setY(0.3), S.color, 5, 0.5); this.bfx.groundRing(g, S.color, 7, 0.8); }
    this.fx.shake(0.5);
  }

  // per frame: auras for buffs, a glow on rackets with an armed skill, the halo around a skill shot in flight
  update(dt, players, buffsOf, armOf, colorOf, shot) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i]; it.t += dt; const k = it.t / it.life;
      if (k >= 1) {
        this.scene.remove(it.obj);
        // (copies of a skinned avatar share its geometry: `shared` keeps it; owned texture clones are freed with their material)
        const shared = it.obj.userData.shared;
        it.obj.traverse((o) => { if (o.isMesh || o.isSprite) { if (o.isMesh && !shared) o.geometry.dispose(); if (o.material.map?.userData.own) o.material.map.dispose(); o.material.dispose(); } });
        this.items.splice(i, 1); continue;
      }
      it.upd?.(k, it.t, dt);
    }
    for (const p of players) {
      const buffs = buffsOf(p).filter((b) => colorOf(b)), arm = armOf(p).filter((b) => colorOf(b));
      let a = this.auras.get(p);
      // (none during its owner's awakening cutscene: the shell hid the liberation's body action)
      if (!buffs.length && !arm.length || p.match?.cine?.p === p) { if (a) a.g.visible = false; continue; }
      if (!a) this.auras.set(p, (a = this.makeAura()));
      a.g.visible = true; a.t = (a.t || 0) + dt;
      const col = colorOf(buffs[0] || arm[0]);
      a.shellOn = buffs.length > 0;
      for (const m of [a.glow.material, a.shell.material, a.floor.material]) m.color.set(col);
      a.g.position.copy(p.root.position);
      a.glow.visible = a.shell.visible = a.floor.visible = a.shellOn;
      a.glow.material.opacity = 0.5 + 0.15 * Math.sin(a.t * 12);
      a.shell.material.map.offset.y = -a.t * 1.6; a.shell.material.opacity = 0.32 + 0.1 * Math.sin(a.t * 17);
      a.floor.rotation.z += dt * 2; a.floor.material.opacity = 0.55 + 0.2 * Math.sin(a.t * 6);
      if (a.shellOn && Math.random() < dt * 40) this.fx.emit(p.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.1 + Math.random() * 0.4, (Math.random() - 0.5) * 0.9)), Math.random() < 0.3 ? "#ffffff" : col, 1, 0.8, 0.7, 3.2, 0);
      // armed: the racket head burns with the skill's color
      a.arm.visible = arm.length > 0;
      if (a.arm.visible && p.racketObj) {
        const ac = colorOf(arm[0]);
        p.racketObj.getWorldPosition(a.arm.position); a.arm.position.y += 0.35; a.arm.position.sub(a.g.position);
        a.arm.material.color.set(ac); a.arm.scale.setScalar(0.9 + 0.25 * Math.sin(a.t * 14));
        if (Math.random() < dt * 30) this.fx.emit(a.arm.position.clone().add(a.g.position), ac, 2, 2, 0.4, 1.5, 0);
      }
    }
    // skill shot halo
    this.halo.visible = !!shot;
    if (shot) {
      this.halo.position.copy(shot.pos); this.halo.material.color.set(shot.color); this.halo.scale.setScalar(1.4 + 0.25 * Math.sin(performance.now() / 40));
      const ang = performance.now() / 45;
      for (const s of [0, Math.PI]) this.fx.emit(shot.pos.clone().add(new THREE.Vector3(0, Math.cos(ang + s) * 0.45, Math.sin(ang + s) * 0.45)), s ? "#ffffff" : shot.color, 1, 0.3, 0.45, 0, 0);
    }
  }
  makeAura() {
    const g = new THREE.Group();
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    glow.scale.set(2.2, 3.2, 1); glow.position.y = 1.1;
    const tex = beamTex().clone(); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.needsUpdate = true;
    const sgeo = new THREE.CylinderGeometry(0.55, 0.75, 2.4, 24, 1, true); sgeo.translate(0, 1.2, 0);
    const shell = new THREE.Mesh(sgeo, addMat("#fff", tex));
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), addMat("#fff", sigilTex())); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.05;
    const arm = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    arm.scale.setScalar(1);
    g.add(glow, shell, floor, arm); g.renderOrder = 3; this.scene.add(g);
    return { g, glow, shell, floor, arm };
  }
  dispose() {
    for (const it of this.items) this.scene.remove(it.obj);
    for (const a of this.auras.values()) { this.scene.remove(a.g); a.shell.material.map.dispose(); }
    this.scene.remove(this.halo);
  }
}
