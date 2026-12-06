// Perona's ghosts (technique "hollow": Horo Horo no Mi). Visual only, every client builds them:
//   - Negative Hollow: one big ghost flies from Perona through each player on the other team (`launch`)
//   - Ghost Princess (her awakening): three Mini Hollows circle her; when one returns a shot for her (match.ghostSave,
//     host / offline; the hit carries `gh`), a ghost darts to the shuttle (`dart`) and flies back
import * as THREE from "three";
import { bossModelClone, hasBossModel } from "./bossmodel.js";

const PINK = "#ff9ad5";
let tex = null;
// a cute round ghost: soft body, wavy tail, two dark eyes and a tongue (canvas sprite)
function ghostTex() {
  if (tex) return tex;
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "rgba(255,255,255,0.95)"; g.strokeStyle = "rgba(255,120,200,0.9)"; g.lineWidth = 5;
  g.beginPath(); g.arc(64, 54, 38, Math.PI, 0);
  g.lineTo(102, 92);
  for (let i = 0; i < 4; i++) g.quadraticCurveTo(97 - i * 19, 118 - (i % 2) * 14, 88 - i * 19, 96);
  g.lineTo(26, 92); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = "#2a1630";
  g.beginPath(); g.ellipse(50, 56, 5, 8, 0, 0, Math.PI * 2); g.ellipse(78, 56, 5, 8, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#ff6aa8"; g.beginPath(); g.ellipse(64, 74, 7, 5, 0, 0, Math.PI); g.fill();
  g.fillStyle = "rgba(255,150,200,0.6)"; g.beginPath(); g.arc(40, 68, 6, 0, 7); g.arc(88, 68, 6, 0, 7); g.fill();
  tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
// Perona's own ghost (model "perona_ghost": her game model's ghost head + a tail, uploaded on dev.html → Boss models); the
// canvas sprite is the fallback. Both expose .material (opacity) so the code below treats them alike.
function sprite(size) {
  const m = bossModelClone("perona_ghost");
  if (m) {
    const inner = m.children[0]; inner.position.set(0, 0, 0); inner.scale.setScalar(1);   // undo prepare(): keep the file's size / pivot
    const g = new THREE.Group(); g.add(m); g.scale.setScalar(size * 1.2); g.userData.model = true;
    const mats = []; m.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; mats.push(o.material); } });
    g.material = { set opacity(v) { for (const x of mats) x.opacity = v; }, get opacity() { return mats[0]?.opacity ?? 1; }, rotation: 0, dispose() { for (const x of mats) x.dispose(); } };
    return g;
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ghostTex(), transparent: true, depthWrite: false, opacity: 0.9, fog: false }));
  s.scale.setScalar(size);
  return s;
}
// models turn their face (+Z) to the camera; sprites do that by themselves
const face = (o, cam) => { if (o.userData.model && cam) o.lookAt(cam.position); };

export class Hollows {
  constructor(match) { this.m = match; this.minis = new Map(); this.fliers = []; }
  // big ghost from p to every foe; it passes straight through them
  launch(p) {
    for (const q of this.m.players) if (q.team !== p.team) {
      const s = sprite(1.1); this.m.scene.add(s);
      this.fliers.push({ s, from: p.pos.clone().setY(1.6), to: q, t: 0, dur: 0.55, big: true });
    }
  }
  // a Mini Hollow darts from its owner to `at` (the shuttle it returns) and back
  dart(p, at) {
    const set = this.minis.get(p);
    const g = set?.[Math.floor(Math.random() * set.length)];
    if (g) { g.dart = { at: at.clone(), t: 0 }; }
    else { const s = sprite(0.55); this.m.scene.add(s); s.position.copy(at); this.fliers.push({ s, from: at.clone(), to: null, t: 0, dur: 0.5 }); }
    this.m.fx.emit(at, PINK, 26, 3, 0.5, 0.5, 0);
  }
  tick(dt) {
    const m = this.m;
    for (const p of m.players) {
      const on = p.skill === "hollow" && (p.kind === "remote" ? (p.remoteBuffs || []).includes("awaken") : p.buffs.awaken > 0);
      let set = this.minis.get(p);
      if (on && !set) {
        set = [0, 1, 2].map((i) => { const s = sprite(0.55); m.scene.add(s); s.position.copy(p.pos); return { s, a: (i / 3) * Math.PI * 2, dart: null }; });
        this.minis.set(p, set);
      } else if (!on && set) { for (const g of set) this.drop(g.s); this.minis.delete(p); set = null; }
      if (!set) continue;
      for (const [i, g] of set.entries()) {
        // her ghost model loads per match (bossmodel needForMatch): a mini still drawn as the sprite swaps once it is in
        if (!g.s.userData.model && hasBossModel("perona_ghost")) { const n = sprite(0.55); n.position.copy(g.s.position); this.drop(g.s); m.scene.add(n); g.s = n; }
        g.a += dt * 1.6;
        const home = p.pos.clone().add(new THREE.Vector3(Math.cos(g.a) * 1.1, 1.7 + Math.sin(m.time * 3 + i * 2) * 0.25, Math.sin(g.a) * 1.1));
        if (g.dart) {
          g.dart.t += dt;
          const k = g.dart.t / 0.22;
          if (k < 1) g.s.position.lerp(g.dart.at, Math.min(1, k * 1.4));
          else { g.s.position.lerp(home, Math.min(1, dt * 6)); if (g.dart.t > 0.9) g.dart = null; }
        } else g.s.position.lerp(home, Math.min(1, dt * 8));
        g.s.material.rotation = Math.sin(m.time * 4 + i) * 0.2; face(g.s, m.camera);
      }
    }
    for (const f of this.fliers) {
      f.t += dt; const k = Math.min(1, f.t / f.dur);
      if (f.to) {
        const end = f.to.pos.clone().setY(1);
        const dir = end.clone().sub(f.from);
        f.s.position.copy(f.from).addScaledVector(dir, k * 1.35).setY(f.from.y + (end.y - f.from.y) * k + Math.sin(k * Math.PI) * 0.6);
        if (!f.hit && k >= 0.74) { f.hit = true; m.fx.emit(end, PINK, 40, 4, 0.6, 1, 2); }
      }
      f.s.material.opacity = 0.9 * (1 - Math.max(0, (k - 0.8) / 0.2)); face(f.s, m.camera);
    }
    this.fliers = this.fliers.filter((f) => { if (f.t < f.dur) return true; this.drop(f.s); return false; });
  }
  drop(s) { this.m.scene.remove(s); s.material.dispose(); }
  dispose() { for (const set of this.minis.values()) for (const g of set) this.drop(g.s); for (const f of this.fliers) this.drop(f.s); this.minis.clear(); this.fliers = []; }
}
