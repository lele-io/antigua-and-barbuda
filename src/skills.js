// Skills (player-facing: "Techniques"): anime-style powers, one equipped at a time, used with the Skill key (default Q).
// Summoned with Technique Scrolls in their own section of the Summon Altar. Overclock is Rally Pass exclusive (never in the pool).
// Names and effects are original to Rally Riot (the genre nods at Roblox sports games' awakenings/abilities).
//   cd: cooldown (s)  dur: active time (s, 0 = instant / next shot)  arm: the effect waits for your next shot / jump
import { RARITY } from "./rackets.js";

export const SKILLS = [
  { id: "wind", name: "Second Wind", rarity: "uncommon", cd: 16, dur: 4, color: "#9dffb0", text: "Your dash recharges at once and you run 25% faster for 4 s." },
  { id: "vision", name: "Hawk Vision", rarity: "uncommon", cd: 20, dur: 8, color: "#ffe28a", text: "For 8 s you see where every enemy shot lands, swerves included." },
  { id: "blink", name: "Blink Step", rarity: "rare", cd: 9, dur: 0, color: "#a6c8ff", text: "Teleport 3.5 m the way you're moving." },
  { id: "wall", name: "Iron Wall", rarity: "rare", cd: 22, dur: 5, color: "#c9d3e0", text: "Your reach grows 50% for 5 s. Nothing gets past." },
  { id: "thunder", name: "Thunder Clap", rarity: "rare", cd: 14, dur: 0, arm: true, color: "#ffe94d", text: "Your next shot cracks off 18% faster." },
  { id: "mirage", name: "Mirage Curve", rarity: "epic", cd: 18, dur: 0, arm: true, color: "#ff9df5", text: "Your next shot always swerves away from the receiver." },
  { id: "meteor", name: "Meteor Drive", rarity: "epic", cd: 22, dur: 8, arm: true, color: "#ff7a3d", text: "Jump 50% higher and your next smash flies 25% faster, trailing fire." },
  { id: "gravity", name: "Gravity Well", rarity: "legendary", cd: 20, dur: 0, arm: true, color: "#b18cff", text: "Your next shot crawls over the net, then the ground pulls it straight down." },
  { id: "flow", name: "Flow State", rarity: "legendary", cd: 28, dur: 6, color: "#5ce1ff", text: "6 s in the zone: +35% reach, charge twice as fast, every contact is PERFECT." },
  { id: "overclock", name: "Overclock", rarity: "mythical", cd: 30, dur: 3.5, color: "#3dff8a", pass: true,
    text: "Your nervous system redlines: the whole world slows to a crawl while you move at full speed, leaving a trail of afterimages. (Online it can't slow other players: you get a big speed burst instead.)" },
];
export const SKILL = Object.fromEntries(SKILLS.map((s) => [s.id, s]));
export const SKILL_RATES = { uncommon: 52, rare: 32, epic: 12, legendary: 4 };   // Technique Scroll odds (%)

export function summonSkill() {
  let x = Math.random() * 100, rarity = "uncommon";
  for (const [r, w] of Object.entries(SKILL_RATES)) { x -= w; if (x <= 0) { rarity = r; break; } }
  const pool = SKILLS.filter((s) => s.rarity === rarity && !s.pass);
  return pool[Math.floor(Math.random() * pool.length)];
}
export const SKILL_DUPE_YEN = { uncommon: 60, rare: 150, epic: 400, legendary: 1000, mythical: 2000 };
export const skillColor = (id) => (SKILL[id] ? SKILL[id].color : "#fff");
export const skillRarityColor = (id) => (SKILL[id] ? RARITY[SKILL[id].rarity].color : "#fff");

// small emblem per skill (24px line art, currentColor)
const G = {
  wind: `<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7"/>`,
  vision: `<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2"/>`,
  blink: `<path d="M4 18l5-12M10 18l5-12"/><path d="M15 6h5l-2 4h3l-6 9 1-6h-3z" fill="currentColor" stroke="none"/>`,
  wall: `<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8 11h8M8 15h8M12 7v12"/>`,
  thunder: `<path d="M13 2L5 13h6l-2 9 9-12h-6z"/>`,
  mirage: `<path d="M5 19c0-8 4-14 14-14"/><path d="M5 19c3-1 6-4 7-8" stroke-dasharray="2 2.5"/><circle cx="19" cy="5" r="1.8" fill="currentColor"/>`,
  meteor: `<circle cx="15" cy="15" r="4"/><path d="M12 12L4 4M14.5 11L9 3M11 14.5L3 9"/>`,
  gravity: `<circle cx="12" cy="12" r="2.5"/><ellipse cx="12" cy="12" rx="9" ry="3.5"/><path d="M12 3v4M12 17v4M9 19l3 2 3-2"/>`,
  flow: `<path d="M3 12c3-6 6-6 9 0s6 6 9 0"/><path d="M3 17c3-6 6-6 9 0s6 6 9 0" opacity=".5"/><circle cx="12" cy="6" r="1.6" fill="currentColor"/>`,
  overclock: `<circle cx="12" cy="12" r="8.5"/><path d="M12 6v6l4 2.5"/><path d="M2 12h2M20 12h2M12 2v1.5" /><path d="M5 5l1.3 1.3M17.7 17.7L19 19"/>`,
};
export function skillGlyph(id, size = 24) {
  const s = document.createElement("span");
  s.className = "ico skglyph";
  s.style.cssText = `width:${size}px;height:${size}px;color:${skillColor(id)}`;
  s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${G[id] || ""}</svg>`;
  return s;
}
