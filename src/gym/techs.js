// Gym leaders' own techniques (owner 2026-12-20: "why does Misty have Ash-Greninja"): each leader fights with her / his signature
// Pokémon instead of a pass technique. A leader technique = a copy of a pass technique's MECHANICS (every field is generic: buff /
// debuff / shot / awakening multipliers) under the leader's own name, Pokémon, color, debuff name and awakening name.
// Never summoned, never in the Loadout / Techniques guide: they go into SKILL (lookup) but not the SKILLS list.
// Icons reuse the base technique's (`icon`: skillGlyph / techArt). Ids are clip / save keys: never rename.
import { SKILL, AWAKEN, DEBUFF, DEBUFF_BY } from "../skills.js";
import { ART } from "../techart.js";
import { DOMAIN_OF } from "../domain.js";
import { LIB_OF } from "../liberation.js";

// leader debuffs: copies of the base debuff with the leader's move name
const DEBUFFS = {
  gl_psychic: ["psyched", { name: "Psychic", color: "#d86aff" }],
  gl_meanlook: ["shackled", { name: "Mean Look", color: "#8a6aff", fx: "30% slower, can't dash away" }],
  gl_frozen: ["timeroar", { name: "Frozen", color: "#8ae0ff", fx: "65% slower, weak jump (iced over)" }],
};
// [id, base technique, name, Pokémon, color, text, awakening name, awakening text, debuff override, base changes]
const TECHS = [
  ["gym_hydropump", "pk_shuriken", "Hydro Pump", "Starmie", "#3aa8ff",
    "Starmie's Hydro Pump: her next shot is 12% faster and swerves.",
    "Gyarados Rampage", "Gyarados thrashes the pool: every shot is a Hydro Pump; faster, more reach.", null, { shot: { k: 1.12, swerve: true } }],
  ["gym_thunder", "pk_thunderbolt", "Thunder", "Raichu", "#ffd23d",
    "Raichu's Thunder hits the other team: paralyzed for 2 s (40% slower, slow dash).",
    "Raichu Overcharge", "The other team stays paralyzed the whole time; Surge moves 10% faster.", null, null],
  ["gym_psychic", "pk_psystrike", "Psychic", "Alakazam", "#d86aff",
    "Alakazam's Psychic crushes the other team for 3 s: 25% less reach and 30% slower charge.",
    "Mega Alakazam", "The other team stays under Psychic the whole time; +10% reach, 10% harder shots.", "gl_psychic", null],
  ["gym_rockslide", "pk_drillrun", "Rock Slide", "Onix", "#c89a5a",
    "Onix plows the court with Brock for 5 s: dash twice as often and 20% further, 10% faster running.",
    "Steelix Iron Wall", "Rock Slide the whole time, and 10% more reach.", null, null],
  ["gym_meanlook", "pk_shackle", "Mean Look", "Gengar", "#8a6aff",
    "Gengar's Mean Look pins the other team for 2.5 s: 30% slower, dash locked.",
    "Mega Gengar", "The other team can't escape Gengar's stare the whole time; 8% harder shots.", "gl_meanlook", null],
  ["gym_icebeam", "pk_roaroftime", "Ice Beam", "Mamoswine", "#8ae0ff",
    "Mamoswine's Ice Beam freezes the other team for 1.2 s: 65% slower, weak jumps.",
    "Mamoswine Ice Age", "Ice Beam again every 3 s; +10% reach, 10% harder shots.", "gl_frozen", null],
  ["gym_fireblast", "pk_eruption", "Fire Blast", "Magmar", "#ff6a2a",
    "Magmar's Fire Blast bursts out of Blaine for 6 s: 15% harder shots and higher jumps.",
    "Magmortar Inferno", "Fire Blast the whole time, and 10% more reach.", null, null],
  ["gym_dragonpulse", "pk_dragonascent", "Dragon Pulse", "Kingdra", "#5a7aff",
    "Kingdra's Dragon Pulse: Clair's next hit is a smash from any height, 20% faster.",
    "Kingdra Twister", "Every hit is a Dragon Pulse; +15% reach, 8% harder shots.", null, null],
];
export const LEADER_TECH_IDS = TECHS.map((t) => t[0]);

// idempotent; needs the Pokémon pass content (poke/index.js pokeOn) for the base techniques
export function installLeaderTechs() {
  for (const [id, [base, over]] of Object.entries(DEBUFFS)) if (!DEBUFF[id] && DEBUFF[base]) DEBUFF[id] = { ...DEBUFF[base], ...over };
  for (const [id, base, name, mon, color, text, awName, awText, debuff, change] of TECHS) {
    const B = SKILL[base];
    if (!B || SKILL[id]) continue;
    const S = { ...B, ...(change || {}), id, name, mon, color, text, icon: base, leader: true, pass: false };
    if (debuff) S.debuff = debuff;
    SKILL[id] = S;
    if (S.debuff) DEBUFF_BY[id] = S.debuff;
    if (AWAKEN[base]) AWAKEN[id] = { ...AWAKEN[base], name: awName, text: awText, ...(debuff && AWAKEN[base].debuff ? { debuff } : {}) };
    if (DOMAIN_OF[base]) DOMAIN_OF[id] = DOMAIN_OF[base];
    if (LIB_OF[base]) LIB_OF[id] = LIB_OF[base];
    if (ART[base]) ART[id] = ART[base];
  }
}
