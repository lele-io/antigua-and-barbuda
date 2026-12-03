// Custom Ironclad model: a .glb the owner uploads on dev.html (relay /bmodel). Preloaded at boot; when it's there, Ironclad's
// avatar is hidden and this model stands in for it (the racket stays on his hand).
//   - rigged with the game's skeleton (bones named like avatar.glb's "Rig": Hips, Spine, Chest, Neck, Head, ArmL/R, ForearmL/R,
//     HandL/R, LegL/R, ShinL/R, FootL/R): it animates, every bone copies Ironclad's pose each frame
//   - anything else: it moves, turns and jumps with him as one piece
// Scaled to the avatar's height (1.62 m, then ×1.7 like the default Ironclad), feet on the floor, facing +Z.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { RELAY_URL } from "./net.js";
import { toonRamp } from "./assets.js";

// Per boss id. Ironclad: the owner's upload on the relay. Others: shipped files in public/models (only freely licensed
// models: credit them in CREDITS below and in CLAUDE.md), rigged in Blender with the game's bone names.
const models = {};
const FILES = { hisoka: "boss_hisoka.glb" };
export const CREDITS = ["Hisoka model: \"Hisoka HxH\" by CriticalMammal (sketchfab.com/CriticalMammal), CC BY 4.0, rigged for the game"];
const loadGlb = async (buf) => prepare((await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buf, "")).scene);
export async function preloadBossModel() {
  for (const [id, f] of Object.entries(FILES)) {
    fetch(import.meta.env.BASE_URL + "models/" + f).then((r) => r.arrayBuffer()).then(loadGlb).then((m) => (models[id] = m)).catch((e) => console.warn("boss model not loaded", id, e));
  }
  try {
    const r = await fetch(RELAY_URL + "/bmodel?info", { cache: "no-store" });
    if (!r.ok) return;
    const { at } = await r.json();
    models.ironclad = await loadGlb(await (await fetch(RELAY_URL + "/bmodel?v=" + at)).arrayBuffer());
  } catch (e) { console.warn("custom Ironclad model not loaded", e); }
}
export const hasBossModel = (id = "ironclad") => !!models[id];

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

// put the model on a player (Ironclad); returns { sync() } to call after the pose each frame, or null.
// Retargeting: the model's skeleton may have other rest axes / rest pose (T-pose, 3ds Max Biped, ...). Each matched bone takes
// the source bone's rotation change from ITS rest pose, in avatar space, after first turning the model's rest bone so it points
// the same way as the game's (so a T-posed model follows an A-posed rig). Unmatched bones ride along with their parents.
const BONES = ["Hips", "Spine", "Chest", "Neck", "Head", "ArmL", "ForearmL", "HandL", "ArmR", "ForearmR", "HandR", "LegL", "ShinL", "FootL", "LegR", "ShinR", "FootR"];
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3();
export function attachBossModel(player, id = "ironclad") {
  const model = models[id];
  if (!model) return null;
  const av = player.avatar, keep = new Set();
  player.racketObj?.traverse((o) => keep.add(o));
  av.traverse((o) => { if ((o.isMesh || o.isSkinnedMesh) && !keep.has(o)) o.visible = false; });
  const m = cloneSkinned(model);
  av.add(m);
  av.updateMatrixWorld(true);
  const src = {}; av.traverse((o) => { if (o.isBone && !m.getObjectById(o.id)) src[o.name] = o; });
  const avQi = () => av.getWorldQuaternion(new THREE.Quaternion()).invert();
  const rel = (o, inv) => inv.clone().multiply(o.getWorldQuaternion(new THREE.Quaternion()));
  const pos = (o) => av.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
  const inv0 = avQi(), dst = {};
  m.traverse((o) => { if (o.isBone && src[o.name] && BONES.includes(o.name)) dst[o.name] = o; });
  const names = Object.keys(dst), rigged = names.length >= 6;
  if (!rigged) return { obj: m, rigged, sync() {} };
  // rest data (the avatar is still in its rest pose here)
  const info = new Map();
  const firstChild = (b, map) => { let f = null; b.traverse((o) => { if (!f && o !== b && o.isBone && map[o.name] && BONES.includes(o.name)) f = o; }); return f; };
  for (const n of names) {
    const s = src[n], d = dst[n], sq0 = rel(s, inv0), dq0 = rel(d, inv0);
    const sc = firstChild(s, dst), dc = sc && dst[sc.name];
    let fix = new THREE.Quaternion();
    if (sc && dc && n !== "Hips") {
      const sd = pos(sc).sub(pos(s)).normalize(), dd = pos(dc).sub(pos(d)).normalize();
      if (sd.lengthSq() > 0.5 && dd.lengthSq() > 0.5) fix.setFromUnitVectors(dd, sd);
    }
    info.set(d, { s, sq0i: sq0.invert(), base: fix.multiply(dq0) });
  }
  // the model's static (non-bone) parents never move relative to the avatar
  const bones = []; m.traverse((o) => { if (o.isBone) bones.push(o); });
  const staticRel = new Map(); for (const b of bones) if (!b.parent.isBone) staticRel.set(b.parent, rel(b.parent, inv0));
  const cur = new Map();
  // the racket goes to the model's right hand (keeps the game hand's angle)
  const hand = player.hand, mHand = dst.HandR, rBase = new THREE.Vector3(0, 0.02, 0);
  return {
    obj: m, rigged,
    sync() {
      av.updateMatrixWorld(true);
      const inv = avQi();
      for (const b of bones) {
        const pq = b.parent.isBone ? cur.get(b.parent) : staticRel.get(b.parent);
        const I = info.get(b);
        if (I) {
          _q.copy(rel(I.s, inv)).multiply(I.sq0i).multiply(I.base);            // world target
          b.quaternion.copy(_q2.copy(pq).invert().multiply(_q));
          cur.set(b, _q.clone());
        } else cur.set(b, pq.clone().multiply(b.quaternion));
      }
      if (mHand && hand && player.racketObj) {
        m.updateMatrixWorld(true);
        player.racketObj.position.copy(rBase).add(hand.worldToLocal(mHand.getWorldPosition(_v)));
      }
    },
  };
}
