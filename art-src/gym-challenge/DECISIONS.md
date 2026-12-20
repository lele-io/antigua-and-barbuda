# Gym Challenge: decisions log

Every judgment call made while building the Gym Challenge overnight, what was chosen, why, and what to change if you disagree.
Branch `gym-challenge` (worktree `C:/games/rally-riot-gym`, based on origin/main 02fde35). Nothing pushed.

## Setup

| Decision | Why | To change |
|---|---|---|
| Worked in a separate worktree `C:/games/rally-riot-gym` off `origin/main`, not in `C:/games/racket-game` | The main checkout has your uncommitted work (CLAUDE.md, island2, account.js...) and is behind origin (no `src/poke/`). A worktree keeps your files untouched and nothing staged by accident. | `git -C C:/games/racket-game merge gym-challenge` (or cherry-pick) when you are happy. |
| Ran `npm ci` in the worktree | It had no node_modules. No dependency was added; package.json / lock are untouched. | - |
| No new web research tabs | `art-src/refs/gym-challenge/` already holds 82 mood refs per gym (arenas, outfits, VFX, badges, Elite Four hall). The props / arenas were designed from those as mood only. No `research/` frames or `links.md` were added. | Ask and I will collect extra frames. |
| The first commit has no Co-Authored-By line | Oversight; later commits have it. Not amended, so history was never rewritten. | Squash on merge if you want it uniform. |

## Rules (src/gym/config.js `RULES`, runtime src/gym/rules.js `GymRules`)

| Decision | Why | To change |
|---|---|---|
| One generic runtime (`GymRules`) driven by one data entry per gym (`kind`: slick / strike / swerve / rock / fade / hail / burn / awaken). A ninth gym = a `GYMS` entry + a `RULES` entry (existing kind) + an arena entry in arenas.js. | Brief: "ninth gym = data + arena only". | New kinds need code in rules.js (`spawn` / `impact`). |
| Hazards follow a schedule rolled from the match seed (`logic.schedule`, mulberry32), counted on rally time only | Deterministic + no hazard during serves / points. | `every`, `warn`, `r` per rule in config.js. |
| Every wave hits BOTH sides at once, each spot aimed `lead` s ahead of a player on that side plus `spread` noise (`spotFor`) | Fairness rule in the brief; aiming at players makes the telegraph matter. | `lead`, `spread`. |
| Hazards are recorded as clip events `gz` (kind, x, z, n); replays spawn from the events, not from the seed | Spot positions depend on live player positions, which a clip can't re-simulate exactly. Tested: 8/8 spawns identical in the replay. | - |
| Telegraph = filling ring on the floor + warn sound + pop text, 0.9-1.2 s | Brief: 0.8-1.2 s. | `warn` per rule. |
| Electric: reused the existing `paralyzed` debuff key (same as Thunderbolt) plus a gym-only 0.45 s `gstun` and a steering jitter while paralyzed | Didn't want to change Thunderbolt's numbers; `gstun` is the "short stun", jitter = "jittery move". Jitter uses Math.random: harmless for replays (positions are recorded). | `debuffs`, `jitter` in RULES.electric. |
| Psychic: every shot gets a bend through the existing swerve path (`solveJuke`), shift 1.0-2.4 m, seeded per hit (`psychicShift(seed, H.seq, land)`), toward whichever side has room | Reuses the deterministic swerve; `juke-scan` gym block: 156/156 built, out 0. Bots read it only when it starts (like swerves). | `shift`, `late`, `chance`. |
| Rock: boulders are real Rapier cylinder colliders for `stay` 5 s, players under one get shoved out + `gstun` 0.5 s, max 4 rocks | "Rapier blockers" from the brief; a shuttle is not blocked (the shot model has no collisions with props). | `stay`, `rockR`, `maxRocks`. |
| Ghost: the shuttle + blob + landing marker hide between 30% and 78% of each flight, ONLY for the team it flies at (and the leader bot can't re-read it then). Replays and spectators see it. | Same idea as Phantom Shot (`ph`) but per flight; hiding it in replays makes them useless. | `fade` in RULES.ghost. |
| Ice: `hailed` aura (-8% move / jump, HUD chip) all match + hailstones (`frostbit` 1.2 s) + frost patches with low grip (acc 16) | "lighter than Frozen": Frozen is far stronger. | `GYM_DEBUFF.hailed`, `acc`. |
| Fire: new debuff `burned` (25% slower, 18% weaker shots) while in fire + 1.2 s after | "power drain" from the brief. | `GYM_DEBUFF.burned`. |
| Dragon: Clair starts 25% awake; after her first awakening her bar refills at ×1.6 (of the leader rate); after the second it stops filling | "awakens twice" (sim: exactly 2 per match). | `awk0`, `awkK`, `times`. |
| Leader techniques = the Pokémon pass techniques already in the game (water pk_shuriken, electric pk_thunderbolt, psychic pk_psystrike, rock pk_drillrun, ghost pk_shackle, ice pk_roaroftime, fire pk_eruption, dragon pk_dragonascent) | No new techniques → no new icons needed (ART + G stay complete). Ice uses Roar of Time and rock Drill Run because no ice / rock technique exists. | `skill` per gym. |
| Bots read hazards with a reaction delay (`BOT_SEE` 0.32 s Normal .. 0.22 s Nightmare) and step out with a margin (`BOT_MARGIN`), brake early on wet / frosted floor | "Leader reacts (avoid zones, respect slip)", without being perfect. | config.js. |
| Online: gym rules are OFF in online / party matches (`!this.net`) | Brief: offline only. | - |

## Difficulty (config.js `GYMS`)

Levels 0.3 / 0.4 / 0.4 / 0.85 / 0.85 / 1 / 1 / 1 (Normal, Hard, Hard, Expert, Expert, Nightmare ×3), points 7 / 7 / 9 / 9 / 9 / 11 / 11 / 11.
Bot tiers / solver / MAX_APEX untouched.

| Decision | Why | To change |
|---|---|---|
| foeMul k ended at 1 / 1 / 1.05 / 0.95 / 0.95 / 0.88 / 0.9 / 0.9 instead of the brief's ~1.15 (Blaine) / ~1.3 (Clair) | Sims: with k 1.3 Clair beat a Nightmare-brain challenger with a legendary racket + epic technique 0-11 every time, even with her rule AND technique switched off. Nightmare bots already carry NIGHTMARE_MUL (×1.12 move, ×1.1 reach), and the leaders' Pokémon techniques (used on ~half the shots) were the biggest swing (Pryce rule-only: challenger 2/4; technique-only: 0/4). So k < 1 on the late gyms makes up for the technique. | `k` per gym in config.js (the test only checks that k climbs over gyms 6-8). |
| Owner playtest round 2 (2026-12-20): "make the first gym leaders easier than the later ones", "why does Misty have Ash-Greninja", list off screen. Curve: Hard 0.4 ×1.05 to 7 / Hard 0.55 ×1.1 to 9 / Expert ×1 to 9 / Expert ×1.05 to 9 / Nightmare ×0.92 / ×0.95 / ×0.97 / ×1 to 11 (replaces the row below). Leaders get their own techniques (gym/techs.js): Starmie Hydro Pump (no vanish: gym 1), Raichu Thunder, Alakazam Psychic, Onix Rock Slide, Gengar Mean Look, Mamoswine Ice Beam, Magmar Fire Blast, Kingdra Dragon Pulse, each with an own awakening name; the gym stage scrolls. | They borrowed pass techniques before (Greninja, Dialga, Excadrill...). The copies reuse the pass technique's generic mechanics + icons, so no new effect code; they live only in SKILL (never summoned / listed). Sim: Misty used Hydro Pump 13× in a match and lost 7-3 to an Expert-brain challenger. | `TECHS` in gym/techs.js; `level` / `k` / `pts` in config.js. |
| Difficulty raised after the owner's playtest (2026-12-20: "too easy, Misty couldn't return one of my serves", "gym leaders should be hard"): level 0.85 / 0.85 / 1 / 1 / 1 / 1 / 1 / 1, k 1 / 1.05 / 0.92 / 0.95 / 0.95 / 0.92 / 0.95 / 1, first to 7 / 9 / 9 / 11 / 11 / 11 / 11 / 11 (replaces the k row above) | A Normal-tier Misty was beaten by a human with ease. The bot challenger in the sims is clearly weaker than a human, so the old sim-tuned numbers were too soft. Sims after the change (challenger with a common paddle, no technique): Misty wins 7-0 ×4 vs Expert / Nightmare brains, Surge 9-0 / 9-2. Serve returns in the sim were 100% before AND after (normal, deep-corner, short serves): the unreturned serves seen in live play did not reproduce. | `level` / `k` / `pts` in config.js; gym-test now only asks gym 1 >= Expert. |
| Leaders fill their awakening bar at `LEADER_AWK` 0.65 (same as match.js BOSS_AWK), Clair at 0.65 × awkK between her 1st and 2nd awakening and NOT after the 2nd | A leader is a plain bot with a technique, which filled at the full rate: Clair awakened 8 times in one match. Now exactly 2 (sim: awkN 2). | logic.js `LEADER_AWK`, `awkGain`. |
| Clair starts 25% awake (was 45%), refill ×1.6 (was 2.4) | Same sims. | RULES.dragon. |
| Electric paralysis 1.1 s (was 1.6) | Thunderbolt + strikes chained: the challenger, slowed by Thunderbolt, got hit by 4× more strikes than the leader. | RULES.electric.debuffs. |

## Presentation

| Decision | Why | To change |
|---|---|---|
| Badges are original SVG designs (badges.js), not 3D | Crisp at every size (Badge Case, route map, award), no load. | - |
| Gym intro = DOM card (type slab, leader, title, taunt, court rule, badge to win), holds the match intro for `INTRO_T` 3.4 s | SBR-style moment without a camera cutscene. | `INTRO_T`. |
| Badge award only plays while the end screen is up (leaving fast skips it; the reward and progress are still saved and listed) | It used to pop over the next match's intro. | modes.js simResult. |
| Elite Four = locked door card in the Badge Case + last node on the route map, "Coming soon" when open | Brief: unlock state + teaser only. | page.js. |
| Leader models `gym_misty` .. `gym_clair` are listed on dev.html → Boss models; until uploaded each leader is the game avatar in a themed look (`look` in GYMS) | Optional uploads like SBR. | Upload on dev.html. |
| Gym Challenge sits on the Simulation page as a Pokémon pass event (`NAV.gym`, theme "poke"), state `profile.sim.gym = { week, best, got, all }`, reset with the pass | Same pattern as Stardust Crusade. No existing save keys changed. | - |

## Art (blender/gym_props.py → public/models/gym_props.glb, 283 KB, 31 objects, ~5k faces)

Original low-poly vertex-colour props, built headless (`blender -b --factory-startup -P blender/gym_props.py -- public/models/gym_props.glb art-src/gym-challenge/gym_props.blend`).
QA: `art-src/gym-challenge/qa_sheet.png` + `qa_report.txt` (no floating parts after fixes; buoy / obelisk / candelabra show a few
non-manifold edges where stacked parts share caps: harmless for rendering). Live Blender MCP was NOT used.
Arenas (src/gym/arenas.js) keep everything tall outside the camera line; dark gyms (power plant, ghost tower) were brightened after the first screenshots.

## Not done / blocked

- No extra web research frames (see Setup).
- Elite Four fights (by design).
- Leader uploads (optional, owner).
