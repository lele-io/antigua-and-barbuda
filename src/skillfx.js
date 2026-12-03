// Skill visuals: Overclock afterimages (a trail of solid-color copies of the player, frozen mid-pose, cycling through acid
// green / yellow / magenta / cyan) and Ironclad's chrome armor + red visor.
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { toonRamp } from "./assets.js";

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
