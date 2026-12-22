// Rally Riot: Pokémon Season (owner 2026-12-20). EVERY tunable number of the event lives in this file.
// Page: pokeseason.html -> entry.js -> page.js. Pure rules: logic.js (unit tested: tools/pokeseason-test.mjs, balance: tools/pokeseason-balance.mjs).
// Feel / pacing notes: art-src/refs/pokemon-season/video/feel-notes.md. Every hit is a catch (owner): the ball closes on the Pokémon
// you hit and the result is rolled from that biome's table with your ball's luck; the odds climb on screen while it shakes.

export const POKEMON_SEASON_ENABLED = false;
export const SEASON = { start: "2026-12-19T00:00:00Z", end: "2027-02-28T00:00:00Z" };
export const SAVE_KEY = "rallyriot.pkseason.v1";

// ---- rarity tiers: base odds ("1 in N" before ball luck) and base income (Poké Dollars per second, × BIOME_INCOME_K ^ biome index)
export const TIERS = {
  common:    { name: "Common",    odds: 3,       inc: 1,      color: "#c4ccd6" },
  uncommon:  { name: "Uncommon",  odds: 12,      inc: 3,      color: "#5ad66a" },
  rare:      { name: "Rare",      odds: 60,      inc: 12,     color: "#4aa8ff" },
  epic:      { name: "Epic",      odds: 500,     inc: 70,     color: "#b46aff" },
  legendary: { name: "Legendary", odds: 10000,   inc: 900,    color: "#ffc83a" },
  mythical:  { name: "Mythical",  odds: 150000,  inc: 12000,  color: "#ff6ad5" },
  godly:     { name: "Godly",     odds: 1000000, inc: 250000, color: "#ffffff" },
};
export const TIER_ORDER = ["common", "uncommon", "rare", "epic", "legendary", "mythical", "godly"];
export const MIN_ODDS = 2;              // effective odds = max(MIN_ODDS, round(baseOdds / luck))
export const BIOME_INCOME_K = 3.4;      // income × this per biome farther out

// ---- sizes: rolled on every catch (weights out of 100), scale = how big it is drawn, mult = income
export const SIZES = [
  { id: "tiny",     name: "Tiny",     w: 28,   scale: 0.6,  mult: 0.8 },
  { id: "small",    name: "Small",    w: 30,   scale: 0.8,  mult: 0.9 },
  { id: "normal",   name: "Normal",   w: 27,   scale: 1,    mult: 1 },
  { id: "large",    name: "Large",    w: 9,    scale: 1.3,  mult: 1.6 },
  { id: "huge",     name: "Huge",     w: 4,    scale: 1.65, mult: 3 },
  { id: "massive",  name: "Massive",  w: 1.5,  scale: 2,    mult: 6 },
  { id: "colossal", name: "Colossal", w: 0.4,  scale: 2.5,  mult: 15 },
  { id: "titanic",  name: "Titanic",  w: 0.1,  scale: 3.2,  mult: 50 },
];
// ---- variants: at most one per catch (one roll, bands don't overlap), stack with size
export const VARIANTS = [
  { id: "shiny",   name: "Shiny",   p: 1 / 60,    mult: 2,   color: "#ffe36a" },
  { id: "dark",    name: "Dark",    p: 1 / 90,    mult: 2.5, color: "#a46aff" },
  { id: "light",   name: "Light",   p: 1 / 90,    mult: 2.5, color: "#fff6c8" },
  { id: "golden",  name: "Golden",  p: 1 / 300,   mult: 5,   color: "#ffc83a" },
  { id: "crystal", name: "Crystal", p: 1 / 700,   mult: 8,   color: "#8ae8ff" },
  { id: "shadow",  name: "Shadow",  p: 1 / 1800,  mult: 12,  color: "#ff4a6a" },
  { id: "galaxy",  name: "Galaxy",  p: 1 / 6000,  mult: 25,  color: "#7a6aff" },
  { id: "rainbow", name: "Rainbow", p: 1 / 25000, mult: 60,  color: "#ff6ad5" },
];

// ---- range: the main stat. A biome opens when your EFFECTIVE range (range × ball range bonus) reaches its gate.
// On the field each biome is BIOME_LEN metres deep; throw distance maps range onto metres between the gates (log scale).
export const RANGE_START = 10;
export const BIOME_LEN = 42;            // metres per biome on the field
export const MIN_THROW = 20;            // you can always throw at least this far (m)
// ---- biomes, in order from the throwing line. gate = effective range needed.
export const BIOMES = [
  { id: "meadow",     name: "Route Meadow",      gate: 0,          sky: ["#5ab8ff", "#bfe8ff"], fog: "#cfeeff", ground: ["#7ccf5a", "#68bb48"], sun: "#fff2d0", mood: "sunny" },
  { id: "woods",      name: "Viridian Woods",    gate: 1800,        sky: ["#3a8a6a", "#a8e0b0"], fog: "#8ac8a0", ground: ["#3f9a46", "#358a3c"], sun: "#e8ffd8", mood: "leafy" },
  { id: "cave",       name: "Mt. Moon Cave",     gate: 12000,       sky: ["#1c1a3a", "#4a4278"], fog: "#2a2650", ground: ["#6a6478", "#5a5468"], sun: "#c8c0ff", mood: "cave" },
  { id: "beach",      name: "Seafoam Beach",     gate: 75000,      sky: ["#3ab0ff", "#c8f4ff"], fog: "#d8f6ff", ground: ["#f2dca0", "#e8cc88"], sun: "#fffae0", mood: "beach" },
  { id: "crater",     name: "Cinnabar Crater",   gate: 3.5e5,      sky: ["#ff7a3a", "#ffd0a0"], fog: "#ff9a6a", ground: ["#8a4a32", "#a85a36"], sun: "#ffc890", mood: "lava" },
  { id: "power",      name: "Power Plant",       gate: 1.6e6,     sky: ["#2a3a6a", "#8ab0e8"], fog: "#6a88c0", ground: ["#7a7a88", "#6a6a78"], sun: "#ffe86a", mood: "storm" },
  { id: "tower",      name: "Lavender Tower",    gate: 8e6,      sky: ["#2a1a4a", "#8a6ab8"], fog: "#5a4a7a", ground: ["#5a4a6a", "#4a3a5a"], sun: "#d8c0ff", mood: "ghost" },
  { id: "ice",        name: "Ice Path",          gate: 4.5e7,        sky: ["#6ab0e8", "#e8f8ff"], fog: "#e0f4ff", ground: ["#e8f4ff", "#cce4f4"], sun: "#ffffff", mood: "snow" },
  { id: "safari",     name: "Safari Zone",       gate: 2.6e8,      sky: ["#ffb85a", "#ffe8b0"], fog: "#ffe0a8", ground: ["#c8b05a", "#b09a48"], sun: "#ffe0a0", mood: "savanna" },
  { id: "ruins",      name: "Sky Pillar Ruins",  gate: 1.5e9,      sky: ["#4a6ad8", "#e8d8ff"], fog: "#d8d0f0", ground: ["#8a92a8", "#a0a8bc"], sun: "#fff0d8", mood: "sky" },
  { id: "distortion", name: "Distortion World",  gate: 9e9,        sky: ["#0a0a1a", "#3a2a5a"], fog: "#2a1a3a", ground: ["#3a3a4a", "#2a2a3a"], sun: "#ff8a5a", mood: "void" },
  { id: "ultra",      name: "Ultra Space",       gate: 6e10,      sky: ["#1a0a3a", "#ff6ad5"], fog: "#5a2a7a", ground: ["#2a1a4a", "#3a2a5a"], sun: "#ffe0ff", mood: "ultra" },
];
export const NEAR_SPAWNS = 4;           // in the first biome this many walkers stay within MIN_THROW of the line (a new player can reach them)
export const SPAWN_PER_BIOME = 9;       // wild Pokémon walking in each biome (all players see the same ones: spawns come from the clock)
export const SPAWN_SLOT_S = 25;         // a spawn lives this long, then walks off and a new one comes (shared clock slots)
export const WANDER_SPEED = 1.3;        // m/s
export const FIELD_HALF_W = 26;         // field width either side of the centre line (m)
export const HIT_RADIUS = 2.4;          // ball landing this close to a Pokémon = a hit (m, × its drawn size, min 1.8)
// Luck roll after every throw (shown before the ball flies): LUCK_DICE dice, each face multiplies that throw's luck
export const LUCK_DICE = 3;
export const DICE_FACES = [1, 1, 1, 1.2, 1.5, 2];   // product: mean ×2.1, best ×8
// Scope (hold click to aim): field of view range (deg, W / S / wheel), crosshair snap (fraction of the screen, grows with the Pokémon's drawn size)
export const SCOPE_FOV = [42, 3.5];
export const SCOPE_SNAP = 0.045;
export const LOCK_R = 6;                // aim snaps to the nearest Pokémon this close to the aim point
export const MON_VIS = 1.8;             // wild Pokémon are drawn this much bigger than real height so they read far away

// ---- balls (Poké Mart). Bought once, yours for good, NOT used up. luck divides the odds, rangeK multiplies your range.
export const BALLS = [
  { id: "poke",    name: "Poké Ball",    cost: 0,      luck: 1,   rangeK: 1,    c1: "#e8303a", c2: "#f4f4f4", trail: "#ffffff" },
  { id: "great",   name: "Great Ball",   cost: 2000,   luck: 1.5, rangeK: 1.15, c1: "#2f7bff", c2: "#e8303a", trail: "#4a9aff" },
  { id: "ultra",   name: "Ultra Ball",   cost: 90000,  luck: 2.2, rangeK: 1.35, c1: "#2a2a2a", c2: "#ffd23d", trail: "#ffd23d" },
  { id: "quick",   name: "Quick Ball",   cost: 1.5e6,  luck: 3.2, rangeK: 1.6,  c1: "#3ac8ff", c2: "#ffe03a", trail: "#3ac8ff" },
  { id: "dusk",    name: "Dusk Ball",    cost: 1e7,    luck: 4.5, rangeK: 1.9,  c1: "#2a7a3a", c2: "#ff8a2a", trail: "#6aff7a" },
  { id: "luxury",  name: "Luxury Ball",  cost: 1.6e8,  luck: 6.5, rangeK: 2.3,  c1: "#1a1a1a", c2: "#ff3a3a", trail: "#ff5a5a" },
  { id: "premier", name: "Premier Ball", cost: 2.5e9,  luck: 9,   rangeK: 2.8,  c1: "#f4f4f4", c2: "#e8303a", trail: "#fff0f0" },
  { id: "master",  name: "Master Ball",  cost: 4e10,   luck: 14,  rangeK: 3.5,  c1: "#8a3ad8", c2: "#ff6ad5", trail: "#c27aff" },
];

// ---- training targets (at your Ranch). Hold the throw button at a target: one throw every TRAIN_GAP s, each hit = gain range.
export const TRAIN_GAP = 0.5;
export const TARGETS = [
  { id: "straw",   name: "Straw Target",    cost: 0,      gain: 1,      color: "#e8c870" },
  { id: "wood",    name: "Wooden Target",   cost: 300,    gain: 3.6,      color: "#a87040" },
  { id: "stone",   name: "Stone Target",    cost: 9000,   gain: 13,     color: "#9a9aa8" },
  { id: "iron",    name: "Iron Target",     cost: 160000,  gain: 47,     color: "#7a8aa0" },
  { id: "gold",    name: "Gold Target",     cost: 2.4e6,  gain: 170,    color: "#ffc83a" },
  { id: "crystal", name: "Crystal Target",  cost: 3.5e7,  gain: 600,    color: "#8ae8ff" },
  { id: "plasma",  name: "Plasma Target",   cost: 3.2e+08,  gain: 2200,   color: "#ff6ad5" },
  { id: "cosmic",  name: "Cosmic Target",   cost: 5e+09,  gain: 8000,   color: "#7a6aff" },
  { id: "arc",     name: "Arc Target",      cost: 8e+10,   gain: 29000,  color: "#ffffff" },
  { id: "legend",  name: "Legend Target",   cost: 1.5e12,  gain: 100000, color: "#ffd23d" },
];

// ---- Ranch: caught Pokémon placed here earn; the rest wait in storage. Equip Best fills the slots with the top earners.
export const RANCH_START = 4;
export const RANCH_MAX = 30;
export const slotCost = (have) => Math.round(800 * Math.pow(2.35, have - RANCH_START));   // price of slot number have+1
export const STORAGE_MAX = 400;          // oldest weakest are released past this (with their sell value paid)
export const SELL_K = 30;                // releasing a Pokémon pays this many seconds of its income
export const OFFLINE_CAP_H = 4;          // offline earnings: at most this many hours…
export const OFFLINE_RATE = 0.5;         // …at this share of your income per second

// ---- Pokémon Eggs (Poké Mart): one per biome you've opened; hatch = a roll on that biome's table at EGG_LUCK (no ball needed)
export const EGG_LUCK = 3;
export const eggCost = (biomeIndex) => Math.round(1500 * Math.pow(4.6, biomeIndex));
export const EGG_HATCH_S = 3;            // seconds the egg wobbles before it hatches

// ---- Pokédex: catching every species of a biome (any size / variant) = a permanent boost + that biome's ball trail
export const DEX_BOOST = { income: 0.1, range: 0.1 };   // +10% income and +10% training gain per completed biome page

// ---- Ranger (bounty NPC): shows up every RANGER_EVERY s for RANGER_STAY s, asks for one species (from a biome you've opened,
// optionally a minimum size); reward = RANGER_PAY_S seconds of your current income (at least RANGER_MIN) + a luck boost
export const RANGER_EVERY = 480;
export const RANGER_STAY = 300;
export const RANGER_PAY_S = 600;
export const RANGER_MIN = 500;
export const RANGER_SIZE_CHANCE = 0.35;  // chance the bounty also asks for Large or bigger

// ---- Free chest: every CHEST_S seconds, one of these (weights)
export const CHEST_S = 900;
export const CHEST = [
  { kind: "dollars", w: 50, secs: 300, min: 250, text: "Poké Dollars" },   // secs of income
  { kind: "luck",    w: 25, k: 2, secs: 300, text: "Luck ×2 for 5 min" },
  { kind: "range",   w: 25, k: 2, secs: 300, text: "Training ×2 for 5 min" },
];

// ---- Daily Research Board: 3 tasks, reset 00:00 UTC. kind: catch (n), catch_tier (n at least tier), catch_size (n at least size),
// catch_variant (n with any variant), train (n target hits), earn (n Poké Dollars), egg (n hatched). pay = seconds of income (at least min)
export const RESEARCH_PER_DAY = 3;
export const RESEARCH_POOL = [
  { id: "c25",  kind: "catch",         n: 25,  secs: 300,  min: 300,  text: "Catch 25 Pokémon" },
  { id: "c60",  kind: "catch",         n: 60,  secs: 900,  min: 900,  text: "Catch 60 Pokémon" },
  { id: "un5",  kind: "catch_tier",    tier: "uncommon", n: 5, secs: 300, min: 300, text: "Catch 5 Uncommon or better" },
  { id: "ra2",  kind: "catch_tier",    tier: "rare", n: 2, secs: 600, min: 600, text: "Catch 2 Rare or better" },
  { id: "ep1",  kind: "catch_tier",    tier: "epic", n: 1, secs: 1800, min: 2500, text: "Catch an Epic or better" },
  { id: "lg3",  kind: "catch_size",    size: "large", n: 3, secs: 400, min: 400, text: "Catch 3 Large or bigger" },
  { id: "hg1",  kind: "catch_size",    size: "huge", n: 1, secs: 600, min: 600, text: "Catch a Huge or bigger" },
  { id: "va1",  kind: "catch_variant", n: 1,   secs: 600,  min: 600,  text: "Catch any variant (Shiny, Dark…)" },
  { id: "tr300",kind: "train",         n: 300, secs: 300,  min: 300,  text: "Hit 300 training targets" },
  { id: "tr900",kind: "train",         n: 900, secs: 700,  min: 700,  text: "Hit 900 training targets" },
  { id: "eg2",  kind: "egg",           n: 2,   secs: 400,  min: 400,  text: "Hatch 2 Pokémon Eggs" },
  { id: "earn", kind: "earn",          n: 0,   secs: 400,  min: 400,  text: "Earn 30 minutes of income", earnSecs: 1800 },
];

// ---- big number format: K M B T Qa Qi
export const NUM_UNITS = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx"];

// ---- species. tier sets the odds and income; odds can be overridden per species. h = height (m, drawn smaller past 1 m).
// look (shape + colours + parts) is drawn by src/pokemon/models.js: biped / quad / bird / serpent / blob / bug.
const S = (id, name, tier, biome, h, shape, c1, c2, c3, x = {}) => ({ id, name, tier, biome, h, look: { shape, c1, c2, c3, ...x } });
export const SPECIES = [
  // Route Meadow
  S("pidgey", "Pidgey", "common", "meadow", 0.5, "bird", "#b07a48", "#f2dcb0", "#2a1a10", { crest: true }),
  S("rattata", "Rattata", "common", "meadow", 0.4, "quad", "#9a6ac0", "#f2e0c0", "#f4f4f4", { ears: "round", tail: "curl", teeth: true }),
  S("spearow", "Spearow", "common", "meadow", 0.4, "bird", "#a8643a", "#f2d0a0", "#e8303a", { crest: true }),
  S("caterpie", "Caterpie", "uncommon", "meadow", 0.4, "bug", "#6ac03a", "#f2e070", "#e8303a", { antenna: true }),
  S("bulbasaur", "Bulbasaur", "uncommon", "meadow", 0.6, "quad", "#6ac0a8", "#3a8a5a", "#e8303a", { bulb: true, ears: "point" }),
  S("charmander", "Charmander", "uncommon", "meadow", 0.6, "biped", "#f08a3a", "#f8d880", "#ff5a1a", { flame: true }),
  S("squirtle", "Squirtle", "uncommon", "meadow", 0.5, "biped", "#6ac0e8", "#f2d890", "#a0642a", { shell: true, tail: "curl" }),
  S("pikachu", "Pikachu", "rare", "meadow", 0.5, "biped", "#ffd83a", "#ffd83a", "#e8303a", { ears: "long", bolt: true, cheeks: true }),
  S("eevee", "Eevee", "rare", "meadow", 0.4, "quad", "#b07a48", "#f2e0b8", "#5a3a20", { ears: "long", tail: "fluffy", mane: true }),
  S("snorlax", "Snorlax", "epic", "meadow", 2.1, "biped", "#2a6a7a", "#f2e0c0", "#f4f4f4", { fat: true, ears: "point" }),
  // Viridian Woods
  S("weedle", "Weedle", "common", "woods", 0.4, "bug", "#d89040", "#f4d8a0", "#c8c8c8", { stinger: true }),
  S("oddish", "Oddish", "common", "woods", 0.5, "blob", "#4a6ad8", "#3ac04a", "#e8303a", { bulb: "bud" }),
  S("paras", "Paras", "common", "woods", 0.3, "bug", "#f08a3a", "#e8303a", "#f2d890", { bulb: true }),
  S("metapod", "Metapod", "uncommon", "woods", 0.7, "blob", "#6ac03a", "#4a9a2a", "#2a2a2a", { cocoon: true }),
  S("ivysaur", "Ivysaur", "uncommon", "woods", 1, "quad", "#6ab0a8", "#3a8a5a", "#ff7ab0", { bulb: "bud", ears: "point" }),
  S("pidgeotto", "Pidgeotto", "uncommon", "woods", 1.1, "bird", "#b07a48", "#f2dcb0", "#e8303a", { crest: true }),
  S("butterfree", "Butterfree", "rare", "woods", 1.1, "bird", "#6a5ab8", "#f4f4f4", "#3ac8e8", { wings: "fairy", antenna: true }),
  S("scyther", "Scyther", "rare", "woods", 1.5, "biped", "#6ac84a", "#f2e8a0", "#e8e8f0", { wings: "small", spiky: true }),
  S("heracross", "Heracross", "epic", "woods", 1.5, "biped", "#3a5ad8", "#2a3a8a", "#f2d890", { horn: true, wings: "small" }),
  // Mt. Moon Cave
  S("zubat", "Zubat", "common", "cave", 0.8, "bird", "#4a8ae8", "#a86ad8", "#f4f4f4", { ears: "point" }),
  S("geodude", "Geodude", "common", "cave", 0.4, "blob", "#8a8a7a", "#6a6a5a", "#3a3a3a", { hands: true }),
  S("clefairy", "Clefairy", "common", "cave", 0.6, "biped", "#ffb8c8", "#ff8aa8", "#5a3a3a", { ears: "point", wings: "fairy" }),
  S("sandshrew", "Sandshrew", "uncommon", "cave", 0.6, "quad", "#f2d06a", "#f4f0d8", "#8a6a3a", { ears: "point", spikes: true }),
  S("onix", "Onix", "uncommon", "cave", 8.8, "serpent", "#8a8a98", "#6a6a78", "#3a3a3a", { horn: true, long: true }),
  S("golbat", "Golbat", "uncommon", "cave", 1.6, "bird", "#4a8ae8", "#a86ad8", "#e8303a", { ears: "point", grin: true }),
  S("clefable", "Clefable", "rare", "cave", 1.3, "biped", "#ffb8c8", "#ff8aa8", "#5a3a3a", { ears: "point", wings: "fairy", fat: true }),
  S("graveler", "Graveler", "rare", "cave", 1, "blob", "#8a8a7a", "#6a6a5a", "#3a3a3a", { hands: true, spiky: true }),
  S("aerodactyl", "Aerodactyl", "epic", "cave", 1.8, "bird", "#b0a8c8", "#8a80a8", "#6a3a8a", { spiky: true, teeth: true, longTail: true }),
  // Seafoam Beach
  S("magikarp", "Magikarp", "common", "beach", 0.9, "blob", "#f06a3a", "#f2d8a0", "#f4f4f4", { fins: true }),
  S("krabby", "Krabby", "common", "beach", 0.4, "bug", "#e8503a", "#f2d0a0", "#f4f4f4", { hands: true }),
  S("psyduck", "Psyduck", "common", "beach", 0.8, "biped", "#ffd83a", "#f2e0a0", "#3a3a3a", { crest: true }),
  S("staryu", "Staryu", "uncommon", "beach", 0.8, "blob", "#c8964a", "#ffd83a", "#e8303a", { star: true }),
  S("slowpoke", "Slowpoke", "uncommon", "beach", 1.2, "quad", "#ff9ab8", "#f2e0c0", "#f4f4f4", { ears: "round", tail: "thick" }),
  S("wartortle", "Wartortle", "uncommon", "beach", 1, "biped", "#6a8ae8", "#f2d890", "#a0642a", { shell: true, ears: "fluffy", tail: "fluffy" }),
  S("starmie", "Starmie", "rare", "beach", 1.1, "blob", "#8a5ab8", "#ffd83a", "#e8303a", { star: true, ring: true }),
  S("blastoise", "Blastoise", "rare", "beach", 1.6, "biped", "#4a6ae8", "#f2d890", "#a0642a", { shell: true, cannons: true }),
  S("gyarados", "Gyarados", "epic", "beach", 6.5, "serpent", "#3a7ae8", "#f2e8a0", "#f4f4f4", { fins: true, teeth: true, long: true }),
  S("lapras", "Lapras", "epic", "beach", 2.5, "serpent", "#4a9ae8", "#f2e8c8", "#7a6a8a", { shell: "spiky", neck: true, horn: true }),
  // Cinnabar Crater
  S("vulpix", "Vulpix", "common", "crater", 0.6, "quad", "#d8643a", "#f2c890", "#8a3a1a", { ears: "point", tails: 6 }),
  S("growlithe", "Growlithe", "common", "crater", 0.7, "quad", "#f08a3a", "#f2e0b0", "#2a2a2a", { ears: "point", mane: true, tail: "fluffy" }),
  S("ponyta", "Ponyta", "common", "crater", 1, "quad", "#f2e0b0", "#ffb83a", "#ff5a1a", { fire: true, mane: true }),
  S("charmeleon", "Charmeleon", "uncommon", "crater", 1.1, "biped", "#e8503a", "#f8d880", "#ff5a1a", { flame: true, horn: true }),
  S("magmar", "Magmar", "uncommon", "crater", 1.3, "biped", "#ffb83a", "#e8503a", "#2a2a2a", { flame: true, fat: true }),
  S("rapidash", "Rapidash", "uncommon", "crater", 1.7, "quad", "#f2e0b0", "#ffb83a", "#ff5a1a", { fire: true, mane: true, horn: true }),
  S("ninetales", "Ninetales", "rare", "crater", 1.1, "quad", "#f2e0a0", "#fff4d0", "#e8503a", { ears: "point", tails: 9 }),
  S("arcanine", "Arcanine", "rare", "crater", 1.9, "quad", "#f08a3a", "#f2e0b0", "#2a2a2a", { ears: "point", mane: true, tail: "fluffy" }),
  S("charizard", "Charizard", "epic", "crater", 1.7, "biped", "#f08a3a", "#f8d880", "#2a7a9a", { flame: true, wings: true, horn: true }),
  S("moltres", "Moltres", "legendary", "crater", 2, "bird", "#ffb83a", "#ff6a1a", "#ff3a1a", { fire: true, crest: "flame" }),
  // Power Plant
  S("voltorb", "Voltorb", "common", "power", 0.5, "blob", "#e8303a", "#f4f4f4", "#2a2a2a", { grin: true }),
  S("magnemite", "Magnemite", "common", "power", 0.3, "blob", "#a8b0c0", "#e8303a", "#3a6ad8", { hands: true, float: true }),
  S("pichu", "Pichu", "common", "power", 0.3, "biped", "#ffe86a", "#ffe86a", "#2a2a2a", { ears: "long", cheeks: true }),
  S("electabuzz", "Electabuzz", "uncommon", "power", 1.1, "biped", "#ffd83a", "#2a2a2a", "#f4f4f4", { bolt: true, antenna: true }),
  S("raichu", "Raichu", "uncommon", "power", 0.8, "biped", "#f0a03a", "#f2e0a0", "#ffd83a", { ears: "long", bolt: true, cheeks: true }),
  S("magneton", "Magneton", "uncommon", "power", 1, "blob", "#a8b0c0", "#e8303a", "#3a6ad8", { hands: true, float: true, spikes: true }),
  S("jolteon", "Jolteon", "rare", "power", 0.8, "quad", "#ffd83a", "#f4f4f4", "#2a2a2a", { ears: "long", spiky: true }),
  S("ampharos", "Ampharos", "rare", "power", 1.4, "biped", "#ffd83a", "#f4f4f4", "#e8303a", { tail: "thick", ears: "point" }),
  S("electivire", "Electivire", "epic", "power", 1.8, "biped", "#ffd83a", "#2a2a2a", "#e8303a", { bolt: true, antenna: true, fat: true }),
  S("zapdos", "Zapdos", "legendary", "power", 1.6, "bird", "#ffe03a", "#2a2a2a", "#ff9a1a", { spiky: true }),
  // Lavender Tower
  S("gastly", "Gastly", "common", "tower", 1.3, "blob", "#2a1a3a", "#a86ad8", "#f4f4f4", { ghost: true, float: true, grin: true }),
  S("cubone", "Cubone", "common", "tower", 0.4, "biped", "#a8845a", "#f2e0c0", "#f4f4f4", { horn: true }),
  S("misdreavus", "Misdreavus", "common", "tower", 0.7, "blob", "#4a6a8a", "#a8306a", "#ffd83a", { ghost: true, float: true }),
  S("haunter", "Haunter", "uncommon", "tower", 1.6, "blob", "#6a4a9a", "#e8e8f8", "#ff3a6a", { ghost: true, hands: true }),
  S("marowak", "Marowak", "uncommon", "tower", 1, "biped", "#a8845a", "#f2e0c0", "#f4f4f4", { horn: true, fat: true }),
  S("duskull", "Duskull", "uncommon", "tower", 0.8, "blob", "#3a3a3a", "#f4f4f4", "#e8303a", { ghost: true, float: true }),
  S("gengar", "Gengar", "rare", "tower", 1.5, "blob", "#5a3a8a", "#4a2a7a", "#ff3a3a", { spikes: true, grin: true }),
  S("mimikyu", "Mimikyu", "rare", "tower", 0.2, "blob", "#f2d84a", "#2a2a2a", "#8a5a3a", { ears: "long", ghost: true }),
  S("chandelure", "Chandelure", "epic", "tower", 1, "blob", "#2a2a3a", "#a86ad8", "#6a3aff", { flame: true, float: true, hands: true }),
  S("darkrai", "Darkrai", "legendary", "tower", 1.5, "blob", "#2a2a3a", "#e8303a", "#f4f4f4", { plume: true, float: true, cape: true }),
  // Ice Path
  S("swinub", "Swinub", "common", "ice", 0.4, "quad", "#a8784a", "#5a3a20", "#ff9ab8", { mane: true }),
  S("snorunt", "Snorunt", "common", "ice", 0.7, "blob", "#f2d84a", "#2a2a2a", "#f4f4f4", { spikes: true }),
  S("seel", "Seel", "common", "ice", 1.1, "serpent", "#e8f0f8", "#c8d8e8", "#e8303a", { horn: true, fins: true }),
  S("sneasel", "Sneasel", "uncommon", "ice", 0.9, "biped", "#2a3a5a", "#e8303a", "#f2d84a", { ears: "point", spiky: true }),
  S("jynx", "Jynx", "uncommon", "ice", 1.4, "biped", "#e8303a", "#5a3aa8", "#ffd83a", { mane: true }),
  S("dewgong", "Dewgong", "uncommon", "ice", 1.7, "serpent", "#f4f8ff", "#d8e8f8", "#3a6ad8", { horn: true, fins: true }),
  S("glalie", "Glalie", "rare", "ice", 1.5, "blob", "#c8e8f8", "#2a2a2a", "#3a6ad8", { horns: true, grin: true }),
  S("weavile", "Weavile", "rare", "ice", 1.1, "biped", "#2a3a5a", "#e8303a", "#f2d84a", { ears: "point", spiky: true, crest: true }),
  S("mamoswine", "Mamoswine", "epic", "ice", 2.5, "quad", "#7a5030", "#5a3a20", "#f4f4f4", { mane: true, horns: true, fat: true }),
  S("articuno", "Articuno", "legendary", "ice", 1.7, "bird", "#8ad8ff", "#e8f8ff", "#3a6ad8", { longTail: true, crest: true }),
  // Safari Zone
  S("nidoran", "Nidoran", "common", "safari", 0.5, "quad", "#a8a0e8", "#f4f4f4", "#e8303a", { ears: "point", spikes: true }),
  S("exeggcute", "Exeggcute", "common", "safari", 0.4, "blob", "#ffd8c8", "#f2c0a0", "#5a3a3a", { cocoon: true }),
  S("rhyhorn", "Rhyhorn", "common", "safari", 1, "quad", "#a8a8b8", "#8a8a98", "#f4f4f4", { horn: true, spiky: true }),
  S("kangaskhan", "Kangaskhan", "uncommon", "safari", 2.2, "biped", "#a8845a", "#f2e0a0", "#5a3a20", { fat: true, ears: "round" }),
  S("tauros", "Tauros", "uncommon", "safari", 1.4, "quad", "#b07a3a", "#5a3a20", "#e8e8e8", { horns: true, tails: 3 }),
  S("rhydon", "Rhydon", "uncommon", "safari", 1.9, "biped", "#a8a8b8", "#f2e0d0", "#f4f4f4", { horn: true, fat: true }),
  S("chansey", "Chansey", "rare", "safari", 1.1, "blob", "#ffb8c8", "#f4f4f4", "#e8303a", { ears: "point" }),
  S("dragonair", "Dragonair", "rare", "safari", 4, "serpent", "#5a9af0", "#f4f4f4", "#3a6ad8", { orbs: true, wingEars: true }),
  S("dragonite", "Dragonite", "epic", "safari", 2.2, "biped", "#f0a04a", "#f8e0a0", "#3a9a8a", { wings: "small", antenna: true, fat: true }),
  S("suicune", "Suicune", "legendary", "safari", 2, "quad", "#5ab8e8", "#f4f4f4", "#a86ad8", { mane: true, crest: true, tails: 2 }),
  S("mew", "Mew", "mythical", "safari", 0.4, "biped", "#ffb8d8", "#ffb8d8", "#4a8ae8", { tail: "long", ears: "round", float: true }),
  // Sky Pillar Ruins
  S("swablu", "Swablu", "common", "ruins", 0.4, "bird", "#6ac8ff", "#f4f4f4", "#ffd83a", { wings: "fluffy" }),
  S("bagon", "Bagon", "common", "ruins", 0.6, "biped", "#5a8ad8", "#f2e0a0", "#a8a8b8", { horn: true }),
  S("beldum", "Beldum", "common", "ruins", 0.6, "blob", "#5a7ab8", "#a8b0c0", "#e8303a", { float: true, hands: true }),
  S("altaria", "Altaria", "uncommon", "ruins", 1.1, "bird", "#6ac8ff", "#f4f4f4", "#ffd83a", { wings: "fluffy", longTail: true }),
  S("shelgon", "Shelgon", "uncommon", "ruins", 1.1, "blob", "#e8e8f0", "#5a8ad8", "#2a2a2a", { cocoon: true }),
  S("metang", "Metang", "uncommon", "ruins", 1.2, "blob", "#5a7ab8", "#a8b0c0", "#e8303a", { float: true, hands: true, spikes: true }),
  S("salamence", "Salamence", "rare", "ruins", 1.5, "quad", "#3a6ad8", "#e8303a", "#a8a8b8", { wings: true, horns: true }),
  S("metagross", "Metagross", "rare", "ruins", 1.6, "quad", "#5a7ab8", "#a8b0c0", "#e8303a", { fat: true, spiky: true }),
  S("tyranitar", "Tyranitar", "epic", "ruins", 2, "biped", "#6a9a5a", "#3a5ab8", "#f4f4f4", { spiky: true, fat: true, horn: true }),
  S("rayquaza", "Rayquaza", "legendary", "ruins", 7, "serpent", "#2a9a4a", "#ffd83a", "#e8303a", { fins: true, long: true }),
  S("lugia", "Lugia", "legendary", "ruins", 5.2, "bird", "#f4f4fa", "#4a6ad8", "#6a7ab8", { plates: true, longTail: true }),
  S("jirachi", "Jirachi", "mythical", "ruins", 0.3, "biped", "#f4f4f4", "#ffe03a", "#4ac0e8", { star: true, float: true }),
  // Distortion World
  S("bronzor", "Bronzor", "common", "distortion", 0.5, "blob", "#3a7a8a", "#2a5a6a", "#ffd83a", { float: true, ring: true }),
  S("unown", "Unown", "common", "distortion", 0.5, "blob", "#2a2a2a", "#f4f4f4", "#2a2a2a", { float: true }),
  S("sableye", "Sableye", "common", "distortion", 0.5, "biped", "#5a4a8a", "#8ae8ff", "#e8303a", { ears: "point", grin: true }),
  S("gible", "Gible", "uncommon", "distortion", 0.7, "biped", "#5a6aa8", "#e8303a", "#f2d84a", { fins: true, teeth: true }),
  S("gabite", "Gabite", "uncommon", "distortion", 1.4, "biped", "#5a6aa8", "#e8303a", "#f2d84a", { fins: true, teeth: true, spiky: true }),
  S("spiritomb", "Spiritomb", "uncommon", "distortion", 1, "blob", "#5a3a8a", "#3ac84a", "#a8845a", { ghost: true, float: true, grin: true }),
  S("garchomp", "Garchomp", "rare", "distortion", 1.9, "biped", "#4a5a98", "#e8303a", "#f2d84a", { fins: true, teeth: true, wings: "small" }),
  S("mewtwo", "Mewtwo", "epic", "distortion", 2, "biped", "#d8d0e8", "#a87ad8", "#6a3aa8", { tail: "thick", ears: "nub" }),
  S("dialga", "Dialga", "legendary", "distortion", 5.4, "quad", "#3a5ab8", "#a8c0e8", "#8ae8ff", { plates: true, horns: true, fat: true }),
  S("palkia", "Palkia", "legendary", "distortion", 4.2, "biped", "#e8d8f0", "#ff9ab8", "#a86ad8", { wings: "small", plates: true }),
  S("giratina", "Giratina", "legendary", "distortion", 4.5, "quad", "#5a5a6a", "#ffd83a", "#e8303a", { wings: true, plates: true }),
  S("celebi", "Celebi", "mythical", "distortion", 0.6, "biped", "#a8e86a", "#f4f4f4", "#4ac0e8", { wings: "fairy", antenna: true, float: true }),
  // Ultra Space
  S("cosmog", "Cosmog", "common", "ultra", 0.2, "blob", "#2a3a8a", "#6ac8ff", "#ffd83a", { float: true, ears: "round" }),
  S("minior", "Minior", "common", "ultra", 0.3, "blob", "#8a5a3a", "#ff6ad5", "#6ac8ff", { star: true, float: true }),
  S("poipole", "Poipole", "common", "ultra", 0.6, "biped", "#a86ad8", "#f4f4f4", "#ff6ad5", { antenna: true, float: true }),
  S("nihilego", "Nihilego", "uncommon", "ultra", 1.2, "blob", "#e8f4ff", "#ffd8f8", "#ffd83a", { ghost: true, float: true, cape: true }),
  S("buzzwole", "Buzzwole", "uncommon", "ultra", 2.4, "biped", "#e8503a", "#2a2a2a", "#f4f4f4", { fat: true, wings: "small" }),
  S("pheromosa", "Pheromosa", "uncommon", "ultra", 1.8, "biped", "#f4f4f4", "#ffd8a8", "#4ac0e8", { antenna: true }),
  S("kartana", "Kartana", "rare", "ultra", 0.3, "biped", "#f4f4f4", "#e8303a", "#2a2a2a", { spiky: true, float: true }),
  S("naganadel", "Naganadel", "rare", "ultra", 3.6, "bird", "#6a3aa8", "#ff6ad5", "#f4f4f4", { spiky: true, longTail: true }),
  S("necrozma", "Necrozma", "epic", "ultra", 2.4, "biped", "#2a2a3a", "#ff6ad5", "#6ac8ff", { spiky: true, plates: true }),
  S("solgaleo", "Solgaleo", "legendary", "ultra", 3.4, "quad", "#f4f4f4", "#ff9a3a", "#ffd83a", { mane: true, ring: true }),
  S("lunala", "Lunala", "legendary", "ultra", 4, "bird", "#2a2a5a", "#a86ad8", "#ffd83a", { wings: true, ring: true }),
  S("hooh", "Ho-Oh", "mythical", "ultra", 3.8, "bird", "#ff5a3a", "#ffd83a", "#3ac86a", { rainbow: true, crest: true, longTail: true }),
  S("arceus", "Arceus", "godly", "ultra", 3.2, "quad", "#f4f0e8", "#ffd23d", "#5a5a6a", { ring: true, mane: true }),
];

// ---- catch sequence timings (seconds; from the feel notes: common ~7 s, legendary+ ~13 s, every reveal waits for a click)
export const FEEL = {
  windup: 0.18, hitstop: 0.07, suck: 0.6, drop: 0.45,
  // per result tier: shakes, seconds between them, slow-mo, darkened edges, heartbeat, camera push-in
  tier: {
    common:    { shakes: 1, gap: 0.8, slow: 1,    vig: 0,    heart: false, push: 0 },
    uncommon:  { shakes: 2, gap: 0.8, slow: 1,    vig: 0,    heart: false, push: 0.05 },
    rare:      { shakes: 2, gap: 1,   slow: 1,    vig: 0.3,  heart: false, push: 0.15 },
    epic:      { shakes: 3, gap: 1.1, slow: 0.8,  vig: 0.55, heart: true,  push: 0.3 },
    legendary: { shakes: 3, gap: 1.4, slow: 0.45, vig: 0.75, heart: true,  push: 0.5 },
    mythical:  { shakes: 3, gap: 1.5, slow: 0.4,  vig: 0.8,  heart: true,  push: 0.55 },
    godly:     { shakes: 3, gap: 1.8, slow: 0.3,  vig: 0.85, heart: true,  push: 0.6 },
  },
  oddsStep: 0.22,               // the "1 in N" number climbs one step this often
  tagGap: 0.45,                 // size / variant tags slam in between the shakes
  typeStep: 0.07,               // name typed one letter per step
  lineGap: 0.35,                // tier line, income, each multiplier
  skipAfter: 1.2,               // a click skips the rest of the reveal after this long (commons stay quick to farm)
  bannerTiers: ["legendary", "mythical", "godly"],   // these catches are announced to everyone on the page
};
export const GFX = {
  low:    { pixelRatio: 0.75, shadows: false, particles: 0.35, props: 0.5, animDist: 70, ink: false },
  medium: { pixelRatio: 1,    shadows: true,  particles: 0.7,  props: 0.8, animDist: 120, ink: true },
  high:   { pixelRatio: 1.5,  shadows: true,  particles: 1,    props: 1,   animDist: 220, ink: true },
};
