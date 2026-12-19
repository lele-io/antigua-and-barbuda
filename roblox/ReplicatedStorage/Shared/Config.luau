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
		-- timing windows (seconds off the ideal moment) and the toss. The SERVER grades the hit from its own clock: the client says when
		-- the toss starts ("toss") and when the player pressed (the "summon" / "scroll" request); the server compares the gap between the
		-- two arrivals with `toss` (network delay cancels out, `jitter` is extra slack for uneven delay). The client's own grade is ignored.
		smash = { perfect = 0.08, great = 0.18, toss = 1.7, ring = 1.15, pulses = 3, auto = 3, earliest = 0.3, jitter = 0.04, expire = 12 },
		-- White layer VFX (PROMPT_SNIPE white layer method): IMAGE ids of the 4x4 flipbooks drawn by C:/RobloxProject/tools/vfx/white_layers.py
		-- (uploaded as decals, ids in C:/RobloxProject/models/export/vfx/SummonVfxIds.luau, resolved to their images in Studio 2026-12-19).
		vfx = {
			impact = { glow = 80030703883491, rim = 129682558590665, mid = 101347601191816, core = 98201685006047, size = 9 },
			burst = { glow = 139178917176392, rim = 87021922691473, mid = 116998781090546, core = 87087499080680, size = 16 },
		},
		bars = 0, -- letterbox height (share of the screen, top and bottom). 0: the summon is full screen (FIX_PHASE_A2 item 1)
		duck = 0.3, -- lobby audio volume during the summon (share of its own volume); `hush` during the silence before the reveal
		hush = 0.05,
		-- the summon's look (docs/prompts/FIX_SUMMON_LOOK.md items 1 and 6): its own grade and bloom for the whole cutscene; from the
		-- orb on the air thickens, the sky takes `skyTint` of the rarity colour and the exposure drops by `exposure`.
		-- Props within `near` studs of the camera are hidden (parts bigger than `nearMax` studs across never are). The lobby's merged prop
		-- meshes (`props`: the court with its lanterns, the stalls, the board, the shrine with the lanterns at the foot of its stairs) are
		-- hidden as a group within `nearProps` studs: they stood ~15 studs from the start / crouch cameras and still filled half the
		-- frame. Every court shot faces away from the shrine, so only its lanterns ever showed.
		look = {
			contrast = 0.15, saturation = 0.25, brightness = -0.05, bloom = 0.4, bloomAt = 0.95,
			airDensity = 0.42, skyTint = 0.4, exposure = -0.6, near = 6, nearMax = 40,
			props = { "I2Court", "I2Stalls", "I2Board", "I2Shrine" }, nearProps = 20,
		},
		-- seconds (docs/specs/summon_shots.md has the whole time-coded table)
		t = {
			bars = 0.15, crouch = 0.25, rise = 0.4, bow = 0.45, hitstop = 0.08, swipe = 0.18,
			luckIn = 0.3, dieGap = 0.16, dieLand = 0.22, slam = 0.25, diceOut = 0.16,
			flight = 0.75, perArch = 0.08, flightMax = 1.25, maxPower = 0.35,
			tapIdle = 1, tapMin = 0.16, silence = 0.4, letter = 0.06, line = 0.3,
			-- per tier 0..6 (Common .. Transcendent): upgrade effect length, burst A starburst, silhouette, when the buttons show
			fx = { 0.4, 0.4, 0.5, 0.7, 1.1, 1.3, 1.5 },
			burstA = { 0.4, 0.45, 0.5, 0.6, 0.75, 0.8, 0.9 },
			ghost = { 0.3, 0.35, 0.4, 0.5, 0.6, 0.7, 0.8 },
			buttons = { 1.2, 1.4, 1.6, 1.8, 2.1, 2.2, 2.3 },
			tenDrop = 0.06, tenCrack = 0.16, showOff = 6,
		},
	},
}
-- Bosses and big parties play on a larger court. Every match calls this before it ticks.
function M.court(k: number)
	if k ~= M.COURT then M.COURT, M.HALF_L, M.HALF_W = k, 9 * k, 5 * k end
end
return M
