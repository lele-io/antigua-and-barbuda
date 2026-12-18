--!nonstrict
-- What the powers of Event Horizon and Cupidium look like. Events come from the server as { type, ... } (Powers.luau).
local Debris = game:GetService("Debris")
local TweenService = game:GetService("TweenService")
local Shared = game:GetService("ReplicatedStorage").Shared
local C = require(Shared.Config)
local MK = require(script.Parent.MapKit)
local Fx = require(script.Parent.Fx)
local V, S, NEON = Vector3.new, C.STUDS, Enum.Material.Neon
local M = { list = {} }
local VIOLET, PINK, GOLD, ROSE = Color3.fromHex("#c77dff"), Color3.fromHex("#ff5c9a"), Color3.fromHex("#ffd25c"), Color3.fromHex("#ff2c4c")
local folder = Instance.new("Folder")
folder.Name = "PowerFx"
folder.Parent = workspace
local function box(...) MK.root = folder; return MK.box(...) end
local function ball(...) MK.root = folder; return MK.blob(...) end
local function disc(r, pos, color, t, h) MK.root = folder; return MK.cyl(r * 2, h or 0.04, pos, color, NEON, nil, { t = t, shadow = false }) end
-- something that lives for a while and moves: fn(age 0..life, dt)
local function live(parts, life, fn, tag)
	local q = { parts = parts, life = life, t = 0, fn = fn, tag = tag }
	table.insert(M.list, q)
	return q
end
local function fade(p, life, props)
	props = props or {}
	props.Transparency = 1
	TweenService:Create(p, TweenInfo.new(life), props):Play()
	Debris:AddItem(p, life)
end
function M.clear()
	for _, q in M.list do for _, p in q.parts do p:Destroy() end end
	table.clear(M.list)
	folder:ClearAllChildren()
end
function M.frame(dt)
	for i = #M.list, 1, -1 do
		local q = M.list[i]
		q.t += dt
		if q.t >= q.life or q.dead then
			for _, p in q.parts do if p.Parent then fade(p, 0.3) end end
			table.remove(M.list, i)
		else q.fn(q.t, dt) end
	end
end

-- a hole in the air: black ball, bright disc, streaks falling in
function M.hole(x, y, z, size, life)
	local at = V(x, y, z)
	local b = ball(V(1, 1, 1) * size, at, "#000000", NEON, nil, { shadow = false })
	b.Color = Color3.new()
	local rim = {}
	for i, q in { { 3.2, "#7a2ce0", 0.6 }, { 2.5, "#c77dff", 0.35 }, { 1.8, "#ffe0b0", 0.05 } } do rim[i] = disc(size * q[1] / 2, at, q[2], q[3], 0.03 * i) end
	live({ b, table.unpack(rim) }, life or 1.2, function(t)
		local k = math.min(1, t / 0.12) * (1 - math.clamp((t - (life or 1.2) + 0.25) / 0.25, 0, 1))
		b.Size = V(1, 1, 1) * math.max(0.05, size * k) * S
		for i, p in rim do p.CFrame = CFrame.new(at * S) * CFrame.Angles(0.5 + i * 0.05, t * 6, math.pi / 2 + 0.35); p.Size = V(0.1, size * ({ 3.2, 2.5, 1.8 })[i] * k * S, size * ({ 3.2, 2.5, 1.8 })[i] * k * S) end
	end)
	Fx.burst(at * S, VIOLET, 40, 26, 1, 0.5)
	Fx.shock(at * S, VIOLET, size * 3 * S)
end
local function petals(at, n, speed) Fx.burst(at * S, ROSE, n, speed * S, 0.9, 1.1); Fx.burst(at * S, PINK, n, speed * 0.7 * S, 0.7, 1.3) end
-- the holder's hit. pos = Vector3 metres
function M.hit(m, h)
	local st = h.st
	local at = V(st.px, st.py, st.pz)
	if h.pw == "hole" then M.hole(st.px, 0.6, st.pz, 1.1); Fx.sound("awaken", 1.5, 0.7); Fx.kick(0.4)
	elseif h.pw == "photon" then Fx.shock(at * S, GOLD, 8); Fx.burst(at * S, GOLD, 34, 24, 1, 0.5); Fx.sound("perfect", 0.7)
	elseif h.pw == "sling" then Fx.shock(at * S, VIOLET, 9); Fx.sound("power")
	elseif h.pw == "heart" then petals(at, 26, 5); Fx.shock(at * S, PINK, 9); Fx.sound("perfect", 1.3) end
	local cu = h.cu or {}
	if cu.kiss then petals(at, 18, 3) end
	if cu.five then Fx.shock(at * S, PINK, 7); Fx.burst(at * S, PINK, 24, 18, 1, 0.5) end
	if cu.god then Fx.shock(at * S, GOLD, 12); Fx.burst(at * S, GOLD, 50, 30, 1.2, 0.8) end
	if cu.love then Fx.burst(at * S, PINK, 12, 8, 0.8, 0.8) end
	if h.core and h.core > 1.01 then Fx.burst(at * S, Color3.fromHex("#ffe0a0"), math.floor(8 + (h.core - 1) * 150), 16, 0.9, 0.4) end
	if h.mass and h.mass > 0 then Fx.burst(at * S, Color3.fromHex("#6a2cff"), 8 + h.mass * 6, 12, 1.3, 0.6); if h.mass >= 3 then Fx.kick(0.12 * h.mass) end end
	-- trail colour of special shots
	local col = if h.pw == "hole" or h.pw == "sling" then VIOLET elseif h.pw == "photon" then GOLD elseif h.pw == "heart" or cu.kiss then PINK elseif cu.god then GOLD elseif cu.five then PINK elseif h.mass and h.mass > 1 then Color3.fromHex("#8a3dff") else nil
	if col then m.ball.color(col) end
	m.petal = if h.pw == "heart" or cu.kiss then PINK elseif h.mass and h.mass > 1 then Color3.fromHex("#6a2cff") else nil
end
-- every frame: petals behind a kissed shuttle, the photon ring
function M.shuttle(m, pos)
	if m.petal and m.fl.on and not m.fl.down and math.random() < 0.6 then Fx.burst(pos, m.petal, 2, 3, 0.7, 0.7) end
end
local function bodyPos(m, id) local p = if id == m.me then m.sim else m.poses[id]; return if p then V(p.x, p.y, p.z) else V(0, 0, 0) end
local function hand(m, id)
	local b = m.bodies[id]
	local h = b and b.rig:FindFirstChild("LeftHand")
	return if h then h.Position / S else bodyPos(m, id) + V(0, 1, 0)
end

local on = {}
function on.grab(_, _, x, z)
	for _, q in M.list do if q.tag == "well" then q.flare = 1 end end
	Fx.shock(V(x, 0.2, z) * S, VIOLET, 9, true)
	Fx.burst(V(x, 0.4, z) * S, VIOLET, 30, 20, 1, 0.5)
	Fx.sound("skill", 0.7)
end
function on.well(m, _, x, z, life)
	local flight = math.min(life, if m.land and math.abs(m.land.x - x) < 0.6 then m.land.time or 0.4 else 0.4)
	local rings, rocks = {}, {}
	for i, q in { { 1.5, "#4a1a9a", 0.55 }, { 1.05, "#9a4dff", 0.4 }, { 0.6, "#e0b8ff", 0.2 }, { 0.36, "#000000", 0 } } do rings[i] = disc(q[1], V(x, 0.02 + i * 0.012, z), q[2], 1) end
	local arms = {}
	for i = 1, 6 do arms[i] = box(V(0.1, 0.03, 1.1), V(x, 0.08, z), "#e0b8ff", NEON, nil, { t = 1, shadow = false }) end
	for i = 1, 5 do rocks[i] = box(V(1, 1, 1) * (0.1 + math.random() * 0.14), V(x, 0, z), "#3a2a50", Enum.Material.Slate, nil, { shadow = false, t = 1 }) end
	local all = {}
	for _, l in { rings, arms, rocks } do for _, p in l do table.insert(all, p) end end
	local q
	q = live(all, life, function(t, dt)
		local k = math.clamp((t - flight) / 0.2, 0, 1) * math.clamp((life - t) / 0.4, 0, 1)
		q.flare = math.max(0, (q.flare or 0) - dt * 1.4)
		local g = 1 + q.flare * 0.4
		for i, p in rings do local r = ({ 1.5, 1.05, 0.6, 0.36 })[i]; p.Transparency = 1 - k * ({ 0.45, 0.6, 0.8, 1 })[i]; p.Size = V(0.1, r * 2 * g * S, r * 2 * g * S) end
		for i, p in arms do local a = i / 6 * 6.28 - t * 4; p.Transparency = 1 - k * 0.8; p.CFrame = CFrame.new(V(x + math.cos(a) * 0.95 * g, 0.09, z + math.sin(a) * 0.95 * g) * S) * CFrame.Angles(0, -a + 0.6, 0) end
		for i, p in rocks do local a, y = i / 5 * 6.28 + t, (t * 0.5 + i * 0.3) % 1.5; p.Transparency = 1 - k; p.CFrame = CFrame.new(V(x + math.cos(a) * 1.2, y, z + math.sin(a) * 1.2) * S) * CFrame.Angles(t * 2, t, i) end
	end, "well")
end
function on.sling(m, _, id)
	if id == m.me then m.slingT = 0.9 end
	local r = disc(1, bodyPos(m, id) + V(0, 1, 0), "#c77dff", 0.5)
	live({ r }, 0.9, function(t)
		local k = 3.4 - 2.4 * ((t * 2.5) % 1)
		r.Size = V(0.06, k * 2 * S, k * 2 * S)
		r.Transparency = 0.45 + 0.5 * (t / 0.9)
		r.CFrame = CFrame.new((bodyPos(m, id) + V(0, 1, 0)) * S) * CFrame.Angles(0, 0, math.pi / 2)
	end)
	Fx.sound("skill", 0.8)
end
function on.dilate(m, _, side)
	local x = side * C.HALF_L / 2
	local dial = disc(3.6, V(x, 0.06, 0), "#9fd8ff", 0.75)
	local parts = { dial, box(V(C.HALF_L, 3.2, C.HALF_W * 2), V(x, 1.6, 0), "#9fd8ff", Enum.Material.ForceField, nil, { t = 0.5, shadow = false }) }
	for i = 0, 11 do local a = i / 12 * 6.28; table.insert(parts, box(V(0.1, 0.04, 0.5), V(x + math.cos(a) * 3.2, 0.1, math.sin(a) * 3.2), "#ffffff", NEON, CFrame.Angles(0, -a + math.pi / 2, 0), { shadow = false })) end
	local h1, h2 = box(V(0.12, 0.05, 3), V(x, 0.12, 0), "#ffffff", NEON, nil, { shadow = false }), box(V(0.16, 0.05, 2), V(x, 0.12, 0), "#ffffff", NEON, nil, { shadow = false })
	table.insert(parts, h1); table.insert(parts, h2)
	live(parts, 1.5, function(t)
		h1.CFrame = CFrame.new(V(x, 0.12, 0) * S) * CFrame.Angles(0, -t * 1.2, 0) * CFrame.new(0, 0, 1.5 * S)
		h2.CFrame = CFrame.new(V(x, 0.12, 0) * S) * CFrame.Angles(0, -t * 0.15 - 1, 0) * CFrame.new(0, 0, S)
	end)
	Fx.sound("awaken", 1.8, 0.6)
end
function on.kiss(m, _, id) petals(hand(m, id), 14, 3); Fx.sound("perfect", 1.4) end
local function rose(x, z, life, team)
	local parts = {}
	local function add(p) table.insert(parts, p) end
	add(disc(0.8, V(x, 0.03, z), if team == 1 then "#c02040" else "#d02a5a", 0.75))
	for i = 1, 7 do -- thorny vines creeping outward
		local a = i / 7 * 6.28
		add(box(V(0.07, 0.07, 0.75), V(x + math.cos(a) * 0.4, 0.07, z + math.sin(a) * 0.4), "#2f6a34", Enum.Material.Grass, CFrame.Angles(0, -a + math.pi / 2 + 0.3, 0)))
		add(box(V(0.05, 0.16, 0.05), V(x + math.cos(a) * 0.6, 0.12, z + math.sin(a) * 0.6), "#3f8a44", nil, CFrame.Angles(0.4, a, 0.3)))
	end
	add(box(V(0.06, 0.5, 0.06), V(x, 0.28, z), "#2f6a34"))
	for i = 1, 9 do
		local a, r = i * 2.4, 0.04 + i * 0.016
		add(ball(V(0.2, 0.14, 0.1), V(x + math.cos(a) * r, 0.62 - i * 0.012, z + math.sin(a) * r), if i % 2 == 0 then "#e0203c" else "#ff4a68", nil, CFrame.Angles(0.5, -a + math.pi / 2, 0)))
	end
	local home = {}
	for i, p in parts do home[i] = p.CFrame end
	local base = CFrame.new(V(x, 0, z) * S)
	local size = {}
	for i, p in parts do size[i] = p.Size end
	live(parts, life, function(t)
		local k = math.min(1, t / 0.35)
		if k < 1 or t < 0.5 then for i, p in parts do local rel = base:Inverse() * home[i]; p.CFrame = base * (CFrame.new(rel.Position * k) * rel.Rotation); p.Size = size[i] * math.max(0.05, k) end end
	end, "rose" .. team)
end
function on.rose(_, _, x, z, life, team) rose(x, z, life, team); petals(V(x, 0.4, z), 12, 2.5) end
function on.bloom(_, _, team)
	for _, q in M.list do
		if q.tag == "rose" .. team then q.dead = true; local p = q.parts[1].Position / S; petals(p + V(0, 0.4, 0), 40, 7); Fx.shock((p + V(0, 0.1, 0)) * S, ROSE, 2.4 * S, true) end
	end
	Fx.sound("power", 0.8); Fx.kick(0.3)
end
function on.string(m, _, id, x, z)
	local n, parts = 12, {}
	for i = 1, n do parts[i] = box(V(0.05, 0.05, 1), V(0, -50, 0), "#ff1f3d", NEON, nil, { shadow = false }) end
	live(parts, 1, function(t)
		local a, b = hand(m, id), V(x, 0.08, z)
		local function pt(k) return a:Lerp(b, k) + V(0, -math.sin(k * math.pi) * 0.35 + math.sin(k * 9 + t * 8) * 0.05, 0) end
		for i, p in parts do
			local u, w = pt((i - 1) / n), pt(i / n)
			p.Size, p.CFrame = V(0.05 * S, 0.05 * S, (w - u).Magnitude * S), CFrame.lookAt((u + w) / 2 * S, w * S)
		end
	end)
end
function on.wings(m, _, id)
	local parts = {}
	for _ = 1, 14 do table.insert(parts, box(V(0.1, 0.9, 0.22), V(0, -50, 0), "#ffe08a", NEON, nil, { t = 0.15, shadow = false })) end
	live(parts, 3, function(t)
		local b = m.bodies[id]
		if not b then return end
		local flap = math.sin(t * 7) * 0.25
		for i, p in parts do
			local s, k = if i > 7 then -1 else 1, (i - 1) % 7
			p.CFrame = b.root.CFrame * CFrame.new(s * 0.3, 1.2, 0.7) * CFrame.Angles(0, s * (0.4 + flap), -s * (0.5 + k * 0.24)) * CFrame.new(0, (1 + k * 0.12) * 1.5, 0)
		end
	end)
	Fx.sound("awaken", 1.6, 0.6)
end
function on.arrow(m, _, id)
	local p = bodyPos(m, id)
	local shaft = box(V(0.12, 2.4, 0.12), p + V(0, 14, 0), "#ffd25c", NEON, nil, { shadow = false })
	local a = live({ shaft }, 0.35, function(t) shaft.CFrame = CFrame.new((bodyPos(m, id) + V(0, 14 - 13 * t / 0.35, 0)) * S) end)
	task.delay(0.35, function() if M.list and a then Fx.pillar(bodyPos(m, id) * S, PINK); if m.bodies[id] then m.bodies[id]:bigRacket(3) end end end)
	Fx.sound("awaken", 1.3)
end
function on.arrowEnd(m, _, id) if m.bodies[id] then m.bodies[id]:bigRacket(1) end end
function on.throneEnd() Fx.kick(0.4) end
function on.steal(m, _, from, to)
	local h = {}
	for i, q in { { -0.16, 0.1, 0.4 }, { 0.16, 0.1, -0.4 } } do h[i] = ball(V(0.34, 0.5, 0.3), V(0, -50, 0), "#ff3a78", NEON, CFrame.Angles(0, 0, q[3])) end
	live(h, 1, function(t)
		local k = t * t * (3 - 2 * t)
		local at = (bodyPos(m, from) + V(0, 1.2, 0)):Lerp(bodyPos(m, to) + V(0, 1.2, 0), k) + V(0, math.sin(k * math.pi) * 3, 0)
		for i, p in h do p.CFrame = CFrame.new(at * S) * CFrame.Angles(0, t * 4, 0) * CFrame.new((if i == 1 then -0.13 else 0.13) * S, 0, 0) * CFrame.Angles(0, 0, if i == 1 then 0.55 else -0.55) end
	end)
end
function M.event(m, q) if on[q[1]] then on[q[1]](m, table.unpack(q)) end end
return M
