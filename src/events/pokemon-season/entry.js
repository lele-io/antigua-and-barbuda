// pokeseason.html / pokemon.html entry: Rally Riot: Pokémon Season, live since 2026-12-21 (owner). Opened from the Simulation page
// (modes.js NAV.wild). The page has its own URL, so it runs the game's own checks first: approved device + site switch (gate.js), then
// bans (ban.js). Nothing of the event loads before both pass.
import "../../pokemon/pokemon.css";
import "./season.css";
import { gateBoot } from "../../gate.js";
import { banGate } from "../../ban.js";
gateBoot().then(banGate).then(() => import("./page.js"));
