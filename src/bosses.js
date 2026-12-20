// Bosses (Play → Bosses): special bots with their own look, entrance, technique and awakening. Ids are save / network keys
// (never rename); names are display only (anime characters at the owner's request: private game). Every boss runs an Expert
// or Nightmare brain (bot.js) that also uses its technique and awakens when its bar is full.
//   skill: its technique (skills.js; boss techniques have `boss: <id>` and are won by beating that boss once)
//   smashOnly: every hit is a smash (Adam Smasher)   arena: "cyber" = the neon rooftop (cyberarena.js), else the island court
//   scale: avatar size   mult: Yen multiplier   level: bot brain level   tapes / tag / sub: the entrance cutscene
//   hands: fights without a weapon (racket hidden, match.handHit draws the hit): "chrome" fists, "stand" (DIO: `stand` model
//   does the hitting, `still` bones keep DIO himself at rest), "compass" (Akaza's demon art), "beam" (finger), "decay"
//   racket: the weapon he swings (rackets.js `exclusive`, built in assets.makeRacket), racketReward: yours after the first win
import { normalizeLook } from "./looks.js";

export const BOSSES = {
  ironclad: {
    name: "ADAM SMASHER", title: "Rogue Enforcer Unit", color: "#ff2238", scale: 2.0, armor: true, arena: "cyber", smashOnly: true,
    level: 0.85, mult: 3, racket: "edgerunner", racketReward: "edgerunner", skill: "", hands: "chrome",
    tag: "ROGUE ENFORCER UNIT", sub: "It doesn't rally. It only smashes.", tapes: ["⚠ WARNING · HOSTILE UNIT ON COURT · ", "SMASHES ONLY · NO MERCY PROTOCOL · "],
    blurb: "A chrome enforcer that smashes every single shot. Stay deep, keep your racket up.",
    look: { skin: "#7b8290", hair: "crew", hairColor: "#16161a", outfit: "tank", c1: "#16161c", c2: "#ff2d3d", eyes: "#ff2d3d", eyeStyle: "fierce", brows: "angry",
      mouth: "neutral", face: "scar", build: "strong", hat: "none", eyewear: "none", neck: "chain", wrist: "bands", hatColor: "#2a2a30", hatBand: "#ff2d3d" },
  },
  higuruma: {
    name: "HIGURUMA", title: "The Defense Attorney", color: "#e8c35a", arena: "colony", scale: 1.15, level: 0.85, mult: 3.5, racket: "gavel", racketReward: "gavel", skill: "verdict",
    tag: "DOMAIN USER · DEADLY SENTENCING", sub: "Court is now in session.", tapes: ["⚖ ALL RISE · THE COURT IS IN SESSION · ", "VERDICT: GUILTY · CONFISCATION ORDERED · "],
    blurb: "Opens his domain and confiscates your technique and awakening, then swings the Executioner's Sword: a smash from any height.",
    look: { skin: "#e8b48f", hair: "messy", hairColor: "#1f1b24", outfit: "jacket", c1: "#24232b", c2: "#2b2a33", eyes: "#1f1b24", eyeStyle: "narrow", brows: "thick",
      mouth: "neutral", face: "none", build: "athletic", hat: "none", eyewear: "none", neck: "none", wrist: "none", hatColor: "#1f1b24", hatBand: "#e8c35a" },
  },
  hisoka: {
    name: "HISOKA", title: "The Magician", color: "#ff5fb4", arena: "heavens", scale: 1.2, level: 0.85, mult: 3.5, racket: "joker", racketReward: "joker", skill: "bungee",
    tag: "THE MAGICIAN · TRANSMUTER", sub: "Bungee Gum has the properties of both rubber and gum.", tapes: ["♠ ♥ ♣ ♦ IT'S SHOWTIME · ", "BUNGEE GUM · STRETCH AND SNAP · "],
    blurb: "Sticks Bungee Gum to the shuttle: it flies one way, then snaps back across the court. Your shoes get gummed too.",
    look: { skin: "#ffe6d2", hair: "spiky", hairColor: "#ff5a7a", outfit: "polo", c1: "#f2f0ec", c2: "#ff7fbf", eyes: "#f2a33a", eyeStyle: "narrow", brows: "raised",
      mouth: "smirk", face: "blush", build: "athletic", hat: "none", eyewear: "none", neck: "none", wrist: "none", hatColor: "#1f1b24", hatBand: "#ff5fb4" },
  },
};
// more bosses (owner's ask): villains the heroes of their series fight, from many different anime
Object.assign(BOSSES, {
  sukuna: {
    name: "SUKUNA", title: "The King of Curses", color: "#c8102e", arena: "shibuya", scale: 1.25, level: 1, mult: 5, racket: "kamutoke", racketReward: "kamutoke", skill: "shrine",
    tag: "KING OF CURSES · DOMAIN USER", sub: "Know your place, fool.", tapes: ["☠ CURSED ENERGY DETECTED · ", "DOMAIN EXPANSION · MALEVOLENT SHRINE · "],
    blurb: "Nightmare brain. Invisible slashes cut your speed and reach; his awakening opens Malevolent Shrine for the whole awakening.",
    look: { skin: "#f0c4a8", hair: "spiky", hairColor: "#ff9fb0", outfit: "gown", c1: "#f2f0ec", c2: "#2a2a30", eyes: "#d83a3f", eyeStyle: "fierce", brows: "angry",
      mouth: "grin", face: "eyeblack", build: "athletic", hat: "none", eyewear: "none", neck: "none", wrist: "none", hatColor: "#1f1b24", hatBand: "#c8102e" },
  },
  aizen: {
    name: "AIZEN", title: "The Traitor Captain", color: "#8a63e0", arena: "karakura", scale: 1.2, level: 0.85, mult: 3.5, racket: "kyoka", racketReward: "kyoka", skill: "hypnosis",
    tag: "BLEACH · SHINIGAMI CAPTAIN", sub: "Since when were you under the impression that you were seeing the real shuttle?", tapes: ["❖ ALL ACCORDING TO PLAN · ", "KYOKA SUIGETSU · COMPLETE HYPNOSIS · "],
    blurb: "Kyoka Suigetsu: his shots curve one way and vanish, so you never see where they really go.",
    look: { skin: "#f5d9c0", hair: "middle", hairColor: "#5a3a2a", outfit: "cloak", c1: "#f2f0ec", c2: "#1f1b24", eyes: "#5a3a2a", eyeStyle: "narrow", brows: "soft",
      mouth: "smirk", face: "none", build: "athletic", hat: "none", eyewear: "none", neck: "none", wrist: "none", hatColor: "#1f1b24", hatBand: "#8a63e0" },
  },
  frieza: {
    name: "FRIEZA", title: "Emperor of the Universe", color: "#c77dff", arena: "conquest", scale: 1.1, level: 1, mult: 4, racket: "comet", skill: "deathbeam", hands: "beam",
    tag: "DRAGON BALL · GALACTIC TYRANT", sub: "I'll make you regret it with every shot.", tapes: ["✦ GALACTIC EMPIRE · ", "DEATH BEAM · GOLDEN FORM · "],
    blurb: "Fires Death Beam drives that fly 45% faster. His awakening turns him golden.",
    look: { skin: "#f2f0ec", hair: "crew", hairColor: "#f2f0ec", outfit: "tank", c1: "#f2f0ec", c2: "#8a63e0", eyes: "#d83a3f", eyeStyle: "sharp", brows: "raised",
      mouth: "smirk", face: "none", build: "slim", hat: "halo", eyewear: "none", neck: "none", wrist: "none", hatColor: "#8a63e0", hatBand: "#8a63e0" },
  },
  madara: {
    name: "MADARA", title: "Ghost of the Uchiha", color: "#6a3ad8", arena: "valley", scale: 1.3, level: 0.85, mult: 3.5, racket: "gunbai", racketReward: "gunbai", skill: "susanoo",
    tag: "NARUTO · UCHIHA LEGEND", sub: "Wake up to reality.", tapes: ["◉ SHARINGAN · RINNEGAN · ", "SUSANOO · INFINITE TSUKUYOMI · "],
    blurb: "Summons a Susanoo whose giant arms reach the whole court. Make him move before it comes out.",
    look: { skin: "#f0d0b8", hair: "long", hairColor: "#1f1b24", outfit: "cloak", c1: "#8a2a2a", c2: "#1f1b24", eyes: "#d83a3f", eyeStyle: "fierce", brows: "angry",
      mouth: "neutral", face: "none", build: "strong", hat: "none", eyewear: "none", neck: "none", wrist: "bands", hatColor: "#1f1b24", hatBand: "#6a3ad8" },
  },
  dio: {
    name: "DIO", title: "The Vampire Lord", color: "#ffd23d", arena: "cairo", scale: 1.25, level: 0.85, mult: 3.5, racket: "storm", skill: "zawarudo",
    hands: "stand", stand: "dio_stand", still: ["ArmL", "ForearmL", "HandL", "ArmR", "ForearmR", "HandR"],
    tag: "JOJO · STAND USER", sub: "You thought your opponent was a bot? It was me, DIO!", tapes: ["⏱ TOKI WO TOMARE · ", "THE WORLD · ZA WARUDO · "],
    blurb: "The World stops time for you: frozen in place for over a second while his shot flies on.",
    look: { skin: "#ffe6d2", hair: "middle", hairColor: "#f4e2a1", outfit: "jacket", c1: "#f2cf3d", c2: "#3f9e6e", eyes: "#d83a3f", eyeStyle: "sharp", brows: "raised",
      mouth: "grin", face: "none", build: "strong", hat: "headband", eyewear: "none", neck: "none", wrist: "none", hatColor: "#3f9e6e", hatBand: "#3f9e6e" },
  },
  // Banana Lord (owner 2026-12-19: "add all the ideas, make him op"): peels, ripening rage, monkey minions, Bunch Shot (banana.js)
  banana: {
    name: "BANANA LORD", title: "Final Form", color: "#ffd83a", arena: "plantation", scale: 1.6, level: 1, mult: 5, racket: "bananarang", racketReward: "bananarang", skill: "bunch",
    tag: "THE FRUIT THAT ROSE", sub: "You thought this was a joke? Peel before me.", tapes: ["🍌 BANANA LORD · FINAL FORM · ", "PEEL SLIP · ROTTEN RAGE · MONKEY BUSINESS · "],
    blurb: "His shots leave peels where they land, his monkeys dive for your shots, and he gets stronger as he ripens. Win before he rots.",
    look: { skin: "#ffd83a", hair: "crew", hairColor: "#6a4a20", outfit: "tank", c1: "#ffd83a", c2: "#6a4a20", eyes: "#2a9a3a", eyeStyle: "fierce", brows: "angry",
      mouth: "grin", face: "none", build: "chubby", hat: "none", eyewear: "none", neck: "none", wrist: "none", hatColor: "#6a4a20", hatBand: "#ffd83a" },
  },
  // Kaguya (Naruto, owner 2026-12-19): replaced DIO in the roster (a player found DIO's The World duplicated The World Stand)
  kaguya: {
    name: "KAGUYA", title: "Progenitor of Chakra", color: "#c9b8ff", arena: "valley", scale: 1.3, level: 0.85, mult: 3.5, racket: "abyss", skill: "amenominaka",
    tag: "NARUTO · RABBIT GODDESS", sub: "This world is my garden.", tapes: ["◉ RINNE SHARINGAN · BYAKUGAN · ", "AMENOMINAKA · ALL-KILLING ASH BONES · "],
    blurb: "Amenominaka drops you into another dimension: crushing gravity, slow legs. Her awakening rains ash bones on your side.",
    look: { skin: "#f4ecf0", hair: "long", hairColor: "#f4f0f8", outfit: "cloak", c1: "#f4f0f8", c2: "#6a4aa8", eyes: "#e8e4f8", eyeStyle: "sharp", brows: "soft",
      mouth: "neutral", face: "none", build: "slim", hat: "none", eyewear: "none", neck: "none", wrist: "none", hatColor: "#f4f0f8", hatBand: "#c9b8ff" },
  },
  akaza: {
    name: "AKAZA", title: "Upper Rank Three", color: "#ff4a7a", arena: "train", scale: 1.1, level: 0.85, mult: 3.5, racket: "storm", skill: "compass", hands: "compass",
    tag: "DEMON SLAYER · UPPER MOON", sub: "Become a demon and rally with me forever!", tapes: ["❄ UPPER RANK THREE · ", "DESTRUCTIVE DEATH · COMPASS NEEDLE · "],
    blurb: "Compass Needle senses every shot: he gets faster, reaches further and charges in half the time.",
    look: { skin: "#f0c8c0", hair: "spiky", hairColor: "#ff7fbf", outfit: "tank", c1: "#2d4a9e", c2: "#f2f0ec", eyes: "#f2a33a", eyeStyle: "fierce", brows: "angry",
      mouth: "grin", face: "scar", build: "athletic", hat: "none", eyewear: "none", neck: "none", wrist: "bands", hatColor: "#1f1b24", hatBand: "#ff4a7a" },
  },
  whitebeard: {
    name: "WHITEBEARD", title: "The Strongest Man in the World", color: "#cfe8ff", arena: "mobydick", scale: 1.7, level: 0.85, mult: 4, racket: "murakumo", racketReward: "murakumo", skill: "quake",
    tag: "ONE PIECE · EMPEROR OF THE SEA", sub: "The One Piece is real!", tapes: ["☠ WHITEBEARD PIRATES · ", "GURA GURA NO MI · THE WORLD SHAKES · "],
    blurb: "Swings Murakumogiri like a racket and cracks the air: quakes throw you off balance. Beat him to take his bisento.",
    look: { skin: "#d8a07a", hair: "crew", hairColor: "#f2f0ec", outfit: "cloak", c1: "#f2f0ec", c2: "#2d4a9e", eyes: "#1f1b24", eyeStyle: "fierce", brows: "thick",
      mouth: "grin", face: "scar", build: "strong", hat: "bandana", eyewear: "none", neck: "none", wrist: "none", hatColor: "#1f1b24", hatBand: "#1f1b24" },
  },
  shigaraki: {
    name: "SHIGARAKI", title: "Leader of the League", color: "#9aa3ad", arena: "kamino", scale: 1.15, level: 0.85, mult: 3.5, racket: "abyss", skill: "decay", hands: "decay",
    tag: "MY HERO ACADEMIA · VILLAIN", sub: "Everything I touch turns to dust.", tapes: ["✋ LEAGUE OF VILLAINS · ", "DECAY · CATASTROPHE · "],
    blurb: "Decay crumbles your racket and footing: less reach and weaker shots while it lasts.",
    look: { skin: "#e8dcd0", hair: "messy", hairColor: "#c8d0d8", outfit: "hoodie", c1: "#1f1b24", c2: "#33263d", eyes: "#d83a3f", eyeStyle: "narrow", brows: "soft",
      mouth: "smirk", face: "scar", build: "slim", hat: "none", eyewear: "none", neck: "none", wrist: "none", hatColor: "#1f1b24", hatBand: "#9aa3ad" },
  },
  // a joke boss (owner's ask): the hardest one. Wall titans march across his half and send back anything that hits them (titans.js)
  founder: {
    name: "FOUNDING TITAN", title: "The Rumbling", color: "#e8d8b8", arena: "rumble", scale: 2.2, level: 1, mult: 10, racket: "abyss", skill: "rumbling", hands: "titan", titans: true, behind: true, court: 1.3,
    tag: "ATTACK ON TITAN · THE RUMBLING", sub: "Keep moving forward.", tapes: ["⛰ THE RUMBLING · ", "WALL TITANS · KEEP MOVING FORWARD · "],
    blurb: "A joke boss. Wall titans march across his side of the court and send back anything that hits them. Find the gaps.",
    look: { skin: "#e8dcc4", hair: "long", hairColor: "#3a2a22", outfit: "tank", c1: "#e8dcc4", c2: "#8a6a5a", eyes: "#9adfff", eyeStyle: "sharp", brows: "angry",
      mouth: "grin", face: "scar", build: "strong", hat: "none", eyewear: "none", neck: "none", wrist: "none", hatColor: "#3a2a22", hatBand: "#e8d8b8" },
  },
});
// THE ASCENDANT (owner's ask: "a boss that has every ability from all the bosses"): an original final boss for Play → Challenge.
// `omni` = every boss technique, including the Founding Titan's Rumbling (but no wall titans); it switches to another after each
// use (match.useSkill) and its cooldowns run 35% faster. `special`: not in the Bosses list, surprises or the party picker.
// arena "random": a random boss home map each fight (match.build).
BOSSES.omni = {
  name: "THE ASCENDANT", title: "Bearer of Every Technique", color: "#f4f0ff", arena: "random", scale: 1.35, level: 1, mult: 8, racket: "genesis", skill: "verdict", special: true,
  omni: ["verdict", "bungee", "shrine", "hypnosis", "deathbeam", "susanoo", "amenominaka", "compass", "quake", "decay", "rumbling"],
  tag: "FINAL CHALLENGE · EVERY TECHNIQUE", sub: "Every domain. Every curse. Every power. All at once.", tapes: ["✦ ALL TECHNIQUES ONLINE · ", "SENTENCE · CLEAVE · TIME STOP · DECAY · QUAKE · "],
  blurb: "Wields every boss technique, one after another, and awakens into any of their domains.",
  look: { skin: "#e8e4f4", hair: "long", hairColor: "#f4f0ff", outfit: "cloak", c1: "#1a1030", c2: "#f4f0ff", eyes: "#8ffcff", eyeStyle: "sharp", brows: "raised",
    mouth: "smirk", face: "none", build: "strong", hat: "halo", eyewear: "none", neck: "chain", wrist: "bands", hatColor: "#ffd23d", hatBand: "#8ffcff" },
};
export const BOSS_IDS = Object.keys(BOSSES).filter((id) => !BOSSES[id].special);
export const ARENA_POOL = ["colony", "heavens", "shibuya", "karakura", "conquest", "valley", "cairo", "train", "mobydick", "kamino"];
// bosses switched off on dev.html (relay /flags, flags.js): kept in the code, hidden from every menu and never picked as a surprise.
// Founding Titan is off unless the flag `founder` is true.
export const BOSS_OFF = new Set(["founder", "dio"]);   // DIO: replaced by Kaguya (owner 2026-12-19); still fought in the JoJo pass events
export const bossLive = (id) => !BOSS_OFF.has(id);
// easiest to hardest, from the bot-vs-boss balance runs (Play → Bosses lists them in this order)
export const BOSS_ORDER = ["frieza", "kaguya", "aizen", "hisoka", "ironclad", "higuruma", "sukuna", "akaza", "whitebeard", "madara", "shigaraki", "banana", "founder"];
// a boss technique in a PLAYER's hands is a tiny bit weaker the easier its boss is (owner's ask): easiest ×0.9 .. hardest ×1
// (durations × k, cooldown ÷ k). The bosses themselves always use the full version.
export function techK(p, skillBoss) {
  if (!skillBoss || p.boss) return 1;
  const i = BOSS_ORDER.indexOf(skillBoss);
  return i < 0 ? 1 : 0.9 + 0.1 * i / (BOSS_ORDER.length - 1);
}
export const bossDef = (id) => BOSSES[id] || BOSSES.ironclad;

// the roster entry of a boss bot (main.startMatch / online party vs boss)
export function bossPlayer(bossId = "ironclad", id = "boss") {
  const B = bossDef(bossId);
  return { id, name: B.name, team: 1, racket: B.racket, rank: 4, kind: "bot", level: B.level, boss: BOSSES[bossId] ? bossId : "ironclad", skill: B.skill || "", look: normalizeLook(B.look),
    omni: B.omni ? [...B.omni] : undefined };
}
