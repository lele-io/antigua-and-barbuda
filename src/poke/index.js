// Turns the Pokémon Rally Pass content on: at boot if POKE_START has passed (or the dev flag), else by itself at that moment in an
// open tab. Before that none of it exists in the running game (techniques, rackets, titles, trails, shuttle skins).
import { loadPokeRackets, pokeDomainPiece } from "../assets.js";
import { kit } from "../domainprops.js";
import { POKE_START, POKE_SKILLS, POKE_AWAKEN, POKE_DEBUFF, POKE_DOMAIN, POKE_DOM, POKE_LIB, POKE_RACKETS, POKE_TITLES, POKE_TRAILS, POKE_SKINS, pokeLive } from "./data.js";
import { SKILLS, SKILL, AWAKEN, DEBUFF, DEBUFF_BY } from "../skills.js";
import { RACKETS, RACKET, FAMILY_BY_RARITY } from "../rackets.js";
import { TRAILS, TITLES, SKINS } from "../cosmetics.js";
import { DOMAIN_OF, THEME } from "../domain.js";
import { LIB_OF } from "../liberation.js";
import { installLeaderTechs } from "../gym/techs.js";
import { installElite } from "../elite/techs.js";

let on = false;
export function pokeOn() {
  if (on) return; on = true;
  Object.assign(DEBUFF, POKE_DEBUFF);
  for (const s of POKE_SKILLS) if (!SKILL[s.id]) { SKILLS.push(s); SKILL[s.id] = s; if (s.debuff) DEBUFF_BY[s.id] = s.debuff; }
  Object.assign(AWAKEN, POKE_AWAKEN); Object.assign(DOMAIN_OF, POKE_DOMAIN); Object.assign(LIB_OF, POKE_LIB);
  // own domains: sky of a base theme (+ overrides), an existing scatter set, and the Blender centrepiece behind the owner
  for (const [tech, [base, scatter, sky]] of Object.entries(POKE_DOM)) {
    const id = "pkd_" + tech.slice(3), set = kit.sets[scatter];
    THEME[id] ||= { ...THEME[base], ...sky };
    kit.sets[id] ||= (g, sx) => {
      set?.(g, sx);
      const c = pokeDomainPiece(id);   // (null until domain_poke.glb is in: the domain still has its sky and scatter)
      if (c) { c.scale.setScalar(0.5); c.position.set(sx * 44, 0, 0); c.rotation.y = Math.atan2(-c.position.x, -c.position.z); g.add(c); }
    };
    DOMAIN_OF[tech] = id;
  }
  // rackets: pass exclusives (never summoned, never given to bots); looks = the rarity family in the Pokémon's colors
  for (const [id, name, rarity, frame, accent, st, blurb] of POKE_RACKETS) if (!RACKET[id]) {
    // paint: starters fade into their second color, legendaries get flames, shinies the prism shimmer, Arceus gold rings
    const pattern = id === "pk_arceus" ? "rings" : id.startsWith("pk_shiny") ? "prism" : rarity === "mythical" ? "flames" : "gradient";
    const r = { id, name, rarity, pk: true, model: FAMILY_BY_RARITY[rarity], frame, frame2: accent, pattern, accent, blurb, exclusive: "pass", stats: Object.fromEntries(["movement", "dash", "jump", "power", "speed", "reach", "spin"].map((k, i) => [k, st[i]])) };
    RACKETS.push(r); RACKET[id] = r;
  }
  for (const [id, [name, color]] of Object.entries(POKE_TITLES)) TITLES["pk_" + id] ||= { name, color };
  for (const [id, [name, color, mon]] of Object.entries(POKE_TRAILS)) TRAILS["pk_" + id] ||= { name, color, text: `${mon}'s ${name}: your shots leave its color.` };
  for (const [id, [name, top, bottom, band, feather]] of Object.entries(POKE_SKINS)) SKINS["pk_" + id] ||= { name, top, bottom, band, feather };
  installLeaderTechs();   // Gym Challenge leaders' own techniques (gym/techs.js), built on the pass techniques above
  installElite();         // Elite Four techniques + the Champion title / trail (elite/techs.js)
  setTimeout(loadPokeRackets, 3000);   // the racket models (racket_poke.glb), after the title is up
}
export function bootPoke(onStart) {
  if (pokeLive()) { pokeOn(); return; }
  const wait = () => {
    const ms = POKE_START.getTime() - Date.now();
    if (ms <= 0) { pokeOn(); onStart?.(); return; }
    setTimeout(wait, Math.min(ms + 50, 6 * 3600e3));
  };
  wait();
  document.addEventListener("visibilitychange", () => { if (!on && !document.hidden && pokeLive()) { pokeOn(); onStart?.(); } });
}
