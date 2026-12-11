// Graphics settings (title → Settings, saved in profile.settings):
//   lowFx  "Low graphics & VFX": no bloom, no shadows, fewer particles (hits, domains, ambient motes), no domain set pieces' extras.
//   perf   "Performance mode": renders at a lower resolution (RENDER_SCALE) and skips the post-processing chain entirely
//          (bloom + color grade), so slower PCs / laptops keep a steady frame rate. Gameplay is identical either way.
//   potato "Ultra low" (owner: weak school Chromebooks still lagged in Performance mode): everything above + half resolution,
//          no ink outlines, no scenery (sky dome, clouds, backdrop, arena props: objects with userData.decor), no particle
//          clouds (THREE.Points), and the picture is drawn at most 30 times a second (the game itself still runs every frame).
import { profile } from "./save.js";

export const RENDER_SCALE = 0.7, POTATO_SCALE = 0.5, POTATO_FPS = 30;
export function gfx() {
  const s = profile().settings || {}, potato = !!s.potato;
  return { low: !!s.lowFx || potato, perf: !!s.perf || potato, potato };
}
// particle counts are multiplied by this (fx.js emit, domain.js, env.js)
export const fxK = () => { const g = gfx(); return g.potato ? 0.12 : g.low ? 0.35 : 1; };
export function pixelRatio() {
  const g = gfx();
  return g.potato ? Math.min(devicePixelRatio, 1) * POTATO_SCALE : g.perf ? Math.min(devicePixelRatio, 1) * RENDER_SCALE : g.low ? Math.min(devicePixelRatio, 1.25) : Math.min(devicePixelRatio, 2);
}
// Ultra low: hide outlines / scenery / particle clouds in a scene (main.js runs it about once a second, so new objects are caught);
// turning it off shows them again (only what this hid)
export function potatoScene(scene) {
  if (!scene) return;
  const on = gfx().potato;
  scene.traverse((o) => {
    const cut = o.userData.outline || o.userData.decor || o.isPoints;
    if (on && cut && o.visible) { o.visible = false; o.userData.potHid = true; }
    else if (!on && o.userData.potHid) { o.visible = true; o.userData.potHid = false; }
  });
}
