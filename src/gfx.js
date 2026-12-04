// Graphics settings (title → Settings, saved in profile.settings):
//   lowFx  "Low graphics & VFX": no bloom, no shadows, fewer particles (hits, domains, ambient motes), no domain set pieces' extras.
//   perf   "Performance mode": renders at a lower resolution (RENDER_SCALE) and skips the post-processing chain entirely
//          (bloom + color grade), so slower PCs / laptops keep a steady frame rate. Gameplay is identical either way.
import { profile } from "./save.js";

export const RENDER_SCALE = 0.7;
export function gfx() {
  const s = profile().settings || {};
  return { low: !!s.lowFx, perf: !!s.perf };
}
// particle counts are multiplied by this (fx.js emit, domain.js, env.js)
export const fxK = () => (gfx().low ? 0.35 : 1);
export function pixelRatio() {
  const g = gfx();
  return g.perf ? Math.min(devicePixelRatio, 1) * RENDER_SCALE : g.low ? Math.min(devicePixelRatio, 1.25) : Math.min(devicePixelRatio, 2);
}
