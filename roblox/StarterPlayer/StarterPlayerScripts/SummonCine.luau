--!nonstrict
-- The Smash Summon: one cutscene for every racket summon (Spin, x10, Lucky, Daily) and the Technique Scroll.
-- Round 2 (docs/prompts/FIX_PHASE_A2.md). Shot list with times and sounds: docs/specs/summon_shots.md, paced on the Snipe catch
-- breakdown (docs/research/snipe_catch_timeline.md: pacing, camera and readability only).
-- 1 Toss: close 3/4 behind the player, a ring closes on the birdie in three pulses, the player taps. The SERVER grades the timing.
-- 2 Smash (~1.2 s): crouch, jump (the camera swings round to 3/4 behind), back arch, whip, ONE impact frame, ink crescent swipe.
-- 3 Dice: LUCK x1 top centre, dice one at a time in the centre on an ink swirl, the count climbs, LUCK xN slams.
-- 4 Birdie cam (~1 s): low behind the birdie over the island and the cloud sea, arches in each tier's colour rush past, MAX POWER.
-- 5 Orb on the dais, close: the player taps; each tap ticks the odds, some taps upgrade the orb to the next tier's colour (each tier
--   has its own effect shape); the world takes the colour. Colour only: no rarity text before the reveal.
-- 6 Whistle, near silence, burst A (white), the racket's black silhouette, burst B (rarity colour) + fanfare, the reveal fills in
--   line by line, SUMMON AGAIN / BACK. BACK: white flash, the player's own avatar in the lobby with the new racket in hand.
-- There is no skip (owner): canSkip(player) returns false until the "Fast Summon" pass exists.
-- Everything random is rolled by the server (Progress A.summon / A.scroll); the taps only reveal what was rolled. Numbers: Config.SUMMON.
-- Sounds: ReplicatedStorage.SummonSoundIds (the owner's uploaded set, C:/RobloxProject/audio/summon/README.md), Audio API.
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local UIS = game:GetService("UserInputService")
local StarterGui = game:GetService("StarterGui")
local SoundService = game:GetService("SoundService")
local Lighting = game:GetService("Lighting")
local RS = game:GetService("ReplicatedStorage")
local Shared = RS:WaitForChild("Shared")
local C = require(Shared.Config)
local Rackets = require(Shared.Rackets)
local Tech = require(Shared.Techniques)
local Luck = require(Shared.Luck)
local RacketBuild = require(Shared.RacketBuild)
local SOUND_IDS = require(RS:WaitForChild("SummonSoundIds"))
local Convene = require(script.Parent.Convene)
local LobbyMesh = require(script.Parent.LobbyMesh)
local SmashPuppet = require(script.Parent.SmashPuppet)
local Fx = require(script.Parent.Fx)
local me = Players.LocalPlayer
local K = C.STUDS
local SU = C.SUMMON
local T = SU.t
local V = Vector3.new
local M = {}

local INK = Color3.fromRGB(18, 10, 20)
local GOLD = Color3.fromHex("#ffc83d")
local WHITE = Color3.new(1, 1, 1)
local BLACK = Color3.new(0, 0, 0)
local HEAVY = Font.new("rbxasset://fonts/families/GothamSSm.json", Enum.FontWeight.Heavy)
local RAINBOW = ColorSequence.new({
	ColorSequenceKeypoint.new(0, Color3.fromHex("#ff4d6d")), ColorSequenceKeypoint.new(0.2, Color3.fromHex("#ff9f3d")), ColorSequenceKeypoint.new(0.4, Color3.fromHex("#ffe14d")),
	ColorSequenceKeypoint.new(0.6, Color3.fromHex("#4dff88")), ColorSequenceKeypoint.new(0.8, Color3.fromHex("#4dc3ff")), ColorSequenceKeypoint.new(1, Color3.fromHex("#c77dff")),
})
local DIE_COL = { [2] = "#4dc3ff", [3] = "#4dff88", [4] = "#ffd23f", [5] = "#ff8a3d", [6] = "#ff4d6d" }
local FIN_TEXT = { shiny = "SHINY!", rainbow = "RAINBOW!" }
local HIT_COL = { good = WHITE, great = Color3.fromHex("#4dc3ff"), perfect = GOLD }
local PRESS_KEYS = { [Enum.KeyCode.Space] = true, [Enum.KeyCode.Return] = true, [Enum.KeyCode.ButtonA] = true, [Enum.KeyCode.ButtonR2] = true }
local function isPress(i: InputObject): boolean
	local k = i.UserInputType
	return k == Enum.UserInputType.MouseButton1 or k == Enum.UserInputType.Touch or PRESS_KEYS[i.KeyCode] == true
end

-- Skipping will be the "Fast Summon" Robux pass, built later with the rest of the shop (owner). Until then nobody can skip.
function M.canSkip(_player: Player): boolean
	return false
end

-- ------------------------------------------------------------------ world spots (studs)
-- The shrine portal faces +Z. The summon court is the plaza in front of it, facing out over the cloud sea; the dais floats out
-- over the cloud sea in front of the island (same sky: the birdie flies there, no cut).
local PORTAL = V(0, 22, -28.6)
local function findPortal()
	local arena = workspace:FindFirstChild("Arena")
	local sw = arena and arena:FindFirstChild("PortalSwirl")
	if sw and sw:IsA("BasePart") then PORTAL = sw.Position end
end
local COURT = V(0, 0, -3) -- the smasher's feet
local DAIS = V(0, -12, 240) -- top centre of the dais
local CRUISE = DAIS.Y + 2.2 * K -- flight height over the cloud sea

-- ------------------------------------------------------------------ sounds (Audio API: AudioPlayer -> Wire -> AudioDeviceOutput)
-- Flat (2D) cues: nothing here is positional. A small pool per name, made at preload so the assets are loaded before the first summon.
local sndOut
local pool = {} :: { [string]: { AudioPlayer } }
local function output()
	if sndOut and sndOut.Parent then return sndOut end
	sndOut = Instance.new("AudioDeviceOutput")
	sndOut.Name = "Cine_Out"
	sndOut.Parent = SoundService
	return sndOut
end
local function voice(name: string): AudioPlayer?
	local id = SOUND_IDS[name]
	if not id then return nil end
	local list = pool[name]
	if not list then list = {}; pool[name] = list end
	for _, a in list do if a.Parent and not a.IsPlaying then return a end end
	if #list >= 3 then return list[1] end
	local a = Instance.new("AudioPlayer")
	a.Name = "Cine_" .. name
	a.Asset = id
	a.Parent = SoundService
	local w = Instance.new("Wire")
	w.SourceInstance, w.TargetInstance, w.Parent = a, output(), a
	table.insert(list, a)
	return a
end
-- PlaybackSpeed is random 0.97-1.03 only: these are tuned notes, a bigger shift sounds out of key (README)
local function snd(name: string, vol: number?, loop: boolean?): AudioPlayer?
	if (Fx.volume or 1) <= 0 then return nil end
	local a = voice(name)
	if not a then return nil end
	a:Stop()
	a.Looping = loop == true
	a.TimePosition = 0
	a.PlaybackSpeed = 0.97 + math.random() * 0.06
	a.Volume = math.min(1, (vol or 0.8) * (Fx.volume or 1))
	a:Play()
	return a
end
local function oneOf(base: string, i: number, max: number): string return base .. "_" .. math.clamp(i, 1, max) end

-- ------------------------------------------------------------------ helpers
local S -- state of the running cutscene
local function now() return os.clock() end
local function step() RunService.RenderStepped:Wait() end
local function hold(t: number)
	local t0 = now()
	while now() - t0 < t do step() end
end
local function anim(t: number, fn: (number) -> ())
	local t0 = now()
	while true do
		local a = math.min(1, (now() - t0) / t)
		fn(a)
		if a >= 1 then break end
		step()
	end
end
local function ease(a) return 1 - (1 - a) ^ 3 end
local function smooth(a) a = math.clamp(a, 0, 1); return a * a * (3 - 2 * a) end
local function tween(o, t, props, style, dir)
	local tw = TweenService:Create(o, TweenInfo.new(t, style or Enum.EasingStyle.Quad, dir or Enum.EasingDirection.Out), props)
	tw:Play()
	return tw
end
local function rcolor(id): Color3
	local r = Rackets.RARITY[id]
	return if r then Color3.fromHex(r.color) else WHITE
end
local function tierOf(id): number
	local r = Rackets.RARITY[id]
	return if r then r.tier else 0
end
local function byTier(list, tier: number) return list[math.clamp(tier, 0, #list - 1) + 1] end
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
-- big white words with a thick ink edge
local function word(txt: string, props, parent)
	local t = make("TextLabel", { BackgroundTransparency = 1, Text = txt, FontFace = HEAVY, TextColor3 = WHITE, TextScaled = true, Size = UDim2.fromScale(1, 0.1), AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5) })
	for k, v in props do if k ~= "stroke" then t[k] = v end end
	local st = make("UIStroke", { Color = INK, Thickness = props.stroke or 4, LineJoinMode = Enum.LineJoinMode.Round }, t)
	st.Transparency = t.TextTransparency
	t:GetPropertyChangedSignal("TextTransparency"):Connect(function() st.Transparency = t.TextTransparency end)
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
local function vs(): Vector2 return workspace.CurrentCamera.ViewportSize end
local function px(k: number): number return vs().Y * k end
local function upright(): boolean return vs().X < vs().Y end
-- scale punch: lands at `from`, overshoots to 115%, settles at 100%
local function punch(o, from, t)
	local sc = o:FindFirstChildOfClass("UIScale") or make("UIScale", {}, o)
	sc.Scale = from or 1.15
	tween(sc, t or 0.22, { Scale = 1 }, Enum.EasingStyle.Back)
end
local function onScreen(p: Vector3): Vector2
	local sp = workspace.CurrentCamera:WorldToViewportPoint(p)
	return Vector2.new(sp.X, sp.Y)
end

-- ------------------------------------------------------------------ models (loaded once, cloned per cutscene)
local templates = {}
local holder
local function template(name: string, scale: number?): Model?
	if templates[name] then return templates[name] end
	if not holder then
		holder = Instance.new("Folder")
		holder.Name = "SummonCineTemplates"
		holder.Parent = workspace
	end
	local m = LobbyMesh.place(name, CFrame.new(0, -400, 0), scale or 1, holder)
	local t0 = now()
	while #m:GetChildren() == 0 and now() - t0 < 10 do task.wait() end
	if #m:GetChildren() == 0 then return nil end
	m.WorldPivot = CFrame.new(0, -400 * K, 0)
	templates[name] = m
	return m
end
local function clone(name: string, cf: CFrame, scale: number?, parent: Instance?): Model
	local t = template(name)
	local m = if t then t:Clone() else Instance.new("Model")
	if not t then -- stand-in if the mesh could not be built (EditableMesh budget)
		local p = part({ Size = V(1.14, 0.65, 1.14) * K, Color = Color3.fromHex("#fff4e0"), Shape = Enum.PartType.Ball }, m)
		p.CFrame = CFrame.new(0, -400 * K + 0.32 * K, 0)
		m.WorldPivot = CFrame.new(0, -400 * K, 0)
	end
	if scale and scale ~= 1 then m:ScaleTo(scale) end
	m:PivotTo(cf)
	m.Parent = parent or S.world
	return m
end

-- ------------------------------------------------------------------ the dais set: built once, reused (parented only while a summon plays)
local SET
local function buildSet()
	if SET then return SET end
	local f = Instance.new("Folder")
	f.Name = "SummonSet"
	SET = { folder = f, clouds = {}, rim = {} }
	SET.dais = clone("SummonDais", CFrame.new(DAIS), 1, f)
	local spots = {
		{ "Cloud1", V(-30, -16, -14), 0.7 }, { "Cloud2", V(28, -18, -8), 0.75 }, { "Cloud3", V(-12, -22, 22), 0.6 }, { "Cloud1", V(18, -20, 26), 0.55 },
		{ "Cloud2", V(-46, -8, -40), 0.9 }, { "Cloud3", V(44, -10, -36), 0.85 }, { "Cloud1", V(0, -26, -30), 0.8 }, { "Cloud3", V(-60, -24, 10), 0.9 },
		{ "Cloud2", V(62, -22, 6), 0.9 }, { "Cloud1", V(-24, -30, -70), 1.1 }, { "Cloud2", V(30, -28, -80), 1.1 },
		-- under the flight line, so the birdie cam skims a cloud sea
		{ "Cloud1", V(-22, -20, -60), 0.8 }, { "Cloud3", V(20, -22, -95), 0.8 }, { "Cloud2", V(-16, -24, -130), 0.9 }, { "Cloud1", V(24, -20, -160), 0.8 },
	}
	for _, q in spots do
		local m = LobbyMesh.place(q[1], CFrame.new((DAIS + q[2]) / K) * CFrame.Angles(0, math.random() * 6.28, 0), q[3], f)
		table.insert(SET.clouds, m)
	end
	local n = 36
	for i = 1, n do
		local a, b = (i - 1) / n * math.pi * 2, i / n * math.pi * 2
		local r = 3.56 * K
		local p0, p1 = DAIS + V(math.cos(a) * r, 0.12, math.sin(a) * r), DAIS + V(math.cos(b) * r, 0.12, math.sin(b) * r)
		local seg = make("Part", { Anchored = true, CanCollide = false, CanQuery = false, CanTouch = false, CastShadow = false, Material = Enum.Material.Neon, Color = WHITE,
			Size = V(0.22, 0.22, (p1 - p0).Magnitude + 0.05), CFrame = CFrame.lookAt((p0 + p1) / 2, p1) }, f)
		table.insert(SET.rim, seg)
	end
	SET.core = make("Part", { Anchored = true, CanCollide = false, CanQuery = false, CanTouch = false, Transparency = 1, Size = V(1, 1, 1), CFrame = CFrame.new(DAIS + V(0, 2 * K, 0)) }, f)
	SET.light = make("PointLight", { Range = 40, Brightness = 1.5, Color = Color3.fromRGB(255, 236, 200), Shadows = false }, SET.core)
	SET.sparkles = make("ParticleEmitter", { Texture = "rbxasset://textures/particles/sparkles_main.dds", Color = ColorSequence.new(WHITE), LightEmission = 1, Rate = 14,
		Lifetime = NumberRange.new(1.4, 2.4), Speed = NumberRange.new(1.5, 4), SpreadAngle = Vector2.new(70, 70), Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.5), NumberSequenceKeypoint.new(1, 0) }),
		Transparency = NumberSequence.new(0.1, 1), EmissionDirection = Enum.NormalId.Top, Acceleration = V(0, 2, 0) }, make("Part", { Anchored = true, CanCollide = false, CanQuery = false, Transparency = 1, Size = V(5 * K, 0.2, 5 * K), CFrame = CFrame.new(DAIS + V(0, 0.3, 0)) }, f))
	return SET
end
-- the world takes the current rarity colour and keeps it until the next upgrade (FIX_PHASE_A2 item 16)
local function tintSet(c: Color3, glow: number)
	for _, s in SET.rim do s.Color = c end
	SET.sparkles.Color = ColorSequence.new(c)
	SET.light.Color = WHITE:Lerp(c, 0.6)
	SET.light.Brightness = 1.5 + glow
end
local function cloudGlow(c: Color3?, t: number)
	for _, m in SET.clouds do
		for _, p in m:GetChildren() do
			if p:IsA("BasePart") then tween(p, t, { Color = if c then WHITE:Lerp(c, 0.45) else WHITE }) end
		end
	end
end
function M.preload()
	task.spawn(function()
		for name in SOUND_IDS do voice(name) end
		for _, n in { "SummonOrbTop", "SummonOrbBottom", "SummonArch", "SummonDais" } do template(n) end
		buildSet()
	end)
end

-- ------------------------------------------------------------------ beams: soft light that fades to nothing at the tips, slowly turning
local function newBeams(n: number, len: number, color: Color3, w0: number?, w1: number?)
	local b = { spin = 0, beams = {}, tips = {}, len = len, n = n }
	local h = part({ Size = V(0.2, 0.2, 0.2), Transparency = 1 })
	b.holder = h
	local a0 = make("Attachment", {}, h)
	for i = 1, n do
		local a1 = make("Attachment", {}, h)
		local bm = make("Beam", { Attachment0 = a0, Attachment1 = a1, FaceCamera = true, LightEmission = 1, LightInfluence = 0, Segments = 12,
			Width0 = (w0 or 0.25) * K, Width1 = (w1 or 3.2) * K * (if i % 2 == 0 then 0.65 else 1), Color = ColorSequence.new(color) }, h)
		table.insert(b.beams, bm)
		table.insert(b.tips, a1)
	end
	function b.look(t0: number)
		for _, bm in b.beams do
			bm.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, t0), NumberSequenceKeypoint.new(0.35, t0 + (1 - t0) * 0.45), NumberSequenceKeypoint.new(1, 1) })
		end
	end
	b.look(0.45)
	function b.place(at: CFrame, dt: number)
		h.CFrame = at
		b.spin += dt * 0.18
		for i, a in b.tips do
			local ang = b.spin + i / n * math.pi * 2
			local l = b.len * (if i % 2 == 0 then 0.75 else 1)
			a.Position = V(math.cos(ang) * l, math.sin(ang) * l, 0)
		end
	end
	function b.color(c: Color3)
		for _, bm in b.beams do bm.Color = ColorSequence.new(c) end
	end
	function b.width(k: number)
		for i, bm in b.beams do bm.Width1 = (w1 or 3.2) * K * k * (if i % 2 == 0 then 0.65 else 1) end
	end
	function b.destroy() h:Destroy() end
	return b
end

-- ------------------------------------------------------------------ orb: top + bottom halves, glowing core
local ORB_H, ORB_W, ORB_SPLIT = 1.30, 1.14, 0.52
local function newOrb(at: CFrame, scale: number, isScroll: boolean?)
	local o = { root = at, lift = 0, tip = 0, scale = scale, spread = 0 }
	if isScroll then
		o.top, o.bottom = Instance.new("Model"), Instance.new("Model")
		local roll = part({ Shape = Enum.PartType.Cylinder, Size = V(1.5, 0.55, 0.55) * K * scale, Color = Color3.fromHex("#fff4e0") }, o.top)
		roll.CFrame = CFrame.new(0, 0.55 * K * scale, 0)
		for _, x in { -1, 1 } do
			local k = part({ Shape = Enum.PartType.Cylinder, Size = V(0.18, 0.7, 0.7) * K * scale, Color = GOLD, Material = Enum.Material.Metal }, o.top)
			k.CFrame = CFrame.new(x * 0.84 * K * scale, 0.55 * K * scale, 0)
		end
		local band = part({ Shape = Enum.PartType.Cylinder, Size = V(0.2, 0.58, 0.58) * K * scale, Color = Color3.fromHex("#e0473c") }, o.bottom)
		band.CFrame = CFrame.new(0, 0.55 * K * scale, 0)
		for _, m in { o.top, o.bottom } do m.WorldPivot = CFrame.new(); m.Parent = S.world end
		o.top:PivotTo(at); o.bottom:PivotTo(at)
	else
		o.top = clone("SummonOrbTop", at, scale)
		o.bottom = clone("SummonOrbBottom", at, scale)
	end
	local k = K * scale
	o.core = part({ Shape = Enum.PartType.Ball, Size = V(1, 1, 1) * ORB_W * 0.8 * k, Material = Enum.Material.Neon, Color = WHITE, Transparency = 1 })
	o.light = make("PointLight", { Range = 14 * scale, Brightness = 0, Color = WHITE, Shadows = false }, o.core)
	o.hl = make("Highlight", { FillTransparency = 1, OutlineTransparency = 1, OutlineColor = WHITE, DepthMode = Enum.HighlightDepthMode.Occluded }, o.top)
	o.hl2 = make("Highlight", { FillTransparency = 1, OutlineTransparency = 1, OutlineColor = WHITE, DepthMode = Enum.HighlightDepthMode.Occluded }, o.bottom)
	function o.place(cf: CFrame?)
		if cf then o.root = cf end
		local h = ORB_SPLIT * ORB_H * k
		o.bottom:PivotTo(o.root * CFrame.new(-o.spread * 0.4, -o.spread * 0.6, 0))
		o.top:PivotTo(o.root * CFrame.new(o.spread * 0.3, h + o.lift + o.spread, -o.spread * 0.2) * CFrame.Angles(-o.tip, 0, 0) * CFrame.new(0, -h, 0))
		o.core.CFrame = o.root * CFrame.new(0, ORB_H * 0.5 * k, 0)
	end
	function o.outline(c: Color3?, a: number)
		for _, hl in { o.hl, o.hl2 } do hl.OutlineColor = c or hl.OutlineColor; hl.OutlineTransparency = 1 - a end
	end
	function o.fill(c: Color3, a: number)
		for _, hl in { o.hl, o.hl2 } do hl.FillColor, hl.FillTransparency = c, 1 - a end
	end
	function o.hide()
		for _, m in { o.top, o.bottom } do
			for _, q in m:GetDescendants() do if q:IsA("BasePart") then q.Transparency = 1 end end
		end
		o.hl.Enabled, o.hl2.Enabled = false, false
		o.core.Transparency = 1
	end
	function o.destroy() o.top:Destroy(); o.bottom:Destroy(); o.core:Destroy() end
	o.place()
	return o
end

-- ------------------------------------------------------------------ the birdie (docs/specs/models/summon_birdie.md)
local function newBirdie(color: Color3, scale: number?)
	local s = scale or 1
	local m = Instance.new("Model")
	local cork = part({ Shape = Enum.PartType.Ball, Size = V(0.32, 0.32, 0.32) * K * s, Color = WHITE, Material = Enum.Material.Neon }, m)
	local feathers = {}
	for _ = 1, 8 do table.insert(feathers, part({ Size = V(0.05, 0.42, 0.16) * K * s, Color = WHITE, Material = Enum.Material.SmoothPlastic }, m)) end
	local a0 = make("Attachment", { Position = V(0, 0.2, 0) * K * s }, cork)
	local a1 = make("Attachment", { Position = V(0, -0.2, 0) * K * s }, cork)
	local trail = make("Trail", { Attachment0 = a0, Attachment1 = a1, Color = ColorSequence.new(color), Lifetime = 0.35, LightEmission = 1, Transparency = NumberSequence.new(0.05, 1), FaceCamera = true, WidthScale = NumberSequence.new(1, 0) }, cork)
	local light = make("PointLight", { Color = color, Range = 16, Brightness = 3, Shadows = false }, cork)
	m.Parent = S.world
	local b = { model = m, cork = cork, trail = trail, light = light, spin = 0 }
	function b.place(at: Vector3, dir: Vector3)
		local cf = CFrame.lookAt(at, at + dir) * CFrame.Angles(0, 0, b.spin)
		cork.CFrame = cf
		for i, f in feathers do
			local a = i / 8 * math.pi * 2
			f.CFrame = cf * CFrame.Angles(0, 0, a) * CFrame.new(0, 0.1 * K * s, 0.3 * K * s) * CFrame.Angles(math.rad(-22), 0, 0) * CFrame.Angles(math.rad(90), 0, 0)
		end
	end
	function b.color(c: Color3)
		trail.Color = ColorSequence.new(c)
		light.Color = c
	end
	return b
end

-- ------------------------------------------------------------------ 2D effects
local function barH(): number
	return if upright() then 0 else SU.bars
end
local function flash(t: number, color: Color3?, alpha: number?)
	local f = make("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = color or WHITE, BackgroundTransparency = 1 - (alpha or 1), BorderSizePixel = 0, ZIndex = 50 }, S.gui)
	tween(f, t, { BackgroundTransparency = 1 })
	task.delay(t, function() f:Destroy() end)
end
-- White layer VFX: one flipbook ParticleEmitter per white layer (glow, rim, mid, core), tinted, all fired on the same frame.
local WL_LAYERS = { { "glow", 0.35, 1.25 }, { "rim", 0, 1 }, { "mid", 0.1, 0.95 }, { "core", 0, 0.7 } } -- name, white mix, size k
local function whiteFx(name: string, at: Vector3, color: Color3, scale: number?): boolean
	local cfg = SU.vfx and SU.vfx[name]
	if not cfg then return false end
	for _, l in WL_LAYERS do if (cfg[l[1]] or 0) == 0 then return false end end
	local host = part({ Size = V(0.2, 0.2, 0.2), Transparency = 1, CFrame = CFrame.new(at) })
	local att = make("Attachment", {}, host)
	local life = 0.45
	for i, l in WL_LAYERS do
		local sz = cfg.size * (scale or 1) * l[3]
		local e = make("ParticleEmitter", {
			Texture = "rbxassetid://" .. cfg[l[1]], FlipbookLayout = Enum.ParticleFlipbookLayout.Grid4x4,
			FlipbookMode = Enum.ParticleFlipbookMode.OneShot, Color = ColorSequence.new(color:Lerp(WHITE, l[2])),
			LightEmission = 1, LightInfluence = 0, Size = NumberSequence.new(sz), Lifetime = NumberRange.new(life),
			Speed = NumberRange.new(0), Rate = 0, Rotation = NumberRange.new(0, 360), ZOffset = i, Enabled = false,
			Brightness = if l[1] == "core" then 3 else 1.5,
		}, att)
		e:Emit(1)
	end
	task.delay(life + 0.1, function() host:Destroy() end)
	return true
end
-- spikes from a point on screen; ink = black manga impact lines instead of light
local function starburst(color: Color3, at: Vector2?, scale: number?, ink: boolean?, life: number?)
	local u = vs().Y / 100 * (scale or 1)
	local c = make("Frame", { BackgroundTransparency = 1, AnchorPoint = Vector2.new(0.5, 0.5), Position = if at then UDim2.fromOffset(at.X, at.Y) else UDim2.fromScale(0.5, 0.48), Size = UDim2.fromOffset(0, 0), ZIndex = 40 }, S.gui)
	local n = if ink then 22 else 14
	for i = 1, n do
		local len = (if ink then 90 + math.random() * 60 elseif i % 2 == 0 then 70 else 45) * u
		local a = i / n * math.pi * 2 + (if ink then math.random() * 0.2 else 0)
		local off = if ink then 55 * u else 0
		local s = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Size = UDim2.fromOffset((if ink then 2.2 else 4) * u, len), Position = UDim2.fromOffset(math.sin(a) * (off + len / 2), -math.cos(a) * (off + len / 2)), Rotation = math.deg(a), BackgroundColor3 = if ink then INK else color, BorderSizePixel = 0, ZIndex = if ink then 39 else 40 }, c)
		make("UIGradient", { Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, if ink then 0 else 1), NumberSequenceKeypoint.new(0.6, 0.2), NumberSequenceKeypoint.new(1, if ink then 1 else 0) }), Rotation = 90 }, s)
		make("UICorner", { CornerRadius = UDim.new(0.5, 0) }, s)
	end
	local sc = make("UIScale", { Scale = 0.2 }, c)
	tween(sc, 0.18, { Scale = 1.3 }, Enum.EasingStyle.Back)
	local l = life or 0.5
	task.delay(l * 0.4, function() for _, s in c:GetChildren() do if s:IsA("Frame") then tween(s, l * 0.6, { BackgroundTransparency = 1 }) end end end)
	task.delay(l + 0.05, function() c:Destroy() end)
end
local function circle(at: UDim2, size: number, color: Color3, thick: number, z: number?)
	local c = make("Frame", { BackgroundTransparency = 1, AnchorPoint = Vector2.new(0.5, 0.5), Position = at, Size = UDim2.fromOffset(size, size), ZIndex = z or 30 }, S.gui)
	make("UICorner", { CornerRadius = UDim.new(0.5, 0) }, c)
	local st = make("UIStroke", { Color = color, Thickness = thick }, c)
	return c, st
end
-- the transition (FIX_PHASE_A2 item 11): a thick ink crescent sweeps across the whole screen with white speed streaks, never a fade
local function swipe()
	snd("swipe", 0.6)
	local W, H = vs().X, vs().Y
	local size = math.max(W, H) * 2.2
	local c = make("Frame", { BackgroundTransparency = 1, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromOffset(W * 0.5, H * 0.5), Size = UDim2.fromOffset(size, size), Rotation = -120, ZIndex = 45 }, S.gui)
	make("UICorner", { CornerRadius = UDim.new(0.5, 0) }, c)
	local st = make("UIStroke", { Color = INK, Thickness = size * 0.16 }, c)
	make("UIGradient", { Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.3, 1), NumberSequenceKeypoint.new(0.42, 0), NumberSequenceKeypoint.new(0.62, 0), NumberSequenceKeypoint.new(0.75, 1), NumberSequenceKeypoint.new(1, 1) }) }, st)
	local streaks = make("Frame", { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), ZIndex = 46 }, S.gui)
	for _ = 1, 10 do
		local f = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), BackgroundColor3 = WHITE, BorderSizePixel = 0, Rotation = -28,
			Position = UDim2.fromScale(math.random(), math.random()), Size = UDim2.fromOffset(W * (0.2 + math.random() * 0.3), px(0.006)), ZIndex = 46 }, streaks)
		make("UIGradient", { Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.5, 0), NumberSequenceKeypoint.new(1, 1) }) }, f)
		tween(f, T.swipe * 1.6, { Position = f.Position + UDim2.fromScale(0.5, -0.27), BackgroundTransparency = 1 }, Enum.EasingStyle.Linear)
	end
	tween(c, T.swipe * 1.6, { Rotation = 60 }, Enum.EasingStyle.Quad, Enum.EasingDirection.InOut)
	task.delay(T.swipe * 1.7, function() c:Destroy(); streaks:Destroy() end)
	hold(T.swipe) -- the cut happens under the thickest part of the crescent
end
-- the one big line, top centre (FIX_PHASE_A2 item 13): a new line replaces the old one
local function headline(txt: string, color: Color3?, h: number?)
	if S.head then S.head:Destroy() end
	local w = word(txt, { Size = UDim2.fromScale(0.62, h or 0.1), Position = UDim2.fromScale(0.5, barH() + 0.09), ZIndex = 36, stroke = 6, TextColor3 = color or WHITE })
	S.head = w
	punch(w, 1.6, 0.22)
	return w
end

-- ------------------------------------------------------------------ a real six-sided die (docs/specs/models/summon_dice.md)
local FACE_N = { [1] = V(0, 0, 1), [6] = V(0, 0, -1), [2] = V(1, 0, 0), [5] = V(-1, 0, 0), [3] = V(0, 1, 0), [4] = V(0, -1, 0) }
local FACE_TO_CAM = {
	[1] = CFrame.new(), [6] = CFrame.Angles(0, math.pi, 0), [2] = CFrame.Angles(0, -math.pi / 2, 0),
	[5] = CFrame.Angles(0, math.pi / 2, 0), [3] = CFrame.Angles(math.pi / 2, 0, 0), [4] = CFrame.Angles(-math.pi / 2, 0, 0),
}
local PIPS = {
	[1] = { { 0, 0 } }, [2] = { { -1, 1 }, { 1, -1 } }, [3] = { { -1, 1 }, { 0, 0 }, { 1, -1 } },
	[4] = { { -1, 1 }, { 1, 1 }, { -1, -1 }, { 1, -1 } }, [5] = { { -1, 1 }, { 1, 1 }, { 0, 0 }, { -1, -1 }, { 1, -1 } },
	[6] = { { -1, 1 }, { -1, 0 }, { -1, -1 }, { 1, 1 }, { 1, 0 }, { 1, -1 } },
}
local function dieModel(gold: boolean?): Model
	local m = Instance.new("Model")
	local body = if gold then GOLD else Color3.fromHex("#FFF4DC")
	local pipC = if gold then WHITE else Color3.fromHex("#2A1A2E")
	local r, e = 0.14, 1 - 2 * 0.14
	local function p(props)
		local q = make("Part", { Anchored = true, CanCollide = false, CastShadow = false, Material = Enum.Material.SmoothPlastic, Color = body, TopSurface = Enum.SurfaceType.Smooth, BottomSurface = Enum.SurfaceType.Smooth })
		for k, v in props do q[k] = v end
		q.Parent = m
		return q
	end
	local core = p({ Size = V(1, e, e) })
	p({ Size = V(e, 1, e) }); p({ Size = V(e, e, 1) })
	for _, a in { -1, 1 } do
		for _, b in { -1, 1 } do
			p({ Shape = Enum.PartType.Cylinder, Size = V(e, 2 * r, 2 * r), CFrame = CFrame.new(0, a * e / 2, b * e / 2) })
			p({ Shape = Enum.PartType.Cylinder, Size = V(e, 2 * r, 2 * r), CFrame = CFrame.new(a * e / 2, 0, b * e / 2) * CFrame.Angles(0, 0, math.pi / 2) })
			p({ Shape = Enum.PartType.Cylinder, Size = V(e, 2 * r, 2 * r), CFrame = CFrame.new(a * e / 2, b * e / 2, 0) * CFrame.Angles(0, math.pi / 2, 0) })
			for _, c in { -1, 1 } do p({ Shape = Enum.PartType.Ball, Size = V(2 * r, 2 * r, 2 * r), CFrame = CFrame.new(a * e / 2, b * e / 2, c * e / 2) }) end
		end
	end
	for face, nrm in FACE_N do
		local u = if math.abs(nrm.Y) > 0.5 then V(1, 0, 0) else V(0, 1, 0):Cross(nrm)
		local v = nrm:Cross(u)
		for _, uv in PIPS[face] do
			local at = nrm * 0.5 + u * uv[1] * 0.27 + v * uv[2] * 0.27
			p({ Shape = Enum.PartType.Cylinder, Color = pipC, Size = V(0.06, 0.2, 0.2), CFrame = CFrame.fromMatrix(at, nrm, u) })
		end
	end
	m.PrimaryPart = core
	return m
end
local TILT = CFrame.Angles(math.rad(18), math.rad(-24), 0)
local function die(face: number, size: number, gold: boolean?)
	local d = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Size = UDim2.fromOffset(size, size * 1.25), BackgroundTransparency = 1, ZIndex = 20 })
	local vp = make("ViewportFrame", { Size = UDim2.fromOffset(size, size), BackgroundTransparency = 1, ZIndex = 21, Ambient = Color3.fromRGB(150, 140, 160),
		LightColor = Color3.fromRGB(255, 246, 230), LightDirection = V(-0.6, -1, -0.8) }, d)
	local cam = make("Camera", { FieldOfView = 30, CFrame = CFrame.lookAt(V(0, 0, 2.5), V()) }, vp)
	vp.CurrentCamera = cam
	local m = dieModel(gold)
	m.Parent = vp
	local final = TILT * FACE_TO_CAM[math.clamp(face, 1, 6)]
	local ax, ay = math.random() * 2 - 1, math.random() * 2 - 1
	local function spin(a: number, wob: number?)
		local left = 1 - a
		local turn = CFrame.Angles(left * math.pi * (4 + ax), left * math.pi * (3 + ay), left * math.pi * 1.5)
		m:PivotTo(turn * final * CFrame.Angles(wob or 0, 0, (wob or 0) * 0.6))
	end
	spin(0)
	-- faces ADD UP to the luck total, so the tag says +N (it pops when the die lands)
	local n = word("+" .. face, { Size = UDim2.fromScale(0.62, 0.24), AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, size * 0.98), TextColor3 = if gold then GOLD else Color3.fromHex(DIE_COL[face] or "#ffffff"), ZIndex = 24, stroke = size * 0.03, Visible = false }, d)
	n.Name = "Num"
	return d, spin
end

-- phones held upright: every shot is framed for a wide screen, so the (vertical) field of view opens until about half the width fits
local function effFov(f: number): number
	local v = vs()
	local asp = v.X / math.max(1, v.Y)
	if asp >= 1 then return f end
	return math.min(100, math.deg(2 * math.atan(math.tan(math.rad(f / 2)) * (16 / 9) / asp * 0.55)))
end
local function setDOF(on: boolean, focus: number?)
	if on then
		if not S.dof then S.dof = make("DepthOfFieldEffect", { Name = "SummonDOF", FarIntensity = 0.55, NearIntensity = 0, InFocusRadius = 18 }, Lighting) end
		S.dof.FocusDistance = focus or 20
	elseif S.dof then
		S.dof:Destroy(); S.dof = nil
	end
end

-- ------------------------------------------------------------------ 1 toss
-- Close, 3/4 behind the racket shoulder (FIX_PHASE_A2 item 1). The ring closes on the birdie in `pulses` steps, a ring_tick on each.
-- The client tells the server when the toss starts; the SERVER grades the press (Main.server serverGrade).
-- keeps a camera out of walls: a ray from what it looks at back to the camera; on a hit the camera moves in front of the wall
-- (the shrine stairs stand right behind the court; their mesh cannot be queried, but the invisible collider in front of them can,
-- so invisible parts count as walls here. Without this the toss and crouch shots were black)
local function clearOf(from: Vector3, pos: Vector3): Vector3
	local rp = RaycastParams.new()
	rp.FilterType = Enum.RaycastFilterType.Exclude
	rp.FilterDescendantsInstances = { S.world, me.Character }
	local off = pos - from
	local hit = workspace:Raycast(from, off, rp)
	if not hit then return pos end
	return from + off.Unit * math.max(2, (hit.Position - from).Magnitude - 0.6)
end
-- the side the over-the-shoulder shots use: the racket side, unless a wall stands there (then the other shoulder)
local function shotSide(base: CFrame): Vector3
	local side, fwd = base.RightVector, base.LookVector
	local from = COURT + V(0, 3.4, 0)
	local want = COURT + side * 4.6 - fwd * 4.8 + V(0, 4, 0)
	if (clearOf(from, want) - want).Magnitude > 1 then return -side end
	return side
end
local function tossCam(base: CFrame): CFrame
	local side, fwd = shotSide(base), base.LookVector
	-- not too far back: the stairs start ~5.5 studs behind the court
	local pos = clearOf(COURT + V(0, 3.4, 0), COURT + side * 4.6 - fwd * 4.8 + V(0, 4, 0))
	return CFrame.lookAt(pos, COURT + fwd * 4 + side * 0.6 + V(0, 6.8, 0))
end
local function stepToss(P, base: CFrame, hp: Vector3, tossStart: () -> ()): number
	local Z = SU.smash
	local sh = newBirdie(WHITE)
	S.birdie = sh
	local q = hp + V(0, 2.2, 0) -- where the ring meets it; it falls the rest of the way during the jump
	-- lobbed in from the sky in front (like the other side's clear), so the birdie and the ring stay in shot the whole toss;
	-- from the portal behind the player it was off screen until the last moment
	local fwd0 = base.LookVector
	local from = q + fwd0 * 34 + V(0, 14, 0)
	local mid = (from + q) / 2 + V(0, 10, 0)
	local function arc(u)
		local a, b = from:Lerp(mid, u), mid:Lerp(q, u)
		return a:Lerp(b, u)
	end
	S.cam, S.fov = tossCam(base), 62
	local c0 = S.cam
	P.pose(base, 0)
	headline("SMASH IT!", nil, 0.11)
	local target = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), BackgroundTransparency = 1, Size = UDim2.fromOffset(px(0.1), px(0.1)), ZIndex = 28, Visible = false }, S.gui)
	make("UICorner", { CornerRadius = UDim.new(0.5, 0) }, target)
	make("UIStroke", { Color = WHITE, Thickness = px(0.007), Transparency = 0.3 }, target)
	local ring = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), BackgroundTransparency = 1, Size = UDim2.fromOffset(px(0.4), px(0.4)), ZIndex = 29, Visible = false }, S.gui)
	make("UICorner", { CornerRadius = UDim.new(0.5, 0) }, ring)
	local rs = make("UIStroke", { Color = WHITE, Thickness = px(0.012) }, ring)
	local pressed
	local dev = if RunService:IsStudio() then me:GetAttribute("DevHit") else nil
	local conn = UIS.InputBegan:Connect(function(i)
		if isPress(i) and not pressed then pressed = now() end
	end)
	local t0 = now()
	task.spawn(tossStart)
	local tI = Z.toss
	local pulses = Z.pulses or 3
	local ticked = 0
	while true do
		local t = now() - t0
		if pressed and pressed - t0 < Z.earliest then pressed = nil end
		-- Studio test hook: LocalPlayer attribute DevHit = "perfect" / "great" / "good" presses at that error; "none" never presses
		if dev and not pressed then
			local at = ({ perfect = 0, great = 0.13, good = 0.35 })[dev]
			if at and t >= tI + at then pressed = t0 + tI + at end
		end
		if pressed then break end
		if t >= Z.auto then pressed = now(); S.autoHit = true; break end
		local u = math.min(1, t / tI)
		local pos = if t <= tI then arc(u * u * (3 - 2 * u) * 0.35 + u * 0.65) else q - V(0, (t - tI) * 0.9, 0)
		local dir = if t <= tI then (arc(math.min(1, u + 0.02)) - arc(u)) else V(0, -1, 0.15)
		sh.spin += 0.1
		sh.place(pos, if dir.Magnitude > 1e-3 then dir.Unit else V(0, -1, 0))
		S.cam = c0 * CFrame.new(0, 0, -1.2 * math.min(1, t / tI))
		P.pose(base, 0, { LeftShoulder = { math.sin(t * 3) * 3, 0, 0 } })
		local sp = onScreen(pos)
		target.Position = UDim2.fromOffset(sp.X, sp.Y)
		ring.Position = target.Position
		local rt = (t - (tI - Z.ring)) / Z.ring -- 0..1 while the ring closes
		target.Visible, ring.Visible = rt > -0.2, rt > 0
		if rt > 0 then
			-- the ring closes in `pulses` beats: a quick snap inward on each beat, a tick, a white blink
			local beat = math.min(pulses, math.floor(rt * pulses) + 1)
			if beat > ticked and rt < 1 then
				ticked = beat
				snd("ring_tick", 0.5 + 0.1 * beat)
				rs.Transparency = 0
			end
			local k = (beat - 1 + smooth(math.min(1, (rt * pulses - (beat - 1)) * 3))) / pulses
			local sz = px(0.1) * (1 + 3 * math.max(0, 1 - k))
			ring.Size = UDim2.fromOffset(sz, sz)
			rs.Color = if rt > 0.9 and rt < 1.1 then GOLD else WHITE
			rs.Transparency = math.min(0.25, rs.Transparency + 0.02)
		end
		step()
	end
	conn:Disconnect()
	target:Destroy(); ring:Destroy()
	if S.head then S.head:Destroy(); S.head = nil end
	S.birdieAt = sh.cork.Position
	return pressed
end

-- the grade word, top centre, above the player (never over the face): shown when the server's grade arrives
local function showGrade(grade: string)
	local txt = if grade == "perfect" then "PERFECT!" elseif grade == "great" then "GREAT!" else (if S.autoHit then "AUTO HIT" else "GOOD")
	local w = headline(txt, HIT_COL[grade] or WHITE, 0.12)
	w.Rotation = -4
	if grade == "perfect" then
		make("UIGradient", { Color = ColorSequence.new(Color3.fromHex("#fff6c8"), GOLD), Rotation = 90 }, w)
		flash(0.2, GOLD, 0.35)
	end
	snd("line_pop", 0.6)
	S.shake = math.max(S.shake, if grade == "perfect" then 0.6 else 0.3)
end

-- ------------------------------------------------------------------ 2 the smash (~1.2 s from the tap to the impact)
-- crouch (side close-up) -> jump (the camera swings to 3/4 behind) -> back arch in slight slow motion -> whip -> ONE impact frame
local function stepSmash(P, base: CFrame, hp: Vector3, colorOf: () -> Color3, gradeOf: () -> string?)
	local b0 = S.birdieAt
	local sh = S.birdie
	local side, fwd = shotSide(base), base.LookVector
	local tH = SmashPuppet.HIT_T
	local function birdieAt(pt)
		local k = math.clamp(pt / tH, 0, 1)
		sh.place(b0:Lerp(hp, k * k), V(0, -1, 0.2))
	end
	local shown = false
	local function grade()
		if shown then return end
		local g = gradeOf()
		if g then shown = true; showGrade(g) end
	end
	local function body(): Vector3
		local r = P.part("UpperTorso") or P.part("Torso") or P.root
		return if r then r.Position else COURT + V(0, 3, 0)
	end
	-- camera on an orbit behind the body, on the racket side: ang 0 = 40 deg round from the side, 1 = 65 deg (3/4 back, the bow
	-- reads like docs/screens/summon_fix/compare_v3/smash_vs_ref.jpg). clearOf pulls the camera in front of any wall.
	local function cam(ang: number, dist: number, look: Vector3, lift: number)
		local a = math.rad(40 + 25 * ang)
		local off = (side * math.cos(a) - fwd * math.sin(a)) * dist + V(0, lift, 0)
		-- the stairs mesh starts ~5.5 studs behind the court and rays do not see it: never go further back than 4.8, slide sideways
		local pos = look + off
		local back = (COURT - pos):Dot(fwd)
		if back > 4.8 then pos += fwd * (back - 4.8) + side * (back - 4.8) * 0.6 end
		S.cam = CFrame.lookAt(clearOf(look, pos), look)
	end
	-- racket trail in the rarity colour (the motion smear)
	local trail
	local rk = P.model:FindFirstChild("RR_Racket")
	if rk then
		local top, grip
		for _, p in rk:GetDescendants() do
			if p:IsA("BasePart") then
				if p.Name == "Grip" then grip = p elseif p.Name == "Rim" and (not top or p.Position.Y > top.Position.Y) then top = p end
			end
		end
		if top and grip then
			local a0, a1 = make("Attachment", {}, top), make("Attachment", {}, grip)
			trail = make("Trail", { Attachment0 = a0, Attachment1 = a1, Color = ColorSequence.new(GOLD), Lifetime = 0.2, LightEmission = 1, Transparency = NumberSequence.new(0.1, 1), FaceCamera = true, MinLength = 0, Enabled = false }, top)
		end
	end
	S.fov = 50
	-- a. crouch: the knees load (anticipation), close from behind the racket shoulder, whole body in frame
	anim(T.crouch, function(a)
		local pt = 0.25 * a
		P.pose(base, pt)
		birdieAt(pt)
		cam(0, 7.5, body() + V(0, 0.4, 0), -0.4)
		grade()
	end)
	-- b. jump: the camera swings round to 3/4 behind as the body rises
	if trail then trail.Enabled = true; trail.Color = ColorSequence.new(colorOf()) end
	anim(T.rise, function(a)
		local pt = 0.25 + (0.80 - 0.25) * a
		P.pose(base, pt)
		birdieAt(pt)
		cam(smooth(a), 7.5 + 0.8 * a, body() + V(0, 0.4 + 1 * a, 0), -0.4 - 0.8 * a)
		grade()
	end)
	-- c. the bow in slight slow motion, then the whip at full speed; swing_whoosh 0.25 s before the contact
	local whooshed = false
	local tb = T.bow
	local chest
	anim(tb, function(a)
		local pt = if a < 0.75 then 0.80 + (0.89 - 0.80) * (a / 0.75) else 0.89 + (tH - 0.89) * ((a - 0.75) / 0.25)
		P.pose(base, pt)
		birdieAt(pt)
		chest = body()
		-- framed between the chest and the contact point, so the racket head and the birdie stay in shot; the whole body too
		cam(1, 8.6 - 0.6 * a, chest:Lerp(hp, 0.4) + V(0, 0.2, 0), -1.4)
		if not whooshed and (1 - a) * tb <= 0.25 then whooshed = true; snd("swing_whoosh", 0.7) end
		grade()
		if trail then trail.Color = ColorSequence.new(colorOf()) end
	end)
	P.pose(base, tH)
	birdieAt(tH)
	grade()
	-- d. CONTACT: one impact frame. White layers on the racket face, a full-screen white flash, hitstop, shake.
	local col = colorOf()
	local sp = onScreen(hp)
	if not whiteFx("impact", hp, col) then starburst(WHITE, sp, 1.3) end
	starburst(WHITE, sp, 1.6, false, 0.35)
	flash(0.16, WHITE, 0.85)
	snd("smash_hit", 0.85)
	snd("impact_flash", 0.75)
	S.shake = 1
	sh.color(col)
	hold(T.hitstop)
	-- e. follow-through across the body at full speed, the birdie shoots away, the ink crescent sweeps the screen
	local flyDir = (V(DAIS.X, CRUISE, DAIS.Z) - hp).Unit
	local t0 = now()
	S.flyFrom = hp
	task.spawn(function()
		while S and now() - t0 < 0.4 do
			local dt = now() - t0
			P.pose(base, math.min(tH + dt, SmashPuppet.END_T))
			sh.place(hp + flyDir * dt * 60, flyDir)
			step()
		end
		if trail then trail.Enabled = false end
	end)
	hold(0.08)
	swipe()
end

-- ------------------------------------------------------------------ 3 the luck dice
-- "LUCK x1" big in the centre, then it flies to the top centre and stays; dice tumble in one at a time on a turning ink swirl,
-- each landing counts the label up; the +N tags fly into it and LUCK xN slams.
local function stepDice(luck)
	local faces = luck.faces
	-- the grade word belongs to the smash: it leaves under the swipe, LUCK takes the top centre
	if S.head then S.head:Destroy(); S.head = nil end
	local n = #faces -- includes the PERFECT die (the last face)
	local size = math.min(px(0.24), vs().X * 0.9 / (math.max(n, 3) * 1.25))
	local W = vs().X
	-- the camera: low behind the birdie, which crawls off toward the dais (sky fills the middle); the player is behind the camera
	local sh, from = S.birdie, S.flyFrom
	local fwd = (V(DAIS.X, CRUISE, DAIS.Z) - from).Unit
	local crawl = true
	if S.puppet then S.puppet.model.Parent = nil end
	S.fov = 64
	local start = from + fwd * 6
	task.spawn(function()
		local t0 = now()
		while crawl and S do
			local bp = start + fwd * (now() - t0) * 2
			sh.place(bp, fwd)
			S.cam = CFrame.lookAt(bp - fwd * 9 + V(2.5, 1.5, 0), bp + fwd * 60 + V(0, 6, 0))
			step()
		end
	end)
	-- the ink swirl behind the dice, turning the whole time
	local swirl = make("Frame", { BackgroundTransparency = 1, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(px(0.7), px(0.7)), ZIndex = 12 }, S.gui)
	for i, k in { 1, 0.72 } do
		local c = make("Frame", { BackgroundTransparency = 1, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromScale(k, k), Rotation = i * 140, ZIndex = 12 }, swirl)
		make("UICorner", { CornerRadius = UDim.new(0.5, 0) }, c)
		local st = make("UIStroke", { Color = if i == 1 then INK else WHITE, Thickness = px(0.05) * k, Transparency = if i == 1 then 0.15 else 0.4 }, c)
		make("UIGradient", { Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.35, 1), NumberSequenceKeypoint.new(0.5, 0), NumberSequenceKeypoint.new(0.85, 0.2), NumberSequenceKeypoint.new(1, 1) }) }, st)
	end
	local swsc = make("UIScale", { Scale = 0.3 }, swirl)
	tween(swsc, 0.25, { Scale = 1 }, Enum.EasingStyle.Back)
	local spinning = true
	task.spawn(function()
		while spinning and swirl.Parent do
			swirl.Rotation = (swirl.Rotation + 4) % 360
			step()
		end
	end)
	-- LUCK x1, centre -> top centre
	-- the faces add up to the server's total (luck.L): the count starts at what the dice do not add (usually 0, shown as x1 until
	-- the first die lands) so the last die lands exactly on the total that slams
	local sum = 0
	for _, f in faces do sum += f end
	local count = math.max(0, (luck.L or sum) - sum)
	local label = word(`LUCK x{math.max(1, count)}`, { Size = UDim2.fromScale(0.5, 0.11), Position = UDim2.fromScale(0.5, 0.46), ZIndex = 34, stroke = 6 })
	rainbowOn(label)
	punch(label, 1.7, 0.2)
	snd("count_1", 0.6)
	hold(T.luckIn * 0.45)
	tween(label, T.luckIn * 0.55, { Position = UDim2.fromScale(0.5, barH() + 0.08), Size = UDim2.fromScale(0.36, 0.08) }, Enum.EasingStyle.Quad, Enum.EasingDirection.InOut)
	hold(T.luckIn * 0.55)
	S.luckLabel = label
	-- the dice, one at a time
	local y = 0.5
	local dice, tags = {}, {}
	local landed = 0
	for i, f in faces do
		local gold = luck.perfect and i == n
		local d, spin = die(f, size, gold)
		d.Parent = S.gui
		local x = 0.5 + (i - (n + 1) / 2) * size * 1.25 / W
		local to = UDim2.fromScale(x, y)
		d.Position = UDim2.new(x + (if i % 2 == 0 then 0.3 else -0.3), 0, 1.2, 0)
		d.Rotation = math.random(-40, 40)
		tween(d, T.dieLand, { Position = to, Rotation = 0 }, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
		task.spawn(function()
			anim(T.dieLand, function(a) if d.Parent then spin(ease(a)) end end)
			if not d.Parent then return end
			-- landed: wobble, +N pops, the label counts up
			landed += 1
			snd(oneOf("die", landed, 3), 0.75)
			count += f
			label.Text = `LUCK x{count}`
			punch(label, 1.3, 0.16)
			snd(oneOf("count", landed + 1, 6), 0.6)
			local num = d:FindFirstChild("Num", true)
			if num then num.Visible = true; punch(num, 1.7, 0.18); table.insert(tags, num) end
			S.shake = if gold then 0.7 else 0.35
			if gold then flash(0.25, GOLD, 0.45) end
			anim(0.25, function(a) if d.Parent then spin(1, math.sin(a * math.pi * 2) * 0.18 * (1 - a)) end end)
		end)
		table.insert(dice, d)
		hold(T.dieGap)
	end
	hold(T.dieLand - T.dieGap + 0.1)
	-- the +N tags fly up into the label; LUCK xN slams with a white flash
	for _, num in tags do
		local at = num.AbsolutePosition + num.AbsoluteSize / 2
		local fly = word(num.Text, { Size = UDim2.fromOffset(num.AbsoluteSize.X, num.AbsoluteSize.Y), Position = UDim2.fromOffset(at.X, at.Y), TextColor3 = num.TextColor3, ZIndex = 35, stroke = 3 })
		num.Visible = false
		tween(fly, 0.18, { Position = UDim2.fromScale(0.5, barH() + 0.08), TextTransparency = 0.6 }, Enum.EasingStyle.Quad, Enum.EasingDirection.In)
		task.delay(0.19, function() fly:Destroy() end)
	end
	hold(0.14)
	label.Text = `LUCK x{luck.L}`
	tween(label, 0.12, { Size = UDim2.fromScale(0.5, 0.11) }, Enum.EasingStyle.Back)
	punch(label, 1.5, 0.25)
	snd("luck_slam", 0.85)
	flash(0.3, WHITE, 0.55)
	S.shake = 0.8
	hold(T.slam)
	-- the dice drop away off the bottom
	for _, d in dice do tween(d, T.diceOut, { Position = d.Position + UDim2.fromScale(0, 0.8), Rotation = math.random(-60, 60) }, Enum.EasingStyle.Quad, Enum.EasingDirection.In) end
	tween(label, 0.2, { Size = UDim2.fromScale(0.3, 0.065), Position = UDim2.fromScale(0.5, barH() + 0.055) })
	hold(T.diceOut)
	spinning = false
	for _, d in dice do d:Destroy() end
	swirl:Destroy()
	crawl = false
	swipe()
end

-- ------------------------------------------------------------------ 4 birdie cam: ~1 s, low behind the birdie, arches rush past
local function newArch(z: number, rid: string, path)
	local c = path(z)
	local pivot = CFrame.new(c.X, c.Y - 1.6 * K, z)
	local col = rcolor(rid)
	local m = clone("SummonArch", pivot, 1)
	local n = 9
	for i = 1, n do
		local a, b = (i - 1) / n * math.pi, i / n * math.pi
		local r = 2.3 * K
		local p0, p1 = V(math.cos(a) * r, 4.2 * K + math.sin(a) * r, 0), V(math.cos(b) * r, 4.2 * K + math.sin(b) * r, 0)
		part({ Material = Enum.Material.Neon, Color = col, Size = V(0.18 * K, 0.18 * K, (p1 - p0).Magnitude + 0.1), CFrame = pivot * CFrame.lookAt((p0 + p1) / 2, p1) }, m)
	end
	for _, sx in { -1, 1 } do
		part({ Material = Enum.Material.Neon, Color = col, Size = V(0.16, 3.6, 0.5) * K, CFrame = pivot * CFrame.new(sx * 2.33 * K, 2.2 * K, 0) }, m)
		-- a glowing card where the word plate was: colour only, no rarity text before the reveal
	end
	part({ Material = Enum.Material.Neon, Color = col, Size = V(5.2, 1.1, 0.12) * K, CFrame = pivot * CFrame.new(0, 7.5 * K, 0) }, m)
	make("PointLight", { Color = col, Brightness = 3, Range = 30, Shadows = false }, m:FindFirstChildWhichIsA("BasePart"))
	return { z = z, model = m, pivot = pivot }
end

local function speedLines(on: boolean)
	if on and not S.lines then
		local lines = make("Frame", { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), ZIndex = 8 }, S.gui)
		S.lines = lines
		local list = {}
		for _ = 1, 30 do
			local ang = math.random() * math.pi * 2
			local f = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), BackgroundColor3 = WHITE, BackgroundTransparency = 0.3, BorderSizePixel = 0, Rotation = math.deg(ang) + 90,
				Size = UDim2.fromOffset(px(0.004), px(0.1 + math.random() * 0.14)), ZIndex = 8 }, lines)
			make("UIGradient", { Transparency = NumberSequence.new(1, 0), Rotation = 90 }, f)
			table.insert(list, { f = f, ang = ang, r = math.random() })
		end
		task.spawn(function()
			while lines.Parent do
				for _, q in list do
					q.r = (q.r + 0.06) % 1
					local rr = px(0.3 + q.r * 0.6)
					q.f.Position = UDim2.new(0.5, math.cos(q.ang) * rr, 0.5, math.sin(q.ang) * rr)
					q.f.BackgroundTransparency = 0.2 + 0.6 * (1 - q.r)
				end
				step()
			end
		end)
	elseif not on and S.lines then
		S.lines:Destroy(); S.lines = nil
	end
end

local function stepFlight(rarity: string, gates: { string }, streaks)
	local from = S.flyFrom
	local n = #gates
	local endZ = DAIS.Z - 5 * K
	local function path(z)
		-- over the island: dive from the hit point to cruise height over the cloud sea, gentle weave
		local h = from.Y + (CRUISE - from.Y) * smooth((z - from.Z) / 90)
		return V(1.0 * K * math.sin((z - from.Z) / 37), h + 0.5 * math.sin(z / 9), z)
	end
	-- arches spread over the last 70% of the run, already standing (they rush past, never pop in)
	local z0 = from.Z + (endZ - from.Z) * 0.3
	local archList = {}
	for i, rid in gates do
		local z = if n == 1 then (z0 + endZ) / 2 else z0 + (endZ - 20 - z0) * (i - 1) / (n - 1)
		table.insert(archList, newArch(z, rid, path))
	end
	local dur = math.min(T.flightMax, T.flight + T.perArch * n)
	if S.luckLabel then tween(S.luckLabel, 0.15, { Position = UDim2.fromScale(0.5, -0.1) }) end
	local sh = S.birdie
	speedLines(true)
	S.fov = 70
	local zi = 0
	anim(dur, function(a)
		-- fast from the first frame, easing only into the dais
		local z = from.Z + (endZ - from.Z) * (a * (1.15 - 0.15 * a))
		local p = path(z)
		local d = (path(z + 1) - p).Unit
		sh.place(p, d)
		if streaks then streaks.place(p, d, a) end
		S.cam = CFrame.lookAt(p - d * 3.6 * K + V(0, 0.7 * K, 0), p + d * 7 * K + V(0, 0.3 * K, 0)) * CFrame.Angles(0, 0, 0.05 * math.sin(a * 20))
		-- FOV kick: punches wide at the start, keeps widening with speed
		S.fov = 70 + 25 * math.min(1, a * 3)
		for _, g in archList do
			if not g.passed and z >= g.z then
				g.passed = true
				zi += 1
				snd("arch_flyby", 0.6)
				snd(oneOf("zone", zi, 4), 0.6)
				S.shake = math.max(S.shake, 0.3)
				local m = g.model
				task.delay(0.3, function() if m.Parent then m:Destroy() end end)
			end
		end
	end)
	speedLines(false)
	for _, g in archList do if g.model.Parent then g.model:Destroy() end end
	-- MAX POWER stamps across the screen on arrival
	local w = word("MAX POWER", { Size = UDim2.fromScale(if upright() then 0.92 else 0.7, 0.16), Position = UDim2.fromScale(0.5, 0.42), Rotation = -6, ZIndex = 44, stroke = 9, TextColor3 = rcolor(rarity) })
	make("UIGradient", { Color = ColorSequence.new(WHITE, rcolor(rarity)), Rotation = 90 }, w)
	punch(w, 2.4, 0.16)
	snd("max_power", 0.9)
	S.shake = 0.9
	flash(0.18, WHITE, 0.6)
	hold(T.maxPower)
	w:Destroy()
end

-- x10: the birdie split into 10 streaks in the colours of what they will be (the rarest stays white until the end)
local function newStreaks(list, best)
	local s = { balls = {} }
	for i, q in list do
		local c = if i == best then WHITE else rcolor(q.rarity)
		local b = newBirdie(c, 0.5)
		b.trail.Lifetime = 0.12
		b.model.Parent = nil
		table.insert(s.balls, b)
	end
	local split = false
	function s.place(p: Vector3, d: Vector3, prog: number)
		if not split and prog > 0.04 then
			split = true
			for _, b in s.balls do b.place(p, d); b.model.Parent = S.world; b.trail:Clear() end
			S.birdie.model.Parent = nil
		end
		if not split then return end
		local right = d:Cross(V(0, 1, 0)).Unit
		local up = right:Cross(d).Unit
		local spread = 1.6 * K * math.sin(math.min(1, prog * 1.1) * math.pi)
		for i, b in s.balls do
			local a = i / #s.balls * math.pi * 2 + prog * 6
			b.place(p + (right * math.cos(a) + up * math.sin(a)) * spread, d)
		end
	end
	function s.destroy() for _, b in s.balls do b.model:Destroy() end end
	return s
end

-- ------------------------------------------------------------------ 5 the orb on the dais: taps, upgrades, the world takes the colour
local function shards(at: Vector3, color: Color3, n: number, power: number)
	for _ = 1, n do
		local p = part({ Size = V(0.3, 0.3, 0.3) * K * (0.5 + math.random()), Material = Enum.Material.Neon, Color = color, CFrame = CFrame.new(at) * CFrame.Angles(math.random() * 6, math.random() * 6, 0) })
		local dir = V(math.random() - 0.5, math.random() * 0.8 + 0.2, math.random() - 0.5).Unit
		tween(p, 0.6, { CFrame = p.CFrame + dir * (2 + math.random() * 3) * K * power, Transparency = 1, Size = V(0.05, 0.05, 0.05) })
		task.delay(0.65, function() p:Destroy() end)
	end
end
-- GUI shards that fly past the edges of the frame
local function screenShards(at: Vector2, color: Color3, n: number, t: number)
	for _ = 1, n do
		local a = math.random() * math.pi * 2
		local s = px(0.015 + math.random() * 0.035)
		local f = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Size = UDim2.fromOffset(s, s * (0.4 + math.random())), Position = UDim2.fromOffset(at.X, at.Y), Rotation = math.random(0, 360),
			BackgroundColor3 = color:Lerp(WHITE, math.random() * 0.5), BorderSizePixel = 0, ZIndex = 41 }, S.gui)
		local d = px(1.1 + math.random() * 0.5)
		tween(f, t * (0.7 + math.random() * 0.5), { Position = UDim2.fromOffset(at.X + math.cos(a) * d, at.Y + math.sin(a) * d), Rotation = f.Rotation + math.random(-300, 300) }, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
		task.delay(t * 1.25, function() f:Destroy() end)
	end
end

local function stepLand(at: Vector3)
	local sh = S.birdie
	sh.model.Parent = nil
	if S.streaks then S.streaks.destroy(); S.streaks = nil end
	snd("orb_land", 0.75)
	S.shake = 0.8
	for _ = 1, 14 do
		local p = part({ Size = V(0.35, 0.35, 0.35) * K * (0.5 + math.random()), Material = Enum.Material.Neon, Color = Color3.fromHex("#fff1c2"), CFrame = CFrame.new(at) * CFrame.Angles(math.random() * 6, math.random() * 6, 0) })
		local dir = V(math.random() - 0.5, math.random() * 0.9 + 0.3, math.random() - 0.5).Unit
		tween(p, 0.5, { CFrame = p.CFrame + dir * (3 + math.random() * 4) * K, Transparency = 1, Size = V(0.05, 0.05, 0.05) })
		task.delay(0.55, function() p:Destroy() end)
	end
	local ring = part({ Shape = Enum.PartType.Cylinder, Size = V(0.08, 1, 1), Material = Enum.Material.Neon, Color = WHITE, Transparency = 0.2, CFrame = CFrame.new(at + V(0, 0.1, 0)) * CFrame.Angles(0, 0, math.pi / 2) })
	tween(ring, 0.45, { Size = V(0.08, 7.6 * K, 7.6 * K), Transparency = 1 })
	task.delay(0.5, function() ring:Destroy() end)
end

-- Each upgrade has its OWN effect shape, longer and bigger with the tier (FIX_PHASE_A2 item 15). at = the orb on screen.
local UPFX = {}
UPFX[1] = function(at: Vector2, c: Color3, t: number) -- Uncommon: a four-point spark star
	local f = make("Frame", { BackgroundTransparency = 1, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromOffset(at.X, at.Y), Size = UDim2.fromOffset(0, 0), ZIndex = 33 }, S.gui)
	for i = 0, 3 do
		local b = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Size = UDim2.fromOffset(px(0.02), px(if i % 2 == 0 then 0.5 else 0.3)), Rotation = i * 45, BackgroundColor3 = c:Lerp(WHITE, 0.4), BorderSizePixel = 0, ZIndex = 33 }, f)
		make("UICorner", { CornerRadius = UDim.new(0.5, 0) }, b)
		make("UIGradient", { Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.5, 0), NumberSequenceKeypoint.new(1, 1) }), Rotation = 90 }, b)
	end
	local sc = make("UIScale", { Scale = 0.2 }, f)
	tween(sc, t * 0.4, { Scale = 1.1 }, Enum.EasingStyle.Back)
	tween(f, t, { Rotation = 45 })
	task.delay(t * 0.5, function() for _, b in f:GetChildren() do if b:IsA("Frame") then tween(b, t * 0.5, { BackgroundTransparency = 1 }) end end end)
	task.delay(t + 0.05, function() f:Destroy() end)
end
UPFX[2] = function(at: Vector2, c: Color3, t: number) -- Rare: three slashes across the screen
	local W = vs().X
	for i = 1, 3 do
		task.delay((i - 1) * t * 0.15, function()
			local b = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromOffset(at.X + (i - 2) * px(0.1), at.Y + (i - 2) * px(0.06)), Size = UDim2.fromOffset(0, px(0.03)),
				Rotation = -32 + (i - 2) * 6, BackgroundColor3 = c:Lerp(WHITE, 0.3), BorderSizePixel = 0, ZIndex = 33 }, S.gui)
			make("UIGradient", { Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.3, 0), NumberSequenceKeypoint.new(0.7, 0), NumberSequenceKeypoint.new(1, 1) }) }, b)
			tween(b, t * 0.3, { Size = UDim2.fromOffset(W * 1.3, px(0.012)) }, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
			task.delay(t * 0.3, function() tween(b, t * 0.4, { BackgroundTransparency = 1, Size = UDim2.fromOffset(W * 1.4, 0) }) end)
			task.delay(t * 0.75, function() b:Destroy() end)
		end)
	end
end
UPFX[3] = function(at: Vector2, c: Color3, t: number) -- Epic: three rings rolling out
	for i = 1, 3 do
		task.delay((i - 1) * t * 0.18, function()
			local r, st = circle(UDim2.fromOffset(at.X, at.Y), px(0.08), c:Lerp(WHITE, 0.2), px(0.018), 33)
			tween(r, t * 0.6, { Size = UDim2.fromOffset(px(0.95), px(0.95)) }, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
			tween(st, t * 0.6, { Transparency = 1, Thickness = px(0.004) })
			task.delay(t * 0.65, function() r:Destroy() end)
		end)
	end
end
local function spiral(at: Vector2, cols: { Color3 }, t: number, arms: number, scale: number)
	local f = make("Frame", { BackgroundTransparency = 1, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromOffset(at.X, at.Y), Size = UDim2.fromOffset(0, 0), ZIndex = 32 }, S.gui)
	for a = 1, arms do
		for s = 1, 16 do
			local th = a / arms * math.pi * 2 + s * 0.32
			local rr = px(0.035) * s * scale
			local d = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromOffset(math.cos(th) * rr, math.sin(th) * rr), Size = UDim2.fromOffset(px(0.012) * (1 + s * 0.25) * scale, px(0.05) * scale),
				Rotation = math.deg(th), BackgroundColor3 = cols[(a + s) % #cols + 1], BorderSizePixel = 0, ZIndex = 32 }, f)
			make("UICorner", { CornerRadius = UDim.new(0.5, 0) }, d)
		end
	end
	local sc = make("UIScale", { Scale = 0.1 }, f)
	tween(sc, t * 0.55, { Scale = 1.6 }, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
	tween(f, t, { Rotation = 260 }, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
	task.delay(t * 0.5, function() for _, d in f:GetChildren() do if d:IsA("Frame") then tween(d, t * 0.5, { BackgroundTransparency = 1 }) end end end)
	task.delay(t + 0.05, function() f:Destroy() end)
end
UPFX[4] = function(at: Vector2, c: Color3, t: number) -- Legendary: a full-screen spiral
	spiral(at, { c, c:Lerp(WHITE, 0.5), c }, t, 5, 1)
	flash(t * 0.3, c, 0.3)
end
local function shatter(at: Vector2, c: Color3, t: number)
	for i = 1, 9 do
		local a = i / 9 * math.pi * 2 + math.random() * 0.3
		local x, y = at.X, at.Y
		for s = 1, 4 do
			local len = px(0.12 + math.random() * 0.1)
			a += (math.random() - 0.5) * 0.7
			local nx, ny = x + math.cos(a) * len, y + math.sin(a) * len
			local seg = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromOffset((x + nx) / 2, (y + ny) / 2), Size = UDim2.fromOffset(len, px(0.006) * (5 - s) / 2),
				Rotation = math.deg(a), BackgroundColor3 = c:Lerp(WHITE, 0.6), BorderSizePixel = 0, ZIndex = 34 }, S.gui)
			task.delay(t * 0.6, function() tween(seg, t * 0.4, { BackgroundTransparency = 1 }) end)
			task.delay(t + 0.05, function() seg:Destroy() end)
			x, y = nx, ny
		end
	end
end
UPFX[5] = function(at: Vector2, c: Color3, t: number) -- Mythical: the screen cracks like glass + a double spiral
	shatter(at, c, t)
	spiral(at, { c, BLACK, c:Lerp(WHITE, 0.4) }, t, 7, 1.2)
	flash(t * 0.3, c, 0.45)
	S.shake = 1
end
UPFX[6] = function(at: Vector2, c: Color3, t: number) -- Transcendent: prism spiral in every colour, rings, white flash
	local cols = {}
	for i = 0, 5 do table.insert(cols, Color3.fromHSV(i / 6, 0.6, 1)) end
	spiral(at, cols, t, 9, 1.3)
	UPFX[3](at, WHITE, t * 0.8)
	shatter(at, WHITE, t)
	flash(t * 0.4, WHITE, 0.6)
	S.shake = 1
end

-- The tap sequence: every tap ticks the odds; the upgrade taps (one per tier above the first) come in an unpredictable order between
-- plain taps. Everything was rolled by the server before the cutscene; the taps only reveal it (FIX_PHASE_A2 item 14).
local function tapPlan(q, kind: string, L: number)
	local steps = {}
	for _, b in Luck.BASE[kind] do if b.tier <= tierOf(q.rarity) then table.insert(steps, b.id) end end
	if #steps == 0 or steps[#steps] ~= q.rarity then table.insert(steps, q.rarity) end
	local plan = {}
	local ups = #steps - 1
	local duds = if ups <= 2 then 1 else 2 -- a Common is one tap: it holds its colour and goes (pace: ~6 s)
	-- spread the plain taps at random places; never last (the last tap is the final upgrade, or a plain one for the first tier)
	local slots = {}
	for _ = 1, ups do table.insert(slots, "up") end
	for _ = 1, duds do table.insert(slots, math.random(1, #slots + 1), "dud") end
	if ups > 0 and slots[#slots] == "dud" then
		for i = #slots, 1, -1 do if slots[i] == "up" then slots[i], slots[#slots] = "dud", "up"; break end end
	end
	local tier = 1
	local val = Luck.oneIn(kind, L, steps[1])
	local finalVal = q.oneIn or Luck.oneIn(kind, L, q.rarity)
	for i, s in slots do
		if s == "up" then
			tier += 1
			val = if tier == #steps then finalVal else Luck.oneIn(kind, L, steps[tier])
		else
			local nextVal = if tier < #steps then Luck.oneIn(kind, L, steps[tier + 1]) else finalVal
			if tier == #steps then
				val = finalVal -- the first tier is the result (Common): the count holds, the taps still tick
			else
				val = math.min(nextVal - 1, math.max(val + 1, math.floor(val + (nextVal - val) * (0.25 + math.random() * 0.3))))
			end
		end
		table.insert(plan, { up = s == "up", id = steps[tier], value = math.max(1, val) })
	end
	return steps[1], Luck.oneIn(kind, L, steps[1]), plan
end

local function stepOrb(orb, q, kind: string, L: number)
	local firstId, firstVal, plan = tapPlan(q, kind, L)
	local c = rcolor(firstId)
	-- odds counter, big, centred above the orb; the orb's ring
	local top = orb.core.Position + V(0, ORB_H * 0.5 * K * orb.scale + 0.6 * K, 0)
	local label = word(`1 in {commas(firstVal)}`, { Size = UDim2.fromScale(0.42, 0.1), Position = UDim2.fromScale(0.5, barH() + 0.16), ZIndex = 34, stroke = 6, TextColor3 = c })
	punch(label, 1.6, 0.2)
	S.oneLabel = label
	local ringGui = make("BillboardGui", { Size = UDim2.fromScale(ORB_W * 1.9 * K * orb.scale, ORB_W * 1.9 * K * orb.scale), LightInfluence = 0, AlwaysOnTop = false }, orb.core)
	local ringF = make("Frame", { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1) }, ringGui)
	make("UICorner", { CornerRadius = UDim.new(0.5, 0) }, ringF)
	local ringS = make("UIStroke", { Color = c, Thickness = px(0.012) }, ringF)
	-- white light spikes behind the orb (a billboard further from the camera than the orb, so the orb hides its centre)
	local back = part({ Size = V(0.2, 0.2, 0.2), Transparency = 1, CFrame = CFrame.new(orb.core.Position + (orb.core.Position - S.cam.Position).Unit * 1.5 * K) })
	local spikes = make("BillboardGui", { Size = UDim2.fromScale(9 * K * orb.scale / 1.6, 9 * K * orb.scale / 1.6), LightInfluence = 0 }, back)
	local function spikeBurst(col: Color3, big: number)
		local h = make("Frame", { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1) }, spikes)
		for i = 1, 12 do
			local a = math.rad(i / 12 * 360 + math.random(-10, 10))
			local len = math.min(0.5, (0.22 + math.random() * 0.22) * big)
			local s = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5 + math.sin(a) * len / 2, 0.5 - math.cos(a) * len / 2), Size = UDim2.fromScale(0.035, len),
				Rotation = math.deg(a), BackgroundColor3 = col, BorderSizePixel = 0 }, h)
			-- bright at the centre, fading out to the tip
			make("UIGradient", { Transparency = NumberSequence.new(1, 0), Rotation = 90 }, s)
		end
		local sc = make("UIScale", { Scale = 0.4 }, h)
		tween(sc, 0.18, { Scale = 1 }, Enum.EasingStyle.Back)
		task.delay(0.12, function() for _, s in h:GetChildren() do if s:IsA("Frame") then tween(s, 0.25, { BackgroundTransparency = 1 }) end end end)
		task.delay(0.4, function() h:Destroy() end)
	end
	tintSet(c, 0.5)
	orb.outline(c, 0.6)
	orb.light.Color, orb.light.Brightness = c, 1.5
	S.beams.color(WHITE:Lerp(c, 0.5))
	-- the TAP prompt: a pulsing ring with a hand-sized dot under the orb
	local tapAt = onScreen(orb.root.Position - V(0, 0.4 * K, 0))
	local prompt, pst = circle(UDim2.fromOffset(tapAt.X, math.min(vs().Y * 0.9, tapAt.Y + px(0.06))), px(0.09), WHITE, px(0.008), 33)
	word("TAP", { Size = UDim2.fromScale(0.62, 0.36), Position = UDim2.fromScale(0.5, 0.5), ZIndex = 34, stroke = 3 }, prompt)
	local loop = snd("tension_loop", 0.55, true)
	S.loop = loop
	local taps = 0
	local lastT = now()
	local lock = now() + 0.25
	local pending = false
	local conn = UIS.InputBegan:Connect(function(i) if isPress(i) then pending = true end end)
	local devRate = if RunService:IsStudio() then tonumber(me:GetAttribute("DevTap")) else nil
	local tier0 = tierOf(firstId)
	local cur = firstId
	local fov0 = S.fov
	while taps < #plan do
		local t = now()
		prompt.Rotation = 0
		local pulse = 0.5 + 0.5 * math.sin(t * 9)
		pst.Transparency = 0.1 + 0.4 * pulse
		prompt.Size = UDim2.fromOffset(px(0.09) * (1 + 0.15 * pulse), px(0.09) * (1 + 0.15 * pulse))
		local go = false
		if t >= lock then
			if pending then go = true
			elseif devRate and t - lastT >= devRate then go = true
			elseif t - lastT >= (if taps == 0 then T.tapIdle else T.tapIdle * 0.6) then go = true end -- auto-tap: nobody gets stuck
		end
		if go then
			pending = false
			taps += 1
			lastT = t
			local s = plan[taps]
			-- answer on this frame: white spark, shake, the count ticks, the orb grows a little (the camera pushes in)
			snd(oneOf("odds", taps, 4), math.min(0.9, 0.5 + taps * 0.07))
			spikeBurst(WHITE, 1 + taps * 0.08)
			S.shake = math.max(S.shake, 0.3 + 0.07 * taps)
			S.fov = fov0 - 1.6 * taps
			label.Text = `1 in {commas(s.value)}`
			punch(label, 1.35, 0.16)
			local base = orb.root
			task.spawn(function()
				local n = taps
				anim(0.22, function(a)
					local w = math.sin(a * math.pi * 3) * (1 - a)
					orb.place(base * CFrame.Angles(0, 0, math.rad(6 + 2.5 * n) * w))
				end)
				orb.place(base)
			end)
			local fxT = 0.18
			if s.up then
				cur = s.id
				local nc = rcolor(cur)
				local tr = tierOf(cur)
				fxT = byTier(T.fx, tr)
				local at = onScreen(orb.core.Position)
				local fx = UPFX[math.clamp(tr, 1, 6)]
				fx(at, nc, fxT)
				label.TextColor3 = nc
				ringS.Color = nc
				orb.outline(nc, 0.6 + 0.08 * (tr - tier0))
				orb.light.Color, orb.light.Brightness = nc, 1.5 + (tr - tier0) * 0.6
				-- the world takes the colour and keeps it
				tintSet(nc, 0.5 + (tr - tier0) * 0.5)
				cloudGlow(nc, 0.25)
				S.beams.color(WHITE:Lerp(nc, 0.7))
				S.beams.width(1 + 0.12 * (tr - tier0))
				spikeBurst(nc, 1.4)
			end
			-- the next tap may come while the effect is still playing (it never blocks), but not before most of it
			lock = t + math.max(T.tapMin, fxT * 0.6)
		end
		step()
	end
	conn:Disconnect()
	prompt:Destroy()
	hold(0.05)
	-- a finish (Shiny / Rainbow) slams in last
	if q.fin then
		local tag = word(FIN_TEXT[q.fin], { Size = UDim2.fromScale(0.42, 0.11), Position = UDim2.fromScale(-0.3, 0.32), Rotation = -8, ZIndex = 35, stroke = 7 })
		if q.fin == "rainbow" then rainbowOn(tag) else tag.TextColor3 = Color3.fromHex("#ffe14d") end
		tween(tag, 0.18, { Position = UDim2.fromScale(0.5, 0.32) }, Enum.EasingStyle.Back)
		snd("luck_slam", 0.7)
		S.shake = 0.7
		hold(0.5)
		tween(tag, 0.16, { Position = UDim2.fromScale(1.4, 0.32) }, Enum.EasingStyle.Quad, Enum.EasingDirection.In)
		hold(0.12)
	end
	return back
end

-- ------------------------------------------------------------------ 6 whistle, silence, burst A, silhouette, burst B
local function hush(on: boolean)
	for _, q in S.ducked do
		if q[1].Parent then tween(q[1], 0.12, { Volume = q[2] * (if on then SU.hush else SU.duck) }) end
	end
end
local function stepSilence(orb)
	if S.loop then S.loop:Stop(); S.loop = nil end
	snd("whistle_swoop", 0.7)
	-- the orb glows white and trembles while the whistle swoops down
	local base = orb.root
	orb.core.Transparency = 0.4
	anim(0.35, function(a)
		orb.fill(WHITE, 0.15 + 0.5 * a)
		orb.place(base * CFrame.new(math.sin(a * 80) * 0.05 * K * a, 0, 0))
	end)
	orb.place(base)
	-- near silence: everything holds still
	hush(true)
	hold(T.silence)
end

local function burstA(orb, color: Color3, tier: number)
	local at = onScreen(orb.core.Position)
	local W, H = vs().X, vs().Y
	local dur = byTier(T.burstA, tier)
	snd("reveal_burst", 1)
	hush(false)
	-- a thin ring snaps out
	local r, st = circle(UDim2.fromOffset(at.X, at.Y), px(0.06), WHITE, px(0.006), 42)
	tween(r, 0.14, { Size = UDim2.fromOffset(px(0.9), px(0.9)) }, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
	tween(st, 0.16, { Transparency = 1 })
	task.delay(0.2, function() r:Destroy() end)
	whiteFx("burst", orb.core.Position, WHITE, K / 3)
	orb.hide()
	S.shake = 1
	-- a pulsing white starburst; its spikes change every frame
	local f = make("Frame", { BackgroundTransparency = 1, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromOffset(at.X, at.Y), Size = UDim2.fromOffset(0, 0), ZIndex = 40 }, S.gui)
	local glow = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Size = UDim2.fromOffset(px(0.3), px(0.3)), BackgroundColor3 = WHITE, BorderSizePixel = 0, ZIndex = 41 }, f)
	make("UICorner", { CornerRadius = UDim.new(0.5, 0) }, glow)
	make("UIGradient", { Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0), NumberSequenceKeypoint.new(0.6, 0.2), NumberSequenceKeypoint.new(1, 1) }) }, glow)
	local spikes = {}
	for i = 1, 16 do
		local s = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Size = UDim2.fromOffset(px(0.02), px(0.3)), Rotation = i / 16 * 360, BackgroundColor3 = WHITE, BorderSizePixel = 0, ZIndex = 40 }, f)
		make("UIGradient", { Transparency = NumberSequence.new(1, 0), Rotation = 90 }, s)
		table.insert(spikes, s)
	end
	anim(dur, function(a)
		local pulse = 1 + 0.18 * math.sin(a * dur * 30)
		for i, s in spikes do
			local len = px(0.25 + math.random() * 0.45) * pulse * (0.6 + 0.4 * a)
			local ang = math.rad(i / 16 * 360 + math.random(-8, 8))
			s.Size = UDim2.fromOffset(px(0.012 + math.random() * 0.02), len)
			s.Rotation = math.deg(ang)
			s.Position = UDim2.fromOffset(math.sin(ang) * len / 2, -math.cos(ang) * len / 2)
		end
		glow.Size = UDim2.fromOffset(px(0.35) * pulse, px(0.35) * pulse)
		S.shake = math.max(S.shake, 0.25)
	end)
	-- streaks, a second shockwave ring, shards past the frame edges; the dais flashes the rarity colour
	f:Destroy()
	local r2, st2 = circle(UDim2.fromOffset(at.X, at.Y), px(0.1), WHITE:Lerp(color, 0.3), px(0.03), 42)
	tween(r2, 0.3, { Size = UDim2.fromOffset(math.max(W, H) * 1.6, math.max(W, H) * 1.6) }, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
	tween(st2, 0.3, { Transparency = 1 })
	task.delay(0.32, function() r2:Destroy() end)
	screenShards(at, WHITE, 26, 0.4)
	starburst(WHITE, at, 2.2, false, 0.3)
	shards(orb.core.Position, WHITE, 18, 1.6)
	flash(0.25, WHITE, 0.8)
	tintSet(color, 5)
	cloudGlow(color, 0.2)
	local sw = part({ Shape = Enum.PartType.Cylinder, Size = V(0.1, 1, 1), Material = Enum.Material.Neon, Color = color, Transparency = 0.1, CFrame = CFrame.new(DAIS + V(0, 0.3, 0)) * CFrame.Angles(0, 0, math.pi / 2) })
	tween(sw, 0.5, { Size = V(0.1, 9 * K, 9 * K), Transparency = 1 })
	task.delay(0.55, function() sw:Destroy() end)
	hold(0.12)
end

-- ------------------------------------------------------------------ the reveal model
local function heroModel(q, isSkill: boolean, at: CFrame): Model
	if not isSkill then
		local m = RacketBuild.build(q.id)
		for _, p in m:GetDescendants() do if p:IsA("BasePart") then p.Anchored = true end end
		m:ScaleTo(2.3)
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
	local s = Tech.BY_ID[q.id]
	local m = Instance.new("Model")
	local paper = part({ Size = V(3, 4, 0.1) * K / 1.4, Color = Color3.fromHex("#fff4e0") }, m)
	for _, y in { 1, -1 } do
		local r = part({ Shape = Enum.PartType.Cylinder, Size = V(3.5 / 1.4, 0.45, 0.45) * K, Color = GOLD, Material = Enum.Material.Metal }, m)
		r.CFrame = CFrame.new(0, y * 2.05 * K / 1.4, 0)
	end
	paper.CFrame = CFrame.new()
	m.PrimaryPart = paper
	for _, face in { Enum.NormalId.Front, Enum.NormalId.Back } do
		local sg = make("SurfaceGui", { Face = face, LightInfluence = 0, PixelsPerStud = 40, SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud }, paper)
		word(s.name, { Size = UDim2.fromScale(0.9, 0.3), TextColor3 = if s.color then Color3.fromHex(s.color) else rcolor(s.rarity), stroke = 5 }, sg)
	end
	make("PointLight", { Color = rcolor(s.rarity), Range = 14, Brightness = 2 }, paper)
	m:PivotTo(at)
	m.Parent = S.world
	return m
end

local function confetti()
	local cols = { "#ff4d6d", "#ffd23f", "#4dff88", "#4dc3ff", "#c77dff", "#ffffff" }
	local u = px(0.01)
	for _ = 1, 55 do
		local f = make("Frame", { Size = UDim2.fromOffset(u * (1 + math.random()), u * (2 + math.random() * 1.5)), BackgroundColor3 = Color3.fromHex(cols[math.random(#cols)]), BorderSizePixel = 0,
			Position = UDim2.fromScale(math.random(), -0.05 - math.random() * 0.3), Rotation = math.random(0, 360), ZIndex = 26 }, S.gui)
		local t = 2 + math.random() * 1.5
		tween(f, t, { Position = UDim2.fromScale(f.Position.X.Scale + (math.random() - 0.5) * 0.2, 1.1), Rotation = f.Rotation + math.random(-400, 400) }, Enum.EasingStyle.Linear)
		task.delay(t, function() f:Destroy() end)
	end
end

local function clearGui(keep: { Instance }?)
	for _, o in S.gui:GetChildren() do
		if o ~= S.barTop and o ~= S.barBot and not (keep and table.find(keep, o)) then o:Destroy() end
	end
	S.head, S.luckLabel = nil, nil
end

-- the racket over the dais: black silhouette backlit in the rarity colour, then burst B, then the full-colour reveal
local function stepRevealModel(q, isSkill: boolean, color: Color3, tier: number)
	local heroAt = CFrame.new(DAIS + V(0, (if isSkill then 2.4 else 1.25) * K, 0))
	local hero = heroModel(q, isSkill, heroAt)
	local cf, sz = hero:GetBoundingBox()
	local mid = cf.Position
	local h = sz.Y
	local fov = 50
	-- racket big and centred: ~55% of the height, a little above the middle (text sits under it)
	local dist = h / (0.55 * 2 * math.tan(math.rad(effFov(fov) / 2)))
	local look = mid - V(0, h * 0.18, 0)
	local camFrom = V(mid.X, mid.Y - h * 0.05, mid.Z + dist)
	S.fov = fov
	S.cam = CFrame.lookAt(camFrom, look)
	setDOF(true, dist)
	-- backlight: beams + a soft disc in the rarity colour
	local beams = newBeams(12, 8 * K, color, 0.35, 3.6)
	beams.look(0.3)
	local gp = part({ Size = V(1, 1, 1), Transparency = 1, CFrame = CFrame.new(mid - V(0, 0, 2 * K)) })
	local gb = make("BillboardGui", { Size = UDim2.fromScale(h * 1.7, h * 1.7), LightInfluence = 0 }, gp)
	for i = 1, 5 do
		local f = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromScale(i / 5, i / 5), BackgroundColor3 = WHITE:Lerp(color, 0.3 + i * 0.12), BackgroundTransparency = 0.5 + i * 0.08, BorderSizePixel = 0 }, gb)
		make("UICorner", { CornerRadius = UDim.new(0.5, 0) }, f)
	end
	S.reveal = { beams = beams, hero = hero, heroAt = heroAt, t0 = now(), camFrom = camFrom, look = look, mid = mid }
	-- b) silhouette: a pure black shape with a glowing rim in the rarity colour
	local hl = make("Highlight", { FillColor = BLACK, FillTransparency = 0, OutlineColor = color, OutlineTransparency = 0, DepthMode = Enum.HighlightDepthMode.Occluded }, hero)
	hold(byTier(T.ghost, tier))
	-- c) burst B in the rarity colour: shards everywhere, a spinning ring, the racket in full colour
	hl:Destroy()
	local at = onScreen(mid)
	snd("fanfare", 0.85)
	flash(0.3, color, 0.6)
	if not whiteFx("burst", mid, color, K / 3) then starburst(color, at, 1.5) end
	screenShards(at, color, 30, 0.5)
	shards(mid, color, 22, 1.4)
	local ringM = Instance.new("Model")
	ringM.Parent = S.world
	local segs = {}
	for _ = 1, 32 do table.insert(segs, part({ Material = Enum.Material.Neon, Color = color, Size = V(0.25, 0.25, 1) }, ringM)) end
	task.spawn(function()
		anim(0.7, function(a)
			local rr = (0.6 + 1.6 * ease(a)) * h
			local cfr = CFrame.lookAt(mid, camFrom) * CFrame.Angles(0, 0, a * 4)
			for i, s in segs do
				local a0, a1 = (i - 1) / #segs * math.pi * 2, i / #segs * math.pi * 2
				local p0, p1 = (cfr * CFrame.new(math.cos(a0) * rr, math.sin(a0) * rr, 0)).Position, (cfr * CFrame.new(math.cos(a1) * rr, math.sin(a1) * rr, 0)).Position
				s.Size = V(0.3, 0.3, (p1 - p0).Magnitude + 0.1)
				s.CFrame = CFrame.lookAt((p0 + p1) / 2, p1)
				s.Transparency = a
			end
		end)
		ringM:Destroy()
	end)
	S.shake = 0.8
	if tier >= 3 then confetti() end
	beams.look(0.4)
	return gp
end

-- the result: name typed in, then rarity, then 1 in N, then NEW!, ~0.3 s apart; then SUMMON AGAIN / BACK
local function lines(q, isSkill: boolean, color: Color3)
	local bh = barH()
	local name = if isSkill then Tech.BY_ID[q.id].name else Rackets.BY_ID[q.id].name
	local y0 = 0.7 - bh * 0.6
	local nm = word("", { Size = UDim2.fromScale(0.72, 0.1), Position = UDim2.fromScale(0.5, y0), TextColor3 = color, ZIndex = 30, stroke = 6 })
	if q.fin == "rainbow" then nm.TextColor3 = WHITE; rainbowOn(nm) end
	for i = 2, #name + 1, 2 do
		nm.Text = string.sub(name, 1, i)
		snd("letter_tick", 0.4)
		task.wait(T.letter)
	end
	nm.Text = name
	punch(nm, 1.15, 0.15)
	task.wait(T.line)
	local rar = word(string.upper(Rackets.RARITY[q.rarity].name) .. (if q.pity then "  ·  GUARANTEED" else ""), { Size = UDim2.fromScale(0.5, 0.05), Position = UDim2.fromScale(0.5, y0 + 0.08), TextColor3 = color, ZIndex = 30, stroke = 3 })
	if q.fin == "rainbow" then rar.TextColor3 = WHITE; rainbowOn(rar) end
	punch(rar, 1.15, 0.15)
	snd("line_pop", 0.6)
	task.wait(T.line)
	local odds = word(`1 in {commas(q.oneIn or 1)}{if q.fin then "  ·  " .. FIN_TEXT[q.fin] else ""}`, { Size = UDim2.fromScale(0.4, 0.045), Position = UDim2.fromScale(0.5, y0 + 0.135), ZIndex = 30, stroke = 3 })
	punch(odds, 1.15, 0.15)
	snd("line_pop", 0.6)
	task.wait(T.line)
	step()
	local W = vs().X
	local tw = nm.TextBounds.X
	local tagW = math.max(W * 0.1, px(0.1))
	local tx = math.min(W / 2 + tw / 2 - tagW * 0.7, W - tagW - px(0.02))
	local tag = word(if q.new then "NEW!" else `+{q.yen}`, { AnchorPoint = Vector2.new(0, 0.5), Size = UDim2.fromOffset(tagW, px(0.05)), Position = UDim2.new(0, tx, y0 - 0.065, 0), Rotation = -8,
		TextColor3 = if q.new then Color3.fromHex("#4dff88") else Color3.fromRGB(220, 220, 230), ZIndex = 31, stroke = 3, TextXAlignment = Enum.TextXAlignment.Left })
	punch(tag, 1.8, 0.2)
	snd("line_pop", 0.6)
end

-- SUMMON AGAIN / BACK. One press of Enter / Space / gamepad A = BACK; a press made while the buttons are still locking in is kept.
-- Returns "again" or "back".
local function choose(canAgain: boolean, lockFor: number): string
	local bh = barH()
	local box = make("Frame", { BackgroundTransparency = 1, AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.fromScale(0.5, 0.97 - bh), Size = UDim2.fromScale(if upright() then 0.92 else 0.56, 0.1), ZIndex = 60 }, S.gui)
	make("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, HorizontalAlignment = Enum.HorizontalAlignment.Center, Padding = UDim.new(0.04, 0), SortOrder = Enum.SortOrder.LayoutOrder }, box)
	local picked
	local function btn(txt, col, order, on)
		local b = make("TextButton", { Text = txt, FontFace = HEAVY, TextScaled = true, TextColor3 = WHITE, BackgroundColor3 = col, Size = UDim2.fromScale(0.48, 1), LayoutOrder = order, AutoButtonColor = true, ZIndex = 61 }, box)
		make("UICorner", { CornerRadius = UDim.new(0.25, 0) }, b)
		make("UIStroke", { Color = INK, Thickness = px(0.005), ApplyStrokeMode = Enum.ApplyStrokeMode.Border }, b)
		make("UIPadding", { PaddingTop = UDim.new(0.18, 0), PaddingBottom = UDim.new(0.18, 0), PaddingLeft = UDim.new(0.06, 0), PaddingRight = UDim.new(0.06, 0) }, b)
		make("UIStroke", { Color = INK, Thickness = px(0.004), ApplyStrokeMode = Enum.ApplyStrokeMode.Contextual }, b)
		b.Activated:Connect(function() if not picked and now() >= S.chooseAt then picked = on end end)
		return b
	end
	if canAgain then btn("SUMMON AGAIN", Color3.fromHex("#f5a623"), 1, "again") end
	btn("BACK", Color3.fromHex("#3a2f55"), 2, "back")
	local sc = make("UIScale", { Scale = 0 }, box)
	tween(sc, 0.22, { Scale = 1 }, Enum.EasingStyle.Back)
	snd("line_pop", 0.6)
	S.chooseAt = now() + lockFor
	local buffered = false
	local c = UIS.InputBegan:Connect(function(i)
		if i.KeyCode == Enum.KeyCode.Return or i.KeyCode == Enum.KeyCode.KeypadEnter or i.KeyCode == Enum.KeyCode.Space or i.KeyCode == Enum.KeyCode.ButtonA or i.KeyCode == Enum.KeyCode.ButtonB then
			buffered = true
		elseif (i.KeyCode == Enum.KeyCode.ButtonY or i.KeyCode == Enum.KeyCode.R) and canAgain then
			picked = picked or "again"
		end
	end)
	local dev = if RunService:IsStudio() then me:GetAttribute("DevChoice") else nil
	while not picked do
		if buffered and now() >= S.chooseAt then picked = "back" end
		if dev and (dev == "again" or dev == "back") and now() >= S.chooseAt + 0.6 then picked = if dev == "again" and canAgain then "again" else "back" end
		step()
	end
	c:Disconnect()
	snd("continue_click", 0.7)
	return picked
end

-- ------------------------------------------------------------------ x10: a row of orbs on the dais crack one after another, rarest last
local function stepTen(list, isSkill: boolean, best: number)
	local order = {}
	for i in list do if i ~= best then table.insert(order, i) end end
	table.sort(order, function(a, b) return tierOf(list[a].rarity) < tierOf(list[b].rarity) end)
	local orbs = {}
	local gap = 0.78 * K
	S.cam, S.fov = CFrame.lookAt(DAIS + V(0, 2.4 * K, 6.4 * K), DAIS + V(0, 0.4 * K, 0)), 55
	for slot, i in order do
		local x = (slot - 5) * gap
		local at = CFrame.new(DAIS + V(x, 0, 0.6 * K))
		local o = newOrb(at * CFrame.new(0, 6 * K, 0), 0.55, isSkill)
		orbs[i] = o
		task.spawn(function() anim(0.18, function(a) o.place(at * CFrame.new(0, 6 * K * (1 - a * a), 0)) end); o.place(at) end)
		if slot % 3 == 1 then snd("orb_land", 0.4) end
		hold(T.tenDrop)
	end
	hold(0.2)
	for slot, i in order do
		local o, q = orbs[i], list[i]
		local c = rcolor(q.rarity)
		o.outline(c, 1)
		snd(oneOf("odds", math.ceil(slot / 3), 4), 0.45)
		local base = o.root
		anim(T.tenCrack * 0.5, function(a) o.place(base * CFrame.Angles(0, 0, math.rad(12) * math.sin(a * math.pi * 4))) end)
		o.place(base)
		o.lift, o.tip = 0.35 * K * 0.55, math.rad(30)
		o.core.Color, o.core.Transparency = c, 0.2
		o.place()
		shards(o.core.Position, c, 6, 0.6)
		local ring = part({ Shape = Enum.PartType.Cylinder, Material = Enum.Material.Neon, Color = c, Size = V(0.06, 0.7 * K, 0.7 * K), CFrame = base * CFrame.new(0, 0.05, 0) * CFrame.Angles(0, 0, math.pi / 2) }, o.bottom)
		make("PointLight", { Color = c, Range = 6, Brightness = 2, Shadows = false }, ring)
		hold(T.tenCrack * 0.5)
	end
	hold(0.2)
	for _, o in orbs do o.destroy() end
end

local function grid(list, isSkill: boolean)
	clearGui()
	local v = vs()
	local box = make("Frame", { BackgroundTransparency = 1, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.44), Size = UDim2.fromScale(0.92, 0.6), ZIndex = 30 }, S.gui)
	make("UIAspectRatioConstraint", { AspectRatio = 5 * 0.78 / 2 }, box)
	make("UIGridLayout", { CellSize = UDim2.fromScale(0.19, 0.48), CellPadding = UDim2.fromScale(0.0125, 0.04), HorizontalAlignment = Enum.HorizontalAlignment.Center, SortOrder = Enum.SortOrder.LayoutOrder }, box)
	for i, q in list do
		local c = rcolor(q.rarity)
		local card = make("Frame", { BackgroundColor3 = Color3.fromRGB(34, 26, 52), LayoutOrder = i, ZIndex = 31 }, box)
		make("UICorner", { CornerRadius = UDim.new(0.08, 0) }, card)
		local st = make("UIStroke", { Color = c, Thickness = math.max(3, v.Y * 0.006) }, card)
		if q.fin == "rainbow" then st.Color = WHITE; rainbowOn(st) end
		make("UIGradient", { Color = ColorSequence.new(c:Lerp(BLACK, 0.35), Color3.fromRGB(26, 18, 40)), Rotation = 90 }, card)
		local name = if isSkill then Tech.BY_ID[q.id].name else Rackets.BY_ID[q.id].name
		word(Rackets.RARITY[q.rarity].name, { Size = UDim2.fromScale(0.9, 0.14), Position = UDim2.fromScale(0.5, 0.14), TextColor3 = c, ZIndex = 32, stroke = 2 }, card)
		word(name, { Size = UDim2.fromScale(0.9, 0.3), Position = UDim2.fromScale(0.5, 0.42), ZIndex = 32, stroke = 2 }, card)
		word(`1 in {commas(q.oneIn or 1)}`, { Size = UDim2.fromScale(0.8, 0.11), Position = UDim2.fromScale(0.5, 0.66), TextColor3 = Color3.fromRGB(230, 230, 240), ZIndex = 32, stroke = 2 }, card)
		word(if q.fin then FIN_TEXT[q.fin] elseif q.new then "NEW!" else `+{q.yen}`, { Size = UDim2.fromScale(0.8, 0.13), Position = UDim2.fromScale(0.5, 0.84), TextColor3 = if q.fin == "shiny" then Color3.fromHex("#ffe14d") elseif q.new then Color3.fromHex("#4dff88") else Color3.fromRGB(200, 200, 210), ZIndex = 32, stroke = 2 }, card)
		local sc = make("UIScale", { Scale = 0 }, card)
		task.delay(0.04 * i, function() tween(sc, 0.2, { Scale = 1 }, Enum.EasingStyle.Back); if i % 2 == 1 then snd("letter_tick", 0.4) end end)
	end
	hold(0.45)
end

-- ------------------------------------------------------------------ setup / teardown
local CORE = { Enum.CoreGuiType.PlayerList, Enum.CoreGuiType.Chat, Enum.CoreGuiType.Backpack, Enum.CoreGuiType.EmotesMenu, Enum.CoreGuiType.Health }
-- a white sheet that survives between two summons (SUMMON AGAIN) and the exit to the lobby, so no frame is ever black
local whiteGui
local function whiteSheet(): Frame
	if not whiteGui or not whiteGui.Parent then
		whiteGui = make("ScreenGui", { Name = "SummonWhite", IgnoreGuiInset = true, DisplayOrder = 70, ResetOnSpawn = false, ScreenInsets = Enum.ScreenInsets.None }, me:WaitForChild("PlayerGui"))
		make("Frame", { Name = "Sheet", Size = UDim2.fromScale(1, 1), BackgroundColor3 = WHITE, BackgroundTransparency = 1, BorderSizePixel = 0 }, whiteGui)
	end
	return whiteGui.Sheet
end
local function whiteIn(t: number)
	local f = whiteSheet()
	tween(f, t, { BackgroundTransparency = 0 })
	task.wait(t)
end
local function whiteOut(t: number)
	if not whiteGui or not whiteGui.Parent then return end
	tween(whiteGui.Sheet, t, { BackgroundTransparency = 1 })
end

local function begin()
	S = { shake = 0, cam = workspace.CurrentCamera.CFrame, fov = 70, rainbows = {}, hidden = {}, core = {}, ducked = {}, ghost = {} }
	local pg = me:WaitForChild("PlayerGui")
	for _, g in pg:GetChildren() do
		if g:IsA("ScreenGui") and g.Enabled and g.Name ~= "SummonWhite" then g.Enabled = false; table.insert(S.hidden, g) end
	end
	-- other scripts (the Menu opening its summon page) may switch a menu back on mid-cutscene: keep them off until finish()
	S.keepOff = {}
	for _, g in S.hidden do
		table.insert(S.keepOff, g:GetPropertyChangedSignal("Enabled"):Connect(function() if g.Enabled and S and not S.released then g.Enabled = false end end))
	end
	for _, k in CORE do S.core[k] = StarterGui:GetCoreGuiEnabled(k); pcall(function() StarterGui:SetCoreGuiEnabled(k, false) end) end
	-- lobby audio ducks to 30% (README); the summon's own players are named Cine_*
	for _, root in { workspace, SoundService } do
		for _, a in root:GetDescendants() do
			if (a:IsA("AudioPlayer") or (a:IsA("Sound") and a.Playing)) and not string.find(a.Name, "^Cine_") then
				table.insert(S.ducked, { a, a.Volume })
				tween(a, 0.3, { Volume = a.Volume * SU.duck })
			end
		end
	end
	S.world = Instance.new("Folder")
	S.world.Name = "SummonCine"
	S.world.Parent = workspace
	buildSet().folder.Parent = workspace
	tintSet(WHITE, 0)
	cloudGlow(nil, 0)
	S.grade = make("ColorCorrectionEffect", { Name = "SummonGrade" }, Lighting)
	S.gui = make("ScreenGui", { Name = "SummonCine", IgnoreGuiInset = true, DisplayOrder = 60, ResetOnSpawn = false, ScreenInsets = Enum.ScreenInsets.None }, pg)
	S.barTop = make("Frame", { Size = UDim2.fromScale(1, barH()), BackgroundColor3 = BLACK, BorderSizePixel = 0, ZIndex = 60 }, S.gui)
	S.barBot = make("Frame", { AnchorPoint = Vector2.new(0, 1), Position = UDim2.fromScale(0, 1), Size = UDim2.fromScale(1, barH()), BackgroundColor3 = BLACK, BorderSizePixel = 0, ZIndex = 60 }, S.gui)
	local cam = workspace.CurrentCamera
	S.oldType, S.oldFov = cam.CameraType, cam.FieldOfView
	RunService:BindToRenderStep("SummonCine", 2001, function(dt)
		local cam2 = workspace.CurrentCamera
		cam2.CameraType = Enum.CameraType.Scriptable
		S.shake = math.max(0, S.shake - dt * 2.5)
		local k = S.shake * S.shake
		cam2.CFrame = S.cam * CFrame.Angles(math.noise(now() * 13, 1) * 0.03 * k, math.noise(now() * 13, 2) * 0.03 * k, math.noise(now() * 13, 3) * 0.05 * k)
		cam2.FieldOfView = effFov(S.fov)
		for _, g in S.rainbows do if g.Parent then g.Rotation = (g.Rotation + dt * 120) % 360 end end
		if S.rainbowParts then
			for i, p in S.rainbowParts do p.Color = Color3.fromHSV((now() * 0.35 + i * 0.07) % 1, 0.75, 1) end
		end
		local R = S.reveal
		if R then
			-- never still: the racket spins slowly and bobs, the camera creeps in
			local t = now() - R.t0
			R.hero:PivotTo(R.heroAt * CFrame.new(0, 0.18 * math.sin(t * 2.2), 0) * CFrame.Angles(0, t * 1.1, 0))
			R.beams.place(CFrame.lookAt(R.mid - (R.camFrom - R.mid).Unit * 2.5 * K, R.camFrom) * CFrame.Angles(0, math.pi, 0), dt)
			if S.fin == "rainbow" then R.beams.color(Color3.fromHSV((t * 0.3) % 1, 0.7, 1)) end
			S.cam = CFrame.lookAt(R.camFrom:Lerp(R.look, math.min(0.1, t * 0.025)), R.look)
		end
		if S.beams and S.orb then
			local c = S.orb.core.Position
			S.beams.place(CFrame.lookAt(c - (S.cam.Position - c).Unit * 2 * K, S.cam.Position) * CFrame.Angles(0, math.pi, 0), dt)
		end
	end)
	whiteOut(0.25) -- coming from a white sheet (SUMMON AGAIN), clear it under the new shot
end
local function hideReal(on: boolean)
	local ch = me.Character
	if on then
		if not ch then return end
		for _, p in ch:GetDescendants() do
			if p:IsA("BasePart") or p:IsA("Decal") then table.insert(S.ghost, { p, p.LocalTransparencyModifier }); p.LocalTransparencyModifier = 1 end
		end
	else
		for _, q in S.ghost do if q[1].Parent then q[1].LocalTransparencyModifier = q[2] end end
		S.ghost = {}
	end
end
-- clean up behind a white sheet; back = show the player's own avatar with the new racket in hand (FIX_PHASE_A2 item 7)
local function finish(mode: string?)
	whiteIn(0.12)
	S.released = true
	for _, c in S.keepOff or {} do c:Disconnect() end
	if S.loop then S.loop:Stop(); S.loop = nil end
	for _, o in S.gui:GetChildren() do o:Destroy() end
	if S.onBack and mode ~= "again" then pcall(S.onBack) end
	RunService:UnbindFromRenderStep("SummonCine")
	if S.puppet then S.puppet.destroy() end
	hideReal(false)
	S.world:Destroy()
	if SET then SET.folder.Parent = nil; cloudGlow(nil, 0) end
	setDOF(false)
	if S.grade then S.grade:Destroy() end
	for k, on in S.core do pcall(function() StarterGui:SetCoreGuiEnabled(k, on) end) end
	for _, q in S.ducked do if q[1].Parent then tween(q[1], 0.6, { Volume = q[2] }) end end
	local cam = workspace.CurrentCamera
	if mode == "again" then
		-- the next summon starts under the white sheet; the menus stay hidden until it is over
		cam.CameraType, cam.FieldOfView = S.oldType or Enum.CameraType.Custom, S.oldFov or 70
		for _, g in S.hidden do if g.Parent then g.Enabled = true end end
		S.gui:Destroy()
		return
	end
	local ch = me.Character
	local rk = ch and ch:FindFirstChild("RR_Racket")
	if mode == "back" and ch and S.showOff then
		-- wait (briefly) for the server to put the new racket in the hand
		local t0 = now()
		while now() - t0 < 1.2 do
			rk = ch:FindFirstChild("RR_Racket")
			if rk and rk ~= S.oldRk then break end -- the server made the new one
			task.wait()
		end
	end
	local hrp = ch and ch:FindFirstChild("HumanoidRootPart")
	if mode == "back" and hrp and rk and S.showOff then
		-- a short glint shot on the avatar holding the new racket, then the normal camera
		cam.CameraType = Enum.CameraType.Scriptable
		local look = hrp.CFrame
		local focus = (rk:GetPivot().Position + hrp.Position) / 2
		local from = focus + look.LookVector * 7 + look.RightVector * 2.5 + V(0, 0.8, 0)
		cam.CFrame = CFrame.lookAt(from, focus)
		cam.FieldOfView = 50
		whiteOut(0.3)
		local sp = rk:FindFirstChildWhichIsA("BasePart", true)
		if sp then
			local e = make("ParticleEmitter", { Texture = "rbxasset://textures/particles/sparkles_main.dds", LightEmission = 1, Rate = 0, Lifetime = NumberRange.new(0.4, 0.8), Speed = NumberRange.new(2, 5),
				SpreadAngle = Vector2.new(180, 180), Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.6), NumberSequenceKeypoint.new(1, 0) }), Color = ColorSequence.new(WHITE) }, sp)
			e:Emit(24)
			task.delay(1.2, function() e:Destroy() end)
		end
		snd("line_pop", 0.5)
		local c0 = cam.CFrame
		local t0 = now()
		while now() - t0 < 1.1 do
			cam.CFrame = c0 * CFrame.new(0, 0, -1.2 * smooth((now() - t0) / 1.1))
			step()
		end
		for _, g in S.hidden do if g.Parent then g.Enabled = true end end
	else
		for _, g in S.hidden do if g.Parent then g.Enabled = true end end
		whiteOut(0.3)
	end
	cam.CameraType, cam.FieldOfView = S.oldType or Enum.CameraType.Custom, S.oldFov or 70
	S.gui:Destroy()
end

-- ------------------------------------------------------------------ entry point
-- opts = {
--   kind = "spin" | "lucky" | "daily" | "scroll", n = 1 | 10,
--   toss = function() -> tells the server the toss started (it grades the press on its own clock),
--   request = function() -> server reply of "summon" / "scroll" ({ rackets | skills, luck = { faces, total, perfect, L, hit }, kind }) or nil,
--   ask = function(name, ...), onBack = function()?, canAgain = function() -> boolean }
-- Returns "again" when the player pressed SUMMON AGAIN (the caller starts the next summon at once), else nil.
M.timing = {} -- Studio: seconds from the tap to each step
function M.play(opts)
	if M.running then return nil end
	M.running = true
	local isSkill = opts.kind == "scroll"
	local choice
	local ok, err = pcall(function()
		findPortal()
		begin()
		S.onBack = opts.onBack
		local char = me.Character
		local base = CFrame.lookAt(COURT, COURT + V(0, 0, 1))
		local P = char and SmashPuppet.new(char, S.world)
		if not P then error("no character to smash with") end
		S.puppet = P
		hideReal(true)
		-- where the racket meets the birdie: the racket head at the contact pose
		P.pose(base, SmashPuppet.HIT_T)
		local hp
		local rk = P.model:FindFirstChild("RR_Racket")
		if rk then
			local sum, n = V(), 0
			for _, p in rk:GetDescendants() do if p:IsA("BasePart") and p.Name == "Rim" then sum += p.Position; n += 1 end end
			if n > 0 then hp = sum / n end
		end
		hp = hp or ((P.part("RightHand") or P.root).Position + V(0, 2.5, 0))
		P.pose(base, 0)
		stepToss(P, base, hp, function() if opts.toss then pcall(opts.toss) end end)
		local t0 = now()
		local res, done = nil, false
		task.spawn(function()
			local okR, r = pcall(opts.request)
			res, done = okR and r or nil, true
		end)
		local function colorOf()
			if res and (res.rackets or res.skills) then
				local best, bt = WHITE, -1
				for _, q in (res.rackets or res.skills) do
					local o = if isSkill then Tech.BY_ID[q.id] else Rackets.BY_ID[q.id]
					if o and tierOf(o.rarity) > bt then bt, best = tierOf(o.rarity), rcolor(o.rarity) end
				end
				return best
			end
			return GOLD
		end
		local function gradeOf(): string?
			if done then return if res and res.luck and res.luck.hit then res.luck.hit else "good" end
			return nil
		end
		stepSmash(P, base, hp, colorOf, gradeOf)
		local w0 = now()
		while not done and now() - w0 < 10 do step() end
		if not res or not (res.rackets or res.skills) then
			local msg = if res and res.error then tostring(res.error) elseif not done then "The server is slow. If a pull went through, it is saved: check Loadout." else "That pull didn't go through. Nothing was spent."
			word(msg, { Size = UDim2.fromScale(0.8, 0.05), Position = UDim2.fromScale(0.5, 0.5), ZIndex = 40, stroke = 3, TextColor3 = Color3.fromHex("#ff8070") })
			hold(2.2)
			return
		end
		M.timing = { smash = now() - t0 }
		local list = {}
		for _, q in (res.rackets or res.skills) do
			local o = if isSkill then Tech.BY_ID[q.id] else Rackets.BY_ID[q.id]
			local row = table.clone(q)
			row.rarity = o.rarity
			table.insert(list, row)
		end
		if #list == 0 then return end
		local kind = if isSkill then "scroll" else ({ spin = "weight", lucky = "lucky", daily = "daily" })[res.kind] or "weight"
		local luck = res.luck or { faces = { 2, 2 }, total = 4, L = 4 }
		luck.L = luck.L or luck.total
		local best = 1
		for i, q in list do if tierOf(q.rarity) > tierOf(list[best].rarity) or (tierOf(q.rarity) == tierOf(list[best].rarity) and Luck.finRank(q.fin) > Luck.finRank(list[best].fin)) then best = i end end
		local hero = list[best]
		local tier = tierOf(hero.rarity)
		local special = not isSkill and (hero.id == "horizon" or hero.id == "cupidium")
		local color = rcolor(hero.rarity)
		S.fin = hero.fin
		if not isSkill then S.showOff = hero.id end
		stepDice(luck)
		M.timing.dice = now() - t0
		if special then
			S.gui.Enabled = false
			Convene.play(hero.id)
			S.gui.Enabled = true
		else
			local gates = {}
			for _, b in Luck.BASE[kind] do if b.tier <= tier then table.insert(gates, b.id) end end
			if #gates == 0 then gates = { hero.rarity } end
			if #list > 1 then S.streaks = newStreaks(list, best) end
			stepFlight(hero.rarity, gates, S.streaks)
			M.timing.flight = now() - t0
			if #list > 1 then stepLand(DAIS + V(0, 0.2, 0)); stepTen(list, isSkill, best) end
			-- the orb, close: ~1/3 of the screen height
			local orb = newOrb(CFrame.new(DAIS), 1.6, isSkill)
			S.orb = orb
			S.beams = newBeams(12, 11 * K, Color3.fromRGB(255, 244, 214))
			local oh = ORB_H * K * 1.6
			local fov = 50
			local dist = oh / (0.34 * 2 * math.tan(math.rad(effFov(fov) / 2)))
			local mid = DAIS + V(0, oh * 0.5, 0)
			S.cam, S.fov = CFrame.lookAt(mid + V(0, oh * 0.35, dist), mid + V(0, oh * 0.25, 0)), fov
			setDOF(true, dist)
			flash(0.2, WHITE, 0.8)
			if #list == 1 then stepLand(DAIS + V(0, 0.2, 0)) end
			M.timing.orb = now() - t0
			local back = stepOrb(orb, hero, kind, luck.L)
			M.timing.taps = now() - t0
			stepSilence(orb)
			burstA(orb, color, tier)
			back:Destroy()
			if S.oneLabel then S.oneLabel:Destroy(); S.oneLabel = nil end
			orb.destroy()
			S.beams.destroy()
			S.orb, S.beams = nil, nil
		end
		if S.puppet then S.puppet.destroy(); S.puppet = nil end
		clearGui()
		M.timing.burst = now() - t0
		local gp = stepRevealModel(hero, isSkill, color, tier)
		lines(hero, isSkill, color)
		M.timing.lines = now() - t0
		local canAgain = opts.canAgain == nil or opts.canAgain()
		if #list > 1 then
			-- x10: the grid follows on its own, so one press (BACK) ends the whole result
			hold(0.9)
			if S.reveal then S.reveal.beams.destroy(); S.reveal.hero:Destroy(); S.reveal = nil end
			gp:Destroy()
			S.rainbowParts = nil
			grid(list, isSkill)
			M.timing.buttons = now() - t0
			choice = choose(canAgain, 0.25)
		else
			local wait = byTier(T.buttons, tier) - (now() - t0 - M.timing.burst)
			if wait > 0 then hold(wait) end
			M.timing.buttons = now() - t0
			choice = choose(canAgain, 0.15)
		end
		S.pulled = true
		if RunService:IsStudio() then
			local parts = {}
			for k, v in M.timing do table.insert(parts, string.format("%s=%.2f", k, v)) end
			table.sort(parts)
			me:SetAttribute("CineTiming", table.concat(parts, " "))
		end
	end)
	if not ok then warn("[SummonCine]", err) end
	local pulled = S and S.pulled
	if pulled and opts.ask and not isSkill and choice ~= "again" then
		local ch = me.Character
		S.oldRk = ch and ch:FindFirstChild("RR_Racket")
		task.spawn(pcall, opts.ask, "showOff")
	end
	local okF, errF = pcall(finish, if choice == "again" then "again" elseif pulled then "back" else nil)
	if not okF then
		warn("[SummonCine] finish", errF)
		pcall(function()
			local cam = workspace.CurrentCamera
			cam.CameraType = Enum.CameraType.Custom
			for _, g in me.PlayerGui:GetChildren() do if g:IsA("ScreenGui") and g.Name ~= "SummonCine" then g.Enabled = true end end
			whiteOut(0.2)
		end)
	end
	M.running = false
	return if choice == "again" and pulled then "again" else nil
end
-- the caller could not start the next summon (no tickets): clear the white sheet
function M.cancelAgain()
	whiteOut(0.25)
end

return M
