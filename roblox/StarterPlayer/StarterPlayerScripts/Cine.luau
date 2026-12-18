--!nonstrict
-- Awakening cutscenes (src/liberation.js): ten choreographies with their own three or more hard-cut camera shots, a full-body
-- action and set pieces; plus the Schwarzschild Throne opening. The match stands still while one plays.
local TweenService = game:GetService("TweenService")
local Debris = game:GetService("Debris")
local Shared = game:GetService("ReplicatedStorage").Shared
local C = require(Shared.Config)
local D = require(Shared.Data.CineData)
local Tech = require(Shared.Techniques)
local Kit = require(script.Parent.Kit)
local MK = require(script.Parent.MapKit)
local Fx = require(script.Parent.Fx)
local V, S, NEON = Vector3.new, C.STUDS, Enum.Material.Neon
local M = { cur = nil }
local JOINTS = { "Waist", "Neck", "RightShoulder", "LeftShoulder", "RightElbow", "LeftElbow", "RightWrist", "LeftWrist", "RightHip", "LeftHip", "RightKnee", "LeftKnee" }
local ZERO = { 0, 0, 0 }
local function sm(x) x = math.clamp(x, 0, 1); return x * x * (3 - 2 * x) end
local function lerp(a, b, k) return a + (b - a) * k end
local function at(keys, t, time)
	local i = 1
	while i < #keys and time(keys[i + 1]) <= t do i += 1 end
	local a, b = keys[i], keys[math.min(i + 1, #keys)]
	return a, b, if time(b) > time(a) then sm((t - time(a)) / (time(b) - time(a))) else 1
end
local function byT(k) return k.t end
local function by1(k) return k[1] end

-- ------------------------------------------------------------------ title card
local gui = Kit.gui("Cine", 6, Enum.ScreenInsets.None)
gui.Enabled = false
local barT = Kit.make("Frame", { BackgroundColor3 = Color3.new(), Size = UDim2.fromScale(1, 0.1), Parent = gui })
local barB = Kit.make("Frame", { BackgroundColor3 = Color3.new(), AnchorPoint = Vector2.new(0, 1), Position = UDim2.fromScale(0, 1), Size = UDim2.fromScale(1, 0.1), Parent = gui })
local flash = Kit.make("Frame", { BackgroundColor3 = Color3.new(1, 1, 1), BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), ZIndex = 5, Parent = gui })
local who = Kit.text("", 18, Kit.COL.chalk, Kit.BOLD, { Position = UDim2.fromScale(0.06, 0.7), Size = UDim2.fromScale(0.6, 0.04), TextStrokeTransparency = 0.5, Parent = gui })
local title = Kit.text("", 54, Kit.COL.chalk, Kit.HEAD, { Position = UDim2.fromScale(0.06, 0.74), Size = UDim2.fromScale(0.88, 0.12), AutomaticSize = Enum.AutomaticSize.None, TextScaled = true, TextStrokeTransparency = 0.3, Parent = gui })
Kit.make("UITextSizeConstraint", { MaxTextSize = 64, Parent = title })
local function flashOf(color, a, life)
	flash.BackgroundColor3, flash.BackgroundTransparency = color, 1 - a
	TweenService:Create(flash, TweenInfo.new(life or 0.35), { BackgroundTransparency = 1 }):Play()
end
function M.card(name, text, color, delay)
	gui.Enabled = true
	barT.Size, barB.Size = UDim2.fromScale(1, 0), UDim2.fromScale(1, 0)
	for _, b in { barT, barB } do TweenService:Create(b, TweenInfo.new(0.25), { Size = UDim2.fromScale(1, 0.1) }):Play() end
	who.Text, title.Text, title.TextColor3, title.Position = name, text, color:Lerp(Color3.new(1, 1, 1), 0.3), UDim2.fromScale(0.12, 0.74)
	who.TextTransparency, title.TextTransparency, title.TextStrokeTransparency = 1, 1, 1
	local info = TweenInfo.new(0.35, Enum.EasingStyle.Quad, Enum.EasingDirection.Out, 0, false, delay or 0)
	TweenService:Create(who, info, { TextTransparency = 0 }):Play()
	TweenService:Create(title, info, { TextTransparency = 0, TextStrokeTransparency = 0.3, Position = UDim2.fromScale(0.06, 0.74) }):Play()
end
function M.hideCard() gui.Enabled = false end

-- ------------------------------------------------------------------ one cutscene
local function rootAt(c, t)
	local a, b, u = at(c.act, t, byT)
	local y, f, yaw, bob = lerp(a.y or 0, b.y or 0, u), lerp(a.f or 0, b.f or 0, u), lerp(a.yaw or 0, b.yaw or 0, u), lerp(a.bob or 0, b.bob or 0, u)
	if c.kind == "joy" and t < 1.6 then y += math.abs(math.sin(t * 5.2)) * 1.6 * (1 - t / 1.6) end
	if c.kind == "ascend" or c.kind == "gaze" then y += math.sin(t * 3) * 0.05 * sm(t) end
	return y, f, yaw, bob
end
local function add(c, p) p.Parent = c.folder; return p end
local function glow(c, size, pos, color, t, rot) return add(c, MK.box(size, pos, color or c.hex, NEON, rot, { t = t or 0, shadow = false })) end
local function once(c, key, when) if c.t >= when and not c.fired[key] then c.fired[key] = true; return true end return false end
-- start: p = { x, y, z, fx, fz } in metres, b = the body
function M.start(p, b, side, skill, name, dur)
	M.stop()
	local kind = D.LIB[skill] or "roar"
	local s = Tech.BY_ID[skill]
	local fwd = V(p.fx, 0, p.fz)
	fwd = if fwd.Magnitude > 0.5 then fwd.Unit else V(-side, 0, 0)
	if kind == "onigiri" then fwd = V(0, 0, if p.z > 0 then -1 else 1) end
	local c = { kind = kind, act = D.ACT[kind], cam = D.CAM[kind], t = 0, dur = dur, C0 = V(p.x, 0, p.z), fwd = fwd, right = if kind == "onigiri" then V(side, 0, 0) else V(-fwd.Z, 0, fwd.X), b = b, s = if b then b.height / 3 else 1,
		hex = s.color, col = Color3.fromHex(s.color), fired = {}, folder = Instance.new("Folder"), list = {}, skill = skill }
	local h, sat, v = c.col:ToHSV()
	if v < 0.35 then c.col = Color3.fromHSV(h, sat, 0.6); c.hex = c.col:ToHex() end
	c.folder.Name, c.folder.Parent = "Cine", workspace
	MK.begin(c.folder, 3)
	M.cur = c
	M.card(name, (Tech.AWAKEN[skill] or s).name, c.col, c.cam[2].k[1][1])
	flashOf(c.col, 0.5, 0.3)
	return c
end
function M.reveal(skill) return D.CAM[D.LIB[skill] or "roar"][2].k[1][1] end
function M.stop()
	local c = M.cur
	if not c then return end
	M.cur = nil
	if c.b then c.b.cine = nil end
	if c.ghost then c.ghost:Destroy() end
	c.folder:Destroy()
	gui.Enabled = false
end
local function cross(c, pos, len, w, color, roll, life, t0) -- a slash of light that always faces the camera
	table.insert(c.list, function(t, cam)
		local e = t - t0
		local p = c.fired[pos]
		if not p then p = glow(c, V(0.1, w, 0.05), pos, color); c.fired[pos] = p end
		local L = math.max(0.1, len * sm(e / 0.12) * (1 + 0.3 * sm(e / 0.6)))
		p.Size = V(L, w, 0.05) * S
		p.CFrame = CFrame.lookAt(pos * S, cam) * CFrame.Angles(0, 0, roll)
		p.Transparency = sm((e - life * 0.5) / (life * 0.5))
	end)
end
local function crackFloor(c, pos, R)
	for k = 0, 15 do
		local a, q = k / 16 * 6.28 + math.random() * 0.3, V(pos.X, 0.03, pos.Z)
		for i = 1, 5 do
			local n = q + V(math.cos(a), 0, math.sin(a)) * R / 5 * (0.7 + math.random() * 0.6)
			add(c, MK.beam(q, n, 0.09 * (1.2 - i * 0.18), if k % 2 == 0 then c.hex else "#0a080e", NEON, { shadow = false }))
			q = n; a += (math.random() - 0.5) * 0.9
		end
	end
end
local function rings(pos, color, n)
	for i = 0, n - 1 do task.delay(i * 0.09, function() Fx.shock(pos * S + V(0, 0.3, 0), if i % 2 == 0 then Color3.new(1, 1, 1) else color, (8 + i * 5) * S / 2, true) end) end
end
local function spark(pos, color, n, speed, size, life) Fx.burst(pos * S, color, n, speed * S, (size or 0.25) * S, life) end
local function boom(k) Fx.sound("awaken"); Fx.kick(k or 0.6) end

local PIECES = {}
function PIECES.slam(c, t, R, hand)
	if t > 0.75 and t < 1.5 then c.every(0.05, function() spark(hand, c.col, 3, 1, 0.2, 0.4) end) end
	if once(c, "hit", 1.6) then
		crackFloor(c, c.C0, 5 * c.s); boom(1); rings(c.C0, c.col, 3)
		spark(c.C0 + V(0, 0.4, 0), c.col, 90, 16, 0.5, 1); spark(c.C0 + V(0, 0.3, 0), Color3.fromHex("#bfa98a"), 50, 10, 0.6, 1.2)
		for _ = 1, 18 do
			local a, d, k = math.random() * 6.28, 0.6 + math.random() * 2, 0.2 + math.random() * 0.35
			local from, up = c.C0 + V(math.cos(a) * d, 0.1, math.sin(a) * d), 6 + math.random() * 6
			local p = add(c, MK.rock(from, k, "#6f6456"))
			local home = p.CFrame.Rotation
			table.insert(c.list, function(now)
				local e = now - 1.6
				p.CFrame = CFrame.new((from + V(math.cos(a) * 2 * e, math.max(0, up * e - 4.5 * e * e), math.sin(a) * 2 * e)) * S) * home * CFrame.Angles(e * 4, 0, e * 3)
			end)
		end
	end
end
function PIECES.iaido(c, t, R, hand)
	if t < 1 then c.every(0.15, function() spark(hand, c.col, 2, 0.6, 0.2, 0.4) end) end
	if once(c, "go", 1.02) then
		boom(0.6)
		local a, b = c.C0 + V(0, c.s, 0), R + V(0, c.s, 0)
		for k = 0, 8 do spark(a:Lerp(b, k / 8), c.col, 5, 1.5, 0.3, 0.6) end
		local p = add(c, MK.beam(a, b + (b - a).Unit * 1.5, 0.1, "#ffffff", NEON, { shadow = false }))
		table.insert(c.list, function(now) local e = now - 1.02; p.Transparency = math.min(1, e / 0.6); p.Size = V(0.3 + e * 2.4, 0.3 + e * 2.4, p.Size.Z) end)
	end
	if once(c, "cuts", 1.6) then
		boom(0.9)
		local mid = c.C0:Lerp(R, 0.5) + V(0, 1.2 * c.s, 0)
		for k = 1, 7 do cross(c, mid + V(math.random() - 0.5, (math.random() - 0.5) * 0.8, math.random() - 0.5) * 2, 4 + math.random() * 4, 0.1, if k % 2 == 0 then "#ffffff" else c.hex, math.random() * 3.14, 1.1, 1.6) end
		spark(mid, c.col, 70, 10, 0.4, 0.8)
	end
end
local function emblem(c, size) -- circles and a turning star behind the awakener
	local p = add(c, MK.box(V(size, size, 0.05), c.C0 - c.fwd * 3.5 * c.s + V(0, 2.6 * c.s, 0), "#ffffff", nil, CFrame.lookAlong(Vector3.zero, c.fwd), { t = 1, shadow = false }))
	local g = MK.gui(p, Enum.NormalId.Front, 512, 512)
	local all = Instance.new("CanvasGroup")
	all.Size, all.BackgroundTransparency, all.GroupTransparency = UDim2.fromScale(1, 1), 1, 1
	all.Parent = g
	for _, r in { 0.92, 0.78, 0.4 } do
		local f = MK.frame(all, 0.5 - r / 2, 0.5 - r / 2, r, r, "#000000", 0.5); f.BackgroundTransparency = 1
		local st = Instance.new("UIStroke"); st.Color, st.Thickness = c.col, 6; st.Parent = f
	end
	for k = 0, 3 do local f = MK.frame(all, 0.225, 0.225, 0.55, 0.55, "#000000", nil, k * 22.5); f.BackgroundTransparency = 1; local st = Instance.new("UIStroke"); st.Color, st.Thickness = c.col, 4; st.Parent = f end
	for k = 0, 23 do local a = k / 24 * 6.28; MK.frame(all, 0.5 + math.cos(a) * 0.425 - 0.015, 0.5 + math.sin(a) * 0.425 - 0.004, 0.03, 0.008, c.hex, nil, math.deg(a)) end
	return p, all
end
function PIECES.gaze(c, t, R)
	if not c.emb then c.emb, c.embG = emblem(c, 7 * c.s); c.embR = 0 end
	c.embG.GroupTransparency = 1 - 0.9 * sm(t / 0.9) * (1 - sm((t - c.dur + 0.3) / 0.3))
	c.embR += c.dt * (if t > 2.05 then 46 else 14)
	c.embG.Rotation = c.embR
	local k = (1 + sm((t - 2.05) / 0.6) * 0.6) * 7 * c.s * S
	c.emb.Size = V(k, k, 0.1)
	if once(c, "eyes", 1.55) then boom(0.5); spark(R + V(0, 1.45 * c.s, 0), c.col, 40, 6, 0.3, 0.9); flashOf(c.col, 0.35) end
	if t > 2.05 then c.every(0.06, function() spark(c.C0 + V((math.random() - 0.5) * 8, math.random() * 4, (math.random() - 0.5) * 8), c.col, 1, 0.4, 0.25, 1.2) end) end
end
function PIECES.beam(c, t, R, hand)
	if not c.orb then c.orb = glow(c, V(0.1, 0.1, 0.1), hand, c.hex, 0.25); c.orb.Shape = Enum.PartType.Ball; c.orb2 = glow(c, V(0.1, 0.1, 0.1), hand, "#ffffff"); c.orb2.Shape = Enum.PartType.Ball end
	local k = if t < 1.2 then 0.1 + sm(t / 1.15) * 0.7 * c.s else math.max(0.05, 0.8 * c.s * (1 - (t - 1.2) / 0.4))
	c.orb.Size, c.orb2.Size, c.orb.Position, c.orb2.Position = V(k, k, k) * S, V(k, k, k) * S * 0.55, hand * S, hand * S
	if t < 1.2 then c.every(0.05, function() spark(hand, c.col, 2, 2.5, 0.2, 0.35) end) end
	if once(c, "fire", 1.22) then boom(0.9); flashOf(c.col, 0.5); for i = 1, 5 do task.delay(i * 0.04, function() Fx.shock((hand + c.fwd * i * 4) * S, c.col, 2.5 * S) end) end; c.bm = { glow(c, V(1, 1, 1), hand, c.hex, 0.25), glow(c, V(1, 1, 1), hand, "#ffffff") } end
	if c.bm then
		local e = t - 1.22
		local w, L = math.max(0.02, (0.84 + math.sin(t * 60) * 0.1) * c.s * (1 - sm((e - 1.2) / 0.5))), math.max(0.1, 40 * sm(e / 0.15))
		for i, p in c.bm do
			p.Shape = Enum.PartType.Cylinder
			p.Size = V(L, if i == 1 then w else w * 0.45, if i == 1 then w else w * 0.45) * S
			p.CFrame = CFrame.lookAlong((hand + c.fwd * L / 2) * S, c.fwd) * CFrame.Angles(0, math.pi / 2, 0)
		end
		c.every(0.05, function() spark(hand + c.fwd * math.random() * 18, c.col, 2, 3, 0.25, 0.4) end)
	end
end
function PIECES.ascend(c, t, R)
	if not c.rg then
		c.rg = {}
		for k = 0, 2 do
			local list = {}
			for i = 0, 23 do list[i + 1] = glow(c, V(0.05, 0.05, 6.4 * (1.1 + k * 0.45) / 24), c.C0, if k == 1 then "#ffffff" else c.hex) end
			c.rg[k + 1] = list
		end
	end
	for k, list in c.rg do
		local rr, rot = (1.1 + (k - 1) * 0.45) * c.s, CFrame.new((R + V(0, c.s, 0)) * S) * CFrame.Angles(0.4 + (k - 1) * 0.5 + math.sin(t + k) * 0.3, t * (1.5 + (k - 1) * 0.7) + k, 0)
		local a0 = 1 - 0.9 * sm((t - 0.2 - k * 0.15) / 0.4) * (1 - sm((t - c.dur + 0.3) / 0.3))
		for i, p in list do local a = i / 24 * 6.28; p.CFrame = rot * CFrame.new(math.cos(a) * rr * S, 0, math.sin(a) * rr * S) * CFrame.Angles(0, -a, 0); p.Transparency = a0 end
	end
	c.every(0.05, function() spark(c.C0 + V((math.random() - 0.5) * 3, 0.1, (math.random() - 0.5) * 3), c.col, 1, 2, 0.25, 1.2) end)
	if once(c, "light", 2.2) then Fx.pillar(c.C0 * S, c.col); rings(c.C0, c.col, 2); spark(R + V(0, c.s, 0), Color3.new(1, 1, 1), 50, 7, 0.4, 0.9) end
end
function PIECES.giant(c, t)
	if t < 1 then c.every(0.08, function() spark(c.C0 + V((math.random() - 0.5) * 2, 0.1, (math.random() - 0.5) * 2), Color3.fromHex("#bfa98a"), 2, 2, 0.3, 0.6) end) end
	if t < 2.4 then Fx.shake = math.max(Fx.shake, 0.3) end
	if once(c, "crack", 1) then crackFloor(c, c.C0 - c.fwd * 5 * c.s, 6 * c.s); boom(0.8) end
	if once(c, "giant", 1.62) and c.b then -- a spirit of you, five and a half times your size
		c.ghost = c.b:spirit(c.col, 5.5)
		spark(c.C0 - c.fwd * 6 * c.s + V(0, 3, 0), c.col, 90, 14, 0.8, 1.2)
	end
	if c.ghost then
		local k = sm((t - 1.62) / 0.9)
		c.ghost:PivotTo(CFrame.lookAlong((c.C0 - c.fwd * 6 * c.s) * S + V(0, c.b.height * 5.5 - (1 - k) * 9 * S * c.s, 0), c.fwd))
	end
end
function PIECES.roar(c, t, R)
	if t < 0.85 then c.every(0.04, function() local a = math.random() * 6.28; spark(R + V(math.cos(a), 0.4 + math.random(), math.sin(a)) * 1.6, c.col, 1, 1.5, 0.22, 0.35) end) end
	if once(c, "burst", 0.88) then boom(1); rings(c.C0, c.col, 4); crackFloor(c, c.C0, 4 * c.s); spark(R + V(0, c.s, 0), c.col, 110, 18, 0.5, 1); flashOf(c.col, 0.55) end
	if t > 0.9 and t < 1.8 then Fx.shake = math.max(Fx.shake, 0.45); c.every(0.03, function() spark(c.C0 + V((math.random() - 0.5) * 2.4, 0.1, (math.random() - 0.5) * 2.4), c.col, 2, 6, 0.4, 0.7) end) end
end
function PIECES.dash(c, t, R)
	if t < 0.82 then c.every(0.08, function() spark(c.C0 + V(0, 0.2, 0), c.col, 3, 2.5, 0.25, 0.4) end) end
	if once(c, "go", 0.84) then boom(0.7); Fx.shock((c.C0 + V(0, c.s, 0)) * S, c.col, 8) end
	if t > 0.85 and t < 1.5 and c.b then c.every(0.07, function() c.b:after(c.col, 0.5) end) end
	if once(c, "skid", 1.5) then spark(R + V(0, 0.2, 0), Color3.fromHex("#e8dcc8"), 40, 8, 0.4, 0.7); spark(R + V(0, c.s, 0), c.col, 30, 7, 0.35, 0.8) end
end
function PIECES.joy(c, t, R)
	if t < 1.6 then c.every(0.1, function() spark(R + V(0, 0.1, 0), Color3.new(1, 1, 1), 4, 4, 0.3, 0.5) end) end
	for i = 1, 3 do if once(c, "b" .. i, i * 0.6) then Fx.sound("jump", 0.8 + i * 0.2); Fx.shock(c.C0 * S + V(0, 0.3, 0), c.col, 4 * S, true) end end
	if once(c, "end", 1.9) then boom(0.5); rings(c.C0, c.col, 3); spark(R + V(0, c.s, 0), Color3.new(1, 1, 1), 70, 12, 0.5, 1) end
end
function PIECES.frost(c, t, R)
	if not c.ice then
		c.ice = {}
		for i = 1, 26 do
			local a, d = i / 26 * 6.28 + math.random() * 0.2, 1.4 + math.random() * 2.6
			c.ice[i] = { p = add(c, MK.box(V(1, 1, 1), c.C0, if i % 3 == 0 then "#ffffff" else "#a8dcff", Enum.Material.Ice, nil, { t = 0.1 })), x = math.cos(a) * d, z = math.sin(a) * d, h = 0.8 + math.random() * 2.4, at = 0.2 + d * 0.28, tilt = CFrame.Angles(math.sin(a) * 0.35, math.random() * 3, -math.cos(a) * 0.35) }
		end
	end
	for _, q in c.ice do
		local k = math.max(0.03, sm((t - q.at) / 0.35)) * q.h * c.s
		q.p.Size = V(0.3, k, 0.3) * S
		q.p.CFrame = CFrame.new((c.C0 + V(q.x * c.s, 0, q.z * c.s)) * S) * q.tilt * CFrame.new(0, k / 2 * S, 0)
	end
	c.every(0.05, function() spark(c.C0 + V((math.random() - 0.5) * 6, 2 + math.random() * 2, (math.random() - 0.5) * 6), Color3.new(1, 1, 1), 1, 0.5, 0.15, 1.2) end)
	if once(c, "burst", 2.05) then boom(0.5); rings(c.C0, c.col, 2); flashOf(Color3.new(1, 1, 1), 0.4) end
end
-- Purgatory Onigiri: a purple aura pillar, the face, a red streak into the sky, crossed cuts, and the spirit of Asura behind him
function PIECES.onigiri(c, t, R)
	local red, pur = Color3.fromHex("#ff3b3b"), Color3.fromHex("#a04aff")
	if not c.snow then
		local _, e = MK.particles(V(24, 0.5, 24), c.C0 + c.fwd * 3 + V(0, 9, 0), { rate = 90, life = 4, speed = 1, size = 0.12, color = "#ffffff", dir = Enum.NormalId.Bottom, spread = 20, glow = 0.5 })
		c.snow = e
		add(c, MK.cyl(22, 0.03, c.C0 + c.fwd * 3 + V(0, 0.01, 0), "#eef3ff", nil, nil, { t = 0.2, shadow = false }))
		c.pil = add(c, MK.cyl(2.3 * c.s, 7 * c.s, c.C0 + V(0, 3.5 * c.s, 0), "#a04aff", NEON, nil, { t = 0.6, shadow = false }))
	end
	c.pil.Transparency = if t < 1.55 then 0.62 + 0.1 * math.sin(t * 30) else 1
	if t < 1.55 then c.every(0.05, function() spark(R + V((math.random() - 0.5) * 1.6, math.random() * 3, (math.random() - 0.5) * 1.6), if math.random() < 0.5 then pur else Color3.new(1, 1, 1), 2, 2, 0.2, 0.5) end) end
	if once(c, "face", 0.9) then boom(0.3); flashOf(Color3.fromHex("#c040ff"), 0.35, 0.6) end
	if once(c, "go", 1.55) then
		boom(0.8); flashOf(red, 0.4)
		local _, f = rootAt(c, 2.25)
		local a, b = c.C0 + V(0, c.s, 0), c.C0 + c.fwd * f * c.s + V(0, 4.4 * c.s, 0)
		local p = add(c, MK.beam(a, b, 0.18 * c.s, "#ff3b3b", NEON, { shadow = false }))
		table.insert(c.list, function(now) local e = (now - 1.55) / 0.7; p.Transparency = math.min(1, e); p.Size = V(0.54 + e * 1.6, 0.54 + e * 1.6, p.Size.Z) end)
		spark(c.C0 + V(0, 0.3, 0), Color3.new(1, 1, 1), 60, 8, 0.3, 0.9)
	end
	if t > 1.6 and t < 2.95 then c.every(0.03, function() spark(R + V(0, c.s, 0), if t < 2.3 then red else Color3.fromHex("#ff3df0"), 3, 0.8, 0.35, 0.6) end) end
	if once(c, "cuts", 2.4) then
		local y, f = rootAt(c, 2.4)
		c.mid = c.C0 + c.fwd * f * c.s + V(0, (y + 1) * c.s, 0)
		for k, roll in { 0.8, -0.8, 0 } do cross(c, c.mid + V(0, k * 0.01, 0), (if k == 3 then 5.5 else 4.5) * c.s, 0.13, if k == 3 then "#ffffff" else "#ff3b3b", roll, 1.5, 2.4) end
	end
	if once(c, "erupt", 3) then
		boom(1); flashOf(Color3.new(1, 1, 1), 0.6)
		spark(c.mid, pur, 90, 13, 0.5, 0.9); spark(c.mid, red, 60, 10, 0.45, 0.8)
		for i = 1, 3 do task.delay(i * 0.08, function() Fx.shock(V(c.mid.X, 0.2, c.mid.Z) * S, Color3.new(1, 1, 1), (2 + i * 2.2) * S, true) end) end
	end
	if once(c, "asura", 3.3) and c.b then c.ghost = c.b:spirit(Color3.fromHex("#7affb0"), 1.9) end
	if c.ghost then
		local k = sm((t - 3.3) / 0.5)
		c.ghost:PivotTo(CFrame.lookAlong((R - c.fwd * 0.7 * c.s) * S + V(0, c.b.height * 1.9 - 1.4 * S * (1 - k), 0), c.fwd))
	end
end

-- Step the cutscene and return the camera. nil when it is over.
function M.frame(dt)
	local c = M.cur
	if not c then return nil end
	c.t += dt; c.dt = dt
	local t = c.t
	if t >= c.dur then M.stop(); return nil end
	local y, f, yaw, bob = rootAt(c, t)
	local R = c.C0 + c.fwd * f * c.s + V(0, y * c.s, 0)
	if c.b then
		local a, b, u = at(c.act, t, byT)
		local w = sm(t / 0.2) * (1 - sm((t - c.dur + 0.25) / 0.25))
		local j = {}
		for _, n in JOINTS do local p, q = a.b[n] or ZERO, b.b[n] or ZERO; j[n] = CFrame.Angles(lerp(p[1], q[1], u), lerp(p[2], q[2], u), lerp(p[3], q[3], u)) end
		c.b.cine = { j = j, w = w, cf = CFrame.lookAlong((R + V(0, bob * c.s, 0)) * S + V(0, c.b.height, 0), c.fwd) * CFrame.Angles(0, yaw, 0) }
	end
	local last = c.nextEvery or 0
	c.every = function(gap, fn) if t >= last then c.nextEvery = t + gap / math.max(0.2, Fx.amount); fn() end end
	local hp = c.b and c.b.rig:FindFirstChild("RightHand")
	MK.root = c.folder
	local i = 1
	while i < #c.cam and t >= c.cam[i + 1].k[1][1] do i += 1 end
	local shot = c.cam[i]
	local ka, kb, u = at(shot.k, t, by1)
	local v = {}
	for q = 1, 9 do v[q] = lerp(ka[q], kb[q], u) end
	local function place(o, sd, up, fw) return (o + c.right * sd * c.s + c.fwd * fw * c.s + V(0, up * c.s, 0)) * S end
	local eye, look = place(if shot.at == "R" then R else c.C0, v[2], v[3], v[4]), place(if shot.look == "C" then c.C0 else R, v[5], v[6], v[7])
	if c.kind == "onigiri" and i == 2 and c.b then
		local h = c.b.rig:FindFirstChild("Head")
		if h then look = h.Position; eye = look + c.fwd * lerp(0.95, 0.72, u) * c.s * S end
	end
	PIECES[c.kind](c, t, R, if hp then hp.Position / S else R + V(0, c.s, 0))
	for _, fn in c.list do fn(t, eye) end
	return CFrame.lookAt(eye, look) * CFrame.Angles(0, 0, v[9]), v[8]
end

-- ------------------------------------------------------------------ Schwarzschild Throne: the hole opens over the court
function M.throne(p, b, name, dur)
	M.stop()
	local T = { t = 0, dur = dur, p = V(p.x, p.y, p.z), f = V(p.fx, 0, p.fz).Unit, b = b }
	M.thr = T
	M.card(name, "SCHWARZSCHILD THRONE", Color3.fromHex("#c77dff"), 1.2)
	Fx.sound("awaken")
end
function M.throneFrame(dt)
	local T = M.thr
	if not T then return nil end
	T.t += dt
	local t = T.t
	if t >= T.dur then M.thr = nil; if T.b then T.b.cine = nil end; gui.Enabled = false; return nil end
	if T.b then
		local k = sm(t / 0.8)
		T.b.cine = { j = { RightShoulder = CFrame.Angles(3 * k, 0, 0.1), RightElbow = CFrame.Angles(0.2, 0, 0), LeftShoulder = CFrame.Angles(0.2, 0, -0.9 * k), Waist = CFrame.Angles(0.2 * k, 0, 0), Neck = CFrame.Angles(0.4 * k, 0, 0) }, w = math.min(1, t / 0.2) * (1 - sm((t - T.dur + 0.3) / 0.3)),
			cf = CFrame.lookAlong(T.p * S + V(0, T.b.height, 0), T.f) }
	end
	if t > 0.9 and not T.hit then T.hit = true; flashOf(Color3.fromHex("#8a4dff"), 0.8, 0.5); Fx.kick(1); Fx.sound("awaken", 0.7) end
	local right = V(-T.f.Z, 0, T.f.X)
	if t < 1 then return CFrame.lookAt((T.p + T.f * 2.6 + right * 0.8 + V(0, 0.5, 0)) * S, (T.p + V(0, 1.4, 0)) * S), 46
	elseif t < 2.1 then return CFrame.lookAt(V(lerp(-4, 4, (t - 1) / 1.1), 1.2, 9) * S, V(0, 20, -38) * S) * CFrame.Angles(0, 0, 0.08), 62
	else local k = sm((t - 2.1) / 1.1); return CFrame.lookAt(V(T.p.X * 1.4, lerp(3, 7, k), lerp(6, 11, k)) * S, V(0, 9, -20) * S), 60 end
end
return M
