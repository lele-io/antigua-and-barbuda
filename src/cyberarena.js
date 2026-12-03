// Ironclad's arena: a rooftop court in a rain-soaked neon megacity at night (cyberpunk-anime mood: a huge pale moon over
// the skyline, an elevated train sliding past, flying cars, holo billboards, magenta / cyan / yellow neon, rain).
// All original: the signs use made-up words, no real brands or places. Replaces buildEnv + the floating-island court for
// any match with a boss in it (match.build). `k` = court scale (bigger court for 3-4 players vs Ironclad).
import * as THREE from "three";
import { getModel, toonRamp } from "./assets.js";
import { COURT } from "./shuttle.js";

const NEON = ["#c84a86", "#4ab8c8", "#c8b04a", "#8a62c0", "#c8704a", "#5ab884"];   // muted neon (owner: less flashy)
function rng(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const canvas = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const basic = (o) => new THREE.MeshBasicMaterial({ toneMapped: false, ...o });
const glowAdd = (color, o = {}) => basic({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...o });

// lit-window facade: dark glass with rows of windows, some lit warm / cyan / magenta
function windowTex(seed) {
  const r = rng(seed);
  return canvas(64, 128, (x, w, h) => {
    x.fillStyle = "#2a2540"; x.fillRect(0, 0, w, h);
    for (let y = 2; y < h; y += 6) for (let i = 2; i < w; i += 5) {
      const v = r();
      if (v < 0.75) continue;
      x.fillStyle = v > 0.985 ? "#c86a9a" : v > 0.96 ? "#6ab8c8" : v > 0.88 ? "#d8b67a" : "#2e2a40";
      x.fillRect(i, y, 3, 3);
    }
  });
}
function signTex(text, color, vertical) {
  const W = vertical ? 128 : 512, H = vertical ? 512 : 128;
  return canvas(W, H, (x) => {
    x.fillStyle = "rgba(5,3,12,0.85)"; x.fillRect(0, 0, W, H);
    x.strokeStyle = color; x.lineWidth = 8; x.strokeRect(6, 6, W - 12, H - 12);
    x.fillStyle = color; x.shadowColor = color; x.shadowBlur = 24; x.textAlign = "center"; x.textBaseline = "middle";
    if (vertical) { x.font = "bold 78px 'Lilita One', sans-serif"; [...text].forEach((ch, i, a) => x.fillText(ch, W / 2, H / 2 + (i - (a.length - 1) / 2) * 82)); }
    else { x.font = "bold 84px 'Lilita One', sans-serif"; x.fillText(text, W / 2, H / 2 + 4); }
  });
}
const SIGNS = [["RALLY.EXE", 0], ["NO FUTURE", 0], ["MOONSHOT", 0], ["CHROME HEART", 0], ["OVERDRIVE", 0], ["SMASH OR DIE", 0], ["電脳", 1], ["ネオン", 1], ["雨夜", 1], ["月", 1], ["サイバー", 1], ["NEON RIOT", 0]];

export function buildCyberArena(scene, k = 1) {
  const objs = [], add = (o) => { scene.add(o); objs.push(o); return o; }, rnd = rng(1977);
  scene.background = new THREE.Color("#2a1f48");
  scene.fog = new THREE.Fog("#4a3a6a", 70, 360);   // (owner: easier to see) a lighter haze: the city reads as soft shapes

  // ---- night sky: deep violet to a hot magenta haze on the horizon, a few stars
  const sky = add(new THREE.Mesh(new THREE.SphereGeometry(480, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vDir;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        float y = vDir.y;
        vec3 c = mix(vec3(0.62, 0.36, 0.55), vec3(0.30, 0.22, 0.48), smoothstep(0.0, 0.25, y));
        c = mix(c, vec3(0.10, 0.08, 0.24), smoothstep(0.25, 0.8, y));
        if (y < 0.0) c = vec3(0.32, 0.22, 0.38);
        vec2 g = floor(vDir.xz / (vDir.y + 0.3) * 160.0);
        float s = step(0.997, h(g)) * smoothstep(0.15, 0.5, y);
        c += vec3(s);
        gl_FragColor = vec4(c, 1.0);
      }`,
  })));
  sky.renderOrder = -10;

  // ---- the moon: huge and pale, low over the far skyline (with a soft halo)
  const moonDir = new THREE.Vector3(0.75, 0.32, -0.58).normalize();
  const moonTex = canvas(256, 256, (x, w) => {
    const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, "#fffdf6"); g.addColorStop(0.92, "#e6e3f5"); g.addColorStop(1, "rgba(230,227,245,0)");
    x.fillStyle = g; x.beginPath(); x.arc(w / 2, w / 2, w / 2, 0, Math.PI * 2); x.fill();
    const r = rng(5); x.fillStyle = "rgba(150,145,185,0.35)";
    for (let i = 0; i < 14; i++) { x.beginPath(); x.arc(40 + r() * 176, 40 + r() * 176, 6 + r() * 22, 0, Math.PI * 2); x.fill(); }
  });
  const haloTex = canvas(128, 128, (x, w) => { const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, "rgba(255,255,255,.7)"); g.addColorStop(0.4, "rgba(255,200,255,.18)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, w, w); });
  const moon = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, fog: false, depthWrite: false, toneMapped: false })));
  moon.position.copy(moonDir).multiplyScalar(400); moon.scale.setScalar(78); moon.renderOrder = -9;
  const halo = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, fog: false, depthWrite: false, blending: THREE.AdditiveBlending, color: "#ffb6f0", toneMapped: false })));
  halo.position.copy(moon.position); halo.scale.setScalar(230); halo.renderOrder = -9;

  // ---- lights: cold moonlight (shadows) + magenta and cyan neon fills
  add(new THREE.HemisphereLight("#f0ecff", "#6a5a78", 2.0));
  const sun = add(new THREE.DirectionalLight("#ffffff", 2.1));
  sun.position.set(moonDir.x * 40, 30, moonDir.z * 40); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const S = 16 * k;
  Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 120 });
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
  const pink = add(new THREE.DirectionalLight("#ffd0e6", 0.6)); pink.position.set(-30, 14, 25);   // stadium floodlights
  const cyan = add(new THREE.DirectionalLight("#d0f0ff", 0.6)); cyan.position.set(30, 14, -25);

  // ---- court: the island court's lines / net / posts, recolored neon and scaled to k
  const court = getModel("court");
  const keep = new Set(["Lines", "Net", "NetTape", "Post", "Post.001", "SideA", "SideB"]);
  for (const c of [...court.children]) if (!keep.has(c.name)) court.remove(c);
  court.traverse((o) => {
    if (!o.isMesh || o.userData.outline || o.material?.name === "Outline") return;
    const n = o.material.name;
    if (n === "Line") o.material = basic({ color: "#d8f4f6" });
    else if (n === "CourtA") { o.material = o.material.clone(); o.material.color.set("#6a7aa8"); }
    else if (n === "CourtB") { o.material = o.material.clone(); o.material.color.set("#7a6ea8"); }
    else if (o.name === "NetTape") o.material = basic({ color: "#f2e8f0" });
    else if (n === "Net") { o.material = o.material.clone(); o.material.color.set("#3a3848"); }
    else if (n === "Wood") { o.material = o.material.clone(); o.material.color.set("#a0a6b8"); }
  });
  court.scale.set(k, 1, k);
  add(court);
  // a soft cyan glow under the lines (bloom does the rest)
  const L = COURT.halfL, W = COURT.halfW;

  // ---- rooftop: wet concrete with a faint grid, neon puddle reflections, barrier + light strips around the arena
  const floorTex = canvas(256, 256, (x, w) => {
    x.fillStyle = "#4a4560"; x.fillRect(0, 0, w, w);
    const r = rng(3);
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${40 + r() * 30},${30 + r() * 20},${60 + r() * 30},0.35)`; x.fillRect(r() * w, r() * w, 2, 2); }
    x.strokeStyle = "rgba(255,42,138,0.22)"; x.lineWidth = 2; x.strokeRect(0, 0, w, w);
  });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  const AX = COURT.arenaX, AZ = COURT.arenaZ;
  floorTex.repeat.set((AX * 2 + 30) / 6, (AZ * 2 + 30) / 6);
  const floor = add(new THREE.Mesh(new THREE.PlaneGeometry(AX * 2 + 30, AZ * 2 + 30), new THREE.MeshToonMaterial({ map: floorTex, gradientMap: toonRamp() })));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.01; floor.receiveShadow = true;
  const puddleTex = canvas(128, 128, (x, w) => { const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, w, w); });
  for (let i = 0; i < 10; i++) {
    let x = (rnd() - 0.5) * (AX * 2 + 20), z = (rnd() - 0.5) * (AZ * 2 + 20);
    if (Math.abs(x) < L + 1 && Math.abs(z) < W + 1) z = Math.sign(z || 1) * (W + 2 + rnd() * 4);
    const p = add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glowAdd(NEON[i % NEON.length], { map: puddleTex, opacity: 0.14 })));
    p.rotation.x = -Math.PI / 2; p.position.set(x, 0.015, z); p.scale.set(2 + rnd() * 4, 1 + rnd() * 2.5, 1);
  }
  const wallMat = new THREE.MeshToonMaterial({ color: "#4a4660", gradientMap: toonRamp() });
  const strips = [];
  const wall = (w2, d2, x, z, col) => {
    const b = add(new THREE.Mesh(new THREE.BoxGeometry(w2, 1.1, d2), wallMat)); b.position.set(x, 0.55, z); b.castShadow = true; b.receiveShadow = true;
    const s = add(new THREE.Mesh(new THREE.BoxGeometry(w2 + 0.02, 0.08, d2 + 0.02), basic({ color: col }))); s.position.set(x, 1.12, z); strips.push(s);
  };
  wall(AX * 2 + 2, 0.4, 0, -AZ - 0.6, "#5aa8b4"); wall(AX * 2 + 2, 0.4, 0, AZ + 0.6, "#5aa8b4");
  wall(0.4, AZ * 2 + 2, -AX - 0.6, 0, "#b45a88"); wall(0.4, AZ * 2 + 2, AX + 0.6, 0, "#b45a88");
  // corner light pylons
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const pyl = add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 7, 0.5), wallMat)); pyl.position.set(sx * (AX + 0.6), 3.5, sz * (AZ + 0.6));
    const bar = add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 6.4, 0.12), basic({ color: sx * sz > 0 ? "#c8b04a" : "#8a62c0" }))); bar.position.set(sx * (AX + 0.3), 3.5, sz * (AZ + 0.3)); strips.push(bar);
  }

  // ---- the city: skyscrapers in rings around the rooftop, lit windows, neon edges and crowns
  const facades = [0, 1, 2, 3, 4].map((i) => windowTex(11 + i));
  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  for (let i = 0; i < 150; i++) {
    const a = rnd() * Math.PI * 2, r = 90 * Math.max(1, k * 0.9) + rnd() * 230;
    const w2 = 10 + rnd() * 24, d2 = 10 + rnd() * 24, hgt = 10 + rnd() * (r > 200 ? 160 : 55);
    const tex = facades[i % facades.length].clone(); tex.needsUpdate = true; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(Math.max(1, Math.round(w2 / 6)), Math.max(1, Math.round(hgt / 12)));
    const b = add(new THREE.Mesh(towerGeo, basic({ map: tex, color: "#8a82b0", fog: true })));
    const y0 = -30 - rnd() * 10;   // the rooftop is high up: the towers rise from far below
    b.scale.set(w2, hgt - y0, d2); b.position.set(Math.cos(a) * r, (hgt + y0) / 2, Math.sin(a) * r); b.rotation.y = rnd() * Math.PI;
    if (rnd() < 0.18) {   // neon corner strips + a crown band
      const col = NEON[Math.floor(rnd() * NEON.length)], m = basic({ color: col, fog: true });
      for (const [cx, cz] of [[-0.5, -0.5], [0.5, 0.5]]) {
        const st = add(new THREE.Mesh(towerGeo, m)); st.scale.set(0.5, hgt - y0, 0.5);
        st.position.copy(b.position).add(new THREE.Vector3(cx * w2, 0, cz * d2).applyAxisAngle(new THREE.Vector3(0, 1, 0), b.rotation.y)); st.rotation.y = b.rotation.y;
      }
      const crown = add(new THREE.Mesh(towerGeo, m)); crown.scale.set(w2 + 0.6, 0.8, d2 + 0.6); crown.position.set(b.position.x, hgt - 2, b.position.z); crown.rotation.y = b.rotation.y;
    }
    if (rnd() < 0.25) { const bc = add(new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 6), basic({ color: "#ff2238", fog: false }))); bc.position.set(b.position.x, hgt + 1, b.position.z); strips.push(bc); }
  }
  // one megatower far behind the far baseline, dominating the skyline
  const mega = add(new THREE.Mesh(towerGeo, basic({ map: facades[0], color: "#8f86b8" })));
  mega.scale.set(30, 420, 30); mega.position.set(-60, 160, -300);
  const megaTop = add(new THREE.Mesh(towerGeo, basic({ color: "#ff2238" }))); megaTop.scale.set(31, 3, 31); megaTop.position.set(-60, 368, -300);

  // ---- holo billboards facing the court (they flicker)
  const signs = [];
  SIGNS.forEach(([text, vert], i) => {
    const col = NEON[i % NEON.length], a = (i / SIGNS.length) * Math.PI * 2 + 0.3, r = 70 * Math.max(1, k * 0.9) + (i % 3) * 18;
    const m = add(new THREE.Mesh(new THREE.PlaneGeometry(vert ? 6 : 22, vert ? 24 : 5.5), basic({ map: signTex(text, col, vert), transparent: true, opacity: 0.75, side: THREE.DoubleSide, fog: true })));
    m.position.set(Math.cos(a) * r, 14 + (i % 4) * 7, Math.sin(a) * r); m.lookAt(0, m.position.y * 0.6, 0);
    signs.push({ m, ph: rnd() * 10 });
  });

  // ---- elevated train line behind the far side: track, pylons and a train sliding through the night
  const trackZ = -AZ - 42, trackY = 16;
  const track = add(new THREE.Mesh(new THREE.BoxGeometry(900, 1.2, 4), new THREE.MeshToonMaterial({ color: "#1a1824", gradientMap: toonRamp() }))); track.position.set(0, trackY, trackZ);
  const rail = add(new THREE.Mesh(new THREE.BoxGeometry(900, 0.15, 0.15), basic({ color: "#ffe23d" }))); rail.position.set(0, trackY + 0.7, trackZ + 2);
  for (let x = -440; x <= 440; x += 40) { const p = add(new THREE.Mesh(new THREE.BoxGeometry(1.6, trackY + 40, 1.6), new THREE.MeshToonMaterial({ color: "#14121c", gradientMap: toonRamp() }))); p.position.set(x, (trackY - 40) / 2, trackZ); }
  const train = add(new THREE.Group());
  const carMat = new THREE.MeshToonMaterial({ color: "#c9ccd8", gradientMap: toonRamp() }), winMat = basic({ color: "#ffe9a8" }), stripeMat = basic({ color: "#ff2a8a" });
  for (let c = 0; c < 7; c++) {
    const car = new THREE.Mesh(new THREE.BoxGeometry(15, 3.2, 3.2), carMat); car.position.x = c * 15.6;
    const win = new THREE.Mesh(new THREE.BoxGeometry(13, 0.9, 3.26), winMat); win.position.set(c * 15.6, 0.45, 0);
    const str = new THREE.Mesh(new THREE.BoxGeometry(15.02, 0.25, 3.28), stripeMat); str.position.set(c * 15.6, -0.6, 0);
    train.add(car, win, str);
  }
  train.position.set(-500, trackY + 2.3, trackZ);

  // ---- flying cars: little hovercraft in traffic lanes, white headlights / red taillights
  const glowTex = puddleTex, cars = [];
  for (let i = 0; i < 34; i++) {
    const g = add(new THREE.Group());
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.9, 1.6), new THREE.MeshToonMaterial({ color: "#2c2a3a", gradientMap: toonRamp() }));
    const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: "#fff6d8", blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); head.position.x = 1.7; head.scale.setScalar(2.2);
    const tail = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: "#ff2238", blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); tail.position.x = -1.7; tail.scale.setScalar(1.8);
    g.add(body, head, tail);
    const lane = { r: 70 + rnd() * 160, y: 22 + rnd() * 60, a: rnd() * Math.PI * 2, v: (rnd() < 0.5 ? -1 : 1) * (0.05 + rnd() * 0.08) };
    cars.push({ g, lane });
  }

  // ---- rain: streaks falling over the arena
  const NR = 900, rp = new Float32Array(NR * 6), RX = AX + 12, RZ = AZ + 12;
  for (let i = 0; i < NR; i++) { const x = (rnd() - 0.5) * RX * 2, y = rnd() * 26, z = (rnd() - 0.5) * RZ * 2; rp.set([x, y, z, x + 0.06, y + 0.55, z], i * 6); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.BufferAttribute(rp, 3));
  const rain = add(new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: "#c8d0f0", transparent: true, opacity: 0.13, depthWrite: false })));
  rain.frustumCulled = false;

  let t = 0;
  return {
    sun,
    update(dt) {
      t += dt;
      // rain
      const p = rain.geometry.attributes.position.array, fall = 26 * dt, drift = 1.6 * dt;
      for (let i = 0; i < NR; i++) {
        const o = i * 6;
        p[o + 1] -= fall; p[o + 4] -= fall; p[o] -= drift; p[o + 3] -= drift;
        if (p[o + 1] < 0) { const x = (Math.random() - 0.5) * RX * 2, z = (Math.random() - 0.5) * RZ * 2; p.set([x, 26, z, x + 0.06, 26.55, z], o); }
      }
      rain.geometry.attributes.position.needsUpdate = true;
      // train: crosses every ~20 s
      train.position.x += 38 * dt; if (train.position.x > 520) train.position.x = -620;
      // cars
      for (const c of cars) { c.lane.a += c.lane.v * dt; const a = c.lane.a; c.g.position.set(Math.cos(a) * c.lane.r, c.lane.y, Math.sin(a) * c.lane.r); c.g.rotation.y = -a - Math.sign(c.lane.v) * Math.PI / 2; }
      // flickering signs + pulsing strips
          },
    dispose() { for (const o of objs) scene.remove(o); },
  };
}
