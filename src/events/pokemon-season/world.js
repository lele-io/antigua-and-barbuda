// Pokémon Season world: the throwing line at z = 0, the field running toward -z (one BIOME_LEN band per biome, blended borders),
// stepped blocky cliffs on both sides, instanced props per biome, a gate barrier at every biome border, the Ranch behind the line (z > 0).
// Sky / fog / light / ambient particles follow whichever biome the camera looks at.
import * as THREE from "three";
import * as C from "./config.js";
import { makeRng, hash, fmtNum } from "./logic.js";
import { toonRamp } from "../../pokemon/models.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

// ink outline (same idea as the Steel Ball Run kit): the mesh drawn again, back faces only, pushed out along smoothed normals `sn`, width grows with distance
function smoothNormals(g) {
  const P = g.attributes.position, N = g.attributes.normal, m = new Map(), key = (i) => `${Math.round(P.getX(i) * 200)},${Math.round(P.getY(i) * 200)},${Math.round(P.getZ(i) * 200)}`;
  for (let i = 0; i < P.count; i++) { const k = key(i), v = m.get(k) || [0, 0, 0]; v[0] += N.getX(i); v[1] += N.getY(i); v[2] += N.getZ(i); m.set(k, v); }
  const o = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { const v = m.get(key(i)), l = Math.hypot(...v) || 1; o.set([v[0] / l, v[1] / l, v[2] / l], i * 3); }
  g.setAttribute("sn", new THREE.BufferAttribute(o, 3)); return g;
}
function inkMat() {
  const line = new THREE.MeshBasicMaterial({ color: "#1d1a2a", side: THREE.BackSide });
  line.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 sn;").replace("#include <project_vertex>", `
    vec4 mvPosition = vec4(transformed, 1.); vec3 on = sn;
    #ifdef USE_INSTANCING
    mvPosition = instanceMatrix * mvPosition; on = mat3(instanceMatrix) * on;
    #endif
    on = normalize(mat3(modelMatrix) * on); vec4 wq = modelMatrix * mvPosition; mvPosition = viewMatrix * wq; float od = -mvPosition.z; wq.xyz += on * clamp(od * .0022, .02, .16) * step(od, 190.); mvPosition = viewMatrix * wq; gl_Position = projectionMatrix * mvPosition;`); };
  return line;
}
// hero props + biome kit modelled in Blender (blender/pks_props.py -> public/models/pks_props.glb): name -> geometry in world space (metres)
export async function loadProps() {
  try {
    const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(import.meta.env.BASE_URL + "models/pks_props.glb?v=2"), out = {};
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => { if (o.isMesh) out[o.name] = smoothNormals(o.geometry.clone().applyMatrix4(o.matrixWorld)); });
    return out;
  } catch (e) { console.warn("pks_props.glb", e); return null; }
}

const L = C.BIOME_LEN, NB = C.BIOMES.length, HW = C.FIELD_HALF_W;
export const FIELD_END = -NB * L;
export const DROP = 5;
export const THROW_ZONE = { x: HW - 2, z0: 0.3, z1: 4.2 };   // the paved strip at the edge: the only place you can throw from   // the hub is a plateau: the field lies this many metres below the throwing line (like the reference's raised spawn)
export const RANCH = { x0: -26, x1: -6, z0: 7, z1: 30 };   // the pen
export const TRAIN = { stand: new THREE.Vector3(15, 0, 24), target: new THREE.Vector3(15, 0, 11) };
export const MART = new THREE.Vector3(11, 0, 9), CHEST = new THREE.Vector3(5, 0, 10), RANGER = new THREE.Vector3(-7.5, 0, 4.5), DEX = new THREE.Vector3(-1, 0, 13);

// biome index (float, blended over ±4 m around each border) at a field depth z (<= 0)
export const biomeF = (z) => Math.max(0, Math.min(NB - 1, -z / L - 0.5));
export function biomeWeights(z) {
  const d = -z, i = Math.max(0, Math.min(NB - 1, Math.floor(d / L))), into = d - i * L;
  if (into < 4 && i > 0) { const k = 0.5 + into / 8; return [[i - 1, 1 - k], [i, k]]; }
  if (into > L - 4 && i < NB - 1) { const k = 0.5 - (L - into) / 8; return [[i, 1 - k], [i + 1, k]]; }
  return [[i, 1]];
}
const n2 = (x, z) => Math.sin(x * 0.21 + z * 0.13) * Math.cos(z * 0.17 - x * 0.07) + 0.5 * Math.sin(x * 0.53 - z * 0.41);
const CLIFF = { sunny: 6, leafy: 10, cave: 14, beach: 3, lava: 12, storm: 8, ghost: 9, snow: 12, savanna: 5, sky: 7, void: 16, ultra: 12 };
const step = (h, s) => Math.round(h / s) * s;
export function groundY(x, z) {
  const ax = Math.abs(x);
  if (z >= 0) return 0;                                             // Ranch + line: flat plateau
  const ws = biomeWeights(z); let cliff = 0; for (const [i, w] of ws) cliff += CLIFF[C.BIOMES[i].mood] * w;
  const lane = step(Math.max(0, n2(x, z)) * 0.5, 0.25) * Math.min(1, -z / 20);
  const e = Math.min(1, Math.max(0, (ax - HW + 2) / 12)), sm = e * e * (3 - 2 * e);
  return -DROP + lane + step(sm * (cliff + n2(x * 0.5, z * 0.5) * 2.5), 1);
}

// ground detail in world space: big soft patches, smaller clumps and short blade streaks (no texture download, works on every biome colour)
function grassMat(m) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vGW;
float gH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gH(i), gH(i + vec2(1, 0)), f.x), mix(gH(i + vec2(0, 1)), gH(i + vec2(1, 1)), f.x), f.y); }`).replace("#include <color_fragment>", `#include <color_fragment>
{ vec2 p = vGW.xz; float big = gN(p * 0.06), mid = gN(p * 0.27 + 9.0), fine = gN(p * 1.3 + 3.0);
  vec2 bc = p * vec2(7.0, 2.2) + vec2(0.0, gN(p * 0.5) * 3.0); float bh = gH(floor(bc)), blade = smoothstep(0.35, 0.0, abs(fract(bc.x) - 0.5) - 0.12) * (step(0.78, bh) * 0.11 - step(bh, 0.12) * 0.08);
  diffuseColor.rgb *= 0.84 + big * 0.2 + (mid - 0.5) * 0.12 + (fine - 0.5) * 0.05 + blade;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 1.04, 0.86), smoothstep(0.62, 0.8, big) * 0.6); }`);
  };
  return m;
}
const toon = (c, o = {}) => new THREE.MeshToonMaterial({ color: c, gradientMap: toonRamp(), ...o });

// ---- prop kinds: parts = [geometry, colour slot (0 main / 1 second) or a fixed colour, offset matrix, glow]
const M4 = (x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz));
const G = {
  box: new THREE.BoxGeometry(1, 1, 1), ico: new THREE.IcosahedronGeometry(1, 0), dode: new THREE.DodecahedronGeometry(1, 0),
  cone: new THREE.ConeGeometry(1, 1, 6), cyl: new THREE.CylinderGeometry(1, 1, 1, 7), oct: new THREE.OctahedronGeometry(1, 0), tet: new THREE.TetrahedronGeometry(1, 0),
};
const KINDS = {
  tree:   [[G.box, "#7a5030", M4(0, 1, 0, 0.5, 2, 0.5)], [G.ico, 0, M4(0, 2.8, 0, 1.7, 1.5, 1.7)], [G.ico, 1, M4(0.5, 3.6, 0.2, 1, 0.9, 1)]],
  pine:   [[G.box, "#6a4428", M4(0, 0.6, 0, 0.45, 1.2, 0.45)], [G.cone, 0, M4(0, 2, 0, 1.7, 2, 1.7)], [G.cone, 1, M4(0, 3.3, 0, 1.2, 1.7, 1.2)]],
  acacia: [[G.box, "#7a5030", M4(0, 1.5, 0, 0.35, 3, 0.35)], [G.cyl, 0, M4(0, 3.1, 0, 2.6, 0.5, 2.6)]],
  palm:   [[G.box, "#a87a48", M4(0.3, 1.8, 0, 0.35, 3.6, 0.35)], [G.cone, 0, M4(0.5, 3.8, 0, 2.2, 0.5, 2.2)], [G.ico, "#8a5a2a", M4(0.5, 3.5, 0, 0.3, 0.3, 0.3)]],
  rock:   [[G.dode, 0, M4(0, 0.45, 0, 1, 0.75, 1)]],
  boulder:[[G.box, 0, M4(0, 0.7, 0, 1.6, 1.4, 1.4)], [G.box, 1, M4(0.5, 1.5, 0.2, 0.9, 0.7, 0.9)]],
  crystal:[[G.oct, 0, M4(0, 1.1, 0, 0.5, 1.6, 0.5), true], [G.oct, 1, M4(0.6, 0.6, 0.3, 0.3, 0.9, 0.3, 0.6), true]],
  mush:   [[G.cyl, "#f2e8d0", M4(0, 0.5, 0, 0.25, 1, 0.25)], [G.ico, 0, M4(0, 1.1, 0, 0.9, 0.45, 0.9), true]],
  flower: [[G.box, "#3a8a3a", M4(0, 0.25, 0, 0.06, 0.5, 0.06)], [G.ico, 0, M4(0, 0.55, 0, 0.2, 0.14, 0.2)]],
  bush:   [[G.ico, 0, M4(0, 0.45, 0, 1, 0.7, 1)], [G.ico, 1, M4(0.5, 0.6, 0.3, 0.6, 0.5, 0.6)]],
  pylon:  [[G.box, 0, M4(0, 3, 0, 0.35, 6, 0.35)], [G.box, 0, M4(0, 5.6, 0, 2.6, 0.25, 0.25)], [G.ico, 1, M4(0, 6.1, 0, 0.35, 0.35, 0.35), true]],
  coil:   [[G.cyl, 0, M4(0, 1, 0, 0.8, 2, 0.8)], [G.cyl, 1, M4(0, 2.2, 0, 0.5, 0.4, 0.5), true]],
  grave:  [[G.box, 0, M4(0, 0.6, 0, 0.8, 1.2, 0.25)], [G.box, 0, M4(0, 1.25, 0, 0.5, 0.25, 0.22)]],
  lamp:   [[G.box, "#2a2a3a", M4(0, 1.2, 0, 0.15, 2.4, 0.15)], [G.ico, 1, M4(0, 2.5, 0, 0.3, 0.3, 0.3), true]],
  pillar: [[G.cyl, 0, M4(0, 2.5, 0, 0.9, 5, 0.9)], [G.box, 1, M4(0, 5.1, 0, 2.2, 0.4, 2.2)]],
  ruin:   [[G.cyl, 0, M4(0, 1.2, 0, 0.9, 2.4, 0.9)], [G.box, 0, M4(1.3, 0.3, 0.6, 1.2, 0.6, 0.8, 0.7)]],
  shard:  [[G.tet, 0, M4(0, 2.5, 0, 1, 1.8, 1), true]],
  ice:    [[G.oct, 0, M4(0, 1, 0, 0.9, 2.2, 0.9)], [G.oct, 1, M4(0.8, 0.6, 0.3, 0.5, 1.3, 0.5)]],
  vent:   [[G.cone, 0, M4(0, 0.7, 0, 1.5, 1.4, 1.5)], [G.cyl, 1, M4(0, 1.45, 0, 0.5, 0.12, 0.5), true]],
  cube:   [[G.box, 0, M4(0, 2.4, 0, 1, 1, 1), true]],
};
// per mood: [kind, count per biome, [colour main, second], scale min, max, where: e = edges / cliffs, s = scattered in the field]
const DRESS = {
  sunny:   [["tree", 26, ["#5ac83a", "#8ae05a"], 0.9, 1.4, "e"], ["flower", 90, ["#ff6a8a", "#fff"], 0.8, 1.4, "s"], ["flower", 60, ["#ffd83a", "#fff"], 0.8, 1.4, "s"], ["bush", 20, ["#4ab83a", "#6ad84a"], 0.8, 1.4, "e"], ["rock", 10, ["#a8a8b0", "#fff"], 0.5, 1, "s"]],
  leafy:   [["tree", 40, ["#2a8a3a", "#3aa84a"], 1.2, 2, "e"], ["pine", 26, ["#2a7a3a", "#3a9a4a"], 1.1, 1.8, "e"], ["bush", 40, ["#2a8a3a", "#4aa84a"], 0.8, 1.5, "s"], ["mush", 22, ["#e8303a", "#fff"], 0.5, 1, "s"]],
  cave:    [["crystal", 40, ["#8a6aff", "#6ac8ff"], 0.7, 1.8, "e"], ["boulder", 30, ["#5a5468", "#6a6478"], 0.8, 1.8, "e"], ["crystal", 18, ["#c86aff", "#8ae8ff"], 0.4, 0.8, "s"], ["mush", 16, ["#6ac8ff", "#fff"], 0.5, 1, "s"]],
  beach:   [["palm", 30, ["#3ab84a", "#5ad86a"], 1, 1.6, "e"], ["rock", 22, ["#c8b890", "#fff"], 0.5, 1.2, "s"], ["bush", 14, ["#5ac86a", "#8ae88a"], 0.6, 1, "e"]],
  lava:    [["boulder", 40, ["#3a2a2a", "#5a3a2a"], 1, 2, "e"], ["vent", 22, ["#4a2a22", "#ff6a1a"], 0.8, 1.6, "s"], ["rock", 30, ["#2a2222", "#fff"], 0.5, 1.2, "s"]],
  storm:   [["pylon", 18, ["#5a6070", "#ffe86a"], 0.9, 1.3, "e"], ["coil", 16, ["#8a90a0", "#6ac8ff"], 0.7, 1.2, "s"], ["boulder", 20, ["#5a5a68", "#7a7a88"], 0.8, 1.4, "e"]],
  ghost:   [["grave", 50, ["#6a6078", "#fff"], 0.8, 1.4, "s"], ["lamp", 20, ["#2a2a3a", "#b88aff"], 0.9, 1.3, "e"], ["pine", 26, ["#2a2238", "#3a2a48"], 1.2, 1.8, "e"]],
  snow:    [["pine", 44, ["#e8f4ff", "#c8e0f0"], 1, 1.8, "e"], ["ice", 30, ["#a8e0ff", "#d8f4ff"], 0.6, 1.4, "s"], ["boulder", 20, ["#c8d8e8", "#e8f0f8"], 0.8, 1.5, "e"]],
  savanna: [["acacia", 22, ["#7a9a3a", "#9ab84a"], 1, 1.6, "e"], ["bush", 30, ["#9ab04a", "#b8c85a"], 0.6, 1.2, "s"], ["rock", 18, ["#b0905a", "#fff"], 0.6, 1.4, "s"]],
  sky:     [["pillar", 24, ["#d8d0c0", "#e8e0d0"], 0.8, 1.5, "e"], ["ruin", 26, ["#c8c0b0", "#fff"], 0.7, 1.3, "s"], ["bush", 16, ["#7ac86a", "#9ae08a"], 0.6, 1, "s"]],
  void:    [["shard", 40, ["#5a3a8a", "#ff8a5a"], 0.6, 1.8, "e"], ["cube", 20, ["#3a2a5a", "#fff"], 0.5, 1.2, "s"], ["boulder", 20, ["#2a2a3a", "#3a3a4a"], 1, 2, "e"]],
  ultra:   [["crystal", 40, ["#ff6ad5", "#6ac8ff"], 0.8, 2, "e"], ["cube", 26, ["#ffd83a", "#fff"], 0.4, 1, "s"], ["shard", 24, ["#a86ad8", "#fff"], 0.6, 1.4, "e"]],
};
const MODEL_OF = {
  sunny: ["kTree", "kFlowers", "kFlowers", "kBush", "kRock"], leafy: ["kTreeDark", "kPine", "kBush", "kMush"], cave: ["kCrystal", "kBoulder", "kCrystal", "kMushBlue"],
  beach: ["kPalm", "kRock", "kBush"], lava: ["kBoulderLava", "kVent", "kBoulderLava"], storm: ["kPylon", "kCoil", "kBoulder"], ghost: ["kGrave", "kGhostLamp", "kPineGhost"],
  snow: ["kPineSnow", "kIce", "kBoulderSnow"], savanna: ["kAcacia", "kBushDry", "kRock"], sky: ["kPillar", "kRuin", "kBush"], void: ["kShard", "kCube", "kBoulderVoid"], ultra: ["kCrystalPink", "kCube", "kShard"],
};
const EXTRA = { sunny: [["kTuft", 30, 0.5, 0.9, "s"]], beach: [["kShell", 26, 0.6, 1.2, "s"]], savanna: [["kTuft", 30, 0.7, 1.2, "s"]], leafy: [["kFlowers", 30, 0.6, 1, "s"]], sky: [["kFlowers", 24, 0.6, 1, "s"]] };
// ambient particles per mood: colour, size, fall speed (negative = rises), sway
const AIR = {
  sunny: ["#ffb8d8", 0.22, 0.6, 1], leafy: ["#8ae05a", 0.25, 0.8, 1.2], cave: ["#a88aff", 0.15, -0.2, 0.4], beach: ["#ffffff", 0.12, -0.3, 0.6],
  lava: ["#ff8a2a", 0.16, -1.4, 0.5], storm: ["#ffe86a", 0.1, 0.3, 2], ghost: ["#c8a8ff", 0.2, -0.3, 0.8], snow: ["#ffffff", 0.2, 1.2, 0.7],
  savanna: ["#ffe0a0", 0.1, 0.2, 1.5], sky: ["#fff6d8", 0.14, -0.15, 0.5], void: ["#ff6a3a", 0.14, -0.6, 0.3], ultra: ["#ff9ae8", 0.18, -0.2, 0.6],
};

export class World {
  constructor(scene, gfx, props = null) {
    this.scene = scene; this.gfx = gfx; this.objs = []; this.t = 0; this.P = props;
    const T = toonRamp(); this.vc = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: T }); this.vcGlow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); this.ink = gfx.ink ? inkMat() : null;
    this.buildSky(); this.buildGround(); this.buildProps(); this.buildGates(); this.buildRanch(); this.buildAir();
    this.hemi = new THREE.HemisphereLight("#cfe8ff", "#6a5a3a", 1.4); scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight("#fff2d0", 2.2); this.sun.position.set(30, 60, 20);
    if (gfx.shadows) { this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024); const c = this.sun.shadow.camera; c.left = c.bottom = -40; c.right = c.top = 40; c.far = 160; this.sun.shadow.bias = -0.0005; }
    scene.add(this.sun, this.sun.target);
    scene.fog = new THREE.Fog("#cfeeff", 60, 260);
    this.objs.push(this.hemi, this.sun);
  }
  add(o) { this.scene.add(o); this.objs.push(o); return o; }

  buildSky() {
    this.skyU = { top: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, t: { value: 0 }, stars: { value: 0 } };
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyU,
      vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 top, bot; uniform float t, stars; varying vec3 vP;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        void main(){ float y = clamp(vP.y * 1.4 + 0.15, 0.0, 1.0); vec3 c = mix(bot, top, smoothstep(0.0, 1.0, y));
          vec3 q = floor(vP * 180.0); float s = step(0.9965, h(q)) * stars * smoothstep(0.1, 0.5, vP.y) * (0.6 + 0.4 * sin(t * 2.0 + h(q + 1.0) * 30.0));
          gl_FragColor = vec4(c + s, 1.0); }` });
    this.sky = this.add(new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), m)); this.sky.renderOrder = -1;
    // blocky clouds (instanced), above the cliffs
    const n = 70, cm = new THREE.InstancedMesh(G.box, new THREE.MeshToonMaterial({ color: "#ffffff", gradientMap: toonRamp(), transparent: true, opacity: 0.92 }), n * 3), rng = makeRng(77), mx = new THREE.Matrix4();
    let k = 0; for (let i = 0; i < n; i++) { const x = (rng() < 0.5 ? -1 : 1) * (50 + rng() * 120), z = 40 - rng() * (-FIELD_END + 120), y = 38 + rng() * 30, w = 10 + rng() * 16;
      for (let j = 0; j < 3; j++) { mx.compose(new THREE.Vector3(x + (j - 1) * w * 0.45, y + (j === 1 ? 2 : 0), z + rng() * 4), new THREE.Quaternion(), new THREE.Vector3(w * (j === 1 ? 0.8 : 0.55), 4 + rng() * 3, w * 0.5)); cm.setMatrixAt(k++, mx); } }
    this.clouds = this.add(cm);
  }

  buildGround() {
    const W = 2 * (HW + 34), z0 = 48, z1 = FIELD_END - 70, segX = 64, segZ = Math.round((z0 - z1) / 2);
    const geo = new THREE.PlaneGeometry(W, z0 - z1, segX, segZ); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, (z0 + z1) / 2);
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color(), a = new THREE.Color(), b = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), y = groundY(x, z); pos.setY(i, y);
      c.setRGB(0, 0, 0);
      const ws = z > 2 ? [[0, 1]] : biomeWeights(z);
      const chk = (Math.floor(x / 2) + Math.floor(z / 2)) & 1;
      for (const [bi, w] of ws) { const B = C.BIOMES[bi]; a.set(B.ground[chk]); c.r += a.r * w; c.g += a.g * w; c.b += a.b * w; }
      if (z > 2) { a.set(chk ? "#86d462" : "#78c656"); c.copy(a); }
      const rel = z >= 0 ? y : y + DROP;
      if (rel > 0.9) c.lerp(b.set("#000000"), Math.min(0.28, rel * 0.018)).lerp(b.set("#ffffff"), (rel % 2 < 1) ? 0.06 : 0);   // cliff steps read as layers
      if (Math.abs(z) < 0.6) c.set("#f4f4f4");   // throwing line
      col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    this.ground = this.add(new THREE.Mesh(geo, grassMat(toon("#ffffff", { vertexColors: true }))));
    this.ground.receiveShadow = true;
    // the line itself: a raised white kerb
    const kerb = this.add(new THREE.Mesh(new THREE.BoxGeometry(2 * HW, 0.12, 0.5), toon("#ffffff"))); kerb.position.set(0, 0.06, 0.25);
    this.buildCliff();
  }

  // the plateau's front: a wall of chiselled stone blocks from the line down to the field, a stepped ledge in front, grass lip + hanging vines
  buildCliff() {
    const rng = makeRng(hash("cliff")), X = HW + 34, box = smoothNormals(new THREE.BoxGeometry(1, 1, 1)), mx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const STONE = ["#b8ab92", "#a89a80", "#c4b89e", "#9c8e76", "#b0a48c"], blocks = [], cols = [];
    const add = (x, y, z, w, h, d, c, tilt = 0) => { e.set(tilt * (rng() - 0.5), (rng() - 0.5) * 0.12, tilt * (rng() - 0.5)); q.setFromEuler(e); blocks.push(mx.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(w, h, d)).clone()); cols.push(new THREE.Color(c)); };
    for (let x = -X; x < X;) {                                   // main wall: top flush with the plateau
      const w = 1.8 + rng() * 1.4, h = DROP + 0.6 + rng() * 0.8, d = 2.8 + rng() * 0.3;
      add(x + w / 2, -h / 2 + 0.02 - rng() * 0.12, -d / 2 + 0.3, w + 0.05, h, d, STONE[Math.floor(rng() * STONE.length)], 0.04); x += w;
    }
    for (let x = -X; x < X;) {                                   // a lower stepped row in front, gaps between groups
      const w = 1.4 + rng() * 2.2; if (rng() < 0.75) { const h = 1.2 + rng() * 2.4, d = 1.2 + rng() * 1.2; add(x + w / 2, -DROP + h / 2 - 0.3, -2.6 - d / 2 + 0.4, w, h, d, STONE[Math.floor(rng() * STONE.length)], 0.1); } x += w;
    }
    for (let i = 0; i < 70; i++) { const x = (rng() * 2 - 1) * X, s = 0.5 + rng() * 0.9; add(x, -DROP + s * 0.3, -3.4 - rng() * 2.5, s * 1.3, s * 0.8, s, STONE[Math.floor(rng() * STONE.length)], 0.6); }   // rubble at the foot
    const m = new THREE.InstancedMesh(box, new THREE.MeshToonMaterial({ gradientMap: toonRamp() }), blocks.length);
    blocks.forEach((b, i) => { m.setMatrixAt(i, b); m.setColorAt(i, cols[i]); }); m.castShadow = !!this.gfx.shadows; m.receiveShadow = true; this.add(m);
    if (this.ink) { const il = new THREE.InstancedMesh(box, this.ink, blocks.length); blocks.forEach((b, i) => il.setMatrixAt(i, b)); this.add(il); }
    // grass lip over the edge + vines hanging down the face
    const lip = new THREE.Mesh(new THREE.BoxGeometry(2 * X, 0.3, 3.1), grassMat(toon("#7ccb58"))); lip.position.set(0, -0.11, -1.3); this.add(lip);   // grass over the wall top
    const edge = new THREE.Mesh(new THREE.BoxGeometry(2 * X, 0.45, 0.35), grassMat(toon("#58a83a"))); edge.position.set(0, -0.2, -2.86); this.add(edge);
    const vines = [], vg = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 90; i++) { const x = (rng() * 2 - 1) * X; if (Math.abs(x) < 3) continue; const h = 0.8 + rng() * 3; e.set(0, 0, 0); q.setFromEuler(e); vines.push(mx.compose(new THREE.Vector3(x, -h / 2, -2.85 - rng() * 0.08), q, new THREE.Vector3(0.25 + rng() * 0.35, h, 0.2)).clone()); }
    const vm = new THREE.InstancedMesh(vg, toon("#4fa83a"), vines.length); vines.forEach((b, i) => vm.setMatrixAt(i, b)); this.add(vm);
  }

  buildProps() {
    if (this.P) return this.buildKit();
    const rng = makeRng(hash("props")), K = this.gfx.props, place = {};   // kind -> [{m: matrix, c0, c1}]
    const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    C.BIOMES.forEach((B, bi) => {
      for (const [kind, cnt, cols, s0, s1, where] of DRESS[B.mood]) {
        const n = Math.round(cnt * K);
        for (let i = 0; i < n; i++) {
          const z = -bi * L - rng() * L, side = rng() < 0.5 ? -1 : 1;
          const x = where === "e" ? side * (HW - 3 + rng() * 26) : (rng() * 2 - 1) * (HW - 5);
          if ((where === "s" && Math.abs(x) < 3 && z > -20) || z > -4.5) continue;
          const s = s0 + rng() * (s1 - s0), y = groundY(x, z);
          e.set(0, rng() * 6.28, 0); q.setFromEuler(e); mx.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s));
          (place[kind] ||= []).push({ m: mx.clone(), c: cols });
        }
      }
    });
    const tmp = new THREE.Matrix4(), cc = new THREE.Color();
    for (const [kind, list] of Object.entries(place)) {
      for (const [geo, slot, off, glow] of KINDS[kind]) {
        const mat = toon("#ffffff", glow ? { emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.0 } : {});
        const im = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach((p, i) => { tmp.multiplyMatrices(p.m, off); im.setMatrixAt(i, tmp); cc.set(typeof slot === "number" ? p.c[slot] : slot); if (glow) cc.multiplyScalar(1.6); im.setColorAt(i, cc); });
        if (glow) { mat.emissive.set("#000000"); mat.toneMapped = false; }
        im.castShadow = !!this.gfx.shadows && kind !== "flower"; im.receiveShadow = true; this.add(im);
      }
    }
  }

  // the Blender kit: one InstancedMesh per model (+ its glow part)
  buildKit() {
    const rng = makeRng(hash("props")), K = this.gfx.props, place = {}, mx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const put = (name, bi, n, s0, s1, where) => {
      for (let i = 0; i < n; i++) {
        const z = -bi * L - rng() * L, side = rng() < 0.5 ? -1 : 1;
        const x = where === "e" ? side * (HW - 3 + rng() * 26) : (rng() * 2 - 1) * (HW - 5);
        if ((where === "s" && Math.abs(x) < 3 && z > -20) || z > -4.5) continue;
        const s = s0 + rng() * (s1 - s0); e.set(0, rng() * 6.28, 0); q.setFromEuler(e);
        mx.compose(new THREE.Vector3(x, groundY(x, z) - 0.05, z), q, new THREE.Vector3(s, s * (0.9 + rng() * 0.2), s)); (place[name] ||= []).push(mx.clone());
      }
    };
    C.BIOMES.forEach((B, bi) => {
      DRESS[B.mood].forEach(([, cnt, , s0, s1, where], j) => put(MODEL_OF[B.mood][j], bi, Math.round(cnt * K), s0, s1, where));
      for (const [name, cnt, s0, s1, where] of EXTRA[B.mood] || []) put(name, bi, Math.round(cnt * K), s0, s1, where);
    });
    for (const [name, list] of Object.entries(place)) for (const [geo, mat] of [[this.P[name], this.vc], [this.P[name + "Glow"], this.vcGlow]]) {
      if (!geo) continue; const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = !!this.gfx.shadows && mat === this.vc && name !== "kFlowers" && name !== "kTuft"; im.receiveShadow = mat === this.vc; this.add(im);
      if (this.ink && mat === this.vc && name !== "kFlowers" && name !== "kTuft") { const il = new THREE.InstancedMesh(geo, this.ink, list.length); list.forEach((m, i) => il.setMatrixAt(i, m)); this.add(il); }
    }
  }
  model(name, at, ry = 0, tint = null) {   // one hero prop (+ glow part) as a group
    const g = new THREE.Group(); if (at) g.position.copy(at); g.rotation.y = ry;
    const a = this.P[name], b = this.P[name + "Glow"];
    if (a) { const m = new THREE.Mesh(a, tint ? Object.assign(this.vc.clone(), { color: new THREE.Color(tint) }) : this.vc); m.castShadow = !!this.gfx.shadows; m.receiveShadow = true; g.add(m); if (this.ink) g.add(new THREE.Mesh(a, this.ink)); }
    if (b) { const m = new THREE.Mesh(b, tint ? Object.assign(this.vcGlow.clone(), { color: new THREE.Color(tint).multiplyScalar(1.3) }) : this.vcGlow); g.add(m); g.userData.glow = m; }
    return g;
  }

  // a barrier + sign at every biome border; open() hides it
  buildGates() {
    this.gates = [];
    for (let i = 1; i < NB; i++) {
      const B = C.BIOMES[i], z = -i * L, g = new THREE.Group(); g.position.set(0, -DROP, z);
      const u = { t: { value: 0 }, col: { value: new THREE.Color(B.sun) }, a: { value: 1 } };
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(2 * HW, 14), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: u,
        vertexShader: `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform float t, a; uniform vec3 col; varying vec2 vU; void main(){ float s = step(0.5, fract((vU.x * 26.0 + vU.y * 4.0) - t * 0.6));
          float e = smoothstep(0.0, 0.25, vU.y) * (1.0 - smoothstep(0.7, 1.0, vU.y)); gl_FragColor = vec4(mix(col, vec3(1.0), s * 0.35), (0.22 + s * 0.12) * a * (0.4 + e)); }` }));
      wall.position.y = 7; g.add(wall);
      if (this.P) for (const s of [-1, 1]) g.add(this.model("pkGate", new THREE.Vector3(s * (HW + 0.5), 0, 0), 0, B.sun));
      else for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(2.4, 16, 2.4), toon("#3a3a48")); p.position.set(s * (HW + 0.5), 8, 0); const cap = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.2, 3.2), toon(B.sun, { emissive: new THREE.Color(B.sun), emissiveIntensity: 0.4 })); cap.position.set(s * (HW + 0.5), 16.4, 0); g.add(p, cap); }
      const canvas = document.createElement("canvas"); canvas.width = 512; canvas.height = 160;
      const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })); sign.scale.set(9, 2.8, 1); sign.position.y = 6; g.add(sign);
      this.add(g); this.gates.push({ i, g, u, wall, canvas, tex, open: false, key: "" });
    }
  }
  // range = your effective range; redraws a sign only when its text changes
  setGates(range) {
    for (const G of this.gates) {
      const B = C.BIOMES[G.i], open = range >= B.gate, key = open ? "o" : fmtNum(range) + "/" + fmtNum(B.gate);
      if (key === G.key) continue; G.key = key; G.open = open;
      const x = G.canvas.getContext("2d"); x.clearRect(0, 0, 512, 160);
      x.fillStyle = "rgba(18,20,36,0.85)"; x.beginPath(); x.roundRect(8, 8, 496, 144, 28); x.fill(); x.lineWidth = 8; x.strokeStyle = B.sun; x.stroke();
      x.textAlign = "center"; x.fillStyle = "#fff"; x.font = "900 50px system-ui, sans-serif"; x.fillText(B.name.toUpperCase(), 256, 70);
      x.font = "800 40px system-ui, sans-serif"; x.fillStyle = open ? "#8aff8a" : "#ffd23d";
      x.fillText(open ? "OPEN" : "RANGE " + fmtNum(Math.min(range, B.gate)) + " / " + fmtNum(B.gate), 256, 124);
      if (!open) { const f = Math.min(1, Math.log(Math.max(1, range)) / Math.log(B.gate)); x.fillStyle = "rgba(255,255,255,0.15)"; x.fillRect(60, 136, 392, 8); x.fillStyle = "#ffd23d"; x.fillRect(60, 136, 392 * f, 8); }
      G.tex.needsUpdate = true;
    }
  }

  buildRanch() { if (this.P) return this.buildHub(); return this.buildRanchOld(); }
  buildHub() {
    const R = RANCH, g = new THREE.Group(), P = this.P;
    // fence around the pen (gap on the field side for the gate), bays of 2.5 m
    const fences = [], mx = new THREE.Matrix4(), q = new THREE.Quaternion();
    const run = (x0, z0, x1, z1) => { const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 2.5)), a = Math.atan2(z1 - z0, x1 - x0);
      for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; q.setFromEuler(new THREE.Euler(0, -a, 0)); fences.push(mx.compose(new THREE.Vector3(x0 + (x1 - x0) * k, 0, z0 + (z1 - z0) * k), q, new THREE.Vector3(len / n / 2.5, 1, 1)).clone()); } };
    run(R.x0, R.z0, R.x1, R.z0); run(R.x0, R.z1, R.x1, R.z1); run(R.x0, R.z0, R.x0, R.z1); run(R.x1, R.z0, R.x1, R.z0 + 9); run(R.x1, R.z0 + 14, R.x1, R.z1);
    const fm = new THREE.InstancedMesh(P.pkFence, this.vc, fences.length); fences.forEach((m, i) => fm.setMatrixAt(i, m));
    if (this.ink) { const fl2 = new THREE.InstancedMesh(P.pkFence, this.ink, fences.length); fences.forEach((m, i) => fl2.setMatrixAt(i, m)); g.add(fl2); } fm.castShadow = !!this.gfx.shadows; fm.receiveShadow = true; g.add(fm);
    g.add(this.model("pkSign", new THREE.Vector3((R.x0 + R.x1) / 2, 0, R.z0 - 0.6), Math.PI));
    g.add(this.model("pkBarn", new THREE.Vector3((R.x0 + R.x1) / 2 - 3, 0, R.z1 + 4.5), Math.PI));
    g.add(this.model("pkTrough", new THREE.Vector3(R.x0 + 3.5, 0, R.z1 - 2.5)));
    const rng = makeRng(5), tufts = new THREE.InstancedMesh(P.kTuft, this.vc, 26), fl = new THREE.InstancedMesh(P.kFlowers, this.vc, 14);
    for (let i = 0; i < 26; i++) tufts.setMatrixAt(i, mx.compose(new THREE.Vector3(R.x0 + 1.5 + rng() * (R.x1 - R.x0 - 3), 0, R.z0 + 1.5 + rng() * (R.z1 - R.z0 - 3)), q.setFromEuler(new THREE.Euler(0, rng() * 6, 0)), new THREE.Vector3(0.6, 0.6, 0.6)));
    for (let i = 0; i < 14; i++) fl.setMatrixAt(i, mx.compose(new THREE.Vector3((rng() - 0.5) * 50, 0, 3 + rng() * 30), q.setFromEuler(new THREE.Euler(0, rng() * 6, 0)), new THREE.Vector3(1, 1, 1)));
    g.add(tufts, fl);
    const busy = [MART, CHEST, DEX, RANGER, TRAIN.stand, TRAIN.target, new THREE.Vector3((R.x0 + R.x1) / 2 - 3, 0, R.z1 + 4.5)], ht = [];
    for (let i = 0; i < 900 && ht.length < 520; i++) {
      const x = (rng() - 0.5) * 110, z = 0.8 + rng() * 46; if (z < THROW_ZONE.z1 + 0.5 && Math.abs(x) < THROW_ZONE.x + 0.5) continue;
      if (x > R.x0 - 0.5 && x < R.x1 + 0.5 && z > R.z0 - 0.5 && z < R.z1 + 0.5) continue; if (busy.some((b) => Math.hypot(b.x - x, b.z - z) < 3.4)) continue;
      const s = 0.45 + rng() * 0.45; ht.push(mx.compose(new THREE.Vector3(x, 0, z), q.setFromEuler(new THREE.Euler(0, rng() * 6, 0)), new THREE.Vector3(s, s * (0.8 + rng() * 0.5), s)).clone());
    }
    const hm = new THREE.InstancedMesh(P.kTuft, this.vc, ht.length); ht.forEach((m, i) => hm.setMatrixAt(i, m)); g.add(hm);
    // throwing area: a paved strip of stone slabs with a white border, Poké Ball marks along it
    const Z = THROW_ZONE, slabs = [], sc = [], SL = ["#e4dccb", "#d8cfbc", "#ece5d6", "#d0c6b2"];
    for (let x = -Z.x; x < Z.x - 0.01; x += 1.9) for (let z = Z.z0; z < Z.z1 - 0.01; z += 1.3) { slabs.push(mx.compose(new THREE.Vector3(x + 0.95, 0.04, z + 0.65), q.set(0, 0, 0, 1), new THREE.Vector3(1.82, 0.1, 1.22)).clone()); sc.push(new THREE.Color(SL[Math.floor(rng() * SL.length)])); }
    const sm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshToonMaterial({ gradientMap: toonRamp() }), slabs.length);
    slabs.forEach((m, i) => { sm.setMatrixAt(i, m); sm.setColorAt(i, sc[i]); }); sm.receiveShadow = true; g.add(sm);
    const bd = toon("#ffffff"), red = toon("#e8303a"), edge = this.zoneMat = toon("#ffffff", { emissive: new THREE.Color("#ffd23d"), emissiveIntensity: 0 });
    for (const [w, d, x, z] of [[2 * Z.x + 0.4, 0.2, 0, Z.z1 + 0.1], [0.2, Z.z1 - Z.z0 + 0.4, -Z.x - 0.1, (Z.z0 + Z.z1) / 2], [0.2, Z.z1 - Z.z0 + 0.4, Z.x + 0.1, (Z.z0 + Z.z1) / 2]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), edge); b.position.set(x, 0.06, z); g.add(b); }
    for (let x = -Z.x + 4; x <= Z.x - 4; x += 8) { const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.12, 24), red); disc.position.set(x, 0.07, (Z.z0 + Z.z1) / 2); const half = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.13, 24, 1, false, Math.PI / 2, Math.PI), bd); half.position.copy(disc.position); const band = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.135, 0.14), toon("#1a1a2a")); band.position.copy(disc.position); const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 16), bd); dot.position.copy(disc.position); g.add(disc, half, band, dot); }
    for (const [x, z] of [[-9, 6], [8.5, 4], [10, 18], [-4, 20], [20, 6]]) g.add(this.model("pkLamp", new THREE.Vector3(x, 0, z)));
    for (const [x, z, s] of [[24, 30, 1.2], [-30, 4, 1.4], [30, 14, 1.1], [-2, 34, 1.3], [12, 36, 1], [-36, 24, 1.5]]) { const t = this.model("kTree", new THREE.Vector3(x, 0, z), x); t.scale.setScalar(s); g.add(t); }
    this.mart = this.model("pkMart", MART); g.add(this.mart);
    const chest = this.model("pkChest", CHEST), lid = this.model("pkChestLid", new THREE.Vector3(0, 0.9, -0.55)); chest.add(lid); g.add(chest); this.chest = chest; this.chestLid = lid;
    this.dex = this.model("pkDex", DEX); g.add(this.dex);
    g.add(this.model("pkStand", TRAIN.stand.clone(), Math.PI));
    const tg = this.model("pkDummy", TRAIN.target); this.tint = this.model("pkDummyTint", null, 0, "#e8303a"); tg.add(this.tint); g.add(tg); this.target = tg;
    this.add(g); this.ranchG = g;
  }
  buildRanchOld() {
    const R = RANCH, fence = toon("#c89a5a"), post = toon("#9a6a3a"), g = new THREE.Group();
    const run = (x0, z0, x1, z1) => { const len = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(len / 2.5), a = Math.atan2(x1 - x0, z1 - z0);
      for (let i = 0; i <= n; i++) { const p = new THREE.Mesh(G.box, post); p.scale.set(0.3, 1.3, 0.3); p.position.set(x0 + (x1 - x0) * i / n, 0.65, z0 + (z1 - z0) * i / n); g.add(p); }
      for (const y of [0.5, 1]) { const r = new THREE.Mesh(G.box, fence); r.scale.set(0.12, 0.16, len); r.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); r.rotation.y = a; g.add(r); } };
    run(R.x0, R.z0, R.x1, R.z0); run(R.x0, R.z1, R.x1, R.z1); run(R.x0, R.z0, R.x0, R.z1); run(R.x1, R.z0, R.x1, R.z0 + 9); run(R.x1, R.z0 + 14, R.x1, R.z1);
    const sign = new THREE.Mesh(G.box, toon("#ffe0a0")); sign.scale.set(5, 1.4, 0.2); sign.position.set((R.x0 + R.x1) / 2, 2.2, R.z0 - 0.4); g.add(sign);
    const sp = new THREE.Mesh(G.box, post); sp.scale.set(0.25, 2.2, 0.25); for (const s of [-1, 1]) { const q = sp.clone(); q.position.set((R.x0 + R.x1) / 2 + s * 2.2, 1.1, R.z0 - 0.4); g.add(q); }
    // grass tufts + a trough in the pen
    const rng = makeRng(5); for (let i = 0; i < 40; i++) { const b = new THREE.Mesh(G.cone, toon(i & 1 ? "#5ab83a" : "#6ac84a")); b.scale.set(0.25, 0.5, 0.25); b.position.set(R.x0 + 1 + rng() * (R.x1 - R.x0 - 2), 0.25, R.z0 + 1 + rng() * (R.z1 - R.z0 - 2)); g.add(b); }
    const tr = new THREE.Mesh(G.box, toon("#8a5a3a")); tr.scale.set(3, 0.6, 1); tr.position.set(R.x0 + 3, 0.3, R.z1 - 2); g.add(tr);
    const w = new THREE.Mesh(G.box, toon("#4ab0ff")); w.scale.set(2.6, 0.1, 0.7); w.position.set(R.x0 + 3, 0.6, R.z1 - 2); g.add(w);
    // Poké Mart stall
    const mart = new THREE.Group(); mart.position.copy(MART);
    const counter = new THREE.Mesh(G.box, toon("#e8e0d0")); counter.scale.set(4, 1.1, 1.4); counter.position.y = 0.55; mart.add(counter);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(G.box, toon("#3a6ad8")); p.scale.set(0.25, 3.2, 0.25); p.position.set(s * 1.9, 1.6, 0); mart.add(p); }
    for (let i = 0; i < 6; i++) { const st = new THREE.Mesh(G.box, toon(i & 1 ? "#ffffff" : "#3a8ae8")); st.scale.set(0.72, 0.25, 2); st.position.set(-1.8 + i * 0.72, 3.3, 0); st.rotation.x = 0.25; mart.add(st); }
    const msign = new THREE.Mesh(G.box, toon("#3a8ae8")); msign.scale.set(2.6, 0.7, 0.15); msign.position.set(0, 4, 0.6); mart.add(msign);
    g.add(mart); this.mart = mart;
    // free chest
    const chest = new THREE.Group(); chest.position.copy(CHEST);
    const cb = new THREE.Mesh(G.box, toon("#c8642a")); cb.scale.set(1.3, 0.8, 0.9); cb.position.y = 0.4; chest.add(cb);
    const lid = new THREE.Mesh(G.box, toon("#e8303a")); lid.scale.set(1.36, 0.35, 0.95); lid.position.y = 0.95; chest.add(lid);
    const band = new THREE.Mesh(G.box, toon("#ffd23d", { emissive: new THREE.Color("#ffd23d"), emissiveIntensity: 0.2 })); band.scale.set(0.25, 1.22, 0.96); band.position.y = 0.6; chest.add(band);
    g.add(chest); this.chest = chest; this.chestLid = lid;
    // Pokédex board
    const dex = new THREE.Group(); dex.position.copy(DEX);
    const bd = new THREE.Mesh(G.box, toon("#e8303a")); bd.scale.set(3.4, 2.2, 0.25); bd.position.y = 2; dex.add(bd);
    const sc = new THREE.Mesh(G.box, toon("#8ae8ff", { emissive: new THREE.Color("#4ac0e8"), emissiveIntensity: 0.4 })); sc.scale.set(2.8, 1.6, 0.1); sc.position.set(0, 2, -0.15); dex.add(sc);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(G.box, toon("#2a2a3a")); p.scale.set(0.2, 1.2, 0.2); p.position.set(s * 1.3, 0.6, 0); dex.add(p); }
    dex.rotation.y = Math.PI; g.add(dex); this.dex = dex;
    // training range: a stand mark + the target on a post (target look = your best target)
    const mark = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.08, 24), toon("#ffffff")); mark.position.copy(TRAIN.stand).setY(0.04); g.add(mark);
    const tg = new THREE.Group(); tg.position.copy(TRAIN.target);
    const tpost = new THREE.Mesh(G.box, post); tpost.scale.set(0.3, 1.6, 0.3); tpost.position.y = 0.8; tg.add(tpost);
    this.targetRings = [];
    for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.CylinderGeometry(1.2 - i * 0.38, 1.2 - i * 0.38, 0.14 + i * 0.03, 24), toon(i === 1 ? "#ffffff" : "#e8303a")); r.rotation.x = Math.PI / 2; r.position.y = 2.2; r.position.z = 0.02 * i; tg.add(r); this.targetRings.push(r); }
    g.add(tg); this.target = tg;
    g.traverse((o) => { if (o.isMesh) { o.castShadow = !!this.gfx.shadows; o.receiveShadow = true; } });
    this.add(g); this.ranchG = g;
  }
  setTarget(color) { if (this.tint) { this.tint.children[0].material.color.set(color); return; } this.targetRings[0].material.color.set(color); this.targetRings[2].material.color.set(color); }

  buildAir() {
    const n = Math.round(500 * this.gfx.particles), p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) p.set([(Math.random() - 0.5) * 80, Math.random() * 20, -Math.random() * 80], i * 3);
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(p, 3));
    this.airU = { col: { value: new THREE.Color("#ffffff") }, size: { value: 0.2 } };
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.airU,
      vertexShader: `uniform float size; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * 320.0 / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 col; void main(){ float r = length(gl_PointCoord - 0.5); if (r > 0.5) discard; gl_FragColor = vec4(col, smoothstep(0.5, 0.1, r) * 0.85); }` });
    this.air = this.add(new THREE.Points(geo, mat)); this.air.frustumCulled = false; this.airN = n;
  }

  // per frame: lookZ = the depth the camera looks at (picks the mood), camPos = camera position (ambient particles follow it)
  update(dt, lookZ, camPos) {
    this.t += dt; const t = this.t, ws = biomeWeights(Math.min(0, lookZ));
    const top = new THREE.Color(0, 0, 0), bot = new THREE.Color(0, 0, 0), fog = new THREE.Color(0, 0, 0), sun = new THREE.Color(0, 0, 0), tmp = new THREE.Color();
    let air = null, aw = 0, dark = 0, stars = 0;
    for (const [i, w] of ws) {
      const B = C.BIOMES[i];
      top.add(tmp.set(B.sky[0]).multiplyScalar(w)); bot.add(tmp.set(B.sky[1]).multiplyScalar(w)); fog.add(tmp.set(B.fog).multiplyScalar(w)); sun.add(tmp.set(B.sun).multiplyScalar(w));
      if (w > aw) { aw = w; air = AIR[B.mood]; }
      if (["cave", "ghost", "void", "ultra"].includes(B.mood)) { dark += w; stars += w; }
    }
    this.skyU.top.value.lerp(top, Math.min(1, dt * 3)); this.skyU.bot.value.lerp(bot, Math.min(1, dt * 3)); this.skyU.t.value = t; this.skyU.stars.value += (stars - this.skyU.stars.value) * Math.min(1, dt * 3);
    this.scene.fog.color.lerp(fog, Math.min(1, dt * 3));
    this.sun.color.lerp(sun, Math.min(1, dt * 3)); this.sun.intensity += ((2.3 - dark * 0.55) - this.sun.intensity) * Math.min(1, dt * 3);
    this.hemi.intensity += ((1.5 - dark * 0.15) - this.hemi.intensity) * Math.min(1, dt * 3);
    this.sky.position.copy(camPos);
    this.sun.position.set(camPos.x + 30, 60, camPos.z + 25); this.sun.target.position.set(camPos.x, 0, camPos.z - 8);
    const nextI = this.gates.find((x) => !x.open)?.i ?? 99;
    for (const G of this.gates) { G.g.visible = G.i <= nextI; G.u.t.value = t; G.u.a.value += ((G.open ? 0 : 1) - G.u.a.value) * Math.min(1, dt * 2); G.wall.visible = G.u.a.value > 0.02; }
    // ambient particles: a box around the camera, recycled
    if (air) {
      this.airU.col.value.set(air[0]); this.airU.size.value = air[1];
      const p = this.air.geometry.attributes.position.array, fall = air[2], sw = air[3];
      for (let i = 0; i < this.airN; i++) {
        const k = i * 3; p[k + 1] -= fall * dt; p[k] += Math.sin(t * 0.7 + i) * sw * dt;
        if (p[k + 1] < -1 || p[k + 1] > 22 || Math.abs(p[k] - camPos.x) > 40 || p[k + 2] > camPos.z + 4 || p[k + 2] < camPos.z - 84) {
          p[k] = camPos.x + (Math.random() - 0.5) * 80; p[k + 2] = camPos.z - Math.random() * 80; p[k + 1] = fall > 0 ? 18 + Math.random() * 4 : Math.random() * 3;
        }
      }
      this.air.geometry.attributes.position.needsUpdate = true;
    }

  }
  dispose() {
    for (const o of this.objs) { o.removeFromParent(); o.traverse?.((c) => { c.geometry?.dispose?.(); const m = c.material; (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => { x.map?.dispose(); x.dispose(); }); }); }
    for (const G of this.gates) G.tex.dispose();
    this.objs = [];
  }
}
