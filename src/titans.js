// The Rumbling (Founding Titan boss, bosses.js `titans`): colossal wall titans march across the boss's half of the court, sideline
// to sideline and on out of the arena, then come round again. They never swing; a shuttle that runs into one is SENT BACK as if the
// boss had hit it (match.titanSave). A joke boss: nearly impossible, but there are gaps between the walkers.
// Look: a custom "wall_titan" model if the owner uploaded one (dev.html → Boss models, same as the bosses), else a skinless
// colossal-style giant built from primitives (exposed muscle, ribbed chest, bony jaw, steam).
import * as THREE from "three";
import { toonRamp, outlineMaterial } from "./assets.js";
import { bossModelClone } from "./bossmodel.js";
import { COURT } from "./shuttle.js";

const H = 11;             // m: titan height (they tower over the 18 m court)
export const TITAN_R = 2.0;   // m: body radius the shuttle bounces off
const SPEED = 1.35;       // m/s walking speed

const toon = (c, e = 0) => new THREE.MeshToonMaterial({ color: c, gradientMap: toonRamp(), emissive: new THREE.Color(e ? c : 0), emissiveIntensity: e || 1 });
function outlined(m) { const o = new THREE.Mesh(m.geometry, outlineMaterial()); o.userData.outline = true; m.add(o); return m; }

// procedural wall titan: unit height 1, feet at y=0, facing +Z; legs / arms swing in update
function buildTitan() {
  const g = new THREE.Group(), muscle = toon("#8e5a50"), sinew = toon("#b8857a"), bone = toon("#e8dcc4"), dark = toon("#4a2a26");
  const add = (geo, mat, x, y, z, parent = g) => { const m = outlined(new THREE.Mesh(geo, mat)); m.position.set(x, y, z); parent.add(m); return m; };
  const torso = add(new THREE.CylinderGeometry(0.16, 0.12, 0.34, 10), muscle, 0, 0.66, 0); torso.scale.z = 0.7;
  for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(0.1, 0.012, 5, 14, Math.PI), sinew, 0, 0.73 - i * 0.045, 0.06).rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(0.12, 0.14, 0.12, 10), dark, 0, 0.47, 0);
  const head = add(new THREE.SphereGeometry(0.085, 12, 10), muscle, 0, 0.9, 0.01); head.scale.set(1, 1.15, 1);
  add(new THREE.BoxGeometry(0.11, 0.035, 0.06), bone, 0, 0.84, 0.06);                         // bare teeth / jaw
  for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.014, 6, 6), toon("#fff2b0", 1.5), s * 0.03, 0.91, 0.08);
  const legs = [], arms = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.07, 0.48, 0); g.add(hip);
    add(new THREE.CylinderGeometry(0.055, 0.045, 0.25, 8), muscle, 0, -0.125, 0, hip);
    add(new THREE.CylinderGeometry(0.042, 0.035, 0.22, 8), sinew, 0, -0.36, 0, hip);
    add(new THREE.BoxGeometry(0.06, 0.03, 0.12), dark, 0, -0.47, 0.03, hip);
    legs.push(hip);
    const sh = new THREE.Group(); sh.position.set(s * 0.18, 0.78, 0); g.add(sh);
    add(new THREE.CylinderGeometry(0.045, 0.035, 0.24, 8), muscle, 0, -0.12, 0, sh);
    add(new THREE.CylinderGeometry(0.035, 0.03, 0.22, 8), sinew, 0, -0.35, 0, sh);
    add(new THREE.SphereGeometry(0.04, 8, 6), dark, 0, -0.47, 0, sh);
    sh.rotation.z = s * 0.12; arms.push(sh);
  }
  g.userData.legs = legs; g.userData.arms = arms;
  return g;
}

function makeWalker(scene) {
  const custom = bossModelClone("wall_titan");
  let obj, legs = [], arms = [];
  if (custom) {
    obj = new THREE.Group(); custom.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(custom), k = H / Math.max(0.01, bb.max.y - bb.min.y);
    custom.scale.multiplyScalar(k); custom.position.y -= bb.min.y * k; obj.add(custom);
  } else {
    obj = buildTitan(); obj.scale.setScalar(H); legs = obj.userData.legs; arms = obj.userData.arms;
  }
  obj.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  scene.add(obj);
  // steam puffs off the shoulders
  const steam = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 8), new THREE.MeshBasicMaterial({ color: "#f2e8e0", transparent: true, opacity: 0.18, depthWrite: false }));
  steam.position.y = H * 0.85; obj.add(steam); steam.scale.divideScalar(obj.scale.x);
  return { obj, legs, arms, steam };
}

// lanes on the boss's half (side = +1: x > 0), staggered so there is always some gap to aim at
export function startRumbling(scene, side, count = 8) {
  const lanes = [0.22, 0.62, 0.42, 0.82, 0.32, 0.72, 0.52, 0.95].map((f) => side * (1.2 + f * (COURT.halfL - 0.4)));
  const W = COURT.arenaZ + 7, walkers = [];
  for (let i = 0; i < count; i++) {
    const w = makeWalker(scene);
    w.x = lanes[i % lanes.length]; w.dir = i % 2 ? -1 : 1; w.z = -W + ((i * 0.37 + 0.15) % 1) * 2 * W; w.ph = i * 1.7; w.stomp = 0;
    walkers.push(w);
  }
  let t = 0;
  return {
    walkers, active: 5,   // walkers beyond `active` are off duty (hidden); the awakening brings all of them
    update(dt, onStomp) {
      t += dt;
      walkers.forEach((w, i) => (w.obj.visible = i < this.active));
      for (const w of walkers) {
        if (!w.obj.visible) continue;
        w.z += w.dir * SPEED * dt;
        if (w.z * w.dir > W) w.z = -w.dir * W;
        const step = Math.sin(t * 1.6 + w.ph);
        w.obj.position.set(w.x, Math.abs(step) * 0.25, w.z);
        w.obj.rotation.y = w.dir > 0 ? 0 : Math.PI;
        w.obj.rotation.z = step * 0.03;
        w.legs.forEach((l, k) => (l.rotation.x = (k ? 1 : -1) * step * 0.45));
        w.arms.forEach((a, k) => (a.rotation.x = (k ? -1 : 1) * step * 0.35));
        w.steam.material.opacity = 0.12 + 0.08 * Math.sin(t * 2 + w.ph);
        const stomp = step > 0.97 || step < -0.97;
        if (stomp && !w.stomp && Math.abs(w.z) < COURT.arenaZ + 3) onStomp?.(w);
        w.stomp = stomp;
      }
    },
    // the titan the shuttle at p ran into (null if none)
    hitBy(p) {
      for (const w of walkers) if (w.obj.visible && p[1] < H * 0.95 && Math.hypot(p[0] - w.x, p[2] - w.z) < TITAN_R) return w;
      return null;
    },
    dispose() { for (const w of walkers) scene.remove(w.obj); },
  };
}
