// Variant looks on top of a Pokémon model. Shiny / Dark / Light are drawn by models.js itself (pass them to makeMon);
// Golden / Crystal / Shadow / Galaxy / Rainbow are applied here: recoloured copies of the materials + an aura, Rainbow cycles its hue.
import * as THREE from "three";
import { glowSprite } from "../../pokemon/models.js";

const LOOK = {
  golden:  { col: "#ffc83a", k: 0.7, em: "#ffb000", ei: 0.35, aura: "#ffd23d" },
  crystal: { col: "#bff4ff", k: 0.6, em: "#4ac8ff", ei: 0.3, aura: "#8ae8ff", opacity: 0.78 },
  shadow:  { col: "#2a0a1a", k: 0.65, em: "#ff2a4a", ei: 0.12, aura: "#ff2a4a" },
  galaxy:  { col: "#2a2a8a", k: 0.6, em: "#7a4aff", ei: 0.4, aura: "#7a6aff" },
  rainbow: { col: "#ff6ad5", k: 0.5, em: "#ffffff", ei: 0.25, aura: "#ffffff" },
};
export function dressVariant(g, v) {
  const L = LOOK[v]; if (!L) return g;
  const mats = [], c = new THREE.Color(L.col);
  g.traverse((o) => {
    if (!o.isMesh || !o.material || Array.isArray(o.material) || o.material.blending === THREE.AdditiveBlending) return;
    const m = o.material.clone(); m.color?.lerp(c, L.k);
    if (m.emissive) { m.emissive.set(L.em); m.emissiveIntensity = L.ei; }
    if (L.opacity) { m.transparent = true; m.opacity = L.opacity; }
    o.material = m; mats.push([m, m.color ? m.color.clone() : null]);
  });
  const h = g.userData.h || 1, a = glowSprite(L.aura, h * 2.2 / (g.scale.x || 1), 0.45); a.position.y = h * 0.5 / (g.scale.x || 1); g.add(a);
  if (v === "rainbow") g.userData.anim = (t) => { for (const [m, base] of mats) if (m.color) m.color.setHSL((t * 0.25 + base.r * 0.3) % 1, 0.85, 0.6); a.material.color.setHSL((t * 0.25) % 1, 1, 0.7); };
  else if (v === "galaxy") g.userData.anim = (t) => { for (const [m] of mats) if (m.emissive) m.emissiveIntensity = 0.3 + Math.sin(t * 3) * 0.15; };
  return g;
}
