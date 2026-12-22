// Gym Challenge (Pokémon Rally Pass main event): EVERY number of the event lives here. Eight gym leaders fought in order, one
// arena + one court rule + one badge each; 8 badges open the Elite Four door (teaser only). Rules are data: a gym = one GYMS entry
// (leader, look, difficulty, rewards) + one RULES entry (hazard kind + timings + strength) + an arena in arenas.js. Adding a ninth
// gym needs nothing else. Offline only (match.js makes GymRules only without a net).
// Ids are save keys (profile.sim.gym.got / best): never reorder or rename them.

// ---------------------------------------------------------------- the eight gyms (order = unlock order)
// level = bot tier (bot.js TIERS: 0.3 Normal, 0.4 Hard, 0.85 Expert, 1 Nightmare); k = the leader's move / reach / shot multiplier
// (applyCfgMods foeMul); smash = the leader's smash defense, over the tier's own (bot.js smashD [reaction factor, share read] /
// smashMiss = sure misses: never above 90% returned); pts = first to; skill = the leader's own technique (gym/techs.js: a pass technique's mechanics under the leader's Pokémon, used on ~half the incoming shots
// like bosses: bot.js techRoll); model = optional uploaded leader model (dev.html → Boss models), else `look` on the game avatar.
export const GYMS = [
  { id: "water", n: 1, type: "Water", leader: "Misty", title: "The Tomboyish Mermaid", color: "#3aa8ff", color2: "#bff0ff", badge: "Cascade Badge",
    taunt: "My pool, my rules. Try not to slip on your way out!", rule: "The floor is wet: you speed up and stop slowly, and dashes start weaker.",
    arena: "gym_water", level: 0.4, k: 1.05, pts: 7, smash: { smashD: [0.25, 0.92], smashMiss: 0.25 }, skill: "gym_hydropump", model: "gym_misty",
    look: { skin: "#ffd9bd", hair: "ponytail", hairColor: "#ff7a3a", outfit: "tank", c1: "#ffd23d", c2: "#3aa8ff", eyes: "#2d4a9e", eyeStyle: "round", brows: "raised", mouth: "grin", build: "feminine", hat: "none", wrist: "band" } },
  { id: "electric", n: 2, type: "Electric", leader: "Lt. Surge", title: "The Lightning American", color: "#ffd23d", color2: "#fff3a8", badge: "Thunder Badge",
    taunt: "Lightning never strikes twice? Ha! Here it strikes all day, kid.", rule: "Lightning hits marked spots on both sides: get out of the yellow circles or you are paralyzed.",
    arena: "gym_electric", level: 0.55, k: 1.1, pts: 9, smash: { smashD: [0.25, 0.94], smashMiss: 0.22 }, skill: "gym_thunder", model: "gym_surge",
    look: { skin: "#f5c39d", hair: "crew", hairColor: "#f4e2a1", outfit: "tank", c1: "#5a6a3a", c2: "#ffd23d", eyes: "#2d4a9e", eyeStyle: "fierce", brows: "angry", mouth: "smirk", build: "strong", eyewear: "shades", neck: "chain" } },
  { id: "psychic", n: 3, type: "Psychic", leader: "Sabrina", title: "The Master of Psychic Power", color: "#d86aff", color2: "#ffd0f8", badge: "Marsh Badge",
    taunt: "I already saw how this ends. You lose.", rule: "Every shot bends sideways in flight (both sides), always landing inside the court.",
    arena: "gym_psychic", level: 0.85, k: 1, pts: 9, smash: { smashD: [0.2, 0.95], smashMiss: 0.18 }, skill: "gym_psychic", model: "gym_sabrina",
    look: { skin: "#ffe6d2", hair: "long", hairColor: "#1f1b24", outfit: "gown", c1: "#c8325a", c2: "#1f1b24", eyes: "#d83a3f", eyeStyle: "narrow", brows: "thin", mouth: "neutral", build: "slim" } },
  { id: "rock", n: 4, type: "Rock", leader: "Brock", title: "The Rock-Solid Leader", color: "#c89a5a", color2: "#f0d8a8", badge: "Boulder Badge",
    taunt: "Rock-hard defense! Every boulder in here is on my side.", rule: "Boulders fall on marked shadows and block the court for a few seconds: dodge them, then run around them.",
    arena: "gym_rock", level: 0.85, k: 1.05, pts: 9, smash: { smashD: [0.2, 0.95], smashMiss: 0.16 }, skill: "gym_rockslide", model: "gym_brock",
    look: { skin: "#c27f55", hair: "spiky", hairColor: "#33263d", outfit: "jacket", c1: "#5a7a3a", c2: "#d9a35e", eyes: "#1f1b24", eyeStyle: "narrow", brows: "thick", mouth: "smile", build: "strong" } },
  { id: "ghost", n: 5, type: "Ghost", leader: "Morty", title: "The Mystic Seer of the Future", color: "#8a6aff", color2: "#d8c8ff", badge: "Fog Badge",
    taunt: "The shuttle fades... can you feel where it will come back?", rule: "Each shot vanishes in the middle of its flight for the team it flies at, with no ground marker; it comes back just before it lands.",
    arena: "gym_ghost", level: 1, k: 0.92, pts: 11, smash: { smashD: [0.15, 0.96], smashMiss: 0.14 }, skill: "gym_meanlook", model: "gym_morty",
    look: { skin: "#ffe6d2", hair: "messy", hairColor: "#f4e2a1", outfit: "cloak", c1: "#3a3256", c2: "#8a63e0", eyes: "#8a63e0", eyeStyle: "narrow", brows: "soft", mouth: "neutral", build: "slim", hat: "headband", hatColor: "#3a3256", hatBand: "#8a63e0", neck: "scarf" } },
  { id: "ice", n: 6, type: "Ice", leader: "Pryce", title: "The Teacher of Winter's Harshness", color: "#8ae0ff", color2: "#eafaff", badge: "Glacier Badge",
    taunt: "Winter is patient. You are not.", rule: "Hail slows everyone a little; hailstones crash on marked spots and leave slippery frost behind.",
    arena: "gym_ice", level: 1, k: 0.95, pts: 11, smash: { smashD: [0.15, 0.97], smashMiss: 0.13 }, skill: "gym_icebeam", model: "gym_pryce",
    look: { skin: "#f5c39d", hair: "crew", hairColor: "#f2f0ec", outfit: "jacket", c1: "#5a3a2a", c2: "#9aa3ad", eyes: "#1f1b24", eyeStyle: "narrow", brows: "thick", mouth: "neutral", build: "chubby", neck: "scarf" } },
  { id: "fire", n: 7, type: "Fire", leader: "Blaine", title: "The Hotheaded Quiz Master", color: "#ff6a2a", color2: "#ffd27a", badge: "Volcano Badge",
    taunt: "Hah! Hope you packed Burn Heal!", rule: "Patches of floor smoulder, then burst into flames: standing in fire burns you (slower, weaker shots).",
    arena: "gym_fire", level: 1, k: 0.97, pts: 11, smash: { smashD: [0.15, 0.98], smashMiss: 0.12 }, skill: "gym_fireblast", model: "gym_blaine",
    look: { skin: "#e0a47a", hair: "crew", hairColor: "#f2f0ec", outfit: "polo", c1: "#f2f0ec", c2: "#d83a3f", eyes: "#1f1b24", eyeStyle: "narrow", brows: "raised", mouth: "grin", build: "slim", eyewear: "shades" } },
  { id: "dragon", n: 8, type: "Dragon", leader: "Clair", title: "The Blessed User of Dragon Pokémon", color: "#5a7aff", color2: "#7affd0", badge: "Rising Badge",
    taunt: "I'm the world's best Dragon master. Show me you deserve my badge.", rule: "Clair awakens twice in this match: her awakening bar starts part full and refills much faster after the first.",
    arena: "gym_dragon", level: 1, k: 1, pts: 11, smash: { smashD: [0.15, 0.98], smashMiss: 0.1 }, skill: "gym_dragonpulse", model: "gym_clair",
    look: { skin: "#ffe6d2", hair: "long", hairColor: "#2d4a9e", outfit: "dress", c1: "#1f1b24", c2: "#2d4a9e", eyes: "#2d4a9e", eyeStyle: "sharp", brows: "angry", mouth: "smirk", build: "feminine", wrist: "bands" } },
];
export const GYM = Object.fromEntries(GYMS.map((g, i) => [g.id, { ...g, i }]));
export const GYM_MODEL_IDS = GYMS.map((g) => g.model);   // optional leader uploads (dev.html → Boss models; never in the repo)
export const ELITE_NEED = GYMS.length;   // badges that open the Elite Four door (src/elite: its own run event)

// ---------------------------------------------------------------- rewards (paid once per pass season, first win of each gym)
// grant() (pass.js) pays event tokens itself: never pay r.tok again next to it.
export const GYM_RW = [
  { yen: 400, tok: 25 }, { yen: 600, spins: 1, tok: 30 }, { spins: 2, tok: 40 }, { scrolls: 1, spins: 2, tok: 50 },
  { scrolls: 2, yen: 800, tok: 60 }, { spins: 5, scrolls: 2, tok: 80 }, { spins: 10, scrolls: 2, tok: 100 }, { spins: 20, scrolls: 3, yen: 1500, tok: 180 },
];
export const GYM_ALL = { spins: 15, tok: 150 };   // all 8 badges in one season

// ---------------------------------------------------------------- court rules
// kind:
//   slick   floor grip: ground acceleration ACC m/s² (normal 70), dash speed × dashK, bots brake early (brake s of lead)
//   strike  telegraphed spots, one per side each wave: warn s of warning, then a hit inside r applies debuffs
//   rock    like strike, then a boulder stays as a solid blocker for stay s (Rapier collider radius rockR) and crumbles
//   swerve  every shot bends: shift metres sideways (random side, seeded per hit), late = when the bend starts (share of flight)
//   ghost   the shuttle hides for the receiving team between fade[0] and fade[1] of its flight (no ground marker either)
//   hail    everyone carries `aura` the whole match; hailstones like strike, each leaves a frost patch (slick, patch s)
//   burn    patches smoulder for warn s, then burn for burn s: standing inside = debuff `burned` (refreshed while inside)
//   awaken  the leader starts with awk0 awakening and fills it awkK× faster after the first awakening; awakens at least twice
// every[0..1] = seconds between waves (seeded), lead = how far ahead of the target's running direction a spot is placed (s),
// spread = random offset (m). Waves only run during rallies.
export const RULES = {
  water: { kind: "slick", acc: 10, dashK: 0.8, brake: 0.35, splash: 0.18 },
  electric: { kind: "strike", every: [3.2, 4.6], warn: 1.0, r: 1.3, lead: 0.45, spread: 1.1, debuffs: { paralyzed: 1.1, gstun: 0.45 }, jitter: 0.55 },
  psychic: { kind: "swerve", shift: [1.0, 2.4], late: 0.12, chance: 1 },
  rock: { kind: "rock", every: [4.0, 5.6], warn: 1.1, r: 0.95, lead: 0.4, spread: 1.4, stay: 5, rockR: 0.75, rockH: 1.5, debuffs: { gstun: 0.5 }, knock: 3.2, maxRocks: 4 },
  ghost: { kind: "ghost", fade: [0.3, 0.78] },
  ice: { kind: "hail", aura: "hailed", every: [2.6, 3.6], warn: 0.9, r: 0.9, lead: 0.35, spread: 1.6, debuffs: { frostbit: 1.2 }, patch: 6, patchR: 1.3, acc: 16, maxPatches: 6 },
  fire: { kind: "burn", every: [4.0, 5.2], warn: 1.2, r: 1.35, lead: 0.5, spread: 1.2, burn: 4, debuff: "burned", linger: 1.2, maxZones: 4 },
  dragon: { kind: "awaken", awk0: 0.25, awkK: 1.6, times: 2 },
};

// gym debuffs (added to skills.js DEBUFF when a gym match starts; the HUD chip reads name / fx / color / dur)
export const GYM_DEBUFF = {
  gstun: { name: "Stunned", color: "#ffe36b", dur: 0.45, fx: "Can't move for a moment", m: { move: 0.04, jump: 0, dashCd: 6 } },
  hailed: { name: "Hail", color: "#bfefff", dur: 2, fx: "8% slower, lower jumps", m: { move: 0.92, jump: 0.92, dashCd: 1.2 } },
  frostbit: { name: "Frostbite", color: "#8ae0ff", dur: 1.2, fx: "40% slower", m: { move: 0.6, jump: 0.8 } },
  burned: { name: "Burned", color: "#ff6a2a", dur: 1.2, fx: "25% slower, 18% weaker shots", m: { move: 0.75, shot: 0.82 } },
};
// paralyzed is the Rally Pass's own debuff (poke/data.js POKE_DEBUFF); in a gym it also makes your steps jitter (RULES.electric.jitter)

// ---------------------------------------------------------------- presentation
export const INTRO_T = 3.4;        // s the leader card holds the match intro (match.js waits for it before the first serve)
export const BOT_SEE = [0.32, 0.22]; // s a bot needs to notice a telegraph: base - slope * level (then it steps out)
export const BOT_MARGIN = 0.55;      // m bots keep from a danger circle's edge
export const ROCK_FALL = 14;         // m a boulder drops from
export const BADGE_SPIN = 2.6;       // s the badge award reveal spins before "Items Obtained"
