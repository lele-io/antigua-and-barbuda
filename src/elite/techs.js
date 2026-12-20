// Elite Four techniques + the Champion cosmetics. Same pattern as the gym leaders (gym/techs.js): a member technique = a copy of a
// Rally Pass technique's MECHANICS (generic buff / debuff / shot fields) under the member's Pokémon, name, color and awakening.
// Never summoned, never in the Loadout / guide (SKILL lookup only, `leader: true`). Each has its OWN icons: techart.js ART and
// skills.js G (`e4_*`). Ids are clip / save keys: never rename.
import { SKILL, AWAKEN, DEBUFF, DEBUFF_BY } from "../skills.js";
import { DOMAIN_OF } from "../domain.js";
import { LIB_OF } from "../liberation.js";
import { TITLES, TRAILS } from "../cosmetics.js";
import { CHAMP_TITLE, CHAMP_TRAIL, E4_DEBUFF } from "./config.js";

// member debuffs: copies of the base debuff under the move's name
const DEBUFFS = {
  e4_toxic: ["shackled", { name: "Badly Poisoned", color: "#9a4ae0", dur: 0.9, fx: "15% slower", m: { move: 0.85 } }],   // (balance: Spirit Shackle's 2.5 s / 30% / dash lock was 0 wins in 12)
};
// [id, base technique, name, Pokémon, color, text, awakening name, awakening text, debuff override, base changes, domain]
const TECHS = [
  ["e4_futuresight", "pk_aeroblast", "Future Sight", "Xatu", "#c03a8a",
    "Xatu foresees your return: Will's next shot is 22% faster and swerves.",
    "Xatu's Foresight", "Every shot is a Future Sight; 10% faster, 8% harder shots.", null, null, "court"],
  ["e4_toxic", "pk_shackle", "Toxic", "Crobat", "#9a4ae0",
    "Crobat's Toxic badly poisons the other team for 0.9 s: 15% slower.",
    "Crobat's Venom Dance", "Toxic recharges in 3 s and Koga hits 8% harder.", "e4_toxic", null, null],
  ["e4_dynamicpunch", "pk_pyroball", "Dynamic Punch", "Machamp", "#e8603a",
    "Machamp's Dynamic Punch: Bruno's next shot is 20% faster.",
    "Machamp No Guard", "Every shot is a Dynamic Punch, and Bruno moves 8% faster.", null, null, "ruins"],
  ["e4_faintattack", "pk_shuriken", "Faint Attack", "Umbreon", "#6a5aa8",
    "Umbreon's Faint Attack: Karen's next shot slips out of sight, swerves and is 12% faster.",
    "Umbreon Moonlight", "Every shot is a Faint Attack; faster, more reach.", null, null, "thriller"],
  ["e4_hyperbeam", "pk_prismlaser", "Hyper Beam", "Dragonite", "#ffb03a",
    "Dragonite's Hyper Beam: Lance's next shot is 28% faster.",
    "Dragonite Outrage", "Every shot is a Hyper Beam; 10% faster, 10% more reach.", null, null, null],
  ["e4_dragondance", "pk_boltstrike", "Dragon Dance", "Gyarados", "#3a6aff",
    "Gyarados' Dragon Dance for 6 s: Lance moves 15% faster and hits 15% harder.",
    "Gyarados Rampage", "Dragon Dance the whole time, with 15% more reach.", null, null, null],
];
export const E4_TECH_IDS = TECHS.map((t) => t[0]);
// awakening changes after the copy (balance, art-src/elite-four/DECISIONS.md): Koga's awakening no longer keeps Toxic on you the whole
// time (sims: 1/3 of every match badly poisoned, 0 wins in 12); his Toxic still recharges in 3 s while he is awake (AWAKEN_INSTANT_CD)
const AW_PATCH = { e4_toxic: { debuff: null, dur: 7 } };

// idempotent; needs the Pokémon pass content (poke/index.js pokeOn) for the base techniques
export function installElite() {
  Object.assign(DEBUFF, E4_DEBUFF);
  for (const [id, [base, over]] of Object.entries(DEBUFFS)) if (!DEBUFF[id] && DEBUFF[base]) DEBUFF[id] = { ...DEBUFF[base], ...over };
  for (const [id, base, name, mon, color, text, awName, awText, debuff, change, dom] of TECHS) {
    const B = SKILL[base];
    if (!B || SKILL[id]) continue;
    const S = { ...B, ...(change || {}), id, name, mon, color, text, leader: true, elite: true, pass: false };
    delete S.icon;   // own icons (ART / G e4_*)
    if (debuff) S.debuff = debuff;
    SKILL[id] = S;
    if (S.debuff) DEBUFF_BY[id] = S.debuff;
    if (AWAKEN[base]) AWAKEN[id] = { ...AWAKEN[base], name: awName, text: awText, ...(debuff && AWAKEN[base].debuff ? { debuff } : {}), ...(AW_PATCH[id] || {}) };
    if (AWAKEN[id] && AWAKEN[id].debuff === null) delete AWAKEN[id].debuff;
    if (dom || DOMAIN_OF[base]) DOMAIN_OF[id] = dom || DOMAIN_OF[base];
    if (LIB_OF[base]) LIB_OF[id] = LIB_OF[base];
  }
  TITLES[CHAMP_TITLE.id] ||= { name: CHAMP_TITLE.name, color: CHAMP_TITLE.color };
  TRAILS[CHAMP_TRAIL.id] ||= { name: CHAMP_TRAIL.name, color: CHAMP_TRAIL.color, text: CHAMP_TRAIL.text };
}
