# Pokémon Season: feel notes from the reference recording

Source: owner's 8:46 recording of a "catch creatures from range" Roblox game, frames `video/frames/f_0001..1052.jpg`
(1 frame / 0.5 s) + `catch_1..6/` (6 fps around each catch). Second-by-second catch timings are in `notes.md`.
These notes are for pacing and feel only: our UI, text, art and numbers are our own.

## 1. The hit → luck → reveal → reward moment

What the frames show, in order (T = seconds after the shot):

| T | Beat | Why it works |
|---|---|---|
| 0 | Shot: hard cut to a side view of the shooter, a white burst fills half the screen. | The input gets an instant, huge answer. |
| 0.25-2 | Luck: a big "Luck x1" label, then 2-3 dice tumble in ~0.25 s apart, each pops a small multiplier. | Several small wins before the real result. |
| 2-3.5 | The multipliers merge into one big number that counts up, then slams into a label at the top. | A count-up plus a slam turns a number into an event. |
| 3.5-5 | Projectile cam: the area name ticks over as it flies; a big "MAX RANGE" word crosses the screen. | Shows how far you reach, which is the progression stat. |
| ~5 | Hit: white flash, white blocks burst at the camera. | A clean wipe into the reveal scene. |
| 5.5-9 | The closed container in close-up with light rays behind it. "[1 in N]" above it climbs in steps (16 → 64 → 160), a new number every ~0.25 s, each with a tick. Size tags ("BIG", "LARGE") slam in from the side. | The odds go up while you watch. It's the main suspense device. |
| 9-11.5 | Tension: camera eases back, rays turn black and white, heartbeat ~every 0.4 s. | A quiet gap before the payoff. |
| (top tier) | The container launches into the sky for ~2.5 s. | Extra length only for the best results. |
| reveal | White-out 0.25 s → silhouette → full colour. Name typed in steps, then the rarity line, then "+$X/s", then the size tag, ~0.3 s apart. "Click to continue" small at the bottom. | One line at a time, each readable. |
| hold | Holds until clicked (players held 5-7 s). | The player decides when it ends. |
| exit | ~0.25 s fade, back in the hub; the new creature is already walking in the pen. | You see the reward in the world right away. |

Total length scales with the result: common ~8 s, epic ~13 s, top tier ~15 s.

Two important rules the frames show:
- **Every hit pays.** No shot in the video failed. Hitting a creature always gives a result, rolled from that area's table (with luck). The creature you hit is only the target: they hit a pig and got a "Mushroom Man". The "1 in N" is how rare the result is, not a chance to fail.
- **Shots are free and unlimited.** The gun is equipment; better guns raise luck and range. Nothing is used up.

## 2. Progress toward the next area

- The top centre of the hub always shows the Range number and a bar "NEXT: <area> current / needed". The number ticks up live while training (about every 0.5 s at the dummy).
- Training is idle-ish: the player stands at a dummy and it fires automatically. Range rises with no clicking. Early on it's ~+10 per second, later ~+20 per second.
- Pace in this recording (a fairly fresh account):
  - Range 103 at 0:48.
  - Area 2's gate (750) reached at ~2:02.
  - Range ~2.1K at 3:10.
  - ~3.2K at 6:10, when the next "NEXT" is the 4th area.
  - So area 2 came in a couple of minutes; later gates need hundreds of times more.
- Entering a new area: a big card "<AREA> / NEW ZONE" for ~1.5 s, plus a portal you walk through.
- A gate that isn't open shows a countdown or progress text on the barrier itself.

## 3. Income and big numbers

- An income bubble floats over every player in the hub ("$96/s", later "$21.8K/s", "$42.1K/s"), so you see who's rich.
- Pen creatures each show their own "+$X/s".
- Money and income use K / M / B with 1-3 significant figures ("2.35K", "21.8K/s", "$140M").
- Pen upgrades are signs in the world ("10 > 12" slots, price under it), not hidden in menus.
- The creature list has one obvious "Equip Best" button at the bottom.

## 4. What makes small moments feel good

- Every number counts up; none jumps.
- Every change has a sound on the same frame (dice, merge, slam, each odds step, each reveal line).
- Loud build-up, then near silence just before the reveal.
- Small pop-ups only at the edges during the hub (x2 boost icon, "+range"), never blocking the middle.
- Purchases unlock in place: a new gun shows up in hand at once with a muzzle effect.
- Free chest sparkling in the world with a "FREE" sign pulls you over (theirs asks for a social action; ours should be a plain timer).
- Shop cards are wide, few per row, with star ratings and the range number big on the card.

## 5. Suggestions for our design

1. **Make every hit a catch** (strongly suggested). In the reference a hit always pays, and suspense comes from the odds climbing, not from failing. Keep the 1-3 shakes and click as the reveal, with the odds rising per shake.
   - Ours today rolls whether you catch the Pokémon you hit. A 1-in-1,000 legendary would then fail 999 times in 1,000, and every miss costs a ball.
   - Option A (closer to the reference): the hit Pokémon is a target, and the roll picks what's inside from that biome's table.
   - Option B: you always get the Pokémon you hit. Its rarity is set at spawn and shown on its nameplate, so rare ones are rare to *find*, not to catch. Break-free stays only as a short fake-out before the click.
2. **Balls are not used up.** Ball tiers act like guns (luck + range); throws are unlimited. Otherwise "the ball is used up either way" plus failed rolls feels like a punishment.
3. **Show the odds climbing** during the shakes: start with the species' base odds, then multiply in size, then variant, so "1 in 200" becomes "1 in 4.2K" on screen.
4. **Training:** holding the throw button at a Training Target auto-throws, and Range ticks up live in the top bar. Clicking every throw for hours is tiring.
5. **Hub top bar:** Range + "NEXT: <biome> x / y" bar, always visible.
6. **Income bubble** over each player and each Ranch Pokémon, as in the design.
7. **Ranch slot upgrades** as signs at the Ranch.
8. **Pace check:** the reference reaches area 2 in ~2 minutes. Our target of ~10 minutes is slower; fine for a longer season, but the first catch should come within a minute.
9. **Reveal length:** common ~6-8 s, rare ~10 s, legendary+ ~13-15 s, held until click. Commons should also be skippable with a second click so farming doesn't drag.
