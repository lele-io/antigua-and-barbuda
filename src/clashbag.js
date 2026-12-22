// Which domain clash comes next (owner 2026-12-22: pure random gave the same one 4 times in a row): a shuffled bag of all the kinds, a new
// one only once it is empty, and never the same kind twice in a row. Kept in localStorage, so it carries on over matches and reloads.
const KEY = "rallyriot.clashbag";
let mem = null;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } };
// pure: bag = { left: [kinds], last } -> [kind, new bag]
export function draw(bag, kinds, rnd = Math.random) {
  const last = bag?.last; let left = Array.isArray(bag?.left) ? bag.left.filter((k) => kinds.includes(k)) : [];
  if (!left.length) {
    left = kinds.slice();
    for (let i = left.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [left[i], left[j]] = [left[j], left[i]]; }
    if (left.length > 1 && left[0] === last) { const j = 1 + Math.floor(rnd() * (left.length - 1)); [left[0], left[j]] = [left[j], left[0]]; }
  }
  const kind = left[0]; return [kind, { left: left.slice(1), last: kind }];
}
export function nextClash(kinds) {
  const [kind, bag] = draw(mem || read(), kinds); mem = bag;
  try { localStorage.setItem(KEY, JSON.stringify(bag)); } catch (e) { /* private window: this visit only */ }
  return kind;
}
