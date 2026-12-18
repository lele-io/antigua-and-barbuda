--!strict
--!native
--!optimize 2
-- Shuttle flight and shot solver, ported from src/shuttle.js. Plain numbers only, so it is exact on server and client.
local C = require(script.Parent.Config)
local sqrt, exp, sin, cos, abs, sign, pi, max, min = math.sqrt, math.exp, math.sin, math.cos, math.abs, math.sign, math.pi, math.max, math.min
local DRAG, MAGNUS, DECAY = C.DRAG, C.MAGNUS, C.SPIN_DECAY
local NET_H, NET_W, AX, AZ, CEIL = C.NET_H, C.HALF_W + 0.4, C.ARENA_X, C.ARENA_Z, C.CEILING

local NET = NET_H -- changes while Mugetsu has cut the net
export type Juke = { at: number, dur: number, a: number }
export type Shuttle = { px: number, py: number, pz: number, vx: number, vy: number, vz: number, s: number, t: number, dv: number, g: number, j: Juke?, jt: number }
export type Result = { x: number, z: number, time: number, netY: number?, hitNet: boolean, apex: number }
export type Solved = { vx: number, vy: number, vz: number, err: number, time: number, pitch: number, x: number, z: number, frac: number }
export type Opts = { clear: number?, high: boolean?, maxApex: number?, dive: number?, g: number?, coarse: boolean? }

local M = {}
function M.cut(on: boolean?): number NET, NET_W = if on then NET_H * 0.62 else NET_H, C.HALF_W + 0.4; return NET end

function M.step(st: Shuttle, dt: number)
	local vx, vy, vz = st.vx, st.vy, st.vz
	local sp = sqrt(vx * vx + vy * vy + vz * vz)
	local k = DRAG * sp
	local ax, ay, az = -k * vx, -st.g - k * vy, -k * vz
	if st.dv ~= 0 and st.px * vx > 0 then ay -= st.dv end
	local h = sqrt(vx * vx + vz * vz)
	if h > 0.5 then
		local m = MAGNUS * sp
		ax += vz / h * st.s * m
		az -= vx / h * st.s * m
		ay -= st.t * m
	end
	local j = st.j
	if j then
		local t = st.jt + dt
		st.jt = t
		if t > j.at and t <= j.at + j.dur then az += j.a * sin(pi * (t - j.at) / j.dur) end
	end
	vx += ax * dt; vy += ay * dt; vz += az * dt
	st.vx, st.vy, st.vz = vx, vy, vz
	st.px += vx * dt; st.py += vy * dt; st.pz += vz * dt
	local d = exp(-DECAY * dt)
	st.s *= d; st.t *= d
end

-- Flies a shot without allocating per step. `sample(x, y, z, t)` may return true to stop early.
local function fly(px: number, py: number, pz: number, vx: number, vy: number, vz: number, s: number, ts: number, dv: number, g: number,
	maxT: number, dt: number, ja: number, jat: number, jdur: number, jt: number, sample: ((number, number, number, number) -> boolean?)?): (number, number, number, number, boolean, number)
	local t, netY, apex, decay = 0, -1e9, py, exp(-DECAY * dt)
	while t < maxT do
		local sp = sqrt(vx * vx + vy * vy + vz * vz)
		local k = DRAG * sp
		local ax, ay, az = -k * vx, -g - k * vy, -k * vz
		if dv ~= 0 and px * vx > 0 then ay -= dv end
		local h = sqrt(vx * vx + vz * vz)
		if h > 0.5 then
			local m = MAGNUS * sp
			ax += vz / h * s * m
			az -= vx / h * s * m
			ay -= ts * m
		end
		t += dt
		if ja ~= 0 then
			jt += dt
			if jt > jat and jt <= jat + jdur then az += ja * sin(pi * (jt - jat) / jdur) end
		end
		vx += ax * dt; vy += ay * dt; vz += az * dt
		local ox = px
		px += vx * dt; py += vy * dt; pz += vz * dt
		s *= decay; ts *= decay
		if py > apex then apex = py end
		if sample and sample(px, py, pz, t) then break end
		if netY == -1e9 and ox ~= 0 and (px > 0) ~= (ox > 0) then
			netY = py - vy * dt * (1 - ox / (ox - px))
			if netY < NET and abs(pz) < NET_W then return px, pz, t, netY, true, apex end
		end
		if py <= 0 or px > AX or px < -AX or pz > AZ or pz < -AZ or py > CEIL then break end
	end
	return px, pz, t, netY, false, apex
end

function M.simulate(st: Shuttle, maxT: number?, sample: ((number, number, number, number) -> boolean?)?): Result
	local j = st.j
	local x, z, t, netY, hit, apex = fly(st.px, st.py, st.pz, st.vx, st.vy, st.vz, st.s, st.t, st.dv, st.g, maxT or 6, 1 / 120,
		if j then j.a else 0, if j then j.at else 0, if j then j.dur else 1, st.jt, sample)
	return { x = x, z = z, time = t, netY = if netY == -1e9 then nil else netY, hitNet = hit, apex = apex }
end

function M.new(px: number, py: number, pz: number, vx: number, vy: number, vz: number, s: number?, t: number?, dv: number?, g: number?, j: Juke?): Shuttle
	return { px = px, py = py, pz = pz, vx = vx, vy = vy, vz = vz, s = s or 0, t = t or 0, dv = dv or 0, g = g or C.G, j = j, jt = 0 }
end

local function solveAt(fx: number, fy: number, fz: number, tx: number, tz: number, speed: number, spin: number, top: number, o: Opts): Solved
	local clear, maxApex, dive, g = o.clear or 0.25, max(o.maxApex or C.MAX_APEX, fy + 0.3), o.dive or 0, o.g or C.G
	local dt, stepDeg = if o.coarse then 1 / 60 else 1 / 120, if o.coarse then 5 else 3
	local ax, az = tx, tz
	local best: Solved? = nil
	for _ = 1, 4 do
		local dx, dz = ax - fx, az - fz
		local dist = max(1e-6, sqrt(dx * dx + dz * dz))
		local ux, uz = dx / dist, dz / dist
		local function shoot(p: number): (number, boolean, number, number, number)
			local c = cos(p) * speed
			local x, z, t, netY, hit, apex = fly(fx, fy, fz, c * ux, sin(p) * speed, c * uz, spin, top, dive, g, 6, dt, 0, 0, 1, 0, nil)
			local ok = apex <= maxApex and not hit and not (netY ~= -1e9 and netY < NET + clear) and (x > 0) ~= (fx > 0)
			return (x - fx) * ux + (z - fz) * uz - dist, ok, x, z, t
		end
		local rootP, rootX, rootZ, rootT, found = 0, 0, 0, 0, false
		local nearF, nearP, nearX, nearZ, nearT = 1e9, 0, 0, 0, 0
		local pp, pf = 0, 0
		for deg = -60, 75, stepDeg do
			local p = deg * pi / 180
			local f, ok, x, z, t = shoot(p)
			if ok and abs(f) < nearF then nearF, nearP, nearX, nearZ, nearT = abs(f), p, x, z, t end
			if deg > -60 and sign(f) ~= sign(pf) and (not found or o.high) then
				local a, b, fa, fb = pp, p, pf, f
				for _ = 1, 9 do
					local m = (a + b) / 2
					local fm = shoot(m)
					if sign(fm) == sign(fa) then a, fa = m, fm else b, fb = m, fm end
				end
				local m = if abs(fa) < abs(fb) then a else b
				local _, ok2, x2, z2, t2 = shoot(m)
				if ok2 then found, rootP, rootX, rootZ, rootT = true, m, x2, z2, t2 end
			end
			pp, pf = p, f
		end
		if not found then
			if nearF == 1e9 then break end
			rootP, rootX, rootZ, rootT = nearP, nearX, nearZ, nearT
		end
		local c = cos(rootP) * speed
		local err = sqrt((rootX - tx) ^ 2 + (rootZ - tz) ^ 2)
		best = { vx = c * ux, vy = sin(rootP) * speed, vz = c * uz, err = err, time = rootT, pitch = rootP, x = rootX, z = rootZ, frac = 1 }
		if err < 0.15 or not found then break end
		ax += tx - rootX; az += tz - rootZ
	end
	if best then return best end
	local dir = if tx >= fx then 1 else -1
	return { vx = dir * 7, vy = max(4, 9.5 - fy), vz = 0, err = 99, time = 2, pitch = 1, x = dir * 4, z = fz, frac = 1 }
end

local FRACS = { 1, 0.86, 0.74, 0.63, 0.55, 0.47, 0.4 }
function M.solveShot(fx: number, fy: number, fz: number, tx: number, tz: number, speed: number, spin: number, top: number, o: Opts): Solved
	local best: Solved? = nil
	for _, f in FRACS do
		local r = solveAt(fx, fy, fz, tx, tz, speed * f, spin * sqrt(f), top, o)
		r.frac = f
		local b = best
		if not b or (r.err < 0.5 and (b.err >= 0.5 or r.pitch < b.pitch - 1e-9)) or (b.err >= 0.5 and r.err < b.err) then best = r end
		if r.err < 0.5 and r.pitch < 0.6 then break end
	end
	return best :: Solved
end

-- Swerve: a sideways curve that moves the landing point by `shift` metres, or nil when it will not fit.
function M.solveJuke(st: Shuttle, T: number, shift: number, late: number): Juke?
	local base = M.simulate(st, 6)
	local at = max(0.03, late * T)
	local rest = T - at
	if rest < 0.3 or abs(shift) > C.SWERVE_SPEED * rest then return nil end
	local dur = 0.8 * rest
	local function try(a: number): (number, number, boolean)
		local x, z, _, _, hit = fly(st.px, st.py, st.pz, st.vx, st.vy, st.vz, st.s, st.t, st.dv, st.g, 6, 1 / 120, a, at, dur, 0, nil)
		return x, z, hit
	end
	local a = pi / 2 * shift / (dur * max(0.1, T - at - dur / 2))
	for _ = 1, 3 do
		local _, z = try(a)
		local got = z - base.z
		if abs(got) < 1e-3 then return nil end
		a *= shift / got
	end
	local x, z, hit = try(a)
	if hit or abs(z) > C.HALF_W - 0.2 or abs(x) > C.HALF_L or sign(x) ~= sign(base.x) then return nil end
	return { at = at, dur = dur, a = a }
end

-- One 1/120 s step with the net. Returns "net" when the tape catches it, "down" when it lands or leaves the arena.
function M.advance(st: Shuttle, dt: number, netted: boolean): (string?, boolean)
	local ox = st.px
	M.step(st, dt)
	if not netted and (st.px > 0) ~= (ox > 0) and st.py < NET and abs(st.pz) < NET_W then
		st.px = if ox > 0 then 0.08 else -0.08
		st.vx, st.vy, st.vz = -st.vx * 0.15, min(0, st.vy) * 0.2, st.vz * 0.2
		st.s, st.t, st.dv, st.j = 0, 0, 0, nil
		return "net", false
	end
	local out = abs(st.px) > AX or abs(st.pz) > AZ or st.py > CEIL
	if st.py <= 0 or out then st.py = max(0, st.py); return "down", out end
	return nil, false
end

return M
