--!nonstrict
-- The themed world an awakening opens (src/domain.js): hides the arena's scenery, keeps the court, and can be cut in two for a clash
local Debris = game:GetService("Debris")
local TweenService = game:GetService("TweenService")
local Cine = require(game:GetService("ReplicatedStorage").Shared.Data.CineData)
local C = require(game:GetService("ReplicatedStorage").Shared.Config)
local K = require(script.Parent.MapKit)
local Props = require(script.Parent.DomainProps)
local Arena = require(script.Parent.Arena)
local V, S, MAT = Vector3.new, C.STUDS, Enum.Material
local M = { on = false }
local worlds = {}
local THRONE = { top = "#000000", bot = "#1c0a36", floor = "#050208", floor2 = "#b04aff", pat = 3, part = "ash", pc = "#d8b0ff", n = 400, fog = "#12041c" }

local function pattern(T)
	local p = K.box(V(90, 0.02, 90), V(0, -0.075, 0), T.floor, MAT.SmoothPlastic, nil, { shadow = false })
	if T.pat == 0 then return end
	local g, c = K.gui(p, Enum.NormalId.Top, 1024, 1024), T.floor2
	K.frame(g, 0, 0, 1, 1, T.floor)
	local function bar(x, y, len, w, rot, t) local f = K.frame(g, x - len / 2, y - w / 2, len, w, c, nil, rot); f.BackgroundTransparency = t or 0.55 end
	if T.pat == 1 then for i = 0, 17 do bar(0.5, 0.5, 1.4, 0.003, i * 10, 0.6) end
	elseif T.pat == 2 then for i = 0, 22 do bar(0.5, i / 22, 1, 0.002, 0, 0.35); bar(i / 22, 0.5, 1, 0.002, 90, 0.35) end
	elseif T.pat == 3 then
		for i = 1, 10 do
			local f = K.frame(g, 0.5 - i * 0.07, 0.5 - i * 0.07, i * 0.14, i * 0.14, c, 0.5)
			f.BackgroundTransparency = 1
			local s = Instance.new("UIStroke"); s.Color, s.Thickness, s.Transparency = Color3.fromHex(c), 2.5, 0.5; s.Parent = f
		end
	elseif T.pat == 4 then for i = 0, 15 do bar(0.5, i / 16 + 0.03, 1, 0.03, 0, 0.75) end
	else
		for _ = 1, 26 do -- cracks: crooked lines running outward
			local a, x, y = K.r(0, 6.28), 0.5 + K.r(-0.3, 0.3), 0.5 + K.r(-0.3, 0.3)
			for _ = 1, 6 do
				local l = K.r(0.02, 0.06)
				bar(x + math.cos(a) * l / 2, y + math.sin(a) * l / 2, l * 1.05, 0.003, math.deg(a), 0.3)
				x += math.cos(a) * l; y += math.sin(a) * l; a += K.r(-0.7, 0.7)
			end
		end
	end
end
local PART = { -- particles of each world: texture, speed, size, fall
	ash = { "smoke", 0.6, 0.12, 0.3 }, stars = { "spark", 0.1, 0.25, 0 }, slashes = { "spark", 5, 0.3, 0 }, motes = { "spark", 0.3, 0.2, 0.1 }, cards = { "spark", 1, 0.5, -0.5 }, sparks = { "spark", 2.5, 0.22, 0 },
	snow = { "spark", 0.8, 0.16, -1.2 }, bubbles = { "smoke", 0.8, 0.2, 1 }, embers = { "spark", 1.4, 0.2, 0.8 }, leaves = { "spark", 1, 0.26, -0.5 }, streaks = { "smoke", 7, 0.15, 0 }, steam = { "smoke", 1, 1.6, 0.8 },
	butterflies = { "spark", 1, 0.35, 0.2 }, bits = { "spark", 0.4, 0.25, -2 },
}
local function build(theme, sx, keep)
	local T = if theme == "throne" then THRONE else Cine.THEME[theme] or Cine.THEME.void
	local root = Instance.new("Folder")
	root.Name = "Domain"
	local seed = 1
	for i = 1, #theme do seed += string.byte(theme, i) * 97 end
	K.begin(root, seed)
	K.sky({ stops = { { 0, T.bot }, { 0.3, Color3.fromHex(T.bot):Lerp(Color3.fromHex(T.top), 0.45) }, { 0.75, T.top }, { 1, T.top } }, below = T.fog, az = 0, stars = if T.part == "stars" or T.part == "bits" then 900 elseif T.part == "ash" then 200 else 0 })
	if T.moon then K.disc(if sx > 0 then 0.45 else math.pi - 0.45, 0.42, 34, T.moon, 0.02, 138) end
	K.box(V(290, 1, 290), V(0, -0.6, 0), T.floor, MAT.SmoothPlastic, nil, { shadow = false })
	pattern(T)
	local q = PART[T.part]
	K.particles(V(52, 14, 36), V(0, 7, 0), { tex = q[1], rate = math.clamp(T.n / 7, 14, 60), life = 3, speed = q[2], size = q[3], color = T.pc, acc = V(0, q[4] * 0.5, 0), spread = 180, glow = if q[1] == "spark" then 0.8 else 0.2, t = if q[1] == "smoke" then 0.5 else 0.1 })
	local tick = Props.build(theme, sx)
	if keep then -- half a world: keep = -1 or 1, the side of the net it fills
		for _, p in root:GetDescendants() do
			if not p:IsA("BasePart") then continue end
			local x = p.Position.X
			if math.abs(x) < 6 and p.Size.X > 60 * S then
				p.Size, p.CFrame = V(p.Size.X / 2, p.Size.Y, p.Size.Z), p.CFrame + V(keep * p.Size.X / 4, 0, 0)
				for _, g in p:GetChildren() do if g:IsA("SurfaceGui") then g:Destroy() end end
			elseif x * keep < 0 then p:Destroy() end
		end
	end
	root.Parent = workspace
	local w = { root = root, tick = tick, T = T, theme = theme, side = sx }
	table.insert(worlds, w)
	return w
end
local function drop()
	for _, w in worlds do w.root:Destroy() end
	table.clear(worlds)
end
local function light(T)
	local dark = (function() local c = Color3.fromHex(T.bot); return c.R + c.G + c.B end)()
	local soft = Color3.fromHex(T.pc):Lerp(Color3.new(1, 1, 1), 0.35)
	local amb = soft:Lerp(Color3.new(), if dark > 1.6 then 0.45 else 0.35):ToHex()
	Arena.tint({ clock = 13, bright = if dark > 1.6 then 2 else 1.1, ambient = amb, out = amb, top = "#000000", haze = 0.02, air = T.fog })
end
-- a bubble of colour that bursts out from the owner: the swap happens behind it
local function wave(at, color)
	local p = Instance.new("Part")
	p.Shape, p.Material, p.Color, p.Transparency = Enum.PartType.Ball, MAT.Neon, Color3.fromHex(color), 0.35
	p.Anchored, p.CanCollide, p.CanQuery, p.CanTouch, p.CastShadow = true, false, false, false, false
	p.Size, p.Position = V(1, 1, 1), at
	p.Parent = workspace
	TweenService:Create(p, TweenInfo.new(0.45, Enum.EasingStyle.Quad, Enum.EasingDirection.In), { Size = V(1, 1, 1) * 260, Transparency = 0.9 }):Play()
	Debris:AddItem(p, 0.46)
end
local token = 0
function M.open(theme, side, at, delay)
	token += 1
	local my = token
	M.on = true
	local function go()
		if my ~= token then return end
		drop()
		Arena.hide(true)
		light(build(theme, side).T)
	end
	if delay then
		task.delay(math.max(0, delay - 0.3), function() if my == token and at then wave(at, (if theme == "throne" then THRONE else Cine.THEME[theme] or Cine.THEME.void).floor2) end end)
		task.delay(delay, go)
	else go() end
end
-- Two domains at once: a's world behind a, b's behind b, with a bright seam over the net
function M.split(ta, sa, tb, sb)
	token += 1
	M.on = true
	drop()
	Arena.hide(true)
	local A = build(ta, sa, sa)
	local B = build(tb, sb, sb)
	light({ bot = A.T.bot, fog = B.T.fog, pc = Color3.fromHex(A.T.pc):Lerp(Color3.fromHex(B.T.pc), 0.5):ToHex() })
	K.begin(B.root, 5)
	for i = 0, 17 do
		local z = -51 + i * 6
		K.box(V(0.12, 60, 6.5), V(K.r(-0.25, 0.25), 30, z), if i % 2 == 0 then A.T.floor2 else B.T.floor2, MAT.Neon, CFrame.Angles(0, K.r(-0.2, 0.2), 0), { t = 0.55, shadow = false })
	end
end
function M.close()
	if not M.on then return end
	token += 1
	M.on = false
	drop()
	Arena.hide(false)
	Arena.retint()
end
function M.frame(t) for _, w in worlds do w.tick(t) end end
return M
