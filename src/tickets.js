// Physical looks for the currencies (gacha-style items, like Wuthering Waves' Astrites and Tides):
//   yen     Yen Crystal: a faceted amber gem with ¥ cut into it
//   spin    Spin ticket: sky-blue, feather emblem              lucky   Lucky Spin ticket: gold + emerald clover
//   daily   Daily Spin ticket: dawn coral, sunrise emblem      scroll  Technique Scroll: violet rolled scroll
// item(kind, size) returns an inline SVG element; every call gets its own gradient ids.
let seq = 0;
const T = {
  spin: { a: "#bfe9ff", b: "#3d8fe0", edge: "#1d4f8f", glow: "#8fd8ff" },
  lucky: { a: "#fff1a8", b: "#e3a91f", edge: "#7a5208", glow: "#9dffb0" },
  daily: { a: "#ffd7b0", b: "#ff6b5a", edge: "#8f2a2a", glow: "#ffd23d" },
};
const EMBLEM = {
  spin: (c) => `<path d="M32 13 C40 19 42 30 32 41 C22 30 24 19 32 13 Z" fill="#fff" opacity=".92"/><path d="M32 16 V44" stroke="${c.b}" stroke-width="1.6"/><path d="M32 22 l-5 -3 M32 27 l-6 -3 M32 32 l-6 -3 M32 22 l5 -3 M32 27 l6 -3 M32 32 l6 -3" stroke="${c.b}" stroke-width="1.1"/><circle cx="32" cy="45" r="3.2" fill="#fff"/>`,
  lucky: (c) => `<g fill="#3fcf6e" stroke="#1d6b36" stroke-width="1.2"><circle cx="27.5" cy="23" r="6"/><circle cx="36.5" cy="23" r="6"/><circle cx="27.5" cy="32" r="6"/><circle cx="36.5" cy="32" r="6"/></g><path d="M32 33 q3 8 7 12" stroke="#1d6b36" stroke-width="2" fill="none"/><circle cx="32" cy="27.5" r="2.6" fill="#fff6c2"/>`,
  daily: (c) => `<circle cx="32" cy="33" r="9" fill="#fff3c4"/><path d="M18 33 H46" stroke="#fff" stroke-width="2"/><g stroke="#fff3c4" stroke-width="2" stroke-linecap="round"><path d="M32 16 v4M21 20 l3 3M43 20 l-3 3M16 28 h3M48 28 h-3"/></g><rect x="16" y="34" width="32" height="10" fill="${c.b}" opacity=".85"/>`,
};

function ticket(kind, id) {
  const c = T[kind];
  return `<defs><linearGradient id="g${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.a}"/><stop offset="1" stop-color="${c.b}"/></linearGradient>
    <linearGradient id="s${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <clipPath id="c${id}"><path d="M10 6 H54 a4 4 0 0 1 4 4 V22 a6 6 0 0 0 0 12 V54 a4 4 0 0 1 -4 4 H10 a4 4 0 0 1 -4 -4 V34 a6 6 0 0 0 0 -12 V10 a4 4 0 0 1 4 -4 Z"/></clipPath></defs>
    <g transform="rotate(-8 32 32)">
      <path d="M10 6 H54 a4 4 0 0 1 4 4 V22 a6 6 0 0 0 0 12 V54 a4 4 0 0 1 -4 4 H10 a4 4 0 0 1 -4 -4 V34 a6 6 0 0 0 0 -12 V10 a4 4 0 0 1 4 -4 Z" fill="url(#g${id})" stroke="${c.edge}" stroke-width="2.5"/>
      <g clip-path="url(#c${id})"><rect x="9" y="9" width="46" height="46" rx="3" fill="none" stroke="#fff" stroke-opacity=".55" stroke-dasharray="3 2.5"/>
        ${EMBLEM[kind](c)}<rect x="-30" y="-10" width="18" height="90" fill="url(#s${id})" transform="rotate(25)"><animate attributeName="x" values="-40;90" dur="3.2s" repeatCount="indefinite"/></rect></g>
    </g>`;
}
function crystal(id) {
  return `<defs><linearGradient id="g${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff4c2"/><stop offset=".45" stop-color="#ffc23d"/><stop offset="1" stop-color="#d96b12"/></linearGradient>
    <radialGradient id="h${id}" cx=".35" cy=".25" r=".6"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
    <path d="M32 4 L52 18 L52 44 L32 60 L12 44 L12 18 Z" fill="url(#g${id})" stroke="#7a3b0a" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M32 4 L32 18 M12 18 L22 24 M52 18 L42 24 M12 44 L22 40 M52 44 L42 40 M32 60 L32 48" stroke="#fff" stroke-opacity=".55" stroke-width="1.4"/>
    <path d="M22 24 L32 18 L42 24 L42 40 L32 48 L22 40 Z" fill="#ffe08a" fill-opacity=".55" stroke="#b5600f" stroke-width="1.2"/>
    <path d="M26.5 25.5 L32 33 L37.5 25.5 M27 35 H37 M27 39.5 H37 M32 33 V44" stroke="#8a3f06" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <path d="M32 4 L52 18 L32 18 Z" fill="url(#h${id})"/>`;
}
function scroll(id) {
  return `<defs><linearGradient id="g${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6eaff"/><stop offset="1" stop-color="#c7a6ff"/></linearGradient>
    <linearGradient id="r${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b98cff"/><stop offset="1" stop-color="#5a2fa8"/></linearGradient></defs>
    <g transform="rotate(-10 32 32)">
      <rect x="14" y="12" width="36" height="40" rx="2" fill="url(#g${id})" stroke="#4a2788" stroke-width="2"/>
      <path d="M20 22 H44 M20 28 H40 M20 34 H44" stroke="#7a52c7" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>
      <circle cx="32" cy="42" r="5" fill="#ff5a7a" stroke="#8f1f3a" stroke-width="1.4"/><path d="M30 42 h4 M32 40 v4" stroke="#fff" stroke-width="1.2"/>
      <rect x="9" y="7" width="46" height="8" rx="4" fill="url(#r${id})" stroke="#2e1660" stroke-width="2"/>
      <rect x="9" y="49" width="46" height="8" rx="4" fill="url(#r${id})" stroke="#2e1660" stroke-width="2"/>
      <circle cx="9" cy="11" r="3" fill="#ffd23d" stroke="#2e1660" stroke-width="1.2"/><circle cx="55" cy="11" r="3" fill="#ffd23d" stroke="#2e1660" stroke-width="1.2"/>
      <circle cx="9" cy="53" r="3" fill="#ffd23d" stroke="#2e1660" stroke-width="1.2"/><circle cx="55" cy="53" r="3" fill="#ffd23d" stroke="#2e1660" stroke-width="1.2"/>
    </g>`;
}
export const ITEM_NAME = { yen: "Yen Crystal", spin: "Spin", lucky: "Lucky Spin", daily: "Daily Spin", scroll: "Technique Scroll" };
export function item(kind, size = 22, cls = "") {
  const id = "it" + ++seq;
  const body = kind === "yen" ? crystal(id) : kind === "scroll" ? scroll(id) : ticket(T[kind] ? kind : "spin", id);
  const s = document.createElement("span");
  s.className = "item " + kind + (cls ? " " + cls : "");
  s.style.cssText = `width:${size}px;height:${size}px`;
  s.innerHTML = `<svg viewBox="0 0 64 64" width="100%" height="100%">${body}</svg>`;
  return s;
}
// "¥1,250" with the crystal in front
export function yenAmt(n, size = 18) {
  const s = document.createElement("span"); s.className = "yamt";
  s.append(item("yen", size), document.createTextNode(Number(n).toLocaleString()));
  return s;
}
