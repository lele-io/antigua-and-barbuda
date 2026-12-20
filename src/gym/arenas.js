// Gym Challenge arenas: one original gym per type (same shape as bossarena.js buildBossArena: { sun, objs, court, update(dt), dispose() }).
// Hero pieces come from Blender (props.js gymProp: gym_props.glb, vertex colours + ink outlines); the rest is kit primitives.
// Court readability (brief): nothing tall inside |x| < 23, |z| < 16 (the orbit camera lives there), floors keep contrast with the white
// shuttle (the halo stays dark-ringed on the ice floor).
import * as THREE from "three";
import { getModel, toonRamp } from "../assets.js";
import { COURT } from "../shuttle.js";
import { kit } from "../domainprops.js";
import { gymProp } from "./props.js";
import { eliteArenas } from "../elite/arenas.js";

const { M, GLOW, box, cyl, ball, cone, at, around, rr, canvasTex } = kit;

function skyDome(top, hor, bot) {
  return new THREE.Mesh(new THREE.SphereGeometry(470, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, hor: { value: new THREE.Color(hor) }, bot: { value: new THREE.Color(bot) } },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top, hor, bot; varying vec3 vD; void main(){ float y = vD.y; vec3 c = y > 0.0 ? mix(hor, top, smoothstep(0.0, 0.55, y)) : mix(hor, bot, smoothstep(0.0, 0.2, -y)); gl_FragColor = vec4(c, 1.0); }`,
  }));
}
// animated liquid (water / lava): two scrolling noise layers, flat colour bands (toon look)
function liquid(r, a, b, speed, glow) {
  const mat = new THREE.ShaderMaterial({ fog: true, toneMapped: !glow,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { t: { value: 0 }, a: { value: new THREE.Color(a) }, b: { value: new THREE.Color(b) }, sp: { value: speed } }]),
    vertexShader: `varying vec2 vW; #include <fog_pars_vertex>
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition; #include <fog_vertex> }`.replace(/#include/g, "\n#include").replace(/}$/, "\n}"),
    fragmentShader: `uniform float t, sp; uniform vec3 a, b; varying vec2 vW; #include <fog_pars_fragment>
      float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); }
      void main(){ float v = n(vW * 0.35 + vec2(t * sp, t * sp * 0.6)) * 0.6 + n(vW * 0.9 - vec2(t * sp * 1.3, 0.0)) * 0.4; float band = floor(v * 4.0) / 3.0;
        gl_FragColor = vec4(mix(a, b, band), 1.0); #include <fog_fragment> }`.replace(/#include/g, "\n#include").replace(/}$/, "\n}") });
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 64), mat); m.rotation.x = -Math.PI / 2; m.userData.liquid = mat; return m;
}
const tiles = (c1, c2, n = 8, line = "rgba(0,0,0,0.18)") => { const t = canvasTex(256, 256, (x, w) => { const s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = (i + j) % 2 ? c1 : c2; x.fillRect(i * s, j * s, s, s); } x.strokeStyle = line; x.lineWidth = 2; for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, w); x.moveTo(0, i * s); x.lineTo(w, i * s); x.stroke(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const floorMesh = (w, d, map, color = "#ffffff", y = -0.02) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshToonMaterial({ color, map, gradientMap: toonRamp() })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; return m; };
// the arena edge most gyms share: a low trimmed plinth around the play area (stays under the camera line)
function plinth(g, col, trim, h = 0.35) {
  const W = COURT.arenaX + 0.8, D = COURT.arenaZ + 0.8;
  for (const s of [-1, 1]) { g.add(at(box(W * 2 + 1.6, h, 0.8, M(col)), 0, h / 2 - 0.02, s * D)); g.add(at(box(0.8, h, D * 2, M(col)), s * W, h / 2 - 0.02, 0)); }
  for (const s of [-1, 1]) { g.add(at(box(W * 2 + 1.7, 0.08, 0.9, M(trim, 0.3)), 0, h, s * D)); g.add(at(box(0.9, 0.08, D * 2 + 0.1, M(trim, 0.3)), s * W, h, 0)); }
}
// stands with a crowd of little heads in team-ish colours, on two long sides (low enough for the camera)
function stands(g, colA, colB, n = 360, r = 23) {
  const tier = M(colA), heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.32, 8, 6), new THREE.MeshToonMaterial({ gradientMap: toonRamp() }), n), m4 = new THREE.Matrix4(), col = new THREE.Color();
  for (const s of [-1, 1]) for (let t = 0; t < 5; t++) g.add(at(box(56, 0.9, 2.2, t % 2 ? tier : M(colB)), 0, 0.45 + t * 0.9, s * (r - 3 + t * 2.2)));
  for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, t = (i >> 1) % 5; m4.makeTranslation(rr(-26, 26), 1.25 + t * 0.9, s * (r - 3 + t * 2.2)); heads.setMatrixAt(i, m4); heads.setColorAt(i, col.setHSL(rr(0, 1), 0.45, rr(0.35, 0.7))); }
  g.add(heads); return heads;
}

// ---------------------------------------------------------------- the gyms
const ARENAS = {
  gym_water: {   // indoor pool gym: the court is a tiled deck over the pool, floating platforms, fountains at the ends, glass roof far above
    sky: ["#7ac8ff", "#d8f4ff", "#2a6aa8"], fog: ["#9ad8ff", 70, 320], hemi: ["#e8fbff", "#2a6aa8", 1.9], light: ["#ffffff", 1.7], sun: [0.3, 0.9, 0.4],
    courtA: "#5ab0d8", courtB: "#4a9ccc", deck: ["#e8f6ff", "#cfe9f8"], liquid: ["#2a8ad8", "#7ad0ff", 0.05, false, -0.4],
    build(g, P) {
      for (const s of [-1, 1]) { P("GymFountain", s * 31, 0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 1.3); P("GymDivingBoard", s * 25, 0, s * 12, s > 0 ? Math.PI : 0); }
      around(10, 34, 46, (x, z, i) => P("GymBuoy", x, -0.2, z, i, 1.4));
      for (const [x, z] of [[-28, -20], [28, 20], [-30, 22], [30, -22]]) g.add(at(cyl(3.5, 3.6, 0.4, M("#f4fbff")), x, -0.1, z));   // floating platforms
      for (let i = -3; i <= 3; i++) g.add(at(box(0.6, 26, 0.6, M("#dfe8f0")), i * 14, 13, -46), at(box(0.6, 26, 0.6, M("#dfe8f0")), i * 14, 13, 46));   // roof frame, far
      g.add(at(box(90, 0.6, 0.6, M("#dfe8f0")), 0, 26, -46), at(box(90, 0.6, 0.6, M("#dfe8f0")), 0, 26, 46));
      stands(g, "#2a6aa8", "#f4fbff", 320, 25);
    },
  },
  gym_electric: {   // a power plant at dusk: grated deck, hazard-striped edge, Tesla pylons humming, generators, storm clouds
    sky: ["#1a1830", "#6a5a8a", "#1a1420"], fog: ["#3a3450", 60, 260], hemi: ["#fff4d0", "#4a4868", 2.3], light: ["#ffe9b0", 2.1], sun: [-0.5, 0.7, 0.3],
    courtA: "#4e5a70", courtB: "#465166", deck: ["#34363f", "#2e3038"], flicker: true,
    build(g, P) {
      plinth(g, "#2a2a30", "#ffd23d");
      for (let i = -4; i <= 4; i++) for (const s of [-1, 1]) g.add(at(box(2.4, 0.05, 0.5, M(i % 2 ? "#ffd23d" : "#1f1b24")), i * 4.8, 0.37, s * (COURT.arenaZ + 0.8)));
      for (const s of [-1, 1]) for (const z of [-12, 12]) P("GymPylon", s * 29, 0, z, 0, 1.2);
      for (const s of [-1, 1]) P("GymGenerator", s * 26, 0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 1.2);
      around(14, 40, 60, (x, z) => g.add(at(box(rr(6, 10), rr(8, 22), rr(6, 10), M("#2a2838")), x, 6, z)));   // plant buildings, far
      for (const s of [-1, 1]) { const c = at(cyl(0.08, 0.08, 60, M("#1a1a1a"), 5), 0, 9, s * 26); c.rotation.z = Math.PI / 2; g.add(c); }   // cables overhead, far to the sides
    },
  },
  gym_psychic: {   // a dark mirror hall: checker floor, spotlit pillars of mirror glass, floating orbs, warp pads in the corners
    sky: ["#0c0818", "#2a1440", "#0c0818"], fog: ["#1a0c28", 40, 200], hemi: ["#ffd8ff", "#2a1440", 1.4], light: ["#ffe0ff", 1.5], sun: [0.2, 0.9, 0.3],
    courtA: "#4a2a6a", courtB: "#3e2460", deck: ["#2a1a3a", "#e8d8f4"], deckN: 14,
    build(g, P) {
      plinth(g, "#1a1024", "#d86aff");
      around(12, 27, 30, (x, z, i) => P("GymMirror", x, 0, z, Math.atan2(-x, -z), 1.2));
      for (const [x, z] of [[-24, -14], [24, 14], [-24, 14], [24, -14]]) P("GymWarpPad", x, 0, z, 0, 1.1);
      for (const s of [-1, 1]) P("GymPsyObelisk", s * 33, 0, 0, 0, 1.4);
      for (let i = 0; i < 16; i++) { const o = ball(rr(0.3, 0.7), M("#ff9af0", 0.9)); o.userData.float = rr(0.6, 1.4); at(o, rr(-34, 34), rr(8, 14), (i % 2 ? 1 : -1) * rr(18, 30)); g.add(o); }
      for (const s of [-1, 1]) for (const x of [-18, 0, 18]) { const c = new THREE.Mesh(new THREE.ConeGeometry(4, 18, 24, 1, true), GLOW("#ffd8ff", 0.05)); c.position.set(x, 9, s * 18); g.add(c); }   // spotlight cones
    },
  },
  gym_rock: {   // a cavern gym: rough rock floor, stalagmites, boulder piles, a stone statue at each end under a rock arch
    sky: ["#2a2018", "#6a5038", "#2a2018"], fog: ["#4a3828", 50, 210], hemi: ["#ffe8c8", "#3a2a1a", 1.6], light: ["#ffd8a0", 1.8], sun: [0.4, 0.8, -0.3],
    courtA: "#8a7258", courtB: "#7c664e", deck: ["#6a5640", "#5e4c38"],
    build(g, P) {
      for (const s of [-1, 1]) { P("GymRockArch", s * 30, 0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 1.5); P("GymRockStatue", s * 34, 0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 1.3); }
      around(22, 26, 40, (x, z, i) => P("GymBoulder", x, 0, z, i, rr(1.2, 2.6)));
      around(30, 38, 70, (x, z) => g.add(at(cone(rr(2, 5), rr(8, 24), M("#5a4630"), 6), x, 4, z)));   // stalagmites
      around(18, 40, 70, (x, z) => { const c = cone(rr(1.5, 3), rr(6, 16), M("#4a3a28"), 6); c.rotation.x = Math.PI; c.position.set(x, 30, z); g.add(c); });   // stalactites high up
      for (let i = 0; i < 8; i++) g.add(at(ball(rr(0.3, 0.6), M("#ffb85a", 1.4), 8), rr(-34, 34), rr(4, 10), (i % 2 ? 1 : -1) * rr(22, 34)));   // glowing crystals in the walls
    },
  },
  gym_ghost: {   // inside a haunted tower at night: dark planks, rings of candles, lanterns, a shrine gate, violet fog
    sky: ["#0a0814", "#2a1a40", "#0a0814"], fog: ["#1a1028", 30, 150], hemi: ["#d8c8ff", "#2a1c3a", 1.7], light: ["#c8b8ff", 1.6], sun: [-0.3, 0.9, 0.2],
    courtA: "#5a4866", courtB: "#4f3f5a", deck: ["#3a2a28", "#33241f"], deckN: 4,
    build(g, P) {
      plinth(g, "#2a1c1a", "#8a6aff");
      around(16, 24, 27, (x, z, i) => P("GymCandelabra", x, 0, z, i, 1.1));
      for (const s of [-1, 1]) { P("GymShrineGate", s * 31, 0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 1.4); for (const z of [-10, 10]) P("GymLantern", s * 26, 0, z, 0, 1.2); }
      around(12, 34, 44, (x, z) => g.add(at(box(0.8, 30, 0.8, M("#2a1c24")), x, 15, z)));   // tower beams, far
      for (let i = 0; i < 10; i++) { const w = ball(rr(0.3, 0.5), GLOW("#a88aff", 0.6), 8); w.userData.float = rr(0.4, 1); at(w, rr(-30, 30), rr(4, 9), (i % 2 ? 1 : -1) * rr(18, 28)); g.add(w); }
    },
  },
  gym_ice: {   // an ice cave under an aurora: blue-grey ice deck (not white: the shuttle stays readable), crystal spires, snow banks
    sky: ["#0c2040", "#4a90c0", "#d8f0ff"], fog: ["#a8d8f0", 70, 280], hemi: ["#eafaff", "#4a7aa0", 1.7], light: ["#ffffff", 1.5], sun: [0.5, 0.7, 0.3],
    courtA: "#7aa8c4", courtB: "#6e9cb8", deck: ["#9cc4dc", "#90b8d0"], aurora: true,
    build(g, P) {
      plinth(g, "#d8eef8", "#8ae0ff", 0.5);
      around(20, 26, 36, (x, z, i) => P(i % 3 ? "GymIceSpire" : "GymIceBlock", x, 0, z, i, rr(1, 2.2)));
      around(16, 40, 70, (x, z) => g.add(at(cone(rr(4, 8), rr(10, 30), M("#cfe8f6"), 7), x, 6, z)));
      for (let i = 0; i < 10; i++) g.add(at(ball(rr(2, 4), M("#f4fbff"), 10), rr(-36, 36), -1, (i % 2 ? 1 : -1) * rr(20, 30)));   // snow banks
    },
  },
  gym_fire: {   // a volcano gym: basalt deck on an island in a lava lake, braziers, lava rocks, the volcano smoking behind
    sky: ["#1a0806", "#a8381a", "#2a0a06"], fog: ["#4a140a", 60, 260], hemi: ["#ffd0a0", "#3a0a06", 1.5], light: ["#ffb070", 1.9], sun: [-0.4, 0.6, 0.4],
    courtA: "#4a3434", courtB: "#40302f", deck: ["#2a2222", "#242020"], liquid: ["#c82a0a", "#ffb030", 0.03, true, -0.5],
    build(g, P) {
      plinth(g, "#1e1818", "#ff6a2a");
      around(12, 26, 28, (x, z, i) => P("GymBrazier", x, 0, z, i, 1.2));
      around(16, 34, 50, (x, z, i) => P("GymLavaRock", x, -0.3, z, i, rr(1.2, 2.4)));
      const v = at(cone(70, 60, M("#2a1410"), 12), 0, 28, -170); g.add(v); g.add(at(cone(16, 6, M("#ff6a2a", 1.5), 12), 0, 56, -170));   // volcano, far
      for (let i = 0; i < 6; i++) g.add(at(ball(rr(8, 16), GLOW("#4a3a3a", 0.25), 10), rr(-20, 20), 60 + i * 10, -170 + rr(-10, 10)));
    },
  },
  gym_dragon: {   // a dragon shrine on a mountain at dusk: jade stone platform, pagoda gates, two dragon statues, mist and peaks
    sky: ["#1a2a5a", "#7ad0c0", "#1a2a3a"], fog: ["#5a8a9a", 60, 300], hemi: ["#e8fff4", "#2a3a4a", 1.6], light: ["#fff0d0", 1.8], sun: [0.6, 0.5, -0.4],
    courtA: "#3a6a5a", courtB: "#335e50", deck: ["#8a8a7a", "#7c7c6e"], deckN: 6,
    build(g, P) {
      plinth(g, "#5a5a50", "#5a7aff", 0.45);
      for (const s of [-1, 1]) { P("GymDragonStatue", s * 31, 0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 1.6); P("GymShrineGate", s * 26, 0, s * 18, s > 0 ? Math.PI : 0, 1.3); }
      around(14, 26, 30, (x, z, i) => P("GymLantern", x, 0, z, i, 1));
      around(14, 60, 120, (x, z) => g.add(at(cone(rr(14, 30), rr(40, 90), M("#2a4a4a"), 6), x, 10, z)));   // peaks
      for (let i = 0; i < 12; i++) g.add(at(ball(rr(6, 12), GLOW("#cfeef0", 0.12), 10), rr(-60, 60), rr(-4, 2), (i % 2 ? 1 : -1) * rr(30, 60)));   // mist
    },
  },
};
// the Elite Four rooms (elite/arenas.js) are built with the same kit
Object.assign(ARENAS, eliteArenas({ plinth, stands, tiles }));
export const GYM_ARENAS = Object.keys(ARENAS);

export function buildGymArena(scene, id, k = 1) {
  const A = ARENAS[id] || ARENAS.gym_water, objs = [], add = (o) => { scene.add(o); objs.push(o); return o; };
  kit.reseed(11 + id.length * 97);
  scene.background = new THREE.Color(A.fog[0]);
  scene.fog = new THREE.Fog(A.fog[0], A.fog[1], A.fog[2]);
  add(skyDome(A.sky[0], A.sky[1], A.sky[2])).renderOrder = -10;
  const hemi = add(new THREE.HemisphereLight(A.hemi[0], A.hemi[1], A.hemi[2]));
  const sun = add(new THREE.DirectionalLight(A.light[0], A.light[1]));
  const ld = new THREE.Vector3(...A.sun); ld.y = Math.max(ld.y, 0.5); ld.normalize();
  sun.position.copy(ld).multiplyScalar(40); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const S = 16 * k; Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 120 });
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
  // the island court's lines / net / posts, recoloured for this gym
  const court = getModel("court"), keep = new Set(["Lines", "Net", "NetTape", "Post", "Post.001", "SideA", "SideB"]);
  for (const c of [...court.children]) if (!keep.has(c.name)) court.remove(c);
  court.traverse((o) => {
    if (!o.isMesh || o.userData.outline || o.material?.name === "Outline") return;
    const n = o.material.name;
    if (n === "CourtA") { o.material = o.material.clone(); o.material.color.set(A.courtA); }
    else if (n === "CourtB") { o.material = o.material.clone(); o.material.color.set(A.courtB); }
  });
  court.scale.set(k, 1, k); add(court);
  // deck: tiled floor of the play area; liquid gyms float it over the pool / lava
  const AX = COURT.arenaX + 1.6, AZ = COURT.arenaZ + 1.6, tex = tiles(A.deck[0], A.deck[1], A.deckN || 8);
  tex.repeat.set(Math.round(AX / 3), Math.round(AZ / 3));
  if (A.liquid) {
    const [a, b, sp, glow, y] = A.liquid, L = add(liquid(400, a, b, sp, glow)); L.position.y = y;
    const deck = add(new THREE.Mesh(new THREE.BoxGeometry(AX * 2, 1.2, AZ * 2), new THREE.MeshToonMaterial({ map: tex, gradientMap: toonRamp() })));
    deck.position.y = -0.62; deck.receiveShadow = true;
  } else {
    const fl = add(new THREE.Mesh(new THREE.CircleGeometry(400, 48), M(A.deck[1]))); fl.rotation.x = -Math.PI / 2; fl.position.y = -0.03; fl.receiveShadow = true;
    add(floorMesh(AX * 2, AZ * 2, tex));
  }
  const g = add(new THREE.Group()); g.userData.decor = true;   // props: hidden in Ultra low (gfx.js)
  const P = (name, x, y, z, ry = 0, s = 1, tint = null, glow = null) => { const o = gymProp(name, true, tint, glow); if (!o) return null; o.position.set(x * k, y, z * k); o.rotation.y = ry; o.scale.setScalar(s); g.add(o); return o; };
  A.build(g, P, k);
  g.traverse((o) => { if (o.isMesh && !(o.material?.blending === THREE.AdditiveBlending) && !o.userData.outline) o.castShadow = false; });
  // aurora ribbons (ice), floating bits, lightning flicker (electric)
  const floaters = []; g.traverse((o) => { if (o.userData.float) { o.userData.y0 = o.position.y; floaters.push(o); } });
  let aur = null;
  if (A.aurora) {
    aur = new THREE.Mesh(new THREE.PlaneGeometry(260, 40, 40, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide,
      uniforms: { t: { value: 0 } }, vertexShader: `uniform float t; varying vec2 vU; void main(){ vU = uv; vec3 p = position; p.z += sin(p.x * 0.04 + t * 0.4) * 18.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform float t; varying vec2 vU; void main(){ float a = smoothstep(0.0, 0.5, vU.y) * smoothstep(1.0, 0.4, vU.y) * (0.5 + 0.5 * sin(vU.x * 30.0 + t)); gl_FragColor = vec4(mix(vec3(0.2, 1.0, 0.6), vec3(0.5, 0.4, 1.0), vU.x) * a * 0.5, 1.0); }` }));
    aur.position.set(0, 90, -160); add(aur);
  }
  let t = 0, flash = 0, nextFlash = 3;
  const liq = objs.find((o) => o.userData.liquid);
  return {
    sun, objs, court,
    update(dt) {
      t += dt;
      if (liq) liq.userData.liquid.uniforms.t.value = t;
      for (const o of floaters) o.position.y = o.userData.y0 + Math.sin(t * o.userData.float + o.position.x) * 0.6;
      if (aur) aur.material.uniforms.t.value = t;
      if (A.flicker) { nextFlash -= dt; if (nextFlash <= 0) { nextFlash = 2.5 + Math.random() * 4; flash = 1; } flash = Math.max(0, flash - dt * 5); hemi.intensity = A.hemi[2] + flash * 1.4 * (Math.sin(t * 60) > 0 ? 1 : 0.4); }
    },
    dispose() { for (const o of objs) scene.remove(o); },
  };
}
