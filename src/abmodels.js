// Helper models for the awakening abilities (awabil.js) and their cutscene set pieces (liberation.js), owner's downloads
// (2026-12-09): flame lion (ab_lion), Mikasa (ab_mikasa = AoT 4 rig, black suit, thunder spears, animated "fly" + "strike"; the MLBB look was dropped by the owner),
// Perfect Susanoo (ab_susanoo, cut from a Madara + Susanoo pack, arms lowered), Killua's yo-yo (ab_yoyo, cut from a
// Killua figure, face repainted after the owner's reference: purple with a gold hexagram). These are rips / downloads: they
// live in local-bosses/ (dev) or are uploaded on dev.html -> Boss models, never in the repo. Liebe is modelled for the game
// (public/models/liebe.glb, our own work, so it ships). Every helper falls back to the old glowing copy when its model
// isn't loaded.
import * as THREE from "three";
import { bossModelClone } from "./bossmodel.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { Rig } from "./anim.js";

// which Mikasa (owner picks after the showcase video): localStorage rallyriot.mikasa = "2" -> the MLBB one
export const mikasaId = () => "ab_mikasa";   // owner picked the AoT 4 one (black suit; thunder spears added, animated fly / strike)

// a copy of a helper model in REAL metres (undoes bossmodel's 1.62 m fit), own materials so it can fade; null if not loaded
export function prop(id, { scale = 1, glow = null, opacity = 1, emissive = 0 } = {}) {
  const w = bossModelClone(id); if (!w) return null;
  const inner = w.children[0]; inner.position.set(0, 0, 0); inner.scale.setScalar(scale);
  w.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false;
    const conv = (m) => {
      const c = m.clone();
      if (glow) { c.color = new THREE.Color(glow).lerp(c.color || new THREE.Color("#fff"), 0.35); c.emissive = new THREE.Color(glow); c.emissiveIntensity = emissive || 0.6; }
      else if (Array.isArray(emissive) && c.emissive) { c.emissive = new THREE.Color(emissive[0]); c.emissiveIntensity = emissive[1]; }
      c.transparent = opacity < 1 || !!glow; c.opacity = opacity; c.depthWrite = opacity >= 1; c.userData.baseOp = opacity;
      return c;
    };
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  });
  w.userData.shared = true;   // geometry belongs to the loaded model: dispose only materials
  // animated helpers (owner: "give the lion actual walking animations"): w.play("walk") / w.play("pounce", once), w.tick(dt)
  const clips = w.userData.clips || [];
  if (clips.length) {
    const mixer = new THREE.AnimationMixer(w); let cur = null;
    w.play = (name, once = false, fade = 0.15) => {
      const clip = clips.find((c) => c.name === name); if (!clip) return null;
      const a = mixer.clipAction(clip); if (cur === a) return a;
      a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = once;
      if (cur) cur.crossFadeTo(a, fade, false); a.play(); cur = a; return a;
    };
    w.tick = (dt) => mixer.update(dt);
    w.hasClip = (name) => clips.some((c) => c.name === name);
  } else { w.play = () => null; w.tick = () => {}; w.hasClip = () => false; }
  return w;
}
// fade a prop (k = 0..1 of its own base opacity)
export function fade(o, k) {
  o.traverse((c) => { if (!c.isMesh) return; for (const m of [].concat(c.material)) { m.transparent = true; m.opacity = (m.userData.baseOp ?? 1) * k; m.depthWrite = k >= 0.99 && (m.userData.baseOp ?? 1) >= 1; } });
}
export function dropProp(o) {
  o.parent?.remove(o);
  o.traverse((c) => { if (c.isMesh) for (const m of [].concat(c.material)) m.dispose(); });
}

// ---------------------------------------------------------------- Liebe
// (owner, 2026-12-10: "not in the form of the normal game character ... create it like in the animanga") public/models/liebe.glb is
// modelled for the game from scratch (blender scene "liebe2"): lanky jet-black devil, big spiky white hair, two dark horns, pointed
// ears, sharp red eyes, a wide toothy grin, claws, a spade-tipped tail and tattered shorts. Skinned on game-named bones, so the
// same Rig poses drive it. Our own work: it ships with the game.
let liebeSrc = null, liebeLoading = null;
function loadLiebe() {
  if (liebeSrc || liebeLoading) return;
  liebeLoading = Promise.all([import("three/examples/jsm/loaders/GLTFLoader.js"), import("three/examples/jsm/libs/meshopt_decoder.module.js")])
    .then(([{ GLTFLoader }, { MeshoptDecoder }]) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(import.meta.env.BASE_URL + "models/liebe.glb"))
    .then((g) => { liebeSrc = g.scene; })
    .catch((e) => { console.warn("liebe", e); liebeLoading = null; });
}
export const preloadLiebe = loadLiebe;
const toToonish = (m) => new THREE.MeshToonMaterial({ name: m.name, color: m.color?.clone() || new THREE.Color("#222"), emissive: m.emissive?.clone() || new THREE.Color(0),
  emissiveIntensity: m.emissiveIntensity ?? 1, side: THREE.DoubleSide, transparent: true });
// pose: "grab" (lunging, both claws forward) or "loom" (arms spread, looming behind); userData.ready = false until the model is in
export function makeLiebe(pose = "grab") {
  loadLiebe();
  const root = new THREE.Group(); root.name = "Liebe";
  if (!liebeSrc) { root.userData.ready = false; return root; }
  const av = cloneSkinned(liebeSrc); root.add(av);
  av.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; o.material = Array.isArray(o.material) ? o.material.map(toToonish) : toToonish(o.material); } });
  const rig = new Rig(av);
  if (pose === "grab") {
    rig.set("Spine", 0.35); rig.set("Chest", 0.15); rig.set("Neck", -0.3);
    rig.set("ArmR", -1.5, 0, -0.35); rig.set("ForearmR", -0.25); rig.set("ArmL", -1.5, 0, 0.35); rig.set("ForearmL", -0.25);
    rig.set("LegL", -0.6); rig.set("ShinL", 0.7); rig.set("LegR", 0.35); rig.set("ShinR", 0.4);
  } else {
    rig.set("Spine", -0.05); rig.set("Neck", 0.1);
    rig.set("ArmR", -0.4, 0, -1.1); rig.set("ForearmR", -0.5); rig.set("ArmL", -0.4, 0, 1.1); rig.set("ForearmL", -0.5);
  }
  av.updateMatrixWorld(true);
  root.userData.ready = true;
  return root;
}
export function dropLiebe(o) {
  o.parent?.remove(o);
  o.traverse((c) => { if (c.isMesh) { for (const m of [].concat(c.material)) m.dispose(); } });
}
export function fadeLiebe(o, k) { o.traverse((c) => { if (c.isMesh) for (const m of [].concat(c.material)) { m.transparent = true; m.opacity = k; } }); }
