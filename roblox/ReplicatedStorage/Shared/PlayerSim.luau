--!strict
-- One player's movement and swing for one tick, ported from src/player.js. The server runs it as the truth and the
-- owning client runs the same code to predict it, so it must only depend on its arguments.
local C = require(script.Parent.Config)
local clamp, sqrt, abs = math.clamp, math.sqrt, math.abs

export type Derived = { move: number, dashSpeed: number, dashCd: number, jump: number, shot: number, chargeTime: number, recover: number, reach: number, spin: number, sx: number?, sz: number?, wx: number?, wz: number?, bounce: number? }
export type Sim = { x: number, y: number, z: number, vx: number, vy: number, vz: number, dx: number, dz: number, dashT: number, dashCd: number,
	airDash: boolean, ground: boolean, fx: number, fz: number, sw: number, swT: number, charge: number, power: number, hit: boolean, tapOnly: boolean, tapBuf: number, locked: boolean }
-- rel: let go now (the client or bot decided the shuttle is at the racket). sw: 0 idle, 1 charge, 2 swing, 3 recover
export type Input = { mx: number, mz: number, jump: boolean, dash: boolean, swing: boolean, tap: boolean, rel: boolean, fx: number, fz: number, maxPower: number? }
export type Events = { released: boolean, dashed: boolean, jumped: boolean, landed: boolean }

local M = {}
function M.new(side: number): Sim
	return { x = side * 5, y = 0, z = 0, vx = 0, vy = 0, vz = 0, dx = 0, dz = 0, dashT = 0, dashCd = 0, airDash = false, ground = true,
		fx = -side, fz = 0, sw = 0, swT = 0, charge = 0, power = 0, hit = false, tapOnly = false, tapBuf = 0, locked = false }
end

function M.place(s: Sim, x: number, z: number, keepSwing: boolean?)
	s.x, s.y, s.z, s.vx, s.vy, s.vz, s.dx, s.dz, s.dashT, s.ground = x, 0, z, 0, 0, 0, 0, 0, 0, true
	if not keepSwing then s.sw, s.swT, s.charge, s.power, s.hit, s.tapOnly, s.tapBuf = 0, 0, 0, 0, false, false, 0 end
end

function M.hitCenter(s: Sim): (number, number, number)
	return s.x + s.fx * 0.45 - s.fz * 0.2, s.y + 1.25, s.z + s.fz * 0.45 + s.fx * 0.2
end

function M.step(s: Sim, d: Derived, i: Input, side: number, dt: number, iced: boolean?): Events
	local ev: Events = { released = false, dashed = false, jumped = false, landed = false }
	s.tapBuf = if i.tap then 0.3 else math.max(0, s.tapBuf - dt)
	if s.sw == 0 and (i.swing or s.tapBuf > 0) then s.sw, s.swT, s.charge, s.tapOnly, s.tapBuf = 1, 0, 0, not i.swing, 0 end
	if s.sw == 1 then
		s.swT += dt
		s.charge = math.min(1, s.swT / d.chargeTime)
		if not i.swing or s.tapOnly or i.rel then
			s.power = if s.swT < C.TAP then 0 else math.min(s.charge, i.maxPower or 1)
			s.sw, s.swT, s.hit, s.tapOnly = 2, 0, false, false
			ev.released = true
		end
	elseif s.sw == 2 then
		s.swT += dt
		if s.swT > C.SWING_ACTIVE then s.sw, s.swT = 3, 0 end
	elseif s.sw == 3 then
		s.swT += dt
		if s.swT > d.recover then s.sw, s.swT = 0, 0 end
	end

	local mx, mz = i.mx, i.mz
	local ml = sqrt(mx * mx + mz * mz)
	if ml > 1 then mx /= ml; mz /= ml end
	if s.locked then mx, mz = 0, 0 end
	local sp = d.move * (if s.sw == 1 then 0.72 else 1)
	if d.sx and d.sz and ml > 0.1 then -- Red String of Fate: faster toward the spot it is tied to
		local ux, uz = d.sx - s.x, d.sz - s.z
		local l = sqrt(ux * ux + uz * uz)
		if l > 0.25 and (ux * mx + uz * mz) / (l * math.min(1, ml)) > 0.5 then sp *= 1.25 end
	end
	local acc = (if s.ground then (if iced then 11 else 70) else 22) * dt
	s.vx += clamp(mx * sp - s.vx, -acc, acc)
	s.vz += clamp(mz * sp - s.vz, -acc, acc)
	s.dashCd = math.max(0, s.dashCd - dt)
	if i.dash and s.dashCd <= 0 and not s.locked then
		local dx, dz = mx, mz
		if sqrt(dx * dx + dz * dz) < 0.1 then dx, dz = s.fx, s.fz end
		local l = math.max(1e-6, sqrt(dx * dx + dz * dz))
		s.airDash = not s.ground
		local v = d.dashSpeed * (if s.airDash then 1.12 else 1)
		s.dx, s.dz, s.dashT, s.dashCd = dx / l * v, dz / l * v, if s.airDash then 0.19 else 0.17, d.dashCd
		if s.airDash then s.vy = math.max(s.vy, 0.8) end
		ev.dashed = true
	end
	if s.dashT > 0 then s.dashT -= dt; if s.dashT <= 0 then s.dx, s.dz = 0, 0 end end
	if i.jump and s.ground and not s.locked and d.jump > 0 then s.vy, s.ground = d.jump, false; ev.jumped = true end
	s.vy -= C.PLAYER_G * (if s.dashT > 0 and s.airDash then 0.5 else 1) * dt
	s.x += (s.vx + s.dx) * dt
	s.y += s.vy * dt
	s.z += (s.vz + s.dz) * dt
	if d.wx and d.wz then -- the tornado pulls
		local ux, uz = d.wx - s.x, d.wz - s.z
		local l = math.max(1, sqrt(ux * ux + uz * uz))
		s.x += ux / l * 2.4 * dt; s.z += uz / l * 2.4 * dt
	end
	if s.y <= 0 then
		local up = if d.bounce and not s.ground and s.vy < -3 then math.min(6, -s.vy * 0.6) else 0
		if not s.ground then ev.landed = true end
		s.y, s.vy, s.ground = 0, up, up == 0
	end
	-- net barrier and arena walls
	s.x = side * clamp(s.x * side, 0.12 + C.BODY_R, C.ARENA_X - C.BODY_R)
	s.z = clamp(s.z, -C.ARENA_Z + C.BODY_R, C.ARENA_Z - C.BODY_R)
	local fl = sqrt(i.fx * i.fx + i.fz * i.fz)
	if fl > 1e-3 then
		local fx, fz = s.fx + (i.fx / fl - s.fx) * 0.25, s.fz + (i.fz / fl - s.fz) * 0.25
		local l = sqrt(fx * fx + fz * fz)
		if l > 1e-3 then s.fx, s.fz = fx / l, fz / l end
	end
	return ev
end

function M.copy(a: Sim, b: Sim) for k, v in a :: any do (b :: any)[k] = v end end

-- Reach grows for fast shots so smashes can be blocked back (src/match.js:1791)
function M.reach(d: Derived, speed: number): number return d.reach * (1 + 0.6 * clamp((speed - 11) / 10, 0, 1)) end

function M.closest(cx: number, cy: number, cz: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number): (number, number, number, number)
	local ux, uy, uz = bx - ax, by - ay, bz - az
	local l2 = ux * ux + uy * uy + uz * uz
	local t = if l2 > 1e-9 then clamp(((cx - ax) * ux + (cy - ay) * uy + (cz - az) * uz) / l2, 0, 1) else 1
	local x, y, z = ax + ux * t, ay + uy * t, az + uz * t
	return sqrt((x - cx) ^ 2 + (y - cy) ^ 2 + (z - cz) ^ 2), x, y, z
end
M.abs = abs
return M
