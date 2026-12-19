// Lobby island v2 viewer (island.html). Model: public/models/island2.glb, built by blender/island2.py (isl_build + isl_export).
// Look = the game's art style: toon ramp + ink outlines, sunset sky, sea of clouds, plus the island's own animated
// surfaces (portal swirl, waterfalls, net, crystal, lanterns, banners, petals). Views: Reference (LOBBY_26 framing), Spawn,
// Top, Under, Walk (WASD + drag to look, no pointer lock).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { popMaterial, popExtras, popHud, popSkyColors } from "./pop.js";

// Map 1 "Storybook" (default) = toon + ink after LOBBY_26; Map 2 "Pop" (?map=pop) = hit-Roblox-game style, see pop.js
const MAP = new URLSearchParams(location.search).get("map") === "pop" ? "pop" : "story";
const POP = MAP === "pop";

const BASE = import.meta.env.BASE_URL;
const SUN_DIR = POP ? new THREE.Vector3(0.45, 0.55, -0.7).normalize() : new THREE.Vector3(0.78, 0.1, -0.62).normalize();   // storybook: low sun, back right (LOBBY_26)
const LIGHT_DIR = POP ? new THREE.Vector3(0.4, 0.8, 0.45).normalize() : new THREE.Vector3(0.55, 0.62, -0.56).normalize();  // pop: midday, front-lit
const INK = new THREE.Color("#3a2840");

// ------------------------------------------------------------------ renderer / scene
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = POP ? new THREE.Fog("#9fd2ff", 260, 1100) : new THREE.Fog("#f2c3b4", 110, 620);
if (POP) { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92; }
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 3000);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.35, 0.45, 1.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const clock = { t: 0 };
const U = { uTime: { value: 0 } };   // shared time uniform

// ------------------------------------------------------------------ toon ramp + outline
function ramp() {
  const d = new Uint8Array([88, 150, 205, 255]);
  const t = new THREE.DataTexture(d, d.length, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
}
const RAMP = ramp();
const outlineMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: { uWidth: { value: 0.0045 }, uColor: { value: INK }, uAspect: { value: innerWidth / innerHeight } },
  vertexShader: `uniform float uWidth; uniform float uAspect;
    void main() {
      vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      vec3 n = normalize(normalMatrix * normal);
      vec2 off = normalize((projectionMatrix * vec4(n, 0.0)).xy + 1e-5);
      off.x /= uAspect;
      clip.xy += off * uWidth * clip.w * min(1.0, 22.0 / max(clip.w, 1.0));
      gl_Position = clip;
    }`,
  fragmentShader: `uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, 1.0); }`,
});

// ------------------------------------------------------------------ sky + sun + clouds
function buildSky() {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: SUN_DIR }, pal: { value: (() => { const P = POP ? popSkyColors() : null; return P ? [P.top, P.mid, P.warm, P.hor, P.below].map((c) => new THREE.Vector3(...c)) : [[0.32, 0.36, 0.72], [0.62, 0.55, 0.85], [0.98, 0.72, 0.62], [1.0, 0.84, 0.62], [0.86, 0.66, 0.78]].map((c) => new THREE.Vector3(...c)); })() } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 sunDir; uniform vec3 pal[5]; varying vec3 vDir;
      void main(){
        float y = vDir.y;
        vec3 top = pal[0], mid = pal[1], warm = pal[2], hor = pal[3], below = pal[4];
        vec3 c = mix(hor, warm, smoothstep(0.0, 0.1, y));
        c = mix(c, mid, smoothstep(0.08, 0.32, y));
        c = mix(c, top, smoothstep(0.3, 0.85, y));
        c = y < 0.0 ? mix(hor, below, smoothstep(0.0, 0.2, -y)) : c;
        float s = max(dot(vDir, sunDir), 0.0);
        c = mix(c, ${POP ? "vec3(0.9, 0.97, 1.0)" : "vec3(1.0, 0.86, 0.6)"}, pow(s, 6.0) * ${POP ? "0.25" : "0.45"});   // warm half of the sky
        c += vec3(1.0, 0.9, 0.7) * pow(s, 60.0) * 0.5;                  // glow
        c = mix(c, vec3(1.0, 0.97, 0.86), smoothstep(0.9965, 0.9975, s)); // sun disc
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  sky.renderOrder = -10;
  scene.add(sky);
}

function cloudTex(seed) {
  const c = document.createElement("canvas"); c.width = 512; c.height = 256;
  const x = c.getContext("2d");
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const puffs = [];
  for (let i = 0; i < 16; i++) puffs.push([80 + r() * 350, 170 - Math.sin((i / 15) * Math.PI) * (60 + r() * 25) + r() * 15, 34 + r() * 52]);
  for (const [cx, cy, rr] of puffs) { x.fillStyle = "#c9a8cf"; x.beginPath(); x.arc(cx + 6, cy + 14, rr, 0, 7); x.fill(); }
  for (const [cx, cy, rr] of puffs) { x.fillStyle = "#f6dde0"; x.beginPath(); x.arc(cx, cy, rr * 0.93, 0, 7); x.fill(); }
  for (const [cx, cy, rr] of puffs) { x.fillStyle = "#fff1dc"; x.beginPath(); x.arc(cx - 10, cy - 14, rr * 0.56, 0, 7); x.fill(); }
  x.globalCompositeOperation = "destination-in";
  const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, "#000"); g.addColorStop(0.8, "#000"); g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g; x.fillRect(0, 0, 512, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function buildClouds() {
  const texs = [cloudTex(7), cloudTex(19), cloudTex(41)];
  let s = 3; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const sprite = (x, y, z, w, op, tint) => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: texs[(r() * 3) | 0], transparent: true, depthWrite: false, opacity: op, color: tint }));
    m.position.set(x, y, z); m.scale.set(w, w * 0.5, 1); scene.add(m); return m;
  };
  for (let i = 0; i < 70; i++) {          // sea of clouds under the island
    const a = r() * Math.PI * 2, d = 25 + r() * 320;
    sprite(Math.cos(a) * d, -30 - r() * 22 + d * 0.02, Math.sin(a) * d, 60 + r() * 90, 0.95, POP ? "#ffffff" : "#ffe8e6");
  }
  for (let i = 0; i < 34; i++) {          // horizon band
    const a = r() * Math.PI * 2, d = 420 + r() * 300;
    sprite(Math.cos(a) * d, -10 + r() * 60, Math.sin(a) * d, 160 + r() * 160, 0.85, POP ? "#f4fbff" : "#ffe0d8");
  }
  for (let i = 0; i < 10; i++) {          // a few close puffs drifting around the cliff
    const a = r() * Math.PI * 2, d = 48 + r() * 30;
    sprite(Math.cos(a) * d, -6 - r() * 12, Math.sin(a) * d, 14 + r() * 12, 0.9, POP ? "#ffffff" : "#fff0ec");
  }
}

// ------------------------------------------------------------------ special materials
const portalMat = new THREE.ShaderMaterial({
  uniforms: U, side: THREE.DoubleSide,
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform float uTime; varying vec2 vUv;
    void main(){
      vec2 p = vec2(vUv.x, 1.0 - vUv.y) - vec2(0.5, 0.62);
      float r = length(p), a = atan(p.y, p.x);
      float s1 = sin(a * 3.0 + r * 16.0 - uTime * 2.2);
      float s2 = sin(a * 5.0 - r * 34.0 + uTime * 3.1);
      vec3 deep = vec3(0.22, 0.07, 0.48), mid = vec3(0.68, 0.26, 0.95), hot = vec3(1.0, 0.72, 1.0), gold = vec3(1.0, 0.8, 0.45);
      vec3 c = mix(deep, mid, smoothstep(-0.2, 0.9, s1));
      c = mix(c, hot, smoothstep(0.75, 1.0, s2) * 0.55);
      c = mix(c, gold, smoothstep(0.92, 1.0, s1) * 0.35 * smoothstep(0.1, 0.45, r));
      c += hot * smoothstep(0.28, 0.0, r) * 1.3;
      gl_FragColor = vec4(c * 1.35, 1.0);
    }`,
});
const waterMat = new THREE.ShaderMaterial({
  uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform float uTime; varying vec2 vUv;
    float h(float n){ return fract(sin(n) * 43758.5453); }
    void main(){
      float d = 1.0 - vUv.y;                         // metres/3 down the fall (glTF flips V)
      float lane = floor(vUv.x * 14.0);
      float f = fract(d * 0.9 - uTime * (1.1 + h(lane) * 0.5) + h(lane + 7.0));
      float streak = smoothstep(0.0, 0.25, f) * smoothstep(1.0, 0.45, f);
      float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
      vec3 c = mix(vec3(0.45, 0.7, 0.92), vec3(0.95, 0.98, 1.0), streak * 0.65 + smoothstep(0.35, 0.0, d) * 0.5);
      float a = (0.45 + 0.4 * streak) * edge * smoothstep(8.0, 4.5, d);
      gl_FragColor = vec4(c * 0.92, a);
    }`,
});
const netMat = new THREE.ShaderMaterial({
  side: THREE.DoubleSide, transparent: true,
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `varying vec2 vUv;
    void main(){
      vec2 g = abs(fract(vUv) - 0.5);
      float w = fwidth(vUv.x) * 1.2;
      float line = 1.0 - smoothstep(0.42 - w, 0.5 - w * 0.2, max(g.x, g.y)) ;
      float a = 1.0 - line;
      if (a < 0.05) discard;
      gl_FragColor = vec4(vec3(0.96, 0.95, 0.98), a * 0.9);
    }`,
});
const crystalMat = new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform float uTime; varying vec3 vN; varying vec3 vV;
    void main(){
      float f = pow(1.0 - abs(dot(vN, vV)), 2.0);
      vec3 c = mix(vec3(0.3, 0.65, 1.0), vec3(0.85, 0.97, 1.0), f + 0.25 * max(vN.y, 0.0));
      c *= 1.25 + 0.2 * sin(uTime * 1.7);
      gl_FragColor = vec4(c, 1.0);
    }`,
});

// procedural surface texture (world-space, so no UVs needed): grain, speckles, cracks, strata, moss, blades, bark, wood, weave
const TEX = { uTexOn: { value: 1 } };
const TEX_GLSL = `
uniform float uTexOn; varying vec3 vWP; varying vec3 vWN;
float th(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float tn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(th(i), th(i + vec3(1,0,0)), f.x), mix(th(i + vec3(0,1,0)), th(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(th(i + vec3(0,0,1)), th(i + vec3(1,0,1)), f.x), mix(th(i + vec3(0,1,1)), th(i + vec3(1,1,1)), f.x), f.y), f.z); }
float tf(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * tn(p); p *= 2.03; a *= 0.5; } return s; }
float tcell(vec3 p){ vec3 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(x, y, z); vec3 o = vec3(th(i + g), th(i + g + 11.1), th(i + g + 23.7));
    float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  return d2 - d1; }
vec3 texApply(vec3 c){
  vec3 p = vWP, n = normalize(vWN);
  float g = tf(p * 1.3);
#if TEXK == 1      // cliff rock: big tone patches, strata, cracks, speckle, moss on ledges, darker toward the bottom
  float crack = (1.0 - smoothstep(0.0, 0.05, tcell(p * 0.7))) * smoothstep(0.42, 0.6, tf(p * 0.4 + 3.0));
  float band = 0.5 + 0.5 * sin(p.y * 4.2 + g * 3.0);
  c *= (0.78 + 0.36 * g) * (0.93 + 0.07 * band) * (0.9 + 0.12 * tn(p * 16.0)) * (1.0 - 0.45 * crack);
  c = mix(c, vec3(0.42, 0.56, 0.3) * (0.8 + 0.3 * g), smoothstep(0.55, 0.8, n.y) * smoothstep(0.45, 0.6, tf(p * 0.8)) * 0.85);
#elif TEXK == 2    // dressed masonry: fine grain, chips, hairline cracks, moss creeping on tops
  float crack = (1.0 - smoothstep(0.0, 0.035, tcell(p * 1.6))) * smoothstep(0.5, 0.65, tf(p * 0.7 + 5.0));
  float chip = smoothstep(0.78, 0.85, tn(p * 9.0));
  c *= (0.84 + 0.26 * g) * (0.92 + 0.1 * tn(p * 22.0)) * (1.0 - 0.4 * crack) * (1.0 - 0.18 * chip);
  c = mix(c, vec3(0.4, 0.55, 0.28), smoothstep(0.7, 0.9, n.y) * smoothstep(0.55, 0.7, tf(p * 1.1)) * 0.8);
#elif TEXK == 3    // plaza slabs: warm tone drift, dark + light speckles, hairline cracks, worn lighter centre path
  float crack = (1.0 - smoothstep(0.0, 0.03, tcell(p * 1.1))) * smoothstep(0.55, 0.7, tf(p * 0.5 + 9.0));
  float sp = tn(p * 34.0);
  c *= (0.86 + 0.24 * g) * (1.0 - 0.14 * smoothstep(0.75, 0.9, sp)) * (1.0 + 0.08 * smoothstep(0.1, 0.0, sp)) * (1.0 - 0.38 * crack);
  c = mix(c, c * vec3(1.06, 0.95, 1.0), smoothstep(0.55, 0.75, tf(p * 0.25)) * 0.6);
#elif TEXK == 4    // grass: blade streaks + sun-bleached / dark patches
  float bl = tn(vec3(p.x * 30.0, p.y * 3.0, p.z * 30.0));
  c *= (0.8 + 0.35 * g) * (0.85 + 0.25 * bl);
  c = mix(c, c * vec3(1.15, 1.08, 0.7), smoothstep(0.6, 0.75, tf(p * 0.5)) * 0.6);
#elif TEXK == 5    // bark: vertical fissures
  float f = tn(vec3(p.x * 9.0, p.y * 1.2, p.z * 9.0));
  c *= (0.75 + 0.35 * g) * (0.7 + 0.45 * smoothstep(0.25, 0.6, f));
#elif TEXK == 6    // blossom: petal clusters, lighter tips, darker gaps
  float d = tn(p * 7.0), d2 = tn(p * 19.0);
  c *= (0.88 + 0.22 * d) * (0.9 + 0.18 * d2);
  c = mix(c, vec3(1.0, 0.92, 0.96), smoothstep(0.78, 0.92, d2) * 0.5);
#elif TEXK == 7    // painted court: brushed paint + scuffs
  c *= (0.94 + 0.1 * tn(vec3(p.x * 2.0, 0.0, p.z * 40.0))) * (1.0 - 0.12 * smoothstep(0.7, 0.85, tf(p * 3.0)));
#elif TEXK == 8    // wood grain
  float r = sin((p.x + p.z) * 26.0 + g * 6.0);
  c *= (0.85 + 0.15 * r) * (0.88 + 0.2 * g);
#elif TEXK == 9    // woven cloth
  c *= 0.92 + 0.08 * sin(p.x * 160.0) * sin(p.y * 160.0) + 0.1 * (g - 0.5);
#elif TEXK == 10   // brushed gold
  c *= 0.85 + 0.35 * tn(vec3(p.x * 50.0, p.y * 3.0, p.z * 50.0));
#endif
  return c;
}`;
function texture(mat, k) {
  if (!k) return mat;
  mat.defines = { ...(mat.defines || {}), TEXK: k };
  mat.customProgramCacheKey = () => "tex" + k;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTexOn = TEX.uTexOn;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP; varying vec3 vWN;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + TEX_GLSL)
      .replace("#include <color_fragment>", "#include <color_fragment>\nif (uTexOn > 0.5) diffuseColor.rgb = texApply(diffuseColor.rgb);");
  };
  return mat;
}
const TEX_OF = (n) =>
  /^(IslandCliff|IslandSpikes|IslandCore|Spires)$/.test(n) || /^Islet\d+Stone$/.test(n) ? 1 :
  /^(RimWall|ShrineStone|CourtStone)$/.test(n) ? 2 : n === "Plaza" ? 3 :
  /^(IslandTop|Bushes)$/.test(n) || /^Islet\d+Top$/.test(n) ? 4 : /Trunk$/.test(n) ? 5 : /Blossom$/.test(n) ? 6 :
  n === "CourtFloor" ? 7 : n === "CourtWood" ? 8 : n === "Banner" ? 9 : /Gold/.test(n) ? 10 : 0;

function toon(src, extra = {}) {
  return new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: RAMP, ...extra, name: src.name });
}

// which material names get which treatment
const NO_OUTLINE = new Set(["CourtFloor", "CourtGlow", "Petals", "Flowers", "CourtLines", "Net", "Portal", "Waterfalls", "LanternGlow", "Crystal", "Leaves", "IslandCore", "NetGold", "RimGold", "ShrineGold", "Plaza"]);
const NO_SHADOW_CAST = new Set(["CourtFloor", "Petals", "Flowers", "CourtLines", "Net", "Portal", "Waterfalls", "Plaza", "IslandTop"]);

const outlines = [];
let banner = null;
const LANTERN_MAT = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.15, 0.6) });
function dress(root) {
  const meshes = [];
  root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    const n = o.name.replace(/[._]\d+$/, "");
    const mname = o.material?.name || "";
    o.castShadow = !NO_SHADOW_CAST.has(n);
    o.receiveShadow = true;
    if (n === "Portal") o.material = portalMat;
    else if (/Water/.test(n)) { o.material = waterMat; o.renderOrder = 2; }
    else if (n === "Net") o.material = netMat;
    else if (n === "Crystal") o.material = crystalMat;
    else if (n === "LanternGlow" || n === "CourtGlow") { o.material = LANTERN_MAT; }
    else if (/Gold/.test(n)) o.material = toon(o.material, { emissive: new THREE.Color(0.35, 0.2, 0.04) });
    else if (/Blossom$/.test(n) || n === "Petals") o.material = toon(o.material, { emissive: new THREE.Color(0.16, 0.06, 0.1), side: n === "Petals" ? THREE.DoubleSide : THREE.FrontSide });
    else if (n === "Flowers") o.material = toon(o.material, { side: THREE.DoubleSide, emissive: new THREE.Color(0.08, 0.08, 0.06) });
    else if (n === "Banner") { o.material = toon(o.material, { side: THREE.DoubleSide }); banner = o; }
    else o.material = toon(o.material);
    if (POP && o.material.isMeshToonMaterial) { const pm = popMaterial(o, n); if (pm) o.material = pm; }
    if (!o.geometry.attributes.color) o.material.vertexColors = false;
    if (o.material.isMeshToonMaterial) texture(o.material, TEX_OF(n));
    if (!POP && !NO_OUTLINE.has(n) && !/Water$/.test(n)) {
      const ol = new THREE.Mesh(o.geometry, outlineMat);
      ol.userData.outline = true; ol.castShadow = false; ol.receiveShadow = false;
      o.add(ol); outlines.push(ol);
    }
  }
}

// banners wave a little (CPU: ~100 verts); amplitude grows with distance below the top of each banner
function bannerPrep(o) {
  const p = o.geometry.attributes.position;
  const base = Float32Array.from(p.array);
  const tops = {};
  for (let i = 0; i < p.count; i++) { const k = base[i * 3] < 0 ? "L" : "R"; tops[k] = Math.max(tops[k] ?? -1e9, base[i * 3 + 1]); }
  return { base, tops };
}
function bannerTick(o, B, t) {
  const p = o.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = B.base[i * 3], y = B.base[i * 3 + 1];
    const amp = Math.min(1, (B.tops[x < 0 ? "L" : "R"] - y) / 4.5);
    p.array[i * 3 + 2] = B.base[i * 3 + 2] + amp * amp * 0.22 * Math.sin(t * 1.9 + y * 1.4 + x * 0.8);
    p.array[i * 3] = x + amp * 0.05 * Math.sin(t * 1.3 + y);
  }
  p.needsUpdate = true; o.geometry.computeVertexNormals();
}

// ------------------------------------------------------------------ falling petals + motes
function petalTex() {
  const c = document.createElement("canvas"); c.width = c.height = 32;
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.beginPath(); x.ellipse(16, 16, 12, 6.5, 0.6, 0, 7); x.fill();
  return new THREE.CanvasTexture(c);
}
function dotTex() {
  const c = document.createElement("canvas"); c.width = c.height = 32;
  const x = c.getContext("2d"), g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, "#fff"); g.addColorStop(0.4, "rgba(255,255,255,.5)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}
const TREE = new THREE.Vector3(-11.6, 0, -5.6);      // blender (-11.6, 5.6) -> three (x, z = -y)
function makeParticles() {
  const NP = 140, pp = new Float32Array(NP * 3), seed = new Float32Array(NP);
  const reset = (i, top) => {
    pp[i * 3] = TREE.x + (Math.random() - 0.5) * 10; pp[i * 3 + 1] = top ? 5 + Math.random() * 6 : Math.random() * 11; pp[i * 3 + 2] = TREE.z + (Math.random() - 0.5) * 10;
  };
  for (let i = 0; i < NP; i++) { reset(i, false); seed[i] = Math.random() * 100; }
  const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(pp, 3));
  const petals = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.22, color: "#ffb3cb", map: petalTex(), transparent: true, depthWrite: false, alphaTest: 0.25 }));
  scene.add(petals);
  const NM = 120, mp = new Float32Array(NM * 3);
  for (let i = 0; i < NM; i++) { mp[i * 3] = (Math.random() - 0.5) * 34; mp[i * 3 + 1] = Math.random() * 9; mp[i * 3 + 2] = (Math.random() - 0.5) * 34; }
  const mg = new THREE.BufferGeometry(); mg.setAttribute("position", new THREE.BufferAttribute(mp, 3));
  const motes = new THREE.Points(mg, new THREE.PointsMaterial({ size: 0.14, color: "#ffe1a0", map: dotTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(motes);
  return (dt, t) => {
    for (let i = 0; i < NP; i++) {
      pp[i * 3] += (0.8 + Math.sin(t + seed[i]) * 0.5) * dt;
      pp[i * 3 + 1] -= (0.55 + (seed[i] % 1) * 0.35) * dt;
      pp[i * 3 + 2] += Math.sin(t * 0.7 + seed[i] * 3) * dt * 0.6;
      if (pp[i * 3 + 1] < 0.1) reset(i, true);
    }
    pg.attributes.position.needsUpdate = true;
    for (let i = 0; i < NM; i++) { mp[i * 3 + 1] += dt * 0.25; if (mp[i * 3 + 1] > 9) mp[i * 3 + 1] = 0; }
    mg.attributes.position.needsUpdate = true;
    motes.material.opacity = 0.55 + Math.sin(t * 2) * 0.25;
  };
}

// ------------------------------------------------------------------ lights
scene.add(POP ? new THREE.HemisphereLight("#bfe0ff", "#7fae6a", 0.85) : new THREE.HemisphereLight("#c9c6ff", "#a07c8a", 1.1));
const sun = POP ? new THREE.DirectionalLight("#fff3df", 2.3) : new THREE.DirectionalLight("#ffd2a0", 2.4);
sun.position.copy(LIGHT_DIR).multiplyScalar(60);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 160 });
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
scene.add(sun);
const fill = new THREE.DirectionalLight("#9fb8ff", 0.5); fill.position.set(-30, 10, 30); scene.add(fill);

buildSky();
buildClouds();
const tickParticles = makeParticles();
let tickPop = null;
if (POP) document.fonts.load("170px 'Lilita One'").catch(() => {}).finally(() => { tickPop = popExtras(scene); popHud(); });   // signs are canvas text: wait for the font

// ------------------------------------------------------------------ views
const VIEWS = {
  Reference: { pos: [13, 8.5, 31], tgt: [-2, 3, -4], fov: 50 },
  Spawn: { pos: [0, 1.7, 14], tgt: [0, 2.2, -6], fov: 60 },
  Court: { pos: [0.5, 6.5, 11], tgt: [-7.6, 0.4, 3.4], fov: 50 },
  Top: { pos: [0, 52, 8], tgt: [0, 0, 0], fov: 45 },
  Under: { pos: [30, -14, 30], tgt: [0, -6, 0], fov: 45 },
};
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.maxDistance = 220;
let mode = "Reference";
const walk = { on: false, yaw: 0, pitch: 0, pos: new THREE.Vector3(0, 0, 14), keys: {} };
function setView(name) {
  mode = name;
  walk.on = name === "Walk";
  controls.enabled = !walk.on;
  if (walk.on) {
    walk.pos.set(0, 0, 14); walk.yaw = 0; walk.pitch = -0.05; camera.fov = 70;
  } else {
    const v = VIEWS[name];
    camera.position.set(...v.pos); controls.target.set(...v.tgt); camera.fov = v.fov;
  }
  camera.updateProjectionMatrix();
  for (const b of hud.querySelectorAll("button[data-v]")) b.classList.toggle("on", b.dataset.v === name);
  tip.textContent = walk.on ? "Walk: WASD to move, Shift to run, drag the mouse to look." : "Drag to orbit, right-drag to pan, wheel to zoom.";
}
addEventListener("keydown", (e) => (walk.keys[e.code] = true));
addEventListener("keyup", (e) => (walk.keys[e.code] = false));
let drag = null;
renderer.domElement.addEventListener("pointerdown", (e) => { if (walk.on) drag = [e.clientX, e.clientY]; });
addEventListener("pointerup", () => (drag = null));
addEventListener("pointermove", (e) => {
  if (!walk.on || !drag) return;
  walk.yaw -= (e.clientX - drag[0]) * 0.004; walk.pitch = Math.max(-1.2, Math.min(1.2, walk.pitch - (e.clientY - drag[1]) * 0.004));
  drag = [e.clientX, e.clientY];
});
const ray = new THREE.Raycaster(), ground = [];
function walkTick(dt) {
  const k = walk.keys, sp = (k.ShiftLeft || k.ShiftRight ? 9 : 4.5) * dt;
  const f = new THREE.Vector3(-Math.sin(walk.yaw), 0, -Math.cos(walk.yaw)), r = new THREE.Vector3(-f.z, 0, f.x);
  const mv = new THREE.Vector3();
  if (k.KeyW) mv.add(f); if (k.KeyS) mv.sub(f); if (k.KeyD) mv.add(r); if (k.KeyA) mv.sub(r);
  if (mv.lengthSq()) walk.pos.addScaledVector(mv.normalize(), sp);
  const R = Math.hypot(walk.pos.x, walk.pos.z); if (R > 15.6) walk.pos.multiplyScalar(15.6 / R);
  ray.set(new THREE.Vector3(walk.pos.x, 30, walk.pos.z), new THREE.Vector3(0, -1, 0));
  const hit = ray.intersectObjects(ground, false)[0];
  const gy = hit ? hit.point.y : 0;
  walk.pos.y += (gy - walk.pos.y) * Math.min(1, dt * 12);
  camera.position.set(walk.pos.x, walk.pos.y + 1.7, walk.pos.z);
  camera.rotation.set(walk.pitch, walk.yaw, 0, "YXZ");
}

// ------------------------------------------------------------------ HUD
const hud = document.getElementById("hud"), tip = document.getElementById("tip");
for (const [k, label] of [["story", "Map 1: Storybook"], ["pop", "Map 2: Pop"]]) {
  const b = document.createElement("button"); b.textContent = label; b.classList.toggle("on", MAP === k);
  b.onclick = () => { if (MAP !== k) location.search = k === "pop" ? "?map=pop" : ""; };
  hud.append(b);
}
for (const v of [...Object.keys(VIEWS), "Walk"]) {
  const b = document.createElement("button"); b.textContent = v; b.dataset.v = v; b.onclick = () => setView(v); hud.append(b);
}
const toggles = { Textures: true, Outlines: true, Bloom: true, Shadows: true };
for (const k of Object.keys(toggles)) {
  const b = document.createElement("button"); b.textContent = k; b.classList.add("on");
  b.onclick = () => {
    toggles[k] = !toggles[k]; b.classList.toggle("on", toggles[k]);
    if (k === "Outlines") for (const o of outlines) o.visible = toggles[k];
    if (k === "Shadows") { sun.castShadow = toggles[k]; }
    if (k === "Textures") TEX.uTexOn.value = toggles[k] ? 1 : 0;
  };
  hud.append(b);
}

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  outlineMat.uniforms.uAspect.value = innerWidth / innerHeight;
});

// ------------------------------------------------------------------ load + loop
let bannerB = null;
new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(BASE + "models/island2.glb?v=" + Date.now(), (g) => {
  dress(g.scene);
  scene.add(g.scene);
  g.scene.traverse((o) => { if (o.isMesh && !o.userData.outline && /^(Plaza|ShrineStone|IslandTop|RimWall)/.test(o.name)) ground.push(o); });
  if (banner) bannerB = bannerPrep(banner);
  document.getElementById("load").remove();
  window.__island = { scene, camera, setView, renderer };
}, undefined, (e) => { document.getElementById("load").textContent = "Could not load models/island2.glb: " + e.message; });

setView("Reference");
let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  clock.t += dt; U.uTime.value = clock.t;
  if (walk.on) walkTick(dt); else controls.update();
  tickParticles(dt, clock.t);
  if (tickPop) tickPop(dt, clock.t);
  if (banner && bannerB) bannerTick(banner, bannerB, clock.t);
  LANTERN_MAT.color.setRGB(1.6 + Math.sin(clock.t * 7) * 0.08 + Math.sin(clock.t * 13) * 0.05, 1.15, 0.6);
  if (toggles.Bloom) composer.render(); else renderer.render(scene, camera);
});
