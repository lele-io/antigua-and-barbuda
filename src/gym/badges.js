// Gym Challenge badges: eight original enamel-pin designs (flat SVG, no gradient ids so many can sit on one page), one per type.
// badgeSvg(i, size, lit) -> svg string; lit = earned (full colour + metal rim), else a dark engraved slot.
import { GYMS } from "./config.js";

// shapes drawn on a 64×64 box; `m` = metal rim colour, `a` main enamel, `b` second enamel, `h` highlight
const SHAPES = [
  // 1 Water: a tilted droplet with a wave inside
  (c) => `<path d="M32 5C24 18 13 28 13 40a19 19 0 0 0 38 0C51 28 40 18 32 5z" fill="${c.m}"/><path d="M32 11C26 21 18 30 18 40a14 14 0 0 0 28 0c0-10-8-19-14-29z" fill="${c.a}"/>
    <path d="M18.6 42c4-3 7.5-3 11 0s7.5 3 11 0 4.7-1.6 5.8-1.2C45 49 39 54 32 54s-12.6-5-13.4-12z" fill="${c.b}"/><path d="M24 30c1.5-4 4-7.6 6-10" stroke="${c.h}" stroke-width="3" stroke-linecap="round" fill="none"/>`,
  // 2 Electric: an octagon plate with a split lightning bolt
  (c) => `<path d="M21 6h22l15 15v22L43 58H21L6 43V21z" fill="${c.m}"/><path d="M23 11h18l12 12v18L41 53H23L11 41V23z" fill="${c.a}"/>
    <path d="M35 13L21 35h9l-3 16 15-23h-9z" fill="${c.b}"/><path d="M33 17l-8 14" stroke="${c.h}" stroke-width="2.4" stroke-linecap="round"/>`,
  // 3 Psychic: a crescent cradling an all-seeing gem
  (c) => `<circle cx="32" cy="32" r="27" fill="${c.m}"/><path d="M32 9a23 23 0 1 0 19 36A20 20 0 0 1 32 9z" fill="${c.a}"/>
    <path d="M32 22l8 10-8 10-8-10z" fill="${c.b}"/><circle cx="32" cy="32" r="3.2" fill="${c.h}"/><path d="M14 26c2-6 6-10 11-12" stroke="${c.h}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
  // 4 Rock: a faceted hexagonal boulder
  (c) => `<path d="M32 4l24 14v28L32 60 8 46V18z" fill="${c.m}"/><path d="M32 10l19 11v22L32 54 13 43V21z" fill="${c.a}"/>
    <path d="M32 10v20l19-9zM32 30l-19 13 19 11z" fill="${c.b}"/><path d="M32 30l19 13M32 30L13 21" stroke="${c.m}" stroke-width="1.4"/><path d="M18 22l9-5" stroke="${c.h}" stroke-width="2.4" stroke-linecap="round"/>`,
  // 5 Ghost: a hooded wisp with a hollow eye, three tails
  (c) => `<path d="M32 4C19 4 11 14 11 27v29l7-6 7 7 7-7 7 7 7-7 7 6V27C53 14 45 4 32 4z" fill="${c.m}"/><path d="M32 9c-10 0-16 8-16 18v20l4-3 6 6 6-6 6 6 6-6 4 3V27c0-10-6-18-16-18z" fill="${c.a}"/>
    <ellipse cx="32" cy="27" rx="7" ry="8.5" fill="${c.b}"/><circle cx="32" cy="27" r="3" fill="${c.m}"/><path d="M20 20c2-4 5-6 8-7" stroke="${c.h}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
  // 6 Ice: a six-point crystal star
  (c) => `<path d="M32 3l6 13 14-4-4 14 13 6-13 6 4 14-14-4-6 13-6-13-14 4 4-14-13-6 13-6-4-14 14 4z" fill="${c.m}"/><path d="M32 10l4.5 10 10.5-3-3 10.5 10 4.5-10 4.5 3 10.5-10.5-3L32 54l-4.5-10-10.5 3 3-10.5-10-4.5 10-4.5-3-10.5 10.5 3z" fill="${c.a}"/>
    <path d="M32 18v28M20 25l24 14M44 25L20 39" stroke="${c.b}" stroke-width="2.6" stroke-linecap="round"/><circle cx="32" cy="32" r="4" fill="${c.h}"/>`,
  // 7 Fire: a flame in a diamond frame
  (c) => `<path d="M32 3l29 29-29 29L3 32z" fill="${c.m}"/><path d="M32 9l23 23-23 23L9 32z" fill="${c.a}"/>
    <path d="M32 14c2 8 12 12 12 22a12 12 0 0 1-24 0c0-5 3-8 5-10 0 4 2 6 4 6-2-6 0-12 3-18z" fill="${c.b}"/><path d="M32 30c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-5 4-6 0 2 1 3 2 3-1-3 0-6 0-8z" fill="${c.h}"/>`,
  // 8 Dragon: twin wings around a fang
  (c) => `<path d="M32 6l7 12 20-6-8 18 8 4-15 6-12 18-12-18-15-6 8-4-8-18 20 6z" fill="${c.m}"/><path d="M32 12l5 10 15-4-6 13 5 3-11 4-8 13-8-13-11-4 5-3-6-13 15 4z" fill="${c.a}"/>
    <path d="M32 22l5 12-5 14-5-14z" fill="${c.b}"/><path d="M20 22l8 6M44 22l-8 6" stroke="${c.h}" stroke-width="2.2" stroke-linecap="round"/>`,
];
const RIM = "#d9b45a", DARK = { m: "#2a2530", a: "#1c1922", b: "#24202c", h: "#2e2a36" };
export function badgeSvg(i, size = 64, lit = true) {
  const g = GYMS[i], c = lit ? { m: RIM, a: g.color, b: g.color2, h: "#ffffff" } : DARK;
  const shape = (SHAPES[i] || SHAPES[0])(c);
  return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-label="${g.badge}">${lit ? `<g opacity=".35" transform="translate(1.5 2.5)">${(SHAPES[i] || SHAPES[0])({ m: "#000", a: "#000", b: "#000", h: "#000" })}</g>` : ""}${shape}</svg>`;
}
// small type glyphs (24×24, filled) for chips, the route map and hazard HUD
export const TYPE_GLYPH = {
  water: `<path d="M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13z"/>`,
  electric: `<path d="M14 2L5 14h6l-2 8 10-13h-6z"/>`,
  psychic: `<path d="M12 5c5 0 9 4 10 7-1 3-5 7-10 7S3 15 2 12c1-3 5-7 10-7zm0 3.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/>`,
  rock: `<path d="M8 3h8l5 7-3 10H6L3 10z"/>`,
  ghost: `<path d="M12 2a8 8 0 0 0-8 8v12l3-2 2.5 2 2.5-2 2.5 2 2.5-2 3 2V10a8 8 0 0 0-8-8zm-3 7a1.6 1.6 0 1 1 0 3.2A1.6 1.6 0 0 1 9 9zm6 0a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2z"/>`,
  ice: `<path d="M11 1h2v5l3-2 1 1.7-4 2.6V11h3.7l2.6-4 1.7 1-2 3h5v2h-5l2 3-1.7 1-2.6-4H13v3.7l4 2.6-1 1.7-3-2v5h-2v-5l-3 2-1-1.7 4-2.6V13H7.3l-2.6 4-1.7-1 2-3H0v-2h5L3 8l1.7-1 2.6 4H11V7.3L7 4.7 8 3l3 2z"/>`,
  fire: `<path d="M12 1c1 5 7 7 7 13a7 7 0 0 1-14 0c0-3 2-5 3-6 0 2 1 4 3 4-1-4 0-8 1-11z"/>`,
  dragon: `<path d="M12 2l3 6 7-2-3 7 3 2-6 2-4 6-4-6-6-2 3-2-3-7 7 2z"/>`,
};
export const typeSvg = (id, size = 18) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="currentColor">${TYPE_GLYPH[id] || ""}</svg>`;
