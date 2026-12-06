// Perona's ghosts (technique "hollow": Horo Horo no Mi). Visual only, every client builds them:
//   - Negative Hollow: one big ghost flies from Perona through each player on the other team (`launch`)
//   - Ghost Princess (her awakening): three Mini Hollows circle her; when one returns a shot for her (match.ghostSave,
//     host / offline; the hit carries `gh`), a ghost darts to the shuttle (`dart`) and flies back
import * as THREE from "three";
import { bossModelClone, hasBossModel } from "./bossmodel.js";
import { toonRamp } from "./assets.js";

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
// The ghosts as in the anime (owner's refs): see-through white, a round head with black eyes and a red grin, and
//   - Negative Hollow (big): a long tapering body that sweeps back and curls, two long ear-like arms, a pink tongue hanging out
//   - Mini Hollow: the same head with four little tentacle legs
// Built in code (tapered tubes along curves). The head is Perona's own ghost head when model "perona_ghost" is loaded (dev.html →
// Boss models), else a sphere with a painted face. Every material is translucent (depthWrite off). `.material.opacity` scales all.
const WHITE = "#f6f3ff";
function ghostMat(color = WHITE, emissive = "#c9bcff") {
  return new THREE.MeshToonMaterial({ color, emissive, emissiveIntensity: 0.3, gradientMap: toonRamp(), transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
}
// a tube along points whose radius tapers from r0 to r1 (rounded off at the tip)
function taperTube(pts, r0, r1, seg = 36, rad = 12) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, seg, 1, rad, false);
  const pos = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const u = i / seg; curve.getPointAt(u, c);
    const r = (r0 + (r1 - r0) * Math.pow(u, 0.85)) * (u > 0.9 ? Math.sqrt(Math.max(0.04, 1 - (u - 0.9) / 0.1)) : 1);
    for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c); pos.setXYZ(k, v.x, v.y, v.z); }
  }
  g.computeVertexNormals();
  return g;
}
const faceTex = {};
// equirectangular face for a sphere (SphereGeometry puts u = 0.25 at +Z, the front)
function paintedFace(mini) {
  if (faceTex[mini]) return faceTex[mini];
  const c = document.createElement("canvas"); c.width = 512; c.height = 256;
  const g = c.getContext("2d"), cx = 128, cy = 128;
  g.fillStyle = WHITE; g.fillRect(0, 0, 512, 256);
  g.fillStyle = "#141014";
  for (const s of [-1, 1]) { g.beginPath(); g.ellipse(cx + s * 26, cy - 14, 11, 13, 0, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = "#b3243a"; g.beginPath(); g.ellipse(cx, cy + 14, mini ? 34 : 44, mini ? 14 : 20, 0, 0, Math.PI); g.fill();   // red grin
  g.fillStyle = "#5a0e1c"; g.beginPath(); g.ellipse(cx, cy + 16, mini ? 26 : 34, mini ? 8 : 12, 0, 0, Math.PI); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (faceTex[mini] = t);
}
function ghostHead(mats, mini) {
  const m = bossModelClone("perona_ghost");
  if (m) {
    const inner = m.children[0]; inner.position.set(0, 0, 0); inner.scale.setScalar(1);   // undo prepare(): the file's head is r 0.25 at the origin
    m.traverse((o) => { if (o.isMesh) { if (/tail/i.test(o.name) || /tail/i.test(o.material?.name || "")) { o.visible = false; return; } o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.6; o.material.depthWrite = false; mats.push(o.material); } });
    m.scale.setScalar(4);   // head radius 1
    return { obj: m, model: true };
  }
  const mat = ghostMat(); mat.map = paintedFace(mini); mat.emissiveMap = paintedFace(mini); mats.push(mat);
  return { obj: new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), mat), model: false };
}
// size ≈ overall height in metres
function sprite(size, mini = size < 0.8) {
  const g = new THREE.Group(), body = new THREE.Group(), mats = [];
  const head = ghostHead(mats, mini);
  body.add(head.obj);
  const add = (geo, mat = ghostMat()) => { mats.push(mat); const m = new THREE.Mesh(geo, mat); body.add(m); return m; };
  if (mini) {
    for (let i = 0; i < 4; i++) {   // four little tentacle legs
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4, x = Math.cos(a), z = Math.sin(a);
      add(taperTube([[0.35 * x, -0.7, 0.35 * z], [0.55 * x, -1.15, 0.55 * z], [0.45 * x, -1.5, 0.45 * z], [0.6 * x, -1.7, 0.6 * z]], 0.16, 0.06, 16, 8));
    }
    body.scale.setScalar(1 / 2.7);
  } else {
    // long body sweeping back from under the head and curling up at the end
    add(taperTube([[0, -0.55, -0.2], [0, -1.25, -1.1], [0.25, -1.45, -2.3], [0.6, -0.9, -3.3], [0.5, 0.1, -3.6], [0.15, 0.6, -3.1]], 0.78, 0.05, 48, 14));
    for (const s of [-1, 1]) add(taperTube([[0.65 * s, -0.25, -0.35], [1.25 * s, 0.35, -0.7], [1.45 * s, 1.35, -0.95], [1.3 * s, 2.1, -0.9]], 0.3, 0.13, 20, 10));   // the two long arms
    if (!head.model) {   // pink tongue hanging out of the grin
      const tg = add(new THREE.SphereGeometry(1, 16, 12), ghostMat("#f27c9c", "#ff9ab8"));
      tg.scale.set(0.3, 0.55, 0.12); tg.position.set(0, -0.72, 0.86); tg.rotation.x = 0.35;
    }
    body.scale.setScalar(1 / 4.2);
  }
  g.add(body); g.scale.setScalar(size); g.userData.model = true; g.userData.headModel = head.model; g.userData.body = body; g.userData.mini = mini;
  g.renderOrder = 5;
  g.material = { set opacity(v) { for (const x of mats) x.opacity = v * 0.68; }, get opacity() { return (mats[0]?.opacity ?? 0.6) / 0.68; }, rotation: 0, dispose() { for (const x of mats) x.dispose(); } };
  return g;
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
        if (!g.s.userData.headModel && hasBossModel("perona_ghost")) { const n = sprite(0.55); n.position.copy(g.s.position); this.drop(g.s); m.scene.add(n); g.s = n; }
        g.a += dt * 1.6;
        const home = p.pos.clone().add(new THREE.Vector3(Math.cos(g.a) * 1.1, 1.7 + Math.sin(m.time * 3 + i * 2) * 0.25, Math.sin(g.a) * 1.1));
        if (g.dart) {
          g.dart.t += dt;
          const k = g.dart.t / 0.22;
          if (k < 1) g.s.position.lerp(g.dart.at, Math.min(1, k * 1.4));
          else { g.s.position.lerp(home, Math.min(1, dt * 6)); if (g.dart.t > 0.9) g.dart = null; }
        } else g.s.position.lerp(home, Math.min(1, dt * 8));
        face(g.s, m.camera); const bd = g.s.userData.body; if (bd) { bd.rotation.z = Math.sin(m.time * 4 + i) * 0.2; bd.position.y = Math.sin(m.time * 7 + i) * 0.03; }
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
      f.s.material.opacity = 0.9 * (1 - Math.max(0, (k - 0.8) / 0.2));
      if (f.to) { if (f.prev) { const d = f.s.position.clone().sub(f.prev); if (d.lengthSq() > 1e-6) f.s.lookAt(f.s.position.clone().add(d)); } f.prev = f.s.position.clone(); }   // head first, body trailing
      else face(f.s, m.camera);
      const bd = f.s.userData.body; if (bd) bd.rotation.z = Math.sin(m.time * 6) * 0.12;
    }
    this.fliers = this.fliers.filter((f) => { if (f.t < f.dur) return true; this.drop(f.s); return false; });
  }
  drop(s) { this.m.scene.remove(s); s.material.dispose(); s.traverse?.((o) => { if (o.isMesh && o.geometry?.type === "TubeGeometry") o.geometry.dispose(); }); }
  dispose() { for (const set of this.minis.values()) for (const g of set) this.drop(g.s); for (const f of this.fliers) this.drop(f.s); this.minis.clear(); this.fliers = []; }
}
