// writes relay/gear.js: every racket / technique that can't be summoned (boss + Rally Pass exclusives), for the relay's save check (growth.js).
// The relay can't import src/ (it deploys on its own). Run it after adding one; tools/hand-test.mjs fails while the list is out of date.
import fs from "node:fs";
import { RACKETS } from "../src/rackets.js";
import { JOJO_SKILLS, JOJO_RACKETS } from "../src/jojo/data.js";
import { POKE_SKILLS, POKE_RACKETS } from "../src/poke/data.js";
globalThis.localStorage ||= { getItem: () => null, setItem() {}, removeItem() {} };
const { SKILLS } = await import("../src/skills.js");
const uniq = (l) => [...new Set(l)].sort(), q = (l) => JSON.stringify(l).replaceAll(",", ", ");
const boss = [...RACKETS.filter((r) => r.exclusive && r.exclusive !== "pass").map((r) => r.id)], bossT = SKILLS.filter((s) => s.boss).map((s) => s.id);
const pass = [...RACKETS.filter((r) => r.exclusive === "pass").map((r) => r.id), ...JOJO_RACKETS.map((r) => r[0]), ...POKE_RACKETS.map((r) => r[0])];
const passT = [...SKILLS.filter((s) => s.pass).map((s) => s.id), "overclock", ...JOJO_SKILLS.map((s) => s.id), ...POKE_SKILLS.map((s) => s.id)];
export const text = `// made by tools/gear-list.mjs: rackets and techniques that never come from a summon
export const BOSS_RK = ${q(uniq(boss))};
export const BOSS_SK = ${q(uniq(bossT))};
export const PASS_RK = ${q(uniq(pass))};
export const PASS_SK = ${q(uniq(passT))};
`;
if (process.argv[1]?.endsWith("gear-list.mjs")) { fs.writeFileSync(new URL("../relay/gear.js", import.meta.url), text); console.log(text); }
