# Gym Challenge: final report

Branch `gym-challenge` in the worktree `C:/games/rally-riot-gym` (from origin/main 02fde35). Not pushed, no PR, `main` untouched.
Your checkout `C:/games/racket-game` was not modified (only test screenshots under its gitignored `.playwright-mcp/`).
Judgment calls: `DECISIONS.md` (same folder).

## Files

Added
- `src/gym/config.js` gyms, rules, debuffs, rewards (all numbers) · `src/gym/logic.js` pure logic (seeded schedule, spots, Psychic bend, ghost window, unlock / rewards)
- `src/gym/rules.js` `GymRules` runtime (hazards, telegraphs, debuffs, bot avoidance, replay events) · `src/gym/arenas.js` eight arenas
- `src/gym/page.js` Simulation page (route map, Badge Case, gym list, rewards, results) · `src/gym/award.js` badge award · `src/gym/badges.js` SVG badges + type icons
- `src/gym/props.js` prop loader · `src/gym/audio.js` synthesized sounds · `src/gym/gym.css`
- `blender/gym_props.py` (headless) → `public/models/gym_props.glb` (283 KB, 19 props + glow parts)
- `tools/gym-test.mjs` · `art-src/gym-challenge/` (DECISIONS, REPORT, verify.txt, QA sheet + report, props .blend, shots/)

Changed (small hooks only)
- `src/match.js` arena pick, `match.gym`, tick / replay tick, intro hold, computeShot wrapper, Psychic bend colours, Ghost hiding, awakening gain, dispose
- `src/player.js` floor grip / paralysis jitter / dash start · `src/bot.js` hazard avoidance + Ghost blindness
- `src/replay.js` clip carries gym + seed, event `gz`, seek, mode label · `src/main.js` leader technique / look / model, no boss surprise in gyms, replay opts, "Next gym"
- `src/modes.js` NAV entry + state + results + badge award · `src/bossmodel.js` / `src/dev.js` leader model ids · `tools/juke-scan.mjs` gym psychic block
- `CLAUDE.md` entry appended in the worktree, left UNCOMMITTED as asked.

## Tests (art-src/gym-challenge/verify.txt)
- `npm run build` ✓ · `node tools/tune.mjs` ✓ · `node tools/apex-scan.mjs`: max smash apex 4.1 m, 0 over the cap (MAX_APEX is 5.0 in this build)
- `node tools/juke-scan.mjs`: every rarity out 0; gym psychic 155/155 built, out 0
- `node --test tools/gym-test.mjs`: 7/7 pass (order, unlock, rewards once per season, deterministic schedule, telegraph timing, Psychic in bounds, ghost / dragon / avoidance)

## Browser (npm run dev, pointer lock blocked + audio muted by init script)
- All 8 arenas load; intro card, rule chip, hazards seen in each (screens: `shots/grid-play.jpg`, `shots/<n>-play.jpg`, intros).
- Replay: gym 4 clip packed + replayed: the 8 recorded boulders spawned at the same spots in the same order (`shots/4-rock-replay.jpg`).
- Ghost: shuttle hidden 4.4 s over a 40 s sample, only for the receiving team (0 frames hidden on own shots); leader bot blind meanwhile.
- Win: badge award (`shots/award-2.jpg`), Items Obtained (`shots/award-items.jpg`), end screen with "Next gym"; save `sim.gym` = {best 3, got [0,1,2]} after three wins.
- Simulation page: hub with route map (`shots/page-hub.jpg`), Badge Case + gym list (`shots/page-stage.jpg`).

## Win rates (bot challenger driving your player, after balancing)
Strong = Nightmare brain + legendary Thunderhook + Fire Tornado. New = Normal brain, starter racket, no technique.

| Gym | Strong | New player |
|---|---|---|
| 1 Misty (Normal, first to 7) | 6/6 | 5/5 |
| 2 Lt. Surge (Hard) | 6/6 | 0/5 (9-11, 3-7, 3-7, 5-7, 4-7) |
| 3 Sabrina (Hard ×1.05) | 6/6 | - |
| 4 Brock (Expert ×0.95) | 5/5 | - |
| 5 Morty (Expert ×0.95) | 1/5 (7-9, 4-9, 8-10, 9-7, 7-9) | - |
| 6 Pryce (Nightmare ×0.88) | 0/6 (6-11, 3-11, 8-11, 0-11, 8-11, 5-11), measured at ×0.95 | - |
| 7 Blaine (Nightmare ×0.9) | 1/6, measured at ×0.92 | - |
| 8 Clair (Nightmare ×0.9, 2 awakenings) | 1/6 (one 11-5) | - |

Pryce / Blaine were measured one step harder than they ship (last change lowered them); their real rate should be a bit higher.
Control: the same strong challenger beats a plain Nightmare bot 3/4, so the late gyms are "beatable but demanding".

## Frame time (ms per frame incl. GPU finish, median / p95, this PC)
Water 4.8 / 6.2 · Electric 4.6 / 9.1 · Psychic 5.2 / 7.7 · Rock 5.2 / 8.1 · Ghost 5.0 / 7.5 · Ice 5.1 / 8.3 · Fire 5.0 / 14.0 · Dragon 4.4 / 13.3.
Normal island court: 5.9 / 6.5. Fire / Dragon p95 spikes are single frames (likely shader compiles on first fire / awakening).

## Not done / notes
- Elite Four fights: teaser + unlock only (by design).
- Leader models: optional uploads (`gym_misty` .. `gym_clair` on dev.html → Boss models); the themed avatars are used until then.
- No extra web research (your 82 refs were used as mood).
- Pre-existing, not touched: `skillfx.js` `addMat` passes `map: undefined` for lightning bolts → three.js warning "parameter 'map' has value of undefined" (Thunderbolt does it too; the Electric gym now triggers it more often).
- Shot `5-play.jpg` is from before the Ghost tower was brightened.
- Low memory: the harness stopped both dev servers (5180 and 5191) once during the sims; 5191 was restarted for the last checks and stopped after.
