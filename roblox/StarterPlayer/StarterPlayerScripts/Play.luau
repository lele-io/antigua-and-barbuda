--!nonstrict
-- The match on this screen: predicts your own player and hits, follows the server for everything else, and drives the camera.
local Shared = game:GetService("ReplicatedStorage").Shared
local C = require(Shared.Config)
local Net = require(Shared.Net)
local Phys = require(Shared.ShuttlePhysics)
local Sim = require(Shared.PlayerSim)
local Tech = require(Shared.Techniques)
local Controls = require(script.Parent.Controls)
local Bodies = require(script.Parent.Bodies)
local Fx = require(script.Parent.Fx)
local Arena = require(script.Parent.Arena)
local Hud = require(script.Parent.Hud)
local S, TICK = C.STUDS, C.TICK
local clamp, sqrt, abs, min, max, exp = math.clamp, math.sqrt, math.abs, math.min, math.max, math.exp
local M = { m = nil, settings = {}, seq = 0 }
local SWERVE = { Color3.fromHex("#3df5c8"), Color3.fromHex("#ff7ae0") }
local cam = workspace.CurrentCamera
local camAt = Vector3.new(-30, 12, 0)
local idleT = 0

local function v3(x, y, z) return Vector3.new(x * S, y * S, z * S) end
local function skillColor(id) return Color3.fromHex((Tech.BY_ID[id] or { color = "#ffcf5c" }).color) end

-- ------------------------------------------------------------------ start / stop
function M.start(q)
	M.stop()
	local me = q.actors[q.me]
	local side = if me.team == 1 then -1 else 1
	local m = { q = q, me = q.me, team = me.team, side = side, bodies = {}, poses = {}, buffs = {}, sim = Sim.new(side), d = nil, iced = false, hist = {}, acc = 0, sendN = 0, ex = 0, ey = 0, ez = 0,
		state = "intro", fl = { on = false, hitId = 0, n = 0, st = Phys.new(0, 1.15, 0, 0, 0, 0), lastTeam = 0, netted = false, ts = 1, hist = {}, down = false, lead = 0 }, cds = { 0, 0, 0, 0 }, decoys = {}, score = q.score, t = 0, aimX = -side * 6, aimZ = 0, sx = 0, sy = 0, sz = 0 }
	m.ball = Fx.newShuttle()
	for i = 1, #q.actors do m.buffs[i] = {} end
	M.m = m
	if M.pendingD then m.d, m.iced = M.pendingD[1], M.pendingD[2] ~= nil and M.pendingD[2] end
	Arena.build(q.arena)
	Controls.yaw, Controls.pitch = if side < 0 then 0 else math.pi, 0.3
	local S1 = me.stand and Tech.STANDS[me.stand]
	Controls.layout({ skill = me.skill, rush = S1 ~= nil and table.find(S1.kit, "rush") ~= nil, duo = S1 ~= nil and table.find(S1.kit, "duo") ~= nil })
	for i, a in q.actors do
		task.spawn(function()
			local b = Bodies.new(a.rig, { team = a.team, name = a.name, me = i == q.me })
			if M.m ~= m then if b then b:destroy() end else m.bodies[i] = b end
		end)
	end
	Hud.start(m)
end
function M.stop()
	local m = M.m
	if not m then return end
	M.m = nil
	for _, b in m.bodies do b:destroy() end
	for _, d in m.decoys do d.ball.destroy() end
	m.ball.destroy()
	Fx.place(Fx.shadow, 0, 0, false); Fx.place(Fx.marker, 0, 0, false); Fx.place(Fx.markerDot, 0, 0, false)
	Arena.wash(nil)
	Hud.stop()
end

-- ------------------------------------------------------------------ flights
local function clearDecoys(m)
	for _, d in m.decoys do d.ball.destroy() end
	table.clear(m.decoys)
end
local function fly(m, st, hitId, lastTeam, ts)
	local f = m.fl
	f.on, f.st, f.hitId, f.lastTeam, f.ts, f.n, f.netted, f.down, f.lead, f.slip = true, st, hitId, lastTeam, ts or 1, 0, false, false, 0, 0
	f.hist = { [0] = { st.px, st.py, st.pz, sqrt(st.vx ^ 2 + st.vy ^ 2 + st.vz ^ 2) } }
	clearDecoys(m)
end
local function stepShuttle(f, dt)
	for _ = 1, 2 do
		if f.down then break end
		local ev = Phys.advance(f.st, dt / 2 * f.ts, f.netted)
		if ev == "net" then f.netted = true elseif ev == "down" then f.down = true end
	end
end
-- keep the drawn shuttle continuous when its path is corrected, and let the difference fade
local function easeFrom(m, x, y, z)
	m.sx, m.sy, m.sz = x - m.fl.st.px, y - m.fl.st.py, z - m.fl.st.pz
	if m.sx ^ 2 + m.sy ^ 2 + m.sz ^ 2 > 36 then m.sx, m.sy, m.sz = 0, 0, 0 end
end
local function landing(m)
	local f = m.fl
	m.land = Phys.simulate(table.clone(f.st), 6)
end
local function hitFx(m, h, mine)
	local st = h.st
	local pos = v3(st.px, st.py, st.pz)
	local col = if h.sk and Tech.BY_ID[h.sk] then skillColor(h.sk) elseif h.kind == "smash" then Color3.fromHex("#ff5a3a") else Color3.fromHex("#ffcf5c")
	m.ball.color(if st.j then SWERVE[h.team] elseif h.sk then col elseif h.kind == "smash" then Color3.fromHex("#ff5a3a") else Color3.fromHex("#ff9a4d"))
	Fx.burst(pos, col, if h.kind == "smash" then 30 else 10 + 12 * (h.c or 0), if h.kind == "smash" then 34 else 18, if h.kind == "smash" then 1.3 else 0.8)
	if h.kind == "smash" then
		Fx.shock(pos, col, 7)
		Fx.sound("smash"); Fx.sound("smash2")
		Fx.kick(if mine then 0.5 else 0.3)
		m.fov = if mine then 6 else 3
	else
		Fx.sound(if h.kind == "serve" then "serve" elseif h.kind == "power" then "power" else "hit", 1 + (h.c or 0) * -0.2)
		Fx.kick(0.08 + 0.14 * (h.c or 0))
	end
end

local on = {}
function on.d(q)
	M.pendingD = q
	if M.m then M.m.d, M.m.iced = q[1], q[2] end
end
function on.intro(_, m) m.state = "intro"; Hud.intro() end
function on.serve(q, m)
	m.state, m.server, m.score, m.serveTeam = "serve", q.by, q.score, q.serveTeam
	m.fl.on, m.fl.hitId, m.land, m.rally = false, q.hitId, nil, 0
	m.ball.trail:Clear()
	clearDecoys(m)
	Hud.serve(q)
end
function on.hit(h, m)
	local f = m.fl
	local mine = h.by == m.me
	local ox, oy, oz = f.st.px + m.sx, f.st.py + m.sy, f.st.pz + m.sz
	local pred = m.pred
	local seen = if mine and pred then min(f.n, 45) else 0
	m.pred, m.state, m.lastKind, m.rally, m.hidden = nil, "rally", h.kind, h.rally, h.hidden and h.team ~= m.team
	fly(m, h.st, h.hitId, h.team, h.ts)
	landing(m)
	if seen > 0 then
		-- the swing was already shown: catch the real flight up, then slip back into server time during the flight
		hitFx(m, { st = table.clone(h.st), kind = h.kind, c = h.c, sk = h.sk, team = h.team }, mine)
		for _ = 1, seen do stepShuttle(f, TICK) end
		f.lead = seen
	else
		hitFx(m, h, mine)
	end
	easeFrom(m, ox, oy, oz)
	if h.decoys then
		for i = 1, 3 do
			local st = table.clone(h.st)
			st.vz += (i - 2) * 3.2 + (if i == 2 then 1.8 else 0)
			st.vx *= 0.94 + i * 0.03
			local b = Fx.newShuttle(true)
			b.color(skillColor("hierophant"))
			table.insert(m.decoys, { st = st, ball = b })
		end
	end
	if h.pf and mine then Fx.sound("perfect") end
	Fx.note(h.rally)
	Hud.hit(h, mine)
end
function on.turn(q, m)
	local f = m.fl
	local ox, oy, oz = f.st.px + m.sx, f.st.py + m.sy, f.st.pz + m.sz
	fly(m, q.st, q.hitId, f.lastTeam, q.ts)
	landing(m)
	easeFrom(m, ox, oy, oz)
	if q.why == "cord" then Hud.pop("NET CORD!", "#fff2b0") elseif q.why == "crazyd" then Hud.pop("Restored!", "#ff8ad8") end
end
function on.point(q, m)
	m.state, m.score, m.serveTeam, m.land, m.pred, m.hidden = "point", q.score, q.serveTeam, nil, nil, false
	local f = m.fl
	if q.team ~= 0 and f.on then
		Fx.sound("floor")
		Fx.burst(v3(q.x, 0.2, q.z), C.TEAM[q.team], 26, 22, 1, 0.6)
		Fx.shock(v3(q.x, 0.05, q.z), C.TEAM[q.team], 6, true)
	end
	f.down = true
	if q.team == m.team then Fx.sound("win") elseif q.team ~= 0 then Fx.sound("lose") end
	Hud.point(q)
end
function on.buffs(q, m)
	local id, list = q[1], q[2]
	local was = m.buffs[id]
	m.buffs[id] = list
	local b = m.bodies[id]
	local color = nil
	if list.awaken then color = skillColor(m.q.actors[id].skill) else for k in list do if Tech.BY_ID[k] then color = skillColor(k) end end end
	if b then b:glow(color) end
	if id == m.me then
		if list.awaken and not was.awaken then Arena.wash(color) elseif was.awaken and not list.awaken then Arena.wash(nil) end
		Hud.buffs(list, was)
	end
end
function on.skill(q, m)
	local s = Tech.BY_ID[q[2]]
	if not s then return end
	m.q.actors[q[1]].skill = q[2]
	local p = m.poses[q[1]] or m.sim
	Fx.burst(v3(p.x, p.y + 1, p.z), Color3.fromHex(s.color), 24, 20, 1.1, 0.6)
	Fx.shock(v3(p.x, 0.1, p.z), Color3.fromHex(s.color), 7, true)
	Fx.sound("skill")
	Hud.cut(m.q.actors[q[1]], s.name, s.color, false)
end
function on.awaken(q, m)
	local A, s = Tech.AWAKEN[q[2]], Tech.BY_ID[q[2]]
	local p = m.poses[q[1]] or m.sim
	Fx.pillar(v3(p.x, p.y, p.z), Color3.fromHex(s.color))
	Fx.kick(0.7)
	Fx.sound("awaken")
	Hud.cut(m.q.actors[q[1]], A.name, s.color, true)
end
function on.stand(q, m)
	local st = Tech.STANDS[q[2]]
	local p = m.poses[q[1]] or m.sim
	Fx.pillar(v3(p.x, p.y, p.z), Color3.fromHex(st.color))
	Fx.sound("skill")
	Hud.cut(m.q.actors[q[1]], if q[3] == "rush" then st.cry or st.name else st.name, st.color, false)
end
function on.pop(q) Hud.pop(q[1], q[2]) end
function on.left(q, m) m.q.actors[q[1]].name = q[2]; Hud.pop(q[2] .. " takes the seat", "#b3a796") end
function M.event(name, data)
	if name == "start" then M.start(data); return end
	if on[name] and (M.m or name == "d") then on[name](data, M.m) end
end

-- ------------------------------------------------------------------ server snapshots
Net.Snapshot.OnClientEvent:Connect(function(b)
	local m = M.m
	if not m then return end
	local tick, poses, ack, own, cds = Net.unpackSnapshot(b)
	if m.tick and tick <= m.tick then return end -- an older packet arrived late
	m.tick = tick
	for i, p in poses do
		if i == m.me then continue end
		local o = m.poses[i]
		if not o then m.poses[i] = p; p.age = 0; p.tx, p.ty, p.tz = p.x, p.y, p.z
		else o.tx, o.ty, o.tz, o.vx, o.vz, o.fx, o.fz, o.sw, o.charge, o.age = p.x, p.y, p.z, p.vx, p.vz, p.fx, p.fz, p.sw, p.charge, 0 end
	end
	m.cds = cds
	-- own player: take the server's state, then replay the inputs it has not seen yet
	while m.hist[1] and m.hist[1].seq <= ack do table.remove(m.hist, 1) end
	local s = m.sim
	local ox, oy, oz = s.x, s.y, s.z
	for k, v in own do s[k] = v end
	if m.d then for _, f in m.hist do Sim.step(s, m.d, f, m.side, TICK, m.iced) end end
	local dx, dy, dz = ox - s.x, oy - s.y, oz - s.z
	if dx * dx + dz * dz > 9 then m.ex, m.ey, m.ez = 0, 0, 0 else m.ex += dx; m.ey += dy; m.ez += dz end
end)

-- ------------------------------------------------------------------ one tick
local function atRacket(m, k)
	local f = m.fl
	if not f.on or f.down or f.lastTeam == m.team then return nil end
	local b = f.hist[f.n]
	local a = f.hist[f.n - 1] or b
	if not b then return nil end
	local cx, cy, cz = Sim.hitCenter(m.sim)
	local d, x, y, z = Sim.closest(cx, cy, cz, a[1], a[2], a[3], b[1], b[2], b[3])
	if x * m.side > 0 and y >= 0.15 and d <= Sim.reach(m.d, b[4]) * k then return x, y, z end
	return nil
end
-- Show your own hit at once. The server decides the real one; this copy has no luck in it and is replaced a moment later.
local function predictHit(m, x, y, z)
	local s, d = m.sim, m.d
	s.hit = true
	local ox, c = -m.side, s.power
	local smash = c >= 0.5 and y >= 2.15
	local tx, tz = clamp(m.aimX * ox, 0.9, C.HALF_L - 0.25) * ox, clamp(m.aimZ, -C.HALF_W + 0.25, C.HALF_W - 0.25)
	if smash then tx = ox * (2 + (abs(tx) - 0.9) / (C.HALF_L - 1.15) * 3) end
	local sol = Phys.solveShot(x, y, z, tx, tz, 0.9 * d.shot * (1 + 0.62 * c), 0, if smash then 0.6 else 0, { clear = 0.3, dive = if smash then C.SMASH_DIVE else nil, g = m.q.g, coarse = true })
	local f = m.fl
	m.pred = { st = f.st, n = f.n, hist = f.hist, hitId = f.hitId, lastTeam = f.lastTeam, ts = f.ts, t = 0 }
	fly(m, Phys.new(x, y, z, sol.vx, sol.vy, sol.vz, 0, if smash then 0.6 else 0, if smash then C.SMASH_DIVE else 0, m.q.g), f.hitId, m.team, 1)
	m.land = nil
end
local function tick(m)
	local f = m.fl
	-- the shuttle first, so the input carries the flight tick that is on screen
	if f.on then
		f.n += 1
		local dt = TICK
		if f.lead > 0 then local k = min(0.2, f.lead); f.lead -= k; dt *= 1 - k end
		if not f.down then stepShuttle(f, dt) end
		local st = f.st
		f.hist[f.n] = { st.px, st.py, st.pz, sqrt(st.vx ^ 2 + st.vy ^ 2 + st.vz ^ 2) }
		for _, d in m.decoys do Phys.step(d.st, TICK / 2); Phys.step(d.st, TICK / 2) end
	end
	if m.pred then
		m.pred.t += TICK
		if m.pred.t > 0.5 then -- the server did not agree: go back to the flight it knows
			local p = m.pred
			m.pred = nil
			fly(m, p.st, p.hitId, p.lastTeam, p.ts)
			f.n, f.hist = p.n, p.hist
			for _ = 1, math.floor(p.t * 60) do f.n += 1; stepShuttle(f, TICK); f.hist[f.n] = { f.st.px, f.st.py, f.st.pz, 5 } end
		end
	end
	if not m.d then return end
	local i = Controls.frame()
	local s = m.sim
	i.fx, i.fz = m.aimX - s.x, m.aimZ - s.z
	local l = max(1e-3, sqrt(i.fx ^ 2 + i.fz ^ 2))
	i.fx /= l; i.fz /= l
	i.ax, i.az, i.hitId, i.ft = clamp(m.aimX, -60, 60), clamp(m.aimZ, -60, 60), f.hitId, if m.pred then m.pred.n else f.n
	if s.sw == 1 and not s.tapOnly and m.state == "rally" and atRacket(m, 0.95) then i.rel = true end -- a held swing lets go when the shuttle arrives
	M.seq += 1 -- never restarts: leftover inputs from the last match must not outrank the new ones
	i.seq = M.seq
	Net.quantize(i)
	table.insert(m.hist, i)
	if #m.hist > 90 then table.remove(m.hist, 1) end
	local ev = Sim.step(s, m.d, i, m.side, TICK, m.iced)
	if ev.released then Fx.sound("swing") end
	if ev.dashed then Fx.sound("dash"); m.fov = 4; Fx.burst(v3(s.x, 0.5, s.z), Color3.fromHex("#fbf6ea"), 10, 12, 0.8) end
	if ev.jumped then Fx.sound("jump") end
	if ev.landed then Fx.sound("land") end
	if s.sw == 2 and not s.hit and m.state == "rally" and not m.pred then
		local x, y, z = atRacket(m, 1)
		if x then predictHit(m, x, y, z) end
	end
	m.sendN += 1
	if m.sendN % 2 == 0 then
		local list = {}
		for k = max(1, #m.hist - C.INPUT_HISTORY + 1), #m.hist do table.insert(list, m.hist[k]) end
		Net.Input:FireServer(Net.packInputs(list))
	end
end

-- ------------------------------------------------------------------ every frame
local function aim(m)
	local size = cam.ViewportSize
	local ray = cam:ViewportPointToRay(size.X / 2, size.Y * 0.41)
	local o, d = ray.Origin, ray.Direction
	local t = if d.Y < -0.02 then -o.Y / d.Y else 1e9
	-- above the horizon: aim at the back line in that direction
	local far = (m.side * -1 * C.HALF_L * S - o.X) / (if abs(d.X) < 0.05 then 0.05 * -m.side else d.X)
	if t > 1e6 or t > 60 * S then t = clamp(far, 0, 60 * S) end
	m.aimX, m.aimZ = (o.X + d.X * t) / S, (o.Z + d.Z * t) / S
end
function M.frame(dt)
	dt = min(dt, 0.1)
	Controls.sens = M.settings.sens or 1
	Controls.update(dt)
	local m = M.m
	cam = workspace.CurrentCamera
	cam.CameraType = Enum.CameraType.Scriptable
	if not m then -- title screen: the lobby, with a slow drift
		idleT += dt
		local a = math.sin(idleT * 0.16) * 0.06
		cam.FieldOfView = 50
		cam.CFrame = CFrame.lookAt(v3(-3 + a * 30, 8.4 + math.sin(idleT * 0.21) * 0.3, 27), v3(1.5 + a * 6, 4.4, -8))
		return
	end
	if not m.paused then
		m.t += dt
		m.acc = min(m.acc + dt, 0.2)
		while m.acc >= TICK do
			m.acc -= TICK
			tick(m)
		end
	end
	local s, f, k = m.sim, m.fl, m.acc
	local fade = exp(-14 * dt)
	m.ex *= fade; m.ey *= fade; m.ez *= fade; m.sx *= fade; m.sy *= fade; m.sz *= fade
	local mx, my, mz = s.x + m.ex + (s.vx + s.dx) * k, s.y + m.ey, s.z + m.ez + (s.vz + s.dz) * k
	local mine = m.bodies[m.me]
	if mine then mine:pose({ x = mx, y = my, z = mz, vx = s.vx + s.dx, vz = s.vz + s.dz, fx = s.fx, fz = s.fz, sw = s.sw, charge = s.charge }, dt) end
	for i, p in m.poses do
		p.age += dt
		local lead, e = min(p.age, 0.1), 1 - exp(-18 * dt)
		local gx, gz = p.tx + p.vx * lead, p.tz + p.vz * lead
		if abs(gx - p.x) + abs(gz - p.z) > 4 then p.x, p.y, p.z = gx, p.ty, gz end
		p.x += (gx - p.x) * e; p.y += (p.ty - p.y) * (1 - exp(-26 * dt)); p.z += (gz - p.z) * e
		if m.bodies[i] then m.bodies[i]:pose(p, dt) end
	end
	-- shuttle
	local st = f.st
	if f.on then
		local x, y, z = st.px + st.vx * k * f.ts + m.sx, st.py + st.vy * k * f.ts + m.sy, st.pz + st.vz * k * f.ts + m.sz
		if f.down then x, y, z = st.px + m.sx, max(0.08, st.py), st.pz + m.sz end
		m.ball.set(v3(x, y, z), Vector3.new(st.vx, st.vy, st.vz), if m.hidden then 0.96 else nil)
		Fx.place(Fx.shadow, x, z, not m.q.noMarker)
		for _, d in m.decoys do d.ball.set(v3(d.st.px, max(0.1, d.st.py), d.st.pz), Vector3.new(d.st.vx, d.st.vy, d.st.vz)) end
	elseif m.server then
		local p = if m.server == m.me then { x = mx, z = mz, fx = s.fx, fz = s.fz } else m.poses[m.server]
		if p then
			local x, z = p.x + p.fx * 0.65 - p.fz * 0.2, p.z + p.fz * 0.65 + p.fx * 0.2
			st.px, st.py, st.pz = x, 1.15, z
			m.ball.set(v3(x, 1.15, z), Vector3.zero)
			Fx.place(Fx.shadow, x, z, false)
		end
	else m.ball.set(Vector3.new(0, -300, 0), Vector3.zero) end
	local b = m.buffs[m.me]
	local show = m.land and f.on and not f.down and f.lastTeam ~= m.team and not m.q.noMarker and m.state == "rally"
		and (m.lastKind == "smash" or m.q.hawk or b.vision or (b.awaken and (m.q.actors[m.me].skill == "vision" or m.q.actors[m.me].skill == "kcrimson")))
	Fx.place(Fx.marker, if show then m.land.x else 0, if show then m.land.z else 0, show)
	Fx.place(Fx.markerDot, if show then m.land.x else 0, if show then m.land.z else 0, show)
	-- camera
	local first = (M.settings.first or 0) > 0.5
	if mine then mine:hide(first) end
	local cy, sy, cp, sp = math.cos(Controls.yaw), math.sin(Controls.yaw), math.cos(Controls.pitch), math.sin(Controls.pitch)
	local dir, right = Vector3.new(cy * cp, -sp, sy * cp), Vector3.new(-sy, 0, cy)
	local head = v3(mx, my + 1.5, mz)
	local want = if first then head + Vector3.new(0, 0.4, 0) else head - dir * Controls.dist * S + right * 1.2 * S
	if want.Y < 0.8 then want = Vector3.new(want.X, 0.8, want.Z) end
	camAt = if first or (camAt - want).Magnitude > 60 then want else camAt:Lerp(want, 1 - exp(-12 * dt))
	Fx.shake = max(0, Fx.shake - dt * 2.4)
	local q = Fx.shake ^ 2 * 1.4
	local off = Vector3.new((math.random() - 0.5) * q, (math.random() - 0.5) * q, (math.random() - 0.5) * q)
	m.fov = (m.fov or 0) * exp(-8 * dt)
	cam.FieldOfView = 55 + (if first then 15 else 0) + m.fov
	cam.CFrame = CFrame.lookAlong(camAt + off, dir)
	cam.Focus = CFrame.new(head)
	aim(m)
	Hud.frame(m, dt)
end
return M
