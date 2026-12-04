// One line-icon set for the whole UI: 24px grid, 1.75 stroke, currentColor (takes the text color it sits in).
import { h } from "./ui.js";

const S = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const ICONS = {
  play: `<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>`,
  friends: S(`<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19c.4-3.4 2.7-5.3 5.5-5.3s5.1 1.9 5.5 5.3"/><circle cx="16.8" cy="9.5" r="2.5"/><path d="M15.6 14.1c2.6.1 4.4 1.8 4.9 4.9"/>`),
  pass: S(`<path d="M4 7.5a1.5 1.5 0 0 1 1.5-1.5h13A1.5 1.5 0 0 1 20 7.5v2a2.5 2.5 0 0 0 0 5v2a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5v-2a2.5 2.5 0 0 0 0-5z"/><path d="M12 9.2l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2-1.45-1.4 2-.3z"/>`),
  lock: S(`<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>`),
  shop: S(`<path d="M5.5 8.5h13l-1 11h-11z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/>`),
  summon: S(`<circle cx="12" cy="11" r="6.5"/><circle cx="12" cy="11" r="2.6"/><path d="M6.5 20.5h11"/><path d="M9 20.5l1-3M15 20.5l-1-3"/>`),          // the shrine portal
  loadout: S(`<ellipse cx="9.5" cy="8.5" rx="5" ry="6" transform="rotate(-35 9.5 8.5)"/><path d="M6.8 5.7l5.4 5.4M5.3 8.6l4.4 4.4M9.4 4.3l4.4 4.4"/><path d="M13.6 13.4l6 6"/>`),   // racket
  custom: S(`<path d="M8.5 4.5l-4.5 2.5 1.6 4 2.4-1v10h8V10l2.4 1 1.6-4-4.5-2.5c-.4 1.6-1.8 2.6-3.5 2.6s-3.1-1-3.5-2.6z"/>`),   // shirt
  help: S(`<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1.1.9-1.1 1.7v.4"/><circle cx="12" cy="16.8" r=".6" fill="currentColor"/>`),
  keyboard: S(`<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 9.5h.01M9.3 9.5h.01M12.6 9.5h.01M15.9 9.5h.01M18 9.5h.01M6 12.5h.01M18 12.5h.01M8.5 15h7"/><path d="M9.3 12.5h5.3"/>`),
  shuttle: S(`<circle cx="12" cy="18" r="2.6"/><path d="M9.6 16.8L6 5.5h12l-3.6 11.3"/><path d="M10 5.5l1 11M14 5.5l-1 11"/>`),
  shuttles: S(`<circle cx="9" cy="18" r="2.2"/><path d="M7 17L4 7.5h10L11 17"/><path d="M15.5 16.5l3-9.5"/><circle cx="17.2" cy="18" r="1.8"/><path d="M14 7.5h6.5"/>`),
  replay: S(`<circle cx="12" cy="12" r="8.5"/><path d="M10 8.8v6.4l5.2-3.2z" fill="currentColor"/><path d="M3.5 12H2M22 12h-1.5"/>`),
  players: S(`<path d="M4 20V12h4v8M10 20V6h4v14M16 20v-5h4v5"/><path d="M3 20h18"/><path d="M12 2.5l.8 1.6 1.7.2-1.25 1.2.3 1.7-1.55-.8-1.55.8.3-1.7L9.5 4.3l1.7-.2z" fill="currentColor" stroke="none"/>`),
  clover: S(`<path d="M12 12c-2.8-.2-4.6-1.7-4.6-3.6A2.4 2.4 0 0 1 12 7.1a2.4 2.4 0 0 1 4.6 1.3c0 1.9-1.8 3.4-4.6 3.6z"/><path d="M12 12c-2.8.2-4.6 1.7-4.6 3.6A2.4 2.4 0 0 0 12 16.9a2.4 2.4 0 0 0 4.6-1.3c0-1.9-1.8-3.4-4.6-3.6z"/><path d="M12 12l2.5 8.5"/>`),
  gear: S(`<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/><circle cx="12" cy="12" r="6.3"/>`),
  book: S(`<path d="M4 5.5c2.7-1 5.3-1 8 .7 2.7-1.7 5.3-1.7 8-.7v13c-2.7-1-5.3-1-8 .7-2.7-1.7-5.3-1.7-8-.7z"/><path d="M12 6.2v13"/>`),
  social: S(`<circle cx="6" cy="12" r="2.4"/><circle cx="18" cy="6" r="2.4"/><circle cx="18" cy="18" r="2.4"/><path d="M8.2 11l7.6-3.8M8.2 13l7.6 3.8"/>`),
  trade: S(`<path d="M4 8.5h14l-3.5-3.5"/><path d="M20 15.5H6l3.5 3.5"/>`),
  holo: S(`<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>`),
};
export const iconEl = (k, cls = "") => { const s = h("span", { class: "ico " + cls }); s.innerHTML = ICONS[k] || ""; return s; };
