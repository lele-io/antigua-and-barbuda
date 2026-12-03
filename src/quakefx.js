// Whitebeard's air crack (Gura Gura no Mi, owner's Marineford refs): where the armed shot is hit, the air itself cracks
// like glass: jagged white-blue fracture lines shoot out from the contact point, a broken ring, a flash, and a pale
// shockwave dome. Billboards facing the camera, drawn on canvas textures (no assets). match.js freezes the game while
// it spreads (QUAKE_STOP).
import * as THREE from "three";

const texCache = [];
// one fracture pattern: rays from the centre that zig-zag and fork, plus two broken rings linking them
function crackTex(seed) {
  if (texCache[seed]) return texCache[seed];
  let s = seed * 9301 + 49297; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const N = 1024, c = document.createElement("canvas"); c.width = c.height = N;
  const g = c.getContext("2d"), C = N / 2;
  g.lineCap = "round"; g.lineJoin = "round";
  const rays = [];
  const stroke = (pts, w) => {
    for (const [lw, col, blur] of [[w * 3, "rgba(120,190,255,0.18)", 14], [w * 1.2, "rgba(200,235,255,0.6)", 4], [w * 0.55, "#ffffff", 0]]) {
      g.shadowColor = "#8fd0ff"; g.shadowBlur = blur; g.strokeStyle = col; g.lineWidth = lw;
      g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const p of pts) g.lineTo(p[0], p[1]); g.stroke();
    }
  };
  const ray = (x, y, a, len, w, depth) => {
    const pts = [[x, y]];
    let d = 0;
    while (d < len) {
      const step = 14 + rnd() * 30; d += step; a += (rnd() - 0.5) * 0.7;
      x += Math.cos(a) * step; y += Math.sin(a) * step; pts.push([x, y]);
      if (depth < 2 && rnd() < 0.12) ray(x, y, a + (rnd() < 0.5 ? -1 : 1) * (0.4 + rnd() * 0.6), (len - d) * (0.4 + rnd() * 0.4), w * 0.6, depth + 1);
    }
    stroke(pts, w);
    return pts;
  };
  const R = 16 + Math.floor(rnd() * 6);
  for (let i = 0; i < R; i++) { const a = (i / R) * Math.PI * 2 + (rnd() - 0.5) * 0.3; rays.push({ a, pts: ray(C, C, a, C * (0.6 + rnd() * 0.38), 2.2, 0) }); }
  // broken rings: connect neighbouring rays at a radius, with gaps
  for (const rr of [0.18, 0.4, 0.62]) {
    for (let i = 0; i < R; i++) {
      if (rnd() < 0.35) continue;
      const p1 = rays[i].pts, p2 = rays[(i + 1) % R].pts;
      const q1 = p1[Math.min(p1.length - 1, Math.floor(p1.length * rr))], q2 = p2[Math.min(p2.length - 1, Math.floor(p2.length * rr))];
      const mx = (q1[0] + q2[0]) / 2 + (rnd() - 0.5) * 30, my = (q1[1] + q2[1]) / 2 + (rnd() - 0.5) * 30;
      stroke([q1, [mx, my], q2], 1.4);
    }
  }
  // hot core
  const gr = g.createRadialGradient(C, C, 0, C, C, 90); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.4, "rgba(190,230,255,0.7)"); gr.addColorStop(1, "rgba(150,210,255,0)");
  g.shadowBlur = 0; g.fillStyle = gr; g.beginPath(); g.arc(C, C, 90, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (texCache[seed] = t);
}
export function crackDataURL(seed = 1) { return crackTex(seed).image.toDataURL(); }

// returns { update(dt, camera) -> false when finished }. `life` = how long the crack spreads (the freeze), then 0.6 s fade.
export function airCrack(scene, at, life = 1) {
  const grp = new THREE.Group(); grp.position.copy(at); scene.add(grp);
  const mk = (seed, op) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: crackTex(seed), transparent: true, opacity: op, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
    m.renderOrder = 50; grp.add(m); return m;
  };
  const a = mk(1, 0.75), b = mk(2, 0.35);
  b.rotation.z = 0.6;
  // pale shockwave dome
  const wave = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshBasicMaterial({ color: "#dff2ff", transparent: true, opacity: 0.35, side: THREE.BackSide,
    depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  grp.add(wave);
  let t = 0;
  return {
    update(dt, camera) {
      t += dt;
      grp.quaternion.copy(camera.quaternion);
      const k = Math.min(1, t / life), ease = 1 - Math.pow(1 - k, 3);   // cracks race out fast, then creep
      a.scale.setScalar(1 + ease * 15); b.scale.setScalar(1 + ease * 24);
      b.rotation.z = 0.6 + t * 0.05;
      wave.scale.setScalar(0.5 + ease * 9); wave.material.opacity = 0.35 * (1 - k);
      const fade = t > life ? Math.max(0, 1 - (t - life) / 0.6) : 1;
      a.material.opacity = 0.75 * fade; b.material.opacity = 0.35 * fade;
      if (t > life + 0.6) { scene.remove(grp); for (const m of [a, b, wave]) { m.geometry.dispose(); m.material.dispose(); } return false; }
      return true;
    },
  };
}
