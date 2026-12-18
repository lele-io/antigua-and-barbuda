--!nonstrict
-- What the awakening abilities look like (server side: Abil.luau). Events are { type, ... }; a helper lives until its owner's awakening ends.
local TweenService = game:GetService("TweenService")
local Shared = game:GetService("ReplicatedStorage").Shared
local C = require(Shared.Config)
local Phys = require(Shared.ShuttlePhysics)
local Tech = require(Shared.Techniques)
local MK = require(script.Parent.MapKit)
local Kit = require(script.Parent.Kit)
local Fx = require(script.Parent.Fx)
local Arena = require(script.Parent.Arena)
local V, S, NEON = Vector3.new, C.STUDS, Enum.Material.Neon
local M = { st = {}, zones = {}, anims = {} }
local folder = Instance.new("Folder")
folder.Name = "AbilityFx"
folder.Parent = workspace
local OFF = { shadow = false }
local function box(size, pos, color, mat, rot, t) MK.root = folder; return MK.box(size, pos, color, mat or NEON, rot, { t = t or 0, shadow = false }) end
local function ball(size, pos, color, mat, rot, t) MK.root = folder; return MK.blob(size, pos, color, mat or NEON, rot, { t = t or 0, shadow = false }) end
local function disc(r, x, z, color, t) MK.root = folder; return MK.cyl(r * 2, 0.03, V(x, 0.03, z), color, NEON, nil, { t = t or 0.5, shadow = false }) end
local function hex(c) return Color3.fromHex(c) end
local function sm(x) x = math.clamp(x, 0, 1); return x * x * (3 - 2 * x) end
local function pose(m, id) return if id == m.me then m.sim else m.poses[id] or m.sim end
local function at(m, id, y) local p = pose(m, id); return V(p.x, p.y + (y or 0), p.z) end
local function hand(m, id)
	local b = m.bodies[id]
	local h = b and b.rig:FindFirstChild("LeftHand")
	return if h then h.Position / S else at(m, id, 1.1)
end
local function anim(life, step, done) table.insert(M.anims, { t = 0, life = life, step = step, done = done }) end
-- a straight glowing line between two points that fades
function M.line(a, b, color, life, w)
	if (a - b).Magnitude < 0.05 then return end
	MK.root = folder
	local p = MK.beam(a, b, w or 0.08, color, NEON, OFF)
	anim(life, function(k) p.Transparency = k end, function() p:Destroy() end)
end
function M.bolt(a, b, color, life)
	local q = a
	for i = 1, 6 do
		local n = if i == 6 then b else a:Lerp(b, i / 6) + V(math.random() - 0.5, math.random() - 0.5, math.random() - 0.5) * 0.7
		M.line(q, n, color, life, 0.09)
		q = n
	end
end
local function burst(p, color, n) Fx.burst(p * S, hex(color), n or 34, 22, 1, 0.5); Fx.shock(p * S, hex(color), 6) end

-- ------------------------------------------------------------------ one helper per technique
local function lion() -- a lion of fire, built from parts, walking along +X
	local g = { folder = Instance.new("Model"), legs = {} }
	MK.root = g.folder
	local function p(size, pos, color, shape) local o = (if shape then MK.blob else MK.box)(size, pos, color, NEON, nil, { t = 0.12, shadow = false }); return o end
	local body = p(V(1.5, 0.6, 0.6), V(0, 0.95, 0), "#ff6a24", true)
	p(V(0.8, 0.7, 0.66), V(0.5, 1.05, 0), "#ff8a3a", true)
	p(V(0.5, 0.5, 0.46), V(0.98, 1.3, 0), "#ffb054", true)
	p(V(0.26, 0.2, 0.26), V(1.22, 1.2, 0), "#ffd88a")
	for i = 0, 10 do local a = i / 11 * 6.28; local c = p(V(0.16, 0.5, 0.2), V(0.78, 1.28 + math.cos(a) * 0.42, math.sin(a) * 0.42), if i % 2 == 0 then "#ffd23d" else "#ff5a1f"); c.CFrame = CFrame.new(c.Position) * CFrame.Angles(a, 0, 0) end
	for _, z in { -0.12, 0.12 } do p(V(0.04, 0.07, 0.08), V(1.2, 1.38, z), "#ffffff") end
	for _, x in { -0.55, 0.55 } do for _, z in { -0.2, 0.2 } do table.insert(g.legs, { o = p(V(0.18, 0.75, 0.18), V(x, 0.4, z), "#ff7a2d"), x = x, z = z }) end end
	for i = 1, 5 do p(V(0.16, 0.16, 0.16), V(-0.7 - i * 0.14, 1.05 + i * 0.1, 0), if i == 5 then "#ffd23d" else "#ff6a24") end
	local e = Instance.new("ParticleEmitter")
	e.Texture, e.Rate, e.Lifetime, e.Speed = "rbxasset://textures/particles/fire_main.dds", 40, NumberRange.new(0.3, 0.6), NumberRange.new(2, 5)
	e.Color, e.Size, e.LightEmission, e.Acceleration = ColorSequence.new(hex("#ffc04d"), hex("#ff3a10")), NumberSequence.new(1.6, 0), 0.8, V(0, 12, 0)
	e.Parent = body
	g.folder.PrimaryPart = body
	g.folder.WorldPivot = CFrame.new()
	g.folder.Parent = folder
	return g
end
local START, FRAME, SAVED = {}, {}, {}
function START.thorns(m, s, _, vines)
	s.vines = {}
	for i, q in vines do
		local parts = { disc(1.3, q.x, q.z, "#2f7d3a", 0.55) }
		for k = 1, 9 do
			local a = k / 9 * 6.28
			table.insert(parts, box(V(0.1, 0.6 + math.random() * 0.4, 0.1), V(q.x + math.cos(a) * 0.95, 0.28, q.z + math.sin(a) * 0.95), if k % 3 == 0 then "#a33a5a" else "#3f9a49", Enum.Material.Grass, CFrame.Angles(math.sin(a) * 0.5, 0, -math.cos(a) * 0.5)))
		end
		s.vines[i] = { x = q.x, z = q.z, parts = parts, till = 0 }
	end
end
function FRAME.thorns(_, s) for _, q in s.vines do local low = os.clock() < q.till; for i, p in q.parts do p.Transparency = if i == 1 then (if low then 0.85 else 0.55) else (if low then 1 else 0) end end end
function SAVED.thorns(_, s, h, p)
	for _, q in s.vines do if math.abs(q.x - h.ax) + math.abs(q.z - h.az) < 0.1 then q.till = os.clock() + 4.5 end end
	for _ = 1, 8 do M.line(V(h.ax + math.random() - 0.5, 0.1, h.az + math.random() - 0.5), p + V(math.random() - 0.5, 0, math.random() - 0.5) * 0.6, "#3fbf5a", 0.4) end
end
function START.wall(m, s, id)
	s.side = if m.q.actors[id].team == 1 then -1 else 1
	s.wall = box(V(0.06, 0.1, C.HALF_W * 2 + 0.6), V(s.side * 0.35, 0, 0), "#ffcf6b", Enum.Material.ForceField)
	s.flash = 0
end
function FRAME.wall(_, s, _, dt)
	local h = (C.NET_H + 0.7) * sm(s.t / 0.5)
	s.flash = math.max(0, s.flash - dt)
	s.wall.Size, s.wall.CFrame, s.wall.Transparency = V(0.06, math.max(0.05, h), C.HALF_W * 2 + 0.6) * S, CFrame.new(V(s.side * 0.35, h / 2, 0) * S), 0.3 - s.flash * 0.6
end
function SAVED.wall(_, s) s.flash = 0.4 end
function START.flame(m, s, id)
	local side = if m.q.actors[id].team == 1 then -1 else 1
	s.lion = lion()
	s.x, s.z, s.gx, s.gz, s.yaw, s.jump = side * C.HALF_L * 0.5, 0, side * C.HALF_L * 0.5, 0, 0, 0
end
function FRAME.flame(_, s, _, dt)
	local dx, dz = s.gx - s.x, s.gz - s.z
	local d = math.sqrt(dx * dx + dz * dz)
	if d > 0.05 then local k = math.min(1, (if d > 2 then 7.5 else 4.5) * dt / d); s.x += dx * k; s.z += dz * k; s.yaw = math.atan2(-dz, dx) end
	s.jump = math.max(0, s.jump - dt)
	local cf = CFrame.new(V(s.x, math.sin(s.jump / 0.6 * math.pi) * 1.4, s.z) * S) * CFrame.Angles(0, s.yaw, math.sin(s.jump / 0.6 * math.pi) * 0.4)
	s.lion.folder:PivotTo(cf)
	for i, L in s.lion.legs do
		local a = if d > 0.05 then math.sin(s.t * (if d > 2 then 18 else 11) + (if i == 1 or i == 4 then 0 else math.pi)) * 0.7 else 0
		L.o.CFrame = cf * CFrame.new(V(L.x, 0.75, L.z) * S) * CFrame.Angles(0, 0, a) * CFrame.new(0, -0.36 * S, 0)
	end
end
function SAVED.flame(_, s) s.jump = 0.6 end
local function giant(color, k, back, t)
	return function(m, s, id, dt)
		local b = m.bodies[id]
		if not b or b.cine then return end
		if not s.big then
			s.big = b:spirit(hex(color), k)
			s.big.Parent = folder
			for _, p in s.big:GetChildren() do if p.Transparency < 1 then p.Transparency = t end end
		end
		s.swat = math.max(0, (s.swat or 0) - dt)
		local cut = math.sin(s.swat / 0.45 * math.pi)
		local p = pose(m, id)
		local side = if m.q.actors[id].team == 1 then -1 else 1
		s.big:PivotTo(CFrame.lookAlong(V(p.x + side * back, p.y, p.z) * S + V(0, b.height * k, 0), V(p.fx, 0, p.fz)) * CFrame.Angles(-cut * 0.35, cut * 0.5, 0))
		if math.random() < dt * 12 then Fx.burst(V(p.x + side * back + math.random() - 0.5, 1 + math.random() * 3, p.z + math.random() - 0.5) * S, hex(color), 2, 4, 0.8, 0.7) end
	end
end
FRAME.susanoo = giant("#6a4cff", 2.6, 1.6, 0.66)
FRAME.asura = giant("#7affb0", 1.9, 0.7, 0.7)
function SAVED.susanoo(_, s) s.swat = 0.45 end
SAVED.asura = SAVED.susanoo
-- Mikasa: a red figure circling your back court on two wires; a save is a dive with a thunder spear
function FRAME.titan(m, s, id, dt)
	local b = m.bodies[id]
	if not b or b.cine then return end
	if not s.mk then
		s.mk = b:spirit(hex("#e04a4a"), 0.92)
		s.mk.Parent = folder
		for _, p in s.mk:GetChildren() do if p.Transparency < 1 then p.Transparency = 0.25 end end
		s.wire = { box(V(0.03, 0.03, 1), V(0, 0, 0), "#d8e0ea"), box(V(0.03, 0.03, 1), V(0, 0, 0), "#d8e0ea") }
		s.a, s.pos = 0, nil
	end
	local side = if m.q.actors[id].team == 1 then -1 else 1
	s.a += dt * 0.55
	local home = V(side * C.HALF_L * 0.55 + math.cos(s.a) * 2.4, 3.6 + math.sin(s.a * 2) * 0.4, math.sin(s.a) * 3)
	local pos, lean, D = home, 0.4, s.dive
	if D then
		D.t += dt
		if D.t < 0.3 then local k = sm(D.t / 0.3); pos = D.from:Lerp(D.to, k); lean = 0.9
		else
			if not D.boom then D.boom = true; burst(D.to, "#ff9a3d", 60); Fx.kick(0.35) end
			local k = sm((D.t - 0.3) / 1.1)
			pos, lean = D.to:Lerp(home, k), 0.5
			if k >= 1 then s.dive = nil end
		end
	end
	local was = s.pos or pos
	s.pos = pos
	local d = pos - was
	if d.Magnitude > 1e-3 then s.dir = (s.dir or V(1, 0, 0)):Lerp(V(d.X, 0, d.Z), math.min(1, dt * 8)) end
	local look = if s.dir and s.dir.Magnitude > 1e-4 then s.dir else V(1, 0, 0)
	s.mk:PivotTo(CFrame.lookAlong(pos * S, look) * CFrame.Angles(-lean, 0, 0))
	for i, w in s.wire do
		local to = V(pos.X + side * 2, 14, (if i == 1 then 1 else -1) * (C.HALF_W + 4))
		w.Size, w.CFrame = V(0.08, 0.08, (to - pos).Magnitude * S), CFrame.lookAt((pos + to) / 2 * S, to * S)
	end
end
function SAVED.titan(_, s, h) if s.pos then s.dive = { t = 0, from = s.pos, to = V(h.ax, 1.1, h.az) } end end
function START.bolt(_, s)
	s.yo = { ball(V(0.34, 0.34, 0.14), V(0, 0, 0), "#7a4ad8"), ball(V(0.16, 0.16, 0.18), V(0, 0, 0), "#ffd25c") }
	s.str = box(V(0.02, 0.02, 1), V(0, 0, 0), "#e8eef5")
end
function FRAME.bolt(m, s, id, dt)
	local h = hand(m, id)
	local p = h - V(0, 0.25 + 0.35 * math.abs(math.sin(s.t * 3.2)), 0)
	if s.throw then
		s.throw.t += dt
		local k = s.throw.t / 0.55
		if k >= 1 then s.throw = nil else p = h:Lerp(s.throw.to, math.sin((if k < 0.45 then k / 0.45 else 1 - (k - 0.45) / 0.55) * math.pi / 2)) end
	end
	for _, q in s.yo do q.CFrame = CFrame.new(p * S) * CFrame.Angles(0, 0, s.t * 18) end
	local d = h - p
	s.str.Size, s.str.CFrame = V(0.05, 0.05, d.Magnitude * S), CFrame.lookAt((h + p) / 2 * S, h * S)
end
function SAVED.bolt(_, s, _, p) s.throw = { t = 0, to = p } end
function START.frost(m, s, id)
	local side = if m.q.actors[id].team == 1 then -1 else 1
	MK.root = folder
	s.ice = MK.box(V(C.HALF_L, 0.02, C.HALF_W * 2), V(-side * C.HALF_L / 2, 0.02, 0), "#bfefff", Enum.Material.Ice, nil, { t = 0.45, shadow = false, refl = 0.25 })
end
function START.rubber(m, s, id)
	local side = if m.q.actors[id].team == 1 then -1 else 1
	for i = 1, 4 do s["r" .. i] = disc(0.5 + i * 0.7, -side * C.HALF_L / 2, 0, if i % 2 == 0 then "#ffffff" else "#ffd0e8", 0.8) end
end
function START.splitter(_, s)
	Arena.cutNet(true)
	s.undo = function() Arena.cutNet(false) end
	s.cut = box(V(0.05, 0.05, C.HALF_W * 2 + 0.8), V(0, C.NET_H * 0.62, 0), "#ff2b3d")
	s.ghost = box(V(0.02, C.NET_H * 0.38, C.HALF_W * 2 + 0.6), V(0, C.NET_H * 0.81, 0), "#ff3b4d", nil, nil, 0.85)
	Fx.burst(V(0, C.NET_H, 0) * S, hex("#ff2b3d"), 60, 24, 1, 0.6)
end
local voids
function M.void(t)
	if voids then return end
	voids = Kit.gui("VoidFlood", 8, Enum.ScreenInsets.None)
	local f = Kit.make("CanvasGroup", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = hex("#04030c"), BackgroundTransparency = 0.05, GroupTransparency = 1, Parent = voids })
	for _ = 1, 150 do
		local k = math.random(1, 4)
		Kit.make("Frame", { Position = UDim2.fromScale(math.random(), math.random()), Size = UDim2.fromOffset(k, k), BackgroundColor3 = hex(MK.pick({ "#ffffff", "#9fd8ff", "#c7a0ff" })), Parent = f })
	end
	TweenService:Create(f, TweenInfo.new(0.3), { GroupTransparency = 0.12 }):Play()
	task.delay(t * 0.55, function() TweenService:Create(f, TweenInfo.new(t * 0.45), { GroupTransparency = 1 }):Play() end)
	task.delay(t, function() if voids then voids:Destroy(); voids = nil end end)
end

-- ------------------------------------------------------------------ lifetime
local function drop(s)
	if s.undo then s.undo() end
	local function kill(o) if typeof(o) == "Instance" then o:Destroy() elseif type(o) == "table" then for _, k in o do kill(k) end end end
	kill(s)
end
function M.clear()
	for id, s in M.st do drop(s) end
	table.clear(M.st); table.clear(M.anims); table.clear(M.zones)
	folder:ClearAllChildren()
	M.path = nil
	if voids then voids:Destroy(); voids = nil end
end
local on = {}
function on.start(m, id, skill, extra)
	if M.st[id] then drop(M.st[id]) end
	local s = { skill = skill, t = 0 }
	M.st[id] = s
	if START[skill] then START[skill](m, s, id, extra) end
	if (skill == "domain" or skill == "infinity") and m.q.actors[id].team ~= m.team then s.flood = true end -- once the cutscene is over
end
on["end"] = function(_, id) if M.st[id] then drop(M.st[id]); M.st[id] = nil end end
function on.after(m, id, x, z)
	local b = m.bodies[id]
	if b then b:after(hex("#8fd8ff"), 2.6) end
end
function on.lion(_, id, x, z) local s = M.st[id]; if s and s.lion then s.gx, s.gz = x, z end end
function on.steal(m, from, to, skill)
	local a, b, c = at(m, from, 1.3), at(m, to, 1.3), Tech.BY_ID[skill].color
	M.bolt(a, b, "#1a0010", 0.4); M.line(a, b, c, 0.5, 0.14)
	burst(a, c)
end
function on.wave(m, id, dir)
	local side = if m.q.actors[id].team == 1 then -1 else 1
	local x, w = -side * C.HALF_L / 2, C.HALF_W + 1
	local p, crest = box(V(C.HALF_L + 1, 2.2, 0.6), V(x, 1.1, -dir * w), "#5fc8ff", Enum.Material.Glass, nil, 0.4), box(V(C.HALF_L + 1, 0.3, 0.9), V(x, 2.3, -dir * w), "#ffffff", nil, nil, 0.3)
	anim(0.65, function(k)
		local z = -dir * w + dir * w * 2 * k
		p.Position, crest.Position, p.Transparency, crest.Transparency = V(x, 1.1, z) * S, V(x, 2.3, z) * S, 0.4 + 0.5 * k, 0.3 + 0.6 * k
		Fx.burst(V(x + (math.random() - 0.5) * C.HALF_L, math.random() * 2, z) * S, hex("#bfeaff"), 3, 14, 0.9, 0.5)
	end, function() p:Destroy(); crest:Destroy() end)
	Fx.kick(0.4); Fx.sound("summon")
end
function on.shove(m, _, z) burst(V(0, 1, z), "#ff3b3b", 50); Fx.shock(V(0, 1, z) * S, hex("#ff3b3b"), 3.5 * S); Fx.kick(0.6); Fx.sound("smash") end
function on.reroute(m, id, x, y, z) local p = V(x, y, z); M.line(at(m, id, 1.4), p, "#00f0ff", 0.4, 0.1); burst(p, "#00f0ff"); Fx.sound("skill", 1.6) end
function on.flash(_, _, x0, z0, x, z) M.bolt(V(x0, 1, z0), V(x, 1, z), "#4fe0ff", 0.3); Fx.shock(V(x, 0.1, z) * S, hex("#4fe0ff"), 3 * S, true) end
function on.zone(_, kind, x, z, life, a)
	local Z = { t = 0, life = life, parts = {} }
	local function add(p) table.insert(Z.parts, { p, p.Transparency }); return p end
	if kind == "crater" then
		add(disc(1.45, x, z, "#ff7a2d", 0.3)); add(disc(1.2, x, z, "#2a1a12", 0)).Material = Enum.Material.Slate
		Z.parts[2][1].Size += V(0.06, 0, 0)
		for i = 1, 8 do local q = i / 8 * 6.28; MK.root = folder; add(MK.rock(V(x + math.cos(q) * 1.35, 0.06, z + math.sin(q) * 1.35), 0.14 + math.random() * 0.1, "#4a3a2e")) end
		Fx.burst(V(x, 0.3, z) * S, hex("#8a6a4a"), 40, 18, 1.2, 0.8); Fx.sound("smash")
	elseif kind == "decay" then
		add(disc(1.35, x, z, "#6b6f78", 0.35)).Material = Enum.Material.CrackedLava
		Fx.burst(V(x, 0.2, z) * S, hex("#9aa3ad"), 40, 10, 1.2, 1)
	elseif kind == "slash" then
		add(box(V(14, 0.03, 0.18), V(x, 0.05, z), "#ff1a3a", nil, CFrame.Angles(0, a, 0)))
		add(box(V(14, 0.02, 0.34), V(x, 0.04, z), "#2a0008", nil, CFrame.Angles(0, a, 0), 0.4))
		Fx.shock(V(x, 1, z) * S, hex("#ff1a3a"), 8)
	else
		Z.spin = { x = x, z = z, list = {} }
		for i = 1, 22 do Z.spin.list[i] = add(box(V(0.5, 0.16, 0.1), V(x, 0, z), if i % 3 == 0 then "#ffd23d" else "#ff5a1f", nil, nil, 0.25)) end
		Fx.sound("awaken", 1.5, 0.5)
	end
	table.insert(M.zones, Z)
end
function M.event(m, q) if on[q[1]] then on[q[1]](m, table.unpack(q, 2)) end end

-- ------------------------------------------------------------------ hits and frames
function M.hit(m, h)
	local st = h.st
	local p = V(st.px, st.py, st.pz)
	if h.as then
		local color = Tech.BY_ID[h.as].color
		burst(p, color)
		Fx.sound("skill", 1.2)
		if h.as == "thunder" then M.bolt(at(m, h.by, 1), p, "#ffe14d", 0.3); M.bolt(V(p.X, 9, p.Z), p, "#ffe14d", 0.3)
		elseif h.as == "demon" and m.bodies[h.by] then -- Liebe rises out of black mist and grabs it
			local g = m.bodies[h.by]:spirit(hex("#3a0018"), 1.05)
			g.Parent = folder
			for _, s in { -1, 1 } do MK.root = g; local o = MK.box(V(0.1, 0.45, 0.1), V(0, 0, 0), "#14060a", NEON, nil, OFF); o.CFrame = g:GetPivot() * CFrame.new(s * 0.5, 2.8, 0) * CFrame.Angles(0, 0, -s * 0.5) end
			local face = V(-(if h.team == 1 then -1 else 1), 0, 0)
			local tall = m.bodies[h.by].height
			anim(1, function(k)
				g:PivotTo(CFrame.lookAlong(V(h.ax, -1.2 + 1.2 * sm(k / 0.18), h.az) * S + V(0, tall, 0), face))
				if k > 0.7 then for _, q in g:GetChildren() do if q:IsA("BasePart") and q ~= g.PrimaryPart then q.Transparency = math.max(q.Transparency, (k - 0.7) / 0.3) end end end
				Fx.burst(V(h.ax, 0.5 + math.random(), h.az) * S, hex("#5a0a2a"), 2, 6, 1, 0.6)
			end, function() g:Destroy() end)
		end
		local s = M.st[h.by]
		if s and SAVED[h.as] then SAVED[h.as](m, s, h, p) end
	end
	if h.bf then for i = 1, 3 do M.bolt(p, p + V(math.random() - 0.5, (math.random() - 0.5) * 0.7, math.random() - 0.5) * 3, if i % 2 == 0 then "#ff1a3a" else "#1a0010", 0.25) end end
end
-- the shuttle came out of a portal, or the stopped time ran out
function M.jump(m, T, x, y, z)
	local a, b = V(x, y, z), V(T.st.px, T.st.py, T.st.pz)
	if T.k == "portal" then
		for _, p in { a, b } do
			for i = 1, 3 do
				MK.root = folder
				local d = MK.cyl(1.7 - i * 0.4, 0.05, p, if i == 2 then "#1a0a30" else "#b08cff", NEON, CFrame.Angles(0, 0, math.pi / 2), { t = 0.25, shadow = false })
				anim(0.8, function(k) d.Transparency = 0.25 + 0.75 * k end, function() d:Destroy() end)
			end
			burst(p, "#b08cff")
		end
		Fx.sound("skill", 1.4)
	else
		burst(b, "#ffd23d", 50); Fx.shock(b * S, hex("#ffd23d"), 9); Fx.kick(0.4); Fx.sound("awaken", 1.7, 0.6)
		require(script.Parent.Hud).pop("THE WORLD!", "#ffd23d", 30)
	end
end
-- Chemical Reaction: the whole path of a shot coming at you is drawn
local function drawPath(m)
	local f, a = m.fl, m.mine
	local show = a.skill == "flow" and m.buffs[m.me].awaken and f.on and not f.down and f.lastTeam ~= m.team
	if M.path and (not show or M.path.id ~= f.hitId) then for _, p in M.path.parts do p:Destroy() end; M.path = nil end
	if not show or M.path then return end
	local parts, n, last = {}, 0, V(f.st.px, f.st.py, f.st.pz)
	MK.root = folder
	Phys.simulate(table.clone(f.st), 6, function(x, y, z)
		n += 1
		if n % 8 == 0 then local p = V(x, y, z); table.insert(parts, MK.beam(last, p, 0.04, "#7affd0", NEON, { t = 0.2, shadow = false })); last = p end
		return nil
	end)
	M.path = { id = f.hitId, parts = parts }
end
function M.frame(m, dt)
	for id, s in M.st do
		s.t += dt
		if s.flood and not m.freeze then s.flood = nil; M.void(3.6) end
		if FRAME[s.skill] then FRAME[s.skill](m, s, id, dt) end
	end
	for i = #M.anims, 1, -1 do
		local A = M.anims[i]
		A.t += dt
		A.step(math.min(1, A.t / A.life))
		if A.t >= A.life then table.remove(M.anims, i); A.done() end
	end
	for i = #M.zones, 1, -1 do
		local Z = M.zones[i]
		Z.t += dt
		if Z.t >= Z.life then for _, p in Z.parts do p[1]:Destroy() end; table.remove(M.zones, i); continue end
		local k = math.min(1, (Z.life - Z.t) / 0.4)
		if k < 1 then for _, p in Z.parts do p[1].Transparency = 1 - (1 - p[2]) * k end end
		if Z.spin then
			for j, p in Z.spin.list do
				local h = j / #Z.spin.list
				local a, r = j * 2.4 + Z.t * 9, 0.35 + h * 1.1
				p.CFrame = CFrame.new(V(Z.spin.x + math.cos(a) * r, h * 4.5, Z.spin.z + math.sin(a) * r) * S) * CFrame.Angles(0, -a + math.pi / 2, 0)
			end
		end
	end
	drawPath(m)
end
return M
