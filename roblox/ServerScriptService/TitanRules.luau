--!nonstrict
-- Founding Titan: wall titans send back every shuttle that runs into one, and heat bursts scorch the other side (src/match.js titanSave, tickHeat)
local Shared = game:GetService("ReplicatedStorage").Shared
local C = require(Shared.Config)
local T = require(Shared.Titans)
local Shot = require(script.Parent.Shot)
local M = {}
function M.setup(m, boss) m.titans = { boss = boss, t = 0, heatT = 5, heats = {}, n = T.ON_DUTY } end
function M.tick(m, dt)
	local W = m.titans
	local B = W.boss
	W.t += dt
	if m.state ~= "rally" then return end
	if B.awk >= 1 and not B.buffs.awaken then m:awaken(B, { mx = 0, mz = 0 }) end
	local n = if B.buffs.awaken then T.N else T.ON_DUTY
	if n ~= W.n then W.n = n; m:emit("titans", { W.t, n }) end
	W.heatT -= dt * (if B.buffs.awaken then 1.6 else 1)
	if W.heatT <= 0 then
		W.heatT = 5 + m.rng:NextNumber() * 3
		local foes = {}
		for _, q in m.actors do if q.team ~= B.team then table.insert(foes, q) end end
		local q = foes[m.rng:NextInteger(1, #foes)].sim
		local x, z = q.x + q.vx * 0.6 + (m.rng:NextNumber() - 0.5) * 1.6, q.z + q.vz * 0.6 + (m.rng:NextNumber() - 0.5) * 1.6
		table.insert(W.heats, { x = x, z = z, t = T.HEAT_T })
		m:emit("heat", { x, z })
	end
	for i = #W.heats, 1, -1 do
		local h = W.heats[i]
		h.t -= dt
		if h.t > 0 then continue end
		table.remove(W.heats, i)
		for _, q in m.actors do
			if q.team ~= B.team and not (q.buffs.armored or q.buffs.berserk) and math.sqrt((q.sim.x - h.x) ^ 2 + (q.sim.z - h.z) ^ 2) < T.HEAT_R then
				q.buffs.scorched = math.max(q.buffs.scorched or 0, 2)
				m:refresh(q)
			end
		end
	end
end
function M.save(m)
	local W, v = m.titans, m.sh.st
	local B = W.boss
	if m.sh.lastTeam == B.team or v.px * B.side < 0.5 or v.py > T.H * 0.95 then return false end
	for i = 1, W.n do
		local x, z = T.at(i, W.t, B.side)
		if (v.px - x) ^ 2 + (v.pz - z) ^ 2 < (if v.py < 3 then T.LOW_R else T.R) ^ 2 then
			-- swatted from hand height, at least 3 m back, to a random spot
			B.sim.power = 0.3
			local h = Shot.compute(m, B, B.side * math.max(3, v.px * B.side), math.clamp(v.py, 1.2, 3.5), v.pz, -B.side * (2.5 + m.rng:NextNumber() * (C.HALF_L - 3.5)), (m.rng:NextNumber() * 2 - 1) * (C.HALF_W - 1.2), false, 0.2)
			h.pf, h.sk, h.titan = false, nil, i
			m:launch(B, h)
			return true
		end
	end
	return false
end
return M
