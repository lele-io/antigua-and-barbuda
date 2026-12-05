// Game switches set on dev.html (relay GET /flags, dev-signed POST). Cached in localStorage so the menus are right before the
// fetch returns; applied to the boss list (bosses.js BOSS_OFF) and the UI style. `founder` = Founding Titan on (default off, no switch
// on dev.html any more), `toyui` = the sprite-sheet UI skin.
import { RELAY_URL } from "./net.js";
import { BOSS_OFF } from "./bosses.js";

const KEY = "rallyriot.flags";
// live switches read by game code; awforms = awakening transformations (aw_<technique> models), on unless dev.html turns them off
// simart = Simulation key art images (modes.js keyArt), on unless dev.html turns them off
export const FLAGS = { awforms: true, simart: true };
const OPTIONAL = ["founder"];   // bosses that are off unless their flag is true
function apply(f) {
  for (const id of OPTIONAL) { if (f && f[id]) BOSS_OFF.delete(id); else BOSS_OFF.add(id); }
  // UI style (dev.html → Game switches): toyui = the sprite-sheet look (style.css "skin-toy"), else the classic buttons
  document.documentElement.classList.toggle("skin-toy", !!(f && f.toyui));
  FLAGS.awforms = !(f && f.awforms === false);
  FLAGS.simart = !(f && f.simart === false);
}
try { apply(JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { /* bad cache: defaults */ }
export async function loadFlags() {
  try {
    const r = await fetch(RELAY_URL + "/flags", { cache: "no-store" });
    if (!r.ok) return;
    const f = await r.json();
    localStorage.setItem(KEY, JSON.stringify(f)); apply(f);
  } catch (e) { /* relay down: keep the cached switches */ }
}
