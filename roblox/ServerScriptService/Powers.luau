--!nonstrict
-- The powers of Event Horizon (src/match.js) and Cupidium (src/cupidracket.js). Ranks count from 0 = R1 to 4 = R5.
local Shared = game:GetService("ReplicatedStorage").Shared
local C = require(Shared.Config)
local Net = require(Shared.Net)
local Phys = require(Shared.ShuttlePhysics)
local Sim = require(Shared.PlayerSim)
local Info = require(Shared.PowerInfo)
local HZ, CU = Info.HZ, Info.CU
local clamp, abs, max, min, sqrt = math.clamp, math.abs, math.max, math.min, math.sqrt
local M = {}
local function hyp(a, b) return sqrt(a * a + b * b) end
local function now(m) return m.tick * C.TICK end
local function hz(p, rank) return p.perk == "horizon" and p.rank >= rank and (p.thrOff or 0) <= 0 end
local function cu(p, rank) return p.perk == "cupidium" and p.rank >= rank end

function M.setup(m)
	m.pw = { any = false, roses = {}, wells = {} }
	for _, a in m.actors do
		if a.perk == "horizon" then
			m.pw.any = true
			a.thr, a.thrT, a.thrOff, a.holeAt, a.slingAt, a.dilAt = 0, 0, 0, 0, 0, 0
		elseif a.perk == "cupidium" then
			m.pw.any = true
			a.cu = { hearts = 0, streak = 0, smash = 0, steal = {}, kissAt = 0, bloomAt = 0 }
		end
	end
end
function M.newRally(m)
	if not m.pw or not m.pw.any then return end
	m.pw.wells = {}
	m.sh.orb, m.sh.dil = nil, nil
	for _, p in m.actors do
		p.photonN, p.photonAt, p.massN, p.ehN, p.slingT = 0, 0, 0, 0, 0
		p.string = nil
	end
end
local function say(m, team, text, color) for _, q in m.actors do if q.team == team then m:pop(text, color, q) end end end
local function debuff(m, q, id, dur)
	if q.buffs.armored or q.buffs.berserk then return end
	local was = q.buffs[id]
	q.buffs[id] = max(was or 0, dur)
	if not was then m:refresh(q) end
end

-- ------------------------------------------------------------------ shaping a shot (called by Shot)
function M.tidal(m, p)
	for _, w in m.pw.wells do
		if w.team ~= p.team and now(m) < w.till then
			say(m, w.team, "TIDAL LOCK!", "#c77dff")
			m:emit("pw", { "grab", w.x, w.z })
			return w
		end
	end
	return nil
end
function M.throneFoe(m, p)
	for _, q in m.actors do if q.team ~= p.team and (q.thrT or 0) > 0 then return q end end
	return nil
end
function M.core(p) return if hz(p, 4) and (p.ehN or 0) % 2 == 0 then 1 + min(HZ.GC_MAX, HZ.GC_STEP * ((p.ehN or 0) + 1)) else 1 end
function M.mass(p) return if hz(p, 3) and (p.ehN or 0) % 2 == 1 then min(HZ.MASS_MAX, (p.massN or 0) + 1) else 0 end
function M.heartSpeed(_, p) return if p.cu and p.cu.five and not p.saving then CU.FIVE_K else 1 end
function M.reach(m, p, speed)
	local base = if m.pw.god == m.sh.hitId then p.d.reach else Sim.reach(p.d, speed)
	return base + (if (p.slingT or 0) > 0 then HZ.SLING_REACH else 0)
end
-- the spot on the other side that is farthest from every opponent
function M.openSpot(m, p)
	local ox, bx, bz, bd = -p.side, -p.side * (C.HALF_L - 1), 0, -1
	for i = 0, 4 do for j = 0, 4 do
		local x, z, near = ox * (1.6 + (C.HALF_L - 2.3) * i / 4), -C.HALF_W + 0.7 + (2 * C.HALF_W - 1.4) * j / 4, 99
		for _, q in m.actors do if q.team ~= p.team and not q.behind then near = min(near, hyp(q.sim.x - x, q.sim.z - z)) end end
		if near > bd then bx, bz, bd = x, z, near end
	end end
	return bx, bz
end

-- ------------------------------------------------------------------ shots sent back without a swing
local function fire(m, p, x, y, z, ax, az, power, close, why, fling, orb)
	local Shot = require(script.Parent.Shot)
	local was, arm = p.sim.power, p.arm
	p.sim.power, p.arm, p.fling, p.saving = power, {}, fling, true
	local h = Shot.compute(m, p, x, y, z, ax, az, false, close)
	p.sim.power, p.arm, p.fling, p.saving = was, arm, nil, nil
	h.pf, h.sk, h.pw, h.orb = false, nil, why, orb
	m:launch(p, h)
	return true
end
function M.save(m)
	local sh, v, t = m.sh, m.sh.st, now(m)
	if sh.orb then return false end
	if m.lastKind == "smash" and v.py < 3.2 then
		for _, p in m.actors do
			if hz(p, 2) and p.team ~= sh.lastTeam and v.px * p.side > 0.3 and (p.thrT > 0 or p.photonN < HZ.PHOTON_N) and t >= p.photonAt then
				local dx, dz = v.px - p.sim.x, v.pz - p.sim.z
				if hyp(dx, dz) < HZ.PHOTON_R then
					p.photonN += 1
					p.photonAt = t + (if p.thrT > 0 then HZ.THRONE_PH else HZ.PHOTON_GAP)
					local O = { cx = p.sim.x, cz = p.sim.z, r = max(0.9, hyp(dx, dz)), a0 = math.atan2(dz, dx), d = if dx * v.vz - dz * v.vx >= 0 then 1 else -1, y0 = v.py, n = 0 }
					local a1 = O.a0 + O.d * math.pi
					local x, z = p.side * clamp((O.cx + O.r * math.cos(a1)) * p.side, 0.5, C.ARENA_X - 0.5), clamp(O.cz + O.r * math.sin(a1), -C.ARENA_Z + 0.5, C.ARENA_Z - 0.5)
					local ax, az = M.openSpot(m, p)
					say(m, p.team, "PHOTON SPHERE!", "#ffe9a0")
					return fire(m, p, x, clamp(v.py, 1, 2), z, ax, az, 0.6, 0, "photon", HZ.PHOTON_SPEED, O)
				end
			end
		end
	end
	if v.vy >= 0 or v.py > 0.7 or abs(v.px) > C.HALF_L + 0.05 or abs(v.pz) > C.HALF_W + 0.05 then return false end
	for _, p in m.actors do
		if p.team == sh.lastTeam or v.px * p.side <= 0.3 then continue end
		if hz(p, 0) and t >= p.holeAt then
			p.holeAt = t + (if p.thrT > 0 then HZ.THRONE_BH else HZ.CD[p.rank + 1])
			local ax, az = -p.side * (3 + m.rng:NextNumber() * (C.HALF_L - 4)), (m.rng:NextNumber() * 2 - 1) * (C.HALF_W - 1.2)
			if p.brain then ax, az = p.brain.aimX, p.brain.aimZ end
			say(m, p.team, "EVENT HORIZON!", "#c77dff")
			return fire(m, p, v.px, 0.7, v.pz, ax, az, 0.55, 0.3, "hole")
		end
		if cu(p, 3) and p.cu.hearts > 0 and v.py < 0.5 then
			local cx, cy, cz = Sim.hitCenter(p.sim)
			local d = sqrt((v.px - cx) ^ 2 + (v.py - cy) ^ 2 + (v.pz - cz) ^ 2)
			local s = p.sim
			if d <= M.reach(m, p, sqrt(v.vx ^ 2 + v.vy ^ 2 + v.vz ^ 2)) and s.sw ~= 3 and not (s.sw == 2 and s.hit) then continue end
			p.cu.hearts -= 1
			say(m, p.team, "HEART CONTAINER!", "#ff5c9a")
			local ax, az = M.openSpot(m, p)
			return fire(m, p, v.px, 0.7, v.pz, ax, az, CU.SAVE_POWER, 0.2, "heart")
		end
	end
	return false
end

-- ------------------------------------------------------------------ buttons
function M.use(m, p, f)
	local t, rally = now(m), m.state == "rally"
	if p.perk == "horizon" then
		if f.power1 and rally and hz(p, 2) and t >= p.slingAt then
			p.slingAt, p.slingT = t + HZ.SLING_CD, HZ.SLING_WIN
			m:emit("pw", { "sling", p.id })
		end
		if f.power2 and rally and hz(p, 3) and t >= p.dilAt then
			p.dilAt = t + HZ.DIL_CD
			local sh = m.sh
			sh.dil = { side = p.side, team = p.team, n = HZ.DIL_TICKS }
			say(m, p.team, "TIME DILATION!", "#9fd8ff")
			m:emit("pw", { "dilate", p.side })
			if sh.flying and not sh.down and not sh.orb and sh.lastTeam ~= p.team then m:redirect(sh.st, "slow") end
		end
		if f.throne and p.rank >= 4 and p.thr >= 1 and p.thrT <= 0 and not m.clash then
			p.thr, p.thrT, p.thrOff = 0, HZ.DUR, 0
			m.hold = HZ.CINE
			m:emit("pw", { "throne", p.id, HZ.CINE })
			require(script.Parent.Domain).throne(m, p)
			m:debuffFoes(p, "dilated", HZ.DUR)
		end
	elseif p.cu then
		if f.power1 and cu(p, 2) and t >= p.cu.kissAt then
			p.cu.kissAt, p.cu.kiss = t + CU.KISS_CD, true
			m:pop("NEXT SHOT: THORNED KISS", "#ff2c4c", p)
			m:emit("pw", { "kiss", p.id })
		end
		if f.power2 and rally and t >= p.cu.bloomAt then
			p.cu.bloomAt = t + CU.BLOOM_CD
			for _, r in m.pw.roses do
				if r.team ~= p.team or r.dead then continue end
				r.dead = true
				for _, q in m.actors do if q.team ~= p.team and hyp(q.sim.x - r.x, q.sim.z - r.z) <= CU.BLOOM_R then q.sim.dx, q.sim.dz, q.sim.dashT = 0, 0, 0; debuff(m, q, "cubound", 0.7) end end
			end
			for _, q in m.actors do if q.team == p.team then q.buffs.bloomrush = CU.RUSH_T; m:refresh(q) end end
			m:pop("FULL BLOOM!", "#ff2c4c")
			m:emit("pw", { "bloom", p.team })
		end
	end
end

-- ------------------------------------------------------------------ every hit
local function plant(m, p, x, z)
	if abs(x) > C.HALF_L or abs(z) > C.HALF_W then return end
	table.insert(m.pw.roses, { x = x, z = z, team = p.team, till = now(m) + CU.ROSE_T })
	m:emit("pw", { "rose", x, z, CU.ROSE_T, p.team })
end
local function plantDue(m)
	local D = m.pw.due
	m.pw.due = nil
	if D then plant(m, D.p, D.x, D.z) end
end
function M.onHit(m, p, h, st)
	local pw, sh, t, serve = m.pw, m.sh, now(m), h.kind == "serve"
	plantDue(m)
	for _, q in m.actors do if q.string then q.string = nil; m:refresh(q) end end
	if sh.dil and sh.dil.team == p.team then sh.dil = nil end
	local tags = {}
	if p.buffs.lovestruck and h.pw ~= "heart" then
		p.buffs.lovestruck = nil
		m:refresh(p)
		sh.ts *= CU.LOVE_K
		tags.love = true
	end
	local K = pw.kiss
	pw.kiss = nil
	if K and K.team ~= p.team then
		debuff(m, p, "thorned", 1)
		m:pop("THORNED KISS!", "#ff2c4c")
		plant(m, K, p.sim.x, p.sim.z)
	end
	local L = Phys.simulate(st, 6)
	pw.god = nil
	local c = p.cu
	if c then
		if h.pw == "heart" then
			local best, bd = nil, 1e9
			for _, q in m.actors do if q.team ~= p.team then local d = hyp(q.sim.x - L.x, q.sim.z - L.z); if d < bd then best, bd = q, d end end end
			if best then debuff(m, best, "lovestruck", CU.LOVE_T) end
		elseif not serve then
			if c.five then tags.five = true; c.five = nil end
			if c.kiss then c.kiss, pw.kiss, tags.kiss = nil, p, true end
			if h.pf then
				if cu(p, 3) and c.hearts < CU.HEARTS then c.hearts += 1 end
				c.streak += 1
				if cu(p, 4) then
					if c.streak == CU.FIVE then c.five = true; m:pop("ONE IN A CUPIDIUM!", "#ff5c9a")
					elseif c.streak == CU.GOD then pw.god, tags.god = sh.hitId, true; m:pop("GOD OF CUPIDIUM!", "#ffd25c"); m:emit("pw", { "wings", p.id })
					elseif c.streak == CU.ARROW then p.cuBig = true; m:refresh(p); m:pop("CUPID'S ARROW!", "#ff8fc0"); m:emit("pw", { "arrow", p.id }) end
				end
			else c.streak = 0 end
			if h.kind == "smash" then
				c.smash += 1
				if c.smash % 2 == 0 and not L.hitNet then pw.due = { p = p, x = L.x, z = L.z, hitId = sh.hitId, t = L.time - 0.02 } end
			end
		end
	end
	h.cu = if next(tags) then tags else nil
	if not L.hitNet then
		for _, q in m.actors do
			if cu(q, 1) and q.team ~= p.team and L.x * q.side > 0 then
				q.string = { x = L.x, z = L.z, left = CU.STRING_T }
				m:refresh(q)
				m:emit("pw", { "string", q.id, L.x, L.z })
			end
		end
	end
	if p.perk == "horizon" then
		if h.kind == "smash" and hz(p, 1) and not L.hitNet then
			local life = L.time + HZ.TIDAL[p.rank + 1]
			pw.wells = { { team = p.team, x = L.x, z = L.z, till = t + life } }
			m:emit("pw", { "well", L.x, L.z, life })
		end
		p.massN, p.ehN = min(HZ.MASS_MAX, p.massN + 1), p.ehN + 1
		if h.mass and h.mass >= 2 then m:pop(`MASS ×{h.mass}`, "#b98cff", p) end
		if p.rank >= 4 and p.thrT <= 0 and p.thrOff <= 0 then
			local was = p.thr
			p.thr = min(1, was + (if h.pw == "hole" then HZ.FILL_HZ elseif h.pw == "photon" then HZ.FILL_PS else HZ.FILL_HIT))
			if was < 1 and p.thr >= 1 then m:pop("SCHWARZSCHILD THRONE READY", "#c9a2ff", p) end
		end
	end
	if h.pw == "sling" then say(m, p.team, "GRAVITY SLINGSHOT!", "#d9a8ff") end
end

-- ------------------------------------------------------------------ every tick
function M.tick(m, dt)
	local pw, t, sh = m.pw, now(m), m.sh
	if pw.due and (sh.hitId ~= pw.due.hitId or sh.t >= pw.due.t or not sh.flying) then plantDue(m) end
	for i = #pw.roses, 1, -1 do
		local r = pw.roses[i]
		if r.dead or t >= r.till then table.remove(pw.roses, i); continue end
		for _, q in m.actors do
			if q.team ~= r.team and q.sim.y < 0.4 and hyp(q.sim.x - r.x, q.sim.z - r.z) <= CU.ROSE_R then debuff(m, q, "thorned", 0.15) end
		end
	end
	for _, p in m.actors do
		if p.string then
			p.string.left -= dt
			if p.string.left <= 0 then p.string = nil; m:refresh(p) end
		end
		if p.perk == "horizon" then
			p.slingT = max(0, (p.slingT or 0) - dt)
			p.thrOff = max(0, p.thrOff - dt)
			if p.thrT > 0 and m.state == "rally" then
				p.thrT -= dt
				for _, q in m.actors do if q.team ~= p.team and not q.buffs.dilated then debuff(m, q, "dilated", 0.5) end end
				if p.thrT <= 0 then
					p.thrT, p.thrOff, p.buffs.spent = 0, HZ.OFF, 3
					m:refresh(p)
					for _, q in m.actors do if q.team ~= p.team and q.buffs.dilated then q.buffs.dilated = nil; m:refresh(q) end end
					m:emit("pw", { "throneEnd" })
				end
			end
			if p.kind == "bot" and p.thr >= 1 and m.state == "rally" and sh.flying and sh.lastTeam ~= p.team then M.use(m, p, { throne = true }) end
		end
		if p.player and (p.cu or p.perk == "horizon") and m.tick % 12 == 0 then Net.Event:FireClient(p.player, "pwhud", M.hud(m, p, t)) end
	end
end
-- What the holder's screen shows: { name, fill 0..1, text, key? }
function M.hud(m, p, t)
	local out = {}
	local function add(name, k, txt, key) table.insert(out, { name, clamp(k, 0, 1), txt, key }) end
	local function cd(name, left, full, key) add(name, 1 - left / full, if left > 0 then math.ceil(left) .. "s" else "READY", key) end
	if p.cu then
		local c = p.cu
		cd("Bloom", max(0, c.bloomAt - t), CU.BLOOM_CD, "power2")
		if p.rank >= 2 then
			cd("Kiss", max(0, c.kissAt - t), CU.KISS_CD, "power1")
			add("Stolen hearts", #c.steal / CU.STEAL_MAX, `{#c.steal}/{CU.STEAL_MAX}`)
		end
		if p.rank >= 3 then add("Hearts", c.hearts / CU.HEARTS, `{c.hearts}/{CU.HEARTS}`) end
		if p.rank >= 4 then local goal = if c.streak < CU.FIVE then CU.FIVE elseif c.streak < CU.GOD then CU.GOD else CU.ARROW; add("Streak", c.streak / goal, `{c.streak}/{goal}`) end
		return out
	end
	if p.thrOff > 0 then add("Powers off", p.thrOff / HZ.OFF, math.ceil(p.thrOff) .. "s"); return out end
	cd("Black hole", max(0, p.holeAt - t), if p.thrT > 0 then HZ.THRONE_BH else HZ.CD[p.rank + 1])
	if p.rank >= 1 then
		local w = m.pw.wells[1]
		local left = if w and w.team == p.team then max(0, w.till - t) else 0
		add("Tidal Lock", left / 6, if left > 0 then string.format("%.1fs", left) else "smash to set")
	end
	if p.rank >= 2 then
		add("Photon", 1 - p.photonN / HZ.PHOTON_N, if p.thrT > 0 then "no limit" else `{HZ.PHOTON_N - p.photonN} left`)
		cd("Slingshot", max(0, p.slingAt - t), HZ.SLING_CD, "power1")
	end
	if p.rank >= 3 then
		cd("Dilation", max(0, p.dilAt - t), HZ.DIL_CD, "power2")
		add("Mass", p.massN / HZ.MASS_MAX, if M.mass(p) > 0 then `next ×{M.mass(p)}` elseif p.rank >= 4 then `core +{math.round((M.core(p) - 1) * 100)}%` else "×" .. p.massN)
	end
	if p.rank >= 4 then add("Throne", if p.thrT > 0 then p.thrT / HZ.DUR else p.thr, if p.thrT > 0 then math.ceil(p.thrT) .. "s" elseif p.thr >= 1 then "READY" else math.floor(p.thr * 100) .. "%", "throne") end
	return out
end

-- ------------------------------------------------------------------ a point is won: hearts change hands, streaks end
function M.point(m, team, reason, x, z)
	local pw = m.pw
	if not pw.any then return end
	plantDue(m)
	pw.kiss, pw.god, m.sh.dil, m.sh.orb = nil, nil, nil, nil
	local victim, bd = nil, 1e9
	local last = m.actors[m.sh.by]
	if last and last.team ~= team and reason ~= "in" then victim = last
	else for _, q in m.actors do if q.team ~= team and not q.behind then local d = hyp(q.sim.x - x, q.sim.z - z); if d < bd then victim, bd = q, d end end end end
	local function shift(q, k) q.statOff = (q.statOff or 0) + k; m:base(q); m:refresh(q) end
	for _, p in m.actors do
		if p.buffs.lovestruck then p.buffs.lovestruck = nil; m:refresh(p) end
		if p.string then p.string = nil; m:refresh(p) end
		local c = p.cu
		if not c then continue end
		c.streak, c.five = 0, nil
		if p.cuBig then p.cuBig = nil; m:refresh(p); m:emit("pw", { "arrowEnd", p.id }) end
		if p.rank < 2 then continue end
		if p.team == team and victim and #c.steal < CU.STEAL_MAX then
			table.insert(c.steal, victim)
			shift(p, CU.STEAL); shift(victim, -CU.STEAL)
			m:pop(`HEART STOLEN ×{#c.steal}`, "#ff5c9a", p)
			m:pop("YOUR HEART WAS STOLEN", "#ff5c9a", victim)
			m:emit("pw", { "steal", victim.id, p.id })
		elseif p.team ~= team and #c.steal > 0 then
			local q = table.remove(c.steal)
			shift(p, -CU.STEAL); shift(q, CU.STEAL)
		end
	end
end
return M
