// Map 2 "Pop" (island.html?map=pop): the same island, restyled after what current hit Roblox games share (owner 2026-12-18:
// "research how viral roblox games made by ai design/texture their maps and ui and apply that to a copy"):
// bright daytime sky, saturated candy palette on smooth plastic (no ink, no grit), readable silhouettes, floating signs over each
// place, glowing pads + floor arrows that lead you, spinning collectibles with sparkles, and a chunky simulator-style HUD.
import * as THREE from "three";

// three.js coords (glTF y-up: blender (x, y, z) -> (x, z, -y))
export const SPOTS = {
  portal: new THREE.Vector3(0, 15.2, -9.5),
  court: new THREE.Vector3(-7.9, 4.2, 3.7),
  pad: new THREE.Vector3(0, 0.09, 4.2),
  spawn: new THREE.Vector3(0, 0.09, 13.2),
};

// object name -> pop base colour (vertex-colour brightness is kept as shading/variation on top)
const POP = [
  [/^(IslandCliff|IslandCore)$|Islet\d+Stone/, "#e9965f"],
  [/^IslandSpikes$|^Spires$/, "#9a72e0"],
  [/^(IslandTop|Bushes|Leaves)$|Islet\d+Top/, "#62d94a"],
  [/^Plaza$/, "#fff1dc"],
  [/^(RimWall|ShrineStone|CourtStone)$/, "#fbf6ee"],
  [/^RimGold$/, "#21e3ff"],
  [/^(ShrineGold|NetGold)$/, "#ffc21f"],
  [/^Banner$/, "#ff3fa4"],
  [/Blossom$|^Petals$/, "#ff79c0"],
  [/Trunk$/, "#a0623d"],
  [/^CourtFloor$/, "#3a86ff"],
  [/^NetPosts$/, "#ff4d4d"],
  [/^CourtWood$/, "#ff9d3a"],
  [/^Flowers$/, "#ffffff"],
  [/^CourtLines$/, "#ffffff"],
];
const NEON = new Set(["RimGold"]);

export function popSkyColors() {
  return { top: [0.12, 0.45, 0.98], mid: [0.38, 0.7, 1.0], hor: [0.82, 0.95, 1.0], below: [0.72, 0.86, 1.0], warm: [0.82, 0.95, 1.0], sun: [1, 1, 0.95] };
}

function lum(c) { return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; }

// smooth plastic: MeshStandard, low metal, soft gloss; colour = pop base × (vertex brightness / mesh average brightness)
export function popMaterial(o, n) {
  const hit = POP.find(([re]) => re.test(n));
  if (!hit) return null;
  const base = new THREE.Color(hit[1]);
  const col = o.geometry.attributes.color;
  let avg = 0.6;
  if (col) { let s = 0; const c = new THREE.Color(); for (let i = 0; i < col.count; i += 7) { c.fromBufferAttribute(col, i); s += lum(c); } avg = s / Math.ceil(col.count / 7) || 0.6; }
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: !!col, roughness: 0.42, metalness: 0.0, side: /Petals|Flowers|Leaves|Banner/.test(n) ? THREE.DoubleSide : THREE.FrontSide });
  if (NEON.has(n)) { m.emissive = base.clone(); m.emissiveIntensity = 1.6; }
  if (/Gold/.test(n)) { m.metalness = 0.55; m.roughness = 0.3; m.emissive = base.clone().multiplyScalar(0.15); }
  const uBase = { value: base }, uAvg = { value: avg };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPop = uBase; sh.uniforms.uAvg = uAvg;
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uPop; uniform float uAvg;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        float l = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        diffuseColor.rgb = uPop * clamp(0.55 + 0.45 * l / max(uAvg, 0.05), 0.7, 1.25);`);
  };
  m.customProgramCacheKey = () => "pop";
  return m;
}

// ------------------------------------------------------------------ signs (BillboardGui-style: always face you, bob)
function signTex(text, sub, color) {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 360;
  const x = c.getContext("2d");
  x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round";
  x.font = "400 170px 'Lilita One', 'Arial Black', sans-serif";
  x.lineWidth = 34; x.strokeStyle = "#1d1236"; x.strokeText(text, 512, 150);
  const g = x.createLinearGradient(0, 70, 0, 230); g.addColorStop(0, "#ffffff"); g.addColorStop(0.5, color); g.addColorStop(1, color);
  x.fillStyle = g; x.fillText(text, 512, 150);
  if (sub) {
    x.font = "400 70px 'Lilita One', 'Arial Black', sans-serif";
    x.lineWidth = 18; x.strokeText(sub, 512, 290); x.fillStyle = "#fff"; x.fillText(sub, 512, 290);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// floor arrows: a ribbon of chevrons that scroll toward the goal
function arrowPath(from, to, color) {
  const d = to.clone().sub(from); d.y = 0;
  const L = d.length();
  const g = new THREE.PlaneGeometry(1.4, L);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uCol: { value: new THREE.Color(color) }, uLen: { value: L } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime, uLen; uniform vec3 uCol; varying vec2 vUv;
      void main(){
        float y = vUv.y * uLen * 0.8 - uTime * 1.6;            // chevrons move toward the goal (v = 1 end)
        float x = abs(vUv.x - 0.5) * 2.0;
        float chev = fract(y - x * 0.45);
        float a = smoothstep(0.0, 0.08, chev) * smoothstep(0.42, 0.3, chev) * smoothstep(1.0, 0.75, x);
        a *= smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.9, vUv.y);
        gl_FragColor = vec4(uCol * 1.6, a * 0.85);
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.position.copy(from).add(to).multiplyScalar(0.5); mesh.position.y = 0.1;
  mesh.rotation.y = Math.atan2(d.x, d.z) + Math.PI;
  return mesh;
}

function pad(color, r = 1.6) {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false }));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.09, 8, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.2) }));
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 3, 48, 1, true), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uCol: { value: new THREE.Color(color) } },
    vertexShader: `varying float vY; void main(){ vY = position.y / 3.0 + 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 uCol; varying float vY; void main(){ gl_FragColor = vec4(uCol, pow(1.0 - vY, 3.0) * 0.22); }`,
  }));
  beam.position.y = 1.5;
  g.add(disc, ring, beam);
  g.userData.ring = ring;
  return g;
}

function featherMesh() {
  // golden feather collectible: a curved leaf-shaped vane + quill, emissive gold
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.bezierCurveTo(0.35, 0.25, 0.32, 0.9, 0, 1.3); s.bezierCurveTo(-0.28, 0.9, -0.3, 0.3, 0, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 16 });
  g.translate(0, -0.6, -0.025);
  const m = new THREE.MeshStandardMaterial({ color: "#ffd23f", emissive: "#ffae00", emissiveIntensity: 0.9, metalness: 0.4, roughness: 0.25 });
  const f = new THREE.Mesh(g, m);
  const quill = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.015, 1.5, 6), m); quill.position.y = 0.05;
  const grp = new THREE.Group(); grp.add(f, quill);
  return grp;
}

function sparkleTex() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d"); x.translate(32, 32); x.fillStyle = "#fff";
  for (let k = 0; k < 2; k++) { x.rotate(Math.PI / 4 * k); x.beginPath(); x.moveTo(0, -30); x.quadraticCurveTo(3, -3, 30, 0); x.quadraticCurveTo(3, 3, 0, 30); x.quadraticCurveTo(-3, 3, -30, 0); x.quadraticCurveTo(-3, -3, 0, -30); x.fill(); }
  return new THREE.CanvasTexture(c);
}

export function popExtras(scene) {
  const root = new THREE.Group(); scene.add(root);
  const ticks = [];
  // signs
  const signs = [
    [SPOTS.portal.clone().add(new THREE.Vector3(0, 2.6, 1.5)), "SUMMON", "Up the stairs", "#c86bff", 7.5],
    [SPOTS.court, "PRACTICE", "Free play", "#4fb0ff", 5.5],
    [SPOTS.pad.clone().add(new THREE.Vector3(0, 4.6, 0)), "PLAY", "Stand here to queue", "#4ee06a", 5.5],
  ];
  for (const [at, t, sub, col, w] of signs) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTex(t, sub, col), transparent: true, depthWrite: false }));
    sp.scale.set(w, w * 360 / 1024, 1); sp.position.copy(at); sp.renderOrder = 5; root.add(sp);
    const y0 = at.y, ph = Math.random() * 6;
    ticks.push((dt, tm) => (sp.position.y = y0 + Math.sin(tm * 1.6 + ph) * 0.18));
  }
  // pads + arrows
  const playPad = pad("#3ee06a", 1.8); playPad.position.copy(SPOTS.pad); root.add(playPad);
  const spawnPad = pad("#29c8ff", 1.3); spawnPad.position.copy(SPOTS.spawn); root.add(spawnPad);
  const courtPad = pad("#4fb0ff", 0.9); courtPad.position.set(-4.6, 0.09, 2.2); root.add(courtPad);
  const arrows = [arrowPath(SPOTS.spawn, SPOTS.pad, "#3ee06a"), arrowPath(SPOTS.pad, new THREE.Vector3(0, 0, -0.6), "#c86bff"),
    arrowPath(SPOTS.spawn.clone().add(new THREE.Vector3(-1.5, 0, -1)), new THREE.Vector3(-4.6, 0, 2.2), "#4fb0ff")];
  for (const a of arrows) root.add(a);
  ticks.push((dt, tm) => {
    for (const a of arrows) a.material.uniforms.uTime.value = tm;
    for (const p of [playPad, spawnPad, courtPad]) { const k = 1 + Math.sin(tm * 3) * 0.05; p.userData.ring.scale.set(k, 1, k); }
  });
  // seven golden feathers (brief section 16: hidden around the lobby)
  const SPOTS_F = [[-12.6, 3.2, -6.8], [9.8, 1.4, -13.2], [14.5, 1.6, 2.5], [-3.2, 12.2, -12.6], [0, 1.4, -15.8], [-14.8, 1.2, 8.4], [7.5, 1.2, 9.5]];
  const tex = sparkleTex();
  for (const [x, y, z] of SPOTS_F) {
    const f = featherMesh(); f.position.set(x, y, z); f.scale.setScalar(0.8); root.add(f);
    const sp = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(Array.from({ length: 30 }, () => (Math.random() - 0.5) * 1.6), 3)),
      new THREE.PointsMaterial({ size: 0.28, map: tex, color: "#fff2a8", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    sp.position.copy(f.position); root.add(sp);
    const ph = Math.random() * 6;
    ticks.push((dt, tm) => { f.rotation.y += dt * 1.8; f.position.y = y + Math.sin(tm * 2 + ph) * 0.15; sp.rotation.y -= dt * 0.6; sp.material.opacity = 0.6 + 0.4 * Math.sin(tm * 5 + ph); });
  }
  return (dt, tm) => { for (const t of ticks) t(dt, tm); };
}

// ------------------------------------------------------------------ simulator-style HUD (sample: buttons do nothing)
const ICON = {
  feather: '<path d="M20 4C10 6 5 13 4 20l2 0c1-2 3-4 5-5-2 0-3 0-4 1 2-4 6-7 10-8-3 0-5 1-7 2 3-3 7-5 10-6z" fill="#ffd23f" stroke="#1d1236" stroke-width="1.6" stroke-linejoin="round"/>',
  ticket: '<path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z" fill="#ff79c0" stroke="#1d1236" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 8v8" stroke="#1d1236" stroke-dasharray="1.5 1.5"/>',
  bag: '<path d="M5 8h14l-1 12H6z" fill="#3ee06a" stroke="#1d1236" stroke-width="1.6" stroke-linejoin="round"/><path d="M9 8a3 3 0 0 1 6 0" fill="none" stroke="#1d1236" stroke-width="1.6"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8z" fill="#ffd23f" stroke="#1d1236" stroke-width="1.6" stroke-linejoin="round"/>',
  racket: '<ellipse cx="10" cy="9" rx="6" ry="6.5" fill="#4fb0ff" stroke="#1d1236" stroke-width="1.6"/><path d="M13.5 13.5l6 6" stroke="#1d1236" stroke-width="3" stroke-linecap="round"/><path d="M7 6l6 6M7 9l4 4M9 5l4 4" stroke="#fff" stroke-width=".8"/>',
  gift: '<rect x="4" y="9" width="16" height="11" rx="1" fill="#c86bff" stroke="#1d1236" stroke-width="1.6"/><rect x="3" y="7" width="18" height="4" rx="1" fill="#e0a6ff" stroke="#1d1236" stroke-width="1.6"/><path d="M12 7v13" stroke="#1d1236" stroke-width="1.6"/>',
  gear: '<path d="M12 1.8l1.6.2.5 2.4 1.6.7 2.1-1.3 1.2 1.1-1.3 2.1.7 1.6 2.4.5.2 1.6-.2 1.6-2.4.5-.7 1.6 1.3 2.1-1.2 1.2-2.1-1.3-1.6.7-.5 2.4-1.6.2-1.6-.2-.5-2.4-1.6-.7-2.1 1.3-1.2-1.2 1.3-2.1-.7-1.6-2.4-.5-.2-1.6.2-1.6 2.4-.5.7-1.6-1.3-2.1 1.2-1.1 2.1 1.3 1.6-.7.5-2.4z" fill="#b9c3d9" stroke="#1d1236" stroke-width="1.4" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.2" fill="#eef2fb" stroke="#1d1236" stroke-width="1.4"/>',
};
const svg = (k) => `<svg viewBox="0 0 24 24" width="100%" height="100%">${ICON[k]}</svg>`;

export function popHud() {
  const css = document.createElement("style");
  css.textContent = `
  .pop { position: fixed; inset: 0; pointer-events: none; font-family: 'Lilita One', 'Arial Black', sans-serif; letter-spacing: .02em; }
  .pop .txt { color: #fff; -webkit-text-stroke: 5px #1d1236; paint-order: stroke fill; }
  .pop .cur { position: absolute; top: 64px; left: 14px; display: flex; flex-direction: column; gap: 8px; }
  .pop .pill { display: flex; align-items: center; gap: 8px; height: 42px; padding: 0 16px 0 6px; border-radius: 22px; background: linear-gradient(#ffffff, #dfe8ff);
    border: 4px solid #1d1236; box-shadow: inset 0 -5px 0 #b8c6ee, 0 4px 0 #1d1236; font-size: 22px; pointer-events: auto; }
  .pop .pill .ic { width: 38px; height: 38px; filter: drop-shadow(0 2px 0 #1d1236); }
  .pop .pill .plus { margin-left: 6px; width: 26px; height: 26px; border-radius: 8px; background: linear-gradient(#5cf27a, #20b745); border: 3px solid #1d1236; display: grid; place-items: center; font-size: 20px; }
  .pop .side { position: absolute; left: 14px; top: 50%; transform: translateY(-30%); display: grid; grid-template-columns: repeat(2, 74px); gap: 10px; }
  .pop .sq { width: 74px; height: 74px; border-radius: 18px; border: 4px solid #1d1236; position: relative; pointer-events: auto; cursor: pointer;
    box-shadow: inset 0 -7px 0 rgba(0,0,0,.22), inset 0 4px 0 rgba(255,255,255,.45), 0 5px 0 #1d1236; display: grid; place-items: center; transition: transform .12s; }
  .pop .sq:hover { transform: translateY(-3px) rotate(-3deg) scale(1.05); }
  .pop .sq .ic { width: 46px; height: 46px; margin-top: -10px; filter: drop-shadow(0 3px 0 rgba(0,0,0,.35)); }
  .pop .sq .lb { position: absolute; bottom: -2px; font-size: 16px; }
  .pop .sq .badge { position: absolute; top: -8px; right: -8px; width: 26px; height: 26px; border-radius: 50%; background: #ff3b3b; border: 3px solid #1d1236; font-size: 15px; display: grid; place-items: center; }
  .pop .play { position: absolute; left: 50%; bottom: 28px; transform: translateX(-50%); width: 260px; height: 86px; border-radius: 24px; border: 5px solid #1d1236; pointer-events: auto; cursor: pointer;
    background: linear-gradient(#7dff8f, #2fcf4f 55%, #1ea83c); box-shadow: inset 0 -9px 0 #168a30, inset 0 5px 0 rgba(255,255,255,.5), 0 7px 0 #1d1236; font-size: 52px; display: grid; place-items: center;
    animation: popPulse 1.4s ease-in-out infinite; }
  @keyframes popPulse { 50% { transform: translateX(-50%) scale(1.06); } }
  .pop .gear { position: absolute; right: 14px; top: 64px; }
  .pop .note { position: absolute; right: 14px; bottom: 14px; font: 12px system-ui; color: #1d1236; background: #ffffffcc; padding: 4px 8px; border-radius: 6px; }
  `;
  document.head.append(css);
  const sq = (bg, ic, lb, badge) => `<div class="sq" style="background:linear-gradient(${bg})"><div class="ic">${svg(ic)}</div><span class="lb txt">${lb}</span>${badge ? `<span class="badge txt">${badge}</span>` : ""}</div>`;
  const el = document.createElement("div"); el.className = "pop";
  el.innerHTML = `
    <div class="cur">
      <div class="pill txt"><div class="ic">${svg("feather")}</div>1,250<div class="plus">+</div></div>
      <div class="pill txt"><div class="ic">${svg("ticket")}</div>3</div>
    </div>
    <div class="side">
      ${sq("#ffe26b, #ffb21f", "star", "PASS", "!")}${sq("#ff9ad6, #ff4fa8", "ticket", "SUMMON")}
      ${sq("#8fd4ff, #3a86ff", "racket", "LOADOUT")}${sq("#d9a6ff, #9a4dff", "gift", "EVENTS", "2")}
      ${sq("#8ef59b, #2fcf4f", "bag", "SHOP")}
    </div>
    <div class="sq gear" style="background:linear-gradient(#eef2fb,#b9c3d9)"><div class="ic" style="margin:0">${svg("gear")}</div></div>
    <div class="play txt">PLAY</div>
    <div class="note">Sample HUD (buttons do nothing)</div>`;
  document.body.append(el);
  return el;
}
