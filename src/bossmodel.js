// Custom Ironclad model: a .glb the owner uploads on dev.html (relay /bmodel). Preloaded at boot; when it's there, Ironclad's
// avatar is hidden and this model stands in for it (the racket stays on his hand).
//   - rigged with the game's skeleton (bones named like avatar.glb's "Rig": Hips, Spine, Chest, Neck, Head, ArmL/R, ForearmL/R,
//     HandL/R, LegL/R, ShinL/R, FootL/R): it animates, every bone copies Ironclad's pose each frame
//   - anything else: it moves, turns and jumps with him as one piece
// Scaled to the avatar's height (1.62 m, then ×1.3 like the default Ironclad), feet on the floor, facing +Z.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { RELAY_URL } from "./net.js";
import { toonRamp } from "./assets.js";

let model = null;
export async function preloadBossModel() {
  try {
    const r = await fetch(RELAY_URL + "/bmodel?info", { cache: "no-store" });
    if (!r.ok) return;
    const { at } = await r.json();
    const buf = await (await fetch(RELAY_URL + "/bmodel?v=" + at)).arrayBuffer();
    const gltf = await new GLTFLoader().parseAsync(buf, "");
    model = prepare(gltf.scene);
  } catch (e) { console.warn("custom Ironclad model not loaded", e); }
}
export const hasBossModel = () => !!model;

function prepare(scene) {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene), size = box.getSize(new THREE.Vector3());
  const k = size.y > 1e-4 ? 1.62 / size.y : 1;
  const wrap = new THREE.Group(); wrap.name = "CustomBoss";
  scene.scale.multiplyScalar(k);
  const c = box.getCenter(new THREE.Vector3());
  scene.position.set(-c.x * k, -box.min.y * k, -c.z * k);
  wrap.add(scene);
  // toon look like everything else (keeps the model's colors and textures)
  scene.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
    const conv = (m) => new THREE.MeshToonMaterial({ name: m.name, color: m.color ? m.color.clone() : new THREE.Color("#fff"), map: m.map || null, gradientMap: toonRamp(),
      emissive: m.emissive ? m.emissive.clone() : new THREE.Color(0), emissiveMap: m.emissiveMap || null, emissiveIntensity: m.emissiveIntensity ?? 1,
      transparent: !!m.transparent, opacity: m.opacity ?? 1, alphaTest: m.alphaTest || 0, side: m.side });
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  });
  return wrap;
}

// put the model on a player (Ironclad); returns { sync() } to call after the pose each frame, or null
export function attachBossModel(player) {
  if (!model) return null;
  const av = player.avatar, keep = new Set();
  player.racketObj?.traverse((o) => keep.add(o));
  av.traverse((o) => { if ((o.isMesh || o.isSkinnedMesh) && !keep.has(o)) o.visible = false; });
  const m = cloneSkinned(model);
  av.add(m);
  const src = {}; av.traverse((o) => { if (o.isBone && !m.getObjectById(o.id)) src[o.name] = o; });
  const pairs = []; m.traverse((o) => { if (o.isBone && src[o.name]) pairs.push([src[o.name], o]); });
  const rigged = pairs.length >= 6;
  return { obj: m, rigged, sync() { if (rigged) for (const [s, d] of pairs) d.quaternion.copy(s.quaternion); } };
}
