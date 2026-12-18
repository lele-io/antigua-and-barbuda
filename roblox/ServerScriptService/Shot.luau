--!nonstrict
-- Turns a validated hit into a launched shot. Port of computeShot0 in src/match.js:1840-2038.
local Shared = game:GetService("ReplicatedStorage").Shared
local C = require(Shared.Config)
local Phys = require(Shared.ShuttlePhysics)
local Tech = require(Shared.Techniques)
local Powers = require(script.Parent.Powers)
local Abil = require(script.Parent.Abil)
local Tiers = require(Shared.Data.BotTiers)
local clamp, abs, max, min, sqrt = math.clamp, math.abs, math.max, math.min, math.sqrt
local M = {}

function M.tier(level)
	return if level < 0.25 then Tiers.easy elseif level < 0.35 then Tiers.normal elseif level < 0.7 then Tiers.hard elseif level < 0.95 then Tiers.expert else Tiers.nightmare
end
function M.wallStage(r) return if r < 1500 then 0 elseif r < 2000 then 1 else 2 + (r - 2000) // 1000 end

local function receiver(match, team, x, z)
	local best, bd = nil, 1e9
	for _, q in match.actors do
		if q.team ~= team then
			local d = sqrt((q.sim.x - x) ^ 2 + (q.sim.z - z) ^ 2)
			if d < bd then best, bd = q, d end
		end
	end
	return best
end

-- fx, fy, fz: contact point. closeness: 0 = centre of the racket, 1 = edge of reach
function M.compute(match, p, fx, fy, fz, aimX, aimZ, serving, closeness)
	local rng: Random, arm, buffs, d = match.rng, p.arm, p.buffs, p.d
	local NET = Phys.cut(not serving and Abil.netCut(p))
	local function take(k) if not serving and arm[k] then arm[k] = nil; return true end; return false end
	local W = not serving and match.pw.any and Powers.tidal(match, p)
	if W then aimX, aimZ = aimX * 0.72, aimZ + (W.z - aimZ) * 0.5 end
	local bot, g = p.kind == "bot", match.g
	local ox = -p.side
	local smashBoss = p.smashOnly and not serving
	local flow = buffs.flow or buffs.infinity or buffs.asura
	local c = if serving then 0 elseif smashBoss then 1 else p.sim.power
	local smash = not serving and (smashBoss or arm.splitter or arm.verdict or (c >= 0.5 and fy >= (if arm.meteor then 1.9 else 2.15))) and true or false
	local camping = not serving and not p.boss and abs(p.sim.x) < C.CAMP_DIST and rng:NextNumber() < C.NET_RULE
	if smash and camping and rng:NextNumber() < C.NET_RULE then smash = false end
	if p.wall then smash = false end
	if flow then closeness = 0 end
	local sk: string? = nil
	local spark = take("spark")
	if spark then closeness = 0 end

	local tx, tz = clamp(aimX * ox, 0.9, C.HALF_L - 0.25) * ox, clamp(aimZ, -C.HALF_W + 0.25, C.HALF_W - 0.25)
	local dashing = p.sim.dashT > 0
	local err = if bot then 0.06 + 0.4 * closeness ^ 2 + (if dashing then 0.2 else 0) + (if smash then 0.15 else 0)
		else 0.03 + 0.12 * closeness ^ 2 + (if dashing then 0.06 else 0) + (if smash then 0.04 else 0)
	local a, r = rng:NextNumber() * math.pi * 2, rng:NextNumber() * err
	tx += math.cos(a) * r; tz += math.sin(a) * r
	local TF = not serving and match.pw.any and Powers.throneFoe(match, p)
	if TF then -- every shot bends toward the owner of the throne
		tx += (TF.sim.x - tx) * 0.4; tz += (TF.sim.z - tz) * 0.4
		tx = (if tx ~= 0 then math.sign(tx) else ox) * max(0.9, abs(tx))
	end
	local drop = c == 0 and abs(tx) < 3.2 and not camping
	local T = M.tier(p.level or 0.5)
	local speed = 0.9 * d.shot * (1 + 0.62 * c) * (if smash then 1.06 else 1) * (if drop then 0.72 else 1)
	if smash and bot then speed *= T.smashSpeed * (if smashBoss then 0.94 else 1) end
	if camping and not smash then speed *= 1 - (1 - C.CAMP_SPEED) * C.NET_RULE end
	if p.behind then speed *= 0.7 end -- wall titans swat softly: point-blank returns could not be reached
	if p.wall then
		local n = match.rally
		speed *= min(1.6 + 0.15 * M.wallStage(n), 2.6, 0.75 + min(n, 57) * 0.007 + max(0, n - 57) * 0.0005)
	end
	local function boost(id, k) if take(id) then speed *= k; sk = sk or id end end
	boost("flame", 1.25); boost("thunder", 1.18)
	if not serving then speed *= Abil.speed(match, p) end
	if spark then speed *= 1.3; sk = "spark" end
	if smash then
		if arm.meteor then boost("meteor", 1.25); buffs.meteor = nil; match:refresh(p) end
		boost("splitter", 1.15); boost("verdict", 1.2)
		if match:wheelTurns(p) >= 2 then speed *= 0.82 end
	end
	if p.rushT > 0 and not serving then speed *= 1.25; sk = sk or "rush" end
	local core = 1
	if not serving and match.pw.any then
		core = Powers.core(p)
		speed *= (p.fling or 1) * core * Powers.heartSpeed(match, p)
	end
	local ora = take("ora")
	if ora then speed *= 1.25; sk = "ora" end
	local cyc = take("cyclone")
	if cyc then speed *= 1.1; sk = sk or "cyclone" end
	local hidden = take("phantom")
	if hidden then sk = sk or "phantom" end
	if take("darkness") then hidden = true; speed *= 1.15; sk = sk or "darkness" end
	boost("quake", 1.15); boost("deathbeam", 1.45)
	local hyp = take("hypnosis")
	if hyp then hidden = true; sk = sk or "hypnosis" end
	local decoys = take("hierophant")
	if decoys then sk = sk or "hierophant" end

	local lateral = tz - fz
	local sideSign = if lateral * ox > 0 then 1 elseif lateral * ox < 0 then -1 else (if rng:NextNumber() < 0.5 then 1 else -1)
	local spin = if serving then 0 else -sideSign * d.spin * (0.35 + 0.65 * c) * min(1, abs(lateral) / 3 + 0.3) * (if cyc then 2.4 else 1)
	local top = if smash then 0.6 else 0
	if smash then tx = ox * (2 + (abs(tx) - 0.9) / (C.HALF_L - 1.15) * 3) end
	local function pullTo(k, least)
		local q = receiver(match, p.team, tx, tz)
		if q and k > 0 then
			tx += (q.sim.x - tx) * k; tz += (q.sim.z - tz) * k
			tx = (if tx ~= 0 then math.sign(tx) else ox) * max(least, abs(tx))
		end
	end
	if smash and bot then pullTo(T.smashPull, 3) end
	speed *= match.pace
	local high = false
	if bot and not smash and not serving and T.shot < 1 then
		speed *= T.shot
		high = rng:NextNumber() < T.loft
		pullTo(T.pull, 0.9)
	end
	if serving then speed = 22 * match.pace end
	if not smash and (take("portal") or take("sticky")) then
		sk = sk or "portal"; speed *= 1.15
		local q = receiver(match, p.team, tx, tz)
		tx = ox * (C.HALF_L - 0.7); tz = (if q and q.sim.z > 0 then -1 else 1) * (C.HALF_W - 0.7)
	end
	local netLob = camping and not smash
	if netLob then
		tx = ox * (abs(tx) + max(0, C.HALF_L - 0.9 - rng:NextNumber() * 1.1 - abs(tx)) * C.NET_RULE)
		speed *= 1 - 0.2 * C.NET_RULE
	end
	local grav = not netLob and not smash and take("gravity")
	if grav then tx = ox * 1.5; sk = "gravity" end
	local feather = not netLob and not smash and not grav and take("feather")
	if feather then tx = ox * 1.25; sk = sk or "feather" end

	local function solve(x, z, v, s, o) o.g = g; return Phys.solveShot(fx, fy, fz, x, z, v, s, top, o) end
	local function check(sol, s, dv) return Phys.simulate(Phys.new(fx, fy, fz, sol.vx, sol.vy, sol.vz, s * sqrt(sol.frac), top, dv, g), 6) end
	local sol = solve(tx, tz, if grav then speed * 0.7 elseif feather then speed * 0.5 else speed, spin,
		if grav then { clear = 0.12, dive = 45 } elseif feather then { clear = 0.15, high = true }
		elseif smash and fy < 2.15 then { clear = 0.2, dive = C.SMASH_DIVE } elseif smash then { clear = 0.1, maxApex = fy + 0.6, dive = C.SMASH_DIVE }
		elseif serving then { clear = 0.2, maxApex = 2.5 } else { clear = 0.3, high = high })
	if not serving and not smash and not grav and not feather then
		-- a boosted drive that would sail out loses pace until it lands in
		for _ = 1, 4 do
			local L = check(sol, spin, 0)
			if abs(L.x) <= C.HALF_L - 0.1 and abs(L.z) <= C.HALF_W - 0.1 then break end
			speed *= 0.85
			sol = solve(tx, tz, speed, spin, { clear = 0.3, high = high })
		end
		if not netLob and rng:NextNumber() < C.NET_RULE then
			-- someone is camping at the net: go over them and drop deep
			local up = 0
			for _, q in match.actors do if q.team ~= p.team and abs(q.sim.x) < C.CAMP_DIST then up = max(up, 1.25 + q.d.reach) end end
			if up > 0 then
				local deep = ox * (abs(tx) + max(0, C.HALF_L - 1.4 - abs(tx)) * C.NET_RULE)
				for _, k in { 1, 1.2, 1.4 } do
					local lob = solve(deep, tz, speed * k, spin, { clear = max(0.3, (up - NET) * C.NET_RULE) })
					if lob.err <= 50 then
						local L = check(lob, spin, 0)
						if L.x * ox >= C.CAMP_DIST + 2.3 * C.NET_RULE and abs(L.x) <= C.HALF_L - 0.1 and abs(L.z) <= C.HALF_W - 0.2 then sol = lob; break end
					end
				end
			end
		end
	end
	if p.wall then
		local function ok(v, s)
			local L = check(v, s, 0)
			return not L.hitNet and L.x * ox > 0.5 and abs(L.x) <= C.HALF_L - 0.3 and abs(L.z) <= C.HALF_W - 0.3
		end
		if not ok(sol, spin) then
			local found = false
			for _, depth in { 5, 4, 6, 3 } do
				for _, k in { 1, 0.8, 1.2, 0.65, 1.45, 1.75, 2.1, 2.5, 3 } do
					for _, hi in { true, false } do
						if not found then
							local alt = solve(ox * depth, 0, speed * k, 0, { clear = 0.6, high = hi })
							if ok(alt, 0) then sol, spin, found = alt, 0, true end
						end
					end
				end
				if found then break end
			end
		end
	end
	local dv = if smash then C.SMASH_DIVE elseif grav then 45 else 0
	if grav then
		local function lands(s) local L = check(s, spin, 45); return not L.hitNet and L.x * ox > 0.5 end
		if not lands(sol) then
			local alt = solve(tx, tz, speed, spin, { clear = 0.2, dive = 45 })
			if lands(alt) then sol = alt else tx = ox * max(3, abs(tx)); sol = solve(tx, tz, speed, spin, { clear = 0.3, high = high }); dv = 0 end
		end
	end
	local mass = if not smash and not serving and not grav and not feather and not netLob and not p.wall then Powers.mass(p) else 0
	if mass > 0 then -- heavier past the net, and still on target
		local alt = solve(tx, tz, speed, spin, { clear = 0.3, high = high, dive = mass * 1.5 })
		if alt.err < 0.6 then sol, dv = alt, mass * 1.5 else mass = 0 end
	end
	local s = spin * sqrt(sol.frac)

	-- swerve away from the receiver, always inside the court. A roll that cannot be used carries over to the next shot.
	local bungee = take("bungee")
	if bungee then sk = sk or "bungee" end
	local mirage = take("mirage")
	if mirage then sk = sk or "mirage" end
	local forced = mirage or bungee or hyp or ora or (not serving and Abil.gust(p))
	local juke = nil
	if not serving and sol.err < 50 and sol.time > 0.35 and match:wheelTurns(p) < 1 and (p.swerveDue or forced or rng:NextNumber() < p.juke.chance) then
		local q = receiver(match, p.team, sol.x, sol.z)
		local dir = if q then (if q.sim.z > sol.z then -1 else 1) else (if rng:NextNumber() < 0.5 then -1 else 1)
		local shift = dir * (C.HALF_W - 0.45 - 0.4 * rng:NextNumber()) - sol.z
		for _, k in (if bungee then { 1.15, 1, 0.85 } else { 1, 0.85 }) do
			if not juke and dir * shift * k >= 0.9 and abs(sol.z + shift * k) >= 2.2 then
				juke = Phys.solveJuke(Phys.new(fx, fy, fz, sol.vx, sol.vy, sol.vz, s, top, dv, g), sol.time, shift * k, p.juke.late)
			end
		end
		p.swerveDue = not juke and not forced
	end
	if flow and not sk then sk = if buffs.infinity then "infinity" elseif buffs.asura then "asura" else "flow" end
	return {
		by = p.id, team = p.team, shuttle = Phys.new(fx, fy, fz, sol.vx, sol.vy, sol.vz, s, top, dv, g, juke),
		kind = if smash then "smash" elseif drop or grav or feather then "drop" elseif serving then "serve" elseif c > 0.4 or sk == "thunder" then "power" else "hit",
		c = c, pf = not serving and closeness < 0.55, sk = sk, hidden = hidden or nil, decoys = decoys or nil, time = sol.time,
		mass = mass > 0 and mass or nil, core = core > 1 and core or nil,
	}
end
return M
