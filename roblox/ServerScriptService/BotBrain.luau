--!nonstrict
-- Bot decisions, ported from src/bot.js. A bot produces the same kind of input a player sends.
local Shared = game:GetService("ReplicatedStorage").Shared
local C = require(Shared.Config)
local Phys = require(Shared.ShuttlePhysics)
local Sim = require(Shared.PlayerSim)
local Shot = require(script.Parent.Shot)
local abs, max, min, sqrt, clamp = math.abs, math.max, math.min, math.sqrt, math.clamp
local B = {}
B.__index = B
local function hyp(a, b) return sqrt(a * a + b * b) end

function B.new(match, p, level)
	local self = setmetatable({ m = match, p = p, replanT = 0, serveT = 0, lastHit = -1, power = 0, netK = 0, homeX = 0, homeZ = 0, aimX = 0, aimZ = 0, hardFor = -1, jukeSeen = -1 }, B)
	self:setLevel(level)
	return self
end
function B:setLevel(level)
	self.level = level; self.p.level = level
	local T = Shot.tier(level)
	self.tier = T
	self.react = if self.p.wall then 0.05 else T.react[1] - T.react[2] * level
	self.speedMul = min(1, 0.72 + 0.4 * level)
	self.smashChance = if self.p.wall then 0 elseif self.p.smashOnly then 1 else T.smash or min(0.92, level * 1.05)
	self.dashes = level >= 0.3
end

function B:think(dt)
	local m, p, s, d, sh = self.m, self.p, self.p.sim, self.p.d, self.m.sh
	local rnd = m.rng
	local inp = { mx = 0, mz = 0, jump = false, dash = false, swing = false, tap = false, rel = false, skill = false, awaken = false, fx = 0, fz = 0 }
	local hx, hz = m:homeFor(p)
	local gx, gz, urgent, chasing = hx + self.homeX * p.side, hz + self.homeZ, false, false
	local incoming = m.state == "rally" and sh.flying and sh.lastTeam ~= p.team
	if m.state == "serve" then
		if m.server == p then
			self.serveT += dt
			if self.serveT > 0.9 then
				if not self.serveAimed then self.serveAimed = true; self:pickAim(true) end
				inp.swing = self.serveT < 0.97
				if self.serveT > 1 then self.serveT, self.serveAimed = 0, false end
			end
			inp.fx, inp.fz = self.aimX - s.x, self.aimZ - s.z
			return inp
		end
	else
		self.serveT, self.serveAimed = 0, false
	end
	if incoming then
		if sh.hitId ~= self.lastHit then
			self.lastHit, self.plan = sh.hitId, nil
			local T, smashed = self.tier, m.lastKind == "smash"
			self.vsSmash = smashed and T.smashD ~= nil and rnd:NextNumber() < T.smashD[2]
			self.replanT = self.react * (if self.vsSmash then T.smashD[1] else 1)
			self:pickAim(false)
			if smashed and rnd:NextNumber() < (T.smashMiss or 0) then self.vsSmash = false; self.replanT += 0.6 end
			local nd = not p.wall and self:netDrop()
			local miss = nd and rnd:NextNumber() < (T.netMiss or 0.3)
			self.netK = if nd and not miss then T.net or 0 else 0
			self.replanT *= 1 - 0.5 * self.netK
			self.netMissed = miss
			if miss then self.replanT += 0.45 + rnd:NextNumber() * 0.35 end
			self.smashRoll = rnd:NextNumber() < self.smashChance
			self.techRoll = rnd:NextNumber() < 0.5
			self.power = if self.level < 0.3 then rnd:NextNumber() * 0.35 elseif T.steady then 0.42 + 0.08 * rnd:NextNumber() else 0.3 + 0.7 * rnd:NextNumber() * self.level
		end
		local j = sh.st.j
		if ((j and sh.st.jt > j.at) or sh.jumped == sh.hitId) and self.jukeSeen ~= sh.hitId then self.jukeSeen = sh.hitId; self.replanT = max(self.replanT, self.react * 0.8) end
		self.replanT -= dt
		if self.replanT <= 0 then self.plan = self:intercept(); self.replanT = 0.12 end
		local pl = self.plan
		if pl and self:chaser() then
			chasing = true
			gx, gz = pl.x - s.fx * 0.45 + s.fz * 0.2, pl.z - s.fz * 0.45 - s.fx * 0.2
			local dist, left = hyp(gx - s.x, gz - s.z), pl.t - sh.t
			urgent = dist > d.move * max(0.05, left - 0.1)
			if urgent and dist > (if self.vsSmash then 1.2 else 2.2) and s.dashCd <= 0 and (self.dashes or self.vsSmash or rnd:NextNumber() < 0.01) then inp.dash = true end
			local up = d.jump / C.PLAYER_G
			if pl.y > 2.35 and s.ground and left < up + 0.05 and left > up - 0.12 and dist < 1.6 and (self.smashRoll or self.level > 0.6) then inp.jump = true end
			if left < 0.32 and self.hardFor ~= sh.hitId and (self.tier.hardest or p.wall) then
				self.hardFor = sh.hitId
				if not p.wall or rnd:NextNumber() < min(0.9, Shot.wallStage(m.rally) * 0.3) then self:hardestAim(pl) end
			end
			self.wantSmash = ((pl.y > 2.1 or p.smashOnly) and self.smashRoll) or p.arm.verdict or p.arm.splitter
			inp.maxPower = if p.wall then min(0.45, self.power) elseif self.wantSmash then 1 else self.power
			if s.sw <= 1 then
				local lead = if self.wantSmash then d.chargeTime * (0.6 + 0.4 * self.level) else 0.12 + d.chargeTime * self.power
				if self.netMissed then inp.swing = left < -0.14 else inp.swing = left < lead + 0.1 end
				if s.sw == 1 then
					local cd, ct = self:closest()
					if cd < d.reach * 0.95 and ct < 0.07 then inp.swing = false end
					if ct > 0.5 and left < -0.2 then inp.swing = false end
					if self.vsSmash and m:atRacket(p) then inp.rel = true end
				end
			end
		end
		if p.skill ~= "" and not p.buffs.confiscated then
			if p.awk >= 1 and not p.buffs.awaken then inp.awaken = true
			elseif self.techRoll and p.skillCd <= 0 and sh.t > 0.15 then inp.skill = true; self.techRoll = false end
		end
	else
		self.plan, self.wantSmash = nil, false
	end
	if not chasing then gz += (sh.st.pz - gz) * 0.25 end
	local dx, dz = gx - s.x, gz - s.z
	local dl = hyp(dx, dz)
	if dl > 0.15 then local k = min(1, dl / 0.6) / dl; inp.mx, inp.mz = dx * k, dz * k end
	local spd = (if self.plan and self.netK > 0 then self.speedMul + (1 - self.speedMul) * self.netK else self.speedMul) * (if self.netMissed then 0.8 else 1)
		* (if not urgent and not self.plan then 0.7 else 1)
	inp.mx *= spd; inp.mz *= spd
	-- face the aim while swinging, else the net and a little toward the shuttle
	if s.sw == 1 or s.sw == 2 then inp.fx, inp.fz = self.aimX - s.x, self.aimZ - s.z
	else inp.fx, inp.fz = -p.side * 1.6 + (sh.st.px - s.x) * 0.3, (sh.st.pz - s.z) * 0.5 end
	return inp
end

function B:closest()
	local s, st = self.p.sim, self.m.sh.st
	local cx, cy, cz = Sim.hitCenter(s)
	local vx, vz = s.vx + s.dx, s.vz + s.dz
	local best, bt = sqrt((st.px - cx) ^ 2 + (st.py - cy) ^ 2 + (st.pz - cz) ^ 2), 0
	Phys.simulate(st, 0.5, function(x, y, z, t)
		local d = sqrt((x - cx - vx * t) ^ 2 + (y - cy) ^ 2 + (z - cz - vz * t) ^ 2)
		if d < best then best, bt = d, t end
		return nil
	end)
	return best, bt
end
function B:chaser()
	local pl = self.plan
	local me = hyp(pl.x - self.p.sim.x, pl.z - self.p.sim.z)
	for _, q in self.m.actors do
		if q ~= self.p and q.team == self.p.team and hyp(pl.x - q.sim.x, pl.z - q.sim.z) < me - 0.4 then return false end
	end
	return true
end
function B:netDrop()
	local r = Phys.simulate(self.m.sh.st, 4)
	return not r.hitNet and r.x * self.p.side > 0 and abs(r.x) < 3.2
end
function B:intercept()
	local m, p, s, d = self.m, self.p, self.p.sim, self.p.d
	local maxH, nk, t0 = 1.25 + d.reach * 0.85 + d.jump ^ 2 / 48 * 0.9, self.netK, m.sh.t
	local speed = max(0.1, d.move + (if s.dashCd <= 0 then 3 else 0))
	local n, bx, by, bz, bt, hit = 0, nil, 0, 0, 0, false
	Phys.simulate(m.sh.st, 4, function(x, y, z, t)
		n += 1
		if n % 3 ~= 1 or x * p.side <= 0 or abs(x) < 0.4 - 0.2 * nk or y < 0.35 - 0.18 * nk then return nil end
		bx, by, bz, bt = x, y, z, t0 + t
		if y > maxH then return nil end
		if max(0, hyp(x - s.x, z - s.z) - d.reach * 0.6) / speed + 0.05 <= t then hit = true; return true end
		return nil
	end)
	if not bx then return nil end
	local e = (1 - self.level) * self.tier.err * (1 - 0.8 * nk)
	return { x = bx + (m.rng:NextNumber() - 0.5) * e, y = by, z = bz + (m.rng:NextNumber() - 0.5) * e, t = bt, sure = hit }
end
-- The spot that leaves the receivers the least spare time (Nightmare)
function B:hardestAim(pl)
	local m, p = self.m, self.p
	local ox, speed = -p.side, 0.9 * p.d.shot * (1 + 0.62 * (if self.wantSmash then 1 else self.power))
	local foes = {}
	for _, q in m.actors do if q.team ~= p.team then table.insert(foes, { q = q, x = q.sim.x + q.sim.vx * 0.25, z = q.sim.z + q.sim.vz * 0.25 }) end end
	local cands = {}
	for _, depth in { 1.3, 2.6, 4, 5.5, 7, C.HALF_L - 0.5 } do
		for _, z in { -C.HALF_W + 0.5, -3, -1.5, 0, 1.5, 3, C.HALF_W - 0.5 } do
			local x, slack = ox * depth, -1e9
			local est = 0.3 + hyp(x - pl.x, z - pl.z) / (0.55 * speed)
			for _, o in foes do slack = max(slack, est - max(0, hyp(o.x - x, o.z - z) - o.q.d.reach * 0.8) / max(0.1, o.q.d.move)) end
			table.insert(cands, { x = x, z = z, slack = slack })
		end
	end
	table.sort(cands, function(a, b) return a.slack < b.slack end)
	local best = nil
	for i = 1, 4 do
		local c = cands[i]
		local sol = Phys.solveShot(pl.x, pl.y, pl.z, c.x, c.z, speed, 0, 0, { clear = 0.3, g = m.g, coarse = true })
		if sol.err <= 1.2 then
			local slack = -1e9
			for _, o in foes do
				local od = o.q.d
				local maxH, sp, n = 1.25 + od.reach * 0.85 + od.jump ^ 2 / 48 * 0.9, max(0.1, od.move + (if o.q.sim.dashCd <= 0 then 3 else 0)), 0
				Phys.simulate(Phys.new(pl.x, pl.y, pl.z, sol.vx, sol.vy, sol.vz, 0, 0, 0, m.g), 4, function(x, y, z, t)
					n += 1
					if n % 3 == 1 and x * o.q.side > 0 and y >= 0.35 and y <= maxH then slack = max(slack, t - max(0, hyp(x - o.x, z - o.z) - od.reach * 0.8) / sp) end
					return nil
				end)
			end
			if not best or slack < best.slack then best = { x = c.x, z = c.z, slack = slack } end
		end
	end
	best = best or cands[1]
	self.aimX, self.aimZ = best.x, best.z
end
function B:pickAim(serve)
	local m, p, rnd = self.m, self.p, self.m.rng
	local ox, bx, bz, bs = -p.side, 0, 0, -1e9
	for _ = 1, 14 do
		local depth = if serve then 5 + rnd:NextNumber() * 3.2 else 1.6 + rnd:NextNumber() * (C.HALF_L - 2.1)
		local x, z, near = ox * depth, (rnd:NextNumber() * 2 - 1) * (C.HALF_W - 0.6), 99
		for _, q in m.actors do if q.team ~= p.team then near = min(near, hyp(q.sim.x - x, q.sim.z - z)) end end
		local score = near * (self.tier.hunt or 0.4 + self.level) + rnd:NextNumber() * (if self.tier.steady then 1 else 2.5)
		if score > bs then bx, bz, bs = x, z, score end
	end
	local e = (1 - self.level) * 1.4
	self.aimX, self.aimZ = bx + ox * (rnd:NextNumber() - 0.3) * e, bz + (rnd:NextNumber() - 0.5) * e
end
B.clamp = clamp
return B
