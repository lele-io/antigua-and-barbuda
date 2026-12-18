--!nonstrict
-- What each awakening does besides its stats (src/awabil.js): helpers that return a shot, shots that behave differently,
-- zones on the other court, and timed events. Everything is decided here; clients get "ab" events and draw them (AbFx.luau).
local Shared = game:GetService("ReplicatedStorage").Shared
local C = require(Shared.Config)
local Phys = require(Shared.ShuttlePhysics)
local Sim = require(Shared.PlayerSim)
local Tech = require(Shared.Techniques)
local abs, max, min, sqrt, clamp = math.abs, math.max, math.min, math.sqrt, math.clamp
local M = {}
local function hyp(a, b) return sqrt(a * a + b * b) end
-- r = reach of the helper (m), cd = seconds between saves, low = only shots below this height
local SAVE = {
	blink = { cd = 0, r = 1.5, low = 1.6 }, wall = { cd = 3.5 }, thunder = { cd = 4.5, min = 2.2, max = 6 }, bolt = { cd = 5, min = 2, max = 6.5 }, titan = { cd = 6 },
	armored = { cd = 2.8, r = 1.9, low = 2.3 }, flame = { cd = 2.2, r = 1.9, low = 2.6 }, asura = { cd = 4, r = 2.6, low = 2.4 }, thorns = { cd = 4.5, r = 1.3, low = 0.8 },
	demon = { cd = 5, r = 2.4, low = 2.2 }, susanoo = { cd = 3, r = 2.8, low = 2.6 },
}
local POP = { blink = "AFTERIMAGE!", wall = "READ BLOCK!", thunder = "THUNDERCLAP!", bolt = "YO-YO!", titan = "MIKASA!", armored = "HARDENED!", flame = "SALAMANDER!", asura = "ASURA!", thorns = "THORNY BIND!", demon = "LIEBE!", susanoo = "SUSANOO!" }
local KEEP = { frost = "iced", rubber = "rubbered", haki = "cracked" }
local ZONE = { crater = "zslow", tornado = "zslow", decay = "zslow", slash = "zcut" }
local NO_STEAL = { overclock = true, rumbling = true, wheel = true, anti = true }

local function on(p, id) return p.ab ~= nil and p.skill == id and p.buffs.awaken ~= nil end
local function immune(q) return q.buffs.armored ~= nil or q.buffs.berserk ~= nil end
local function ready(p, key, cd, t)
	if t < (p.ab.cd[key] or 0) then return false end
	p.ab.cd[key] = t + cd
	return true
end
local function put(m, q, id, dur)
	if immune(q) then return end
	local was = q.buffs[id]
	q.buffs[id] = max(was or 0, dur)
	if not was then m:refresh(q) end
end
local function foes(m, p)
	local list = {}
	for _, q in m.actors do if q.team ~= p.team and not q.behind then table.insert(list, q) end end
	return list
end
local function tell(m, team, text, color) for _, q in m.actors do if q.team == team then m:pop(text, color, q) end end end

-- ------------------------------------------------------------------ start and end
function M.start(m, p)
	local id = p.skill
	p.ab = { id = id, cd = {}, after = {}, afterT = 0, bf = 0, cy = 0, gust = 0 }
	m.abAny = true
	local extra = nil
	if id == "thorns" then
		p.ab.vines = {}
		for i, q in { { 0.35, -0.55 }, { 0.62, 0.5 }, { 0.82, -0.1 } } do p.ab.vines[i] = { x = p.side * C.HALF_L * q[1], z = C.HALF_W * q[2], at = 0 } end
		extra = p.ab.vines
	elseif id == "flame" then
		p.ab.lion = { x = p.side * C.HALF_L * 0.5, z = 0, gx = p.side * C.HALF_L * 0.5, gz = 0 }
	elseif id == "haki" then
		for _, q in foes(m, p) do if q.kind == "bot" and (q.level or 0.5) < 0.5 and not q.boss then put(m, q, "fainted", 1.8) end end
	elseif id == "anti" then -- Black Divider: the nearest foe's technique is yours for one use
		local best, bd = nil, 1e9
		for _, q in foes(m, p) do
			if Tech.BY_ID[q.skill] and not NO_STEAL[q.skill] then local d = hyp(q.sim.x - p.sim.x, q.sim.z - p.sim.z); if d < bd then best, bd = q, d end end
		end
		if best then
			p.stolen = best.skill
			best.skillCd = max(best.skillCd, 7)
			m:pop("STOLEN: " .. Tech.BY_ID[best.skill].name:upper(), Tech.BY_ID[best.skill].color, p)
			m:pop("Your technique was stolen!", "#ff7d9b", best)
			m:emit("ab", { "steal", best.id, p.id, best.skill })
		end
	end
	m:emit("ab", { "start", p.id, id, extra })
end
local function finish(m, p)
	p.ab, p.stolen = nil, nil
	m:emit("ab", { "end", p.id })
end

-- ------------------------------------------------------------------ every tick
local function zone(m, p, kind, x, z, life, a)
	local r = if kind == "slash" then 0.55 elseif kind == "tornado" then 2.2 else 1.35
	table.insert(m.zones, { kind = kind, x = x, z = z, r = r, till = m.playT + life, team = 3 - p.team, a = a or 0 })
	m:emit("ab", { "zone", kind, x, z, life, a or 0 })
end
function M.tick(m, dt)
	local t, sh, rng = m.playT, m.sh, m.rng
	m.zones, m.pending = m.zones or {}, m.pending or {}
	for i = #m.pending, 1, -1 do
		local P = m.pending[i]
		if m.state ~= "rally" or sh.hitId ~= P.hitId then table.remove(m.pending, i)
		elseif sh.t >= P.t then table.remove(m.pending, i); zone(m, P.p, P.kind, P.x, P.z, if P.kind == "crater" then 5 else 2.6) end
	end
	for _, q in m.actors do q.pull = nil end
	for i = #m.zones, 1, -1 do
		local Z = m.zones[i]
		if t >= Z.till then table.remove(m.zones, i); continue end
		for _, q in m.actors do
			if q.team ~= Z.team then continue end
			local dx, dz = q.sim.x - Z.x, q.sim.z - Z.z
			local inside = if Z.kind == "slash" then abs(dx * math.sin(Z.a) + dz * math.cos(Z.a)) < Z.r else hyp(dx, dz) < Z.r
			if inside then
				put(m, q, ZONE[Z.kind], 0.2)
				if Z.kind == "tornado" and not immune(q) then q.pull = Z end
			end
		end
	end
	local any = #m.zones > 0 or #m.pending > 0
	for _, q in m.actors do if q.pull ~= q.pulled then q.pulled = q.pull; m:refresh(q) end end
	for _, p in m.actors do
		if not p.ab then continue end
		if not p.buffs.awaken then finish(m, p); continue end
		any = true
		local id, F = p.skill, foes(m, p)
		if KEEP[id] then for _, q in F do put(m, q, KEEP[id], 0.3); if q.buffs[KEEP[id]] then q.buffs[KEEP[id]] = max(q.buffs[KEEP[id]], 0.3) end end end
		if m.state ~= "rally" then continue end
		if id == "blink" then
			if t - p.ab.afterT > 2.5 or p.ab.afterT == 0 then
				p.ab.afterT = t
				table.insert(p.ab.after, { x = p.sim.x, z = p.sim.z, till = t + 2.6 })
				m:emit("ab", { "after", p.id, p.sim.x, p.sim.z })
			end
			while p.ab.after[1] and t > p.ab.after[1].till do table.remove(p.ab.after, 1) end
		elseif id == "flame" then -- the lion runs to where the next shot lands
			local L = p.ab.lion
			if sh.flying and not sh.down and sh.lastTeam ~= p.team then
				if p.ab.read ~= sh.hitId then
					p.ab.read = sh.hitId
					local E = Phys.simulate(sh.st, 6)
					if E.x * p.side > 0 then L.gx, L.gz = E.x, E.z; m:emit("ab", { "lion", p.id, L.gx, L.gz }) end
				end
			elseif rng:NextNumber() < dt * 0.5 then
				L.gx, L.gz = p.side * (2 + rng:NextNumber() * (C.HALF_L - 3)), (rng:NextNumber() * 2 - 1) * (C.HALF_W - 1)
				m:emit("ab", { "lion", p.id, L.gx, L.gz })
			end
			local dx, dz = L.gx - L.x, L.gz - L.z
			local d = hyp(dx, dz)
			if d > 0.05 then local k = min(1, (if d > 2 then 7.5 else 4.5) * dt / d); L.x += dx * k; L.z += dz * k end
		elseif #F > 0 then
			local q = F[rng:NextInteger(1, #F)]
			if id == "valkyrie" and ready(p, "wave", 5, t) then -- a water dragon sweeps their court toward one sideline
				local mz = 0
				for _, o in F do mz += o.sim.z end
				local dir = if mz >= 0 then 1 else -1
				for _, o in F do if not immune(o) then o.sim.z = clamp(o.sim.z + dir * 2.6, -C.HALF_W + 0.4, C.HALF_W - 0.4); m:pop("SWEPT AWAY!", "#5fc8ff", o) end end
				m:emit("ab", { "wave", p.id, dir })
			elseif id == "decay" and ready(p, "decay", 3, t) then zone(m, p, "decay", q.sim.x, q.sim.z, 4)
			elseif id == "shrine" and ready(p, "slash", 3, t) then zone(m, p, "slash", q.sim.x, q.sim.z, 3, rng:NextNumber() * math.pi)
			elseif id == "berserk" and p.sim.dashT > 0 and abs(p.sim.x) < 3.4 and ready(p, "shove", 4, t) then
				for _, o in F do
					if not immune(o) and abs(o.sim.x) < 3.2 then
						o.sim.x = o.side * min(C.ARENA_X - 1, abs(o.sim.x) + 3)
						put(m, o, "zslow", 0.6)
					end
				end
				m:emit("ab", { "shove", p.id, p.sim.z })
			end
		end
	end
	m.abAny = any
end

-- ------------------------------------------------------------------ helpers that return a shot
local function fire(m, p, x, z, power)
	local Shot = require(script.Parent.Shot)
	local v, rng, F = m.sh.st, m.rng, foes(m, p)
	local ax, az, far = -p.side * 5, 0, -1
	for _ = 1, 6 do
		local cx, cz, near = -p.side * (3 + rng:NextNumber() * (C.HALF_L - 4)), (rng:NextNumber() * 2 - 1) * (C.HALF_W - 1.2), 1e9
		for _, q in F do near = min(near, hyp(q.sim.x - cx, q.sim.z - cz)) end
		if near > far then ax, az, far = cx, cz, near end
	end
	local id, was, arm = p.skill, p.sim.power, p.arm
	p.sim.power, p.arm = power, {}
	local h = Shot.compute(m, p, p.side * max(0.3, v.px * p.side), max(v.py, 0.5), v.pz, ax, az, false, 0.3)
	p.sim.power, p.arm = was, arm
	h.pf, h.sk, h.as, h.ax, h.az = false, nil, id, x, z
	tell(m, p.team, POP[id], Tech.BY_ID[id].color)
	if id == "thunder" then
		Sim.place(p.sim, clamp(x - p.side * 0.5, -C.ARENA_X + 0.5, C.ARENA_X - 0.5), z, true)
		p.sim.sw, p.sim.swT, p.sim.hit = 2, 0, true
	end
	m:launch(p, h)
	return true
end
function M.save(m)
	local sh, v, t = m.sh, m.sh.st, m.playT
	if sh.orb or (sh.hold or 0) > 0 then return false end
	local down = v.vy < 0
	local inCourt = abs(v.px) <= C.HALF_L + 0.05 and abs(v.pz) <= C.HALF_W + 0.05
	for _, p in m.actors do
		local S = p.ab and SAVE[p.skill]
		if not S or p.team == sh.lastTeam or not p.buffs.awaken then continue end
		local id, A, mine = p.skill, p.ab, v.px * p.side
		local function near(x, z) return hyp(v.px - x, v.pz - z) < S.r end
		local x, z, power, key = nil, nil, 0.35, id
		if id == "wall" then -- a low shot that has just crossed the net is stuffed back
			if mine > 0 and mine < 0.5 and v.vx * p.side > 0 and v.py < C.NET_H + 0.7 and abs(v.pz) < C.HALF_W then x, z = v.px, v.pz end
		elseif mine <= 0.3 then continue
		elseif id == "blink" then
			for _, a in A.after do if not a.used and t < a.till and down and v.py < S.low and near(a.x, a.z) then a.used = true; x, z, key = a.x, a.z, nil; break end end
		elseif id == "thunder" or id == "bolt" then
			local d = hyp(v.px - p.sim.x, v.pz - p.sim.z)
			if down and inCourt and v.py < 1.3 and d > S.min and d < S.max then x, z = v.px, v.pz end
			if id == "thunder" then power = 0.85 end
		elseif id == "titan" then
			if down and inCourt and v.py < 0.8 and hyp(v.px - p.sim.x, v.pz - p.sim.z) > p.d.reach + 0.3 then x, z = v.px, v.pz end
		elseif id == "flame" then
			if down and v.py < S.low and near(A.lion.x, A.lion.z) then x, z = A.lion.x, A.lion.z end
		elseif id == "thorns" then
			for i, V in A.vines do if down and v.py < S.low and near(V.x, V.z) and t >= V.at then V.at, x, z, key = t + S.cd, V.x, V.z, nil; A.vine = i; break end end
		elseif id == "demon" then
			if (m.lastKind == "smash" or m.lastSk) and down and v.py < S.low and near(p.sim.x, p.sim.z) then x, z = v.px, v.pz end
		elseif v.py < S.low and near(p.sim.x, p.sim.z) then x, z = v.px, v.pz end
		if x and (not key or ready(p, key, S.cd, t)) then return fire(m, p, x, z, power) end
	end
	return false
end

-- ------------------------------------------------------------------ the awakened player's own shots
function M.netCut(p) return on(p, "splitter") end
function M.gust(p)
	if not on(p, "zephyr") then return false end
	p.ab.gust += 1
	return p.ab.gust % 2 == 1
end
function M.speed(m, p)
	local k = 1
	if m.pierce and m.pierce ~= p.team and m.sh.lastTeam ~= p.team then k = 0.68; m:pop("PIERCED! weak return", "#ffd23d", p) end -- Golden Frieza
	if on(p, "spark") then k *= 1 + 0.04 * min(3, p.ab.bf) end -- The Zone: Black Flash chain
	return k
end
-- a flight between two points on the same side of the net: shoot, read the landing, correct
local function sameSide(x, y, z, tx, tz, vy, g)
	local vx, vz = (tx - x) * 1.2, (tz - z) * 1.2
	for _ = 1, 8 do
		local r = Phys.simulate(Phys.new(x, y, z, vx, vy, vz, 0, 0, 0, g), 6)
		local ex, ez = tx - r.x, tz - r.z
		if hyp(ex, ez) < 0.25 then return vx, vz end
		local T = max(0.3, r.time)
		vx += ex / T; vz += ez / T
	end
	return nil
end
function M.shot(m, p, h)
	m.pierce = nil
	if not p.ab or not p.buffs.awaken or h.kind == "serve" then return end
	local id, ox, st, rng = p.skill, -p.side, h.shuttle, m.rng
	if id == "splitter" then h.ln = true
	elseif id == "deathbeam" then m.pierce = p.team
	elseif id == "spark" then
		p.ab.bf = if h.pf then p.ab.bf + 1 else 0
		if p.ab.bf > 1 then m:pop("BLACK FLASH ×" .. p.ab.bf, "#ff1a3a", p) end
		h.bf = if h.pf then p.ab.bf else nil
	elseif id == "mirage" and h.kind ~= "smash" then h.dc = -st.vz + (if abs(st.vz) < 2 then (if st.vz >= 0 then -4 else 4) else 0) -- a decoy peels off on a mirrored line
	elseif id == "cyclone" and h.kind ~= "smash" then -- Triple Counter: every other shot dies right past the tape
		p.ab.cy += 1
		if p.ab.cy % 2 == 0 then
			local sol = Phys.solveShot(st.px, st.py, st.pz, ox * 1.4, clamp(st.pz + (rng:NextNumber() - 0.5) * 4, -C.HALF_W + 0.8, C.HALF_W - 0.8), sqrt(st.vx ^ 2 + st.vy ^ 2 + st.vz ^ 2) * 0.7, 0, 0, { clear = 0.08, dive = 40, g = m.g })
			if sol.err < 50 then h.shuttle, h.kind = Phys.new(st.px, st.py, st.pz, sol.vx, sol.vy, sol.vz, 0, 0, 40, m.g), "drop" end
		end
	elseif id == "portal" or id == "zawarudo" then
		-- Dimension Rift: into one portal, out of another over their back line. The World: it stops dead, then flies to the open side.
		local s = table.clone(st)
		local T = Phys.simulate(s, 6).time
		local n = math.max(2, math.floor((if id == "portal" then min(0.3, T * 0.4) else T * 0.4) * 60))
		for _ = 1, n * 2 do Phys.step(s, 1 / 120) end
		local rz = 0
		for _, q in foes(m, p) do rz += q.sim.z end
		local tx, tz = ox * (C.HALF_L - 1 - rng:NextNumber() * 2), (if rz >= 0 then -1 else 1) * (C.HALF_W - 1 - rng:NextNumber() * 1.2)
		local x, y, z = s.px, s.py, s.pz
		if id == "portal" then x, y, z = ox * (C.HALF_L - 2.5), 5.2, tz * 0.6 elseif x * ox < 0.5 then return end
		local vy = if id == "portal" then -2 else 3
		local vx, vz = sameSide(x, y, z, tx, tz, vy, m.g)
		if vx then h.tp = { n = n, hold = if id == "zawarudo" then 36 else 0, k = id, st = Phys.new(x, y, z, vx, vy, vz, 0, 0, 0, m.g) } end
	end
end
-- System Reset: the technique key while your shot flies sends it somewhere else, once per shot
function M.reroute(m, p)
	local sh, v, rng = m.sh, m.sh.st, m.rng
	if not on(p, "quickhack") or not sh.flying or sh.down or sh.by ~= p.id or sh.t < 0.12 or p.ab.rerouted == sh.hitId or v.py < 0.6 then return false end
	local bx, bz, far, ox = 0, 0, -1, -p.side
	for _ = 1, 8 do
		local x, z, near = ox * (2.5 + rng:NextNumber() * (C.HALF_L - 3.3)), (rng:NextNumber() * 2 - 1) * (C.HALF_W - 0.8), 1e9
		for _, q in foes(m, p) do near = min(near, hyp(q.sim.x - x, q.sim.z - z)) end
		if near > far then bx, bz, far = x, z, near end
	end
	local st
	if v.px * ox > 0 then -- already over the net
		local vx, vz = sameSide(v.px, v.py, v.pz, bx, bz, 2, m.g)
		if not vx then return false end
		st = Phys.new(v.px, v.py, v.pz, vx, 2, vz, 0, 0, 0, m.g)
	else
		local sol = Phys.solveShot(v.px, v.py, v.pz, bx, bz, 13, 0, 0, { clear = 0.25, g = m.g })
		if sol.err > 50 then return false end
		st = Phys.new(v.px, v.py, v.pz, sol.vx, sol.vy, sol.vz, 0, 0, 0, m.g)
	end
	m:redirect(st, "reroute")
	p.ab.rerouted = sh.hitId
	m:emit("ab", { "reroute", p.id, v.px, v.py, v.pz })
	return true
end
-- after a shot was launched
function M.onHit(m, p, h, st)
	m.lastSk = h.sk ~= nil
	if not m.abAny then return end
	local E = nil
	local function land() E = E or Phys.simulate(h.tp and h.tp.st or st, 6); return E end
	if on(p, "gravity") or (on(p, "meteor") and h.kind == "smash") then
		local L = land()
		if L.x * p.side < 0 and not L.hitNet then table.insert(m.pending, { p = p, kind = if p.skill == "gravity" then "crater" else "tornado", x = L.x, z = L.z, t = max(0, L.time - 0.15), hitId = m.sh.hitId }) end
	end
	for _, q in m.actors do -- Annihilation Type: the compass reads the shot and Akaza is already there
		if q.team ~= p.team and on(q, "compass") and land().x * q.side > 0 and not land().hitNet then
			local x, z = clamp(E.x + q.side * 0.9, -C.ARENA_X + 0.5, C.ARENA_X - 0.5), E.z * 0.85
			if hyp(x - q.sim.x, z - q.sim.z) >= 2 and ready(q, "compass", 3.5, m.playT) then
				m:emit("ab", { "flash", q.id, q.sim.x, q.sim.z, x, z })
				Sim.place(q.sim, x, z, true)
			end
		end
	end
end
return M
