// Elite Four art (flat SVG strings, no gradient ids so many can sit on one page): one crest per member, the item icons for the
// pick screen, the League emblem and the Champion title logo. All original shapes.
import { E4, ITEMS } from "./config.js";
import "./elite.css";

const RIM = "#d9b45a", INK = "#16121c";
// crests on a 64×64 box: m = rim, a = main, b = second, h = highlight
const CREST = [
  // 1 Will: a masquerade mask over a psychic eye-gem
  (c) => `<path d="M32 4l26 10v18c0 14-11 24-26 28C17 56 6 46 6 32V14z" fill="${c.m}"/><path d="M32 9l21 8v15c0 11-9 19-21 23-12-4-21-12-21-23V17z" fill="${c.a}"/>
    <path d="M12 28c6-6 14-6 20 0 6-6 14-6 20 0-2 8-10 11-14 7l-6-3-6 3c-4 4-12 1-14-7z" fill="${INK}"/><ellipse cx="23" cy="30" rx="3.5" ry="2.2" fill="${c.b}"/><ellipse cx="41" cy="30" rx="3.5" ry="2.2" fill="${c.b}"/>
    <path d="M32 40l4 5-4 5-4-5z" fill="${c.b}"/><path d="M18 17c3-3 7-4 10-4" stroke="${c.h}" stroke-width="2.4" stroke-linecap="round" fill="none"/>`,
  // 2 Koga: a four-point throwing star over a poison drop
  (c) => `<path d="M32 2l9 21 21 9-21 9-9 21-9-21-21-9 21-9z" fill="${c.m}"/><path d="M32 9l6.5 16.5L55 32l-16.5 6.5L32 55l-6.5-16.5L9 32l16.5-6.5z" fill="${c.a}"/>
    <path d="M32 21c4 6 7 9 7 13a7 7 0 0 1-14 0c0-4 3-7 7-13z" fill="${c.b}"/><circle cx="32" cy="35" r="2.2" fill="${INK}"/><path d="M21 21l5 5" stroke="${c.h}" stroke-width="2.4" stroke-linecap="round"/>`,
  // 3 Bruno: a clenched fist on a round shield
  (c) => `<circle cx="32" cy="32" r="28" fill="${c.m}"/><circle cx="32" cy="32" r="23" fill="${c.a}"/>
    <rect x="19" y="24" width="24" height="19" rx="5" fill="${c.b}"/><path d="M24 24v-5a3 3 0 0 1 6 0v5M30 24v-6a3 3 0 0 1 6 0v6M36 24v-5a3 3 0 0 1 6 0v5" fill="${c.b}" stroke="${INK}" stroke-width="1.4"/>
    <path d="M19 32h9M25 43v6h14v-6" stroke="${INK}" stroke-width="1.6" fill="none"/><path d="M15 22c3-5 7-8 12-9" stroke="${c.h}" stroke-width="2.4" stroke-linecap="round" fill="none"/>`,
  // 4 Karen: a crescent moon with a ringed eye, in a night-sky diamond
  (c) => `<path d="M32 2l30 30-30 30L2 32z" fill="${c.m}"/><path d="M32 8l24 24-24 24L8 32z" fill="${c.a}"/>
    <path d="M37 17a15 15 0 1 0 9 24 12 12 0 0 1-9-24z" fill="${c.b}"/><circle cx="25" cy="32" r="4" fill="none" stroke="${c.b}" stroke-width="2.2"/><circle cx="25" cy="32" r="1.4" fill="${c.b}"/>
    <circle cx="20" cy="22" r="1.2" fill="${c.h}"/><circle cx="18" cy="40" r="1" fill="${c.h}"/>`,
  // 5 Lance: a crowned dragon wing (the Champion)
  (c) => `<path d="M8 22l10 8 6-16 8 12 8-12 6 16 10-8-4 32H12z" fill="${c.m}"/><path d="M13 29l7 5 5-12 7 10 7-10 5 12 7-5-3 21H16z" fill="${c.a}"/>
    <path d="M20 46c4-10 10-12 12-12s8 2 12 12c-4-3-8-4-12-4s-8 1-12 4z" fill="${c.b}"/><circle cx="32" cy="38" r="2.4" fill="${c.h}"/><path d="M16 54h32" stroke="${c.h}" stroke-width="2.4" stroke-linecap="round"/>`,
];
const DARK = { m: "#2a2530", a: "#1c1922", b: "#2e2a36", h: "#3a3644" };
// crest of member n (1..5); lit = beaten / current (full colour), else dark
export function eliteCrest(n, size = 64, lit = true) {
  const g = E4[n - 1] || E4[0], c = lit ? { m: RIM, a: g.color, b: g.color2, h: "#ffffff" } : DARK, f = CREST[n - 1] || CREST[0];
  return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-label="${g.leader}">${lit ? `<g opacity=".35" transform="translate(1.5 2.5)">${f({ m: "#000", a: "#000", b: "#000", h: "#000" })}</g>` : ""}${f(c)}</svg>`;
}

// ---------------------------------------------------------------- items (64×64, ink outline, flat colours)
const o = (w = 2.2) => `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const ITEM_ART = {
  // a round spray flask with a violet body and a white nozzle
  potion: `<rect x="26" y="6" width="12" height="8" rx="2" fill="#f2f0ec" ${o()}/><path d="M28 14h8v6c9 3 14 10 14 18a18 18 0 0 1-36 0c0-8 5-15 14-18z" fill="#b05aff" ${o()}/>
    <path d="M17 40h30c-1 8-7 14-15 14s-14-6-15-14z" fill="#7a2ac8"/><path d="M22 28c2-3 5-5 8-6" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M38 10h8" ${o(2)}/>`,
  // a squat jar with a red label and a crossed-sword mark
  xattack: `<rect x="18" y="8" width="28" height="9" rx="3" fill="#8a8a9a" ${o()}/><path d="M16 17h32v32a6 6 0 0 1-6 6H22a6 6 0 0 1-6-6z" fill="#f2f0ec" ${o()}/>
    <rect x="16" y="26" width="32" height="18" fill="#ff5a4a" ${o(1.8)}/><path d="M24 40l16-11M40 40L24 29" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
  // the same jar, blue label, a winged arrow
  xspeed: `<rect x="18" y="8" width="28" height="9" rx="3" fill="#8a8a9a" ${o()}/><path d="M16 17h32v32a6 6 0 0 1-6 6H22a6 6 0 0 1-6-6z" fill="#f2f0ec" ${o()}/>
    <rect x="16" y="26" width="32" height="18" fill="#3aa8ff" ${o(1.8)}/><path d="M22 35h18M34 30l6 5-6 5M22 30l-3 5 3 5" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  // a tall gold-capped flask with a rising star
  fullrestore: `<rect x="24" y="4" width="16" height="9" rx="2" fill="#ffd23d" ${o()}/><path d="M26 13h12v8l8 8v24a6 6 0 0 1-6 6H24a6 6 0 0 1-6-6V29l8-8z" fill="#ffe9a0" ${o()}/>
    <path d="M18 38h28v15a6 6 0 0 1-6 6H24a6 6 0 0 1-6-6z" fill="#ffd23d"/><path d="M32 30l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6-4.5-4 6-1z" fill="#fff" ${o(1.6)}/>`,
  // a crystal shard with a spark: the run gets back up
  revive: `<path d="M32 4l14 18-14 38-14-38z" fill="#ffe9a0" ${o()}/><path d="M32 4l14 18H18z" fill="#fff8d8" ${o(1.6)}/><path d="M32 22v38" stroke="#d9b45a" stroke-width="2"/>
    <path d="M50 8l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#ffd23d" ${o(1.4)}/><path d="M12 36l1.5 3.5 3.5 1.5-3.5 1.5L12 46l-1.5-3.5L7 41l3.5-1.5z" fill="#ffd23d"/>`,
};
export const itemSvg = (id, size = 64) => `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-label="${ITEMS[id]?.name || id}">${ITEM_ART[id] || ""}</svg>`;

// the League emblem (route map node, hub tab, Hall of Fame): a gold four-point star in a laurel ring
export const leagueSvg = (size = 64) => `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-label="Pokémon League">
  <circle cx="32" cy="32" r="29" fill="${RIM}"/><circle cx="32" cy="32" r="24" fill="#2a1f3a"/>
  ${Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i - 4.5) * 0.28, s = i < 5 ? -1 : 1, x = 32 + Math.cos(a) * 19 * s, y = 40 + Math.sin(a) * 12; return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="3.6" ry="1.8" fill="#7ab05a" transform="rotate(${(s * 40 + i * 6).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`; }).join("")}
  <path d="M32 9l5 15 15 5-15 5-5 15-5-15-15-5 15-5z" fill="#ffcf6a" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/><circle cx="32" cy="29" r="3.4" fill="#d83a3f"/></svg>`;
