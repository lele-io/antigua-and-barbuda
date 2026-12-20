# Elite Four + Champion: final report

Branch `elite-four` in the worktree `C:/games/rally-riot-gym` (from `gym-challenge` a3847d9). Not pushed, no PR, `main` untouched.
Your checkout `C:/games/racket-game` was only read (reference folders). Judgment calls and sim numbers: `DECISIONS.md` (same folder).

## Files

Added
- `src/elite/config.js` members, rules, items, rewards, debuff (all numbers) · `src/elite/logic.js` pure run logic (door, lives, Revive, seeded item draws, rewards, Hall of Fame, mirror window + mirror math, Lance's alternation)
- `src/elite/techs.js` six member techniques (copies of pass techniques, own names / awakenings / icons), Champion title + trail · `src/elite/arenas.js` five League rooms
- `src/elite/page.js` Simulation page (run strip, locked door, fight card, item pick, Hall of Fame list, results, Hall of Fame ceremony) · `src/elite/art.js` crests, item + League SVGs · `src/elite/elite.css`
- `blender/elite_props.py` (headless) → `public/models/elite_props.glb` (157 KB, 11 props + glow parts)
- `art-src/elite-four/` DECISIONS, REPORT, verify.txt, QA report + sheet, props .blend, shots/

Changed (small hooks)
- `src/gym/rules.js` falls back to the Elite tables, new `mirror` kind (tint, chime, swap), poison look of the burn kind, elite intro card / HUD chip
- `src/gym/props.js` loads elite_props.glb too, tint per prop · `src/gym/arenas.js` registers the rooms · `src/gym/audio.js` new sounds · `src/gym/page.js` / `config.js` Elite door instead of "coming soon"
- `src/match.js` omni rotation through `omniNext` (Lance alternates) · `src/main.js` foeOmni, e4 opts, end-screen run flow (Next fight / Try again / New run, Champion band)
- `src/modes.js` NAV entry, state, results, Hall of Fame + rewards pop-up · `src/portrait.js` `lookPic` (any look as a portrait) · `src/techart.js` / `src/skills.js` icons
- `src/poke/index.js` installs it with the Pokémon pass · `src/replay.js` clip label · `src/bossmodel.js` / `src/dev.js` member model ids (`e4_will` .. `e4_lance` on dev.html → Boss models)
- `tools/gym-test.mjs` 9 elite tests · `CLAUDE.md` entry appended, left UNCOMMITTED as asked.

## Tests (verify.txt)
- `npm run build` ✓ · `node tools/tune.mjs` ✓ · `node tools/juke-scan.mjs`: every rarity out 0, gym psychic 150/150 · `node tools/apex-scan.mjs`: highest apex 5.0 m = MAX_APEX, 0 over
- `node --test tools/gym-test.mjs`: 16/16 (door + order, one life, Revive / Full Restore, seeded weighted draws, next-fight items, rewards once / Champion / fame / season reset, hazard determinism + Bruno more often + Karen shorter + Lance awake gain, mirror timing, Lance alternation)

## Browser (npm run dev, pointer lock blocked + audio muted by init script)
- Locked door (`shots/01_locked.png`), fight card (`02_fight_will.png`), item pick + pick animation (`ui_pick.jpg`, `ui_pick_anim.jpg`), next fight after a pick with Revive held (`ui_next_fight.jpg`).
- Every room with its hazard live: Will MIRRORED (`1_will_play.jpg`), Koga poison puddle + debuff chip (`2_koga_play.jpg`), Bruno rocks (`3_bruno_play.jpg`), Karen dark (`4_karen_play.jpg`), Lance awakened in his domain (`5_lance_play.jpg`); intro cards `*_intro.jpg`.
- Replays: clip packed and replayed: mirror 2/2, poison 4/4, rocks 6/6 hazard events re-spawned.
- End screens: Next fight (`end_win_next.jpg`), Try again after Revive (`end_revive.jpg`), Run Over + New run (`end_run_over.jpg`), Champion → Hall of Fame (`hall_of_fame.jpg`); title + trail granted, fame entry saved.
- 375×812: the stage scrolls (`ui_small_top.jpg`, `ui_small_bottom.jpg`).

## Win rates (strong challenger: Nightmare brain + legendary Thunderhook + Fire Tornado)
| Member | k | Wins |
|---|---|---|
| Will | 0.95 | 4/6 |
| Koga | 0.8 | 2/6 |
| Bruno | 0.77 | 3/8 |
| Karen | 0.88 | 1/6 |
| Lance (Champion) | 1.0 | 1/8 (lowest) |
Whole runs with item picks: 1 Champion in 15 (target ≥ 1 in 20). The challenger counters 70% of mirror waves (a human sees the warning); see DECISIONS for why k is below the brief's 1.0 → 1.1.

## Frame time (ms incl. GPU finish, median / p95)
Will 5.5 / 8.3 · Koga 6.2 / 9.1 · Bruno 6.1 / 7.6 · Karen 6.5 / 24.2 · Lance awakened 8.1 / 21.3 (gym rooms 4.4-5.2 median). p95 spikes = first frames (shader compiles).
A domain clash in Lance's room measured 30.5 ms median: that is the existing clash panel render (clashpanels.js), not Elite code.

## Not done / notes
- No web research (the refs in `art-src/refs/elite-four/` were enough for mood); no `research/` or `links.md`.
- Member models are optional uploads; the themed avatars are used until then. Bruno's built-in look reads soft (long hair + pink mouth): change `look` in config.js if you want him rougher.
- On the small screen the Chat button sits over the top of the stage: that is the existing Simulation-page chat placement (chat.css), not changed here.
- The balance numbers come from bot sims with big noise per 6-8 matches; a human playtest should decide the final k per member.
