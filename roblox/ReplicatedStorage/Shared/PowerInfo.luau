--!strict
-- Event Horizon and Cupidium: every number and text of their powers (src/match.js:104-138, src/cupidracket.js, src/rackets.js:30-49)
local M = {}
M.HZ = { CD = { 10, 9, 8, 7, 6.5 }, TIDAL = { 0, 1.5, 3, 4.5, 6 }, TIDAL_PULL = 0.5, TIDAL_SHORT = 0.72, PHOTON_R = 1.7, PHOTON_SPEED = 1.3, PHOTON_N = 2, PHOTON_GAP = 3, ORBIT = 24,
	SLING_CD = 12, SLING_WIN = 0.9, SLING_REACH = 1.5, SLING_SPEED = 1.1, DIL_CD = 18, DIL_TICKS = 90, DIL_K = 0.6, MASS_DV = 1.5, MASS_MAX = 5, GC_STEP = 0.02, GC_MAX = 0.2,
	CINE = 3.2, DUR = 10, THRONE_BH = 2, THRONE_PH = 1, PULL = 0.4, OFF = 8, FILL_HZ = 0.12, FILL_PS = 0.1, FILL_HIT = 0.03 }
M.CU = { HEARTS = 3, SAVE_POWER = 0.55, LOVE_T = 2, LOVE_K = 0.8, STRING_T = 1, STRING_K = 1.25, STEAL = 0.5, STEAL_MAX = 3, KISS_CD = 15, ROSE_T = 5, ROSE_R = 0.8,
	BLOOM_CD = 20, BLOOM_R = 1, RUSH_T = 3, FIVE = 5, FIVE_K = 1.15, GOD = 10, ARROW = 20, BIG_REACH = 1.4 }
M.POWERS = {
	horizon = {
		{ rank = 0, name = "Black Hole", text = "A shot about to land in your court falls into a black hole and is fired straight back. Cooldown 10 s at R1, 9 s at R2, 8 s at R3, 7 s at R4, 6.5 s at R5." },
		{ rank = 1, name = "Tidal Lock", text = "Your smashes leave a gravity well where they land. Every return your opponents hit while it is up is dragged short, toward the well. It lasts 1.5 s at R2, 3 s at R3, 4.5 s at R4, 6 s at R5." },
		{ rank = 2, name = "Photon Sphere", text = "An opponent's smash that passes close to you is caught in a half orbit around you, then slung back 30% faster at the most open spot of their court. Twice per point, 3 s apart." },
		{ rank = 2, name = "Gravity Slingshot", text = "For 0.9 s your reach grows by 1.5 m: the shot is pulled to your racket, and that return flies 10% faster. 12 s cooldown.", key = "power1" },
		{ rank = 3, name = "Time Dilation Field", text = "For 1.5 s your opponents' shots move 40% slower while they are on your side of the net. 18 s cooldown.", key = "power2" },
		{ rank = 3, name = "Mass", text = "Every hit you make in a rally adds a stack (5 at most). Every other shot plunges harder past the net with each stack, and still lands where you aimed." },
		{ rank = 4, name = "Galactic Core", text = "The shots between your Mass shots fly 2% faster for every hit you made this rally (20% at most). The black hole in your racket grows with it." },
		{ rank = 4, name = "Schwarzschild Throne", text = "Domain expansion. Hits, black holes and photon catches fill it. For 10 s of rally time your black hole recharges in 2 s, Photon Sphere has no limit (1 s apart), and opponents are 25% slower with 15% weaker shots that bend toward you. Afterwards your Event Horizon powers are off for 8 s and you are 30% slower for 3 s.", key = "throne" },
	},
	cupidium = {
		{ rank = 0, name = "Rose Garden", text = "Every second smash plants a thorn rose where it lands, for 5 s. Opponents within 0.8 m of it are 30% slower." },
		{ rank = 0, name = "Full Bloom", text = "Every rose on the court bursts. Opponents within 1 m of one are rooted for 0.7 s (they can still swing). Your team runs 15% faster for 3 s. 20 s cooldown.", key = "power2" },
		{ rank = 1, name = "Red String of Fate", text = "Each time an opponent hits toward your side, a red string runs from your hand to where the shot will land. For 1 s you run 25% faster toward it." },
		{ rank = 2, name = "Steal Your Heart", text = "Each point you win takes 0.5 of every stat from the player who lost it and gives it to you (3 stacks at most, ±1.5). Each point you lose gives one stack back. Resets every game." },
		{ rank = 2, name = "Thorned Kiss", text = "Your next shot leaves a trail of rose petals. Whoever returns it is 30% slower for 1 s, and a thorn rose grows where they stood. 15 s cooldown.", key = "power1" },
		{ rank = 3, name = "Heart Containers", text = "Every PERFECT hit fills a heart (3 at most). When a shot is about to land in your court and you can't reach it, a heart breaks and the shuttle is fired back at the most open spot as a heart arrow. The player it flies at is Lovestruck for 2 s or until they hit: that hit is 20% slower." },
		{ rank = 4, name = "Cupid's Arrow", text = "PERFECT hits in a row in one rally: 5 = your next shot is 15% faster; 10 = golden wings, and that shot ignores the extra reach opponents get against fast shots; 20 = an arrow from the sky makes your racket head giant (+40% reach) until the rally ends. Any other hit resets the streak." },
	},
} :: { [string]: { { rank: number, name: string, text: string, key: string? } } }

-- Photon Sphere: where the shuttle is while it circles the holder. k: 0 caught, 1 let go.
export type Orbit = { cx: number, cz: number, r: number, a0: number, d: number, y0: number }
function M.orbit(O: Orbit, ex: number, ey: number, ez: number, k: number): (number, number, number)
	k = math.clamp(k, 0, 1)
	local a, e = O.a0 + O.d * math.pi * k, O.a0 + O.d * math.pi
	return O.cx + O.r * math.cos(a) + (ex - O.cx - O.r * math.cos(e)) * k, O.y0 + (ey - O.y0) * k, O.cz + O.r * math.sin(a) + (ez - O.cz - O.r * math.sin(e)) * k
end
return M
