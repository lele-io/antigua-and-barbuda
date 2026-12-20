// Elite Four + Champion (Pokémon Rally Pass, after the Gym Challenge): EVERY number of the event lives here. Eight badges open the
// door (gym ELITE_NEED); a run = five fights in a row (Will → Koga → Bruno → Karen → Lance) with ONE life, and a pick of 1 of 3
// items between fights (seeded per run, like Arasaka Tower's chrome). A member = one E4 entry + one E4_RULES entry (an existing
// GymRules kind, or "mirror") + an arena in elite/arenas.js. Offline only (match.js makes GymRules only without a net).
// Ids are save / clip keys (profile.sim.elite.got, clip.gym): never reorder or rename them.

// ---------------------------------------------------------------- the five fights (order = run order)
// level = bot tier (1 Nightmare); k = foeMul (move / reach / shot); pts = first to; skill = the member's technique (elite/techs.js),
// omni = two techniques that alternate after each use (Lance; Player opts `omni`); model = optional upload (dev.html → Boss models).
export const E4 = [
  { id: "e4_will", n: 1, type: "Psychic", leader: "Will", title: "The Masked Psychic", color: "#c03a8a", color2: "#ffc8f0", seat: "First seat",
    taunt: "Left is right and right is left. Keep up, if your mind can.", rule: "Every few seconds the room flashes pink and chimes: one second later your left and right swap for a second (for everyone).",
    arena: "gym_e4_will", level: 1, k: 0.95, pts: 11, skill: "e4_futuresight", model: "e4_will",
    look: { skin: "#ffe6d2", hair: "middle", hairColor: "#8a4ac8", outfit: "jacket", c1: "#a8204a", c2: "#1f1b24", eyes: "#1f1b24", eyeStyle: "narrow", brows: "raised", mouth: "grin", build: "slim", eyewear: "shades", neck: "towel" } },
  { id: "e4_koga", n: 2, type: "Poison", leader: "Koga", title: "The Poisonous Ninja Master", color: "#9a4ae0", color2: "#c8ff7a", seat: "Second seat",
    taunt: "A ninja fights where you cannot see. Mind your step.", rule: "Spots on the floor bubble, then turn into poison pools: standing in one poisons you (slower, weaker shots).",
    arena: "gym_e4_koga", level: 1, k: 0.8, pts: 11, skill: "e4_toxic", model: "e4_koga",
    look: { skin: "#f5c39d", hair: "spiky", hairColor: "#2a3a5a", outfit: "hoodie", c1: "#2a2a30", c2: "#7a3ac8", eyes: "#1f1b24", eyeStyle: "fierce", brows: "angry", mouth: "neutral", build: "athletic", neck: "scarf", wrist: "bands" } },
  { id: "e4_bruno", n: 3, type: "Fighting", leader: "Bruno", title: "The Fighting Powerhouse", color: "#e8603a", color2: "#ffd8a8", seat: "Third seat",
    taunt: "We will grind you down with our superior power! Hoo hah!", rule: "Boulders crash down on marked shadows more often than in Brock's gym and block the court for a few seconds.",
    arena: "gym_e4_bruno", level: 1, k: 0.77, pts: 11, skill: "e4_dynamicpunch", model: "e4_bruno",
    look: { skin: "#c27f55", hair: "long", hairColor: "#1f2a44", outfit: "tank", c1: "#f2f0ec", c2: "#2a2a30", eyes: "#1f1b24", eyeStyle: "fierce", brows: "thick", mouth: "grin", build: "strong", wrist: "bands" } },
  { id: "e4_karen", n: 4, type: "Dark", leader: "Karen", title: "The Mistress of Dark", color: "#6a5aa8", color2: "#ffd84a", seat: "Fourth seat",
    taunt: "Strong Pokémon, weak Pokémon... a real trainer wins with her favourites. Can you see in the dark?", rule: "Each shot goes dark for a moment in the middle of its flight, only for the team it flies at (a shorter window than Morty's).",
    arena: "gym_e4_karen", level: 1, k: 0.88, pts: 11, skill: "e4_faintattack", model: "e4_karen",
    look: { skin: "#ffe6d2", hair: "long", hairColor: "#8aa0c8", outfit: "tank", c1: "#ffd23d", c2: "#e8e8f0", eyes: "#2d4a9e", eyeStyle: "lashes", brows: "thin", mouth: "smirk", build: "feminine" } },
  { id: "e4_lance", n: 5, type: "Dragon", leader: "Lance", title: "The Dragon Master, Champion", color: "#d83a3f", color2: "#ffcf6a", seat: "Champion",
    taunt: "I've been waiting for you. As the Champion, I won't hold back. Dragonite, Gyarados: let's go!", rule: "Lance awakens twice (his bar starts part full and refills fast after the first) and swaps between two techniques after every use.",
    arena: "gym_e4_lance", level: 1, k: 1, pts: 11, skill: "e4_hyperbeam", omni: ["e4_hyperbeam", "e4_dragondance"], model: "e4_lance",
    look: { skin: "#ffd9bd", hair: "spiky", hairColor: "#d8483a", outfit: "cloak", c1: "#2a3260", c2: "#7a1f2a", eyes: "#1f1b24", eyeStyle: "sharp", brows: "angry", mouth: "smirk", build: "athletic" } },
];
export const E4_BY = Object.fromEntries(E4.map((g, i) => [g.id, { ...g, i, elite: true }]));
export const E4_MODEL_IDS = E4.map((g) => g.model);   // optional uploads (dev.html → Boss models; never in the repo)

// ---------------------------------------------------------------- court rules (GymRules kinds; "mirror" is new)
//   mirror  every[0..1] s apart (rally time, seeded): a warn s telegraph (pink screen tint + chime), then left / right swap for dur s
//           for EVERY player (bots too); look = how the fight's floor hazards / tint are drawn
//   burn    (Koga, look "poison") = the Fire gym's smouldering patches with the `poisoned` debuff and a poison look
//   rock    (Bruno) = Brock's boulders, more often
//   ghost   (Karen) = Morty's vanishing shuttle with a shorter window
//   awaken  (Lance) = Clair's two awakenings
export const E4_RULES = {
  e4_will: { kind: "mirror", every: [6.5, 9.5], warn: 1.0, dur: 1.0 },
  e4_koga: { kind: "burn", look: "poison", every: [5, 6.5], warn: 1.2, r: 1.1, lead: 0.5, spread: 1.2, burn: 4.5, debuff: "poisoned", linger: 1.5, maxZones: 3 },
  e4_bruno: { kind: "rock", every: [2.8, 3.9], warn: 1.0, r: 0.95, lead: 0.4, spread: 1.4, stay: 4.5, rockR: 0.75, rockH: 1.5, debuffs: { gstun: 0.5 }, knock: 3.2, maxRocks: 5 },
  e4_karen: { kind: "ghost", fade: [0.38, 0.66], dark: true },
  e4_lance: { kind: "awaken", awk0: 0.25, awkK: 1.6, times: 2 },
};
// debuffs of the run (added to skills.js DEBUFF by GymRules; the HUD chip reads name / fx / color / dur)
export const E4_DEBUFF = {
  poisoned: { name: "Poisoned", color: "#a65aff", dur: 1.5, fx: "15% slower, 10% weaker shots", m: { move: 0.85, shot: 0.9 } },   // (balance: was 20% / 15%)
};

// ---------------------------------------------------------------- items (pick 1 of 3 after every win; weights = draw odds)
// next: only the next fight (start / myMul); life: +1 life now (Full Restore); revive: the run survives one loss (once per run)
export const ITEMS = {
  potion: { name: "Potion", text: "Start the next fight 1 point up.", w: 30, color: "#b05aff", next: { start: 1 } },
  xattack: { name: "X Attack", text: "Your shots are 10% harder for the next fight.", w: 30, color: "#ff5a4a", next: { mul: { shot: 1.1 } } },
  xspeed: { name: "X Speed", text: "You move 10% faster for the next fight.", w: 30, color: "#3aa8ff", next: { mul: { move: 1.1 } } },
  fullrestore: { name: "Full Restore", text: "One extra life for the rest of the run. Rare.", w: 7, color: "#ffd23d", life: 1 },
  revive: { name: "Revive", text: "Your run survives one loss: you replay that fight. Once per run.", w: 14, color: "#ffe9a0", revive: true },
};
export const OFFER_N = 3;         // cards per pick
export const START_LIVES = 1;     // a loss with one life left ends the run (unless Revive)

// ---------------------------------------------------------------- rewards (paid once per pass season per member + the clear bonus)
// grant() (pass.js) pays event tokens itself: never pay r.tok again next to it.
export const E4_RW = [
  { lucky: 2, scrolls: 2, tok: 120 }, { lucky: 2, scrolls: 3, tok: 140 }, { lucky: 3, scrolls: 3, tok: 160 }, { lucky: 3, scrolls: 4, yen: 1500, tok: 180 },
  { lucky: 5, scrolls: 5, yen: 2500, tok: 250 },
];
// first clear of the season: the Champion title + trail (cosmetics, registered by elite/techs.js installElite)
export const E4_CLEAR = { lucky: 5, spins: 5, tok: 300, title: "e4_champion", trail: "e4_champion" };
export const CHAMP_TITLE = { id: "e4_champion", name: "Champion", color: "#ffcf6a" };
export const CHAMP_TRAIL = { id: "e4_champion", name: "Champion's Crown", color: "#ffcf6a", text: "Your shots leave the Champion's gold and crimson streak." };
export const FAME_MAX = 12;       // Hall of Fame entries kept per season

// ---------------------------------------------------------------- presentation
export const MIRROR_TINT = "#ff6ad8";   // screen tint during the telegraph / swap
