// Fly Me to the Moon (Edgerunners pass event, modes.js): a court on the lunar surface. Black starry sky, the Earth hanging
// over the horizon (Lucy's dream view), grey cratered regolith, the island court's lines / net recolored silver. Same shape
// as cyberarena.js (objs, court, sun, update, dispose); match.build picks it with opts.arena === "moon".
import * as THREE from "three";
import { getModel, toonRamp } from "./assets.js";
import { COURT } from "./shuttle.js";

const rng = (s) => () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x6d2b79f5 >>> 0) / 4294967296);
function canvas(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

export function buildMoonArena(scene, k = 1) {
  const objs = [], tex = [];
  const add = (o) => { scene.add(o); objs.push(o); return o; };
  scene.background = new THREE.Color("#04050a");
  scene.fog = new THREE.Fog("#0a0b14", 120, 520);

  // ---- stars
  const r = rng(11), n = 2200, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u); pos.set([Math.cos(a) * s * 480, Math.abs(u) * 480 - 20, Math.sin(a) * s * 480], i * 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  add(new THREE.Points(sg, new THREE.PointsMaterial({ color: "#ffffff", size: 1.6, sizeAttenuation: false, fog: false, toneMapped: false })));

  // ---- the Earth: blue marble with cloud swirls + a thin atmosphere halo
  const earthTex = canvas(256, 256, (x, w) => {
    const g = x.createRadialGradient(w * 0.4, w * 0.38, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, "#6fb6ff"); g.addColorStop(0.75, "#1f4f9a"); g.addColorStop(0.97, "#0c1d3c"); g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g; x.beginPath(); x.arc(w / 2, w / 2, w / 2, 0, Math.PI * 2); x.fill();
    const q = rng(4); x.fillStyle = "rgba(70,150,90,.75)";
    for (let i = 0; i < 7; i++) { x.beginPath(); x.ellipse(50 + q() * 150, 50 + q() * 150, 14 + q() * 30, 8 + q() * 18, q() * 3, 0, Math.PI * 2); x.fill(); }
    x.strokeStyle = "rgba(255,255,255,.55)"; x.lineWidth = 5;
    for (let i = 0; i < 9; i++) { x.beginPath(); x.arc(40 + q() * 176, 40 + q() * 176, 10 + q() * 40, q() * 3, q() * 3 + 1.6); x.stroke(); }
    x.globalCompositeOperation = "destination-in"; x.beginPath(); x.arc(w / 2, w / 2, w / 2 - 2, 0, Math.PI * 2); x.fill();
  });
  const halo = canvas(128, 128, (x, w) => { const g = x.createRadialGradient(w / 2, w / 2, w * 0.3, w / 2, w / 2, w / 2); g.addColorStop(0, "rgba(120,190,255,.55)"); g.addColorStop(1, "rgba(120,190,255,0)"); x.fillStyle = g; x.fillRect(0, 0, w, w); });
  tex.push(earthTex, halo);
  const earthDir = new THREE.Vector3(-0.62, 0.36, -0.7).normalize();
  const earth = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: earthTex, fog: false, depthWrite: false, toneMapped: false })));
  earth.position.copy(earthDir).multiplyScalar(420); earth.scale.setScalar(110); earth.renderOrder = -9;
  const eh = add(new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, fog: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
  eh.position.copy(earth.position); eh.scale.setScalar(150); eh.renderOrder = -9;

  // ---- light: hard white sun from the side (long shadows), faint blue earthshine
  add(new THREE.HemisphereLight("#c8d4ff", "#2a2a30", 1.1));
  const sun = add(new THREE.DirectionalLight("#ffffff", 3.0));
  sun.position.set(40, 26, 20); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const S = 16 * k;
  Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 140 });
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;

  // ---- regolith: grey dust with craters
  const floorTex = canvas(512, 512, (x, w) => {
    x.fillStyle = "#8d8d93"; x.fillRect(0, 0, w, w);
    const q = rng(7);
    for (let i = 0; i < 3000; i++) { const v = 110 + q() * 60; x.fillStyle = `rgba(${v},${v},${v + 6},.5)`; x.fillRect(q() * w, q() * w, 2, 2); }
    for (let i = 0; i < 40; i++) {
      const cx = q() * w, cy = q() * w, rr = 6 + q() * 34;
      x.fillStyle = "rgba(60,60,68,.45)"; x.beginPath(); x.arc(cx, cy, rr, 0, Math.PI * 2); x.fill();
      x.strokeStyle = "rgba(210,210,220,.45)"; x.lineWidth = 2; x.beginPath(); x.arc(cx - 1, cy - 1, rr, 3.6, 5.6); x.stroke();
    }
  });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; tex.push(floorTex);
  const AX = COURT.arenaX, AZ = COURT.arenaZ;
  floorTex.repeat.set(6, 6);
  const floor = add(new THREE.Mesh(new THREE.CircleGeometry(Math.max(AX, AZ) * 6, 64), new THREE.MeshToonMaterial({ map: floorTex, gradientMap: toonRamp() })));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.02; floor.receiveShadow = true;
  // a few low hills on the horizon
  const hillMat = new THREE.MeshToonMaterial({ color: "#6c6c74", gradientMap: toonRamp() });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + r(), d = 150 + r() * 90, h = new THREE.Mesh(new THREE.SphereGeometry(30 + r() * 40, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), hillMat);
    h.scale.y = 0.18 + r() * 0.2; h.position.set(Math.cos(a) * d, -2, Math.sin(a) * d); add(h);
  }
  // a planted flag-like antenna and a little lander behind one baseline (set dressing, original)
  const metal = new THREE.MeshToonMaterial({ color: "#d8d8e0", gradientMap: toonRamp() }), gold = new THREE.MeshToonMaterial({ color: "#d9a640", gradientMap: toonRamp() });
  const lander = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 2.4, 8), gold); body.position.y = 3.2; lander.add(body);
  const top = new THREE.Mesh(new THREE.ConeGeometry(2, 1.8, 8), metal); top.position.y = 5.3; lander.add(top);
  for (let i = 0; i < 4; i++) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.4), metal); const a = i * Math.PI / 2 + 0.6; leg.position.set(Math.cos(a) * 2.6, 1.4, Math.sin(a) * 2.6); leg.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); lander.add(leg); }
  lander.position.set(-AX - 6, 0, -AZ * 0.5); lander.traverse((o) => { if (o.isMesh) o.castShadow = true; }); add(lander);

  // ---- court: silver lines and net
  const court = getModel("court");
  const keep = new Set(["Lines", "Net", "NetTape", "Post", "Post.001", "SideA", "SideB"]);
  for (const c of [...court.children]) if (!keep.has(c.name)) court.remove(c);
  court.traverse((o) => {
    if (!o.isMesh || o.userData.outline || o.material?.name === "Outline") return;
    const nm = o.material.name;
    if (nm === "Line") o.material = new THREE.MeshBasicMaterial({ color: "#f4f6ff", toneMapped: false });
    else if (nm === "CourtA" || nm === "CourtB") { o.material = o.material.clone(); o.material.color.set(nm === "CourtA" ? "#5a5f70" : "#636878"); }
    else if (nm === "Net") { o.material = o.material.clone(); o.material.color.set("#2a2c36"); }
    else if (nm === "Wood") { o.material = o.material.clone(); o.material.color.set("#c0c4d0"); }
  });
  court.scale.set(k, 1, k);
  add(court);

  // drifting dust motes (very slow: low gravity)
  const dn = 160, dpos = new Float32Array(dn * 3);
  for (let i = 0; i < dn; i++) dpos.set([(r() - 0.5) * AX * 2.4, r() * 6, (r() - 0.5) * AZ * 2.4], i * 3);
  const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(dpos, 3));
  const dust = add(new THREE.Points(dg, new THREE.PointsMaterial({ color: "#cfd6ff", size: 0.08, transparent: true, opacity: 0.6, depthWrite: false })));
  let t = 0;
  return {
    sun, objs, court,
    update(dt) { t += dt; dust.position.y = Math.sin(t * 0.2) * 0.4; dust.rotation.y = t * 0.01; },
    dispose() { for (const o of objs) scene.remove(o); for (const x of tex) x.dispose(); },
  };
}
