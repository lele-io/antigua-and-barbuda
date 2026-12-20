// Pokémon Season (owner 2026-12-19): every tunable number of the catching event lives here, nowhere else.
// Playtest page: pokemon.html (dev key on the live site). Logic: logic.js (pure, unit tested by tools/pokemon-test.mjs).
export const POKEMON_SEASON_ENABLED = true;
export const SEASON = { start: "2026-12-19T00:00:00Z", end: "2027-01-31T00:00:00Z" };

// rarity tiers: base catch odds ("1 in N") and base payout (Poké Dollars)
export const TIERS = {
  common:    { name: "Common",    odds: 6,         pay: 10,        color: "#b8c0cc" },
  rare:      { name: "Rare",      odds: 50,        pay: 120,       color: "#4aa8ff" },
  epic:      { name: "Epic",      odds: 1000,      pay: 2500,      color: "#b46aff" },
  legendary: { name: "Legendary", odds: 25000,     pay: 75000,     color: "#ffc83a" },
  mythical:  { name: "Mythical",  odds: 100000,    pay: 400000,    color: "#ff6ad5" },
  godly:     { name: "Godly",     odds: 1000000,   pay: 5000000,   color: "#ffffff" },
};
export const TIER_ORDER = ["common", "rare", "epic", "legendary", "mythical", "godly"];

// sizes: rolled at spawn by weight, shown on the nameplate
export const SIZES = [
  { id: "tiny",     name: "Tiny",     w: 15, scale: 0.5, mult: 0.75 },
  { id: "small",    name: "Small",    w: 25, scale: 0.8, mult: 0.9 },
  { id: "normal",   name: "Normal",   w: 40, scale: 1,   mult: 1 },
  { id: "large",    name: "Large",    w: 14, scale: 1.5, mult: 1.5 },
  { id: "huge",     name: "Huge",     w: 5,  scale: 2.5, mult: 3 },
  { id: "colossal", name: "Colossal", w: 1,  scale: 4,   mult: 8 },
];
// variants: rolled at spawn, at most one; stack with size
export const VARIANTS = [
  { id: "shiny", name: "Shiny", p: 1 / 100, mult: 5 },
  { id: "dark",  name: "Dark",  p: 1 / 40,  mult: 3 },
  { id: "light", name: "Light", p: 1 / 40,  mult: 3 },
];

// balls: bought in the Poké Mart (a bought tier is yours for good), luck divides the odds, range caps the throw
export const BALLS = [
  { id: "poke",   name: "Poké Ball",   cost: 0,       luck: 1,   range: 40,  c1: "#e8303a", c2: "#f4f4f4" },
  { id: "great",  name: "Great Ball",  cost: 5000,    luck: 1.5, range: 90,  c1: "#2f7bff", c2: "#e8303a" },
  { id: "ultra",  name: "Ultra Ball",  cost: 60000,   luck: 2.5, range: 180, c1: "#2a2a2a", c2: "#ffd23d" },
  { id: "master", name: "Master Ball", cost: 1500000, luck: 4,   range: 320, c1: "#8a3ad8", c2: "#ff6ad5" },
];
export const MIN_ODDS = 2;   // effective odds never better than 1 in 2

// biomes: distance bands from the throwing line (metres)
export const BIOMES = [
  { id: "meadow", name: "Route Meadow",     from: 0,   to: 40,  ground: "#7ccf5a", ground2: "#68bb48", count: 12 },
  { id: "woods",  name: "Viridian Woods",   from: 40,  to: 90,  ground: "#3f9a46", ground2: "#358a3c", count: 9 },
  { id: "crater", name: "Cinnabar Crater",  from: 90,  to: 180, ground: "#8a4a32", ground2: "#a85a36", count: 8 },
  { id: "ruins",  name: "Sky Pillar Ruins", from: 180, to: 320, ground: "#8a92a8", ground2: "#a0a8bc", count: 7 },
];
export const FIELD_HALF_W = 45;          // field width either side of the centre line (m)
// spawn weight per tier inside a biome (each species of that tier gets this, so more species = same total)
export const TIER_WEIGHT = { common: 60, rare: 26, epic: 10, legendary: 3, mythical: 1, godly: 0.08 };
export const RESPAWN_S = 4;              // a caught Pokémon is replaced after this many seconds
export const WANDER_SPEED = 1.4;         // m/s
export const HIT_RADIUS = 2.2;            // a ball landing this close counts (× size scale, at least 1.8 m)
export const LOCK_R = 6;                 // aim lock-on: the nearest Pokémon this close to the aim point (+5% of the distance) is targeted, stops walking and the ball homes in on it
export const BIG_SQUASH = 0.4;           // drawn height = real height up to 1 m, then only this much per extra metre (a 4 m Dragonair ×2 field ×2.5 Huge was a 20 m wall)
export const DRAWN_MAX = 6;              // drawn size (m, after MON_VIS × size) above this only grows 30% as fast
export const METER_SPEED = 1.3;          // power meter swing speed (was 2.4: too fast to time)
export const MON_VIS = 2;               // wild Pokémon are drawn this much bigger than real height so they read on a 320 m field           // metres × the Pokémon's size scale (at least 1 m)
export const SHAKE_S = 1.8;              // ball shake time before the result

// species: tier, stage label, biome, height (m at Normal), look (built from primitives in models.js)
//   shape: biped / quad / bird / serpent / blob / bug   c1 body, c2 belly / accent, c3 detail
const S = (id, name, tier, stage, biome, h, shape, c1, c2, c3, x = {}) => ({ id, name, tier, stage, biome, h, look: { shape, c1, c2, c3, ...x } });
export const SPECIES = [
  // Route Meadow
  S("pidgey", "Pidgey", "common", "Stage 1", "meadow", 0.5, "bird", "#b07a48", "#f2dcb0", "#2a1a10", { crest: true }),
  S("rattata", "Rattata", "common", "Stage 1", "meadow", 0.4, "quad", "#9a6ac0", "#f2e0c0", "#f4f4f4", { ears: "round", tail: "curl", teeth: true }),
  S("caterpie", "Caterpie", "common", "Stage 1", "meadow", 0.4, "bug", "#6ac03a", "#f2e070", "#e8303a", { antenna: true }),
  S("weedle", "Weedle", "common", "Stage 1", "meadow", 0.4, "bug", "#d89040", "#f4d8a0", "#c8c8c8", { stinger: true }),
  S("bulbasaur", "Bulbasaur", "common", "Stage 1", "meadow", 0.6, "quad", "#6ac0a8", "#3a8a5a", "#e8303a", { bulb: true, ears: "point" }),
  S("charmander", "Charmander", "common", "Stage 1", "meadow", 0.6, "biped", "#f08a3a", "#f8d880", "#ff5a1a", { flame: true }),
  S("squirtle", "Squirtle", "common", "Stage 1", "meadow", 0.5, "biped", "#6ac0e8", "#f2d890", "#a0642a", { shell: true, tail: "curl" }),
  S("pidgeotto", "Pidgeotto", "rare", "Stage 2", "meadow", 1.1, "bird", "#b07a48", "#f2dcb0", "#e8303a", { crest: true }),
  S("metapod", "Metapod", "rare", "Stage 2", "meadow", 0.7, "blob", "#6ac03a", "#4a9a2a", "#2a2a2a", { cocoon: true }),
  S("pikachu", "Pikachu", "rare", "Stage 2", "meadow", 0.5, "biped", "#ffd83a", "#ffd83a", "#e8303a", { ears: "long", bolt: true, cheeks: true }),
  // Viridian Woods
  S("ivysaur", "Ivysaur", "rare", "Stage 2", "woods", 1, "quad", "#6ab0a8", "#3a8a5a", "#ff7ab0", { bulb: "bud", ears: "point" }),
  S("charmeleon", "Charmeleon", "rare", "Stage 2", "woods", 1.1, "biped", "#e8503a", "#f8d880", "#ff5a1a", { flame: true, horn: true }),
  S("wartortle", "Wartortle", "rare", "Stage 2", "woods", 1, "biped", "#6a8ae8", "#f2d890", "#a0642a", { shell: true, ears: "fluffy", tail: "fluffy" }),
  S("haunter", "Haunter", "rare", "Stage 2", "woods", 1.6, "blob", "#6a4a9a", "#e8e8f8", "#ff3a6a", { ghost: true, hands: true }),
  S("dragonair", "Dragonair", "rare", "Stage 2", "woods", 4, "serpent", "#5a9af0", "#f4f4f4", "#3a6ad8", { orbs: true, wingEars: true }),
  S("snorlax", "Snorlax", "epic", "Single-stage", "woods", 2.1, "biped", "#2a6a7a", "#f2e0c0", "#f4f4f4", { fat: true, ears: "point" }),
  S("lapras", "Lapras", "epic", "Single-stage", "woods", 2.5, "serpent", "#4a9ae8", "#f2e8c8", "#7a6a8a", { shell: "spiky", neck: true, horn: true }),
  S("tauros", "Tauros", "epic", "Single-stage", "woods", 1.4, "quad", "#b07a3a", "#5a3a20", "#e8e8e8", { horns: true, tails: 3 }),
  // Cinnabar Crater
  S("charizard", "Charizard", "epic", "Stage 3", "crater", 1.7, "biped", "#f08a3a", "#f8d880", "#2a7a9a", { flame: true, wings: true, horn: true }),
  S("blastoise", "Blastoise", "epic", "Stage 3", "crater", 1.6, "biped", "#4a6ae8", "#f2d890", "#a0642a", { shell: true, cannons: true }),
  S("venusaur", "Venusaur", "epic", "Stage 3", "crater", 2, "quad", "#4a9a8a", "#3a8a5a", "#ff6a8a", { flower: true, ears: "point" }),
  S("gengar", "Gengar", "epic", "Stage 3", "crater", 1.5, "blob", "#5a3a8a", "#4a2a7a", "#ff3a3a", { spikes: true, grin: true }),
  S("dragonite", "Dragonite", "epic", "Stage 3", "crater", 2.2, "biped", "#f0a04a", "#f8e0a0", "#3a9a8a", { wings: "small", antenna: true, fat: true }),
  S("moltres", "Moltres", "legendary", "Legendary", "crater", 2, "bird", "#ffb83a", "#ff6a1a", "#ff3a1a", { fire: true, crest: "flame" }),
  S("zapdos", "Zapdos", "legendary", "Legendary", "crater", 1.6, "bird", "#ffe03a", "#2a2a2a", "#ff9a1a", { spiky: true }),
  S("articuno", "Articuno", "legendary", "Legendary", "crater", 1.7, "bird", "#8ad8ff", "#e8f8ff", "#3a6ad8", { longTail: true, crest: true }),
  // Sky Pillar Ruins
  S("mewtwo", "Mewtwo", "legendary", "Legendary", "ruins", 2, "biped", "#d8d0e8", "#a87ad8", "#6a3aa8", { tail: "thick", ears: "nub" }),
  S("lugia", "Lugia", "legendary", "Legendary", "ruins", 5.2, "bird", "#f4f4fa", "#4a6ad8", "#6a7ab8", { plates: true, longTail: true }),
  S("hooh", "Ho-Oh", "legendary", "Legendary", "ruins", 3.8, "bird", "#ff5a3a", "#ffd83a", "#3ac86a", { rainbow: true, crest: true, longTail: true }),
  S("rayquaza", "Rayquaza", "legendary", "Legendary", "ruins", 7, "serpent", "#2a9a4a", "#ffd83a", "#e8303a", { fins: true, long: true }),
  S("mew", "Mew", "mythical", "Mythical", "ruins", 0.4, "biped", "#ffb8d8", "#ffb8d8", "#4a8ae8", { tail: "long", ears: "round", float: true }),
  S("celebi", "Celebi", "mythical", "Mythical", "ruins", 0.6, "biped", "#a8e86a", "#f4f4f4", "#4ac0e8", { wings: "fairy", antenna: true, float: true }),
  S("jirachi", "Jirachi", "mythical", "Mythical", "ruins", 0.3, "biped", "#f4f4f4", "#ffe03a", "#4ac0e8", { star: true, float: true }),
  S("darkrai", "Darkrai", "mythical", "Mythical", "ruins", 1.5, "blob", "#2a2a3a", "#e8303a", "#f4f4f4", { plume: true, float: true, cape: true }),
  S("arceus", "Arceus", "godly", "Godly", "ruins", 3.2, "quad", "#f4f0e8", "#ffd23d", "#5a5a6a", { ring: true, mane: true }),
];

// Research Board: 3 tasks a day (00:00 UTC), drawn from this pool. kind: what counts
//   catch_species (n of `species`), catch_any (n), catch_size (a catch at least `size`), catch_variant (any variant), catch_tier (>= tier), throws (n), earn (n Poké Dollars)
export const RESEARCH_PER_DAY = 3;
export const RESEARCH_POOL = [
  { id: "pidgey10", kind: "catch_species", species: "pidgey", n: 10, pay: 400, text: "Catch 10 Pidgey" },
  { id: "rattata8", kind: "catch_species", species: "rattata", n: 8, pay: 350, text: "Catch 8 Rattata" },
  { id: "caterpie8", kind: "catch_species", species: "caterpie", n: 8, pay: 350, text: "Catch 8 Caterpie" },
  { id: "starter3", kind: "catch_species", species: "charmander", n: 3, pay: 500, text: "Catch 3 Charmander" },
  { id: "pika1", kind: "catch_species", species: "pikachu", n: 1, pay: 800, text: "Catch a Pikachu" },
  { id: "any25", kind: "catch_any", n: 25, pay: 600, text: "Catch 25 Pokémon" },
  { id: "any50", kind: "catch_any", n: 50, pay: 1500, text: "Catch 50 Pokémon" },
  { id: "large", kind: "catch_size", size: "large", n: 1, pay: 700, text: "Catch a Large or bigger" },
  { id: "huge", kind: "catch_size", size: "huge", n: 1, pay: 2500, text: "Catch a Huge or bigger" },
  { id: "variant", kind: "catch_variant", n: 1, pay: 1500, text: "Catch any Shiny, Dark or Light" },
  { id: "rare3", kind: "catch_tier", tier: "rare", n: 3, pay: 1200, text: "Catch 3 Rare or better" },
  { id: "throws60", kind: "throws", n: 60, pay: 500, text: "Throw 60 balls" },
  { id: "earn5k", kind: "earn", n: 5000, pay: 1000, text: "Earn 5,000 Poké Dollars" },
];

export const START_DOLLARS = 0;
export const SAVE_KEY = "rallyriot.pokemon.v1";

// ---- battles (caught Pokémon vs other players in a room, or vs a wild trainer to practise)
export const TEAM_MAX = 3;
export const TYPE_OF = {
  pidgey: "flying", rattata: "normal", caterpie: "bug", weedle: "bug", bulbasaur: "grass", charmander: "fire", squirtle: "water",
  pidgeotto: "flying", metapod: "bug", pikachu: "electric", ivysaur: "grass", charmeleon: "fire", wartortle: "water", haunter: "ghost",
  dragonair: "dragon", snorlax: "normal", lapras: "ice", tauros: "normal", charizard: "fire", blastoise: "water", venusaur: "grass",
  gengar: "ghost", dragonite: "dragon", moltres: "fire", zapdos: "electric", articuno: "ice", mewtwo: "psychic", lugia: "psychic",
  hooh: "fire", rayquaza: "dragon", mew: "psychic", celebi: "grass", jirachi: "psychic", darkrai: "ghost", arceus: "normal",
};
// attacker type -> types it hits for 2x (the reverse direction is 0.5x); normal vs ghost = 0
export const BEATS = {
  fire: ["grass", "bug", "ice"], water: ["fire"], grass: ["water"], electric: ["water", "flying"], ice: ["dragon", "flying", "grass"],
  psychic: [], ghost: ["psychic", "ghost"], dragon: ["dragon"], bug: ["psychic", "grass"], flying: ["grass", "bug"], normal: [],
};
export const TYPE_COLOR = { fire: "#ff7a3a", water: "#4a9aff", grass: "#5ac84a", electric: "#ffd23a", ice: "#8ae0ff", psychic: "#ff6ab0",
  ghost: "#8a6ad8", dragon: "#6a5aff", bug: "#a8c83a", flying: "#9ab0ff", normal: "#c8c0a8" };
// per type: a quick move and a big one
export const TYPE_MOVES = {
  fire: ["Ember", "Flamethrower"], water: ["Water Gun", "Hydro Pump"], grass: ["Vine Whip", "Solar Beam"], electric: ["Thunder Shock", "Thunderbolt"],
  ice: ["Ice Shard", "Blizzard"], psychic: ["Confusion", "Psychic"], ghost: ["Lick", "Shadow Ball"], dragon: ["Twister", "Dragon Pulse"],
  bug: ["Bug Bite", "X-Scissor"], flying: ["Gust", "Air Slash"], normal: ["Headbutt", "Hyper Beam"],
};
export const MOVE_POWER = { quick: 50, big: 90, tackle: 35 };   // tackle = goes first
export const MOVE_ACC = { quick: 1, big: 0.85, tackle: 1 };
export const STAB = 1.5;
export const BASE_STAT = { common: 40, rare: 55, epic: 70, legendary: 85, mythical: 90, godly: 100 };
export const SIZE_STAT = { tiny: 0.8, small: 0.9, normal: 1, large: 1.1, huge: 1.2, colossal: 1.35 };   // HP + attack
export const SIZE_SPEED = { tiny: 1.25, small: 1.1, normal: 1, large: 0.95, huge: 0.9, colossal: 0.85 };
export const VARIANT_STAT = 1.1;
export const BATTLE_PAY = { win: 600, loss: 100, practiceWin: 150 };

// ---- feel (art_animation_and_feel spec; timings off the Snipe For Animals notes, art-src/refs/pokemon-season/video/notes.md)
export const FEEL = {
  windup: 0.18,                 // arm pulled back before the ball leaves (anticipation)
  hitstop: 0.08,                // world freeze on the hit (50-80 ms)
  suck: 0.7,                    // the Pokémon is pulled into the ball
  drop: 0.5,                    // ball falls + bounces after snapping shut
  // per tier: shakes on a catch, seconds between shakes, slow-mo scale, darker edges, heartbeat, camera push-in, auto-continue (s, 0 = wait for click; a click always continues)
  tier: {
    common:    { shakes: 1, gap: 0.9,  slow: 1,    vig: 0,    heart: false, push: 0,    auto: 5 },
    rare:      { shakes: 2, gap: 1.0,  slow: 1,    vig: 0,    heart: false, push: 0.1,  auto: 6 },
    epic:      { shakes: 3, gap: 1.2,  slow: 1,    vig: 0.55, heart: false, push: 0.25, auto: 0 },
    legendary: { shakes: 3, gap: 1.5,  slow: 0.4,  vig: 0.75, heart: true,  push: 0.5,  auto: 0 },
    mythical:  { shakes: 3, gap: 1.6,  slow: 0.35, vig: 0.8,  heart: true,  push: 0.55, auto: 0 },
    godly:     { shakes: 3, gap: 1.8,  slow: 0.3,  vig: 0.85, heart: true,  push: 0.6,  auto: 0 },
  },
  shakeTilt: [0.28, 0.42, 0.58],   // each wobble leans further
  tagGap: 0.5,                 // size / variant tags slam in this far apart (between shakes)
  typeStep: 0.08,               // name typed: one letter per step
  lineGap: 0.5,                 // tier line, then payout, then each multiplier
  countUp: 1.1,                 // payout count-up time
  shakeT: 0.6,                  // one ball wobble
  reveal: 0.5,                  // caught: silhouette shown this long before it colours in
  freeWait: 1.6,                // broke free: "BROKE FREE!" stays this long
  twinkle: 10,                  // shiny twinkle sound: at most once per this many seconds, only within 25 m
  stompGap: 2.5,                // heavy footstep sound: at most once per this many seconds, only within 18 m (was every step: a constant thud)
  confetti: { common: 30, rare: 50, epic: 90, legendary: 160, mythical: 200, godly: 260 },
  stars: 14,                    // impact stars on the hit
  fovKick: 6,                   // degrees on the hit
  shake: { hit: 0.25, catch: 0.35, colossal: 0.6, stomp: 0.12 },   // camera shake strength (× the reduce-shake setting)
  trail: { poke: "#ffffff", great: "#4a9aff", ultra: "#ffd23d", master: "#c27aff" },
  bannerTiers: ["legendary", "mythical", "godly"],   // these catches show a banner to everyone on the page
};
// graphics: low / medium / high
export const GFX = {
  low:    { pixelRatio: 0.75, shadows: false, particles: 0.35, grass: 0,    props: 0.5, animDist: 70,  shadowSize: 1024 },
  medium: { pixelRatio: 1,    shadows: true,  particles: 0.7,  grass: 1200, props: 0.8, animDist: 120, shadowSize: 1024 },
  high:   { pixelRatio: 1.5,  shadows: true,  particles: 1,    grass: 2600, props: 1,   animDist: 220, shadowSize: 2048 },
};
