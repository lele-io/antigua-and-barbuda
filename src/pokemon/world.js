// Pokémon Season world: one heightmap terrain (gentle hills in the field, blocky terraces outside it), four biomes by distance with
// blended borders (ground colour, sky, fog, light, props), instanced props, wind-blown grass that parts around Pokémon, drifting particles,
// and the Throwing Line platform (ball racks, Research Board, Poké Mart stall). Mood per biome after art-src/refs/pokemon-season/<n>-*/.
import * as THREE from "three";
import { BIOMES, FIELD_HALF_W } from "./config.js";
import { toonRamp, pixTex, glowMap } from "./models.js";

const W = FIELD_HALF_W;
const put = (m, o) => { if (o._p) m.position.set(...o._p); if (o._r) m.rotation.set(...o._r); return m; };
const toon = (c, o = {}) => new THREE.MeshToonMaterial({ color: c, gradientMap: toonRamp(), ...o });
const mul = (a) => () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rnd = mul(20261219);
// value noise
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, z) { const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
const fbm = (x, z) => vnoise(x, z) * 0.6 + vnoise(x * 2.1, z * 2.1) * 0.3 + vnoise(x * 4.3, z * 4.3) * 0.1;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// mood per biome (sky top / horizon, fog, sun, hemisphere ground, ground colours)
export const MOOD = {
  meadow: { top: "#4f9cff", hor: "#d6f0ff", fog: "#cfeaff", fogN: 140, fogF: 420, sun: "#fff1d6", sunI: 2.4, hemi: "#6a9a3a", g1: "#8fd85a", g2: "#7ac84c", rock: "#5e9a40" },
  woods:  { top: "#3a9a7a", hor: "#b8f0c8", fog: "#9fd8b0", fogN: 60, fogF: 260, sun: "#f4ffd0", sunI: 1.8, hemi: "#2a5a2a", g1: "#3c8a3a", g2: "#327a34", rock: "#2e5a2c" },
  crater: { top: "#ff7a3a", hor: "#ffd2a0", fog: "#e8a888", fogN: 90, fogF: 380, sun: "#ffc890", sunI: 2.2, hemi: "#5a2a1a", g1: "#5a3a30", g2: "#4a2e28", rock: "#3a2620" },
  ruins:  { top: "#3f8cff", hor: "#cfe4ff", fog: "#d6e6ff", fogN: 150, fogF: 520, sun: "#ffffff", sunI: 2.5, hemi: "#7a8aa0", g1: "#9ad070", g2: "#86c060", rock: "#7a7488" },
  arceus: { top: "#4a1a7a", hor: "#e0a8ff", fog: "#b884e0", fogN: 120, fogF: 480, sun: "#ffe8a0", sunI: 2.6, hemi: "#4a2a6a", g1: "#9a80c8", g2: "#8a70b8", rock: "#a890d0" },
};
// blend weights of the 4 biomes at distance d (borders fade over 8 m)
export function biomeWeights(d) {
  const w = BIOMES.map((b, i) => { const a = i === 0 ? -1e9 : b.from, z = i === BIOMES.length - 1 ? 1e9 : b.to; return smooth(a - 4, a + 4, d) * (1 - smooth(z - 4, z + 4, d)); });
  const s = w.reduce((t, v) => t + v, 0) || 1; return w.map((v) => v / s);
}
// ground height at (x, z) (z < 0 = into the field)
export function groundY(x, z) {
  const d = -z, ax = Math.abs(x);
  let h = (fbm(x * 0.03, z * 0.03) - 0.5) * 2.2 + Math.sin(d * 0.05) * 0.6;   // gentle hills
  if (d < 2) h *= Math.max(0, d / 2);                                    // flat at the throwing line
  const edge = smooth(W - 4, W + 18, ax);
  if (edge > 0) {
    const [m, w, c, r] = biomeWeights(d);
    const hills = Math.round(((fbm(x * 0.05 + 7, z * 0.05) * 14) + (ax - W) * 0.35) / 1.5) * 1.5;   // terraced banks
    const sea = -6, cliff = -40;
    h += edge * ((m + w) * hills + c * (sea + (fbm(x * 0.08, z * 0.08) - 0.3) * 4) + r * cliff);
  }
  if (d > 180 && ax < W) h += (d < 186 ? 0 : 1.2);   // ruins plateau step
  return h;
}

// drifting particles (pollen, motes, embers, petals...) as one GPU-animated Points cloud in a box
function drift(n, box, color, { size = 0.25, rise = 0.3, sway = 0.6, additive = true, opacity = 0.9 } = {}) {
  const pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos.set([box.x0 + rnd() * (box.x1 - box.x0), box.y0 + rnd() * (box.y1 - box.y0), box.z0 + rnd() * (box.z1 - box.z0)], i * 3); seed[i] = rnd() * 100; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("seed", new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color(color) }, uS: { value: size }, uH: { value: box.y1 - box.y0 }, uRise: { value: rise }, uSway: { value: sway }, uO: { value: opacity } },
    vertexShader: `uniform float uT, uS, uH, uRise, uSway; attribute float seed; varying float vA;
      void main(){ vec3 p = position; float t = uT + seed; p.y = position.y + mod(t * uRise, uH) - (uRise > 0.0 ? 0.0 : uH);
        if (uRise < 0.0) p.y = position.y - mod(t * -uRise, uH);
        p.x += sin(t * 0.7) * uSway; p.z += cos(t * 0.5) * uSway; vA = 0.5 + 0.5 * sin(t * 2.3);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = uS * 300.0 / -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uC; uniform float uO; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5); if (r > 0.5) discard; gl_FragColor = vec4(uC, uO * vA * smoothstep(0.5, 0.1, r)); }`,
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.userData.tick = (t) => (m.uniforms.uT.value = t); return p;
}

export class World {
  constructor(scene, gfx) {
    this.scene = scene; this.gfx = gfx; this.root = new THREE.Group(); scene.add(this.root);
    this.ticks = []; this.clickables = []; this.disposables = [];
    this.arceus = 0; this.arceusT = 0;
    this.sky(); this.lights(); this.terrain(); this.water();
    this.meadow(); this.woods(); this.crater(); this.ruins();
    if (gfx.grass) this.grass(gfx.grass);
    this.signs(); this.platform();
    this.root.traverse((o) => { if (o.isMesh && o.userData.noShadow !== true) { o.castShadow = gfx.shadows && !o.userData.noCast; o.receiveShadow = gfx.shadows; } });
  }
  add(o, tick) { this.root.add(o); if (tick) this.ticks.push(tick); return o; }

  sky() {
    this.skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0.4, 0.5, -0.6).normalize() }, uT: { value: 0 }, rays: { value: 0 } };
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: this.skyU,
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 top, hor, sunDir; uniform float uT, rays; varying vec3 vD;
        void main(){ float h = clamp(vD.y, -0.2, 1.0); vec3 c = mix(hor, top, smoothstep(0.0, 0.55, h)); if (h < 0.0) c = mix(hor, hor * 0.85, -h * 5.0);
          float s = max(0.0, dot(vD, sunDir)); c += vec3(1.0, 0.9, 0.7) * (pow(s, 64.0) * 0.8 + pow(s, 6.0) * 0.12);
          float a = atan(vD.x, -vD.z); c += vec3(1.0, 0.85, 0.4) * rays * smoothstep(0.6, 1.0, sin(a * 18.0 + uT * 0.4)) * smoothstep(0.05, 0.4, h) * 0.35;
          gl_FragColor = vec4(c, 1.0); }` });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), m); this.skyMesh.userData.noShadow = true; this.skyMesh.renderOrder = -1;
    this.add(this.skyMesh);
    // clouds: flat chunky boxes high up
    const cm = toon("#ffffff", { transparent: true, opacity: 0.95 });
    this.clouds = new THREE.Group();
    for (let i = 0; i < 26; i++) { const c = new THREE.Group(), n = 3 + ((rnd() * 4) | 0); for (let k = 0; k < n; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(8 + rnd() * 10, 3 + rnd() * 3, 6 + rnd() * 6), cm); b.position.set(k * 6 - n * 3, rnd() * 2, rnd() * 4); b.userData.noCast = true; c.add(b); }
      c.position.set((rnd() - 0.5) * 500, 55 + rnd() * 40, -rnd() * 500 + 60); this.clouds.add(c); }
    this.cloudMat = cm; this.add(this.clouds, (t, dt) => { for (const c of this.clouds.children) { c.position.x += dt * 1.2; if (c.position.x > 260) c.position.x = -260; } });
  }
  lights() {
    this.hemi = new THREE.HemisphereLight("#e8f4ff", "#6a9a3a", 1.3); this.root.add(this.hemi);
    this.sun = new THREE.DirectionalLight("#fff1d6", 2.4); this.sun.castShadow = this.gfx.shadows;
    this.sun.shadow.mapSize.set(this.gfx.shadowSize, this.gfx.shadowSize); Object.assign(this.sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, far: 240 }); this.sun.shadow.bias = -0.0005;
    this.root.add(this.sun, this.sun.target);
    this.rim = new THREE.DirectionalLight("#a8c8ff", 0.6); this.rim.position.set(-30, 20, -60); this.root.add(this.rim);
  }
  terrain() {
    const X = 240, Z = 440, nx = 120, nz = 220;
    const g = new THREE.PlaneGeometry(X, Z, nx, nz); g.rotateX(-Math.PI / 2); g.translate(0, 0, -Z / 2 + 50);
    const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(), t = new THREE.Color();
    const pal = ["meadow", "woods", "crater", "ruins"].map((k) => [new THREE.Color(MOOD[k].g1), new THREE.Color(MOOD[k].g2), new THREE.Color(MOOD[k].rock)]);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), d = -z, y = groundY(x, z); p.setY(i, y);
      const w = biomeWeights(d); c.setRGB(0, 0, 0);
      const stripe = ((Math.floor(d / 6) + 1000) % 2) ? 0 : 1, nz2 = fbm(x * 0.15, z * 0.15);
      for (let k = 0; k < 4; k++) { if (!w[k]) continue; t.copy(pal[k][stripe]).lerp(pal[k][0], nz2 * 0.5); c.r += t.r * w[k]; c.g += t.g * w[k]; c.b += t.b * w[k]; }
      const ax = Math.abs(x);
      if (ax > W + 2) { const r = new THREE.Color(0, 0, 0); w.forEach((v, k) => { r.r += pal[k][2].r * v; r.g += pal[k][2].g * v; r.b += pal[k][2].b * v; }); c.lerp(r, Math.min(0.7, (ax - W) / 30)); }
      if (d < 40 && Math.abs(x - (-12 + Math.sin(d / 7) * 5)) < 1.6) c.set("#d8b878");        // meadow dirt path
      if (d > 60 && d < 88 && x > 20 && ax < W + 4) c.lerp(new THREE.Color("#2a5a8a"), 0.55 * smooth(20, 28, x));   // spooky blue corner
      if (d > 186 && ax < W && (Math.floor(x / 3) + Math.floor(d / 3)) % 3 === 0) c.set(((Math.floor(x / 3) * 7 + Math.floor(d / 3)) % 5) ? "#d8dce4" : "#c4c8d4");   // ruin tiles
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const tex = pixTex("grass").clone(); tex.repeat.set(X / 2, Z / 2); tex.needsUpdate = true;
    this.ground = new THREE.Mesh(g, toon("#ffffff", { vertexColors: true, map: tex })); this.ground.userData.noCast = true;
    this.add(this.ground);
  }
  water() {
    const wm = (c, a = 0.85) => new THREE.ShaderMaterial({ transparent: true, uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color(c) }, uA: { value: a } },
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uT, uA; uniform vec3 uC; varying vec3 vW; void main(){ float s = sin(vW.x * 0.8 + uT * 1.5) * sin(vW.z * 0.6 - uT) ; vec3 c = uC + step(0.85, s) * 0.25; gl_FragColor = vec4(c, uA); }` });
    // sea around the crater + cloud sea under the ruins
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 140), wm("#2a8ad8", 0.95)); sea.rotation.x = -Math.PI / 2; sea.position.set(0, -4.5, -135); sea.userData.noCast = true;
    const cs = new THREE.Mesh(new THREE.PlaneGeometry(900, 300), toon("#f4f6ff", { transparent: true, opacity: 0.95 })); cs.rotation.x = -Math.PI / 2; cs.position.set(0, -26, -330);
    this.add(sea, (t) => (sea.material.uniforms.uT.value = t)); this.add(cs);
    const puffs = []; for (let i = 0; i < 140; i++) { const z = -(170 + rnd() * 330), side = rnd() < 0.5 ? -1 : 1, x = rnd() < 0.25 ? (rnd() - 0.5) * 300 : side * (W + 8 + rnd() * 160); if (Math.abs(x) < W + 6 && z > -330) continue; puffs.push({ x, y: -24 + rnd() * 4, z, s: 4 + rnd() * 9, sv: null }); }
    this.inst(new THREE.IcosahedronGeometry(1, 1), toon("#ffffff"), puffs.map((p) => ({ ...p, sv: [p.s * 1.6, p.s * 0.7, p.s] })));
    this.waterMat = wm;
  }
  // instanced helper: one InstancedMesh per (geometry, material), positions on the ground
  inst(geo, mat, list, fn) {
    const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D();
    list.forEach((it, i) => { o.position.set(it.x, (it.y ?? groundY(it.x, it.z)) + (it.dy || 0), it.z); o.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0); o.scale.setScalar(it.s || 1); if (it.sv) o.scale.set(...it.sv); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (it.c) m.setColorAt(i, new THREE.Color(it.c)); });
    m.castShadow = this.gfx.shadows; m.receiveShadow = this.gfx.shadows; this.add(m); return m;
  }
  scatter(n, from, to, { inside = false, edge = 2, x0, x1 } = {}) {
    n = Math.round(n * this.gfx.props); const out = [];
    for (let i = 0; i < n; i++) {
      let x = x0 !== undefined ? x0 + rnd() * (x1 - x0) : inside ? (rnd() - 0.5) * (W * 2 - 10) : (rnd() < 0.5 ? -1 : 1) * (W + edge + rnd() * 22);
      out.push({ x, z: -(from + rnd() * (to - from)), s: 0.8 + rnd() * 0.6, ry: rnd() * 6.28 });
    }
    return out;
  }

  meadow() {
    // round trees + pines on the banks, a few inside the field
    const trees = this.scatter(46, 0, 46).concat(this.scatter(5, 8, 38, { inside: true }));
    this.inst(new THREE.CylinderGeometry(0.35, 0.45, 3, 6).translate(0, 1.5, 0), toon("#7a5030"), trees);
    this.inst(new THREE.IcosahedronGeometry(2.2, 0).translate(0, 4.2, 0), toon("#5ab84a", {}), trees.filter((_, i) => i % 2), null);
    const pines = trees.filter((_, i) => !(i % 2));
    this.inst(new THREE.ConeGeometry(2, 3.5, 6).translate(0, 4, 0), toon("#2f8a4a", {}), pines);
    this.inst(new THREE.ConeGeometry(1.5, 3, 6).translate(0, 6, 0), toon("#3a9a52", {}), pines);
    // flower rows by a little house (02-flower-field-house)
    const fl = []; const FC = ["#ff6a8a", "#ffd23d", "#ffffff", "#c88aff", "#ff9a4a"];
    for (let r = 0; r < 7; r++) for (let i = 0; i < 26; i++) { const x = -W + 3 + i * 0.9, z = -8 - r * 1.3; fl.push({ x, z, c: FC[r % FC.length], s: 1 }); }
    for (let i = 0; i < 260 * this.gfx.props; i++) fl.push({ x: (rnd() - 0.5) * W * 1.8, z: -(2 + rnd() * 40), c: FC[(rnd() * 5) | 0] });
    this.inst(new THREE.BoxGeometry(0.28, 0.28, 0.28).translate(0, 0.32, 0), toon("#ffffff"), fl);
    this.inst(new THREE.BoxGeometry(0.06, 0.3, 0.06).translate(0, 0.15, 0), toon("#3a8a2a"), fl);
    const house = new THREE.Group(); house.position.set(-W + 6, groundY(-W + 6, -22), -22); house.rotation.y = 0.5;
    house.add(put(new THREE.Mesh(new THREE.BoxGeometry(5, 3, 4), toon("#f4ecd8", { map: pixTex("wood") })), { _p: [0, 1.5, 0] }));
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 3.6, 2.2, 4, 1), toon("#e0582a", {})); roof.position.y = 4.1; roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.8); house.add(roof);
    house.add(put(new THREE.Mesh(new THREE.BoxGeometry(1, 1.8, 0.1), toon("#8a5a30")), { _p: [0.8, 0.9, 2.02] }));
    house.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 0.1), toon("#9ad8ff", { emissive: new THREE.Color("#5aa8d8"), emissiveIntensity: 0.3 })), { _p: [-1.2, 1.7, 2.02] }));
    this.add(house);
    // fences along the path
    const posts = []; for (let i = 0; i < 18; i++) { const d = 3 + i * 2.2, x = -12 + Math.sin(d / 7) * 5 - 2.2; posts.push({ x, z: -d }); }
    this.inst(new THREE.BoxGeometry(0.2, 1, 0.2).translate(0, 0.5, 0), toon("#c89a60", { map: pixTex("wood") }), posts);
    this.inst(new THREE.BoxGeometry(0.1, 0.12, 2.3).translate(0, 0.75, 0), toon("#d8aa70"), posts.slice(1).map((p, i) => ({ x: (p.x + posts[i].x) / 2, z: p.z + 1.1, ry: Math.atan2(p.x - posts[i].x, -2.2) })));
    // ponds
    for (const [x, z, r] of [[16, -14, 4], [28, -30, 3], [-30, -36, 3.5]]) { const p = new THREE.Mesh(new THREE.CircleGeometry(r, 10), this.waterMat("#4ab0ff", 0.9)); p.rotation.x = -Math.PI / 2; p.position.set(x, groundY(x, z) + 0.06, z); p.userData.noCast = true; this.add(p, (t) => (p.material.uniforms.uT.value = t)); }
    // butterflies + pollen
    this.add(drift(160 * this.gfx.particles, { x0: -W, x1: W, y0: 0.3, y1: 4, z0: -44, z1: 0 }, "#fff6a0", { size: 0.12, rise: 0.15, sway: 1.2 }), (t) => 0);
    const bf = drift(30, { x0: -W, x1: W, y0: 0.5, y1: 2.5, z0: -40, z1: -2 }, "#ff9ad0", { size: 0.35, rise: 0, sway: 2.5, additive: false });
    this.add(bf);
  }
  woods() {
    const trunks = this.scatter(26, 40, 92, { edge: 0 }).concat(this.scatter(7, 44, 88, { x0: -42, x1: -20 }), this.scatter(7, 44, 88, { x0: 20, x1: 42 }));
    this.inst(new THREE.CylinderGeometry(1.4, 2.2, 18, 7).translate(0, 9, 0), toon("#6a4a2e", { map: pixTex("wood") }), trunks);
    this.inst(new THREE.IcosahedronGeometry(6, 0).translate(0, 18, 0), toon("#2f8a3a", {}), trunks);
    this.inst(new THREE.IcosahedronGeometry(4, 0).translate(3, 15, 2), toon("#3fa04a", {}), trunks);
    const bush = this.scatter(160, 40, 92, { inside: true }).concat(this.scatter(60, 40, 92));
    this.inst(new THREE.IcosahedronGeometry(1, 0).translate(0, 0.5, 0), toon("#2a7a36"), bush.map((b) => ({ ...b, sv: [1 + rnd(), 0.6 + rnd() * 0.5, 1 + rnd()] })));
    const fern = this.scatter(200, 40, 92, { inside: true });
    this.inst(new THREE.ConeGeometry(0.5, 1.1, 4).translate(0, 0.55, 0), toon("#4ab04a"), fern);
    // big glowing leaves + mushrooms + stumps on the floor
    const leaves = this.scatter(90, 40, 92, { inside: true }).map((l) => ({ ...l, rx: -0.6, s: 0.8 + rnd() }));
    this.inst(new THREE.BoxGeometry(1.4, 0.05, 0.8).translate(0, 0.5, 0), toon("#5ad86a", { emissive: new THREE.Color("#3aa850"), emissiveIntensity: 0.35 }), leaves);
    const mush = this.scatter(50, 40, 92, { inside: true });
    this.inst(new THREE.CylinderGeometry(0.12, 0.15, 0.4, 6).translate(0, 0.2, 0), toon("#f4ecd8"), mush);
    this.inst(new THREE.CylinderGeometry(0.05, 0.4, 0.3, 7).translate(0, 0.5, 0), toon("#e8303a", { emissive: new THREE.Color("#802020"), emissiveIntensity: 0.2 }), mush);
    // vines hanging from the canopy
    const vines = trunks.flatMap((t) => [0, 1, 2].map((k) => ({ x: t.x + (rnd() - 0.5) * 8, z: t.z + (rnd() - 0.5) * 8, y: groundY(t.x, t.z) + 9 + rnd() * 3 })));
    this.inst(new THREE.BoxGeometry(0.12, 8, 0.12), toon("#3a8a3a"), vines);
    // stream across the woods
    const pts = []; for (let i = 0; i <= 40; i++) { const z = -40 - i * 1.3; pts.push(new THREE.Vector3(-30 + Math.sin(i * 0.3) * 6 + i * 0.6, 0, z)); }
    const sg = new THREE.PlaneGeometry(3, 52, 1, 40); sg.rotateX(-Math.PI / 2); const sp = sg.attributes.position;
    for (let i = 0; i < sp.count; i++) { const k = Math.round((-sp.getZ(i) + 26) / 52 * 40), c = pts[Math.max(0, Math.min(40, k))]; sp.setXYZ(i, c.x + sp.getX(i), groundY(c.x, c.z) + 0.08, c.z); }
    const stream = new THREE.Mesh(sg, this.waterMat("#3ab8d8", 0.85)); stream.userData.noCast = true; this.add(stream, (t) => (stream.material.uniforms.uT.value = t));
    // god rays (additive slanted planes) + low mist + teal motes
    const rayMat = new THREE.MeshBasicMaterial({ map: glowMap(), color: "#fff8c0", transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    for (let i = 0; i < 10; i++) { const r = new THREE.Mesh(new THREE.PlaneGeometry(4, 30), rayMat); r.position.set((rnd() - 0.5) * W * 1.6, 12, -(45 + rnd() * 42)); r.rotation.set(0, rnd() * 3, 0.35); r.userData.noCast = true; this.add(r); }
    this.add(drift(220 * this.gfx.particles, { x0: -W, x1: W, y0: 0.2, y1: 9, z0: -92, z1: -40 }, "#7affd0", { size: 0.18, rise: 0.25, sway: 1.5 }));
    const mist = new THREE.MeshBasicMaterial({ map: glowMap(), color: "#e0fff0", transparent: true, opacity: 0.25, depthWrite: false });
    for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(26, 6), mist); m.rotation.x = -Math.PI / 2; m.position.set((rnd() - 0.5) * W * 1.6, 0.6, -(42 + rnd() * 46)); m.userData.noCast = true; this.add(m, (t) => (m.position.x += Math.sin(t * 0.1 + i) * 0.005)); }
    // spooky blue corner (03-spooky-web-forest): webs + stumps, Haunter lives here
    const webTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"); x.strokeStyle = "rgba(230,245,255,.9)"; x.lineWidth = 1.5;
      for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; x.beginPath(); x.moveTo(64, 64); x.lineTo(64 + Math.cos(a) * 62, 64 + Math.sin(a) * 62); x.stroke(); }
      for (let r = 8; r < 62; r += 9) { x.beginPath(); for (let i = 0; i <= 10; i++) { const a = i / 10 * 6.28; x[i ? "lineTo" : "moveTo"](64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } x.stroke(); } return new THREE.CanvasTexture(c); })();
    const wm = new THREE.MeshBasicMaterial({ map: webTex, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    for (let i = 0; i < 7; i++) { const w = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), wm); const x = 24 + rnd() * 18, z = -(62 + rnd() * 24); w.position.set(x, groundY(x, z) + 2.5 + rnd() * 3, z); w.rotation.y = rnd() * 3; w.userData.noCast = true; this.add(w); }
    const stumps = this.scatter(10, 62, 86, { x0: 22, x1: 44 });
    this.inst(new THREE.CylinderGeometry(0.8, 1, 1, 7).translate(0, 0.5, 0), toon("#3a4a6a", {}), stumps);
    this.add(drift(60 * this.gfx.particles, { x0: 20, x1: 46, y0: 0.2, y1: 5, z0: -88, z1: -60 }, "#6ac8ff", { size: 0.2, rise: 0.15 }));
  }
  crater() {
    const rocks = this.scatter(40, 90, 180, { inside: true }).concat(this.scatter(30, 90, 180, { edge: 0 }));
    this.inst(new THREE.DodecahedronGeometry(1.4, 0), toon("#3a2a26", { map: pixTex("rock") }), rocks.map((r) => ({ ...r, dy: 0.4, s: 0.6 + rnd() * 1.4 })));
    // the spire (03-lava-fields-spire / 04-rock-spire): stepped stacked blocks, off the field on the left
    const spire = new THREE.Group(); const sx = -82, sz = -138; spire.position.set(sx, -4, sz);
    for (let i = 0; i < 14; i++) { const r = 16 - i * 1.05, h = 5.5; const b = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r, h, 7), toon(i % 3 ? "#4a3228" : "#5a3a2e", { map: pixTex("rock") })); b.position.y = i * h * 0.92 + h / 2; b.rotation.y = i * 0.7; spire.add(b); }
    const cap = new THREE.Mesh(new THREE.ConeGeometry(2, 6, 6), toon("#2a1a16", {})); cap.position.y = 74; spire.add(cap);
    this.add(spire);
    const vol = new THREE.Mesh(new THREE.ConeGeometry(40, 30, 9), toon("#3a2622", {})); vol.position.set(80, 5, -150); this.add(vol);
    // smoke plume from the spire top + orange cloud glow
    const smoke = drift(60, { x0: sx - 4, x1: sx + 4, y0: 72, y1: 120, z0: sz - 4, z1: sz + 4 }, "#5a4a48", { size: 9, rise: 3, sway: 4, additive: false, opacity: 0.55 });
    this.add(smoke);
    // lava pools + cracks: animated emissive shader
    const lavaMat = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } },
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uT; varying vec3 vW; void main(){ float n = sin(vW.x * 1.3 + uT) * sin(vW.z * 1.1 - uT * 0.7) * 0.5 + 0.5; vec3 c = mix(vec3(1.0, 0.35, 0.05), vec3(1.0, 0.85, 0.3), n); gl_FragColor = vec4(c * 1.3, 1.0); }` });
    this.lavaMat = lavaMat; this.ticks.push((t) => (lavaMat.uniforms.uT.value = t));
    this.lavaPools = [];
    for (const [x, z, r] of [[-26, -110, 5], [18, -128, 6], [-8, -160, 4.5], [32, -170, 4], [-36, -148, 3.5]]) { const p = new THREE.Mesh(new THREE.CircleGeometry(r, 9), lavaMat); p.rotation.x = -Math.PI / 2; p.position.set(x, groundY(x, z) + 0.07, z); p.userData.noCast = true; this.add(p); this.lavaPools.push({ x, z, r });
      const l = new THREE.PointLight("#ff7a2a", 8, r * 4); l.position.set(x, groundY(x, z) + 1.5, z); this.root.add(l); }
    for (let i = 0; i < 26; i++) { const x = (rnd() - 0.5) * W * 1.8, z = -(94 + rnd() * 82), c = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 3 + rnd() * 7), lavaMat); c.rotation.set(-Math.PI / 2, 0, rnd() * 3); c.position.set(x, groundY(x, z) + 0.06, z); c.userData.noCast = true; this.add(c); }
    this.add(drift(260 * this.gfx.particles, { x0: -W, x1: W, y0: 0, y1: 14, z0: -180, z1: -92 }, "#ffb040", { size: 0.16, rise: 1.2, sway: 0.8 }));
  }
  ruins() {
    const cols = this.scatter(28, 186, 320, { inside: true }).concat(this.scatter(16, 186, 320, { edge: -4 }));
    this.inst(new THREE.CylinderGeometry(0.9, 1, 1, 10).translate(0, 0.5, 0), toon("#e8eaf0", { map: pixTex("rock") }), cols.map((c) => ({ ...c, sv: [1, 2 + rnd() * 7, 1] })));
    // arches
    for (let i = 0; i < 6; i++) { const x = (rnd() - 0.5) * W * 1.4, z = -(200 + rnd() * 110), a = new THREE.Group(), m = toon("#dfe2ea", { map: pixTex("tile") });
      a.add(put(new THREE.Mesh(new THREE.BoxGeometry(1.2, 7, 1.2), m), { _p: [-3, 3.5, 0] }), put(new THREE.Mesh(new THREE.BoxGeometry(1.2, 7, 1.2), m), { _p: [3, 3.5, 0] }), put(new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.2, 1.4), m), { _p: [0, 7.4, 0] }));
      if (i % 2) a.children[2].rotation.z = 0.15; a.position.set(x, groundY(x, z), z); a.rotation.y = rnd() * 3; this.add(a); }
    // white temple at the far end (03-white-temple)
    const tp = new THREE.Group(), tm = toon("#f4f6fa", { map: pixTex("tile") }); tp.position.set(0, groundY(0, -340), -340);
    for (let s = 0; s < 4; s++) tp.add(put(new THREE.Mesh(new THREE.BoxGeometry(44 - s * 3, 1, 26 - s * 2), tm), { _p: [0, 0.5 + s, 0] }));
    for (let i = 0; i < 8; i++) for (const zz of [-8, 8]) tp.add(put(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 14, 12), tm), { _p: [-17 + i * 4.85, 11, zz] }));
    tp.add(put(new THREE.Mesh(new THREE.BoxGeometry(42, 2, 22), tm), { _p: [0, 19, 0] }));
    const pd = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 23, 5, 4), tm); pd.rotation.y = Math.PI / 4; pd.scale.set(1, 1, 0.5); pd.position.y = 22.5; tp.add(pd);
    tp.add(put(new THREE.Mesh(new THREE.BoxGeometry(30, 0.6, 0.6), toon("#ffd23d", { emissive: new THREE.Color("#ffb020"), emissiveIntensity: 0.4 })), { _p: [0, 20.2, 11.2] }));
    this.add(tp);
    // glowing runes on the tiles (pulse)
    const runeMat = new THREE.MeshBasicMaterial({ color: "#7ad8ff", transparent: true, opacity: 0.8 });
    for (let i = 0; i < 30; i++) { const x = (rnd() - 0.5) * W * 1.6, z = -(190 + rnd() * 128), r = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.6, 6), runeMat); r.rotation.x = -Math.PI / 2; r.position.set(x, groundY(x, z) + 0.06, z); r.userData.noCast = true; this.add(r); }
    this.ticks.push((t) => (runeMat.opacity = 0.45 + Math.sin(t * 2) * 0.35));
    this.runeMat = runeMat;
    // floating islands drifting around (01-floating-sky-arena)
    this.islands = [];
    for (let i = 0; i < 12; i++) { const g = new THREE.Group(), r = 4 + rnd() * 6; g.add(put(new THREE.Mesh(new THREE.ConeGeometry(r, r * 1.8, 7), toon("#8a8a98", { map: pixTex("rock") })), { _r: [Math.PI, 0, 0], _p: [0, -r * 0.9, 0] }));
      g.add(put(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.8, 7), toon("#8ad060")), { _p: [0, 0.4, 0] }));
      const side = i % 2 ? 1 : -1; g.position.set(side * (W + 20 + rnd() * 60), 2 + rnd() * 22, -(190 + rnd() * 150)); g.userData.y0 = g.position.y; g.userData.ph = rnd() * 6; this.add(g); this.islands.push(g); }
    this.ticks.push((t) => { for (const g of this.islands) g.position.y = g.userData.y0 + Math.sin(t * 0.3 + g.userData.ph) * 1.2; });
    // purple pillars (04-purple-pillar-ruins): always there at the far end, glow when Arceus appears
    this.pillarMat = toon("#b8b4c8", { map: pixTex("rock"), emissive: new THREE.Color("#a04aff"), emissiveIntensity: 0 });
    const pil = []; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28; pil.push({ x: Math.cos(a) * 26, z: -290 + Math.sin(a) * 18, sv: [1.6, 10 + rnd() * 16, 1.6], ry: rnd() * 3 }); }
    this.inst(new THREE.CylinderGeometry(1, 1.4, 1, 6).translate(0, 0.5, 0), this.pillarMat, pil);
    // wind streaks
    const ws = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.35, depthWrite: false });
    this.streaks = []; for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 0.08), ws); m.position.set((rnd() - 0.5) * 140, 3 + rnd() * 20, -(190 + rnd() * 140)); m.userData.noCast = true; this.add(m); this.streaks.push(m); }
    this.ticks.push((t, dt) => { for (const m of this.streaks) { m.position.x += dt * 18; if (m.position.x > 80) m.position.x = -80; } });
    this.add(drift(80 * this.gfx.particles, { x0: -W * 1.5, x1: W * 1.5, y0: 1, y1: 20, z0: -320, z1: -186 }, "#a0a4b8", { size: 0.5, rise: 0.2, sway: 3, additive: false, opacity: 0.8 }));
    // gold light rays for Arceus (hidden until then)
    this.goldRays = new THREE.Group();
    const gm = new THREE.MeshBasicMaterial({ map: glowMap(), color: "#ffd86a", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    for (let i = 0; i < 8; i++) { const r = new THREE.Mesh(new THREE.PlaneGeometry(6, 120), gm); r.position.set(-30 + i * 9, 50, -290); r.rotation.z = (i - 4) * 0.06; r.userData.noCast = true; this.goldRays.add(r); }
    this.goldMat = gm; this.add(this.goldRays);
  }
  grass(n) {
    // tall grass in the meadow + woods; blades bend in the wind and part around moving Pokémon (uMov: up to 8 xz positions)
    const geo = new THREE.BoxGeometry(0.08, 0.9, 0.02).translate(0, 0.45, 0);
    const mat = toon("#6ac83a");
    this.grassU = { uT: { value: 0 }, uMov: { value: Array.from({ length: 8 }, () => new THREE.Vector3(1e4, 0, 1e4)) } };
    mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.grassU);
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT; uniform vec3 uMov[8];").replace("#include <begin_vertex>", `#include <begin_vertex>
        vec4 ip = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float k = position.y / 0.9;
        vec2 bend = vec2(sin(uT * 1.8 + ip.x * 0.4 + ip.z * 0.3), cos(uT * 1.3 + ip.z * 0.5)) * 0.18;
        for (int i = 0; i < 8; i++) { vec2 d = ip.xz - uMov[i].xz; float l = length(d); if (l < uMov[i].y) bend += normalize(d + 0.001) * (1.0 - l / uMov[i].y) * 0.8; }
        transformed.xz += bend * k * k;`); };
    const list = []; for (let i = 0; i < n; i++) { const d = rnd() * 90; list.push({ x: (rnd() - 0.5) * (W * 2 - 4), z: -d - 1, ry: rnd() * 3, s: 0.7 + rnd() * 0.6, c: d > 42 ? "#3fa84a" : rnd() < 0.5 ? "#7ad84a" : "#5ab83a" }); }
    const m = this.inst(geo, mat, list); m.castShadow = false;
    this.ticks.push((t) => (this.grassU.uT.value = t));
  }
  setMovers(list) { if (!this.grassU) return; const u = this.grassU.uMov.value; for (let i = 0; i < 8; i++) { const m = list[i]; if (m) u[i].set(m.x, m.r, m.z); else u[i].set(1e4, 0, 1e4); } }
  signs() {
    for (const b of BIOMES.concat([{ name: "Edge of the field", to: 320, from: 320 }])) {
      const d = b.from || 0; if (!d && b.name !== BIOMES[0].name) continue;
      const c = document.createElement("canvas"); c.width = 512; c.height = 160; const x = c.getContext("2d");
      x.fillStyle = "#6a4426"; x.fillRect(0, 0, 512, 160); x.fillStyle = "#83562f"; for (let i = 0; i < 160; i += 20) x.fillRect(0, i, 512, 9);
      x.strokeStyle = "#3a2210"; x.lineWidth = 10; x.strokeRect(5, 5, 502, 150);
      x.fillStyle = "#fff2cc"; x.font = "bold 58px system-ui, sans-serif"; x.textAlign = "center"; x.fillText(b.name.toUpperCase(), 256, 78);
      x.fillStyle = "#ffd23d"; x.font = "bold 40px system-ui, sans-serif"; x.fillText(b.name === "Edge of the field" ? "320 m" : `${b.from} m`, 256, 132);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      for (const s of [-1, 1]) {
        const sx = s * (W - 2), z = -Math.max(3, d), y = groundY(sx, z), g = new THREE.Group(); g.position.set(sx, y, z);
        g.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.4, 5, 0.4), toon("#5a3a20")), { _p: [0, 2.5, 0] }));
        const board = new THREE.Mesh(new THREE.BoxGeometry(6, 1.9, 0.25), [toon("#6a4426"), toon("#6a4426"), toon("#6a4426"), toon("#6a4426"), new THREE.MeshToonMaterial({ map: t, gradientMap: toonRamp() }), toon("#6a4426")]);
        board.position.y = 4.4; g.add(board); this.add(g);
      }
    }
  }
  platform() {
    // Throwing Line: a wooden deck behind the line, ball racks, the Research Board and the Poké Mart stall
    const deck = new THREE.Group(), wood = toon("#c89060", { map: pixTex("wood") });
    deck.add(put(new THREE.Mesh(new THREE.BoxGeometry(30, 0.4, 7), wood), { _p: [0, 0.2, 3.5] }));
    deck.add(put(new THREE.Mesh(new THREE.BoxGeometry(22, 0.12, 0.3), toon("#ffffff", { emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.3 })), { _p: [0, 0.45, 0.1] }));
    for (const x of [-15, 15]) deck.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.2, 7), wood), { _p: [x, 0.8, 3.5] }));
    // ball racks: crates with balls
    const BC = [["#e8303a", "#f4f4f4"], ["#2f7bff", "#f4f4f4"], ["#2a2a2a", "#ffd23d"], ["#8a3ad8", "#ff6ad5"]];
    for (let r = 0; r < 4; r++) { const x = -9 + r * 1.6; deck.add(put(new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.7, 1), wood), { _p: [x, 0.75, 5.8] }));
      for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), toon(BC[r][0])); b.position.set(x - 0.4 + i * 0.4, 1.25, 5.8); deck.add(b); } }
    this.add(deck);
    // Research Board (clickable): canvas texture redrawn by setBoard()
    this.boardCanvas = document.createElement("canvas"); this.boardCanvas.width = 512; this.boardCanvas.height = 320;
    this.boardTex = new THREE.CanvasTexture(this.boardCanvas); this.boardTex.colorSpace = THREE.SRGBColorSpace;
    const bg = new THREE.Group(); bg.position.set(12.5, 0.4, 4.5); bg.rotation.y = -0.5;
    for (const x of [-1.8, 1.8]) bg.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.4, 0.25), toon("#5a3a20")), { _p: [x, 1.7, 0] }));
    const board = new THREE.Mesh(new THREE.BoxGeometry(4, 2.5, 0.15), [wood, wood, wood, wood, new THREE.MeshBasicMaterial({ map: this.boardTex }), wood]); board.position.y = 2.5; bg.add(board);
    board.userData.click = "research"; this.clickables.push(board); this.add(bg);
    // Poké Mart stall (clickable) with a bouncy sign
    const st = new THREE.Group(); st.position.set(-12.5, 0.4, 4.5); st.rotation.y = 0.5;
    st.add(put(new THREE.Mesh(new THREE.BoxGeometry(4, 1.2, 1.4), toon("#4a7ad8")), { _p: [0, 0.6, 0] }));
    st.add(put(new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.15, 1.6), toon("#f4f4f4")), { _p: [0, 1.25, 0] }));
    for (const x of [-1.9, 1.9]) st.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.4, 0.15), toon("#f4f4f4")), { _p: [x, 2.4, 0.6] }));
    for (let i = 0; i < 6; i++) { const a = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 2), toon(i % 2 ? "#ffffff" : "#e8303a")); a.position.set(-1.8 + i * 0.72, 3.6, 0.2); a.rotation.x = 0.35; st.add(a); }
    const sc = document.createElement("canvas"); sc.width = 256; sc.height = 96; const sx = sc.getContext("2d");
    sx.fillStyle = "#2f7bff"; sx.beginPath(); sx.roundRect(4, 4, 248, 88, 20); sx.fill(); sx.lineWidth = 6; sx.strokeStyle = "#fff"; sx.stroke();
    sx.fillStyle = "#fff"; sx.font = "bold 46px system-ui, sans-serif"; sx.textAlign = "center"; sx.fillText("POKé MART", 128, 64);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true }));
    sign.position.set(0, 4.5, 0.6); st.add(sign);
    st.children.forEach((c) => { c.userData.click = "mart"; this.clickables.push(c); });
    this.add(st, (t) => { const k = 1 + Math.max(0, Math.sin(t * 3)) * 0.08; sign.scale.set(1 / Math.sqrt(k), k, 1); sign.position.y = 4.5 + Math.abs(Math.sin(t * 3)) * 0.15; });
  }
  setBoard(lines) {
    const x = this.boardCanvas.getContext("2d");
    x.fillStyle = "#3a5a3a"; x.fillRect(0, 0, 512, 320); x.strokeStyle = "#8a5a30"; x.lineWidth = 14; x.strokeRect(7, 7, 498, 306);
    x.fillStyle = "#fff6d8"; x.font = "bold 36px system-ui, sans-serif"; x.textAlign = "center"; x.fillText("RESEARCH BOARD", 256, 52);
    x.textAlign = "left"; x.font = "600 26px system-ui, sans-serif";
    lines.forEach((l, i) => { x.fillStyle = l.done ? "#9ae86a" : "#ffffff"; x.fillText((l.done ? "✓ " : "• ") + l.text, 30, 110 + i * 62); x.fillStyle = "#ffd23d"; x.font = "600 20px system-ui, sans-serif"; x.fillText(l.sub, 54, 136 + i * 62); x.font = "600 26px system-ui, sans-serif"; });
    this.boardTex.needsUpdate = true;
  }
  // camera-aware mood: blend biome moods by the distance the player is looking at; Arceus pushes everything purple
  update(t, dt, lookD, camera) {
    for (const f of this.ticks) f(t, dt);
    for (const o of this.root.children) if (o.isPoints && o.material.uniforms?.uT) o.material.uniforms.uT.value = t;
    const w = biomeWeights(lookD), keys = ["meadow", "woods", "crater", "ruins"];
    const mix = (prop) => { const c = new THREE.Color(0, 0, 0); keys.forEach((k, i) => { const m = new THREE.Color(MOOD[k][prop]); c.r += m.r * w[i]; c.g += m.g * w[i]; c.b += m.b * w[i]; }); return c.lerp(new THREE.Color(MOOD.arceus[prop]), this.arceus); };
    const num = (prop) => keys.reduce((s, k, i) => s + MOOD[k][prop] * w[i], 0) * (1 - this.arceus) + MOOD.arceus[prop] * this.arceus;
    this.skyU.top.value.copy(mix("top")); this.skyU.hor.value.copy(mix("hor")); this.skyU.uT.value = t; this.skyU.rays.value = this.arceus;
    this.scene.fog.color.copy(mix("fog")); this.scene.fog.near = num("fogN"); this.scene.fog.far = num("fogF");
    this.sun.color.copy(mix("sun")); this.sun.intensity = num("sunI"); this.hemi.groundColor.copy(mix("hemi"));
    this.cloudMat.color.set("#ffffff").lerp(new THREE.Color("#ffb07a"), w[2] * 0.7).lerp(new THREE.Color("#e0b0ff"), this.arceus);
    // the sun's shadow box follows the look point
    const lz = -lookD * 0.85; this.sun.position.set(camera.position.x + 40, 70, lz + 30); this.sun.target.position.set(camera.position.x * 0.3, 0, lz);
    this.skyMesh.position.copy(camera.position);
    // Arceus mood eases in / out
    this.arceus += ((this.arceusOn ? 1 : 0) - this.arceus) * Math.min(1, dt * 0.8);
    this.pillarMat.emissiveIntensity = this.arceus * (0.6 + Math.sin(t * 2) * 0.3); this.goldMat.opacity = this.arceus * 0.35;
    this.runeMat.color.set("#7ad8ff").lerp(new THREE.Color("#ffd23d"), this.arceus);
  }
  dispose() {
    this.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach((x) => { x.map?.dispose?.(); x.dispose(); }); });
    this.root.removeFromParent();
  }
}
