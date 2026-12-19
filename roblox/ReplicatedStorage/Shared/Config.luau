--!strict
-- Rules and tuning shared by server and client. Units are metres and seconds (1 m = 3 studs on screen).
local M = {
	COURT = 1, -- size of the court in this match: set through M.court, never by hand
	STUDS = 3, TICK = 1 / 60,
	HALF_L = 9, HALF_W = 5, NET_H = 1.55, ARENA_X = 21.6, ARENA_Z = 14.6, CEILING = 18,
	G = 13, DRAG = 0.05, MAGNUS = 0.08, SPIN_DECAY = 0.6, MAX_APEX = 5, SWERVE_SPEED = 8,
	PLAYER_G = 24, BODY_R = 0.32, SWING_ACTIVE = 0.17, TAP = 0.14,
	SMASH_DIVE = 60, CAMP_DIST = 2.2, CAMP_SPEED = 0.72, NET_RULE = 0.5,
	SHUTTLE_SCALE = 3.75, INTRO_T = 1.6, POINT_T = 1.8, SERVE_LIMIT = 15,
	MAX_REWIND = 24, -- ticks (0.4 s) a late hit may look back
	SNAP_EVERY = 2, -- ticks between state snapshots (30 per second)
	INPUT_HISTORY = 8,
	TEAM = { Color3.fromHex("#3d8bff"), Color3.fromHex("#ff4d6d") },
	HOMES = { { { 5.2, 0 } }, { { 6.2, 2.4 }, { 6.2, -2.4 } }, { { 6.8, 3 }, { 6.8, -3 }, { 3.2, 0 } }, { { 6.8, 3.4 }, { 6.8, -3.4 }, { 7, 0 }, { 3.2, 0 } } },
	-- Robux developer product ids for the Pass page's Premium / Premium Plus box. The box stays hidden until both exist (owner 2026-12-19).
	PASS_PRODUCTS = { premium = nil :: number?, plus = nil :: number? },
	PRICES = { spin = 250, spin10 = 2250, lucky = 1200, scroll = 600, scroll10 = 5400 },
	-- Summon cutscene + luck dice + finishes: THE tuning table for Phase A (docs/prompts/PROMPT_SNIPE.md). Shared/Luck.luau does the maths.
	SUMMON = {
		-- Luck dice: how many dice (weight), each die's face (weight), faces added up = LUCK xN for that pull (x10 = one roll for all ten).
		dice = { count = { [2] = 70, [3] = 30 }, face = { [2] = 35, [3] = 25, [4] = 18, [5] = 13, [6] = 9 } },
		-- LUCK xN multiplies the weight of every rarity from this tier up (1 uncommon, 2 rare, 3 epic). The boosted weights are first divided by a
		-- number Luck.luau solves at load so the AVERAGE pull keeps the old drop rates: luck moves odds around, it never prints free rares.
		boostFrom = { weight = 2, daily = 2, lucky = 3, scroll = 2 },
		-- Finish on a racket pull (cosmetic look + a tiny match payout bonus while that racket is equipped). Rolled rainbow first.
		finish = { rainbow = { oneIn = 200, payK = 0.05 }, shiny = { oneIn = 20, payK = 0.02 } },
		-- Smash Summon (docs/prompts/FIX_PHASE_A.md): the player hits the birdie. A PERFECT hit adds one extra die with face `face`.
		-- `rate` = the share of PERFECT hits Luck.luau assumes when it solves the base, so the AVERAGE odds stay what the ODDS popup says.
		perfect = { face = 2, rate = 0.35 },
		-- timing windows (seconds off the ideal moment) and the toss
		smash = { perfect = 0.08, great = 0.18, toss = 1.7, ring = 1.15, auto = 3, earliest = 0.3 },
		-- White layer VFX (PROMPT_SNIPE white layer method): image ids of the 4x4 flipbooks drawn by C:/RobloxProject/tools/vfx/white_layers.py
		-- (models/export/vfx/vfx_<effect>_<layer>.png). 0 = not uploaded yet: the cutscene keeps its built-in starburst until all four are set.
		vfx = {
			impact = { glow = 0, rim = 0, mid = 0, core = 0, size = 9 },
			burst = { glow = 0, rim = 0, mid = 0, core = 0, size = 16 },
		},
		bars = 0.06, -- letterbox height (share of the screen, top and bottom); none on phones held upright
		-- seconds
		t = {
			bars = 0.15, word = 0.5, slowA = 0.35, slowB = 0.3, hitstop = 0.15, dieGap = 0.3, dieLand = 0.28, total = 0.45,
			cruise = 0.35, gate = 0.4, maxPower = 0.7, land = 0.45, rise = 0.35, shake = 0.34, shakeMax = 1.6, finish = 0.6,
			tension = 0.45, crack = 0.45, charge = 0.75, burst = 0.5, bigWord = 0.5, letter = 0.035, black = 0.3, showOff = 6,
			tenDrop = 0.08, tenCrack = 0.24, clickAfter = 1,
		},
	},
}
-- Bosses and big parties play on a larger court. Every match calls this before it ticks.
function M.court(k: number)
	if k ~= M.COURT then M.COURT, M.HALF_L, M.HALF_W = k, 9 * k, 5 * k end
end
return M
