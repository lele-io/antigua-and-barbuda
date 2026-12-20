// Real Pokémon models (owner 2026-12-20: "make the models actual pokemon"). Like boss models, they are never in the repo:
// the owner uploads pk_<species id>.glb on dev.html → Boss models (relay /bmodel/pk_<id>), or drops them in the gitignored
// local-bosses/ folder for `npm run dev`. A species without a file keeps the built-in blocky look (models.js).
// Any glTF works: it is scaled to the species height, stood on the floor, toon-shaded, and its own animation clips are used
// when they have names like idle / walk / run / sleep (else the whole model hops / breathes procedurally).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { RELAY_URL } from "../net.js";
import { SPECIES } from "./config.js";
import { toonRamp } from "./models.js";

const loaded = {};   // species id -> { scene, clips }
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const parse = (buf) => new Promise((res, rej) => loader.parse(buf, "", res, rej));
function toToon(root) {
  root.traverse((o) => {
    if (!o.isMesh) return; o.castShadow = true; o.frustumCulled = false;
    const one = (m) => { if (!m || m.isMeshToonMaterial) return m;
      const t = new THREE.MeshToonMaterial({ color: m.color || new THREE.Color("#ffffff"), map: m.map || null, gradientMap: toonRamp(), transparent: m.transparent, alphaTest: m.alphaTest || 0, side: m.side, emissive: m.emissive || new THREE.Color(0), emissiveMap: m.emissiveMap || null, vertexColors: m.vertexColors });
      if (t.map) { t.map.colorSpace = THREE.SRGBColorSpace; } return t; };
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
  });
}
async function fetchGlb(url) { const r = await fetch(url, { cache: "force-cache" }); if (!r.ok) return null; const ct = r.headers.get("content-type") || ""; if (ct.includes("html")) return null; return parse(await r.arrayBuffer()); }
// load every species that has a file (waits at most `ms`)
export async function loadPkModels(ms = 8000, list = SPECIES) {
  const jobs = [];
  let idx = {};
  try { const r = await fetch(RELAY_URL + "/bmodels", { cache: "no-store" }); if (r.ok) idx = await r.json(); } catch (e) {}
  for (const sp of list) {
    const id = "pk_" + sp.id, urls = [];
    if (import.meta.env.DEV) urls.push("/local-bosses/" + id + ".glb");
    if (idx[id]) urls.push(RELAY_URL + "/bmodel/" + id + "?v=" + idx[id]);
    if (!urls.length) continue;
    jobs.push((async () => { for (const u of urls) { try { const g = await fetchGlb(u); if (g) { toToon(g.scene); loaded[sp.id] = { scene: g.scene, clips: g.animations || [] }; return; } } catch (e) {} } })());
  }
  await Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, ms))]);
  return Object.keys(loaded);
}
export const hasPkModel = (id) => !!loaded[id];
// a fitted copy: Group with the model inside, feet at y 0, height = h, facing +Z; mixer + clip picker when it has clips
export function pkModel(id, h) {
  const L = loaded[id]; if (!L) return null;
  const m = cloneSkinned(L.scene), wrap = new THREE.Group(); wrap.add(m);
  m.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(m), size = bb.getSize(new THREE.Vector3());
  const k = h / Math.max(0.01, size.y); m.scale.multiplyScalar(k);
  m.position.set(-(bb.min.x + size.x / 2) * k, -bb.min.y * k, -(bb.min.z + size.z / 2) * k);
  let mixer = null, clips = {};
  if (L.clips.length) {
    mixer = new THREE.AnimationMixer(m);
    const find = (...names) => L.clips.find((c) => names.some((n) => c.name.toLowerCase().includes(n)));
    clips = { idle: find("idle", "stand", "wait", "breath") || L.clips[0], walk: find("walk", "move"), run: find("run", "dash", "walk"), sleep: find("sleep", "rest", "lay") };
  }
  return { wrap, mixer, clips, cur: null };
}
// play the clip for a state (idle / walk / react / sleep); returns true when the model animates itself
export function pkPlay(P, state) {
  if (!P.mixer) return false;
  const c = (state === "react" ? P.clips.run : state === "walk" ? P.clips.walk : state === "sleep" ? P.clips.sleep : null) || P.clips.idle;
  if (c && P.cur !== c) { const a = P.mixer.clipAction(c); a.reset().fadeIn(0.2).play(); if (P.cur) P.mixer.clipAction(P.cur).fadeOut(0.2); P.cur = c; }
  return true;
}
