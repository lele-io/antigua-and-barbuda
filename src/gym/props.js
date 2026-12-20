// Gym Challenge hero props, modelled in Blender (blender/gym_props.py -> public/models/gym_props.glb, vertex colours, one object per
// prop). Loaded once (the gym page waits for it before a match starts); gymProp(name) = a toon-shaded clone with ink outlines, or null.
// "<Name>Glow" objects are drawn unlit (emissive parts: crystals, lamps, lava).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { toonRamp, outlineMaterial } from "../assets.js";

export const GYM_PROPS_V = 1;   // bump after every gym_props.glb export (Pages caches models)
let loading = null; const src = {};
export function loadGymProps() {
  return (loading ||= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(import.meta.env.BASE_URL + "models/gym_props.glb?v=" + GYM_PROPS_V).then((g) => {
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => { if (o.isMesh) src[o.name] = o; });
    return true;
  }).catch((e) => { console.warn("gym_props.glb", e); return false; }));
}
const toon = new Map();
function mat(glow) {
  const k = glow ? "g" : "t";
  if (!toon.has(k)) toon.set(k, glow ? new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) : new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() }));
  return toon.get(k);
}
// a fresh group holding the prop (and its Glow part if there is one); origin = the prop's ground centre
export function gymProp(name, outline = true) {
  const o = src[name]; if (!o) return null;
  const g = new THREE.Group(); g.name = name;
  const m = new THREE.Mesh(o.geometry, mat(false)); m.castShadow = true; m.receiveShadow = true; g.add(m);
  if (outline) { const ol = new THREE.Mesh(o.geometry, outlineMaterial()); ol.userData.outline = true; m.add(ol); }
  const gl = src[name + "Glow"]; if (gl) g.add(new THREE.Mesh(gl.geometry, mat(true)));
  return g;
}
export const hasGymProps = () => Object.keys(src).length > 0;
