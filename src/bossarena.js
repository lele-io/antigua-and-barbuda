// Home arenas of the bosses (owner's ask: like Adam Smasher's neon rooftop, every boss gets its own map, and it must NOT be
// the same place as its awakening domain). Built from primitives (domainprops.js kit), all original geometry:
//   higuruma: Culling Game colony at dusk (barrier dome)        hisoka: the tower arena's fighting floor, packed stands
//   sukuna: a Tokyo crossing at night                           aizen: the fake town in daylight, four pillars, a Garganta
//   frieza: a conquered red planet                                              madara: the Valley of the End (two statues, waterfall)
//   dio: Cairo at night with his mansion                        akaza: dawn beside the wrecked night train
//   whitebeard: the deck of his whale-headed flagship at sea    shigaraki: a ward's back streets at night
//   banana: a banana plantation's cargo docks at a tropical sunset (his domain is a jungle temple)
// buildBossArena(scene, id, k) -> same shape as buildCyberArena: { sun, objs, court, update(dt), dispose() }.
import * as THREE from "three";
import { getModel, toonRamp } from "./assets.js";
import { COURT } from "./shuttle.js";
import { kit } from "./domainprops.js";

const { M, GLOW, box, cyl, ball, cone, at, face, around, rr, canvasTex } = kit;
const basic = (o) => new THREE.MeshBasicMaterial({ toneMapped: false, ...o });

function skyDome(top, hor, bot, stars) {
  return new THREE.Mesh(new THREE.SphereGeometry(470, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, hor: { value: new THREE.Color(hor) }, bot: { value: new THREE.Color(bot) }, st: { value: stars ? 1 : 0 } },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top, hor, bot; uniform float st; varying vec3 vD;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){ float y = vD.y; vec3 c = y > 0.0 ? mix(hor, top, smoothstep(0.0, 0.55, y)) : mix(hor, bot, smoothstep(0.0, 0.2, -y));
        if (st > 0.5) c += vec3(step(0.997, h(floor(vD.xz / (y + 0.3) * 160.0))) * smoothstep(0.1, 0.5, y));
        gl_FragColor = vec4(c, 1.0); }`,
  }));
}
function disc(dir, color, size, halo) {
  const g = new THREE.Group(), p = new THREE.Vector3(...dir).normalize().multiplyScalar(420);
  const tex = canvasTex(128, 128, (x, w) => { const gr = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, "#fff"); gr.addColorStop(0.9, "#fff"); gr.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = gr; x.fillRect(0, 0, w, w); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, fog: false, depthWrite: false, toneMapped: false })); s.position.copy(p); s.scale.setScalar(size); g.add(s);
  if (halo) { const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: halo, fog: false, depthWrite: false, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, toneMapped: false })); h.position.copy(p); h.scale.setScalar(size * 3); g.add(h); }
  return g;
}
const windowsTex = (base, lit, seed) => canvasTex(64, 128, (x, w, h) => {
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let y = 3; y < h; y += 7) for (let i = 3; i < w; i += 6) { x.fillStyle = r() < 0.35 ? lit : "rgba(0,0,0,0.35)"; x.fillRect(i, y, 3, 4); }
});
function towers(g, n, r0, r1, hMin, hMax, base, lit, seed) {
  const texs = [0, 1, 2].map((i) => { const t = windowsTex(base, lit, seed + i); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; });
  around(n, r0, r1, (x, z, i) => {
    const w = rr(6, 14), h = rr(hMin, hMax), t = texs[i % 3].clone(); t.needsUpdate = true; t.repeat.set(Math.round(w / 5), Math.round(h / 8));
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshToonMaterial({ map: t, gradientMap: toonRamp() }));
    b.position.set(x, h / 2, z); face(b); g.add(b);
  });
}
const streetLamp = (g, x, z, col = "#ffd08a") => { g.add(at(cyl(0.08, 0.1, 5, M("#2a2a30"), 6), x, 2.5, z), at(ball(0.3, M(col, 2.5), 8), x, 5.1, z)); };

// ---------------------------------------------------------------- the arenas
const ARENAS = {
  colony: {   // Higuruma: Culling Game colony at dusk, the barrier dome closing over the city
    sky: ["#3a2a5a", "#ff9a5a", "#3a2a3a"], sun: { dir: [0.8, 0.12, -0.5], color: "#ffb07a", size: 46 }, fog: ["#a86a5a", 60, 300],
    hemi: ["#ffd0b0", "#5a4a5a", 1.6], light: ["#ffb88a", 2.0], floor: "#5a5560", courtA: "#6a6e80", courtB: "#5e6274",
    build(g) {
      towers(g, 40, 30, 70, 14, 60, "#4a4458", "#ffcf8a", 7);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(140, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#1a1020", transparent: true, opacity: 0.28, side: THREE.BackSide, depthWrite: false, fog: false }));
      g.add(dome);
      const grid = new THREE.Mesh(new THREE.SphereGeometry(139, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ff6a8a", wireframe: true, transparent: true, opacity: 0.12, fog: false }));
      g.add(grid);
      for (const z of [-14, 14]) for (let x = -24; x <= 24; x += 12) streetLamp(g, x, z);
      around(10, 18, 26, (x, z) => { const car = box(4, 1.4, 2, M(["#8a2a2a", "#2a4a8a", "#d8d8d8"][Math.floor(rr(0, 3))])); car.position.set(x, 0.7, z); car.rotation.y = rr(0, 3); car.rotation.z = rr(-0.3, 0.3); g.add(car); });
    },
  },
  heavens: {   // Hisoka: the fighting floor high up the tower: stone ring, packed stands, big screens, ceiling lights
    sky: ["#14101c", "#2a2030", "#14101c"], fog: ["#2a2030", 50, 200], hemi: ["#fff0e0", "#3a3040", 1.3], light: ["#fff4e8", 1.6],
    floor: "#3a3440", floorY: -1.2, courtA: "#9a948a", courtB: "#8a847a",   // floorY: the stone ring is the floor here; the ground sits below it (same height = flicker)
    build(g) {
      const tiles = canvasTex(256, 256, (x, w) => { x.fillStyle = "#b8b0a2"; x.fillRect(0, 0, w, w); x.strokeStyle = "#8a8276"; x.lineWidth = 4; for (let i = 0; i <= w; i += 64) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, w); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); } });
      tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping; tiles.repeat.set(8, 6);
      const ring = new THREE.Mesh(new THREE.BoxGeometry(34, 0.8, 24), new THREE.MeshToonMaterial({ map: tiles, gradientMap: toonRamp() }));
      ring.position.y = -0.42; g.add(ring);
      // stands: tiers all around with a crowd of little heads
      const tier = M("#4a3a4a"), N = 900, heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshToonMaterial({ gradientMap: toonRamp() }), N);
      const m4 = new THREE.Matrix4(), col = new THREE.Color();
      for (let t = 0; t < 6; t++) { const r = 26 + t * 3; const ringT = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.3, r * 1.3, 1.2, 48, 1, true), tier); ringT.scale.z = 1 / 1.3 * 1.0; ringT.position.y = 1 + t * 1.6; ringT.material.side = THREE.DoubleSide; g.add(ringT); }
      for (let i = 0; i < N; i++) { const t = i % 6, a = rr(0, 6.28), r = 26 + t * 3 + 1; m4.makeTranslation(Math.cos(a) * r * 1.3, 2.2 + t * 1.6, Math.sin(a) * r); heads.setMatrixAt(i, m4); heads.setColorAt(i, col.setHSL(rr(0, 1), 0.4, rr(0.3, 0.7))); }
      g.add(heads);
      for (const x of [-1, 1]) { const scr = box(16, 9, 0.5, basic({ color: "#2a6aa8" })); scr.position.set(x * 30, 18, 0); face(scr); g.add(scr); g.add(at(box(17, 10, 0.4, M("#1a1a20")), x * 30.4, 18, 0)); }
      g.add(at(cyl(60, 60, 2, M("#1a141c"), 32), 0, 34, 0));
      for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * 6.28; g.add(at(ball(0.7, M("#fff0d8", 0.8), 8), Math.cos(a) * 20, 32, Math.sin(a) * 14)); }   // a few dim ceiling lamps (owner: was too bright)
    },
  },
  shibuya: {   // Sukuna: a big Tokyo crossing at night: zebra stripes, towers of lit windows, screens, a round tower
    sky: ["#04060f", "#1a2040", "#04060f"], stars: true, fog: ["#141a30", 60, 280], hemi: ["#c8d0ff", "#3a3040", 2.1], light: ["#d8e0ff", 1.9],
    floor: "#3a3a42", courtA: "#6a7080", courtB: "#646a7a",
    build(g) {
      for (const [x0, z0, rot] of [[0, -11, 0], [0, 11, 0], [-17, 0, 1], [17, 0, 1]]) for (let i = -7; i <= 7; i++) { const s = box(0.9, 0.02, 3.2, basic({ color: "#d8d8e0" })); s.position.set(rot ? x0 : x0 + i * 1.6, 0.01, rot ? z0 + i * 1.6 : z0); s.rotation.y = rot ? Math.PI / 2 : 0; g.add(s); }
      towers(g, 46, 30, 64, 20, 80, "#1a1c2a", "#ffe2a0", 21);
      around(8, 28, 34, (x, z, i) => { const s = box(10, 6, 0.4, basic({ color: ["#ff3a6a", "#3ab8ff", "#ffd23d", "#8a62ff"][i % 4] })); s.position.set(x, 20 + rr(0, 10), z); face(s); g.add(s); });
      const round = cyl(7, 7, 46, new THREE.MeshToonMaterial({ map: windowsTex("#c8c8d0", "#ffffff", 3), gradientMap: toonRamp() }), 24); round.position.set(-30, 23, -26); g.add(round);
      g.add(at(cyl(7.3, 7.3, 3, basic({ color: "#ff3a3a" }), 24), -30, 44, -26));
      for (const z of [-13, 13]) for (let x = -24; x <= 24; x += 8) streetLamp(g, x, z, "#ffb85a");
    },
  },
  karakura: {   // Aizen: the copied town in daylight, the four pillars at its corners, a Garganta tearing the sky
    sky: ["#3a7ad8", "#bfe2ff", "#8ab0d0"], sun: { dir: [-0.4, 0.7, -0.5], color: "#fff8e0", size: 40 }, fog: ["#bfe2ff", 80, 360],
    hemi: ["#ffffff", "#8a9a7a", 1.8], light: ["#fff4e0", 2.4], floor: "#8a8a8a", courtA: "#4a8a6a", courtB: "#447e60",
    build(g) {
      const walls = [M("#f2ece0"), M("#e8dcc8"), M("#d8e0e8")], roofs = [M("#3a4a6a"), M("#6a3a2a"), M("#3a5a4a")];
      around(44, 18, 44, (x, z, i) => { const w = rr(5, 9), h = rr(4, 8), hs = new THREE.Group(); hs.position.set(x, 0, z); face(hs); hs.add(at(box(w, h, w * 0.8, walls[i % 3]), 0, h / 2, 0)); const rf = cone(w * 0.75, 3, roofs[i % 3], 4); rf.rotation.y = Math.PI / 4; rf.scale.z = 0.8; rf.position.y = h + 1.5; hs.add(rf); g.add(hs); });
      around(16, 15, 17, (x, z) => { g.add(at(cyl(0.15, 0.18, 9, M("#6a5a4a"), 6), x, 4.5, z), at(box(2, 0.12, 0.12, M("#6a5a4a")), x, 8.4, z)); });
      for (const [x, z] of [[-60, -45], [60, -45], [-60, 45], [60, 45]]) { g.add(at(cyl(3, 3.4, 60, M("#f4f4f4"), 16), x, 30, z), at(cyl(4, 4, 2, M("#c8c8d0"), 16), x, 61, z)); }
      const crack = canvasTex(256, 512, (x, w, h) => { x.fillStyle = "#000"; x.beginPath(); x.moveTo(w / 2, 0); for (let y = 0; y <= h; y += 24) x.lineTo(w / 2 + (Math.random() - 0.5) * 60 + 30 * Math.sin(y / h * 3.14), y); for (let y = h; y >= 0; y -= 24) x.lineTo(w / 2 + (Math.random() - 0.5) * 60 - 30 * Math.sin(y / h * 3.14) - 20, y); x.fill(); });
      const gar = new THREE.Mesh(new THREE.PlaneGeometry(26, 52), new THREE.MeshBasicMaterial({ map: crack, transparent: true, alphaTest: 0.5, color: "#000", fog: false }));
      gar.material.alphaMap = crack; gar.position.set(40, 70, -90); face(gar); g.add(gar);
    },
  },
  conquest: {   // Frieza: a conquered red planet (NOT Namek, that is his domain): red dust, rock spires, his soldiers' round pods
    sky: ["#3a1a2a", "#d8907a", "#4a2a2a"], sun: { dir: [-0.6, 0.25, -0.6], color: "#ffe0a0", size: 30 }, fog: ["#a87a70", 60, 300],
    hemi: ["#ffe8e0", "#5a3a3a", 1.7], light: ["#ffe8d0", 2.2], floor: "#8a6458", courtA: "#9a8478", courtB: "#927c70",
    build(g, sx) {
      const planet = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 16), new THREE.MeshBasicMaterial({ color: "#a8505a", fog: false })); planet.position.set(120, 150, -330); g.add(planet);
      const ringP = new THREE.Mesh(new THREE.RingGeometry(75, 95, 48), new THREE.MeshBasicMaterial({ color: "#e8b8a0", side: THREE.DoubleSide, transparent: true, opacity: 0.5, fog: false })); ringP.position.copy(planet.position); ringP.rotation.set(1.2, 0.3, 0); g.add(ringP);
      const rock = [M("#7a5048"), M("#6a463e"), M("#8a5e50")];
      around(30, 26, 70, (x, z, i) => { const h = rr(10, 40), s = cyl(rr(1, 3), rr(4, 8), h, rock[i % 3], 7); s.position.set(x, h / 2, z); s.rotation.set(rr(-0.15, 0.15), rr(0, 3), rr(-0.15, 0.15)); g.add(s); });
      around(9, 18, 30, (x, z) => { const p = ball(1.6, M("#e8e8f0"), 16); p.position.set(x, 1.2, z); g.add(p); g.add(at(ball(0.9, M("#a83a5a"), 10), x, 1.6, z)); const cr = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.5, 6, 16), rock[2]); cr.rotation.x = Math.PI / 2; cr.position.set(x, 0.1, z); g.add(cr); });
      around(16, 14, 22, (x, z) => { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(rr(0.6, 1.6), 0), rock[1]); r.position.set(x, 0.4, z); g.add(r); });
    },
  },
  valley: {   // Madara: the Valley of the End: canyon walls, a river around the stone platform, the waterfall, two statues
    sky: ["#4a7ab8", "#d8e8f0", "#6a8a9a"], sun: { dir: [0.3, 0.6, 0.7], color: "#fff4e0", size: 34 }, fog: ["#c8d8e0", 70, 320],
    hemi: ["#f0f4ff", "#5a6a5a", 1.7], light: ["#fff4e0", 2.2], floor: "#7a7468", water: "#3a7aa8", courtA: "#8a8478", courtB: "#827c70",
    build(g, sx) {
      const rock = [M("#8a7a68"), M("#7a6a5a"), M("#6a5e50")];
      for (const z of [-1, 1]) for (let i = 0; i < 14; i++) { const h = rr(30, 60), b = box(rr(10, 16), h, rr(8, 14), rock[i % 3]); b.position.set(-70 + i * 11, h / 2 - 4, z * rr(34, 40)); b.rotation.y = rr(-0.3, 0.3); g.add(b); }
      // the waterfall at the far end
      const fall = new THREE.Mesh(new THREE.PlaneGeometry(36, 44), basic({ color: "#e8f6ff", transparent: true, opacity: 0.85 })); fall.position.set(-sx * 68, 18, 0); face(fall); g.add(fall);
      g.add(at(box(40, 50, 6, rock[1]), -sx * 72, 21, 0));
      const mist = new THREE.Mesh(new THREE.SphereGeometry(14, 16, 10), GLOW("#ffffff", 0.18)); mist.position.set(-sx * 64, 0, 0); g.add(mist);
      // two great statues facing each other across the river, hands in a seal
      for (const z of [-1, 1]) {
        const s = new THREE.Group(); s.position.set(sx * 8, -2, z * 26); s.rotation.y = z > 0 ? Math.PI : 0; g.add(s);
        const st = M(z > 0 ? "#9a8e7c" : "#8a8070");
        s.add(at(box(6, 14, 5, st), 0, 7, 0), at(box(9, 12, 6, st), 0, 20, 0), at(ball(3, st, 12), 0, 29, 0.5));
        for (const x of [-1, 1]) s.add(at(box(2.5, 9, 2.5, st), x * 5.5, 19, 1.5));
        s.add(at(box(3, 3, 3, st), 0, 18, 4));
        if (z > 0) for (let k = 0; k < 6; k++) { const hair = cone(1.2, 8, st, 5); hair.position.set(rr(-2.5, 2.5), 26, -2.5); hair.rotation.x = 2.6; g.add(hair); s.add(hair); }
      }
    },
  },
  cairo: {   // DIO: Cairo at night: sandstone streets, domes and minarets, his mansion looming behind him
    sky: ["#060814", "#2a2440", "#0a0a14"], stars: true, moon: { dir: [-0.5, 0.45, -0.6], color: "#f8f4e0", size: 60 }, fog: ["#2a2438", 60, 280],
    hemi: ["#c8c8ff", "#3a2a1a", 1.4], light: ["#d8d8ff", 1.6], floor: "#6a5a44", courtA: "#7a6a52", courtB: "#74644c",
    build(g, sx) {
      const sand = [M("#a8885a"), M("#9a7a50"), M("#b8986a")];
      around(34, 24, 50, (x, z, i) => { if (Math.abs(x - sx * 34) < 16 && Math.abs(z) < 16) return; const w = rr(5, 9), h = rr(6, 16); g.add(at(box(w, h, w, sand[i % 3]), x, h / 2, z)); if (i % 3 === 0) g.add(at(ball(w * 0.38, sand[(i + 1) % 3], 16), x, h, z)); if (i % 6 === 0) g.add(at(cyl(0.7, 0.9, h + 10, sand[0], 10), x + w * 0.4, (h + 10) / 2, z), at(cone(1.1, 3, sand[1], 10), x + w * 0.4, h + 11.5, z)); });
      const man = new THREE.Group(); man.position.set(sx * 36, 0, 0); face(man); g.add(man);
      const dk = M("#2a2230"), trim = M("#5a4a3a");
      man.add(at(box(26, 18, 12, dk), 0, 9, 0), at(box(27, 1, 13, trim), 0, 18.5, 0));
      for (const x of [-11, 11]) man.add(at(cyl(2.5, 2.5, 26, dk, 10), x, 13, 4), at(cone(3.2, 7, trim, 10), x, 29.5, 4));
      for (let r = 0; r < 2; r++) for (let i = -4; i <= 4; i++) man.add(at(box(1.4, 2.6, 0.2, basic({ color: Math.abs(i * 7 + r * 3) % 3 ? "#ffcf7a" : "#3a3040" })), i * 2.4, 5 + r * 6, 6.05));
      man.add(at(box(4, 6, 0.3, M("#1a1014")), 0, 3, 6.1));
      for (const z of [-13, 13]) for (let x = -20; x <= 20; x += 10) streetLamp(g, x, z, "#ffcf7a");
    },
  },
  train: {   // Akaza: the sun is coming up over the field where the night train went off the rails
    sky: ["#3a4a8a", "#ffb070", "#5a4a5a"], sun: { dir: [0.9, 0.05, 0.3], color: "#ffd08a", size: 60, halo: "#ff9a5a" }, fog: ["#d8a088", 60, 300],
    hemi: ["#ffe0c8", "#4a5a3a", 1.6], light: ["#ffc890", 2.1], floor: "#4a6a34", courtA: "#7a6a5a", courtB: "#746454",
    build(g, sx) {
      const rail = M("#5a5a62"), sleeper = M("#4a3424");
      for (const z of [-0.8, 0.8]) g.add(at(box(140, 0.2, 0.15, rail), 0, 0.2, -18 + z));
      for (let x = -70; x <= 70; x += 2) g.add(at(box(0.5, 0.15, 2.6, sleeper), x, 0.08, -18));
      // wrecked cars: dark green, lit windows, lying at angles along the track
      const car = M("#1a3a2a"), roof = M("#2a2a2a");
      for (let i = 0; i < 6; i++) {
        const c = new THREE.Group(); c.position.set(-30 + i * 13 * sx, 1.6, -21 - (i % 2) * 3); c.rotation.set(0, rr(-0.4, 0.4), i % 3 === 1 ? 1.3 : rr(-0.25, 0.25)); g.add(c);
        c.add(at(box(12, 3, 3, car), 0, 0, 0), at(box(12, 0.4, 3.2, roof), 0, 1.7, 0));
        for (let k = -2; k <= 2; k++) c.add(at(box(1.4, 1, 3.05, basic({ color: "#ffd890" })), k * 2.2, 0.3, 0));
      }
      const loco = new THREE.Group(); loco.position.set(sx * 44, 2, -20); loco.rotation.z = 0.5; g.add(loco);
      loco.add(at(cyl(1.8, 1.8, 10, M("#1a1a1e"), 14), 0, 0, 0)); loco.children[0].rotation.z = Math.PI / 2; loco.add(at(cyl(0.6, 0.8, 3, M("#1a1a1e"), 10), 3, 2.3, 0));
      const smoke = new THREE.Mesh(new THREE.SphereGeometry(4, 12, 8), GLOW("#c8c0b8", 0.25)); smoke.position.set(sx * 46, 8, -20); g.add(smoke);
      const pine = M("#1e3a2a"), trunk = M("#3a2a1a");
      around(40, 30, 50, (x, z) => { if (z < -12 && z > -26) return; const h = rr(8, 16); g.add(at(cyl(0.3, 0.45, h * 0.4, trunk, 6), x, h * 0.2, z)); for (let k = 0; k < 3; k++) g.add(at(cone(h * 0.22 * (1 - k * 0.22), h * 0.4, pine, 7), x, h * (0.35 + k * 0.2), z)); });
    },
  },
  mobydick: {   // Whitebeard: the deck of his whale-headed flagship, open sea all around
    sky: ["#3a8ae8", "#d8f0ff", "#5aa0d8"], sun: { dir: [0.4, 0.75, 0.4], color: "#fffbe8", size: 34 }, fog: ["#c8e8ff", 90, 380],
    hemi: ["#ffffff", "#4a6a8a", 1.8], light: ["#fff8e8", 2.4], floor: "#9a6a3a", water: "#2a6ab0", courtA: "#a87a4a", courtB: "#a07244",
    build(g, sx) {
      const planks = canvasTex(256, 256, (x, w) => { x.fillStyle = "#a8763e"; x.fillRect(0, 0, w, w); x.strokeStyle = "#6a4422"; x.lineWidth = 3; for (let i = 0; i <= w; i += 32) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); } for (let i = 0; i < 24; i++) { const y = Math.floor(Math.random() * 8) * 32; x.beginPath(); x.moveTo(Math.random() * w, y); x.lineTo(Math.random() * w, y + 32); x.stroke(); } });
      planks.wrapS = planks.wrapT = THREE.RepeatWrapping; planks.repeat.set(6, 4);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(46, 4, 26), new THREE.MeshToonMaterial({ map: planks, gradientMap: toonRamp() })); deck.position.y = -2.01; g.add(deck);
      const hull = M("#f2f0ec"), wood = M("#6a4422");
      g.add(at(box(46, 6, 1, hull), 0, -3, 13.5), at(box(46, 6, 1, hull), 0, -3, -13.5));
      for (const z of [-13, 13]) { g.add(at(box(46, 0.25, 0.3, wood), 0, 1.2, z)); for (let x = -22; x <= 22; x += 2) g.add(at(cyl(0.08, 0.08, 1.2, wood, 5), x, 0.6, z)); }
      // the whale head at the bow
      const head = new THREE.Group(); head.position.set(sx * 30, 0, 0); g.add(head);
      const wh = ball(9, hull, 24); wh.scale.set(1.3, 0.9, 1.1); head.add(wh);
      for (const z of [-1, 1]) head.add(at(ball(1.1, M("#1f1b24"), 10), sx * 6, 2.5, z * 6.5));
      head.add(at(box(sx * 1 * 10, 0.5, 9, M("#7a3a3a")), sx * 6, -3, 0));
      // masts, sails and the jolly roger (skull with a crescent moustache)
      const jolly = canvasTex(256, 256, (x) => { x.fillStyle = "#1a1a1e"; x.fillRect(0, 0, 256, 256); x.fillStyle = "#f4f4f4"; x.beginPath(); x.arc(128, 110, 52, 0, 7); x.fill(); x.fillRect(100, 150, 56, 30); x.fillStyle = "#1a1a1e"; x.beginPath(); x.arc(108, 105, 13, 0, 7); x.arc(148, 105, 13, 0, 7); x.fill(); x.strokeStyle = "#f4f4f4"; x.lineWidth = 14; x.beginPath(); x.arc(128, 170, 70, Math.PI * 1.1, Math.PI * 1.9, true); x.stroke(); x.lineWidth = 16; x.beginPath(); x.moveTo(40, 220); x.lineTo(216, 40); x.moveTo(216, 220); x.lineTo(40, 40); x.stroke(); });
      for (const x of [-sx * 14, sx * 2]) {
        g.add(at(cyl(0.5, 0.7, 30, wood, 8), x, 15, -16));
        for (const [y, w] of [[12, 14], [21, 11]]) g.add(at(box(0.3, 7, w, M("#f8f6f0")), x + 0.4, y, -16));
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ map: jolly, side: THREE.DoubleSide })); flag.position.set(x + 2.5, 28, -16); g.add(flag);
      }
      around(6, 80, 120, (x, z, i) => { const s = kit.ship(i % 2 ? "#6a3a1a" : "#f2f0ec", "#f8f8f8"); s.position.set(x, -4, z); s.rotation.y = rr(0, 6); s.scale.setScalar(2); g.add(s); });
    },
  },
  plantation: {   // Banana Lord: the plantation's cargo docks at sunset: plank pier, crates, a forklift, banana palms, a freighter
    sky: ["#3a2a6a", "#ffb86a", "#ff8a5a"], sun: { dir: [0.5, 0.18, 0.6], color: "#ffcf7a", size: 46, halo: "#ff9a5a" }, fog: ["#ffb88a", 90, 360],
    hemi: ["#ffe8c8", "#5a4a6a", 1.7], light: ["#ffd8a0", 2.3], floor: "#8a6a44", water: "#2a7aa0", courtA: "#b8935c", courtB: "#ae8954",
    build(g) {
      const planks = canvasTex(256, 256, (x, w) => { x.fillStyle = "#9a7448"; x.fillRect(0, 0, w, w); x.strokeStyle = "#5a3e22"; x.lineWidth = 3; for (let i = 0; i <= w; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, w); x.stroke(); } for (let i = 0; i < 40; i++) { x.fillStyle = "rgba(60,40,20,.25)"; x.fillRect(Math.random() * w, Math.random() * w, 2, 10); } });
      planks.wrapS = planks.wrapT = THREE.RepeatWrapping; planks.repeat.set(10, 6);
      const pier = new THREE.Mesh(new THREE.BoxGeometry(60, 1, 36), new THREE.MeshToonMaterial({ map: planks, gradientMap: toonRamp() })); pier.position.y = -0.52; pier.receiveShadow = true; g.add(pier);
      const wood = M("#5a3e22"), dark = M("#2a2a30"), yel = M("#ffd83a"), green = M("#3a8a3a"), leafM = M("#4aa03a"), trunk = M("#8a6a44");
      for (let x = -29; x <= 29; x += 4) for (const z of [-18, 18]) g.add(at(cyl(0.3, 0.3, 5, wood, 8), x, -2.5, z));   // pilings
      for (let x = -28; x <= 28; x += 7) for (const z of [-17.6, 17.6]) { g.add(at(cyl(0.25, 0.3, 0.7, dark, 8), x, 0.3, z)); g.add(at(cyl(0.38, 0.38, 0.12, dark, 8), x, 0.68, z)); }   // bollards
      // crates with the plantation's banana stamp, stacked along both sides
      const stamp = canvasTex(128, 128, (x) => { x.fillStyle = "#b8864a"; x.fillRect(0, 0, 128, 128); x.strokeStyle = "#6a4422"; x.lineWidth = 8; x.strokeRect(4, 4, 120, 120); x.beginPath(); x.moveTo(4, 4); x.lineTo(124, 124); x.stroke();
        x.fillStyle = "#ffd83a"; x.strokeStyle = "#3a2a10"; x.lineWidth = 4; x.beginPath(); x.arc(64, 30, 46, 0.5, 2.6); x.arc(64, 16, 52, 2.5, 0.6, true); x.closePath(); x.fill(); x.stroke(); });
      const crateM = new THREE.MeshToonMaterial({ map: stamp, gradientMap: toonRamp() });
      const stack = (x, z, n) => { for (let i = 0; i < n; i++) { const c = at(box(1.6, 1.6, 1.6, crateM), x + rr(-0.15, 0.15), 0.8 + i * 1.6, z + rr(-0.15, 0.15)); c.rotation.y = rr(-0.2, 0.2); g.add(c); } };
      for (const [x, z, n] of [[-24, -14, 3], [-22, -14, 2], [-24, -12, 1], [16, -15, 2], [24, 14, 3], [22, 14, 1], [-18, 15, 2], [-14, 15.5, 1], [28, -12, 2]]) stack(x, z, n);
      // forklift carrying a crate
      const fork = new THREE.Group(); fork.position.set(-20, 0, 10); fork.rotation.y = 0.6; g.add(fork);
      fork.add(at(box(2.2, 1.2, 1.4, yel), 0, 1, 0), at(box(1, 0.9, 1.4, yel), -0.6, 1.9, 0), at(box(0.06, 1.4, 1.3, M("#9ad0ff", 0.2)), -0.1, 2.4, 0));
      fork.add(at(box(1.4, 0.12, 1.5, dark), -0.5, 3.1, 0));
      for (const z of [-0.5, 0.5]) { fork.add(at(box(0.12, 3.2, 0.12, dark), 1.2, 1.9, z)); fork.add(at(box(1.4, 0.1, 0.18, dark), 1.9, 0.9, z)); }
      for (const [x, z] of [[-0.7, -0.75], [-0.7, 0.75], [0.7, -0.75], [0.7, 0.75]]) { const w = at(cyl(0.38, 0.38, 0.3, dark, 12), x, 0.38, z); w.rotation.x = Math.PI / 2; fork.add(w); }
      fork.add(at(box(1.5, 1.5, 1.5, crateM), 1.95, 1.75, 0));
      // banana palms (they sway: arena update)
      const palm = (x, z, h) => {
        const t = new THREE.Group(); t.position.set(x, 0, z); t.userData.sway = rr(0.6, 1.2); t.rotation.y = rr(0, 6); g.add(t);
        for (let i = 0; i < 5; i++) { const s = at(cyl(0.28 - i * 0.03, 0.34 - i * 0.03, h / 5, trunk, 7), 0, h / 10 + i * h / 5, 0); s.rotation.z = i * 0.03; t.add(s); }
        for (let i = 0; i < 7; i++) {
          const piv = new THREE.Group(); piv.position.y = h; piv.rotation.y = i / 7 * Math.PI * 2; t.add(piv);
          const lf = ball(1, leafM, 10); lf.scale.set(0.55, 0.06, 2.6); lf.position.set(0, -0.3, 2.2); lf.rotation.x = 0.45; piv.add(lf);
        }
        const bunch = new THREE.Group(); bunch.position.set(0.35, h - 0.9, 0); t.add(bunch);
        bunch.add(at(cyl(0.05, 0.05, 1.4, trunk, 5), 0, 0, 0));
        for (let i = 0; i < 14; i++) { const bn = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.07, 5, 8, 2.2), i % 4 ? green : yel); bn.position.set(Math.cos(i * 1.3) * 0.2, -0.5 + (i % 5) * 0.2, Math.sin(i * 1.3) * 0.2); bn.rotation.set(1.4, i * 1.3, 0.4); bunch.add(bn); }
      };
      around(18, 24, 40, (x, z) => { if (Math.abs(z) < 19 && Math.abs(x) < 30) return; palm(x, z, rr(6, 9)); });
      for (const [x, z] of [[-27, -16.5], [27, 16.5], [27, -16.5], [-27, 16.5]]) palm(x, z, rr(6.5, 8));
      // warehouse sheds with corrugated roofs behind both ends
      for (const sx of [-1, 1]) {
        const shed = new THREE.Group(); shed.position.set(sx * 38, 0, 0); g.add(shed);
        shed.add(at(box(10, 7, 26, M("#d8c8a8")), 0, 3.5, 0), at(box(11, 0.4, 27, M("#a84a2a")), 0, 7.4, 0), at(box(0.2, 4.5, 8, dark), -sx * 5.05, 2.3, 0));
        const sign = canvasTex(256, 64, (x) => { x.fillStyle = "#ffd83a"; x.fillRect(0, 0, 256, 64); x.fillStyle = "#3a2a10"; x.font = "bold 40px sans-serif"; x.textAlign = "center"; x.fillText("BANANA CO.", 128, 46); });
        const sg = new THREE.Mesh(new THREE.PlaneGeometry(8, 2), new THREE.MeshBasicMaterial({ map: sign })); sg.position.set(-sx * 5.12, 5.6, 0); sg.rotation.y = -sx * Math.PI / 2; shed.add(sg);
      }
      // a banana freighter moored offshore + a container crane
      const ship = new THREE.Group(); ship.position.set(0, -2, -46); g.add(ship);
      ship.add(at(box(60, 6, 12, M("#2a4a7a")), 0, 0, 0), at(box(60, 0.6, 12.2, M("#b02a2a")), 0, -2.6, 0), at(box(10, 8, 9, M("#f2f0ec")), -22, 7, 0));
      for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) ship.add(at(box(5.5, 2.4, 2.6, M(["#ffd83a", "#3a8a3a", "#c84a2a", "#3a6ac8"][(i + j) % 4])), -12 + i * 4.4 * 1.2, 4.2 + j * 2.4, 0));
      const crane = new THREE.Group(); crane.position.set(16, 0, -30); g.add(crane);
      for (const [x, z] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) crane.add(at(box(0.6, 20, 0.6, yel), x, 10, z));
      crane.add(at(box(7, 1.4, 34, yel), 0, 20.5, -8), at(box(4, 3, 4, dark), 0, 18, -2));
    },
  },
  rumble: {   // Founding Titan: the Rumbling: a flattened countryside under a smoky orange sky, the broken Wall behind him, steam
    sky: ["#3a2a2a", "#e88a4a", "#4a3028"], sun: { dir: [0.2, 0.18, -0.9], color: "#ffd09a", size: 50, halo: "#ff8a4a" }, fog: ["#a8705a", 50, 260],
    hemi: ["#ffe0c8", "#5a3a2a", 1.7], light: ["#ffd8b0", 2.0], floor: "#6a5a44", courtA: "#8a7a62", courtB: "#82725a",
    build(g, sx) {
      const wall = M("#a89a86"), wallD = M("#8a7c6a");
      // the Wall: a huge curved stretch far behind him, with a gap smashed through it
      for (let i = -9; i <= 9; i++) { if (Math.abs(i) < 2) continue; const a = i * 0.07, r = 140; const seg = box(16, 50 - Math.abs(i) * 0.6, 8, i % 2 ? wall : wallD); seg.position.set(sx * Math.cos(a) * r, 22, Math.sin(a) * r); seg.rotation.y = -a; g.add(seg); }
      around(12, 60, 90, (x, z) => { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(rr(2, 6), 0), wallD); r.position.set(x, 1, z); r.rotation.set(rr(0, 3), rr(0, 3), 0); g.add(r); });
      // trampled town: roofless houses and splintered beams around the court
      const plaster = [M("#d8ccb8"), M("#c8b89e")], beam = M("#5a3a22");
      around(30, 20, 50, (x, z, i) => { const w = rr(4, 7), h = rr(1, 3.5); g.add(at(box(w, h, w * 0.8, plaster[i % 2]), x, h / 2, z)); const b2 = box(0.3, 0.3, rr(3, 6), beam); b2.position.set(x + rr(-2, 2), h + 0.2, z); b2.rotation.set(rr(-0.4, 0.4), rr(0, 3), rr(-0.3, 0.3)); g.add(b2); });
      // giant footprints pressed into the fields
      around(14, 18, 34, (x, z) => { const f = new THREE.Mesh(new THREE.CircleGeometry(2.4, 14), M("#4a3e30")); f.rotation.x = -Math.PI / 2; f.scale.y = 1.7; f.position.set(x, 0.02, z); g.add(f); });
      // steam columns on the horizon
      around(10, 90, 160, (x, z) => { const s = new THREE.Mesh(new THREE.CylinderGeometry(6, 12, 60, 12, 1, true), GLOW("#f2e0d0", 0.08)); s.position.set(x, 30, z); g.add(s); });
    },
  },
  kamino: {   // Shigaraki: a ward's back streets at night: apartment blocks, vending machines, a dim bar sign
    sky: ["#05040a", "#1e1a24", "#05040a"], fog: ["#1a1820", 40, 220], hemi: ["#d8d0e8", "#3a3430", 2.1], light: ["#d8d0e8", 1.8],
    floor: "#3a3a3e", courtA: "#6e6a72", courtB: "#68646c",
    build(g) {
      towers(g, 44, 26, 56, 10, 34, "#2e2a30", "#e8c88a", 41);
      around(14, 16, 22, (x, z, i) => { if (i % 2) streetLamp(g, x, z, "#f0d8a0"); else { const v = box(1.2, 2, 0.9, basic({ color: ["#e8f0ff", "#ffe0e0"][i % 2 ? 1 : 0] })); v.position.set(x, 1, z); face(v); g.add(v); } });
      // (no overhead power lines: they crossed the camera over the court; owner asked to remove them)
      const sign = canvasTex(256, 96, (x) => { x.fillStyle = "#1a1014"; x.fillRect(0, 0, 256, 96); x.fillStyle = "#ff8a5a"; x.font = "bold 56px serif"; x.textAlign = "center"; x.fillText("BAR", 128, 66); });
      const sb = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.9), basic({ map: sign })); sb.position.set(-26, 5, -22); face(sb); g.add(sb);
      around(30, 13, 26, (x, z) => { const t = box(rr(0.3, 1), rr(0.2, 0.6), rr(0.3, 1), M("#3a3634")); t.position.set(x, 0.15, z); t.rotation.y = rr(0, 3); g.add(t); });
    },
  },
};

export function buildBossArena(scene, id, k = 1) {
  const A = ARENAS[id] || ARENAS.colony, objs = [], add = (o) => { scene.add(o); objs.push(o); return o; };
  kit.reseed(7 + id.length * 131);
  scene.background = new THREE.Color(A.fog[0]);
  scene.fog = new THREE.Fog(A.fog[0], A.fog[1], A.fog[2]);
  add(skyDome(A.sky[0], A.sky[1], A.sky[2], A.stars)).renderOrder = -10;
  if (A.sun) add(disc(A.sun.dir, A.sun.color, A.sun.size, A.sun.halo || A.sun.color));
  if (A.moon) add(disc(A.moon.dir, A.moon.color, A.moon.size, "#c8c8ff"));
  add(new THREE.HemisphereLight(A.hemi[0], A.hemi[1], A.hemi[2]));
  const sun = add(new THREE.DirectionalLight(A.light[0], A.light[1]));
  const ld = new THREE.Vector3(...(A.sun?.dir || A.moon?.dir || [0.4, 0.8, 0.3])); ld.y = Math.max(ld.y, 0.5); ld.normalize();
  sun.position.copy(ld).multiplyScalar(40); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const S = 16 * k; Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 120 });
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
  // court: the island court's lines / net / posts, recolored for this place
  const court = getModel("court"), keep = new Set(["Lines", "Net", "NetTape", "Post", "Post.001", "SideA", "SideB"]);
  for (const c of [...court.children]) if (!keep.has(c.name)) court.remove(c);
  court.traverse((o) => {
    if (!o.isMesh || o.userData.outline || o.material?.name === "Outline") return;
    const n = o.material.name;
    if (n === "CourtA") { o.material = o.material.clone(); o.material.color.set(A.courtA); }
    else if (n === "CourtB") { o.material = o.material.clone(); o.material.color.set(A.courtB); }
  });
  court.scale.set(k, 1, k); add(court);
  // ground (+ water around it for the river / sea maps)
  const AX = COURT.arenaX, AZ = COURT.arenaZ;
  if (A.water) {
    const w = add(new THREE.Mesh(new THREE.CircleGeometry(400, 48), new THREE.MeshToonMaterial({ color: A.water, gradientMap: toonRamp() })));
    w.rotation.x = -Math.PI / 2; w.position.y = id === "mobydick" ? -4 : -0.6; w.userData.water = true;
    if (id !== "mobydick") { const pl = add(new THREE.Mesh(new THREE.BoxGeometry(AX * 2 + 8, 1.2, AZ * 2 + 8), M(A.floor))); pl.position.y = -0.61; pl.receiveShadow = true; }
  } else {
    const fl = add(new THREE.Mesh(new THREE.CircleGeometry(400, 48), new THREE.MeshToonMaterial({ color: A.floor, gradientMap: toonRamp() })));
    fl.rotation.x = -Math.PI / 2; fl.position.y = A.floorY ?? -0.01; fl.receiveShadow = true;
  }
  const g = add(new THREE.Group()); g.userData.decor = true;   // the arena's props: hidden in Ultra low (gfx.js)
  A.build(g, 1);
  g.traverse((o) => { if (o.isMesh && !(o.material?.blending === THREE.AdditiveBlending)) o.castShadow = false; });
  let t = 0;
  const sway = []; g.traverse((o) => { if (o.userData.sway) sway.push(o); });   // palms etc. rock in the wind
  const water = objs.find((o) => o.userData.water);
  if (water) water.userData.y0 = water.position.y;
  return {
    sun, objs, court,
    // bob around its own height (it used to add sin(t)·0.002 every frame: while the game was paused t stood still and the sea
    // kept rising until it covered Whitebeard's deck and the net)
    update(dt) { t += dt; if (water) water.position.y = water.userData.y0 + Math.sin(t * 0.8) * 0.12; for (const o of sway) o.rotation.z = Math.sin(t * o.userData.sway + o.position.x) * 0.04; },
    dispose() { for (const o of objs) scene.remove(o); },
  };
}
