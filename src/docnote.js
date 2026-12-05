// One-time "put it on the doc" notice (owner's ask; a lighter take on One in a Cupidium's security notice):
// shows once per device after the title screen is up and no login / username screen is in the way. Tick the box, then Got it.
import { h } from "./ui.js";

const KEY = "rallyriot.docnote";
const V = 1;   // bump to show it to everyone again
// link to the feedback doc: set it to show an "Open the doc" button (empty = no button)
export const DOC_URL = "";

export function docNote(game) {
  if (Number(localStorage.getItem(KEY) || 0) >= V) return;
  const wait = setInterval(() => {
    if (!game.lobby || document.getElementById("acctGate") || document.getElementById("nameGate") || document.getElementById("gateBlock")?.offsetParent) return;
    clearInterval(wait); show();
  }, 500);
}

function show() {
  const go = h("button", { class: "btn start", disabled: true, onclick: () => { localStorage.setItem(KEY, String(V)); root.remove(); } }, "Got it");
  const chk = h("input", { type: "checkbox", onchange: () => { go.disabled = !chk.checked; } });
  const root = h("div", { class: "docnote" }, h("div", { class: "dn-box" },
    h("div", { class: "dn-tag" }, "quick note"),
    h("h2", {}, "Want something added or changed?"),
    h("p", { class: "dn-main" }, "Put it on the doc instead of telling me, cuz I'm not gonna remember."),
    h("p", { class: "dn-sub" }, "Bugs, ideas, new characters, balance stuff: all of it goes on the doc."),
    DOC_URL ? h("a", { class: "btn", href: DOC_URL, target: "_blank", rel: "noopener" }, "Open the doc") : null,
    h("label", { class: "dn-chk" }, chk, h("span", {}, "ok, I'll use the doc")),
    go));
  for (const ev of ["keydown", "keyup", "mousedown"]) root.addEventListener(ev, (e) => e.stopPropagation());
  document.body.append(root);
}
