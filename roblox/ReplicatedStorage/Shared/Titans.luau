--!strict
-- The Rumbling: where each wall titan walks. A pure function of time, so the server and every screen agree (src/titans.js)
local C = require(script.Parent.Config)
local LANES = { 0.05, 0.62, 0.35, 0.85, 0.2, 0.72, 0.5, 0.95, 0.12, 0.42 }
local M = { H = 11, R = 3, LOW_R = 5.4, SPEED = 1.35, ON_DUTY = 9, N = 10, HEAT_R = 2.2, HEAT_T = 1.1 }
-- titan i (1..10) at time t on side s: x, z, walking direction along z
function M.at(i: number, t: number, s: number): (number, number, number)
	local W = C.HALF_W - 0.6
	local n = i - 1
	local z0 = -W + ((n * 0.37 + 0.15) % 1) * 2 * W
	local u = ((if n % 2 == 1 then 3 * W - z0 else z0 + W) + M.SPEED * t) % (4 * W)
	local x = s * (1.4 + LANES[i] * (C.HALF_L - 1.8))
	if u < 2 * W then return x, -W + u, 1 end
	return x, 3 * W - u, -1
end
return M
