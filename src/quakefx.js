// Whitebeard's air crack (Gura Gura no Mi, owner's Marineford refs): where the armed shot is hit, the air itself cracks
// like glass: jagged white fracture lines shoot out from the contact point with broken rings between them. Owner's refs: a
// FLAT 2D crack hanging in the air (no 3D dome, no glow halo): one crisp plane, turned to the camera once when it appears
// and then fixed in the world. Drawn on a canvas texture (no assets). match.js slows the game while it spreads (QUAKE_STOP).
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
    for (const [lw, col] of [[w * 1.8, "rgba(20,40,70,0.9)"], [w, "#ffffff"]]) {   // flat: dark edge + white line, no blur
      g.strokeStyle = col; g.lineWidth = lw;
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
  for (let i = 0; i < R; i++) { const a = (i / R) * Math.PI * 2 + (rnd() - 0.5) * 0.3; rays.push({ a, pts: ray(C, C, a, C * (0.6 + rnd() * 0.38), 6, 0) }); }
  // broken rings: connect neighbouring rays at a radius, with gaps
  for (const rr of [0.18, 0.4, 0.62]) {
    for (let i = 0; i < R; i++) {
      if (rnd() < 0.35) continue;
      const p1 = rays[i].pts, p2 = rays[(i + 1) % R].pts;
      const q1 = p1[Math.min(p1.length - 1, Math.floor(p1.length * rr))], q2 = p2[Math.min(p2.length - 1, Math.floor(p2.length * rr))];
      const mx = (q1[0] + q2[0]) / 2 + (rnd() - 0.5) * 30, my = (q1[1] + q2[1]) / 2 + (rnd() - 0.5) * 30;
      stroke([q1, [mx, my], q2], 3.5);
    }
  }
  // shattered core: a small white star of shards where it was hit
  g.fillStyle = "#ffffff"; g.strokeStyle = "rgba(20,40,70,0.85)"; g.lineWidth = 3; g.beginPath();
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, r = i % 2 ? 14 : 34 + rnd() * 16; g.lineTo(C + Math.cos(a) * r, C + Math.sin(a) * r); }
  g.closePath(); g.fill(); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (texCache[seed] = t);
}
export function crackDataURL(seed = 1) { return crackTex(seed).image.toDataURL(); }

// returns { update(dt, camera) -> false when finished }. `life` = how long the crack spreads (the freeze), then 0.6 s fade.
export function airCrack(scene, at, life = 1) {
  const grp = new THREE.Group(); grp.position.copy(at); scene.add(grp);
  const a = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: crackTex(1), transparent: true, depthWrite: false, depthTest: false,
    side: THREE.DoubleSide, toneMapped: false, fog: false }));
  a.renderOrder = 50; grp.add(a);
  let t = 0, placed = false;
  return {
    update(dt, camera) {
      t += dt;
      if (!placed) { placed = true; grp.quaternion.copy(camera.quaternion); }   // faces the camera once, then stays put: a flat crack in the air
      const k = Math.min(1, t / life), ease = 1 - Math.pow(1 - k, 3);   // cracks race out fast, then creep
      a.scale.setScalar(1 + ease * 14);
      a.material.opacity = t > life ? Math.max(0, 1 - (t - life) / 0.6) : 1;
      if (t > life + 0.6) { scene.remove(grp); a.geometry.dispose(); a.material.dispose(); return false; }
      return true;
    },
  };
}
