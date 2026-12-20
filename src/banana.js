// Banana Lord (boss id "banana", owner 2026-12-19: "add all the ideas, make him op"). Everything his fight adds lives here:
//   Peel Slip: every shot of his aimed at your side drops a banana peel where it will land (0.25 s after the hit) (also the Banana Racket's smashes, perk "peel").
//     Step on one and you skid ~2 m with `slipped` (each client its own player / the host's bots). Peels rot after PEEL_LIFE s.
//   Ripening: green -> yellow (RIPE_AT points played) -> brown ROTTEN RAGE (ROT_AT): `p.ripe` 0..2 boosts him in player.refreshD,
//     tints his model, and rotten = fruit flies buzz round your screen edge (DOM `.bflies`).
//   Monkey minions: MONKEYS monkeys roam his half and dive for shots about to land there (host / offline, once per MONKEY_CD s each;
//     the hit carries `mk`).
//   Bunch Shot (technique `bunch`, match.computeShot treats it like Drive Shot): the shot always swerves and two decoy bananas fly
//     beside it. Awakened (Banana Split): every peel comes in pairs.
//   Banana Split (his awakening, 2026-12-20): the court splits at the middle and his half slides SPLIT_SHIFT m toward you: the net,
//     tape and posts move with it, a peel-yellow strip marks the ground he took, you get pushed off it (each client its own player /
//     the host's bots) and your shots are solved over a net SPLIT_NET times as high (netK, match.computeShot), so they clear the moved net.
//     The real collision net stays at x = 0 (rules / sync unchanged). It slides back when the awakening ends.
//   Peel-out intro (Match.renderBoss): he stands inside a giant banana that wobbles, then the peel bursts open and he steps out.
// Peels / decoys are made in applyHit on every client from the deterministic landing (match.landing), so every client agrees.
import * as THREE from "three";
import { COURT, simulate } from "./shuttle.js";
import { RACKET } from "./rackets.js";

const PEEL_LIFE = 9, PEEL_R = 0.95, SLIDE = 2.2, SLIDE_T = 0.45;
const RIPE_AT = 5, ROT_AT = 11;
const MONKEYS = 2, MONKEY_CD = 5, MONKEY_R = 1.7;
const isBanana = (p) => p && p.boss === "banana";
const SPLIT_SHIFT = 1.8, SPLIT_NET = 1.3, SPLIT_IN = 0.8;

function toon(c, e = 0) { return new THREE.MeshToonMaterial({ color: c, emissive: e ? new THREE.Color(c) : new THREE.Color(0), emissiveIntensity: e || 1 }); }

function peelMesh() {
  const g = new THREE.Group(), y = toon("#ffd83a"), in_ = toon("#fff4c4"), tip = toon("#4a3418");
  for (let k = 0; k < 4; k++) {   // four peel flaps flopped open on the floor
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 6, 0, Math.PI, 0, Math.PI / 2), k % 2 ? y : in_);
    f.scale.set(0.42, 0.18, 1); f.rotation.y = k * Math.PI / 2 + 0.3; f.position.set(Math.sin(k * Math.PI / 2 + 0.3) * 0.14, 0.02, Math.cos(k * Math.PI / 2 + 0.3) * 0.14); g.add(f);
  }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.12, 6), y); stem.position.y = 0.07; g.add(stem);
  const t = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.04, 6), tip); t.position.y = 0.15; g.add(t);
  return g;
}

function monkeyMesh() {
  const g = new THREE.Group(), fur = toon("#7a4a24"), face = toon("#e8c49a"), dark = toon("#1c140c");
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), fur); body.scale.set(1, 1.15, 0.9); body.position.y = 0.45; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), fur); head.position.y = 0.86; g.add(head);
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 6), face); muzzle.scale.set(1.2, 0.8, 0.7); muzzle.position.set(0, 0.82, 0.15); g.add(muzzle);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), face); ear.scale.z = 0.4; ear.position.set(s * 0.22, 0.9, 0); g.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), dark); eye.position.set(s * 0.07, 0.92, 0.19); g.add(eye);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 6), fur); arm.position.set(s * 0.3, 0.5, 0.05); arm.rotation.z = s * 0.5; arm.name = "arm" + s; g.add(arm);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 6), fur); leg.position.set(s * 0.13, 0.13, 0); g.add(leg);
  }
  const tail = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 5, 12, Math.PI * 1.4), fur); tail.position.set(0, 0.45, -0.3); tail.rotation.y = Math.PI / 2; g.add(tail);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export class BananaLord {
  constructor(m) {
    this.m = m; this.peels = []; this.pending = []; this.monkeys = []; this.slides = new Map(); this.stage = -1; this.on = false; this.boss = null;
  }
  // (Match.build makes this before the players exist: set up on first use)
  setup() {
    const m = this.m; if (this.ready || !m.players?.length) return; this.ready = true;
    this.boss = m.players.find(isBanana) || null;
    this.on = !!this.boss || m.players.some((p) => RACKET[p.racketId]?.perk?.id === "peel");
    if (this.boss) for (let i = 0; i < MONKEYS; i++) {
      const o = monkeyMesh(); o.scale.setScalar(1.15); m.scene.add(o);
      const k = { o, x: this.boss.side * (3 + i * 3), z: (i ? 2.5 : -2.5), gx: 0, gz: 0, at: 0, t: Math.random() * 5, dive: 0 };
      this.goal(k); this.monkeys.push(k);
    }
    if (this.boss) this.ripen(true);
  }
  goal(k) { const s = this.boss.side; k.gx = s * (1.5 + Math.random() * (COURT.halfL - 2)); k.gz = (Math.random() * 2 - 1) * (COURT.halfW - 0.8); }
  // ---- peels
  onHit(h, p) {
    this.setup();
    if (!this.on || !p) return;
    const L = this.m.landing; if (!L || L.id < 0) return;
    const sk = h.sk === "bunch";
    if (sk) this.decoys(h);
    const boss = isBanana(p), perk = RACKET[p.racketId]?.perk?.id === "peel" && h.kind === "smash";
    if (!(boss || perk) || L.x * p.side >= 0 || Math.abs(L.x) > COURT.halfL + 0.5 || Math.abs(L.z) > COURT.halfW + 0.5) return;
    const at = this.m.time + 0.25, n = boss && p.buffs.awaken > 0 ? 2 : 1;
    for (let i = 0; i < n; i++) this.pending.push({ at, x: L.x + (i ? -p.side * 0.9 : 0), z: L.z + (i ? 0.7 : 0), team: p.team, id: this.m.shuttle.hitId });
  }
  decoys(h) {   // Bunch Shot: two more "bananas" peel off the real one, mirrored left and right
    const A = this.m.ab; if (!A || !this.m.shuttleObj) return;
    for (const s of [-1, 1]) {
      const o = this.m.shuttleObj.clone(true); o.traverse((c) => { if (c.material) { c.material = c.material.clone(); c.material.color?.set("#ffd83a"); } });
      this.m.scene.add(o);
      A.decoys.push({ o, st: { p: [...h.p], v: [h.v[0], h.v[1], h.v[2] + s * 3.5], s: 0, t: 0, dv: 0, j: null, jt: 0 }, t: 0, life: Math.max(0.5, (this.m.landing?.t || 1.2) * 0.7), id: this.m.shuttle.hitId });
    }
  }
  spawnPeel(q) {
    const o = peelMesh(); o.position.set(q.x, 0.01, q.z); o.rotation.y = Math.random() * 6.28; o.scale.setScalar(0.01); this.m.scene.add(o);
    this.peels.push({ o, x: q.x, z: q.z, team: q.team, t: 0 });
    this.m.fx.emit(new THREE.Vector3(q.x, 0.3, q.z), "#ffd83a", 14, 2.5, 0.4, 0.5, 0);
  }
  // ---- per sim tick
  tick(dt) {
    this.setup();
    if (!this.on) return;
    const m = this.m;
    for (let i = this.pending.length - 1; i >= 0; i--) if (m.time >= this.pending[i].at) { this.spawnPeel(this.pending[i]); this.pending.splice(i, 1); }
    for (let i = this.peels.length - 1; i >= 0; i--) {
      const P = this.peels[i]; P.t += dt;
      if (P.t > PEEL_LIFE) { this.dropPeel(i); continue; }
      for (const q of m.players) {
        if (q.team === P.team || !(q === m.local || q.kind === "bot") || q.boss || this.slides.has(q) || q.pos.y > 0.25) continue;
        if (Math.hypot(q.pos.x - P.x, q.pos.z - P.z) > PEEL_R) continue;
        let dx = q.lastInput?.mx || q.facing.x, dz = q.lastInput?.mz || q.facing.z; const l = Math.hypot(dx, dz) || 1;
        this.slides.set(q, { vx: dx / l * SLIDE / SLIDE_T, vz: dz / l * SLIDE / SLIDE_T, t: SLIDE_T });
        q.buffs.slipped = 0.9; q.refreshD();
        m.fx.emit(q.pos.clone().setY(0.3), "#ffd83a", 20, 3, 0.4, 0.5, 0);
        if (q === m.local) { m.ui?.popGlowC?.("SLIPPED!", "#ffd83a"); m.fx.shake(0.3); }
        this.dropPeel(i); break;
      }
    }
    for (const [q, S] of this.slides) {
      S.t -= dt; if (S.t <= 0) { this.slides.delete(q); continue; }
      const x = q.side * THREE.MathUtils.clamp((q.pos.x + S.vx * dt) * q.side, 0.4, COURT.arenaX - 1), z = THREE.MathUtils.clamp(q.pos.z + S.vz * dt, -COURT.arenaZ + 1, COURT.arenaZ - 1);
      const y = q.pos.y, sw = q.swing; q.place(x, z); q.pos.y = y; q.swing = sw;
    }
    if (this.boss) { this.ripen(); this.moveMonkeys(dt); this.split(dt); }
  }
  // ---- Banana Split: his half of the court slides toward the other team while he is awake
  split(dt) {
    const m = this.m, b = this.boss, on = b.buffs.awaken > 0 && b.skill === "bunch";
    const u0 = this.su || 0, u = THREE.MathUtils.clamp(u0 + (on ? dt : -dt) / SPLIT_IN, 0, 1); this.su = u;
    if (!u && !u0) return;
    if (!this.netParts) {
      this.netParts = ["Net", "NetTape", "Post", "Post.001"].map((n) => m.scene.getObjectByName(n)).filter(Boolean).map((o) => ({ o, x: o.position.x }));
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(1, COURT.halfW * 2 + 0.6), new THREE.MeshBasicMaterial({ color: "#fff27a", transparent: true, opacity: 0.6, toneMapped: false, depthWrite: false }));
      strip.rotation.x = -Math.PI / 2; m.scene.add(strip);
      const seam = new THREE.Mesh(new THREE.PlaneGeometry(0.12, COURT.halfW * 2 + 1.2), new THREE.MeshBasicMaterial({ color: "#fff4a0", transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false }));
      seam.rotation.x = -Math.PI / 2; seam.position.y = 0.03; m.scene.add(seam);
      this.splitFx = { strip, seam };
      m.fx.emit(new THREE.Vector3(0, 0.5, 0), "#ffd83a", 120, 8, 0.8, 2, 2); m.fx.shake(0.9);
      if (m.local && m.local.team !== b.team) m.ui?.popGlowC?.("BANANA SPLIT! THE COURT MOVES", "#ffd83a");
    }
    const e = u * u * (3 - 2 * u), dx = -b.side * SPLIT_SHIFT * e;   // toward the other team
    for (const P of this.netParts) P.o.position.x = P.x + dx;   // (the court model sits at the origin unscaled in x for normal courts)
    const { strip, seam } = this.splitFx;
    strip.scale.x = Math.max(0.001, Math.abs(dx)); strip.position.set(dx / 2, 0.02, 0); strip.visible = e > 0.01;
    seam.material.opacity = 0.9 * e; seam.visible = e > 0.01;
    // the other team can't stand on the ground he took (each client its own player / the host's bots)
    for (const q of m.players) {
      if (q.team === b.team || !(q === m.local || q.kind === "bot")) continue;
      const lim = Math.abs(dx) + 0.4;
      if (q.pos.x * q.side < lim) { const y = q.pos.y, sw = q.swing; q.place(q.side * lim, q.pos.z); q.pos.y = y; q.swing = sw; }
    }
    if (!u) this.splitOff();
  }
  splitOff() {
    for (const P of this.netParts || []) P.o.position.x = P.x;
    if (this.splitFx) for (const o of Object.values(this.splitFx)) { o.parent?.remove(o); o.geometry.dispose(); o.material.dispose(); }
    this.netParts = null; this.splitFx = null; this.su = 0;
  }
  // computeShot: the other team's shots must clear the moved net (solved over a taller one)
  netK(p) { return this.boss && this.su > 0.3 && p && p.team !== this.boss.team ? 1 + (SPLIT_NET - 1) * this.su : 1; }
  // ---- peel-out entrance (Match.renderBoss): a giant banana wobbles, the peel bursts open in four flaps, he steps out
  intro(t) {
    const m = this.m, b = this.boss || m.players.find(isBanana); if (!b) return false;
    this.introB = b;
    const H = 1.75 * (b.avatar?.scale.y || 1.6), R = H * 0.3;
    if (!this.peelOut) {
      const g = new THREE.Group(), yel = toon("#ffd83a"), inner = toon("#fff4c4"), tip = toon("#4a3418"), flaps = [];
      for (let k = 0; k < 4; k++) {
        const piv = new THREE.Group(); piv.rotation.y = k * Math.PI / 2; g.add(piv);
        const hinge = new THREE.Group(); hinge.position.y = 0.15; piv.add(hinge);
        const outer = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.55, R, H, 14, 4, true, -Math.PI / 4, Math.PI / 2), yel); outer.position.y = H / 2; hinge.add(outer);
        const inn = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.53, R * 0.97, H, 14, 4, true, -Math.PI / 4, Math.PI / 2), inner); inn.material.side = THREE.BackSide; inn.position.y = H / 2; hinge.add(inn);
        flaps.push(hinge);
      }
      const cap = new THREE.Mesh(new THREE.SphereGeometry(R * 0.56, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), yel); cap.position.y = H + 0.15; g.add(cap);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.12, R * 0.18, H * 0.16, 8), yel); stem.position.y = H * 0.12 + R * 0.5; cap.add(stem);
      const st2 = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.13, R * 0.12, H * 0.04, 8), tip); st2.position.y = H * 0.2 + R * 0.5; cap.add(st2);
      g.position.copy(b.pos).setY(0); m.scene.add(g);
      this.peelOut = { g, flaps, cap, burst: false };
    }
    const P = this.peelOut, OPEN = 1.35;
    b.root.visible = t > OPEN + 0.08;
    if (t < OPEN) {   // wobble harder and harder
      const w = Math.sin(t * (10 + t * 14)) * 0.05 * t; P.g.rotation.z = w; P.g.rotation.x = w * 0.6;
      P.g.scale.set(1 + Math.sin(t * 22) * 0.02 * t, 1, 1 + Math.cos(t * 22) * 0.02 * t);
    } else {
      P.g.rotation.set(0, 0, 0); P.g.scale.set(1, 1, 1);
      const k = Math.min(1, (t - OPEN) / 0.45), a = 1.95 * (1 - Math.pow(1 - k, 3)) + Math.sin(Math.min(1, (t - OPEN) / 0.9) * Math.PI * 3) * 0.08 * (1 - k);
      for (const f of P.flaps) f.rotation.x = a;
      const ct = t - OPEN; P.cap.position.set(ct * 5, H + 0.15 + ct * 9 - ct * ct * 9, ct * 2.5); P.cap.rotation.z = -ct * 7;   // pops off to one side
      if (P.cap.position.y < 0.2) P.cap.visible = false;
      if (!P.burst) {
        P.burst = true; const at = b.pos.clone().setY(1.4);
        m.fx.emit(at, "#ffd83a", 180, 10, 1, 2, 4); m.fx.emit(at, "#fff4c4", 80, 7, 0.6); m.fx.ring(b.pos.clone().setY(0.1), "#ffd83a", 7, 0.8); m.fx.shake(1.1);
        b.kick?.(0.35); m.ui?.flash?.();
      }
    }
    return true;
  }
  introDone() { if (this.peelOut) { this.peelOut.g.parent?.remove(this.peelOut.g); this.peelOut = null; } const b = this.introB || this.boss; if (b) b.root.visible = true; }
  dropPeel(i) { const P = this.peels[i]; P.o.parent?.remove(P.o); this.peels.splice(i, 1); }
  // ---- ripening: by points played
  ripen(first) {
    const b = this.boss, n = this.m.score[0] + this.m.score[1], st = n >= ROT_AT ? 2 : n >= RIPE_AT ? 1 : 0;
    if (st === this.stage) return;
    this.stage = st; b.ripe = st; b.refreshD();
    const tint = ["#9ee06a", "#ffffff", "#a8784a"][st];
    const keep = new Set(); b.racketObj?.traverse((o) => keep.add(o));
    b.avatar?.traverse((o) => {
      if (!o.isMesh || !o.visible || keep.has(o) || o.userData.outline || !o.material?.color) return;
      if (!o.userData.c0) { o.material = o.material.clone(); o.userData.c0 = o.material.color.clone(); }
      o.material.color.copy(o.userData.c0).multiply(new THREE.Color(tint));
    });
    if (first) return;
    const at = b.pos.clone().setY(1.5);
    this.m.fx.emit(at, st === 2 ? "#6a4a20" : "#ffd83a", 80, 6, 0.8, 2, 2); this.m.fx.shake(st === 2 ? 0.8 : 0.4);
    this.m.ui?.popGlowC?.(st === 2 ? "ROTTEN RAGE!" : "THE BANANA RIPENS", st === 2 ? "#c8a060" : "#ffd83a");
    if (st === 2 && this.m.local && this.m.local.team !== b.team) this.flies(true);
  }
  flies(on) {
    let el = document.querySelector(".bflies");
    if (!on) { el?.remove(); return; }
    if (el) return;
    el = document.createElement("div"); el.className = "bflies";
    for (let i = 0; i < 14; i++) { const f = document.createElement("i"); const e = Math.random() < 0.5 ? Math.random() * 12 : 88 + Math.random() * 12; f.style.cssText = `--x:${e.toFixed(1)}%;--y:${Math.random() * 100}%;--d:${(1.5 + Math.random() * 2).toFixed(2)}s;--l:${(Math.random() * -3).toFixed(2)}s`; el.append(f); }
    document.getElementById("ui")?.append(el);
  }
  // ---- monkeys (positions are cosmetic on clients; only the host / offline game dives for shots)
  moveMonkeys(dt) {
    const L = this.m.landing, sh = this.m.shuttle, s = this.boss.side;
    for (const k of this.monkeys) {
      k.t += dt; k.dive = Math.max(0, k.dive - dt);
      // run for a shot coming down on his side, else wander
      const chase = sh.flying && L && L.id === sh.hitId && L.x * s > 0 && sh.lastTeam !== this.boss.team && this.monkeys.indexOf(k) === this.nearest(L);
      const gx = chase ? L.x : k.gx, gz = chase ? L.z : k.gz, dx = gx - k.x, dz = gz - k.z, d = Math.hypot(dx, dz), sp = chase ? 7.5 : 2.2;
      if (d > 0.1) { const st = Math.min(d, sp * dt); k.x += dx / d * st; k.z += dz / d * st; k.o.rotation.y = Math.atan2(dx, dz); }
      else if (!chase && Math.random() < dt * 0.6) this.goal(k);
      k.x = s * THREE.MathUtils.clamp(k.x * s, 0.8, COURT.halfL + 1); k.z = THREE.MathUtils.clamp(k.z, -COURT.halfW - 0.5, COURT.halfW + 0.5);
      const hop = Math.abs(Math.sin(k.t * (chase ? 14 : 7))) * (chase ? 0.25 : 0.1) + (k.dive > 0 ? Math.sin(k.dive / 0.4 * Math.PI) * 0.6 : 0);
      k.o.position.set(k.x, hop, k.z);
      for (const a of [-1, 1]) { const arm = k.o.getObjectByName("arm" + a); if (arm) arm.rotation.z = a * (k.dive > 0 ? 2.6 : 0.5 + Math.sin(k.t * 7) * 0.3); }
    }
  }
  nearest(L) { let bi = 0, bd = 1e9; this.monkeys.forEach((k, i) => { const d = Math.hypot(k.x - L.x, k.z - L.z); if (d < bd) { bd = d; bi = i; } }); return bi; }
  // a monkey dives for a shot about to land on his side (host / offline): returns true when it hit the shuttle back
  save() {
    this.setup();
    const m = this.m, sh = m.shuttle, b = this.boss;
    if (!b || m.state !== "rally" || !sh.flying || sh.netted || (m.net && !m.opts.isHost)) return false;
    if (!(sh.p[1] < 1.2 && sh.v[1] < 0) || sh.lastTeam === b.team || sh.p[0] * b.side <= 0.3) return false;
    for (const k of this.monkeys) {
      if (m.time < k.at || Math.hypot(k.x - sh.p[0], k.z - sh.p[2]) > MONKEY_R) continue;
      k.at = m.time + MONKEY_CD; k.dive = 0.4;
      m.prevShuttle.set(...sh.p);
      const pw = b.swing.power; b.swing.power = 0.4;
      const aim = [-b.side * (3 + Math.random() * (COURT.halfL - 4)), (Math.random() * 2 - 1) * (COURT.halfW - 1.2)];
      const hit = m.computeShot(b, aim, false, 0.35); b.swing.power = pw;
      hit.base = sh.hitId; hit.mk = 1;
      m.applyHit(hit);
      m.net?.send({ k: "hit", ...hit, rt: Math.round(m.net.rtt * 1000) / 1000 });
      return true;
    }
    return false;
  }
  onMonkeyHit(h) {
    this.setup();
    if (!h.mk || !this.boss) return;
    const k = this.monkeys[this.nearest({ x: h.p[0], z: h.p[2] })]; if (k) { k.dive = 0.4; k.x = h.p[0]; k.z = h.p[2]; }
    this.m.fx.emit(new THREE.Vector3(h.p[0], 0.6, h.p[2]), "#7a4a24", 24, 4, 0.4, 0.5, 0);
    if (this.m.local && this.m.local.team !== this.boss.team) this.m.ui?.popGlowC?.("MONKEY SAVE!", "#ffd83a");
  }
  clearPoint() { this.slides.clear(); }   // (peels stay on the floor across points until they rot)
  clearAll() { for (let i = this.peels.length - 1; i >= 0; i--) this.dropPeel(i); this.pending.length = 0; this.slides.clear(); }
  dispose() { this.splitOff(); this.introDone(); this.clearAll(); for (const k of this.monkeys) k.o.parent?.remove(k.o); this.monkeys = []; this.flies(false); }
}
