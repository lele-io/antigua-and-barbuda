# Snipe For Animals: timing breakdown (reference for the Pokémon Season catch sequence)

Source: owner's recording `video/snipe-for-animals.mp4` (8:46, 1920×1072, 60 fps; not committed).
Frames (not committed, `.gitignore`): `video/frames/f_0001..1052.jpg` = 1 frame every 0.5 s (f_N = second (N-1)/2);
`video/frames/catch_1..6/` = 6 fps around each catch. Study only: copy timing, camera and readability, never their art, text or sounds.

## The six catches in the video
| # | Video time | Result | Path | Shot → reveal |
|---|---|---|---|---|
| 1 | 0:27.7-0:43 | Mushroom Man, Common, 1 in 3 | short (no launch) | ~8.5 s |
| 2 | 3:36-3:51 | Rainbow Lion, 1 in 30 | long (sky launch) | ~12 s |
| 3 | 5:16-5:31 | Gorilla, Epic, 1 in 160, LARGE | medium (no launch, odds climb) | ~13 s |
| 4 | 5:44-5:55 | peacock, 1 in 140, BIG | short-medium | ~10 s |
| 5 | 6:39-7:01 | Rainbow Tiki Man, 1 in 32, BIG | long (sky launch) | ~15 s |
| 6 | 7:48-8:05 | Rainbow Tapir | long (sky launch) | ~14 s |

So suspense scales with the result: a common reveals in ~8 s, an epic ~13 s, a top tier ~15 s (the launch adds ~2.5 s).
Shown before the reveal: the odds ("[1 in N]") roll up while you wait, and the higher they climb, the longer it lasts.

## Beat by beat (T = seconds after the shot; catch 1 = common, catch 3 = epic, catch 5 = top tier)
| T | What happens | Common | Epic | Top |
|---|---|---|---|---|
| -5..0 | Aim: scope view (black ring, crosshair), "SHOOT AN ANIMAL!" top centre, zoom bar left, zone name under the title (changes as you zoom: Farm / Forest / Savanna / Jungle). In catch 1 the aim is not scoped (plain third person). | yes | yes | yes |
| 0.0 | Fire: hard cut to third person beside the shooter, white starburst flash over half the screen, then shards. | 0.25 s | 0.5 s | 0.5 s |
| 0.25-0.5 | Ink crescent swipe across the screen (the transition, never a fade). "Luck x1" big in the centre, then it flies to top centre. | yes | yes | yes |
| 0.5-2.0 | Luck dice: 2-3 dice tumble in one at a time (~0.25 s apart), each pops a small multiplier (x6, x4 / x5, x6, x3). | 2 dice | 3 dice | 3 dice |
| 2.0-2.5 | The small multipliers merge into one big rainbow number in the centre (x24 / x90), counting up. | yes | yes | yes |
| 2.5-3.5 | The total slams into the top label ("Luck x24") with a flash; the dice drop away. | 1 s | 1 s | 1 s |
| 3.5-5.0 | Bullet cam: low behind the bullet, world rushing past, zone name ticks over every 0.3-0.5 s, a big red "MAX RANGE" word flies across. | 0.75 s | 1.5 s | 1.5 s |
| ~5.0 | Hit: white flash on the animal, then white CUBES burst toward the camera and fill the screen. | 0.75 s | 1 s | 1 s |
| 5.5-6.5 | Cubes clear: the egg in close-up (~1/4 screen height), light rays turning behind it, "[1 in N]" above. | 1 in 3, no change | starts 1 in 16 | starts 1 in 8 |
| 6.5-9.0 | Odds climb: "BIG!" / "LARGE!" slams in from the side with overshoot, the egg scale-punches, and the odds roll up (16 → 19 → 49 → 64 → 85 → 139 → 160), a new number every ~0.25 s, each with a louder tick. The egg rocks. The egg changes colour on size steps (dark → light). | skipped | ~4 s | ~1.5 s |
| 9-11.5 | Tension: camera eases back, rays turn black and white, egg bobs. Heartbeat drum every ~0.4 s. | - | ~1 s | ~2.5 s |
| (11.6-14.2) | Top tier only: egg launches into the sky on a smoke trail, music near silent, high riser. (We don't copy the launch; ours = the ball rises a little, shakes harder, glows.) | - | - | 2.5 s |
| reveal | White-out flash 0.25 s → the creature fades in as a ghost silhouette, then full colour. Loudest hit of the catch. | at 9.5 | at 14.75 | at 14.2 |
| reveal +0.5..1.5 | Name typed letter by letter (MUSHR → MUSHROOM → MUSHROOM MAN, ~0.25 s per step), then rarity under it, then "+$X/s", then the size tag, each ~0.3 s apart. Light rays + sparkles keep moving. "CLICK TO CONTINUE" small at the bottom. | yes | yes | yes |
| hold | Holds until clicked (they held 5-7 s). Rays keep turning, the creature idles. | | | |
| exit | Short fade to black (~0.25 s), back in the lobby. | | | |

## What pops up and where
- One thing to read at a time, big, top centre or centre. Odds text above the egg; size tag ("BIG", "LARGE") under it and slammed from the side.
- Numbers never jump: luck counts x3 → x6 → x24; odds roll in steps; money shows as "+$X/s".
- Rarity colours: the name is white, the rarity line is colour coded (Common grey, Epic purple), the rainbow (mutation) names are animated rainbow text.
- Every change has a sound on the same frame (dice, merge, slam, zone tick, MAX RANGE, each odds step, each reveal line).
- Loudness builds to the reveal and drops to near silence just before it.

## Camera and HUD
- Aim: scope (black vignette circle) with crosshair; zoom bar on the left (W/S); zone name under the title.
- During the catch the HUD is hidden except the luck label top centre (and the zone name under it during the bullet cam).
- Hub HUD (between catches): range bar + "NEXT: <zone>" top centre, money left, LEAVE red button bottom centre, shop / index / pass buttons down the left side. Popups (Gun Shop, Animal Index, Pass) are centred chunky panels.
- The catch stays in the real map the whole time (no separate scene).

## How this maps onto our throw → shake → catch (proposed, for your OK)
Their sniper shot = our ball throw; their egg = our closed ball; their dice luck = our ball's luck (fixed per ball, so we show "Luck ×2.5" once instead of rolling dice).
| T | Ours | Common | Epic | Legendary+ |
|---|---|---|---|---|
| 0 | Release: arm follow-through, ball spins off with its tier trail, whoosh. Camera follows the ball (our "bullet cam"), biome name ticks as it crosses borders, "MAX RANGE" if at the ball's limit. | flight time | flight time | flight time |
| hit | 60 ms hit-stop, impact stars, the Pokémon squashes, light beam pulls a shrinking silhouette into the ball, ball snaps shut and bounces. "1 in N" appears big above it. | 0.6 s | 0.6 s | 0.6 s |
| shakes | 1-3 wobbles, each tilts further with a higher click. Size / variant tags slam in from the side between shakes ("LARGE ×1.5", "SHINY ×5"). | 1 shake, ~1 s | 2-3 shakes + darker screen edges, music dips, ~3 s | 3 shakes, slow-mo, camera push-in, heartbeat, ball glows in the tier colour, odds text pulses, ~5 s |
| result | Catch: click + star burst, white flash, the Pokémon pops out of the ball briefly (silhouette → colour), name typed, tier line, then payout counting up with multipliers stacking one by one, confetti in the tier colour. Break free: ball bursts, Pokémon hops out and shakes itself off, "womp". | ~2 s | ~3 s | ~4 s + hub banner |
| hold | Click (or 2.5 s auto) to continue for Epic+; Common/Rare auto-continue so fast catching stays fast. | | | |

Totals: Common ~4 s after the hit, Epic ~7 s, Legendary+ ~10 s (theirs ~8 / 13 / 15 including their bullet cam and dice).
