--!nonstrict
-- One cutscene for every racket summon (Spin, x10, Lucky, Daily) and the Technique Scroll reveal (docs/prompts/PROMPT_SNIPE.md, Phase A).
-- Entry -> portal hit -> luck dice -> flight past the rarity gates -> orb in god rays ("1 in N" climbs, finish roll) -> tension ->
-- crack (Common-Rare) or launch into the sun (Epic+) -> reveal on the pedestal -> exit back to the lobby (racket shows off in hand).
-- x10: dice once, 10 orbs in a row crack (rarest last), hero sequence for the best, then a 10-card grid.
-- Everything random was rolled by the server (Progress A.summon / A.scroll); this only shows it. Numbers: Config.SUMMON.
-- Models: LobbyMeshes SummonOrbTop / SummonOrbBottom / SummonPedestal (models/summon_cine.py, specs in docs/specs/models).
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local UIS = game:GetService("UserInputService")
local StarterGui = game:GetService("StarterGui")
local SoundService = game:GetService("SoundService")
local RS = game:GetService("ReplicatedStorage")
local Shared = RS:WaitForChild("Shared")
local C = require(Shared.Config)
local Rackets = require(Shared.Rackets)
local Tech = require(Shared.Techniques)
local Luck = require(Shared.Luck)
local RacketBuild = require(Shared.RacketBuild)
local Convene = require(script.Parent.Convene)
local LobbyMesh = require(script.Parent.LobbyMesh)
local Fx = require(script.Parent.Fx)
local me = Players.LocalPlayer
local K = C.STUDS
local T = C.SUMMON.t
local V = Vector3.new
local M = {}

local INK = Color3.fromRGB(18, 10, 20)
local HEAVY = Font.new("rbxasset://fonts/families/GothamSSm.json", Enum.FontWeight.Heavy)
local RAINBOW = ColorSequence.new({
	ColorSequenceKeypoint.new(0, Color3.fromHex("#ff4d6d")), ColorSequenceKeypoint.new(0.2, Color3.fromHex("#ff9f3d")), ColorSequenceKeypoint.new(0.4, Color3.fromHex("#ffe14d")),
	ColorSequenceKeypoint.new(0.6, Color3.fromHex("#4dff88")), ColorSequenceKeypoint.new(0.8, Color3.fromHex("#4dc3ff")), ColorSequenceKeypoint.new(1, Color3.fromHex("#c77dff")),
})
local DIE_COL = { [2] = "#4dc3ff", [3] = "#4dff88", [4] = "#ffd23f", [5] = "#ff8a3d", [6] = "#ff4d6d" }
local FIN_TEXT = { shiny = "SHINY!", rainbow = "RAINBOW!" }

-- world spots (studs). The shrine portal faces +z: its swirl part is found at play time (the uploaded Storybook island put it at
-- (0, 22, -28.6)); the stage floats far above the island.
local PORTAL = V(0, 22, -28.6)
local function findPortal()
	local arena = workspace:FindFirstChild("Arena")
	local sw = arena and arena:FindFirstChild("PortalSwirl")
	if sw and sw:IsA("BasePart") then PORTAL = sw.Position - V(0, 2, 0) end
end
local STAGE = V(0, 1600, 0)
local SUN = STAGE + V(0, 420, -700)
local GATE_GAP = 7 * K

-- ------------------------------------------------------------------ sounds: our own WAVs (C:/RobloxProject/models/export/audio/summon,
-- made by models/make_summon_sfx.py). Put the uploaded ids here; until then a built-in sound stands in.
M.SND = {} :: { [string]: string } -- e.g. boom = "rbxassetid://123"
local STAND = {
	boom = { "impact_explosion_03.mp3", 1 }, subbass = { "impact_explosion_03.mp3", 0.4 }, die = { "volume_slider.ogg", 1 }, riser = { "action_falling.ogg", 1.4 },
	bass_hit = { "impact_explosion_03.mp3", 0.6 }, tick = { "volume_slider.ogg", 2.4 }, hold = { "action_falling.ogg", 0.5 }, whoosh = { "action_jump.mp3", 0.8 },
	rumble = { "action_jump_land.mp3", 0.5 }, rise = { "action_falling.ogg", 1.8 }, slam = { "impact_explosion_03.mp3", 1.6 }, drop = { "action_falling.ogg", 0.4 },
	crack = { "action_jump_land.mp3", 1.6 }, launch = { "action_falling.ogg", 0.9 }, chord = { "volume_slider.ogg", 0.5 }, click = { "volume_slider.ogg", 1.6 },
	blip = { "volume_slider.ogg", 3 },
}
local function snd(name: string, pitch: number?, vol: number?): Sound?
	if (Fx.volume or 1) <= 0 then return nil end
	local s = Instance.new("Sound")
	local id, stand = M.SND[name], STAND[name]
	s.SoundId = id or ("rbxasset://sounds/" .. stand[1])
	s.PlaybackSpeed = (pitch or 1) * (if id then 1 else stand[2])
	s.Volume = math.min(1, (vol or 0.8) * (Fx.volume or 1))
	s.Name = "Cine_" .. name
	s.Parent = SoundService
	s:Play()
	s.Ended:Connect(function() s:Destroy() end)
	task.delay(8, function() if s.Parent then s:Destroy() end end)
	return s
end

-- ------------------------------------------------------------------ helpers
local S -- state of the running cutscene
local function now() return os.clock() end
-- wait, but return early when the player skips
local function hold(t: number)
	local t0 = now()
	while now() - t0 < t and not S.skip do RunService.RenderStepped:Wait() end
end
-- run fn(alpha 0..1) every frame for t seconds (stops on skip)
local function anim(t: number, fn: (number) -> ())
	local t0 = now()
	while not S.skip do
		local a = math.min(1, (now() - t0) / t)
		fn(a)
		if a >= 1 then break end
		RunService.RenderStepped:Wait()
	end
end
local function ease(a) return 1 - (1 - a) ^ 3 end
local function tween(o, t, props, style, dir)
	local tw = TweenService:Create(o, TweenInfo.new(t, style or Enum.EasingStyle.Quad, dir or Enum.EasingDirection.Out), props)
	tw:Play()
	return tw
end
local function rcolor(id): Color3
	local r = Rackets.RARITY[id]
	return if r then Color3.fromHex(r.color) else Color3.new(1, 1, 1)
end
local function tierOf(id): number
	local r = Rackets.RARITY[id]
	return if r then r.tier else 0
end
local function make(class, props, parent)
	local o = Instance.new(class)
	for k, v in props do o[k] = v end
	if parent then o.Parent = parent end
	return o
end
local function part(props, parent)
	local p = make("Part", { Anchored = true, CanCollide = false, CanQuery = false, CanTouch = false, CastShadow = false, TopSurface = Enum.SurfaceType.Smooth, BottomSurface = Enum.SurfaceType.Smooth, Material = Enum.Material.SmoothPlastic })
	for k, v in props do p[k] = v end
	p.Parent = parent or S.world
	return p
end
-- big white words with a thick ink edge (the reference look)
local function word(txt: string, props, parent)
	local t = make("TextLabel", { BackgroundTransparency = 1, Text = txt, FontFace = HEAVY, TextColor3 = Color3.new(1, 1, 1), TextScaled = true, Size = UDim2.fromScale(1, 0.1), AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5) })
	for k, v in props do if k ~= "stroke" then t[k] = v end end
	make("UIStroke", { Color = INK, Thickness = props.stroke or 4, LineJoinMode = Enum.LineJoinMode.Round }, t)
	t.Parent = parent or S.gui
	return t
end
local function rainbowOn(o)
	local g = make("UIGradient", { Color = RAINBOW }, o)
	table.insert(S.rainbows, g)
	return g
end
local function commas(n: number): string
	local s = string.format("%d", n)
	local out = s:reverse():gsub("(%d%d%d)", "%1,"):reverse()
	return (out:gsub("^,", ""))
end
local function unit(): number -- 1% of the shorter screen side, in pixels
	local v = workspace.CurrentCamera.ViewportSize
	return math.min(v.X, v.Y) / 100
end

-- ------------------------------------------------------------------ models (loaded once, cloned per cutscene)
local templates = {}
local holder
local function template(name: string): Model?
	if templates[name] then return templates[name] end
	if not holder then
		holder = Instance.new("Folder")
		holder.Name = "SummonCineTemplates"
		holder.Parent = workspace
	end
	local m = LobbyMesh.place(name, CFrame.new(STAGE / K + V(0, -200, 0)), 1, holder)
	local t0 = now()
	while #m:GetChildren() == 0 and now() - t0 < 8 do task.wait() end
	if #m:GetChildren() == 0 then return nil end
	m.WorldPivot = CFrame.new(STAGE + V(0, -200 * K, 0))
	templates[name] = m
	return m
end
function M.preload() task.spawn(function() for _, n in { "SummonOrbTop", "SummonOrbBottom", "SummonPedestal" } do template(n) end end) end
local function clone(name: string, cf: CFrame, scale: number?): Model
	local t = template(name)
	local m = if t then t:Clone() else Instance.new("Model")
	if not t then -- stand-in if the mesh could not be built (EditableMesh budget): a plain part of the same size
		local p = part({ Size = V(1.14, 0.65, 1.14) * K, Color = Color3.fromHex("#fff4e0"), Shape = Enum.PartType.Ball }, m)
		p.CFrame = CFrame.new(STAGE)
		m.WorldPivot = CFrame.new(STAGE - V(0, 0.32 * K, 0))
	end
	if scale and scale ~= 1 then m:ScaleTo(scale) end
	m:PivotTo(cf)
	m.Parent = S.world
	return m
end

-- ------------------------------------------------------------------ orb (top + bottom halves move on their own)
local function newOrb(at: CFrame, scale: number)
	local o = { root = at, top = clone("SummonOrbTop", at, scale), bottom = clone("SummonOrbBottom", at, scale), lift = 0, tip = 0, scale = scale }
	local core = part({ Size = V(0.2, 0.2, 0.2), Transparency = 1 })
	o.light = make("PointLight", { Range = 10 * scale, Brightness = 0, Color = Color3.new(1, 1, 1) }, core)
	o.core = core
	o.hl = make("Highlight", { FillTransparency = 1, OutlineTransparency = 1, OutlineColor = Color3.new(1, 1, 1), DepthMode = Enum.HighlightDepthMode.Occluded }, o.top)
	o.hl2 = make("Highlight", { FillTransparency = 1, OutlineTransparency = 1, OutlineColor = Color3.new(1, 1, 1), DepthMode = Enum.HighlightDepthMode.Occluded }, o.bottom)
	function o.place(cf: CFrame?)
		if cf then o.root = cf end
		local h = 0.52 * 1.3 * K * o.scale
		o.bottom:PivotTo(o.root)
		o.top:PivotTo(o.root * CFrame.new(0, h + o.lift, 0) * CFrame.Angles(-o.tip, 0, 0) * CFrame.new(0, -h, 0))
		core.CFrame = o.root * CFrame.new(0, 0.6 * K * o.scale, 0)
	end
	function o.outline(c: Color3?, a: number)
		for _, hl in { o.hl, o.hl2 } do
			hl.OutlineColor = c or hl.OutlineColor
			hl.OutlineTransparency = 1 - a
		end
	end
	function o.dark(a: number)
		for _, hl in { o.hl, o.hl2 } do hl.FillColor, hl.FillTransparency = Color3.fromRGB(10, 6, 16), 1 - 0.85 * a end
	end
	function o.destroy() o.top:Destroy(); o.bottom:Destroy(); core:Destroy() end
	o.place()
	return o
end

-- god rays: thin see-through Neon blades fanned out behind a point, in a plane facing the camera
local function newRays(n: number, len: number, color: Color3)
	local r = { parts = {}, spin = 0, at = CFrame.new(), color = color }
	for i = 1, n do
		table.insert(r.parts, part({ Size = V(len * 0.07, len, 0.2), Material = Enum.Material.Neon, Color = color, Transparency = 0.55 }))
	end
	function r.place(at: CFrame, dt: number)
		r.at = at
		r.spin += dt * 0.25
		for i, p in r.parts do
			local a = r.spin + i / n * math.pi * 2
			p.CFrame = at * CFrame.Angles(0, 0, a) * CFrame.new(0, len / 2 + len * 0.12, 0)
		end
	end
	function r.recolor(c: Color3, t: number?, mat: Enum.Material?)
		for _, p in r.parts do p.Color = c; p.Transparency = t or p.Transparency; p.Material = mat or p.Material end
	end
	return r
end

-- ------------------------------------------------------------------ the shuttle that flies out of the portal
local function newShuttle(color: Color3)
	local m = Instance.new("Model")
	local cork = part({ Shape = Enum.PartType.Ball, Size = V(0.9, 0.9, 0.9), Color = Color3.new(1, 1, 1), Material = Enum.Material.Neon }, m)
	local feathers = {}
	for i = 1, 6 do
		table.insert(feathers, part({ Size = V(0.12, 1.3, 0.55), Color = Color3.new(1, 1, 1), Material = Enum.Material.SmoothPlastic }, m))
	end
	local a0 = make("Attachment", { Position = V(0, 0.35, 0) }, cork)
	local a1 = make("Attachment", { Position = V(0, -0.35, 0) }, cork)
	make("Trail", { Attachment0 = a0, Attachment1 = a1, Color = ColorSequence.new(color), Lifetime = 0.35, LightEmission = 1, Transparency = NumberSequence.new(0.1, 1), FaceCamera = true, WidthScale = NumberSequence.new(1, 0) }, cork)
	make("PointLight", { Color = color, Range = 14, Brightness = 3 }, cork)
	m.Parent = S.world
	local s = { model = m }
	function s.place(at: Vector3, dir: Vector3)
		local cf = CFrame.lookAt(at, at + dir)
		cork.CFrame = cf
		for i, f in feathers do
			local a = i / 6 * math.pi * 2
			f.CFrame = cf * CFrame.Angles(0, 0, a) * CFrame.new(0, 0.32, 0.75) * CFrame.Angles(math.rad(-20), 0, 0)
		end
	end
	return s
end

-- ------------------------------------------------------------------ gui pieces
local function bars(show: boolean)
	local h = if show then 0.11 else 0
	tween(S.barTop, T.bars, { Size = UDim2.fromScale(1, h) })
	tween(S.barBot, T.bars, { Size = UDim2.fromScale(1, h) })
end
local function flash(t: number, color: Color3?)
	local f = make("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = color or Color3.new(1, 1, 1), BorderSizePixel = 0, ZIndex = 50 }, S.gui)
	tween(f, t, { BackgroundTransparency = 1 })
	task.delay(t, function() f:Destroy() end)
end
local function starburst(color: Color3)
	local u = unit()
	local c = make("Frame", { BackgroundTransparency = 1, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.48), Size = UDim2.fromOffset(0, 0), ZIndex = 40 }, S.gui)
	for i = 1, 14 do
		-- GUI rotation turns a frame round its own middle: put each spike's middle half its length out along its angle
		local len, a = (if i % 2 == 0 then 70 else 45) * u, i / 14 * math.pi * 2
		local s = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Size = UDim2.fromOffset(4 * u, len), Position = UDim2.fromOffset(math.sin(a) * len / 2, -math.cos(a) * len / 2), Rotation = math.deg(a), BackgroundColor3 = color, BorderSizePixel = 0, ZIndex = 40 }, c)
		make("UIGradient", { Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.6, 0.2), NumberSequenceKeypoint.new(1, 0) }), Rotation = 90 }, s)
		make("UICorner", { CornerRadius = UDim.new(0.5, 0) }, s)
	end
	local sc = make("UIScale", { Scale = 0.2 }, c)
	tween(sc, 0.25, { Scale = 1.3 }, Enum.EasingStyle.Back)
	task.delay(0.22, function() for _, s in c:GetChildren() do if s:IsA("Frame") then tween(s, 0.3, { BackgroundTransparency = 1 }) end end end)
	task.delay(0.6, function() c:Destroy() end)
end
local function crescent(at: UDim2, size: number, color: Color3?)
	local c = make("Frame", { BackgroundTransparency = 1, AnchorPoint = Vector2.new(0.5, 0.5), Position = at, Size = UDim2.fromOffset(size, size), Rotation = math.random(0, 360), ZIndex = 18 }, S.gui)
	make("UICorner", { CornerRadius = UDim.new(0.5, 0) }, c)
	local st = make("UIStroke", { Color = color or INK, Thickness = size * 0.07 }, c)
	make("UIGradient", { Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.45, 1), NumberSequenceKeypoint.new(0.5, 0), NumberSequenceKeypoint.new(0.8, 0), NumberSequenceKeypoint.new(1, 1) }) }, st)
	tween(c, 0.25, { Rotation = c.Rotation + 180 })
	tween(st, 0.3, { Transparency = 1 }, Enum.EasingStyle.Quad, Enum.EasingDirection.In)
	task.delay(0.35, function() c:Destroy() end)
end
local function die(face: number, size: number)
	local d = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Size = UDim2.fromOffset(size, size), BackgroundTransparency = 1, ZIndex = 20 })
	local lip = make("Frame", { Size = UDim2.fromScale(1, 1), Position = UDim2.fromScale(0, 0.08), BackgroundColor3 = Color3.fromHex("#d99a1e"), ZIndex = 20 }, d)
	make("UICorner", { CornerRadius = UDim.new(0.22, 0) }, lip)
	make("UIStroke", { Color = INK, Thickness = size * 0.045 }, lip)
	local f = make("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.new(1, 1, 1), ZIndex = 21 }, d)
	make("UICorner", { CornerRadius = UDim.new(0.22, 0) }, f)
	make("UIStroke", { Color = INK, Thickness = size * 0.045 }, f)
	make("UIGradient", { Color = ColorSequence.new(Color3.new(1, 1, 1), Color3.fromHex("#ffe7b0")), Rotation = 90 }, f)
	-- shuttle mark (cork + skirt), top-left
	local mark = make("Frame", { BackgroundTransparency = 1, Size = UDim2.fromScale(0.38, 0.38), Position = UDim2.fromScale(0.08, 0.06), ZIndex = 22, Rotation = -30 }, f)
	local sk = make("Frame", { BackgroundColor3 = Color3.new(1, 1, 1), Size = UDim2.fromScale(0.7, 0.55), Position = UDim2.fromScale(0.15, 0), ZIndex = 22 }, mark)
	make("UICorner", { CornerRadius = UDim.new(0.3, 0) }, sk)
	make("UIStroke", { Color = INK, Thickness = size * 0.02 }, sk)
	local ck = make("Frame", { BackgroundColor3 = Color3.fromHex("#ff5c5c"), Size = UDim2.fromScale(0.45, 0.45), Position = UDim2.fromScale(0.275, 0.52), ZIndex = 23 }, mark)
	make("UICorner", { CornerRadius = UDim.new(0.5, 0) }, ck)
	make("UIStroke", { Color = INK, Thickness = size * 0.02 }, ck)
	local n = word("x" .. face, { Size = UDim2.fromScale(0.62, 0.5), Position = UDim2.fromScale(0.58, 0.62), TextColor3 = Color3.fromHex(DIE_COL[face] or "#ffffff"), ZIndex = 24, stroke = size * 0.04 }, f)
	n.Name = "Num"
	return d
end

-- ------------------------------------------------------------------ steps
local function camCut(cf: CFrame, fov: number?)
	S.cam, S.fov = cf, fov or 70
end

local function stepEntry()
	bars(true)
	camCut(CFrame.lookAt(PORTAL + V(7, -9, 46), PORTAL + V(0, 1, 0)), 60)
	local c0 = S.cam
	anim(T.wide, function(a) S.cam = c0 * CFrame.new(0, 0, -6 * ease(a)) end)
end

local function stepPortal(color: Color3)
	-- hard cut closer, then the hit
	camCut(CFrame.lookAt(PORTAL + V(0, -3, 24), PORTAL), 62)
	local ball = part({ Shape = Enum.PartType.Ball, Size = V(2, 2, 2), Material = Enum.Material.Neon, Color = Color3.new(1, 1, 1), CFrame = CFrame.new(PORTAL + V(0, 0, 1)) })
	snd("boom", 1, 1)
	snd("subbass", 1, 1)
	flash(T.flash)
	starburst(Color3.new(1, 1, 1))
	S.shake = 1
	tween(ball, T.flash, { Size = V(16, 16, 16), Transparency = 1, Color = color })
	hold(T.flash)
	ball:Destroy()
end

local function stepDice(luck)
	local u = unit()
	local size = 16 * u
	local faces = luck.faces
	local n = #faces
	local dice = {}
	camCut(CFrame.lookAt(PORTAL + V(-12, -7, 36), PORTAL + V(0, -2, 0)), 60)
	for i, f in faces do
		if S.skip then break end
		local d = die(f, size)
		d.Parent = S.gui
		local x = 0.5 + (i - (n + 1) / 2) * size * 1.25 / workspace.CurrentCamera.ViewportSize.X
		local to = UDim2.fromScale(x, 0.47)
		d.Position = UDim2.new(1.15, 0, 0.2, 0)
		d.Rotation = 200
		local sc = make("UIScale", { Scale = 1.25 }, d)
		tween(d, T.dieLand, { Position = to, Rotation = math.random(-8, 8) }, Enum.EasingStyle.Back)
		tween(sc, T.dieLand, { Scale = 1 }, Enum.EasingStyle.Back)
		snd("die", 2 ^ ((i - 1) * 4 / 12), 0.9) -- each a major third higher
		task.delay(T.dieLand * 0.6, function() if S.gui.Parent then crescent(to, size * 1.6) end end)
		table.insert(dice, d)
		hold(T.dieGap)
	end
	if S.skip then for _, d in dice do d:Destroy() end return end
	snd("riser", 1, 0.7)
	hold(0.25)
	-- dice fly up into the LUCK banner, which slams in and stays
	for _, d in dice do
		tween(d, 0.25, { Position = UDim2.fromScale(0.5, 0.1), Rotation = 0 }, Enum.EasingStyle.Quad, Enum.EasingDirection.In)
		tween(d:FindFirstChildOfClass("UIScale"), 0.25, { Scale = 0.3 })
	end
	hold(0.25)
	for _, d in dice do d:Destroy() end
	local banner = word(`LUCK x{luck.total}`, { Size = UDim2.fromScale(0.5, 0.085), Position = UDim2.fromScale(0.5, 0.17), ZIndex = 30, stroke = 5 })
	banner.Name = "LuckBanner"
	rainbowOn(banner)
	local sc = make("UIScale", { Scale = 2.2 }, banner)
	tween(sc, 0.22, { Scale = 1 }, Enum.EasingStyle.Back)
	snd("bass_hit", 1, 1)
	S.shake = 0.6
	hold(T.total)
end

-- gates from Common up to the pull's rarity; Legendary+ gets the giant word too
local function stepFlight(rarity: string, list: { string })
	local color = rcolor(rarity)
	local n = math.min(#list, 8)
	local gates = {}
	-- out of the portal, down to 2.8 m over the plaza, then low over the island and the clouds
	local zs, zg = PORTAL.Z + 2, PORTAL.Z + 20
	local function pathAt(z)
		local k = math.clamp((z - zs) / (zg - zs), 0, 1)
		k = k * k * (3 - 2 * k)
		local h = PORTAL.Y + (2.8 * K - PORTAL.Y) * k + (if z > zg then 0.9 * math.sin((z - zg) / K * 0.4) else 0)
		return V(1.4 * K * math.sin((z - zs) / (K * 6.7)) * k, h, z)
	end
	for i = 1, n do
		local z = zg + (i - 1) * GATE_GAP
		local c = pathAt(z)
		local rid = list[i]
		local rc = rcolor(rid)
		local g = Instance.new("Model")
		g.Parent = S.world
		local board = part({ Size = V(6, 1.4, 0.25) * K, Color = rc, Material = if tierOf(rid) >= 4 then Enum.Material.Neon else Enum.Material.SmoothPlastic, CFrame = CFrame.new(c + V(0, 2.7 * K, 0)) }, g) -- bottom edge 2.0 m over the path: the chase camera (1.1 m) flies under it
		part({ Size = V(6.12, 1.52, 0.2) * K, Color = INK, CFrame = board.CFrame * CFrame.new(0, 0, 0.05 * K) }, g)
		for _, sx in { -1, 1 } do part({ Size = V(0.35, 4.8, 0.35) * K, Color = Color3.fromHex("#3a2e52"), CFrame = CFrame.new(c + V(sx * 2.5 * K, -0.4 * K, 0)) }, g) end
		for _, face in { Enum.NormalId.Front, Enum.NormalId.Back } do
			local sg = make("SurfaceGui", { Face = face, LightInfluence = 0, PixelsPerStud = 30, SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud }, board)
			word(string.upper(Rackets.RARITY[rid].name), { Size = UDim2.fromScale(0.92, 0.8), stroke = 6 }, sg)
		end
		g.Parent = nil -- shown one at a time as the shuttle nears it (several signs at once read as a pile)
		table.insert(gates, { z = z, board = board, model = g, passed = false })
	end
	local zEnd = zg + (n - 1) * GATE_GAP + 4 * K
	local big
	if tierOf(rarity) >= 4 then
		local p = part({ Size = V(1, 1, 1), Transparency = 1, CFrame = CFrame.new(pathAt(zEnd - 2 * K) + V(0, 1.5 * K, 0)) })
		p.Parent = nil -- appears once the last gate is passed
		local bb = make("BillboardGui", { Size = UDim2.fromScale(24 * K, 7 * K), LightInfluence = 0, AlwaysOnTop = false }, p)
		big = word(string.upper(Rackets.RARITY[rarity].name), { Size = UDim2.fromScale(1, 1), TextColor3 = color, stroke = 10 }, bb)
		big = p
		zEnd += 3 * K
	end
	local sh = newShuttle(color)
	local z0, speed = zs, GATE_GAP / T.sign
	local held = snd("hold", 1, 0.5)
	local dur = (zEnd - z0) / speed
	local zz = z0
	anim(dur, function(a)
		zz = z0 + (zEnd - z0) * a
		local p = pathAt(zz)
		local d = (pathAt(zz + 1) - p).Unit
		sh.place(p, d)
		S.cam = CFrame.lookAt(p - d * 4.5 * K + V(0, 1.1 * K, 0), p + d * 6 * K + V(0, 0.2 * K, 0)) * CFrame.Angles(0, 0, 0.05 * math.sin(a * 9))
		S.fov = 72 + 10 * a
		local lastPassed = true
		for i, g in gates do
			if not g.shown and zz >= g.z - 1.15 * GATE_GAP then g.shown = true; g.model.Parent = S.world end
			if not g.passed then lastPassed = false end
			if not g.passed and zz >= g.z then
				g.passed = true
				snd("tick", 1 + i * 0.08, 0.8)
				snd("whoosh", 1.2, 0.35)
				local b = g.board
				local c0 = b.CFrame
				task.spawn(function() anim(0.35, function(x) b.CFrame = c0 * CFrame.Angles(math.rad(8) * math.sin(x * math.pi * 2) * (1 - x), 0, 0) end) end)
				local gm = g.model
				task.delay(0.5, function() gm:Destroy() end) -- passed signs leave the shot
			end
		end
		if big and lastPassed and not big.Parent then big.Parent = S.world end
	end)
	if held then held:Destroy() end
	if big and not big.Parent then big.Parent = S.world end
	if big and not S.skip then snd("slam", 0.8, 0.8); S.shake = 0.8 end
	hold(if big then T.bigWord * 0.4 else 0.1)
end

local function stepOrbIntro(orb, rays)
	-- the orb drops into the god rays on the stage
	local base = CFrame.new(STAGE)
	orb.root = base * CFrame.new(0, 8 * K, 0)
	orb.place()
	camCut(CFrame.lookAt(STAGE + V(0, 1.6 * K, 7.5 * K), STAGE + V(0, 1.4 * K, 0)), 50)
	anim(0.35, function(a) orb.place(base * CFrame.new(0, 8 * K * (1 - a * a), 0)) end)
	orb.place(base)
	snd("rumble", 0.8, 1)
	S.shake = 0.7
end

-- shakes: "1 in N" climbs one rarity per shake up to the real odds
local function stepShakes(orb, q, kind: string, L: number)
	local rid = q.rarity
	local steps = {}
	for _, b in Luck.BASE[kind] do if b.tier <= tierOf(rid) then table.insert(steps, b.id) end end
	if #steps == 0 or steps[#steps] ~= rid then table.insert(steps, rid) end
	local lbl = word("", { Size = UDim2.fromScale(0.36, 0.075), Position = UDim2.fromScale(0.5, 0.78), ZIndex = 30, stroke = 5 })
	for i, sid in steps do
		if S.skip then break end
		local n = if i == #steps then q.oneIn else Luck.oneIn(kind, L, sid)
		lbl.Text = `[1 in {commas(n)}]`
		lbl.TextColor3 = rcolor(sid)
		local sc = make("UIScale", { Scale = 1.35 }, lbl)
		tween(sc, 0.15, { Scale = 1 }, Enum.EasingStyle.Back)
		task.delay(0.2, function() sc:Destroy() end)
		orb.outline(rcolor(sid), 0.4 + 0.6 * i / #steps)
		orb.light.Color, orb.light.Brightness = rcolor(sid), 1 + 3 * i / #steps
		snd("rumble", 0.9 + i * 0.07, 0.9)
		snd("rise", 0.8 + i * 0.12, 0.5)
		local base = orb.root
		S.shake = 0.25 + 0.1 * i
		anim(T.shake, function(a)
			local w = math.sin(a * math.pi * 4) * (1 - a)
			orb.place(base * CFrame.Angles(0, 0, math.rad(12) * w) * CFrame.new(0, math.abs(w) * 0.25 * K, 0))
		end)
		orb.place(base)
	end
	if q.pity and not S.skip then
		word("GUARANTEED", { Size = UDim2.fromScale(0.22, 0.04), Position = UDim2.fromScale(0.5, 0.84), TextColor3 = Color3.fromHex("#ffd23f"), ZIndex = 30, stroke = 3 })
	end
	S.oneLabel = lbl
	if q.fin and not S.skip then
		local tag = word(FIN_TEXT[q.fin], { Size = UDim2.fromScale(0.42, 0.11), Position = UDim2.fromScale(-0.3, 0.4), Rotation = -8, ZIndex = 35, stroke = 7 })
		if q.fin == "rainbow" then rainbowOn(tag) else tag.TextColor3 = Color3.fromHex("#ffe14d") end
		tween(tag, 0.22, { Position = UDim2.fromScale(0.5, 0.4) }, Enum.EasingStyle.Back)
		snd("slam", 1, 1)
		S.shake = 0.8
		hold(T.finish)
		tween(tag, 0.2, { Position = UDim2.fromScale(1.4, 0.4) }, Enum.EasingStyle.Quad, Enum.EasingDirection.In)
	end
end

local function stepTension(orb, rays)
	snd("drop", 1, 0.9)
	anim(T.tension * 0.5, function(a)
		orb.dark(a)
		orb.light.Brightness = 4 * (1 - a)
		rays.recolor(Color3.fromRGB(12, 8, 18):Lerp(Color3.fromRGB(255, 244, 214), 1 - a), 0.55 - 0.3 * a, if a > 0.5 then Enum.Material.SmoothPlastic else nil)
	end)
	hold(T.tension * 0.5) -- silence
end

local function stepCrack(orb, color: Color3)
	snd("crack", 1, 1)
	flash(0.25, color)
	S.shake = 0.9
	orb.dark(0)
	for _ = 1, 18 do
		local p = part({ Size = V(0.3, 0.3, 0.3) * K * (0.5 + math.random()), Material = Enum.Material.Neon, Color = color, CFrame = orb.root * CFrame.new(0, 0.7 * K, 0) })
		local dir = V(math.random() - 0.5, math.random() * 0.8 + 0.2, math.random() - 0.5).Unit
		tween(p, 0.6, { CFrame = p.CFrame + dir * (2 + math.random() * 3) * K, Transparency = 1, Size = V(0.05, 0.05, 0.05) })
		task.delay(0.65, function() p:Destroy() end)
	end
	anim(T.crack, function(a)
		orb.lift = 0.5 * K * ease(a)
		orb.tip = math.rad(35) * ease(a)
		orb.place()
	end)
end

local function stepLaunch(orb, color: Color3)
	snd("launch", 1, 1)
	orb.dark(0)
	local base = orb.root
	local from = base.Position
	local camAt = STAGE + V(0, 0.8 * K, 10 * K)
	local lastPuff = 0
	anim(T.launch, function(a)
		local e = a * a
		local p = from:Lerp(SUN, e * 0.98) + V(0, math.sin(a * math.pi) * 6 * K, 0)
		orb.place(CFrame.new(p) * CFrame.Angles(0, a * 8, 0))
		S.cam = CFrame.lookAt(camAt, p + V(0, 0.6 * K, 0))
		S.fov = 60 - 15 * a
		if now() - lastPuff > 0.04 then -- cloud trail
			lastPuff = now()
			local c = part({ Shape = Enum.PartType.Ball, Size = V(1, 1, 1) * K * 1.2, Color = Color3.new(1, 1, 1), Transparency = 0.1, CFrame = CFrame.new(p) })
			tween(c, 1.2, { Size = V(3, 3, 3) * K, Transparency = 1 })
			task.delay(1.25, function() c:Destroy() end)
		end
	end)
	-- full white-out
	local w = make("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.new(1, 1, 1), BackgroundTransparency = 1, BorderSizePixel = 0, ZIndex = 45 }, S.gui)
	tween(w, T.white, { BackgroundTransparency = 0 })
	hold(T.white + 0.15)
	S.white = w
end

-- the racket (or technique scroll) on the glowing pedestal
local function heroModel(q, isSkill: boolean, at: CFrame): Model
	if not isSkill then
		local m = RacketBuild.build(q.id)
		for _, p in m:GetDescendants() do if p:IsA("BasePart") then p.Anchored = true end end
		m:ScaleTo(1.9)
		m:PivotTo(at)
		m.Parent = S.world
		if q.fin == "shiny" then
			for _, p in m:GetDescendants() do if p:IsA("BasePart") and p.Name ~= "Strings" then p.Reflectance = 0.25 end end
			make("Sparkles", { SparkleColor = Color3.fromHex("#fff3a8") }, m.PrimaryPart)
		elseif q.fin == "rainbow" then
			S.rainbowParts = {}
			for _, p in m:GetDescendants() do if p:IsA("BasePart") and (p.Name == "Rim" or p.Name == "Shaft") then table.insert(S.rainbowParts, p) end end
		end
		return m
	end
	-- a technique scroll: two gold rollers and a paper with the technique's name
	local s = Tech.BY_ID[q.id]
	local m = Instance.new("Model")
	local paper = part({ Size = V(3, 4, 0.1) * K / 1.5, Color = Color3.fromHex("#fff4e0") }, m)
	for _, y in { 1, -1 } do
		local r = part({ Shape = Enum.PartType.Cylinder, Size = V(3.5 / 1.5, 0.45, 0.45) * K, Color = Color3.fromHex("#ffc83d"), Material = Enum.Material.Metal }, m)
		r.CFrame = CFrame.new(0, y * 2.05 * K / 1.5, 0)
	end
	paper.CFrame = CFrame.new()
	m.PrimaryPart = paper
	local sg = make("SurfaceGui", { Face = Enum.NormalId.Front, LightInfluence = 0, PixelsPerStud = 40, SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud }, paper)
	word(s.name, { Size = UDim2.fromScale(0.9, 0.3), TextColor3 = if s.color then Color3.fromHex(s.color) else rcolor(s.rarity), stroke = 5 }, sg)
	make("PointLight", { Color = rcolor(s.rarity), Range = 12, Brightness = 2 }, paper)
	m:PivotTo(at)
	m.Parent = S.world
	return m
end

local function confetti()
	local u = unit()
	local cols = { "#ff4d6d", "#ffd23f", "#4dff88", "#4dc3ff", "#c77dff", "#ffffff" }
	for _ = 1, 70 do
		local f = make("Frame", { Size = UDim2.fromOffset(u * (1 + math.random()), u * (2 + math.random() * 1.5)), BackgroundColor3 = Color3.fromHex(cols[math.random(#cols)]), BorderSizePixel = 0,
			Position = UDim2.fromScale(math.random(), -0.05 - math.random() * 0.3), Rotation = math.random(0, 360), ZIndex = 26 }, S.gui)
		local t = 2 + math.random() * 1.5
		tween(f, t, { Position = UDim2.fromScale(f.Position.X.Scale + (math.random() - 0.5) * 0.2, 1.1), Rotation = f.Rotation + math.random(-400, 400) }, Enum.EasingStyle.Linear)
		task.delay(t, function() f:Destroy() end)
	end
end

local function waitClick(label: TextLabel?)
	local done = false
	local c = UIS.InputBegan:Connect(function(i)
		local k = i.UserInputType
		if k == Enum.UserInputType.MouseButton1 or k == Enum.UserInputType.Touch or i.KeyCode == Enum.KeyCode.Return or i.KeyCode == Enum.KeyCode.Space or i.KeyCode == Enum.KeyCode.ButtonA or i.KeyCode == Enum.KeyCode.Escape then done = true end
	end)
	local t0 = now()
	while not done do
		if label then label.TextTransparency = 0.5 + 0.5 * math.cos((now() - t0) * 5) * 0.5 end
		RunService.RenderStepped:Wait()
	end
	c:Disconnect()
	snd("click", 1, 0.7)
end

local function stepReveal(q, isSkill: boolean, quick: boolean)
	S.skip = false -- the reveal always shows, even after Skip
	if S.skipBtn then S.skipBtn.Visible = false end -- nothing left to skip; CLICK TO CONTINUE takes over
	local color = rcolor(q.rarity)
	for _, o in S.gui:GetChildren() do if o.Name ~= "LuckBanner" and o ~= S.barTop and o ~= S.barBot and o ~= S.skipBtn and o ~= S.white then o:Destroy() end end
	local ped = clone("SummonPedestal", CFrame.new(STAGE), 1)
	local top = STAGE + V(0, 0.83 * K, 0)
	local ring = part({ Shape = Enum.PartType.Cylinder, Size = V(0.06, 1.3 * K, 1.3 * K), Material = Enum.Material.Neon, Color = color, CFrame = CFrame.new(top + V(0, 0.02, 0)) * CFrame.Angles(0, 0, math.pi / 2) })
	part({ Shape = Enum.PartType.Cylinder, Size = V(0.08, 1.12 * K, 1.12 * K), Color = Color3.fromHex("#8470ae"), CFrame = CFrame.new(top + V(0, 0.03, 0)) * CFrame.Angles(0, 0, math.pi / 2) })
	local rays = newRays(10, 7 * K, color)
	rays.recolor(color, 0.78)
	local heroAt = CFrame.new(top + V(0, (if isSkill then 2.2 else 1.1) * K, 0))
	local hero = heroModel(q, isSkill, heroAt)
	local emit = make("ParticleEmitter", { Color = ColorSequence.new(color), Rate = 25, Lifetime = NumberRange.new(1, 2), Speed = NumberRange.new(2, 5), SpreadAngle = Vector2.new(180, 180), LightEmission = 1, Size = NumberSequence.new(0.4, 0) }, ring)
	-- low angle, aimed under the hero so the racket sits in the upper half and the text has the lower third
	local camFrom = top + V(0, -0.1 * K, 9 * K)
	local look = top + V(0, (if isSkill then 2.2 else 1.9) * K, 0)
	S.fov = 55
	S.cam = CFrame.lookAt(camFrom, look)
	S.reveal = { rays = rays, hero = hero, heroAt = heroAt, t0 = now(), camFrom = camFrom, look = look, color = color }
	if S.white then tween(S.white, 0.5, { BackgroundTransparency = 1 }); task.delay(0.55, function() if S.white then S.white:Destroy(); S.white = nil end end) end
	confetti()
	snd("chord", 1, 0.9)
	-- name, typed in
	local name = if isSkill then Tech.BY_ID[q.id].name else Rackets.BY_ID[q.id].name
	local nm = word("", { Size = UDim2.fromScale(0.8, 0.1), Position = UDim2.fromScale(0.5, 0.72), TextColor3 = color, ZIndex = 30, stroke = 6 })
	if q.fin == "rainbow" then nm.TextColor3 = Color3.new(1, 1, 1); rainbowOn(nm) end
	if quick then nm.Text = name else
		for i = 1, #name do
			nm.Text = string.sub(name, 1, i)
			if i % 2 == 1 then snd("blip", 1 + (i % 5) * 0.05, 0.4) end
			task.wait(T.letter)
		end
	end
	local sub = Rackets.RARITY[q.rarity].name
	local oneIn = commas(q.oneIn or 1)
	local info = word(`{sub}   [1 in {oneIn}]{if q.fin then "   " .. FIN_TEXT[q.fin] else ""}`, { Size = UDim2.fromScale(0.6, 0.05), Position = UDim2.fromScale(0.5, 0.795), TextColor3 = color, ZIndex = 30, stroke = 3 })
	local dupe = word(if q.new then "NEW!" else `Duplicate  +{q.yen}`, { Size = UDim2.fromScale(0.3, 0.04), Position = UDim2.fromScale(0.5, 0.838), TextColor3 = if q.new then Color3.fromHex("#4dff88") else Color3.fromRGB(220, 220, 230), ZIndex = 30, stroke = 3 })
	local sc = make("UIScale", { Scale = 0 }, info)
	tween(sc, 0.25, { Scale = 1 }, Enum.EasingStyle.Back)
	local cont = word("CLICK TO CONTINUE", { Size = UDim2.fromScale(0.36, 0.04), Position = UDim2.fromScale(0.5, 0.875), ZIndex = 30, stroke = 3 })
	waitClick(cont)
	nm:Destroy(); info:Destroy(); dupe:Destroy(); cont:Destroy(); ped:Destroy(); ring:Destroy(); emit:Destroy()
	for _, p in rays.parts do p:Destroy() end
	hero:Destroy()
	S.reveal = nil
	S.rainbowParts = nil
end

-- ------------------------------------------------------------------ x10: orbs land in a row, crack rarest last
local function stepTen(list, isSkill: boolean, best: number)
	local order = {}
	for i in list do if i ~= best then table.insert(order, i) end end
	table.sort(order, function(a, b) return tierOf(list[a].rarity) < tierOf(list[b].rarity) end)
	local orbs = {}
	-- row of 9 orbs 10.4 m wide, camera 7.9 m in front of it: the row fills ~80% of a 16:9 frame
	local gap = 1.3 * K
	camCut(CFrame.lookAt(STAGE + V(0, 1.1 * K, 9.5 * K), STAGE + V(0, 0.5 * K, 1.6 * K)), 50)
	-- 9 small orbs in a row, the hero orb waits in the middle, bigger, behind
	for slot, i in order do
		if S.skip then break end
		local x = (slot - 5) * gap
		local at = CFrame.new(STAGE + V(x, 0, 1.6 * K))
		local o = newOrb(at * CFrame.new(0, 6 * K, 0), 0.9)
		orbs[i] = o
		task.spawn(function() anim(0.25, function(a) o.place(at * CFrame.new(0, 6 * K * (1 - a * a), 0)) end); o.place(at) end)
		snd("rumble", 1 + slot * 0.04, 0.5)
		hold(T.tenDrop)
	end
	hold(0.3)
	for slot, i in order do
		if S.skip then break end
		local o, q = orbs[i], list[i]
		local c = rcolor(q.rarity)
		o.outline(c, 1)
		snd("crack", 1 + slot * 0.05, 0.6)
		local base = o.root
		anim(T.tenCrack * 0.5, function(a) o.place(base * CFrame.Angles(0, 0, math.rad(10) * math.sin(a * math.pi * 4))) end)
		o.place(base)
		o.lift, o.tip = 0.35 * K, math.rad(30)
		o.place()
		local p = part({ Shape = Enum.PartType.Ball, Size = V(1, 1, 1) * K, Material = Enum.Material.Neon, Color = c, CFrame = base * CFrame.new(0, 0.4 * K, 0) })
		tween(p, 0.4, { Size = V(2.4, 2.4, 2.4) * K, Transparency = 1 })
		task.delay(0.45, function() p:Destroy() end)
		local bbp = part({ Size = V(0.2, 0.2, 0.2), Transparency = 1, CFrame = base * CFrame.new(0, 1.55 * K, 0) }, o.bottom)
		local bb = make("BillboardGui", { Size = UDim2.fromScale(1.25 * K, 0.42 * K), LightInfluence = 0 }, bbp)
		word(Rackets.RARITY[q.rarity].name, { Size = UDim2.fromScale(1, 1), TextColor3 = c, stroke = 3 }, bb)
		hold(T.tenCrack * 0.5)
	end
	hold(0.3)
	return orbs
end

local function grid(list, isSkill: boolean)
	S.skip = false
	for _, o in S.gui:GetChildren() do if o.Name ~= "LuckBanner" and o ~= S.barTop and o ~= S.barBot and o ~= S.skipBtn then o:Destroy() end end
	local vs = workspace.CurrentCamera.ViewportSize
	local box = make("Frame", { BackgroundTransparency = 1, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.52), Size = UDim2.fromScale(0.92, 0.6), ZIndex = 30 }, S.gui)
	make("UIAspectRatioConstraint", { AspectRatio = 5 * 0.78 / 2 }, box)
	local lay = make("UIGridLayout", { CellSize = UDim2.fromScale(0.19, 0.48), CellPadding = UDim2.fromScale(0.0125, 0.04), HorizontalAlignment = Enum.HorizontalAlignment.Center, SortOrder = Enum.SortOrder.LayoutOrder }, box)
	local _ = lay
	for i, q in list do
		local c = rcolor(q.rarity)
		local card = make("Frame", { BackgroundColor3 = Color3.fromRGB(34, 26, 52), LayoutOrder = i, ZIndex = 31 }, box)
		make("UICorner", { CornerRadius = UDim.new(0.08, 0) }, card)
		local st = make("UIStroke", { Color = c, Thickness = math.max(3, vs.Y * 0.006) }, card)
		if q.fin == "rainbow" then st.Color = Color3.new(1, 1, 1); rainbowOn(st) end
		make("UIGradient", { Color = ColorSequence.new(c:Lerp(Color3.new(0, 0, 0), 0.35), Color3.fromRGB(26, 18, 40)), Rotation = 90 }, card)
		local name = if isSkill then Tech.BY_ID[q.id].name else Rackets.BY_ID[q.id].name
		word(Rackets.RARITY[q.rarity].name, { Size = UDim2.fromScale(0.9, 0.14), Position = UDim2.fromScale(0.5, 0.14), TextColor3 = c, ZIndex = 32, stroke = 2 }, card)
		word(name, { Size = UDim2.fromScale(0.9, 0.3), Position = UDim2.fromScale(0.5, 0.42), ZIndex = 32, stroke = 2 }, card)
		local oneIn = commas(q.oneIn or 1)
		word(`1 in {oneIn}`, { Size = UDim2.fromScale(0.8, 0.11), Position = UDim2.fromScale(0.5, 0.66), TextColor3 = Color3.fromRGB(230, 230, 240), ZIndex = 32, stroke = 2 }, card)
		word(if q.fin then FIN_TEXT[q.fin] elseif q.new then "NEW!" else `+{q.yen}`, { Size = UDim2.fromScale(0.8, 0.13), Position = UDim2.fromScale(0.5, 0.84), TextColor3 = if q.fin == "shiny" then Color3.fromHex("#ffe14d") elseif q.new then Color3.fromHex("#4dff88") else Color3.fromRGB(200, 200, 210), ZIndex = 32, stroke = 2 }, card)
		local sc = make("UIScale", { Scale = 0 }, card)
		task.delay(0.06 * i, function() tween(sc, 0.25, { Scale = 1 }, Enum.EasingStyle.Back); snd("blip", 1 + i * 0.05, 0.4) end)
	end
	local cont = word("CLICK TO CONTINUE", { Size = UDim2.fromScale(0.36, 0.04), Position = UDim2.fromScale(0.5, 0.875), ZIndex = 30, stroke = 3 })
	hold(0.6)
	waitClick(cont)
end

-- ------------------------------------------------------------------ setup / teardown
local CORE = { Enum.CoreGuiType.PlayerList, Enum.CoreGuiType.Chat, Enum.CoreGuiType.Backpack, Enum.CoreGuiType.EmotesMenu, Enum.CoreGuiType.Health }
local function begin(canSkip: boolean)
	S = { skip = false, shake = 0, cam = workspace.CurrentCamera.CFrame, fov = 70, rainbows = {}, hidden = {}, core = {}, ducked = {} }
	local pg = me:WaitForChild("PlayerGui")
	for _, g in pg:GetChildren() do
		if g:IsA("ScreenGui") and g.Enabled then g.Enabled = false; table.insert(S.hidden, g) end
	end
	for _, k in CORE do S.core[k] = StarterGui:GetCoreGuiEnabled(k); pcall(function() StarterGui:SetCoreGuiEnabled(k, false) end) end
	-- music ducks
	for _, root in { workspace, SoundService } do
		for _, a in root:GetDescendants() do
			if (a:IsA("AudioPlayer") or (a:IsA("Sound") and a.Playing)) and not string.find(a.Name, "^Cine_") then
				table.insert(S.ducked, { a, a.Volume })
				tween(a, 0.3, { Volume = a.Volume * 0.2 })
			end
		end
	end
	S.world = Instance.new("Folder")
	S.world.Name = "SummonCine"
	S.world.Parent = workspace
	-- the stage: a round meadow floating in the sky, and the sun the Epic+ orbs fly into
	part({ Shape = Enum.PartType.Cylinder, Size = V(2, 120, 120), Color = Color3.fromHex("#8fd16a"), CFrame = CFrame.new(STAGE - V(0, 1, 0)) * CFrame.Angles(0, 0, math.pi / 2) })
	part({ Shape = Enum.PartType.Cylinder, Size = V(6, 124, 124), Color = Color3.fromHex("#6e5b94"), CFrame = CFrame.new(STAGE - V(0, 4.2, 0)) * CFrame.Angles(0, 0, math.pi / 2) })
	part({ Shape = Enum.PartType.Ball, Size = V(160, 160, 160), Material = Enum.Material.Neon, Color = Color3.fromHex("#fff1c2"), CFrame = CFrame.new(SUN) })
	S.gui = make("ScreenGui", { Name = "SummonCine", IgnoreGuiInset = true, DisplayOrder = 60, ResetOnSpawn = false, ScreenInsets = Enum.ScreenInsets.None }, pg)
	S.barTop = make("Frame", { Size = UDim2.fromScale(1, 0), BackgroundColor3 = Color3.new(0, 0, 0), BorderSizePixel = 0, ZIndex = 60 }, S.gui)
	S.barBot = make("Frame", { AnchorPoint = Vector2.new(0, 1), Position = UDim2.fromScale(0, 1), Size = UDim2.fromScale(1, 0), BackgroundColor3 = Color3.new(0, 0, 0), BorderSizePixel = 0, ZIndex = 60 }, S.gui)
	if canSkip then
		local b = make("TextButton", { Name = "Skip", AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -16, 0.02, 0), Size = UDim2.fromScale(0.12, 0.07), BackgroundColor3 = Color3.fromRGB(34, 26, 52), Text = "SKIP", FontFace = HEAVY, TextScaled = true, TextColor3 = Color3.new(1, 1, 1), ZIndex = 70 }, S.gui)
		make("UICorner", { CornerRadius = UDim.new(0.3, 0) }, b)
		make("UIStroke", { Color = INK, Thickness = 3, ApplyStrokeMode = Enum.ApplyStrokeMode.Border }, b)
		make("UIPadding", { PaddingTop = UDim.new(0.2, 0), PaddingBottom = UDim.new(0.2, 0) }, b)
		make("UIAspectRatioConstraint", { AspectRatio = 2.4 }, b)
		b.Activated:Connect(function() S.skip = true; S.skipped = true end)
		S.skipBtn = b
		S.escape = UIS.InputBegan:Connect(function(i) if i.KeyCode == Enum.KeyCode.Escape or i.KeyCode == Enum.KeyCode.ButtonB then S.skip = true; S.skipped = true end end)
	end
	local cam = workspace.CurrentCamera
	S.oldType, S.oldFov = cam.CameraType, cam.FieldOfView
	RunService:BindToRenderStep("SummonCine", 2001, function(dt)
		local cam2 = workspace.CurrentCamera
		cam2.CameraType = Enum.CameraType.Scriptable
		S.shake = math.max(0, S.shake - dt * 2.5)
		local k = S.shake * S.shake
		cam2.CFrame = S.cam * CFrame.Angles(math.noise(now() * 13, 1) * 0.03 * k, math.noise(now() * 13, 2) * 0.03 * k, math.noise(now() * 13, 3) * 0.05 * k)
		cam2.FieldOfView = S.fov
		for _, g in S.rainbows do if g.Parent then g.Rotation = (g.Rotation + dt * 120) % 360 end end
		if S.rainbowParts then
			for i, p in S.rainbowParts do p.Color = Color3.fromHSV((now() * 0.35 + i * 0.07) % 1, 0.75, 1) end
		end
		local R = S.reveal
		if R then
			local t = now() - R.t0
			R.hero:PivotTo(R.heroAt * CFrame.new(0, 0.15 * math.sin(t * 2), 0) * CFrame.Angles(0, math.rad(35) * math.sin(t * 0.9), 0))
			R.rays.place(CFrame.lookAt(R.heroAt.Position + V(0, 0.8 * K, 0) - (R.camFrom - R.look).Unit * 3 * K, R.camFrom) * CFrame.Angles(0, math.pi, 0), dt)
			if S.fin == "rainbow" then R.rays.recolor(Color3.fromHSV((t * 0.3) % 1, 0.7, 1)) end
			-- slight low-angle push-in
			S.cam = CFrame.lookAt(R.camFrom:Lerp(R.look, math.min(0.25, t * 0.05)), R.look)
		end
		if S.orbRays and S.orb then
			S.orbRays.place(CFrame.lookAt(S.orb.root.Position + V(0, 0.6 * K, 0) - (S.cam.Position - S.orb.root.Position).Unit * 2.5 * K, S.cam.Position) * CFrame.Angles(0, math.pi, 0), dt)
		end
	end)
end
local function finish()
	local black = make("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.new(0, 0, 0), BorderSizePixel = 0, ZIndex = 90 }, S.gui)
	task.wait(T.black)
	for _, o in S.gui:GetChildren() do if o ~= black then o:Destroy() end end -- banner, bars, cards: gone before the fade
	if S.onBlack then S.onBlack() end
	RunService:UnbindFromRenderStep("SummonCine")
	local cam = workspace.CurrentCamera
	cam.CameraType, cam.FieldOfView = S.oldType or Enum.CameraType.Custom, S.oldFov or 70
	if S.escape then S.escape:Disconnect() end
	S.world:Destroy()
	for _, g in S.hidden do if g.Parent then g.Enabled = true end end
	for k, on in S.core do pcall(function() StarterGui:SetCoreGuiEnabled(k, on) end) end
	for _, q in S.ducked do if q[1].Parent then tween(q[1], 0.6, { Volume = q[2] }) end end
	tween(black, 0.25, { BackgroundTransparency = 1 })
	task.delay(0.3, function() S.gui:Destroy() end)
end

-- ------------------------------------------------------------------ entry point
-- res = server reply of "summon" / "scroll" ({ rackets | skills, luck = { faces, total }, kind }).
-- opts = { canSkip = bool, ask = function(name, ...), onBlack = function()? } (ask sends cineSeen / showOff)
function M.play(res, opts)
	if M.running then return end -- one at a time
	M.running = true
	local isSkill = res.skills ~= nil
	local list = {}
	for _, q in (res.rackets or res.skills) do
		local o = if isSkill then Tech.BY_ID[q.id] else Rackets.BY_ID[q.id]
		local row = table.clone(q)
		row.rarity = o.rarity
		table.insert(list, row)
	end
	if #list == 0 then M.running = false; return end
	local kind = if isSkill then "scroll" else ({ spin = "weight", lucky = "lucky", daily = "daily" })[res.kind] or "weight"
	local luck = res.luck or { faces = { 2, 2 }, total = 4 }
	local best = 1
	for i, q in list do if tierOf(q.rarity) > tierOf(list[best].rarity) or (tierOf(q.rarity) == tierOf(list[best].rarity) and Luck.finRank(q.fin) > Luck.finRank(list[best].fin)) then best = i end end
	local hero = list[best]
	local special = not isSkill and (hero.id == "horizon" or hero.id == "cupidium")
	local color = rcolor(hero.rarity)
	findPortal()
	begin(opts.canSkip == true)
	S.onBlack = opts.onBlack -- runs under the black frame (Menu closes the Summon page there for rackets)
	S.fin = hero.fin
	local ok, err = pcall(function()
		stepEntry()
		if not S.skip then stepPortal(color) end
		if not S.skip then stepDice(luck) end
		if #list > 1 and not S.skip then
			local orbs = stepTen(list, isSkill, best)
			S.tenOrbs = orbs
		elseif not S.skip and not special then
			local gates = {}
			for _, b in Luck.BASE[kind] do if b.tier <= tierOf(hero.rarity) then table.insert(gates, b.id) end end
			stepFlight(hero.rarity, gates)
		end
		if special then
			-- Event Horizon / Cupidium keep their own convene
			S.gui.Enabled = false
			Convene.play(hero.id)
			S.gui.Enabled = true
		elseif not S.skip then
			if S.tenOrbs then for _, o in S.tenOrbs do o.destroy() end; S.tenOrbs = nil end
			local orb = newOrb(CFrame.new(STAGE), 1)
			S.orb = orb
			S.orbRays = newRays(12, 12 * K, Color3.fromRGB(255, 244, 214)); S.orbRays.recolor(Color3.fromRGB(255, 244, 214), 0.7)
			stepOrbIntro(orb, S.orbRays)
			if not S.skip then stepShakes(orb, hero, kind, luck.total) end
			if not S.skip then stepTension(orb, S.orbRays) end
			if not S.skip then
				if tierOf(hero.rarity) <= 2 then stepCrack(orb, color) else stepLaunch(orb, color) end
			end
			orb.destroy()
			for _, p in S.orbRays.parts do p:Destroy() end
			S.orb, S.orbRays = nil, nil
		end
		if S.tenOrbs then for _, o in S.tenOrbs do o.destroy() end; S.tenOrbs = nil end
		local full = not S.skipped
		stepReveal(hero, isSkill, S.skipped == true)
		if #list > 1 then grid(list, isSkill) end
		S.full = full
	end)
	if not ok then warn("[SummonCine]", err) end
	local full = S.full
	finish()
	M.running = false
	if opts.ask then
		-- one after the other: Menu's ask refuses a second request while one is out
		task.spawn(function()
			if full then opts.ask("cineSeen") end
			if not isSkill then opts.ask("showOff") end
		end)
	end
end

return M
