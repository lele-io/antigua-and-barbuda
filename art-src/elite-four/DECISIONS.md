# Elite Four + Champion: decisions log

Every judgment call made while building the Elite Four (Pokémon Rally Pass, after the Gym Challenge), what was chosen, why, and what to change if you disagree.
Branch `elite-four` (worktree `C:/games/rally-riot-gym`, created off `gym-challenge` a3847d9). Nothing pushed, no PR, `main` untouched.

## Setup

| Decision | Why | To change |
|---|---|---|
| Worked in the existing worktree on a new branch `elite-four` off `gym-challenge` | The brief asked for it; the main checkout `C:/games/racket-game` holds your uncommitted work and was only READ (reference folders). | - |
| No web research tabs, no `research/` / `links.md` | `art-src/refs/elite-four/` already holds the room + outfit refs (Will's psychic hall, Lance's chamber, the ice hall, five outfit sheets). Used as mood only; nothing traced or shipped. | Ask and I will collect frames. |
| CLAUDE.md: the entry is appended and left UNCOMMITTED (it already had your uncommitted change at the start) | Brief: "leave CLAUDE.md uncommitted, like the Gym Challenge did". | - |

## Architecture

| Decision | Why | To change |
|---|---|---|
| The Elite Four reuses the Gym Challenge runtime (`GymRules`, `match.gym`): `GymRules` looks the id up in `GYM` first, then `E4_BY` / `E4_RULES` (src/elite/config.js) | Every hook the gyms use (player steer / acc, bot dangers / blind, computeShot wrapper, gz clip events, intro card, HUD chip) works for the five fights without touching match.js again. | - |
| Only ONE new rule kind: `mirror` (Will). Koga = the `burn` kind with `look: "poison"` (purple puddles, bubbles, `poisoned` debuff); Bruno = `rock` with shorter gaps; Karen = `ghost` with a shorter hidden window + dark wisps; Lance = `awaken` (Clair's kind) | Brief: Koga "burned-style zones", Bruno "boulders more often", Karen "ghost rule, shorter hidden window", Lance "awakens twice like Clair". Data only, no new code paths for four of five. | `E4_RULES` in config.js |
| Arena ids `gym_e4_<name>` | match.js already routes any `gym_*` arena to `buildGymArena`; the rooms register into the same `ARENAS` table (`eliteArenas()` in src/elite/arenas.js). | - |
| Mirror (Will): the telegraph is a pink screen tint (`.e4tint.warn`) + a rising chime 1.0 s ahead, then `.e4tint.on` with a "⇄ LEFT ↔ RIGHT" tag for 1.0 s. Your input is reflected across the CAMERA's forward axis (so "left" really becomes "right" on screen whatever way you look); bots' inputs are reflected across the court's long axis (z → -z), which is the same thing for a bot facing the net. Bots do NOT compensate. | Brief: "mirror applies to bot inputs" + "~1 s telegraph by screen tint + chime, then swap 1 s". Reflecting world-space z for a human would be wrong for anyone whose camera isn't straight down the court. | `mirrorMove` (elite/logic.js), `warn` / `dur` / `every` in `E4_RULES.e4_will` |
| Mirror waves are one event (not two spots per side): recorded as a `gz` clip event like every hazard, so replays show the tint at the same moments | Hazard rule: deterministic from the seed, recorded for replays, offline only. | - |
| Lance's two techniques use the existing `omni` rotation (Player opts). `omniNext` (elite/logic.js) replaced the inline random pick in `match.useSkill`: with two techniques it alternates no matter the roll; with more it behaves as before | Brief: "TWO techniques via omni, alternating". Replays: the `aw` event carries the skill id, so an awakening replays the right one; normal technique uses don't depend on the rotation in clips. | - |
| Omni also gives Lance its existing cd ×0.65 | That is what `omni` does for The Ascendant; kept so no new branch in match.js. | Remove `omni` and alternate in GymRules if you want full cooldowns. |

## Run rules

| Decision | Why | To change |
|---|---|---|
| State `profile.sim.elite = { week, best, got, champ, clears, run, fame }`, set next to `S.gym` in modes.js `sim()`, reset with the pass season (`weekKey`) | Brief's suggested shape + `clears` (how many times Champion this season) + `fame` (Hall of Fame list, newest first, `FAME_MAX` 12). No existing save key changed. | `freshElite` (elite/logic.js) |
| `run = { at, lives, revive, revUsed, items, picks, seed, offer, losses }` | `items` = the items active for the NEXT fight only (cleared after every fight); `picks` = every item taken this run (Hall of Fame); `offer` = the 3 cards waiting to be picked (null while a fight is next). | - |
| A loss uses an extra life first (Full Restore), then Revive, then the run ends | Lives are the plainer resource; Revive is "survive one loss, once per run". Both retry the SAME member. | `recordFight` |
| No item pick before Will | Brief: "between fights". | - |
| Item offers: 3 distinct items, weighted (Potion / X Attack / X Speed 30 each, Revive 14, Full Restore 7), seeded by run seed + fight index (same offer if you reload) | Full Restore "rare". Revive is dropped from the offer while you hold one or after it was used (a second one would do nothing). | `ITEMS` weights in config.js |
| Items: Potion = start 1 point up, X Attack = shot ×1.1, X Speed = move ×1.1 (next fight only); Full Restore = +1 life; Revive = one free retry | Brief. Implemented with the existing Simulation hooks (`startScore`, `myMul`). | `ITEMS[*].next` |
| Rewards once per pass season per member (`E4_RW`) + the clear bonus (`E4_CLEAR`: 5 Lucky, 5 Spins, 300 tokens, title + trail) | Pattern of `GYM_RW` / `recordWin`. | config.js |
| Champion title / trail are registered as normal cosmetics (`TITLES.e4_champion`, `TRAILS.e4_champion`) by `installElite()` when the Pokémon pass is live, granted through `grant()` like every pass cosmetic | Brief: "via existing cosmetic paths, never a new save key". | elite/techs.js |
| "Abandon run" asks with a second click instead of a confirm() box | No browser dialogs anywhere else in the game. | elite/page.js |

## Techniques (boss techniques, never summoned)

| Member | Technique | Built from | Why |
|---|---|---|---|
| Will | Xatu: Future Sight | `pk_aeroblast` mechanics (faster + swerving next shot) | Psychic "sees your return". |
| Koga | Crobat: Toxic (debuff "Badly Poisoned") | `pk_shackle` mechanics | Poison debuff on top of the puddles. |
| Bruno | Machamp: Dynamic Punch | `pk_pyroball` | Heavy single shot. |
| Karen | Umbreon: Faint Attack | `pk_shuriken` (vanishing shot) | Dark = unseen. |
| Lance | Dragonite: Hyper Beam + Gyarados: Dragon Dance | `pk_prismlaser` + `pk_boltstrike` | Two techniques, alternating. |

Same pattern as the gym leaders' techniques (gym/techs.js): copies in `SKILL` only, own names / awakening names / domain / liberation, `leader: true` so they never show in Loadout, the guide or the summon pool. Each has its own illustrated icon (techart.js `ART`) and line glyph (skills.js `G`).
New debuff `poisoned` (Koga's puddles): 20% slower, shots ×0.85, 1.5 s; it has a `DEBUFF` entry so the HUD chip shows.

## Looks

| Decision | Why | To change |
|---|---|---|
| Members are built-in avatars themed after your outfit refs (looks.js parts only), optional uploads `e4_will` .. `e4_lance` on dev.html → Boss models | Brief. No model files in the repo. | `look` per member in config.js; upload a .glb to replace |
| Five rooms from ONE shared League hall (walls, colonnade, throne, braziers, floor emblems) + per-room props and palette | Each room must read as its own place while staying cheap. Will: lilac hall, masks, floating orbs, light cones. Koga: dark wood dojo, paper screens, stone lanterns, purple mist. Bruno: rock training hall, heavy bags, wooden dummies, boulders. Karen: black marble, crescent-moon pillars, stars, a moon. Lance: gold chamber, red carpets, gold dragons, organ wall. | `src/elite/arenas.js` |
| New props in `public/models/elite_props.glb` (blender/elite_props.py, headless, 19 objects, ~2.5k faces, 157 KB), light-grey + vertex colours, tinted per room in code (`gymProp(name, outline, tint, glowTint)`) | One model file for five rooms. | rebuild: `blender -b --factory-startup -P blender/elite_props.py -- public/models/elite_props.glb`, then bump `E4_PROPS_V` (gym/props.js) |
| QA: all props pass except `E4MoonPillarGlow` "floating" (the moon + stars float by design); accepted warnings: no UVs (vertex colours), hidden back-to-back faces of stacked parts, the dummy's enclosed base | blender-asset-qa | `art-src/elite-four/qa_report.txt`, `qa_sheet.png` |

## Balance (bot sims)

Harness: BotBrain (Nightmare, level 1) drives your player with legendary Thunderhook R1 + Fire Tornado (the brief's "strong challenger"), `m.update(1/60)` with the
render loop off, first to 11, real member config (arena, rule, technique, look). Temporary helper files only (never committed).

| Decision | Why / sim result | To change |
|---|---|---|
| The sim challenger counters 70% of Will's mirror waves (re-mirrors its own input while the swap is on) | A bot never reacts to the pink tint + chime, a human does (1 s warning). Without it Will won 13 of 14; with it 4/6 at k 1. Will's own bot never compensates (brief). | - |
| k per member: Will 0.95, Koga 0.8, Bruno 0.77, Karen 0.88, Lance 1.0 (brief suggested 1.0 → 1.1) | The rooms weigh very differently: at the brief's k the challenger went 0/12 vs Koga, 0/6 vs Bruno, 0/4 vs Karen; a whole run was cleared ~1% of the time. k is a per-room handicap now, and the elite k test checks only a 0.75..1.1 band. Same finding as the gym log (Clair k 1, Pryce 0.95). | `k` in src/elite/config.js |
| Koga's Toxic: 0.9 s, 15% slower, no dash lock (Spirit Shackle base was 2.5 s, 30% slower, dash locked) | His awakening re-uses Toxic every 3 s (`AWAKEN_INSTANT_CD`): the challenger was badly poisoned 30-56 s of a 90 s match and won 0/12 even at k 0.85. | `DEBUFFS.e4_toxic` in elite/techs.js |
| Koga's awakening: no "poisoned the whole time" debuff, 7 s | Same reason (the copied awakening debuffed you for its whole length). | `AW_PATCH` in elite/techs.js |
| Poison puddles: every 5-6.5 s (was 3.6-4.8), radius 1.1 (was 1.35), max 3 live; `poisoned` = 15% slower, 10% weaker shots (was 20% / 15%) | Puddles + Toxic stacked: ~40% of the match slowed. | `E4_RULES.e4_koga`, `E4_DEBUFF.poisoned` |
| Bruno rocks kept at every 2.8-3.9 s (Brock 4-5.6) | "More often than Brock" holds; k carries the tuning. | - |
| No new item numbers | Potion / X Attack / X Speed / Full Restore / Revive as the brief. | `ITEMS` |

### Win rates at the shipped numbers (strong challenger)
| Member | Single fights | Note |
|---|---|---|
| Will (k 0.95) | 4/6 (11-9 type scores) | target ≥ 2/6 ✓ |
| Koga (k 0.8) | 2/6 | falling ✓ |
| Bruno (k 0.77) | 3/8 | (6/18 pooled over k 0.80-0.84) |
| Karen (k 0.88) | 1/6 | (4/18 pooled over 0.88-0.9) |
| Lance (k 1.0) | 1/8 | target ≥ 1/8 and lowest ✓ (k 0.95: 3/8, 0.89: 5/8: lots of noise at n = 8) |

Whole runs (real run logic, picks Full Restore / Revive when offered, else X Attack): **1 Champion in 15 runs** at the shipped set (target: ≥ 1 in 20 ✓).
The set before (k 0.9 / 0.78 / 0.77 / 0.86 / 0.86) made 4 Champions in 10 (too easy), the brief's set ~1%.
Single-match noise is large (a member at the same k went 1/8 and 5/8 in two batches): if live players find one member out of line, move that `k` by ±0.03.
