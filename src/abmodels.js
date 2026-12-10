// Helper models for the awakening abilities (awabil.js) and their cutscene set pieces (liberation.js), owner's downloads
// (2026-12-09): flame lion (ab_lion), Mikasa (ab_mikasa = AoT 4 rig posed mid-flight with ODM blades, ab_mikasa_2 = MLBB
// skin), Perfect Susanoo (ab_susanoo, cut from a Madara + Susanoo pack, arms lowered), Killua's yo-yo (ab_yoyo, cut from a
// Killua figure, face repainted after the owner's reference: purple with a gold hexagram). These are rips / downloads: they
// live in local-bosses/ (dev) or are uploaded on dev.html -> Boss models, never in the repo. Liebe is built here: the game's own
// avatar dressed as him (black body, messy white hair, red eyes) + horns / bat wings / trident tail modelled for the game
// (public/models/liebe_parts.glb, our own work, so it ships). Every helper falls back to the old glowing copy when its model
// isn't loaded.
import * as THREE from "three";
import { bossModelClone } from "./bossmodel.js";
import { makeAvatar } from "./assets.js";
import { Rig } from "./anim.js";

// which Mikasa (owner picks after the showcase video): localStorage rallyriot.mikasa = "2" -> the MLBB one
export const mikasaId = () => (localStorage.getItem("rallyriot.mikasa") === "2" ? "ab_mikasa_2" : "ab_mikasa");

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
export const LIEBE_LOOK = { hair: "messy", outfit: "tank", eyeStyle: "fierce", brows: "angry", mouth: "grin", build: "slim", hat: "none", face: "none",
  eyewear: "none", neck: "none", wrist: "none", skin: "#1c1a22", hairColor: "#eeeef2", eyes: "#d83a3f", c1: "#121016", c2: "#1c1a22", hatColor: "#1f1b24", hatBand: "#d83a3f" };
let parts = null, partsLoading = null;
function loadParts() {
  if (parts || partsLoading) return;
  partsLoading = Promise.all([import("three/examples/jsm/loaders/GLTFLoader.js"), import("three/examples/jsm/libs/meshopt_decoder.module.js")])
    .then(([{ GLTFLoader }, { MeshoptDecoder }]) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(import.meta.env.BASE_URL + "models/liebe_parts.glb"))
    .then((g) => { parts = {}; for (const n of ["Horns", "WingL", "WingR", "Tail"]) { const o = g.scene.getObjectByName(n); if (o) parts[n] = o; } })
    .catch((e) => { console.warn("liebe parts", e); parts = {}; });
}
export const preloadLiebe = loadParts;
const toToonish = (m) => new THREE.MeshToonMaterial({ color: m.color?.clone() || new THREE.Color("#222"), emissive: m.emissive?.clone() || new THREE.Color(0), emissiveIntensity: 1, side: THREE.DoubleSide, transparent: true });
// pose: "grab" (lunging, both claws forward) or "loom" (arms spread, wings wide)
export function makeLiebe(pose = "grab") {
  loadParts();
  const root = new THREE.Group(); root.name = "Liebe";
  const av = makeAvatar(LIEBE_LOOK, "#1c1a22"); root.add(av);
  // own materials (makeAvatar shares the uncolored ones with every avatar) so Liebe can fade and be disposed
  av.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone(); } });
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
  const local = (n) => { const b = av.getObjectByName(n); const v = new THREE.Vector3(); if (b) { b.getWorldPosition(v); root.worldToLocal(v); } return v; };
  const add = (name, at, rot = [0, 0, 0], s = 1) => {
    const src = parts?.[name]; if (!src) return;
    const o = src.clone(true);
    o.traverse((c) => { if (c.isMesh) { c.material = Array.isArray(c.material) ? c.material.map(toToonish) : toToonish(c.material); c.castShadow = false; } });
    o.position.copy(at); o.rotation.set(...rot); o.scale.setScalar(s); o.userData.geoShared = true; root.add(o);
  };
  const head = local("Head"), chest = local("Chest"), hips = local("Hips");
  // (toy proportions: the head is big, its top ~0.5 m above the Head bone)
  add("Horns", head.clone().add(new THREE.Vector3(0, 0.42, 0.02)), [0, 0, 0], 1.15);
  const wy = chest.clone().add(new THREE.Vector3(0, 0.12, -0.16)), spread = pose === "loom" ? 1.35 : 1.1;
  add("WingL", wy.clone().add(new THREE.Vector3(0.08, 0, 0)), [0, 0.25, 0], spread);
  add("WingR", wy.clone().add(new THREE.Vector3(-0.08, 0, 0)), [0, -0.25, 0], spread);
  add("Tail", hips.clone().add(new THREE.Vector3(0, -0.05, -0.12)), [0, 0, 0], 1.2);
  root.userData.ready = !!parts && Object.keys(parts).length > 0;
  return root;
}
export function dropLiebe(o) {
  o.parent?.remove(o);
  o.traverse((c) => { if (c.isMesh) { for (const m of [].concat(c.material)) m.dispose(); } });
}
export function fadeLiebe(o, k) { o.traverse((c) => { if (c.isMesh) for (const m of [].concat(c.material)) { m.transparent = true; m.opacity = k; } }); }
