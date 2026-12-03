// Bosses (Play → Bosses): special bots with their own look, entrance, technique and awakening. Ids are save / network keys
// (never rename); names are display only (anime characters at the owner's request: private game). Every boss runs an Expert
// or Nightmare brain (bot.js) that also uses its technique and awakens when its bar is full.
//   skill: its technique (skills.js; boss techniques have `boss: <id>` and are won by beating that boss once)
//   smashOnly: every hit is a smash (Adam Smasher)   arena: "cyber" = the neon rooftop (cyberarena.js), else the island court
//   scale: avatar size   mult: Yen multiplier   level: bot brain level   tapes / tag / sub: the entrance cutscene
import { normalizeLook } from "./looks.js";

export const BOSSES = {
  ironclad: {
    name: "ADAM SMASHER", title: "Rogue Enforcer Unit", color: "#ff2238", scale: 2.0, armor: true, arena: "cyber", smashOnly: true,
    level: 0.85, mult: 3, racket: "edgerunner", racketReward: "edgerunner", skill: "",
    tag: "ROGUE ENFORCER UNIT", sub: "It doesn't rally. It only smashes.", tapes: ["⚠ WARNING · HOSTILE UNIT ON COURT · ", "SMASHES ONLY · NO MERCY PROTOCOL · "],
    blurb: "A chrome enforcer that smashes every single shot. Stay deep, keep your racket up.",
    look: { skin: "#7b8290", hair: "crew", hairColor: "#16161a", outfit: "tank", c1: "#16161c", c2: "#ff2d3d", eyes: "#ff2d3d", eyeStyle: "fierce", brows: "angry",
      mouth: "neutral", face: "scar", build: "strong", hat: "none", eyewear: "none", neck: "chain", wrist: "bands", hatColor: "#2a2a30", hatBand: "#ff2d3d" },
  },
  higuruma: {
    name: "HIGURUMA", title: "The Defense Attorney", color: "#e8c35a", scale: 1.15, level: 0.85, mult: 3.5, racket: "eclipse", skill: "verdict",
    tag: "DOMAIN USER · DEADLY SENTENCING", sub: "Court is now in session.", tapes: ["⚖ ALL RISE · THE COURT IS IN SESSION · ", "VERDICT: GUILTY · CONFISCATION ORDERED · "],
    blurb: "Opens his domain and confiscates your technique and awakening, then swings the Executioner's Sword: a smash from any height.",
    look: { skin: "#e8b48f", hair: "messy", hairColor: "#1f1b24", outfit: "jacket", c1: "#24232b", c2: "#2b2a33", eyes: "#1f1b24", eyeStyle: "narrow", brows: "thick",
      mouth: "neutral", face: "none", build: "athletic", hat: "none", eyewear: "none", neck: "none", wrist: "none", hatColor: "#1f1b24", hatBand: "#e8c35a" },
  },
  hisoka: {
    name: "HISOKA", title: "The Magician", color: "#ff5fb4", scale: 1.2, level: 0.85, mult: 3.5, racket: "eclipse", skill: "bungee",
    tag: "THE MAGICIAN · TRANSMUTER", sub: "Bungee Gum has the properties of both rubber and gum.", tapes: ["♠ ♥ ♣ ♦ IT'S SHOWTIME · ", "BUNGEE GUM · STRETCH AND SNAP · "],
    blurb: "Sticks Bungee Gum to the shuttle: it flies one way, then snaps back across the court. Your shoes get gummed too.",
    look: { skin: "#ffe6d2", hair: "spiky", hairColor: "#ff5a7a", outfit: "polo", c1: "#f2f0ec", c2: "#ff7fbf", eyes: "#f2a33a", eyeStyle: "narrow", brows: "raised",
      mouth: "smirk", face: "blush", build: "athletic", hat: "none", eyewear: "none", neck: "none", wrist: "none", hatColor: "#1f1b24", hatBand: "#ff5fb4" },
  },
  gojo: {
    name: "GOJO", title: "The Strongest", color: "#5ab8ff", scale: 1.2, level: 1, mult: 5, racket: "eclipse", skill: "infinity",
    tag: "THE STRONGEST · LIMITLESS", sub: "Throughout heaven and earth, he alone is the honored one.", tapes: ["∞ INFINITY · NOTHING REACHES HIM · ", "DOMAIN EXPANSION · UNLIMITED VOID · "],
    blurb: "Nightmare brain. Infinity stretches his reach and makes every contact perfect; his awakening drops you into Unlimited Void.",
    look: { skin: "#ffe6d2", hair: "spiky", hairColor: "#f2f0ec", outfit: "jacket", c1: "#1f1b24", c2: "#1f1b24", eyes: "#5fd6c4", eyeStyle: "sharp", brows: "soft",
      mouth: "smirk", face: "none", build: "athletic", hat: "headband", eyewear: "none", neck: "none", wrist: "none", hatColor: "#1f1b24", hatBand: "#1f1b24" },
  },
};
// more anime bosses (owner's ask): Sukuna, Yami, Luffy, Asta
Object.assign(BOSSES, {
  sukuna: {
    name: "SUKUNA", title: "The King of Curses", color: "#c8102e", scale: 1.25, level: 1, mult: 5, racket: "eclipse", skill: "shrine",
    tag: "KING OF CURSES · DOMAIN USER", sub: "Know your place, fool.", tapes: ["☠ CURSED ENERGY DETECTED · ", "DOMAIN EXPANSION · MALEVOLENT SHRINE · "],
    blurb: "Nightmare brain. Invisible slashes cut your speed and reach; his awakening opens Malevolent Shrine for the whole awakening.",
    look: { skin: "#f0c4a8", hair: "spiky", hairColor: "#ff9fb0", outfit: "gown", c1: "#f2f0ec", c2: "#2a2a30", eyes: "#d83a3f", eyeStyle: "fierce", brows: "angry",
      mouth: "grin", face: "eyeblack", build: "athletic", hat: "none", eyewear: "none", neck: "none", wrist: "none", hatColor: "#1f1b24", hatBand: "#c8102e" },
  },
  yami: {
    name: "YAMI", title: "Captain of the Black Bulls", color: "#7a4ad8", scale: 1.3, level: 0.85, mult: 3.5, racket: "abyss", skill: "darkness",
    tag: "BLACK BULLS · DARK MAGIC", sub: "Surpass your limits. Right here, right now.", tapes: ["✦ BLACK BULLS ON COURT · ", "DARK MAGIC · DIMENSION SLASH · "],
    blurb: "His shots vanish into darkness mid-flight. Watch where they're headed before they disappear.",
    look: { skin: "#e0a47a", hair: "messy", hairColor: "#1f1b24", outfit: "cloak", c1: "#1f1b24", c2: "#33263d", eyes: "#1f1b24", eyeStyle: "narrow", brows: "thick",
      mouth: "neutral", face: "scar", build: "strong", hat: "headband", eyewear: "none", neck: "none", wrist: "bands", hatColor: "#f2f0ec", hatBand: "#f2f0ec" },
  },
  luffy: {
    name: "LUFFY", title: "Straw Hat Captain", color: "#ff4a3a", scale: 1.1, level: 0.85, mult: 3, racket: "comet", skill: "rubber",
    tag: "STRAW HAT PIRATES · RUBBER", sub: "I'm gonna be King of the Pirates!", tapes: ["☠ STRAW HAT ON COURT · ", "GEAR 5 · THE DRUMS OF LIBERATION · "],
    blurb: "Stretches his arms across the court. His awakening is Gear 5: giant bouncy jumps and reach everywhere.",
    look: { skin: "#f5c39d", hair: "messy", hairColor: "#1f1b24", outfit: "tank", c1: "#d83a3f", c2: "#2d4a9e", eyes: "#1f1b24", eyeStyle: "round", brows: "soft",
      mouth: "grin", face: "scar", build: "athletic", hat: "cap", eyewear: "none", neck: "none", wrist: "none", hatColor: "#f2cf7a", hatBand: "#d83a3f" },
  },
  asta: {
    name: "ASTA", title: "The Anti-Magic Knight", color: "#9aa0a8", scale: 1.0, level: 0.85, mult: 3, racket: "storm", skill: "anti",
    tag: "BLACK BULLS · ANTI MAGIC", sub: "Not giving up is my magic!", tapes: ["✦ NO MAGIC · NO LIMITS · ", "ANTI MAGIC · BLACK DIVIDER · "],
    blurb: "No magic, all muscle. His anti-magic sword cancels your technique and cleanses his own debuffs.",
    look: { skin: "#f5c39d", hair: "spiky", hairColor: "#d8d6d0", outfit: "tank", c1: "#1f1b24", c2: "#33263d", eyes: "#3f9e6e", eyeStyle: "fierce", brows: "angry",
      mouth: "grin", face: "none", build: "strong", hat: "headband", eyewear: "none", neck: "none", wrist: "bands", hatColor: "#1f1b24", hatBand: "#1f1b24" },
  },
});
export const BOSS_IDS = Object.keys(BOSSES);
export const bossDef = (id) => BOSSES[id] || BOSSES.ironclad;

// the roster entry of a boss bot (main.startMatch / online party vs boss)
export function bossPlayer(bossId = "ironclad", id = "boss") {
  const B = bossDef(bossId);
  return { id, name: B.name, team: 1, racket: B.racket, rank: 4, kind: "bot", level: B.level, boss: BOSSES[bossId] ? bossId : "ironclad", skill: B.skill || "", look: normalizeLook(B.look) };
}
