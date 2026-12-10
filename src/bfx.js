// Blox Fruits-style VFX (owner: "take big inspiration from the recent fruits" — Kitsune / Gas / Dragon / Tiger — and the Race V4
// awakening look). Recent fruits stack thick, layered energy: a white-hot core, a saturated mid tone and a dark under-tone puff
// (blue-black for Kitsune, violet for Gas), crescent slash arcs, glowing ground rings, expanding shockwave shells, 4-point star
// glints and full-screen color flashes. Race V4: the body flashes white, keeps a glowing outline, light ribbons spiral around it,
// a glow ring sits under the feet and the screen edge pulses in the race color.
// Everything here is additive / short-lived (pooled by SkillVFX.items) and gated by upd("vfx") at the call sites.
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { GLOW_K } from "./fx.js";

const cache = {};
function tex(key, size, draw) {
  if (cache[key]) return cache[key];
  const c = document.createElement("canvas"); c.width = c.height = size;
  draw(c.getContext("2d"), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (cache[key] = t);
}
// a lumpy energy puff (several overlapping soft blobs, like Kitsune's foxfire clouds)
const puffTex = () => tex("puff", 128, (x, w) => {
  for (let i = 0; i < 9; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * w * 0.16, cx = w / 2 + Math.cos(a) * r, cy = w / 2 + Math.sin(a) * r, R = w * (0.2 + Math.random() * 0.16);
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, R); g.addColorStop(0, "rgba(255,255,255,.75)"); g.addColorStop(0.55, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, w, w);
  }
});
// 4-point star glint
const starTex = () => tex("star", 128, (x, w) => {
  const c = w / 2; x.translate(c, c);
  const g = x.createRadialGradient(0, 0, 0, 0, 0, c * 0.35); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(-c, -c, w, w);
  x.fillStyle = "#fff";
  for (const r of [0, Math.PI / 2]) { x.save(); x.rotate(r); x.beginPath(); x.moveTo(-c, 0); x.quadraticCurveTo(0, -3, c, 0); x.quadraticCurveTo(0, 3, -c, 0); x.fill(); x.restore(); }
});
// soft ring (ground glow / shockwave)
const ringTex = () => tex("ring", 256, (x, w) => {
  const c = w / 2, g = x.createRadialGradient(c, c, c * 0.62, c, c, c);
  g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.55, "rgba(255,255,255,1)"); g.addColorStop(0.7, "rgba(255,255,255,.5)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, w, w);
  const g2 = x.createRadialGradient(c, c, 0, c, c, c * 0.65); g2.addColorStop(0, "rgba(255,255,255,.18)"); g2.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g2; x.fillRect(0, 0, w, w);
});
// crescent slash (bright edge fading back)
const slashTex = () => tex("slash", 256, (x, w) => {
  const c = w / 2;
  for (let i = 0; i < 14; i++) {
    x.beginPath(); x.arc(c, c * 1.35, c * (1.05 - i * 0.018), Math.PI * 1.12, Math.PI * 1.88);
    x.strokeStyle = `rgba(255,255,255,${(1 - i / 14) ** 2})`; x.lineWidth = 4; x.stroke();
  }
});
// scrolling energy for shells / ribbons
const streakTex = () => tex("streak", 128, (x, w) => {
  x.fillStyle = "#000"; x.fillRect(0, 0, w, w);
  for (let i = 0; i < 40; i++) { const y = Math.random() * w, L = 10 + Math.random() * 50; const g = x.createLinearGradient(0, y, L * 2, y); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,.9)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(Math.random() * w, y, L * 2, 2 + Math.random() * 3); }
});

const darkC = (c) => { const k = new THREE.Color(c); return k.r * 0.3 + k.g * 0.59 + k.b * 0.11 < 0.12; };
const mat = (color, map, extra = {}) => new THREE.MeshBasicMaterial({ color, map, transparent: true, depthWrite: false, blending: darkC(color) ? THREE.NormalBlending : THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false, ...extra });
const spr = (color, map, extra = {}) => new THREE.Sprite(new THREE.SpriteMaterial({ color, map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false, ...extra }));
const ease = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
// darker / richer shade for the under-tone layer
const deep = (c) => { const k = new THREE.Color(c), hsl = {}; k.getHSL(hsl); return k.setHSL(hsl.h, Math.min(1, hsl.s * 1.1), Math.max(0.12, hsl.l * 0.45)); };

export class BFX {
  constructor(vfx) { this.v = vfx; this.scene = vfx.scene; this.fx = vfx.fx; }
  add(o, life, upd) { return this.v.add(o, life, upd); }

  // layered energy burst: dark under-tone puffs, saturated mid, white-hot core, glints + streak particles
  burst(at, color, size = 2, life = 0.7) {
    const g = new THREE.Group(); g.position.copy(at);
    const layers = [];
    const put = (c, n, sc, op, blend) => {
      for (let i = 0; i < n; i++) {
        const s = spr(c, puffTex(), blend ? { blending: THREE.NormalBlending } : {}); s.material.rotation = Math.random() * 6;
        const d = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 - 0.2, Math.random() - 0.5).normalize().multiplyScalar(size * (0.15 + Math.random() * 0.35));
        g.add(s); layers.push({ s, d, sc: sc * (0.7 + Math.random() * 0.6), op, spin: (Math.random() - 0.5) * 3 });
      }
    };
    put(deep(color), 6, size * 1.2, 0.55, true);
    put(color, 8, size, 0.9);
    put("#ffffff", 4, size * 0.55, 1);
    this.glints(at, color, 5, size * 1.2, life * 0.8);
    this.fx.emit(at, color, Math.round(30 * size), 6 * size, life, 1, 2);
    return this.add(g, life, (k, t, dt) => {
      for (const L of layers) {
        const e = ease(k * 1.6);
        L.s.position.copy(L.d).multiplyScalar(0.4 + e * 1.6); L.s.scale.setScalar(L.sc * (0.4 + e * 0.9));
        L.s.material.opacity = L.op * (1 - k) ** 1.4; L.s.material.rotation += L.spin * dt;
      }
    });
  }
  // a few 4-point star glints that pop and shrink
  glints(at, color, n = 4, spread = 1.5, life = 0.5) {
    for (let i = 0; i < n; i++) {
      const s = spr(i % 2 ? "#ffffff" : color, starTex());
      const p = at.clone().add(new THREE.Vector3((Math.random() - 0.5) * spread, (Math.random() - 0.3) * spread, (Math.random() - 0.5) * spread));
      s.position.copy(p); const sc = 0.5 + Math.random() * 0.8, delay = Math.random() * 0.3;
      this.add(s, life + delay, (k, t) => { const u = Math.max(0, (t - delay) / life); s.scale.setScalar(sc * Math.sin(Math.min(1, u) * Math.PI)); s.material.rotation = u * 1.5; });
    }
  }
  // flat glowing ring on the floor that expands (r0 -> r1)
  groundRing(at, color, r1 = 4, life = 0.6, r0 = 0.3) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat(color, ringTex()));
    m.rotation.x = -Math.PI / 2; m.position.copy(at).setY(Math.max(0.05, at.y)); m.renderOrder = 2;
    return this.add(m, life, (k) => { m.scale.setScalar(r0 + (r1 - r0) * ease(k)); m.material.opacity = 1 - k * k; });
  }
  // expanding shockwave shell (sphere with scrolling streaks)
  shell(at, color, R = 4, life = 0.5) {
    const t = streakTex().clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; t.userData.own = true;
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16), mat(color, t, { opacity: 0.6 }));
    m.position.copy(at);
    return this.add(m, life, (k, tt) => { m.scale.setScalar(0.2 + R * ease(k)); m.material.opacity = 0.6 * (1 - k); t.offset.x = tt * 2; });
  }
  // crescent slash arc facing `dir` (world), tilted by `roll`
  crescent(at, dir, color, size = 3, life = 0.35, roll = 0) {
    const g = new THREE.Group(); g.position.copy(at);
    const a = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat(color, slashTex()));
    const b = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat("#ffffff", slashTex())); b.scale.setScalar(0.85); b.position.z = 0.01;
    g.add(a, b); g.lookAt(at.clone().add(new THREE.Vector3(dir.x, 0, dir.z))); g.rotateY(Math.PI / 2); g.rotateZ(roll);
    return this.add(g, life, (k) => { g.scale.setScalar(size * (0.6 + 0.6 * ease(k * 1.5))); a.material.opacity = 1 - k; b.material.opacity = (1 - k) ** 2; });
  }
  // full-screen color flash (DOM, on the HUD root)
  flash(color, life = 0.35, peak = 0.55) {
    const el = document.createElement("div"); el.className = "bfx-flash";
    el.style.cssText = `background:${color};--pk:${peak * GLOW_K};animation-duration:${life}s`;   // (GLOW_K: owner wanted less white glow)
    (document.querySelector(".hud") || document.body).append(el); setTimeout(() => el.remove(), life * 1000 + 50);
  }
  // red-black lightning crackling out from a point to `n` random ends (Conqueror's Haki)
  hakiStorm(at, n = 10, R = 9, life = 0.5) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = R * (0.5 + Math.random() * 0.5);
      const end = at.clone().add(new THREE.Vector3(Math.cos(a) * r, (Math.random() - 0.3) * 3, Math.sin(a) * r));
      setTimeout(() => { this.v.bolt(at.clone(), end, i % 3 ? "#ff1f3d" : "#14060a", life); if (i % 2) this.v.bolt(at.clone(), end, "#ff6a7a", life * 0.6); }, i * 25);
    }
  }
  // Race V4 look (persistent while awakened; AwAbil.renderV4 drives it): the body flashes white-hot, then keeps a thin glowing
  // outline shell in the technique color, two light ribbons spiral up around it and a glow ring breathes under the feet.
  v4(p, color) {
    const av = p.avatar; if (!av) return null;
    av.updateWorldMatrix(true, true);
    const shell = cloneSkinned(av), m = mat("#ffffff", null, { opacity: 0.9 });
    shell.traverse((o) => { if (o.isMesh) { if (o.userData.outline) o.visible = false; o.material = m; o.castShadow = false; o.frustumCulled = false; o.renderOrder = 5; } });
    const srcB = [], dstB = {}; av.traverse((o) => { if (o.isBone) srcB.push(o); }); shell.traverse((o) => { if (o.isBone) dstB[o.name] = o; });
    const col = new THREE.Color(color), white = new THREE.Color("#ffffff");
    const g = new THREE.Group(), strands = [];
    for (let s = 0; s < 2; s++) {
      const t = streakTex().clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1); t.needsUpdate = true; t.userData.own = true;
      const pts = []; for (let i = 0; i <= 40; i++) { const u = i / 40, a = u * Math.PI * 4 + s * Math.PI; pts.push(new THREE.Vector3(Math.cos(a) * (0.85 - u * 0.4), u * 2.5, Math.sin(a) * (0.85 - u * 0.4))); }
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.04, 5), mat(s ? "#ffffff" : color, t, { opacity: 0.8 }));
      g.add(tube); strands.push({ tube, t });
    }
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), mat(color, ringTex(), { opacity: 0.7 })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
    this.scene.add(shell, g);
    this.groundRing(p.pos.clone(), color, 5, 0.7); this.shell(p.pos.clone().setY(1.1), "#ffffff", 3, 0.4);
    let t = 0;
    return {
      update: (dt) => {
        t += dt;
        av.matrixWorld.decompose(shell.position, shell.quaternion, shell.scale); shell.scale.multiplyScalar(1.035);
        for (const b of srcB) { const d = dstB[b.name]; if (d) { d.position.copy(b.position); d.quaternion.copy(b.quaternion); d.scale.copy(b.scale); } }
        const w = Math.max(0, 1 - t / 0.4);   // white-hot first, then a pulsing outline
        m.color.copy(col).lerp(white, w); m.opacity = w > 0 ? 0.9 : 0.2 + 0.1 * Math.sin(t * 9);
        const vis = !!p.root.visible && av.visible !== false; shell.visible = g.visible = vis;
        g.position.copy(p.root.position); g.scale.copy(p.root.scale); g.rotation.y = t * 2.4;
        for (const s of strands) { s.t.offset.x = -t * 1.5; s.tube.material.opacity = 0.8 * Math.min(1, t / 0.4); }
        ring.material.opacity = 0.45 + 0.25 * Math.sin(t * 4); ring.rotation.z = -t * 3;
      },
      dispose: () => {
        this.scene.remove(shell, g); m.dispose();
        g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material.map?.userData.own) o.material.map.dispose(); o.material.dispose(); } });
      },
    };
  }
  // a translucent copy of a player (afterimages, illusions, helpers); follows `follow` if given, else stays where it was made
  figure(p, color, life, opacity = 0.5, follow = null) {
    const av = p.avatar; if (!av) return null;
    av.updateWorldMatrix(true, true);
    const g = cloneSkinned(av), m = mat(color, null, { opacity });
    g.traverse((o) => { if (o.isMesh) { if (o.userData.outline) o.visible = false; o.material = m; o.castShadow = false; o.frustumCulled = false; } });
    av.matrixWorld.decompose(g.position, g.quaternion, g.scale); g.userData.shared = true;
    return this.add(g, life, (k, t) => { m.opacity = opacity * Math.min(1, t / 0.15) * Math.min(1, (life - t) / 0.3); if (follow) follow(g, k, t); });
  }
}
