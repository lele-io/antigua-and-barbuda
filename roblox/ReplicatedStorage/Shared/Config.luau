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
	PRICES = { spin = 250, spin10 = 2250, lucky = 1200, scroll = 600, scroll10 = 5400 },
}
-- Bosses and big parties play on a larger court. Every match calls this before it ticks.
function M.court(k: number)
	if k ~= M.COURT then M.COURT, M.HALF_L, M.HALF_W = k, 9 * k, 5 * k end
end
return M
