// Elite Four rooms (gym/arenas.js builds them: same shape as the gyms). One shared Pokémon League hall (walls, a colonnade of
// League columns, the member's throne behind their half, braziers, the League emblem on the floor at both ends), recoloured and
// dressed per member so each room reads as its own place:
//   Will   psychic hall: steel-violet columns, masks on stands, floating orbs, lilac checker floor
//   Koga   ninja dojo: dark wood columns, paper screens on the walls, stone lanterns, poison mist
//   Bruno  training hall in the rock: sandstone columns, heavy bags + wooden dummies, boulders, dust
//   Karen  night hall: black marble, crescent-moon pillars, gold trim, stars
//   Lance  the Champion's chamber: gold columns, red carpet to the throne, gold dragon statues, organ wall
// Court readability (same rule as the gyms): nothing tall inside |x| < 23, |z| < 16; floors stay mid-tone so the shuttle reads.
import * as THREE from "three";
import { kit } from "../domainprops.js";

const { M, GLOW, box, cyl, ball, at, around, rr, canvasTex } = kit;

// the League emblem decal (a four-point star in a ring), flat on the floor
function emblem(c1, c2, r = 3.2) {
  const t = canvasTex(256, 256, (x, w) => {
    const c = w / 2; x.translate(c, c);
    x.strokeStyle = c1; x.lineWidth = 10; x.beginPath(); x.arc(0, 0, c - 12, 0, Math.PI * 2); x.stroke();
    x.lineWidth = 4; x.beginPath(); x.arc(0, 0, c - 32, 0, Math.PI * 2); x.stroke();
    x.fillStyle = c2; x.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 - Math.PI / 2, rr2 = i % 2 ? 22 : c - 44; x.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2); }
    x.closePath(); x.fill(); x.fillStyle = c1; x.beginPath(); x.arc(0, 0, 14, 0, Math.PI * 2); x.fill();
  });
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.02; m.renderOrder = 2; return m;
}

// the hall every room shares; T = the room's palette
function hall(g, P, T) {
  const W = 38, D = 27, H = 18;
  for (const s of [-1, 1]) {   // walls (far outside the camera box) with a trim band and tall window slots
    g.add(at(box(W * 2, H, 1, M(T.wall)), 0, H / 2, s * D), at(box(1, H, D * 2, M(T.wall)), s * W, H / 2, 0));
    g.add(at(box(W * 2, 0.5, 1.2, M(T.trim, 0.2)), 0, 2.2, s * D), at(box(1.2, 0.5, D * 2, M(T.trim, 0.2)), s * W, 2.2, 0));
    for (let i = -3; i <= 3; i++) g.add(at(box(2.2, 7, 0.2, M(T.window, 0.6)), i * 9.5, 9, s * (D - 0.6)));
  }
  for (const s of [-1, 1]) for (let i = -3; i <= 3; i++) P("E4Column", i * 8.5, 0, s * 20, 0, 1.15, T.col);   // the colonnade
  for (const s of [-1, 1]) for (const z of [-11, 11]) P("E4Column", s * 31, 0, z, 0, 1.15, T.col);
  P("E4Throne", 33, 0, 0, -Math.PI / 2, 1.4, T.throne, T.glow);                     // the member's seat, behind their half
  for (const z of [-6.5, 6.5]) P("E4Brazier", 30, 0, z, 0, 1.3, T.col, T.glow);
  g.add(at(box(1, 10, 9, M(T.trim, 0.15)), -W + 0.6, 5, 0), at(box(1.2, 9, 7, M("#0c0a12")), -W + 0.5, 4.5, 0));   // the door you came in through
  for (const s of [-1, 1]) { const e = emblem(T.trim, T.glow); e.position.x = s * 16.4; g.add(e); }
}

export function eliteArenas({ plinth }) {
  return {
    gym_e4_will: {
      sky: ["#120c24", "#3a2a5a", "#120c24"], fog: ["#2a1e40", 60, 220], hemi: ["#f0e0ff", "#2a1e40", 1.7], light: ["#ffe8ff", 1.6], sun: [0.3, 0.9, 0.2],
      courtA: "#6a4a9a", courtB: "#5e4290", deck: ["#b8a8e0", "#a898d4"], deckN: 10,
      build(g, P) {
        hall(g, P, { wall: "#2a2440", trim: "#c03a8a", window: "#ff8ad8", col: "#a8a8e0", throne: "#c8c0f0", glow: "#ff8ad8" });
        plinth(g, "#3a2a5a", "#ff8ad8");
        for (const [x, z] of [[-26, -13], [-26, 13], [24, -14], [24, 14], [0, -24], [0, 24]]) P("E4Mask", x, 0, z, Math.atan2(-x, -z), 1.3);
        for (let i = 0; i < 18; i++) { const o = ball(rr(0.3, 0.6), M("#ff9af0", 0.9)); o.userData.float = rr(0.6, 1.4); at(o, rr(-30, 30), rr(7, 13), (i % 2 ? 1 : -1) * rr(18, 25)); g.add(o); }
        for (const s of [-1, 1]) for (const x of [-16, 0, 16]) { const c = new THREE.Mesh(new THREE.ConeGeometry(4, 18, 24, 1, true), GLOW("#ffd0f8", 0.05)); c.position.set(x, 9, s * 17); g.add(c); }
      },
    },
    gym_e4_koga: {
      sky: ["#0c0a10", "#2a1a30", "#0c0a10"], fog: ["#221830", 40, 170], hemi: ["#efe4ff", "#2a1a28", 1.6], light: ["#fff0dc", 1.6], sun: [-0.3, 0.9, 0.3],
      courtA: "#5a4a5e", courtB: "#504256", deck: ["#6a4a34", "#5e4230"], deckN: 5,
      build(g, P) {
        hall(g, P, { wall: "#2a1e1a", trim: "#9a4ae0", window: "#c8ff7a", col: "#7a5a48", throne: "#5a4038", glow: "#c8ff7a" });
        plinth(g, "#2a1e1a", "#9a4ae0");
        for (const s of [-1, 1]) for (let i = -3; i <= 3; i++) P("E4Shoji", i * 9.5 + 4.5, 0, s * 25.8, s > 0 ? Math.PI : 0, 1.2, null, "#ffe8c8");   // paper screens along the walls
        for (const [x, z] of [[-27, -14], [-27, 14], [26, -15], [26, 15], [-12, -23], [12, 23], [12, -23], [-12, 23]]) P("E4StoneLantern", x, 0, z, 0, 1.3, null, "#c8ff7a");
        for (let i = 0; i < 14; i++) { const m = ball(rr(3, 6), GLOW("#7a3ac8", 0.08), 10); m.scale.y = 0.25; at(m, rr(-34, 34), 0.4, (i % 2 ? 1 : -1) * rr(17, 25)); g.add(m); }   // poison mist pooled at the walls
        for (const s of [-1, 1]) { const k = at(cyl(0.05, 0.05, 2.6, M("#b8b8c8"), 5), s * 25, 2.5, 0); k.rotation.z = 0.5 * s; g.add(k); }   // kunai racks
      },
    },
    gym_e4_bruno: {
      sky: ["#1e1610", "#5a4228", "#1e1610"], fog: ["#3a2a1a", 50, 200], hemi: ["#fff0d8", "#3a2a1a", 1.7], light: ["#ffe0b0", 1.8], sun: [0.4, 0.8, -0.3],
      courtA: "#8a5a3a", courtB: "#7c5034", deck: ["#9a8a68", "#8e7e5e"], deckN: 6,
      build(g, P) {
        hall(g, P, { wall: "#4a3826", trim: "#e8603a", window: "#ffb06a", col: "#c8a880", throne: "#a88a68", glow: "#ffb06a" });
        plinth(g, "#3a2a1a", "#e8603a", 0.4);
        for (const [x, z] of [[-26, -15], [-26, 15], [-18, -23], [-18, 23], [18, -23], [18, 23]]) P("E4PunchBag", x, 0, z, Math.atan2(-x, -z), 1.2);
        for (const [x, z] of [[-29, -6], [-29, 6], [26, -16], [26, 16], [6, -23], [-6, 23]]) P("E4Dummy", x, 0, z, Math.atan2(-x, -z), 1.2);
        around(16, 30, 36, (x, z, i) => P("GymBoulder", x, 0, z, i, rr(1.4, 2.8)));   // the rock breaking in at the edges
        for (let i = 0; i < 6; i++) { const r = at(box(rr(2, 4), 0.12, rr(6, 9), M("#c8b080")), rr(-26, 26), 0.03, (i % 2 ? 1 : -1) * rr(17, 19)); g.add(r); }   // tatami mats by the walls
      },
    },
    gym_e4_karen: {
      sky: ["#06050c", "#1a1430", "#06050c"], fog: ["#120e20", 50, 200], hemi: ["#d8d0ff", "#1a1430", 1.8], light: ["#e8e4ff", 1.6], sun: [-0.4, 0.9, 0.2],
      courtA: "#4a3a6a", courtB: "#42345f", deck: ["#3a3248", "#443a54"], deckN: 8,
      build(g, P) {
        hall(g, P, { wall: "#14101e", trim: "#ffd84a", window: "#4a3a8a", col: "#5a5070", throne: "#3a3048", glow: "#ffd84a" });
        plinth(g, "#14101e", "#ffd84a");
        for (const [x, z] of [[-27, -14], [-27, 14], [26, -15], [26, 15], [-10, -24], [10, -24], [-10, 24], [10, 24]]) P("E4MoonPillar", x, 0, z, Math.atan2(-x, -z), 1.1, null, "#ffe680");
        for (let i = 0; i < 60; i++) { const s = ball(rr(0.06, 0.16), GLOW("#fff4c0", rr(0.5, 0.9)), 6); s.userData.float = rr(0.2, 0.6); at(s, rr(-36, 36), rr(10, 17), rr(-25, 25)); if (Math.abs(s.position.z) < 17) s.position.y += 3; g.add(s); }
        const moon = at(ball(8, GLOW("#fff2b0", 0.55), 24), 30, 40, -80); g.add(moon);
      },
    },
    gym_e4_lance: {
      sky: ["#2a1a10", "#8a5a2a", "#2a1a10"], fog: ["#5a3a1a", 70, 260], hemi: ["#fff4dc", "#5a3a1a", 1.8], light: ["#fff0c8", 1.9], sun: [0.5, 0.8, -0.3],
      courtA: "#8a2a2e", courtB: "#7a2428", deck: ["#8a6a3e", "#7e6038"], deckN: 8,
      build(g, P) {
        hall(g, P, { wall: "#5a3a1a", trim: "#ffcf6a", window: "#ffe8a0", col: "#ffe0a0", throne: "#ffe8b0", glow: "#ffcf6a" });
        plinth(g, "#4a2a14", "#ffcf6a", 0.45);
        P("E4Organ", 37.2, 0, 0, -Math.PI / 2, 1.2, null, "#9ab8ff");                           // the organ wall behind the Champion
        for (const s of [-1, 1]) { const c = at(box(14, 0.06, 5, M("#a8202a")), s * 30, 0.04, 0); g.add(c); }   // red carpet: door → court, court → throne
        for (const s of [-1, 1]) for (const z of [-4.6, 4.6]) P("E4DragonGold", s * 27, 0, z, z > 0 ? Math.PI : 0, 1.25, null, "#ff7a3a");
        for (const s of [-1, 1]) for (const x of [-14, 14]) P("E4DragonGold", x, 0, s * 23, s > 0 ? Math.PI : 0, 1.4, null, "#ff7a3a");
        for (let i = 0; i < 20; i++) { const e = ball(rr(0.08, 0.18), GLOW("#ffcf6a", 0.8), 6); e.userData.float = rr(0.3, 0.8); at(e, rr(-34, 34), rr(4, 12), (i % 2 ? 1 : -1) * rr(17, 25)); g.add(e); }
      },
    },
  };
}
export const ELITE_ARENA_IDS = ["gym_e4_will", "gym_e4_koga", "gym_e4_bruno", "gym_e4_karen", "gym_e4_lance"];
