// Pokémon Rally Pass (owner 2026-12-20): the season after the JoJo pass. 100 tiers (not 50) = 9 regions x 11 tiers + Arceus at 100,
// ~120 Pokémon across rackets, techniques, trails, titles and shuttle skins (no Pokémon helpers, no partner slot: owner). The season
// stays 2 weeks; pass XP earned while it runs counts POKE_XP_K = 1.35x (pass.js goldXp). Plain data: index.js installs it at POKE_START.
// Ids are save keys (never rename). Named Pokémon are fine (private game for a few friends, owner).
export const POKE_START = new Date(2026, 11, 21, 0, 0, 0);   // Monday 2026-12-21 00:00 local = Rally Pass season S1487 (to Jan 3)
export const POKE_TIERS = 100, POKE_XP_K = 1.35;
// dev only: localStorage "rallyriot.poke" = "1" turns it on early (npm run dev)
export const pokeForced = () => { try { return !!import.meta.env?.DEV && localStorage.getItem("rallyriot.poke") === "1"; } catch (e) { return false; } };
export const pokeLive = (now = Date.now()) => now >= POKE_START.getTime() || pokeForced();

// region i covers tiers 11i+1 .. 11i+11
export const REGIONS = [
  { id: "kanto", name: "Kanto", color: "#ff5a4a" }, { id: "johto", name: "Johto", color: "#c8a03a" }, { id: "hoenn", name: "Hoenn", color: "#3a8aff" },
  { id: "sinnoh", name: "Sinnoh", color: "#8a7aff" }, { id: "unova", name: "Unova", color: "#4a4a5a" }, { id: "kalos", name: "Kalos", color: "#3ab8ff" },
  { id: "alola", name: "Alola", color: "#ffb03a" }, { id: "galar", name: "Galar", color: "#c83a6a" }, { id: "paldea", name: "Paldea", color: "#ff7a3a" },
];
export const regionOf = (t) => (t >= 100 ? { id: "arceus", name: "Hall of Origin", color: "#ffe8a0" } : REGIONS[Math.floor((t - 1) / 11)]);

// ---------------------------------------------------------------- techniques (generic hooks: skills.js buff / team / shot / debuff)
// 9 free (epic) + 9 gold (legendary), one of each per region. pass: true = never in the Technique Scroll pool.
export const POKE_SKILLS = [
  { id: "pk_thunderbolt", name: "Thunderbolt", mon: "Pikachu", rarity: "epic", cd: 20, dur: 0, color: "#ffd23d", debuff: "paralyzed",
    text: "Pikachu's Thunderbolt hits the other team: paralyzed for 2 s (40% slower, slow dash)." },
  { id: "pk_psystrike", name: "Psystrike", mon: "Mewtwo", rarity: "legendary", cd: 24, dur: 0, color: "#c86aff", debuff: "psyched",
    text: "Mewtwo's mind crushes the other team for 3 s: 25% less reach and 30% slower charge." },
  { id: "pk_eruption", name: "Eruption", mon: "Typhlosion", rarity: "epic", cd: 22, dur: 6, color: "#ff6a2a", buff: { shot: 1.15, jump: 1.1 },
    text: "Typhlosion's flames burst out of you for 6 s: 15% harder shots and higher jumps." },
  { id: "pk_aeroblast", name: "Aeroblast", mon: "Lugia", rarity: "legendary", cd: 18, dur: 0, color: "#c8e0ff", shot: { k: 1.22, swerve: true },
    text: "Lugia's Aeroblast: your next shot is 22% faster and always swerves away from the receiver." },
  { id: "pk_blazekick", name: "Blaze Kick", mon: "Blaziken", rarity: "epic", cd: 20, dur: 6, color: "#ff4a2a", buff: { move: 1.15, jump: 1.2 },
    text: "Blaziken's legs for 6 s: 15% faster and 20% higher jumps." },
  { id: "pk_dragonascent", name: "Dragon Ascent", mon: "Rayquaza", rarity: "legendary", cd: 22, dur: 0, color: "#3aff8a", shot: { k: 1.2, smash: true },
    text: "Rayquaza dives: your next hit is a smash from any height, 20% faster." },
  { id: "pk_aurasphere", name: "Aura Sphere", mon: "Lucario", rarity: "epic", cd: 16, dur: 0, color: "#5a9aff", shot: { k: 1.15, perfect: true },
    text: "Lucario's Aura Sphere never misses: your next shot is always PERFECT and 15% faster." },
  { id: "pk_roaroftime", name: "Roar of Time", mon: "Dialga", rarity: "legendary", cd: 24, dur: 0, color: "#6aa8ff", debuff: "timeroar",
    text: "Dialga bends time on the other team for 1.2 s: 65% slower, weak jumps." },
  { id: "pk_drillrun", name: "Drill Run", mon: "Excadrill", rarity: "epic", cd: 18, dur: 5, color: "#b8a8a0", buff: { move: 1.1, dashCd: 0.5, dashSpeed: 1.2 },
    text: "Excadrill tunnels with you for 5 s: dash twice as often and 20% further, 10% faster running." },
  { id: "pk_boltstrike", name: "Fusion Bolt", mon: "Zekrom", rarity: "legendary", cd: 24, dur: 6, color: "#4ab8ff", buff: { move: 1.15, shot: 1.15 },
    text: "Zekrom's black lightning for 6 s: 15% faster and 15% harder shots." },
  { id: "pk_shuriken", name: "Water Shuriken", mon: "Greninja", rarity: "epic", cd: 16, dur: 0, color: "#3ab8ff", shot: { k: 1.12, swerve: true, ph: true },
    text: "Greninja's shuriken: your next shot is 12% faster, swerves, and vanishes mid-flight for the other team." },
  { id: "pk_geomancy", name: "Geomancy", mon: "Xerneas", rarity: "legendary", cd: 28, dur: 7, color: "#6ae0ff", team: true, buff: { shot: 1.08, move: 1.1, jump: 1.1 },
    text: "Xerneas lights up your WHOLE team for 7 s: 10% faster, higher jumps and 8% harder shots." },
  { id: "pk_shackle", name: "Spirit Shackle", mon: "Decidueye", rarity: "epic", cd: 20, dur: 0, color: "#7ad06a", debuff: "shackled",
    text: "Decidueye pins the other team's shadows for 2.5 s: 30% slower, dash locked." },
  { id: "pk_prismlaser", name: "Prismatic Laser", mon: "Necrozma", rarity: "legendary", cd: 18, dur: 0, color: "#fff27a", shot: { k: 1.28 },
    text: "Necrozma's light: your next shot flies 28% faster." },
  { id: "pk_pyroball", name: "Pyro Ball", mon: "Cinderace", rarity: "epic", cd: 16, dur: 0, color: "#ff5a2a", shot: { k: 1.2 },
    text: "Cinderace kicks a flaming ball: your next shot is 20% faster." },
  { id: "pk_behemoth", name: "Behemoth Blade", mon: "Zacian", rarity: "legendary", cd: 26, dur: 6, color: "#5ac8ff", buff: { reach: 1.3, shot: 1.1 },
    text: "Zacian's sword for 6 s: 30% more reach and 10% harder shots." },
  { id: "pk_makeitrain", name: "Make It Rain", mon: "Gholdengo", rarity: "epic", cd: 20, dur: 0, color: "#ffd23d", debuff: "coinrain",
    text: "Gholdengo buries the other team in coins for 3 s: 15% slower, 15% less reach." },
  { id: "pk_collision", name: "Collision Course", mon: "Koraidon", rarity: "legendary", cd: 24, dur: 6, color: "#ff4a3a", buff: { move: 1.25, dashCd: 0.6, shot: 1.05 },
    text: "Koraidon sprints with you for 6 s: 25% faster, dash more often, 5% harder shots." },
].map((s) => ({ ...s, arm: s.shot ? true : undefined, pass: true, poke: true }));
export const POKE_DEBUFF = {
  paralyzed: { name: "Paralyzed", color: "#ffd23d", dur: 2, fx: "40% slower, slow dash", m: { move: 0.6, dashCd: 2 } },
  psyched: { name: "Psystrike", color: "#c86aff", dur: 3, fx: "25% less reach, 30% slower charge", m: { reach: 0.75, chargeTime: 1.3 } },
  timeroar: { name: "Roar of Time", color: "#6aa8ff", dur: 1.2, fx: "65% slower, weak jump", m: { move: 0.35, jump: 0.5 } },
  shackled: { name: "Spirit Shackle", color: "#7ad06a", dur: 2.5, fx: "30% slower, dash locked", m: { move: 0.7, dashCd: 6 } },
  coinrain: { name: "Make It Rain", color: "#ffd23d", dur: 3, fx: "15% slower, 15% less reach", m: { move: 0.85, reach: 0.85 } },
};
// Bonds (owner 2026-12-21: "Pikachu racket and Thunderbolt should have some synergy"): a pass technique used with the racket of the
// same Pokémon (or its evolution line) is upgraded. dur = its buff / debuff lasts ×dur, cd = cooldown ×cd, shot = next-shot techniques
// fly ×shot faster on top, volt = Pikachu's own extra: Thunder also charges your next shot (×volt). Every client reads the user's racketId.
const BOND_PAIRS = { pk_thunderbolt: ["pk_pikachu", "Thunder"], pk_psystrike: ["pk_mewtwo", "Psystrike"], pk_aeroblast: ["pk_lugia", "Aeroblast"],
  pk_dragonascent: ["pk_rayquaza", "Dragon Ascent"], pk_roaroftime: ["pk_dialga", "Roar of Time"], pk_boltstrike: ["pk_zekrom", "Fusion Bolt"],
  pk_shuriken: ["pk_froakie", "Water Shuriken"], pk_geomancy: ["pk_xerneas", "Geomancy"], pk_shackle: ["pk_rowlet", "Spirit Shackle"],
  pk_prismlaser: ["pk_necrozma", "Prismatic Laser"], pk_pyroball: ["pk_scorbunny", "Pyro Ball"], pk_behemoth: ["pk_zacian", "Behemoth Blade"],
  pk_collision: ["pk_koraidon", "Collision Course"] };
export const POKE_BONDS = Object.fromEntries(Object.entries(BOND_PAIRS).map(([sk, [racket, nm]]) => {
  const pika = sk === "pk_thunderbolt";
  return [sk, { racket, name: pika ? "Thunder" : "Bonded " + nm, dur: pika ? 1.5 : 1.3, cd: pika ? 0.75 : 0.8, shot: pika ? 1 : 1.06, volt: pika ? 1.15 : 0 }];
}));
export const bondOf = (racketId, skillId) => { const b = POKE_BONDS[skillId]; return b && b.racket === racketId ? b : null; };
// one line for the Loadout: what the bond adds
export function bondText(skillId, skill) {
  const b = POKE_BONDS[skillId]; if (!b) return "";
  const pc = (k) => Math.round((k - 1) * 100) + "%", parts = [`cooldown ${Math.round((1 - b.cd) * 100)}% shorter`];
  if (skill?.dur || skill?.debuff) parts.push(`${skill.debuff ? "the debuff" : "it"} lasts ${pc(b.dur)} longer`);
  if (skill?.shot && b.shot > 1) parts.push(`the shot flies ${pc(b.shot)} faster`);
  if (b.volt) parts.push(`it also charges your next shot (${pc(b.volt)} faster)`);
  return parts.join(", ");
}
// awakenings (named after the Pokémon's strongest form / signature)
export const POKE_AWAKEN = {
  pk_thunderbolt: { name: "Gigantamax Pikachu", dur: 10, m: { move: 1.1 }, debuff: "paralyzed", text: "G-Max Volt Crash: the other team stays paralyzed the whole time; you move 10% faster." },
  pk_psystrike: { name: "Mega Mewtwo Y", dur: 12, m: { shot: 1.1, reach: 1.1 }, debuff: "psyched", text: "The other team stays psyched the whole time; +10% reach, 10% harder shots." },
  pk_eruption: { name: "Max Flare", dur: 10, m: { reach: 1.1 }, text: "Eruption the whole time, and 10% more reach." },
  pk_aeroblast: { name: "Shadow Lugia", dur: 12, m: { move: 1.1, shot: 1.08 }, text: "Every shot is an Aeroblast; 10% faster, 8% harder shots." },
  pk_blazekick: { name: "Mega Blaziken", dur: 10, m: { shot: 1.08 }, text: "Speed Boost: Blaze Kick the whole time and 8% harder shots." },
  pk_dragonascent: { name: "Mega Rayquaza", dur: 12, m: { reach: 1.15, shot: 1.08 }, text: "Every hit is a Dragon Ascent; +15% reach, 8% harder shots." },
  pk_aurasphere: { name: "Mega Lucario", dur: 10, m: { move: 1.1 }, text: "Every shot is an Aura Sphere, and you move 10% faster." },
  pk_roaroftime: { name: "Primal Dialga", dur: 12, m: { reach: 1.1, shot: 1.1 }, text: "Time stops for them again every 3 s; +10% reach, 10% harder shots." },
  pk_drillrun: { name: "Mega Excadrill", dur: 10, m: { reach: 1.1 }, text: "Drill Run the whole time, and 10% more reach." },
  pk_boltstrike: { name: "Black Kyurem", dur: 12, m: { reach: 1.15 }, text: "Zekrom's lightning the whole time, with 15% more reach." },
  pk_shuriken: { name: "Ash-Greninja", dur: 10, m: { move: 1.1, reach: 1.05 }, text: "Bond Phenomenon: every shot is a Water Shuriken; faster, more reach." },
  pk_geomancy: { name: "Xerneas Active Mode", dur: 12, m: { shot: 1.06, reach: 1.06 }, text: "Your team keeps Geomancy the whole time; you get 6% more power and reach on top." },
  pk_shackle: { name: "Z-Move: Sinister Arrow Raid", dur: 10, m: { shot: 1.08 }, debuff: "shackled", text: "The other team stays shackled the whole time; 8% harder shots." },
  pk_prismlaser: { name: "Ultra Necrozma", dur: 12, m: { move: 1.1, reach: 1.1 }, text: "Every shot is a Prismatic Laser; 10% faster, 10% more reach." },
  pk_pyroball: { name: "Gigantamax Cinderace", dur: 10, m: { move: 1.08 }, text: "G-Max Fireball: every shot is a Pyro Ball, and you move 8% faster." },
  pk_behemoth: { name: "Crowned Zacian", dur: 12, m: { move: 1.1 }, text: "Crowned Sword: Behemoth Blade the whole time, and 10% faster." },
  pk_makeitrain: { name: "Gholdengo's Fortune", dur: 10, m: { reach: 1.1 }, debuff: "coinrain", text: "The coins never stop: the other team stays buried the whole time; +10% reach." },
  pk_collision: { name: "Koraidon Sprinting Build", dur: 12, m: { reach: 1.1 }, text: "Collision Course the whole time, and 10% more reach." },
};
// awakening domain theme (domain.js THEME) and cutscene choreography (liberation.js) per technique
export const POKE_DOMAIN = { pk_thunderbolt: "storm", pk_psystrike: "void", pk_eruption: "fire", pk_aeroblast: "ocean", pk_blazekick: "fire", pk_dragonascent: "space",
  pk_aurasphere: "court", pk_roaroftime: "timestop", pk_drillrun: "ruins", pk_boltstrike: "storm", pk_shuriken: "ocean", pk_geomancy: "forest", pk_shackle: "thriller",
  pk_prismlaser: "space", pk_pyroball: "fire", pk_behemoth: "moon", pk_makeitrain: "court", pk_collision: "rage" };
// own domains (owner 2026-12-20): theme "pkd_<name>" = sky / floor / particles + the scatter of an existing set + a Blender centrepiece
// (blender/poke_domains.py → domain_poke.glb node "pkd_<name>", placed behind the owner by poke/index.js). [base sky theme, scatter set, sky overrides]
export const POKE_DOM = {
  pk_thunderbolt: ["storm", "storm", { bot: "#8a7a10", floor2: "#ffe94d" }], pk_psystrike: ["void", "abyss", { bot: "#5a1a8a", floor2: "#c86aff", pc: "#e0b0ff" }],
  pk_eruption: ["fire", "fire", {}], pk_aeroblast: ["ocean", "ocean", { top: "#0a2a4a", floor2: "#bfe6ff" }],
  pk_blazekick: ["fire", "stone", { bot: "#c83a1a", floor2: "#ffb03a" }], pk_dragonascent: ["space", "space", { bot: "#1a5a3a", floor2: "#6affb0", pc: "#c8ffe0" }],
  pk_aurasphere: ["compass", "stone", { bot: "#2a4a9a", floor2: "#8ab8ff", part: "motes", pc: "#bfe0ff" }], pk_roaroftime: ["timestop", "ruins", { top: "#0a1430", bot: "#4a6ac8", floor2: "#9ae8ff", invert: false }],
  pk_drillrun: ["stone", "stone", { bot: "#8a6a4a", floor2: "#e8c890" }], pk_boltstrike: ["storm", "blackflash", { top: "#000004", bot: "#0a2a5a", floor2: "#4ab8ff", pc: "#9ad8ff" }],
  pk_shuriken: ["ocean", "ocean", { top: "#061428", bot: "#2a6aa8", part: "bubbles" }], pk_geomancy: ["forest", "forest", { bot: "#2a6aa8", floor2: "#ff9ad8", pc: "#ffe0ff" }],
  pk_shackle: ["thriller", "forest", { top: "#06100a", bot: "#2a5a2a", floor2: "#7ad06a", part: "leaves", pc: "#a6ff8a" }], pk_prismlaser: ["loong", "space", { top: "#0a0806", floor2: "#fff27a" }],
  pk_pyroball: ["fire", "stone", { top: "#0a0a14", bot: "#ff6a2a" }], pk_behemoth: ["moon", "moon", { bot: "#1a2a5a", floor2: "#6ac8ff", pc: "#bfe0ff" }],
  pk_makeitrain: ["loong", "cartoon", { top: "#1a1204", bot: "#c8962a", floor2: "#ffd23d", part: "motes", pc: "#ffe27a" }], pk_collision: ["rage", "abyss", { bot: "#a83a1a", floor2: "#a0f0ff", pc: "#ffb08a" }],
};
export const POKE_LIB = { pk_thunderbolt: "beam", pk_psystrike: "gaze", pk_eruption: "roar", pk_aeroblast: "ascend", pk_blazekick: "dash", pk_dragonascent: "slam",
  pk_aurasphere: "beam", pk_roaroftime: "gaze", pk_drillrun: "dash", pk_boltstrike: "roar", pk_shuriken: "iaido", pk_geomancy: "joy", pk_shackle: "iaido",
  pk_prismlaser: "beam", pk_pyroball: "dash", pk_behemoth: "iaido", pk_makeitrain: "joy", pk_collision: "dash" };

// ---------------------------------------------------------------- rackets: [id, name, rarity, frame, accent, stats (movement dash jump power speed reach spin), blurb]
// per region: free starter (legendary), gold legendary Pokémon (mythical), gold shiny (mythical). Tier 100: Arceus (transcendent).
export const POKE_RACKETS = [
  ["pk_pikachu", "Pikachu Racket", "legendary", "#ffd23d", "#e8402a", [10, 9, 9, 8, 10, 8, 9], "Pika pika! The frame crackles when you charge."],
  ["pk_mewtwo", "Mewtwo Racket", "mythical", "#c8b0e0", "#8a3ab8", [9, 9, 9, 11, 10, 10, 9], "Made to be the strongest."],
  ["pk_shinycharizard", "Shiny Charizard Racket", "mythical", "#3a3a40", "#ff5a2a", [9, 10, 10, 11, 9, 9, 9], "Black scales, blue flame."],
  ["pk_totodile", "Totodile Racket", "legendary", "#4a9aff", "#e83a3a", [9, 9, 9, 10, 9, 9, 9], "It bites anything that moves, shuttles included."],
  ["pk_lugia", "Lugia Racket", "mythical", "#e8eef8", "#3a5aa8", [10, 10, 10, 9, 10, 10, 9], "The guardian of the seas."],
  ["pk_shinygyarados", "Red Gyarados Racket", "mythical", "#e8302a", "#f8e8a0", [9, 9, 9, 12, 9, 9, 9], "The one from the Lake of Rage."],
  ["pk_mudkip", "Mudkip Racket", "legendary", "#5ab0ff", "#ff9a3a", [9, 9, 10, 9, 9, 9, 9], "Its fin senses the shuttle coming."],
  ["pk_rayquaza", "Rayquaza Racket", "mythical", "#2a9a5a", "#ffd23d", [10, 10, 11, 10, 10, 9, 9], "It lives above the clouds."],
  ["pk_shinymetagross", "Shiny Metagross Racket", "mythical", "#c8ccd8", "#ffd23d", [8, 9, 8, 11, 10, 11, 9], "Four brains, silver steel."],
  ["pk_piplup", "Piplup Racket", "legendary", "#5aa8e8", "#ffd23d", [9, 10, 9, 8, 9, 9, 10], "Proud, and it never admits a missed shot."],
  ["pk_dialga", "Dialga Racket", "mythical", "#4a6ac8", "#c8d8f8", [9, 9, 9, 10, 11, 10, 9], "Time moves when it says so."],
  ["pk_shinygarchomp", "Shiny Garchomp Racket", "mythical", "#c88a3a", "#e83a3a", [11, 10, 9, 10, 10, 9, 8], "Golden land shark, Mach speed."],
  ["pk_snivy", "Snivy Racket", "legendary", "#4ab85a", "#ffd23d", [10, 9, 9, 8, 9, 9, 10], "Cool, calm, and a little smug."],
  ["pk_zekrom", "Zekrom Racket", "mythical", "#2a2a30", "#4ab8ff", [9, 9, 9, 12, 10, 9, 9], "Its tail is a generator."],
  ["pk_shinyhaxorus", "Shiny Haxorus Racket", "mythical", "#3a3a48", "#e83a3a", [9, 9, 9, 11, 10, 10, 9], "Tusks that cut steel."],
  ["pk_froakie", "Froakie Racket", "legendary", "#5ab8e8", "#f8f8f8", [10, 10, 10, 8, 9, 8, 9], "Its frubbles soften every landing."],
  ["pk_xerneas", "Xerneas Racket", "mythical", "#2a5aa8", "#ff9ad8", [9, 10, 10, 9, 10, 10, 10], "Its antlers glow with life."],
  ["pk_shinysylveon", "Shiny Sylveon Racket", "mythical", "#f8f0f8", "#5ab8ff", [10, 9, 9, 9, 10, 10, 10], "Ribbons that calm any rally."],
  ["pk_rowlet", "Rowlet Racket", "legendary", "#c8a878", "#5aa85a", [9, 9, 10, 9, 9, 9, 9], "Silent wings, sleepy eyes."],
  ["pk_necrozma", "Necrozma Racket", "mythical", "#2a2a3a", "#fff27a", [9, 9, 9, 11, 11, 9, 9], "It hungers for light."],
  ["pk_shinymimikyu", "Shiny Mimikyu Racket", "mythical", "#c8c8a8", "#2a2a2a", [10, 10, 9, 9, 9, 10, 10], "Its disguise never breaks the first time."],
  ["pk_scorbunny", "Scorbunny Racket", "legendary", "#f8f8f8", "#ff5a3a", [10, 10, 10, 9, 9, 8, 9], "It warms up before every serve."],
  ["pk_zacian", "Zacian Racket", "mythical", "#4a8ae8", "#ffd23d", [10, 10, 9, 10, 10, 11, 8], "The crowned sword."],
  ["pk_shinydragapult", "Shiny Dragapult Racket", "mythical", "#3a6a5a", "#ff5a8a", [11, 10, 10, 9, 11, 8, 9], "It launches Dreepy at Mach speed."],
  ["pk_sprigatito", "Sprigatito Racket", "legendary", "#7ad06a", "#ff9ad0", [10, 9, 10, 8, 9, 9, 10], "Smells sweet, kneads the grip."],
  ["pk_koraidon", "Koraidon Racket", "mythical", "#e83a3a", "#ffd23d", [11, 11, 10, 10, 9, 9, 8], "The paradox from the past."],
  ["pk_shinytinkaton", "Shiny Tinkaton Racket", "mythical", "#5ab8e8", "#ff9ad0", [8, 9, 9, 12, 9, 10, 9], "Its hammer is bigger than it is."],
  ["pk_arceus", "Arceus Racket", "transcendent", "#f8f4e8", "#ffd23d", [11, 11, 11, 11, 11, 11, 11], "The Original One. Every type, every plate."],
];
export const POKE_TITLES = {
  choose: ["I Choose You!", "#ffd23d"], rocket: ["Blasting Off Again", "#e8402a"], beasts: ["Legendary Beast Hunter", "#c8a03a"], rainbow: ["Ho-Oh's Rainbow", "#ff9a3a"],
  weather: ["Weather Trio", "#3a8aff"], sky: ["Rayquaza Rider", "#3aff8a"], spacetime: ["Master of Time and Space", "#8a7aff"], chomp: ["Garchomp Champion", "#4a6ac8"],
  truth: ["Truth and Ideals", "#6ac8ff"], illusion: ["Zoroark Illusionist", "#c83a5a"], mega: ["Mega Evolution", "#ff9ad8"], bond: ["Ash-Greninja Bond", "#3ab8ff"],
  zmove: ["Z-Move Master", "#ffb03a"], ultra: ["Ultra Beast Hunter", "#9a6aff"], dynamax: ["Dynamax Champion", "#ff3a8a"], gmax: ["Gigantamax", "#c83a6a"],
  tera: ["Terastal Phenomenon", "#a0f0ff"], paldea: ["Paldea Champion", "#ff7a3a"], master: ["Pokémon Master", "#ffd23d"], origin: ["Arceus' Chosen", "#ffe8a0"],
};
export const POKE_TRAILS = {
  ember: ["Ember", "#ff7a2a", "Charmander"], bubble: ["Bubble", "#5ab8ff", "Squirtle"], razorleaf: ["Razor Leaf", "#6ad04a", "Bulbasaur"], psychic: ["Psychic", "#ff6ad5", "Abra"],
  sacredfire: ["Sacred Fire", "#ff9a2a", "Ho-Oh"], aurora: ["Aurora Beam", "#8ae8ff", "Suicune"], thunderfang: ["Thunder Fang", "#ffe04a", "Raikou"], hypnosis: ["Hypnosis", "#b08aff", "Hoothoot"],
  originpulse: ["Origin Pulse", "#2a6aff", "Kyogre"], precipice: ["Precipice Blades", "#ff3a2a", "Groudon"], mistball: ["Mist Ball", "#ff8ad0", "Latias"], luster: ["Luster Purge", "#6a9aff", "Latios"],
  spacial: ["Spacial Rend", "#e8a8ff", "Palkia"], shadowforce: ["Shadow Force", "#a04ad0", "Giratina"], lunardance: ["Lunar Dance", "#ffe8a8", "Cresselia"], darkvoid: ["Dark Void", "#c03a5a", "Darkrai"],
  blueflare: ["Blue Flare", "#6ac8ff", "Reshiram"], vcreate: ["V-create", "#ff6a3a", "Victini"], hurricane: ["Hurricane", "#9affd0", "Tornadus"], fierywrath: ["Dragon Pulse", "#7a4aff", "Hydreigon"],
  oblivion: ["Oblivion Wing", "#ff2a4a", "Yveltal"], fairywind: ["Fairy Wind", "#ffb0e0", "Sylveon"], diamond: ["Diamond Storm", "#ff9ad8", "Diancie"], arrows: ["Thousand Arrows", "#3aff8a", "Zygarde"],
  sunsteel: ["Sunsteel Strike", "#ffb03a", "Solgaleo"], moongeist: ["Moongeist Beam", "#9a6aff", "Lunala"], spectral: ["Spectral Thief", "#5aff9a", "Marshadow"], scales: ["Clanging Scales", "#ffd23d", "Kommo-o"],
  eternabeam: ["Eternabeam", "#ff3a8a", "Eternatus"], behemothbash: ["Behemoth Bash", "#ff6a6a", "Zamazenta"], astral: ["Astral Barrage", "#b8a8ff", "Calyrex"], glacial: ["Glacial Lance", "#c8f0ff", "Glastrier"],
  terablast: ["Tera Blast", "#a0f0ff", "Terapagos"], electrodrift: ["Electro Drift", "#b05aff", "Miraidon"], ruination: ["Ruination", "#c8a050", "Ting-Lu"], bloodmoon: ["Blood Moon", "#ff4a3a", "Ursaluna"],
};
// shuttle skins (cosmetics.js SKINS): cork top / cork bottom / band / feathers
export const POKE_SKINS = {
  pokeball: ["Poké Ball", "#e8302a", "#f8f8f8", "#1a1a1a", "#f8f8f8"], voltorb: ["Voltorb", "#e8302a", "#f8f8f8", "#f8f8f8", "#ffe8e8"],
  greatball: ["Great Ball", "#3a7ae8", "#f8f8f8", "#1a1a1a", "#f8f8f8", "#e8302a"], unown: ["Unown", "#2a2a30", "#2a2a30", "#f8f8f8", "#c8c8d8"],
  ultraball: ["Ultra Ball", "#2a2a30", "#f8f8f8", "#ffd23d", "#f8f8f8"], jirachi: ["Jirachi", "#ffe86a", "#f8f8f8", "#5ab8ff", "#fff8d0"],
  luxuryball: ["Luxury Ball", "#2a2a30", "#2a2a30", "#e8302a", "#ffd23d"], bronzor: ["Bronzor", "#4a8a9a", "#3a6a7a", "#ffd23d", "#9ad0d8"],
  dreamball: ["Dream Ball", "#ff9ad0", "#f8f8f8", "#c86aff", "#ffd0ec"], litwick: ["Litwick", "#f8f8f8", "#f8f8f8", "#7a4aff", "#a07aff"],
  premierball: ["Premier Ball", "#f8f8f8", "#f8f8f8", "#e8302a", "#f8f8f8"], klefki: ["Klefki", "#c8c8d8", "#ff9ad0", "#ffd23d", "#e8e8f0"],
  beastball: ["Beast Ball", "#3a6ae8", "#3a6ae8", "#ffd23d", "#c8d8ff"], pyukumuku: ["Pyukumuku", "#2a2a30", "#ff9ad0", "#f8f8f8", "#ffd0e0"],
  dynaball: ["Dynamax Ball", "#e8306a", "#2a2a30", "#ff6aa0", "#ff9ac8"], alcremie: ["Alcremie", "#fff4e8", "#ffd0e0", "#ff5a7a", "#fff8f0"],
  masterball: ["Master Ball", "#8a3ab8", "#f8f8f8", "#ff6ad5", "#f0e0ff"], gimmighoul: ["Gimmighoul Coin", "#ffd23d", "#c89a2a", "#3a2a10", "#ffe8a0"],
};

// ---------------------------------------------------------------- the track: per region, tiers o+1 .. o+11 (o = 11·i)
// free: title, trail, skin, technique (epic), trail, starter racket   gold: trail, technique (legendary), skin, title, trail, legendary racket, shiny racket
const R = REGIONS.map((x) => x.id);
const SK = POKE_SKILLS.map((s) => s.id), RK = POKE_RACKETS.map((r) => r[0]), TR = Object.keys(POKE_TRAILS), TI = Object.keys(POKE_TITLES), SN = Object.keys(POKE_SKINS);
export const POKE_FREE = {}, POKE_GOLD = {};
R.forEach((_, i) => {
  const o = 11 * i;
  Object.assign(POKE_FREE, {
    [o + 2]: { title: "pk_" + TI[2 * i] }, [o + 4]: { trail: "pk_" + TR[4 * i] }, [o + 5]: { skin: "pk_" + SN[2 * i] }, [o + 7]: { skill: SK[2 * i] },
    [o + 9]: { trail: "pk_" + TR[4 * i + 1] }, [o + 11]: { racket: RK[3 * i] } });
  Object.assign(POKE_GOLD, {
    [o + 1]: { trail: "pk_" + TR[4 * i + 2] }, [o + 3]: { skill: SK[2 * i + 1] }, [o + 5]: { skin: "pk_" + SN[2 * i + 1] }, [o + 6]: { title: "pk_" + TI[2 * i + 1] },
    [o + 8]: { trail: "pk_" + TR[4 * i + 3] }, [o + 10]: { racket: RK[3 * i + 2] }, [o + 11]: { racket: RK[3 * i + 1] } });
});
POKE_FREE[100] = { title: "pk_master", lucky: 3, spins: 5 };
POKE_GOLD[100] = { racket: "pk_arceus", title: "pk_origin", lucky: 3, spins: 5, scrolls: 3 };
