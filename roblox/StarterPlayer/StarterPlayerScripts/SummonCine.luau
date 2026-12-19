--!nonstrict
-- The Smash Summon: one cutscene for every racket summon (Spin, x10, Lucky, Daily) and the Technique Scroll
-- (docs/prompts/PROMPT_SNIPE.md Phase A, reworked by docs/prompts/FIX_PHASE_A.md).
-- 1 Toss: the player's avatar stands on the summon court by the portal; a glowing birdie pops out of the portal, a ring closes on it,
--   the player taps / clicks / presses: GOOD / GREAT / PERFECT (no press in 3 s = GOOD). PERFECT = one extra luck die.
-- 2 Smash (~2.5 s): slow-motion jump smash with the equipped racket (SmashPuppet), side shot -> close-up on black -> contact freeze.
-- 3 Dice: big dice thrown in the middle of the screen, merge into the LUCK banner.
-- 4 Birdie cam: forward and low over the cloud sea through stone-and-gold rarity arches; Legendary+ gets MAX POWER + a warp ring.
-- 5 Landing on the floating dais, the orb rises in beams, "1 in N" climbs with glowing cracks, finish roll, dark moment,
--   then it opens IN PLACE (Common-Rare crack; Epic+ lift, ring closes, burst; Legendary+ clouds light up + the giant word).
-- 6 Reveal on the dais, then back to the lobby (racket in hand). x10: one smash, 10 streaks, a row of orbs, the best gets the full reveal.
-- There is no skip (owner): canSkip(player) returns false until the "Fast Summon" pass exists.
-- Everything random is rolled by the server (Progress A.summon / A.scroll) after the hit; this only shows it. Numbers: Config.SUMMON.
-- Models: LobbyMeshes SummonOrbTop / SummonOrbBottom / SummonDais / SummonArch + the lobby's clouds (models/summon_cine.py,
-- specs in docs/specs/models).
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
local PURPLE = Color3.fromHex("#3b1170")
local HEAVY = Font.new("rbxasset://fonts/families/GothamSSm.json", Enum.FontWeight.Heavy)
local RAINBOW = ColorSequence.new({
	ColorSequenceKeypoint.new(0, Color3.fromHex("#ff4d6d")), ColorSequenceKeypoint.new(0.2, Color3.fromHex("#ff9f3d")), ColorSequenceKeypoint.new(0.4, Color3.fromHex("#ffe14d")),
	ColorSequenceKeypoint.new(0.6, Color3.fromHex("#4dff88")), ColorSequenceKeypoint.new(0.8, Color3.fromHex("#4dc3ff")), ColorSequenceKeypoint.new(1, Color3.fromHex("#c77dff")),
})
local DIE_COL = { [2] = "#4dc3ff", [3] = "#4dff88", [4] = "#ffd23f", [5] = "#ff8a3d", [6] = "#ff4d6d" }
local FIN_TEXT = { shiny = "SHINY!", rainbow = "RAINBOW!" }
local HIT_COL = { good = WHITE, great = Color3.fromHex("#4dc3ff"), perfect = GOLD }

-- Skipping will be the "Fast Summon" Robux pass, built later with the rest of the shop (owner). Until then nobody can skip.
function M.canSkip(_player: Player): boolean
	return false
end

-- ------------------------------------------------------------------ world spots (studs)
-- The shrine portal faces +Z; its swirl part is found at play time. The summon court is the plaza in front of it, facing out over
-- the cloud sea. The dais floats out over the cloud sea in front of the island, so the shrine is far behind it.
local PORTAL = V(0, 22, -28.6)
local function findPortal()
	local arena = workspace:FindFirstChild("Arena")
	local sw = arena and arena:FindFirstChild("PortalSwirl")
	if sw and sw:IsA("BasePart") then PORTAL = sw.Position end
end
local COURT = V(0, 0, -3) -- the smasher's feet
local DAIS = V(0, -12, 240) -- top centre of the dais
local CRUISE = DAIS.Y + 2.2 * K -- flight height over the cloud sea
local GAP = 7 * K -- between arches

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
local function step() RunService.RenderStepped:Wait() end
local function hold(t: number)
	local t0 = now()
	while now() - t0 < t do step() end
end
-- run fn(alpha 0..1) every frame for t seconds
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
	-- the outline fades with the text (a word faded on its own left a black bar behind)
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
local function px(k: number): number return vs().Y * k end -- share of the screen height, in pixels
local function punch(o, from, t)
	local sc = o:FindFirstChildOfClass("UIScale") or make("UIScale", {}, o)
	sc.Scale = from
	tween(sc, t or 0.2, { Scale = 1 }, Enum.EasingStyle.Back)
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
	-- the lobby's own clouds in a loose ring under and behind the dais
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
	-- rarity rim: a ring of glowing segments just above the gold trim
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
local function tintSet(c: Color3, glow: number)
	for _, s in SET.rim do s.Color = c end
	SET.sparkles.Color = ColorSequence.new(c)
	SET.light.Color = WHITE:Lerp(c, 0.6)
	SET.light.Brightness = 1.5 + glow
end
local function cloudGlow(c: Color3?, t: number)
	for _, m in SET.clouds do
		for _, p in m:GetChildren() do
			if p:IsA("BasePart") then tween(p, t, { Color = if c then WHITE:Lerp(c, 0.55) else WHITE }) end
		end
	end
end
function M.preload()
	task.spawn(function()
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

-- ------------------------------------------------------------------ orb: top + bottom halves, glowing core, cracks
local ORB_H, ORB_W, ORB_SPLIT = 1.30, 1.14, 0.52
local function newOrb(at: CFrame, scale: number, isScroll: boolean?)
	local o = { root = at, lift = 0, tip = 0, scale = scale, cracks = {}, spread = 0 }
	if isScroll then
		-- a rolled-up technique scroll: paper roll + gold knobs; the "top" is the roll, the "bottom" the base ribbon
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
	o.core = part({ Shape = Enum.PartType.Ball, Size = V(1, 1, 1) * ORB_W * 0.8 * k, Material = Enum.Material.Neon, Color = WHITE })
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
	function o.dark(a: number)
		for _, hl in { o.hl, o.hl2 } do hl.FillColor, hl.FillTransparency = Color3.fromRGB(16, 8, 28), 1 - 0.85 * a end
	end
	-- a glowing zig-zag crack on the front of the shell (the side facing +Z), from the split up or down
	local function surf(theta: number, y: number): Vector3 -- y in metres from the orb's foot
		local dz = (y - ORB_H / 2) / (ORB_H / 2)
		local rx = ORB_W / 2 * math.sqrt(math.max(0, 1 - dz * dz)) + 0.012
		return V(math.sin(theta) * rx, y, math.cos(theta) * rx) * k
	end
	function o.addCrack(c: Color3)
		local i = #o.cracks + 1
		local up = i % 2 == 1
		local theta = (if up then 1 else -1) * (0.1 + 0.22 * ((i - 1) // 2)) * (if i % 4 < 2 then 1 else -1)
		local y = ORB_SPLIT * ORB_H
		local pts = { surf(theta, y) }
		for s = 1, 4 do
			y += (if up then 1 else -1) * (0.075 + math.random() * 0.03)
			theta += (if s % 2 == 0 then 1 else -1) * (0.09 + math.random() * 0.05)
			table.insert(pts, surf(theta, y))
		end
		local segs = {}
		for s = 1, #pts - 1 do
			local a, b = pts[s], pts[s + 1]
			local p = part({ Material = Enum.Material.Neon, Color = c, Size = V(0.045 * k, 0.045 * k, (b - a).Magnitude + 0.02 * k), Transparency = 0.15 }, if up then o.top else o.bottom)
			p.CFrame = o.root * CFrame.lookAt((a + b) / 2, b)
			table.insert(segs, p)
		end
		table.insert(o.cracks, segs)
	end
	function o.crackLook(c: Color3, t: number, w: number?)
		for _, segs in o.cracks do
			for _, p in segs do p.Color = c; p.Transparency = t; if w then p.Size = V(w * k, w * k, p.Size.Z) end end
		end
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

-- ------------------------------------------------------------------ gui pieces
local function barH(): number
	local v = vs()
	return if v.Y > v.X then 0 else SU.bars -- none on phones held upright
end
local function bars(show: boolean)
	local h = if show then barH() else 0
	tween(S.barTop, T.bars, { Size = UDim2.fromScale(1, h) })
	tween(S.barBot, T.bars, { Size = UDim2.fromScale(1, h) })
end
local function flash(t: number, color: Color3?, alpha: number?)
	local f = make("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = color or WHITE, BackgroundTransparency = 1 - (alpha or 1), BorderSizePixel = 0, ZIndex = 50 }, S.gui)
	tween(f, t, { BackgroundTransparency = 1 })
	task.delay(t, function() f:Destroy() end)
end
-- spikes from a point on screen (impact); ink = black lines (manga impact lines) instead of light
-- White layer VFX: one flipbook ParticleEmitter per white layer (glow, rim, mid, core), tinted, all fired on the same frame.
-- Returns false while the images are not uploaded (Config.SUMMON.vfx ids 0), so the caller keeps its built-in effect.
local WL_LAYERS = { { "glow", 0.35, 1.25 }, { "rim", 0, 1 }, { "mid", 0.1, 0.95 }, { "core", 0, 0.7 } } -- name, white mix, size k
local function whiteFx(name: string, at: Vector3, color: Color3, scale: number?): boolean
	local cfg = C.SUMMON.vfx and C.SUMMON.vfx[name]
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
local function starburst(color: Color3, at: Vector2?, scale: number?, ink: boolean?)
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
	task.delay(0.2, function() for _, s in c:GetChildren() do if s:IsA("Frame") then tween(s, 0.3, { BackgroundTransparency = 1 }) end end end)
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
-- dark edges (the close-up shot)
local function vignette(on: boolean)
	if on and not S.vig then
		S.vig = make("Frame", { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), ZIndex = 5 }, S.gui)
		for _, r in { 0, 90, 180, 270 } do
			local f = make("Frame", { BackgroundColor3 = Color3.new(0, 0, 0), BorderSizePixel = 0, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromScale(1.6, 1.6), Rotation = r, ZIndex = 5 }, S.vig)
			make("UIGradient", { Rotation = 0, Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0), NumberSequenceKeypoint.new(0.22, 0.35), NumberSequenceKeypoint.new(0.38, 1), NumberSequenceKeypoint.new(1, 1) }) }, f)
		end
	elseif not on and S.vig then
		S.vig:Destroy(); S.vig = nil
	end
end
-- A real six-sided die (docs/specs/models/summon_dice.md, fix pass 2): rounded cube + pips built in a ViewportFrame.
-- The rolled multiplier is the face turned to the camera (x3 = three pips). Returns the frame and spin(a, wob):
-- a = 0 tumbling at the throw .. 1 settled on its face; wob = a small extra wobble (radians) for the bounce.
local FACE_N = { [1] = V(0, 0, 1), [6] = V(0, 0, -1), [2] = V(1, 0, 0), [5] = V(-1, 0, 0), [3] = V(0, 1, 0), [4] = V(0, -1, 0) }
local FACE_TO_CAM = { -- rotation that turns that face toward the camera (+Z)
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
		-- face frame: u across, v up, as seen from outside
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
	local face0 = FACE_TO_CAM[math.clamp(face, 1, 6)]
	local final = TILT * face0
	local ax, ay = math.random() * 2 - 1, math.random() * 2 - 1
	local function spin(a: number, wob: number?)
		local left = 1 - a
		local turn = CFrame.Angles(left * math.pi * (4 + ax), left * math.pi * (3 + ay), left * math.pi * 1.5)
		m:PivotTo(turn * final * CFrame.Angles(wob or 0, 0, (wob or 0) * 0.6))
	end
	spin(0)
	-- faces ADD UP to the luck total, so the label says +N
	local n = word("+" .. face, { Size = UDim2.fromScale(0.62, 0.24), AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, size * 0.98), TextColor3 = if gold then GOLD else Color3.fromHex(DIE_COL[face] or "#ffffff"), ZIndex = 24, stroke = size * 0.03 }, d)
	n.Name = "Num"
	return d, spin
end

-- phones held upright: every shot is framed for a wide screen, so the (vertical) field of view opens until about
-- half of the wide frame's width fits
local function effFov(f: number): number
	local v = vs()
	local asp = v.X / math.max(1, v.Y)
	if asp >= 1 then return f end
	return math.min(100, math.deg(2 * math.atan(math.tan(math.rad(f / 2)) * (16 / 9) / asp * 0.55)))
end
local function camCut(cf: CFrame, fov: number?)
	S.cam, S.fov = cf, fov or 70
end
local function setDOF(on: boolean, focus: number?)
	if on then
		if not S.dof then S.dof = make("DepthOfFieldEffect", { Name = "SummonDOF", FarIntensity = 0.55, NearIntensity = 0, InFocusRadius = 18 }, Lighting) end
		S.dof.FocusDistance = focus or 20
	elseif S.dof then
		S.dof:Destroy(); S.dof = nil
	end
end

-- ------------------------------------------------------------------ 1 toss: the ring closes on the birdie, the player hits
-- returns grade ("good" / "great" / "perfect"), auto (true when nobody pressed)
local function stepToss(P, base: CFrame, hp: Vector3)
	local Z = SU.smash
	local sh = newBirdie(WHITE)
	S.birdie = sh
	local q = hp + V(0, 5.5, -1.5) -- where the ring meets it; the rest of the fall happens in the slow-motion jump
	local from = PORTAL + V(0, 0, 1)
	local mid = (from + q) / 2 + V(0, 16, 0)
	local function arc(u)
		local a, b = from:Lerp(mid, u), mid:Lerp(q, u)
		return a:Lerp(b, u)
	end
	-- wide shot from in front: the avatar facing us, the portal behind, the birdie's arc
	camCut(CFrame.lookAt(COURT + V(6, 3.6, 12), COURT + V(0, 7, -4)), 58) -- closer: the player reads on a phone
	local c0 = S.cam
	P.pose(base, 0)
	local title = word("SMASH IT!", { Size = UDim2.fromScale(0.6, 0.11), Position = UDim2.fromScale(0.5, barH() + 0.1), ZIndex = 30, stroke = 6 })
	punch(title, 2, 0.25)
	local hint = word(if UIS.TouchEnabled and not UIS.KeyboardEnabled then "Tap when the ring closes" else "Click, tap or Space when the ring closes",
		{ Size = UDim2.fromScale(0.5, 0.04), Position = UDim2.fromScale(0.5, barH() + 0.18), ZIndex = 30, stroke = 3, TextColor3 = Color3.fromRGB(235, 230, 245) })
	local target = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), BackgroundTransparency = 1, Size = UDim2.fromOffset(px(0.09), px(0.09)), ZIndex = 28, Visible = false }, S.gui)
	make("UICorner", { CornerRadius = UDim.new(0.5, 0) }, target)
	make("UIStroke", { Color = WHITE, Thickness = px(0.006), Transparency = 0.35 }, target)
	local ring = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), BackgroundTransparency = 1, Size = UDim2.fromOffset(px(0.36), px(0.36)), ZIndex = 29, Visible = false }, S.gui)
	make("UICorner", { CornerRadius = UDim.new(0.5, 0) }, ring)
	local rs = make("UIStroke", { Color = WHITE, Thickness = px(0.009) }, ring)
	snd("whoosh", 1.3, 0.6)
	local pressed
	local dev = if RunService:IsStudio() then me:GetAttribute("DevHit") else nil
	local conn = UIS.InputBegan:Connect(function(i)
		local k = i.UserInputType
		if k == Enum.UserInputType.MouseButton1 or k == Enum.UserInputType.Touch or i.KeyCode == Enum.KeyCode.Space or i.KeyCode == Enum.KeyCode.Return
			or i.KeyCode == Enum.KeyCode.ButtonA or i.KeyCode == Enum.KeyCode.ButtonR2 then
			if not pressed then pressed = now() end
		end
	end)
	local t0 = now()
	local tI = Z.toss
	local grade, auto
	while true do
		local t = now() - t0
		if pressed and pressed - t0 < Z.earliest then pressed = nil end
		-- Studio test hook: LocalPlayer attribute DevHit = "perfect" / "great" / "good" presses at that error; "none" never presses
		if dev and not pressed then
			local at = ({ perfect = 0, great = 0.13, good = 0.35 })[dev]
			if at and t >= tI + at then pressed = t0 + tI + at end
		end
		if pressed then
			local e = math.abs((pressed - t0) - tI)
			grade = if e <= Z.perfect then "perfect" elseif e <= Z.great then "great" else "good"
			break
		end
		if t >= Z.auto then grade, auto = "good", true; break end
		-- the birdie: arc out of the portal, then hangs, sinking slowly, until the press
		local u = math.min(1, t / tI)
		local pos = if t <= tI then arc(u * u * (3 - 2 * u) * 0.35 + u * 0.65) else q - V(0, (t - tI) * 0.9, 0)
		local dir = if t <= tI then (arc(math.min(1, u + 0.02)) - arc(u)) else V(0, -1, 0.15)
		sh.spin += 0.1
		sh.place(pos, if dir.Magnitude > 1e-3 then dir.Unit else V(0, -1, 0))
		S.cam = c0 * CFrame.new(0, 0, -2 * math.min(1, t / tI))
		-- breathing ready pose
		P.pose(base, 0, { LeftShoulder = { math.sin(t * 3) * 3, 0, 0 } })
		local sp = workspace.CurrentCamera:WorldToViewportPoint(pos)
		target.Position = UDim2.fromOffset(sp.X, sp.Y)
		ring.Position = target.Position
		local rt = (t - (tI - Z.ring)) / Z.ring -- 0..1 while the ring closes
		target.Visible, ring.Visible = rt > -0.15, rt > 0
		if rt > 0 then
			local sz = px(0.09) * (1 + 3 * math.max(0, 1 - rt))
			ring.Size = UDim2.fromOffset(sz, sz)
			rs.Color = if rt > 0.93 and rt < 1.07 then GOLD else WHITE
		end
		step()
	end
	conn:Disconnect()
	title:Destroy(); hint:Destroy(); target:Destroy(); ring:Destroy()
	-- the result word slams in (it stays over the first smash shot)
	local wtxt = if grade == "perfect" then "PERFECT!" elseif grade == "great" then "GREAT!" else "GOOD"
	local w = word(wtxt, { Size = UDim2.fromScale(0.55, 0.13), Position = UDim2.fromScale(0.5, 0.3), ZIndex = 36, stroke = 7, TextColor3 = HIT_COL[grade], Rotation = -6 })
	if grade == "perfect" then
		make("UIGradient", { Color = ColorSequence.new(Color3.fromHex("#fff6c8"), GOLD), Rotation = 90 }, w)
		S.shake = 1
		flash(0.25, GOLD, 0.45)
		snd("slam", 1.1, 1)
	else
		S.shake = if grade == "great" then 0.45 else 0.2
		snd("bass_hit", if grade == "great" then 1.2 else 1, 0.8)
	end
	punch(w, 2.4, 0.2)
	task.delay(T.word + 0.35, function() if w.Parent then tween(w, 0.2, { TextTransparency = 1 }); task.delay(0.22, function() w:Destroy() end) end end)
	if auto then
		local a = word("AUTO HIT", { Size = UDim2.fromScale(0.25, 0.04), Position = UDim2.fromScale(0.5, 0.39), ZIndex = 36, stroke = 3 })
		task.delay(T.word + 0.35, function() a:Destroy() end)
	end
	S.birdieAt = sh.cork.Position
	return grade, auto
end

-- ------------------------------------------------------------------ 2 the smash: side shot (slow) -> close-up on black (slower) -> contact
local function stepSmash(P, base: CFrame, hp: Vector3, colorOf: () -> Color3)
	local b0 = S.birdieAt
	local sh = S.birdie
	local tA, tB = 0.2, 0.64
	local function birdieAt(pt)
		local k = math.clamp((pt - tA) / (SmashPuppet.HIT_T - tA), 0, 1)
		local p = b0:Lerp(hp, k * k)
		sh.place(p, V(0, -1, 0.2))
	end
	-- a. medium shot from the racket side, slow motion: take-off and rise
	local side = base.RightVector -- the avatar's right = the racket arm
	S.fov = 42
	anim((tB - tA) / T.slowA, function(a)
		local pt = tA + (tB - tA) * a
		P.pose(base, pt)
		birdieAt(pt)
		local r = SmashPuppet.sample(pt)
		S.cam = CFrame.lookAt(COURT + side * 10 + V(0, 2.6 + r[1] * 0.4, 3.5), COURT + V(0, 4.6 + r[1] * 0.7, 0))
	end)
	-- b. close-up from slightly below, background near black, rim light in the rarity colour
	local col = colorOf()
	local chest = (P.cf and P.cf[P.part("UpperTorso") or P.part("Torso")] or base).Position
	-- framed on the space between the chest and the contact point, so the racket head and the birdie are in shot at contact
	local look = chest:Lerp(hp, if vs().X < vs().Y then 0.85 else 0.72)
	local camPos = look + side * 7.6 + V(0, -1.6, 3)
	local dir = (look - camPos).Unit
	local back = part({ Size = V(400, 400, 1), Color = Color3.fromRGB(6, 4, 10), Material = Enum.Material.Neon, CFrame = CFrame.lookAt(look + dir * 5, look) })
	local hl = make("Highlight", { FillTransparency = 1, OutlineTransparency = 0, OutlineColor = col, DepthMode = Enum.HighlightDepthMode.Occluded }, P.model)
	local rim = make("PointLight", { Color = col, Brightness = 4, Range = 14, Shadows = false }, part({ Size = V(0.2, 0.2, 0.2), Transparency = 1, CFrame = CFrame.new(chest + dir * 4 + V(0, 2, 0)) }))
	vignette(true)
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
			trail = make("Trail", { Attachment0 = a0, Attachment1 = a1, Color = ColorSequence.new(col), Lifetime = 0.22, LightEmission = 1, Transparency = NumberSequence.new(0.1, 1), FaceCamera = true, MinLength = 0 }, top)
		end
	end
	camCut(CFrame.lookAt(camPos, chest + V(0, 0.6, 0)), 44)
	snd("riser", 1.2, 0.5)
	local tH = SmashPuppet.HIT_T
	-- slow motion up to the held bow, then the whip at full speed (the snap), then the hitstop
	local tHold = 0.86
	anim((tH - tB) / T.slowB, function(a)
		local pt = if a < 0.85 then tB + (tHold - tB) * (a / 0.85) else tHold + (tH - tHold) * ((a - 0.85) / 0.15)
		P.pose(base, pt)
		birdieAt(pt)
		-- starts on the chest (the bow), tilts up to the contact point as the arm whips up
		S.cam = CFrame.lookAt(camPos, chest + V(0, 0.6, 0)):Lerp(CFrame.lookAt(camPos + V(0, 0.4, 0), look + V(0, 0.3, 0)), ease(a))
	end)
	P.pose(base, tH)
	birdieAt(tH)
	hold(0.08) -- two clean frames of the birdie on the strings before the burst covers them
	-- contact: freeze, starburst + ink impact lines, boom
	local sp = workspace.CurrentCamera:WorldToViewportPoint(hp)
	if not whiteFx("impact", hp, colorOf()) then starburst(WHITE, Vector2.new(sp.X, sp.Y), 1.2) end
	starburst(INK, Vector2.new(sp.X, sp.Y), 1, true)
	flash(0.2, WHITE, 0.5)
	snd("boom", 1, 1)
	snd("subbass", 1, 1)
	S.shake = 1
	sh.color(col)
	hold(T.hitstop)
	back:Destroy(); hl:Destroy(); rim.Parent:Destroy(); vignette(false)
	-- c. the birdie leaves the racket (the birdie cam starts); the follow-through plays at full speed behind it
	local fwd = (V(DAIS.X, CRUISE, DAIS.Z) - hp).Unit
	camCut(CFrame.lookAt(hp - fwd * 6 + side * 2.4 + V(0, 1.2, 0), hp + fwd * 20 + V(0, -2, 0)), 62)
	S.flyFrom = hp
	local t0 = now()
	task.spawn(function()
		while now() - t0 < 0.3 do
			local pt = tH + (now() - t0)
			P.pose(base, math.min(pt, SmashPuppet.END_T))
			step()
		end
		if trail then trail.Enabled = false end
	end)
end

-- ------------------------------------------------------------------ 3 the luck dice, big, in the middle; then the LUCK banner
local function stepDice(luck)
	local faces = luck.faces
	local n = #faces -- includes the PERFECT die (the last face)
	-- 25% of the height; narrow screens fit every die (the PERFECT one too) across with room to tumble
	local size = math.min(px(0.25), vs().X * 0.9 / (math.max(n, 3) * 1.3))
	local dice = {}
	local W = vs().X
	-- the birdie crawls away in slow motion behind the dice
	local sh, from = S.birdie, S.flyFrom
	local fwd = (V(DAIS.X, CRUISE, DAIS.Z) - from).Unit
	local crawl = true
	S.fov = 60
	task.delay(0.35, function() if S and S.puppet then S.puppet.model.Parent = nil end end) -- the dice get a clean plate (after the follow-through)
	task.spawn(function()
		local t0 = now()
		while crawl do
			local d = (now() - t0) * 2.2
			local bp = from + fwd * d
			sh.place(bp, fwd)
			-- a clean plate for the dice: low behind the birdie, looking out over the cloud sea (sky fills the middle)
			S.cam = CFrame.lookAt(bp - fwd * 9 + V(2.5, 1.5, 0), bp + fwd * 60 + V(0, 6, 0))
			step()
		end
	end)
	local y = 0.45
	for i, f in faces do
		local gold = luck.perfect and i == n
		local d, spin = die(f, size, gold)
		d.Parent = S.gui
		local x = 0.5 + (i - (n + 1) / 2) * size * 1.3 / W -- room for the tumble, no clipping
		local to = UDim2.fromScale(x, y)
		local shadow = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.new(x, 0, y, size * 0.48), Size = UDim2.fromOffset(size * 0.7, size * 0.14), BackgroundColor3 = Color3.new(0, 0, 0), BackgroundTransparency = 1, ZIndex = 19 }, S.gui) -- kept for the timing code; the 3D die needs no flat shadow
		make("UICorner", { CornerRadius = UDim.new(0.5, 0) }, shadow)
		local ssc = make("UIScale", { Scale = 0.3 }, shadow)
		d.Position = UDim2.new(x - 0.35, 0, 1.25, 0)
		local land = T.dieLand
		tween(d, land, { Position = to }, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
		-- 3D tumble, then a little wobble on the bounce
		task.spawn(function()
			anim(land, function(a) if d.Parent then spin(ease(a)) end end)
			anim(0.3, function(a) if d.Parent then spin(1, math.sin(a * math.pi * 2) * 0.18 * (1 - a)) end end)
		end)
		tween(ssc, land, { Scale = 1 })
		task.delay(land, function()
			if not d.Parent then return end
			-- the bounce
			tween(d, 0.08, { Position = to - UDim2.fromScale(0, 0.06) }, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
			tween(ssc, 0.08, { Scale = 0.75 })
			task.delay(0.08, function()
				if not d.Parent then return end
				tween(d, 0.09, { Position = to }, Enum.EasingStyle.Quad, Enum.EasingDirection.In)
				tween(ssc, 0.09, { Scale = 1 })
				task.delay(0.09, function()
					if not d.Parent then return end
					S.shake = if gold then 0.9 else 0.45
					crescent(to, size * 1.5)
					local num = d:FindFirstChild("Num", true)
					if num then punch(num, 1.7, 0.18) end
					if gold then
						flash(0.3, GOLD, 0.5)
						local t = word("PERFECT", { Size = UDim2.fromScale(0.2, 0.045), Position = to + UDim2.new(0, 0, 0, -size * 0.66), TextColor3 = GOLD, ZIndex = 30, stroke = 3 })
						punch(t, 2, 0.2)
						table.insert(dice, t)
					end
				end)
			end)
		end)
		snd("die", 2 ^ ((i - 1) * 4 / 12), 0.9) -- each a major third higher
		table.insert(dice, d)
		table.insert(dice, shadow)
		hold(if i == n then land + 0.22 else T.dieGap)
	end
	-- the total
	local tot = word(`LUCK x{luck.total}`, { Size = UDim2.fromScale(0.5, 0.1), Position = UDim2.fromScale(0.5, y + 0.29), ZIndex = 30, stroke = 6 })
	rainbowOn(tot)
	punch(tot, 1.8, 0.2)
	snd("bass_hit", 1, 1)
	snd("riser", 1, 0.6)
	hold(T.total)
	-- everything flies up into the LUCK banner, which slams in and stays (hidden while an arch is on screen)
	for _, d in dice do
		if d:IsA("GuiObject") then
			tween(d, 0.2, { Position = UDim2.fromScale(0.5, barH() + 0.05), Rotation = 0 }, Enum.EasingStyle.Quad, Enum.EasingDirection.In)
			local sc = d:FindFirstChildOfClass("UIScale") or make("UIScale", {}, d)
			tween(sc, 0.2, { Scale = 0.25 })
		end
	end
	tween(tot, 0.2, { Position = UDim2.fromScale(0.5, barH() + 0.05) }, Enum.EasingStyle.Quad, Enum.EasingDirection.In)
	hold(0.2)
	for _, d in dice do d:Destroy() end
	tot:Destroy()
	crawl = false
	local banner = word(`LUCK x{luck.L}`, { Size = UDim2.fromScale(0.34, 0.06), Position = UDim2.fromScale(0.5, barH() + 0.045), ZIndex = 30, stroke = 4 })
	banner.Name = "LuckBanner"
	rainbowOn(banner)
	punch(banner, 2, 0.2)
	S.banner = banner
	S.shake = 0.5
end
local function bannerShown(on: boolean)
	local b = S.banner
	if not b then return end
	tween(b, 0.15, { Position = UDim2.fromScale(0.5, if on then barH() + 0.045 else -0.1) })
end

-- ------------------------------------------------------------------ 4 birdie cam: forward and low over the cloud sea, through the arches
local function newArch(z: number, rid: string, path)
	local c = path(z)
	local pivot = CFrame.new(c.X, c.Y - 1.6 * K, z)
	local col = rcolor(rid)
	local m = clone("SummonArch", pivot, 1)
	-- glow strips on the inner edge + both pillars, a light under the keystone
	local glow = {}
	local n = 9
	for i = 1, n do
		local a, b = (i - 1) / n * math.pi, i / n * math.pi
		local r = 2.3 * K
		local p0, p1 = V(math.cos(a) * r, 4.2 * K + math.sin(a) * r, 0), V(math.cos(b) * r, 4.2 * K + math.sin(b) * r, 0)
		table.insert(glow, part({ Material = Enum.Material.Neon, Color = col, Size = V(0.16 * K, 0.16 * K, (p1 - p0).Magnitude + 0.1), CFrame = pivot * CFrame.lookAt((p0 + p1) / 2, p1) }, m))
	end
	for _, sx in { -1, 1 } do
		table.insert(glow, part({ Material = Enum.Material.Neon, Color = col, Size = V(0.14, 3.6, 0.5) * K, CFrame = pivot * CFrame.new(sx * 2.33 * K, 2.2 * K, 0) }, m))
	end
	make("PointLight", { Color = col, Brightness = 3, Range = 30, Shadows = false }, glow[5])
	-- the word on the name plate, both faces
	local plate = part({ Size = V(5.4, 1.3, 0.1) * K, Transparency = 1, CFrame = pivot * CFrame.new(0, 7.5 * K, 0) }, m)
	for _, face in { Enum.NormalId.Front, Enum.NormalId.Back } do
		local sg = make("SurfaceGui", { Face = face, LightInfluence = 0, PixelsPerStud = 24, SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud, Brightness = 1.4 }, plate)
		local w = word(string.upper(Rackets.RARITY[rid].name), { Size = UDim2.fromScale(0.96, 0.92), TextColor3 = col, stroke = 7 }, sg)
		if tierOf(rid) >= 4 then make("UIGradient", { Color = ColorSequence.new(WHITE, col), Rotation = 90 }, w) end
	end
	m.Parent = nil -- pops up when the birdie nears it
	return { z = z, model = m, pivot = pivot, glow = glow }
end

local function stepFlight(rarity: string, gates: { string }, streaks)
	local from = S.flyFrom
	local n = #gates
	local zLast = DAIS.Z - 4 * K - 28
	local zFirst = zLast - (n - 1) * GAP
	local function path(z)
		-- over the island: stay high enough to clear the rim, then dive to cruise height; at the dais drop onto its centre
		local h
		if z < 55 then h = from.Y + (8 - from.Y) * smooth((z - from.Z) / (55 - from.Z))
		else h = 8 + (CRUISE - 8) * smooth((z - 55) / 45) end
		h += 0.6 * math.sin(z / 9)
		local land = smooth((z - (DAIS.Z - 4 * K)) / (4 * K))
		h = h + (DAIS.Y + 0.5 - h) * land
		return V(1.2 * K * math.sin((z - from.Z) / 37) * (1 - land), h, z)
	end
	local archList = {}
	for i, rid in gates do table.insert(archList, newArch(zFirst + (i - 1) * GAP, rid, path)) end
	local big = tierOf(rarity) >= 4
	-- time keys: fast cruise to the first arch, one beat per arch, then the approach to the dais
	local keys = { { 0, from.Z }, { T.cruise, zFirst - 0.9 * GAP } }
	local t = T.cruise
	for i = 1, n do t += T.gate; table.insert(keys, { t, archList[i].z + (if i == n then 0.6 * GAP else 0.1 * GAP) }) end
	local warp
	if big then
		t += T.maxPower
		table.insert(keys, { t, zLast + 2.2 * GAP })
		-- the warp ring + MAX POWER word just after the last arch
		local wz = zLast + 1.3 * GAP
		local wc = path(wz)
		warp = Instance.new("Model")
		for i = 1, 24 do
			local a, b = (i - 1) / 24 * math.pi * 2, i / 24 * math.pi * 2
			local r = 3.4 * K
			local p0, p1 = wc + V(math.cos(a) * r, math.sin(a) * r, 0), wc + V(math.cos(b) * r, math.sin(b) * r, 0)
			part({ Material = Enum.Material.Neon, Color = rcolor(rarity), Size = V(0.3, 0.3, (p1 - p0).Magnitude + 0.1) * 1, CFrame = CFrame.lookAt((p0 + p1) / 2, p1) }, warp)
		end
		local wp = part({ Size = V(1, 1, 1), Transparency = 1, CFrame = CFrame.new(wc + V(0, 2.2 * K, 0.6 * GAP)) }, warp)
		local nar = if vs().X < vs().Y then 0.4 else 1 -- phones held upright: keep the word inside the screen
		local bb = make("BillboardGui", { Size = UDim2.fromScale(22 * K * nar, 5 * K * nar), LightInfluence = 0 }, wp)
		local w = word("MAX POWER", { Size = UDim2.fromScale(1, 1), TextColor3 = rcolor(rarity), stroke = 10 }, bb)
		make("UIGradient", { Color = ColorSequence.new(WHITE, rcolor(rarity)), Rotation = 90 }, w)
		warp.Parent = nil
		warp:SetAttribute("z", wz - 1.4 * GAP)
	end
	t += 0.32
	table.insert(keys, { t, DAIS.Z })
	local function zAt(tt)
		for i = 1, #keys - 1 do
			local a, b = keys[i], keys[i + 1]
			if tt <= b[1] then
				local k = (tt - a[1]) / (b[1] - a[1])
				if i == 1 then k = ease(k) end
				return a[2] + (b[2] - a[2]) * k
			end
		end
		return keys[#keys][2]
	end
	bannerShown(false)
	local sh = S.birdie
	local held = snd("hold", 1, 0.45)
	snd("whoosh", 0.9, 0.7)
	local lines
	S.fov = 72
	anim(t, function(a)
		local tt = a * t
		local z = zAt(tt)
		local p = path(z)
		local d = (path(z + 1) - p).Unit
		sh.place(p, d)
		if streaks then streaks.place(p, d, (z - from.Z) / (DAIS.Z - from.Z)) end
		local landing = z > DAIS.Z - 4.5 * K
		if not landing then
			S.cam = CFrame.lookAt(p - d * 4.2 * K + V(0, 0.9 * K, 0), p + d * 7 * K + V(0, 0.4 * K, 0)) * CFrame.Angles(0, 0, 0.06 * math.sin(tt * 7))
		else
			-- hard cut to the dais: the birdie comes at us and slams into the centre
			S.cam = CFrame.lookAt(DAIS + V(0, 3.2 * K, 9 * K), DAIS + V(0, 1 * K, 0))
			S.fov = 60
		end
		if not landing then S.fov = 72 + 8 * math.min(1, tt / t) end
		for i, g in archList do
			if not g.shown and z >= g.z - 1.35 * GAP then
				g.shown = true
				g.model.Parent = S.world
				local p0 = g.pivot
				task.spawn(function() anim(0.14, function(x) g.model:PivotTo(p0 * CFrame.new(0, -5 * K * (1 - ease(x)), 0)) end) end)
			end
			if not g.passed and z >= g.z then
				g.passed = true
				snd("tick", 1 + i * 0.08, 0.8)
				snd("whoosh", 1.2, 0.35)
				local m, p0 = g.model, g.pivot
				task.spawn(function()
					anim(0.45, function(x) if m.Parent then m:PivotTo(p0 * CFrame.new(0, -7 * K * x * x, 0) * CFrame.Angles(math.rad(6) * math.sin(x * math.pi), 0, 0)) end end)
					m:Destroy()
				end)
			end
		end
		if warp and not warp.Parent and z >= warp:GetAttribute("z") then
			warp.Parent = S.world
			snd("slam", 0.8, 0.8)
			S.shake = 0.8
			-- speed lines
			lines = make("Frame", { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), ZIndex = 8 }, S.gui)
			for _ = 1, 26 do
				local ang = math.random() * math.pi * 2
				local f = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), BackgroundColor3 = WHITE, BackgroundTransparency = 0.35, BorderSizePixel = 0, Rotation = math.deg(ang) + 90,
					Size = UDim2.fromOffset(px(0.004), px(0.12 + math.random() * 0.12)), Position = UDim2.new(0.5, math.cos(ang) * px(0.42 + math.random() * 0.3), 0.5, math.sin(ang) * px(0.42 + math.random() * 0.3)), ZIndex = 8 }, lines)
				make("UIGradient", { Transparency = NumberSequence.new(1, 0), Rotation = 90 }, f)
			end
		end
	end)
	if held then held:Destroy() end
	if lines then lines:Destroy() end
	if warp then warp:Destroy() end
	for _, g in archList do if g.model.Parent then g.model:Destroy() end end
end

-- x10: the birdie split into 10 streaks in the colours of what they will be (the rarest stays white until the end)
local function newStreaks(list, best)
	local s = { balls = {} }
	for i, q in list do
		local c = if i == best then WHITE else rcolor(q.rarity)
		local b = newBirdie(c, 0.5)
		b.trail.Lifetime = 0.14 -- ten long trails filled the screen
		b.model.Parent = nil
		table.insert(s.balls, b)
	end
	local split = false
	function s.place(p: Vector3, d: Vector3, prog: number)
		if not split and prog > 0.04 then
			split = true
			-- place first, then show, then wipe the trail: a trail parented at the origin draws a streak across the screen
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

-- ------------------------------------------------------------------ 5 landing, orb, the climb, the opening
local function stepLand()
	local sh = S.birdie
	sh.model.Parent = nil
	if S.streaks then S.streaks.destroy(); S.streaks = nil end
	snd("boom", 0.8, 1)
	snd("rumble", 0.7, 1)
	S.shake = 1
	local top = DAIS + V(0, 0.2, 0)
	-- cube burst, shockwave across the dais, dust
	for _ = 1, 16 do
		local p = part({ Size = V(0.35, 0.35, 0.35) * K * (0.5 + math.random()), Material = Enum.Material.Neon, Color = Color3.fromHex("#fff1c2"), CFrame = CFrame.new(top) * CFrame.Angles(math.random() * 6, math.random() * 6, 0) })
		local dir = V(math.random() - 0.5, math.random() * 0.9 + 0.3, math.random() - 0.5).Unit
		tween(p, 0.55, { CFrame = p.CFrame + dir * (3 + math.random() * 4) * K, Transparency = 1, Size = V(0.05, 0.05, 0.05) })
		task.delay(0.6, function() p:Destroy() end)
	end
	local ring = part({ Shape = Enum.PartType.Cylinder, Size = V(0.08, 1, 1), Material = Enum.Material.Neon, Color = WHITE, Transparency = 0.2, CFrame = CFrame.new(top + V(0, 0.1, 0)) * CFrame.Angles(0, 0, math.pi / 2) })
	tween(ring, 0.45, { Size = V(0.08, 7.6 * K, 7.6 * K), Transparency = 1 })
	task.delay(0.5, function() ring:Destroy() end)
	local dust = make("ParticleEmitter", { Texture = "rbxasset://textures/particles/smoke_main.dds", Color = ColorSequence.new(Color3.fromHex("#f3e6cc")), Rate = 0, Lifetime = NumberRange.new(0.6, 1.1),
		Speed = NumberRange.new(10, 18), SpreadAngle = Vector2.new(80, 10), Size = NumberSequence.new(2, 5), Transparency = NumberSequence.new(0.3, 1), EmissionDirection = Enum.NormalId.Top, Drag = 4 },
		part({ Size = V(1, 1, 1), Transparency = 1, CFrame = CFrame.new(top) * CFrame.Angles(0, 0, 0) }))
	dust:Emit(28)
	flash(0.2, WHITE, 0.35)
	hold(0.25)
end

local function stepOrbRise(orb, beams)
	local base = CFrame.new(DAIS)
	snd("rise", 0.9, 0.8)
	anim(T.rise, function(a)
		orb.place(base * CFrame.new(0, -2.2 * K * (1 - ease(a)), 0))
		beams.width(0.2 + 0.8 * ease(a))
	end)
	orb.place(base)
end

-- shakes: "1 in N" climbs one rarity per shake up to the real odds; one glowing crack per step
local function stepShakes(orb, q, kind: string, L: number)
	local rid = q.rarity
	local steps = {}
	for _, b in Luck.BASE[kind] do if b.tier <= tierOf(rid) then table.insert(steps, b.id) end end
	if #steps == 0 or steps[#steps] ~= rid then table.insert(steps, rid) end
	local each = math.min(T.shake, T.shakeMax / #steps)
	local lbl = word("", { Size = UDim2.fromScale(0.5, 0.095), Position = UDim2.fromScale(0.5, 0.79 - barH()), ZIndex = 30, stroke = 6 })
	S.oneLabel = lbl
	for i, sid in steps do
		local n = if i == #steps then q.oneIn else Luck.oneIn(kind, L, sid)
		local c = rcolor(sid)
		lbl.Text = `1 in {commas(n)}`
		lbl.TextColor3 = c
		punch(lbl, 1.55, 0.16)
		orb.addCrack(c)
		orb.crackLook(c, 0.35 - 0.3 * i / #steps)
		orb.outline(c, 0.35 + 0.65 * i / #steps)
		orb.light.Color, orb.light.Brightness = c, 1 + 3 * i / #steps
		tintSet(c, i / #steps * 2)
		S.beams.color(WHITE:Lerp(c, 0.7))
		snd("rumble", 0.9 + i * 0.07, 0.9)
		snd("rise", 0.8 + i * 0.12, 0.5)
		local base = orb.root
		S.shake = 0.25 + 0.08 * i
		anim(each, function(a)
			local w = math.sin(a * math.pi * 4) * (1 - a)
			orb.place(base * CFrame.Angles(0, 0, math.rad(11 + i) * w) * CFrame.new(0, math.abs(w) * 0.3 * K, 0))
		end)
		orb.place(base)
	end
	if q.pity then
		word("GUARANTEED", { Size = UDim2.fromScale(0.24, 0.04), Position = UDim2.fromScale(0.5, 0.86 - barH()), TextColor3 = GOLD, ZIndex = 30, stroke = 3 })
	end
	if q.fin then
		local tag = word(FIN_TEXT[q.fin], { Size = UDim2.fromScale(0.42, 0.11), Position = UDim2.fromScale(-0.3, 0.3), Rotation = -8, ZIndex = 35, stroke = 7 })
		if q.fin == "rainbow" then rainbowOn(tag) else tag.TextColor3 = Color3.fromHex("#ffe14d") end
		tween(tag, 0.2, { Position = UDim2.fromScale(0.5, 0.3) }, Enum.EasingStyle.Back)
		snd("slam", 1, 1)
		S.shake = 0.8
		hold(T.finish)
		tween(tag, 0.18, { Position = UDim2.fromScale(1.4, 0.3) }, Enum.EasingStyle.Quad, Enum.EasingDirection.In)
	end
end

-- the dark moment: beams go deep purple, the sky darkens, the orb goes dark
local function stepTension(orb)
	snd("drop", 1, 0.9)
	local g = S.grade
	anim(T.tension * 0.6, function(a)
		orb.dark(a)
		orb.light.Brightness = 4 * (1 - a)
		S.beams.color(WHITE:Lerp(PURPLE, a))
		S.beams.look(0.45 - 0.25 * a)
		g.Brightness, g.Saturation = -0.22 * a, -0.25 * a
		g.TintColor = WHITE:Lerp(Color3.fromRGB(190, 165, 235), a)
	end)
	hold(T.tension * 0.4) -- silence
end
local function ungrade(t: number)
	tween(S.grade, t, { Brightness = 0, Saturation = 0, TintColor = WHITE })
end

local function shards(at: Vector3, color: Color3, n: number, power: number)
	for _ = 1, n do
		local p = part({ Size = V(0.3, 0.3, 0.3) * K * (0.5 + math.random()), Material = Enum.Material.Neon, Color = color, CFrame = CFrame.new(at) })
		local dir = V(math.random() - 0.5, math.random() * 0.8 + 0.2, math.random() - 0.5).Unit
		tween(p, 0.6, { CFrame = p.CFrame + dir * (2 + math.random() * 3) * K * power, Transparency = 1, Size = V(0.05, 0.05, 0.05) })
		task.delay(0.65, function() p:Destroy() end)
	end
end

-- Common-Rare: cracks and pops open, small burst
local function stepCrack(orb, color: Color3)
	snd("crack", 1, 1)
	flash(0.2, color, 0.35)
	S.shake = 0.8
	orb.dark(0)
	ungrade(0.15)
	S.beams.color(color); S.beams.look(0.4)
	orb.core.Color = color
	shards(orb.core.Position, color, 16, 1)
	anim(T.crack, function(a)
		orb.lift = 0.4 * ORB_H * K * orb.scale * ease(a)
		orb.tip = math.rad(35) * ease(a)
		orb.place()
		orb.core.Size = V(1, 1, 1) * ORB_W * 0.8 * K * orb.scale * (1 + 0.6 * a)
		orb.core.Transparency = a
	end)
end

-- Epic+: lifts a little, glows through its cracks, shakes harder, a ring of light closes in, then bursts in place.
-- Legendary+: the clouds light up in the rarity colour and the giant rarity word slams in behind the orb.
local function stepBurst(orb, color: Color3, rarity: string)
	orb.dark(0)
	ungrade(0.3)
	orb.crackLook(color, 0, 0.08)
	orb.outline(color, 1)
	orb.light.Color, orb.light.Brightness = color, 5
	S.beams.color(color); S.beams.look(0.55)
	snd("launch", 1.1, 0.9)
	local base = orb.root
	local camPos = S.cam.Position
	local ring = Instance.new("Model")
	ring.Parent = S.world
	local segs = {}
	for _ = 1, 28 do table.insert(segs, part({ Material = Enum.Material.Neon, Color = color, Size = V(0.25, 0.25, 1) }, ring)) end
	local center = base.Position + V(0, 0.5 * ORB_H * K * orb.scale + 1.5, 0)
	local big = tierOf(rarity) >= 4
	if big then cloudGlow(color, T.charge) end
	anim(T.charge, function(a)
		local lift = 1.5 * ease(math.min(1, a * 1.6))
		local w = math.sin(a * 60) * (0.4 + a)
		orb.place(base * CFrame.new(0, lift, 0) * CFrame.Angles(0, 0, math.rad(6) * w))
		S.shake = 0.3 + 0.5 * a
		-- the ring closes in, facing the camera
		local cf = CFrame.lookAt(center, camPos)
		local r = (4.2 - 3.4 * ease(a)) * K
		for i, s in segs do
			local a0, a1 = (i - 1) / #segs * math.pi * 2 + a * 3, i / #segs * math.pi * 2 + a * 3
			local p0, p1 = (cf * CFrame.new(math.cos(a0) * r, math.sin(a0) * r, 0)).Position, (cf * CFrame.new(math.cos(a1) * r, math.sin(a1) * r, 0)).Position
			s.Size = V(0.28, 0.28, (p1 - p0).Magnitude + 0.1)
			s.CFrame = CFrame.lookAt((p0 + p1) / 2, p1)
			s.Transparency = 0.4 - 0.4 * a
		end
	end)
	ring:Destroy()
	-- the burst: halves blown apart, shockwave across the dais, a flash (not a white-out), beams snap on
	snd("boom", 1.2, 1)
	snd("crack", 0.8, 1)
	S.shake = 1
	flash(0.35, WHITE:Lerp(color, 0.25), 0.7)
	if not whiteFx("burst", orb.core.Position, color, K / 3) then starburst(color) end
	shards(orb.core.Position, color, 26, 1.6)
	S.beams.width(1.6); S.beams.look(0.15)
	tintSet(color, 4)
	local sw = part({ Shape = Enum.PartType.Cylinder, Size = V(0.1, 1, 1), Material = Enum.Material.Neon, Color = color, Transparency = 0.1, CFrame = CFrame.new(DAIS + V(0, 0.3, 0)) * CFrame.Angles(0, 0, math.pi / 2) })
	tween(sw, 0.5, { Size = V(0.1, 9 * K, 9 * K), Transparency = 1 })
	task.delay(0.55, function() sw:Destroy() end)
	if big then
		local p = part({ Size = V(1, 1, 1), Transparency = 1, CFrame = CFrame.new(DAIS + V(0, 3.4 * K, -5 * K)) })
		local nar = if vs().X < vs().Y then 0.4 else 1
		local bb = make("BillboardGui", { Size = UDim2.fromScale(20 * K * nar, 5 * K * nar), LightInfluence = 0 }, p)
		local w = word(string.upper(Rackets.RARITY[rarity].name), { Size = UDim2.fromScale(1, 1), TextColor3 = color, stroke = 12 }, bb)
		make("UIGradient", { Color = ColorSequence.new(WHITE, color), Rotation = 90 }, w)
		punch(w, 2.2, 0.22)
		snd("slam", 0.8, 1)
		S.bigWord = p
	end
	local b2 = orb.root
	anim(T.burst, function(a)
		orb.spread = 2.2 * K * ease(a)
		orb.place(b2)
		orb.core.Size = V(1, 1, 1) * ORB_W * 0.8 * K * orb.scale * (1 + 2.5 * a)
		orb.core.Transparency = a
		for _, m in { orb.top, orb.bottom } do
			for _, q in m:GetDescendants() do if q:IsA("BasePart") then q.Transparency = math.max(q.Transparency, a) end end
		end
	end)
end

-- ------------------------------------------------------------------ 6 reveal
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
	-- a technique scroll: two gold rollers and a paper with the technique's name (both faces)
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

local function waitClick(label: TextLabel?, after: number)
	local done = false
	local t0 = now()
	local c = UIS.InputBegan:Connect(function(i)
		if now() - t0 < after then return end
		local k = i.UserInputType
		if k == Enum.UserInputType.MouseButton1 or k == Enum.UserInputType.Touch or i.KeyCode == Enum.KeyCode.Return or i.KeyCode == Enum.KeyCode.Space or i.KeyCode == Enum.KeyCode.ButtonA then done = true end
	end)
	if label then label.Visible = false end
	while not done do
		local t = now() - t0
		if label then
			label.Visible = t >= after
			label.TextTransparency = 0.25 + 0.35 * (0.5 + 0.5 * math.cos(t * 5))
		end
		step()
	end
	c:Disconnect()
	snd("click", 1, 0.7)
end

local function clearGui()
	for _, o in S.gui:GetChildren() do if o.Name ~= "LuckBanner" and o ~= S.barTop and o ~= S.barBot then o:Destroy() end end
end

local function stepReveal(q, isSkill: boolean)
	local color = rcolor(q.rarity)
	clearGui()
	if S.bigWord then S.bigWord:Destroy(); S.bigWord = nil end
	bannerShown(true)
	ungrade(0.2)
	tintSet(color, 2)
	-- the racket hovers over the dais; camera close and low, the racket fills ~45% of the height in the top two thirds
	local heroAt = CFrame.new(DAIS + V(0, (if isSkill then 2.4 else 1.25) * K, 0))
	local hero = heroModel(q, isSkill, heroAt)
	local cf, sz = hero:GetBoundingBox()
	local mid = cf.Position
	local h = sz.Y
	local fov = 50
	local dist = h / (0.45 * 2 * math.tan(math.rad(effFov(fov) / 2)))
	local look = mid - V(0, h * 0.2, 0)
	local camFrom = V(mid.X, DAIS.Y + 0.55 * K, mid.Z + dist)
	S.fov = fov
	S.cam = CFrame.lookAt(camFrom, look)
	setDOF(true, dist)
	-- rarity glow behind it: beams + a soft disc
	local beams = newBeams(12, 8 * K, color, 0.35, 3.6)
	beams.look(0.4)
	local gp = part({ Size = V(1, 1, 1), Transparency = 1, CFrame = CFrame.new(mid - V(0, 0, 2 * K)) })
	local gb = make("BillboardGui", { Size = UDim2.fromScale(h * 1.7, h * 1.7), LightInfluence = 0 }, gp)
	for i = 1, 5 do
		local f = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromScale(i / 5, i / 5), BackgroundColor3 = WHITE:Lerp(color, 0.3 + i * 0.12), BackgroundTransparency = 0.55 + i * 0.08, BorderSizePixel = 0 }, gb)
		make("UICorner", { CornerRadius = UDim.new(0.5, 0) }, f)
	end
	S.reveal = { beams = beams, hero = hero, heroAt = heroAt, t0 = now(), camFrom = camFrom, look = look, mid = mid }
	confetti()
	snd("chord", 1, 0.9)
	-- text rows, never overlapping: name (big) + NEW! tag beside it, then rarity + 1 in N on one line, CLICK TO CONTINUE at the very bottom
	local bh = barH()
	local name = if isSkill then Tech.BY_ID[q.id].name else Rackets.BY_ID[q.id].name
	local nm = word("", { Size = UDim2.fromScale(0.7, 0.1), Position = UDim2.fromScale(0.5, 0.74 - bh * 0.6), TextColor3 = color, ZIndex = 30, stroke = 6 })
	if q.fin == "rainbow" then nm.TextColor3 = WHITE; rainbowOn(nm) end
	for i = 1, #name do
		nm.Text = string.sub(name, 1, i)
		if i % 2 == 1 then snd("blip", 1 + (i % 5) * 0.05, 0.4) end
		task.wait(T.letter)
	end
	local sub = Rackets.RARITY[q.rarity].name
	local info = word(`{sub}  ·  1 in {commas(q.oneIn or 1)}{if q.fin then "  ·  " .. FIN_TEXT[q.fin] else ""}`, { Size = UDim2.fromScale(0.6, 0.05), Position = UDim2.fromScale(0.5, 0.825 - bh * 0.6), TextColor3 = WHITE, ZIndex = 30, stroke = 3 })
	punch(info, 0, 0.22)
	step()
	local tw = nm.TextBounds.X
	local W = vs().X
	local tagW = math.max(W * 0.1, px(0.1))
	local tx = W / 2 + tw / 2 + px(0.02)
	local ty = 0.74 - bh * 0.6 - 0.03
	-- NEW! sits above the name's right end (beside it, it landed on the last letters on phones)
	tx, ty = math.min(W / 2 + tw / 2 - tagW * 0.7, W - tagW - px(0.02)), ty - 0.075
	local tag = word(if q.new then "NEW!" else `+{q.yen}`, { AnchorPoint = Vector2.new(0, 0.5), Size = UDim2.fromOffset(tagW, px(0.05)), Position = UDim2.new(0, tx, ty, 0), Rotation = -8,
		TextColor3 = if q.new then Color3.fromHex("#4dff88") else Color3.fromRGB(220, 220, 230), ZIndex = 31, stroke = 3, TextXAlignment = Enum.TextXAlignment.Left })
	punch(tag, 2, 0.2)
	local cont = word("CLICK TO CONTINUE", { Size = UDim2.fromScale(0.3, 0.03), Position = UDim2.fromScale(0.5, 1 - bh - 0.03), ZIndex = 30, stroke = 2 })
	waitClick(cont, T.clickAfter)
	clearGui()
	beams.destroy(); gp:Destroy(); hero:Destroy()
	S.reveal = nil
	S.rainbowParts = nil
end

-- ------------------------------------------------------------------ x10: a row of orbs on the dais crack one after another, rarest last
local function stepTen(list, isSkill: boolean, best: number)
	local order = {}
	for i in list do if i ~= best then table.insert(order, i) end end
	table.sort(order, function(a, b) return tierOf(list[a].rarity) < tierOf(list[b].rarity) end)
	local orbs = {}
	local gap = 0.78 * K
	camCut(CFrame.lookAt(DAIS + V(0, 2.4 * K, 6.4 * K), DAIS + V(0, 0.4 * K, 0)), 55)
	for slot, i in order do
		local x = (slot - 5) * gap
		local at = CFrame.new(DAIS + V(x, 0, 0.6 * K))
		local o = newOrb(at * CFrame.new(0, 6 * K, 0), 0.55, isSkill)
		orbs[i] = o
		task.spawn(function() anim(0.2, function(a) o.place(at * CFrame.new(0, 6 * K * (1 - a * a), 0)) end); o.place(at) end)
		snd("rumble", 1 + slot * 0.04, 0.5)
		hold(T.tenDrop)
	end
	hold(0.25)
	for slot, i in order do
		local o, q = orbs[i], list[i]
		local c = rcolor(q.rarity)
		o.outline(c, 1)
		snd("crack", 1 + slot * 0.05, 0.6)
		local base = o.root
		anim(T.tenCrack * 0.5, function(a) o.place(base * CFrame.Angles(0, 0, math.rad(12) * math.sin(a * math.pi * 4))) end)
		o.place(base)
		o.lift, o.tip = 0.35 * K * 0.55, math.rad(30)
		o.core.Color = c
		o.place()
		shards(o.core.Position, c, 6, 0.6)
		-- no labels here (nine names in a row overlap); a glowing ring in the rarity colour, the grid names them
		local ring = part({ Shape = Enum.PartType.Cylinder, Material = Enum.Material.Neon, Color = c, Size = V(0.06, 0.7 * K, 0.7 * K), CFrame = base * CFrame.new(0, 0.05, 0) * CFrame.Angles(0, 0, math.pi / 2) }, o.bottom)
		make("PointLight", { Color = c, Range = 6, Brightness = 2, Shadows = false }, ring)
		hold(T.tenCrack * 0.5)
	end
	hold(0.25)
	for _, o in orbs do o.destroy() end
end

local function grid(list, isSkill: boolean)
	clearGui()
	local v = vs()
	local box = make("Frame", { BackgroundTransparency = 1, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromScale(0.92, 0.6), ZIndex = 30 }, S.gui)
	make("UIAspectRatioConstraint", { AspectRatio = 5 * 0.78 / 2 }, box)
	make("UIGridLayout", { CellSize = UDim2.fromScale(0.19, 0.48), CellPadding = UDim2.fromScale(0.0125, 0.04), HorizontalAlignment = Enum.HorizontalAlignment.Center, SortOrder = Enum.SortOrder.LayoutOrder }, box)
	for i, q in list do
		local c = rcolor(q.rarity)
		local card = make("Frame", { BackgroundColor3 = Color3.fromRGB(34, 26, 52), LayoutOrder = i, ZIndex = 31 }, box)
		make("UICorner", { CornerRadius = UDim.new(0.08, 0) }, card)
		local st = make("UIStroke", { Color = c, Thickness = math.max(3, v.Y * 0.006) }, card)
		if q.fin == "rainbow" then st.Color = WHITE; rainbowOn(st) end
		make("UIGradient", { Color = ColorSequence.new(c:Lerp(Color3.new(0, 0, 0), 0.35), Color3.fromRGB(26, 18, 40)), Rotation = 90 }, card)
		local name = if isSkill then Tech.BY_ID[q.id].name else Rackets.BY_ID[q.id].name
		word(Rackets.RARITY[q.rarity].name, { Size = UDim2.fromScale(0.9, 0.14), Position = UDim2.fromScale(0.5, 0.14), TextColor3 = c, ZIndex = 32, stroke = 2 }, card)
		word(name, { Size = UDim2.fromScale(0.9, 0.3), Position = UDim2.fromScale(0.5, 0.42), ZIndex = 32, stroke = 2 }, card)
		word(`1 in {commas(q.oneIn or 1)}`, { Size = UDim2.fromScale(0.8, 0.11), Position = UDim2.fromScale(0.5, 0.66), TextColor3 = Color3.fromRGB(230, 230, 240), ZIndex = 32, stroke = 2 }, card)
		word(if q.fin then FIN_TEXT[q.fin] elseif q.new then "NEW!" else `+{q.yen}`, { Size = UDim2.fromScale(0.8, 0.13), Position = UDim2.fromScale(0.5, 0.84), TextColor3 = if q.fin == "shiny" then Color3.fromHex("#ffe14d") elseif q.new then Color3.fromHex("#4dff88") else Color3.fromRGB(200, 200, 210), ZIndex = 32, stroke = 2 }, card)
		local sc = make("UIScale", { Scale = 0 }, card)
		task.delay(0.05 * i, function() tween(sc, 0.22, { Scale = 1 }, Enum.EasingStyle.Back); snd("blip", 1 + i * 0.05, 0.4) end)
	end
	local cont = word("CLICK TO CONTINUE", { Size = UDim2.fromScale(0.3, 0.03), Position = UDim2.fromScale(0.5, 1 - barH() - 0.03), ZIndex = 30, stroke = 2 })
	waitClick(cont, T.clickAfter)
end

-- ------------------------------------------------------------------ setup / teardown
local CORE = { Enum.CoreGuiType.PlayerList, Enum.CoreGuiType.Chat, Enum.CoreGuiType.Backpack, Enum.CoreGuiType.EmotesMenu, Enum.CoreGuiType.Health }
local function begin()
	S = { shake = 0, cam = workspace.CurrentCamera.CFrame, fov = 70, rainbows = {}, hidden = {}, core = {}, ducked = {}, ghost = {} }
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
	buildSet().folder.Parent = workspace
	tintSet(WHITE, 0)
	cloudGlow(nil, 0)
	S.grade = make("ColorCorrectionEffect", { Name = "SummonGrade" }, Lighting)
	S.gui = make("ScreenGui", { Name = "SummonCine", IgnoreGuiInset = true, DisplayOrder = 60, ResetOnSpawn = false, ScreenInsets = Enum.ScreenInsets.None }, pg)
	S.barTop = make("Frame", { Size = UDim2.fromScale(1, 0), BackgroundColor3 = Color3.new(0, 0, 0), BorderSizePixel = 0, ZIndex = 60 }, S.gui)
	S.barBot = make("Frame", { AnchorPoint = Vector2.new(0, 1), Position = UDim2.fromScale(0, 1), Size = UDim2.fromScale(1, 0), BackgroundColor3 = Color3.new(0, 0, 0), BorderSizePixel = 0, ZIndex = 60 }, S.gui)
	local cam = workspace.CurrentCamera
	S.oldType, S.oldFov = cam.CameraType, cam.FieldOfView
	RunService:BindToRenderStep("SummonCine", 2001, function(dt)
		local cam2 = workspace.CurrentCamera
		cam2.CameraType = Enum.CameraType.Scriptable
		S.shake = math.max(0, S.shake - dt * 2.5)
		local k = S.shake * S.shake
		cam2.CFrame = S.cam * CFrame.Angles(math.noise(now() * 13, 1) * 0.03 * k, math.noise(now() * 13, 2) * 0.03 * k, math.noise(now() * 13, 3) * 0.05 * k)
		-- phones held upright: every shot is framed for a wide screen, so open the (vertical) field of view until about
		-- half of the wide frame's width fits
		cam2.FieldOfView = effFov(S.fov)
		for _, g in S.rainbows do if g.Parent then g.Rotation = (g.Rotation + dt * 120) % 360 end end
		if S.rainbowParts then
			for i, p in S.rainbowParts do p.Color = Color3.fromHSV((now() * 0.35 + i * 0.07) % 1, 0.75, 1) end
		end
		local R = S.reveal
		if R then
			local t = now() - R.t0
			R.hero:PivotTo(R.heroAt * CFrame.new(0, 0.15 * math.sin(t * 2), 0) * CFrame.Angles(0, math.rad(42) * math.sin(t * 1.05), 0))
			R.beams.place(CFrame.lookAt(R.mid - (R.camFrom - R.mid).Unit * 2.5 * K, R.camFrom) * CFrame.Angles(0, math.pi, 0), dt)
			if S.fin == "rainbow" then R.beams.color(Color3.fromHSV((t * 0.3) % 1, 0.7, 1)) end
			S.cam = CFrame.lookAt(R.camFrom:Lerp(R.look, math.min(0.12, t * 0.03)), R.look)
		end
		if S.beams and S.orb then
			local c = S.orb.core.Position
			S.beams.place(CFrame.lookAt(c - (S.cam.Position - c).Unit * 2 * K, S.cam.Position) * CFrame.Angles(0, math.pi, 0), dt)
		end
	end)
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
local function finish()
	local black = make("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.new(0, 0, 0), BorderSizePixel = 0, ZIndex = 90 }, S.gui)
	task.wait(T.black)
	for _, o in S.gui:GetChildren() do if o ~= black then o:Destroy() end end
	if S.onBlack then pcall(S.onBlack) end
	RunService:UnbindFromRenderStep("SummonCine")
	local cam = workspace.CurrentCamera
	cam.CameraType, cam.FieldOfView = S.oldType or Enum.CameraType.Custom, S.oldFov or 70
	if S.puppet then S.puppet.destroy() end
	hideReal(false)
	S.world:Destroy()
	if SET then SET.folder.Parent = nil; cloudGlow(nil, 0) end
	setDOF(false)
	if S.grade then S.grade:Destroy() end
	for _, g in S.hidden do if g.Parent then g.Enabled = true end end
	for k, on in S.core do pcall(function() StarterGui:SetCoreGuiEnabled(k, on) end) end
	for _, q in S.ducked do if q[1].Parent then tween(q[1], 0.6, { Volume = q[2] }) end end
	tween(black, 0.25, { BackgroundTransparency = 1 })
	local g = S.gui
	task.delay(0.3, function() g:Destroy() end)
end

-- ------------------------------------------------------------------ entry point
-- opts = {
--   kind = "spin" | "lucky" | "daily" | "scroll", n = 1 | 10,
--   request = function(hit) -> server reply of "summon" / "scroll" ({ rackets | skills, luck = { faces, total, perfect, L }, kind }) or nil,
--   ask = function(name, ...), onBlack = function()? }
-- Tickets are checked by the caller before this starts; the server checks again and rolls everything after the hit.
M.timing = {} -- Studio: how long the last summon took from the hit to the reveal (seconds), by step
function M.play(opts)
	if M.running then return end
	M.running = true
	local isSkill = opts.kind == "scroll"
	local ok, err = pcall(function()
		findPortal()
		begin()
		S.onBlack = opts.onBlack
		bars(true)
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
		local grade = stepToss(P, base, hp)
		local t0 = now()
		local res, done = nil, false
		task.spawn(function()
			local okR, r = pcall(opts.request, grade)
			res, done = okR and r or nil, true
		end)
		-- the rarity colour for the rim light, if the server already answered
		local function colorOf()
			if res then
				local best, bt = WHITE, -1
				for _, q in (res.rackets or res.skills or {}) do
					local o = if isSkill then Tech.BY_ID[q.id] else Rackets.BY_ID[q.id]
					if o and tierOf(o.rarity) > bt then bt, best = tierOf(o.rarity), rcolor(o.rarity) end
				end
				return best
			end
			return GOLD
		end
		stepSmash(P, base, hp, colorOf)
		local w0 = now()
		while not done and now() - w0 < 10 do step() end
		if not res or not (res.rackets or res.skills) then
			-- say so inside the cutscene (the menu's own toast is hidden while it runs)
			local msg = if res and res.error then tostring(res.error) elseif not done then "The server is slow. If a pull went through, it is saved: check Loadout." else "That pull didn't go through. Nothing was spent."
			word(msg, { Size = UDim2.fromScale(0.8, 0.05), Position = UDim2.fromScale(0.5, 0.5), ZIndex = 40, stroke = 3, TextColor3 = Color3.fromHex("#ff8070") })
			hold(2.2)
			return
		end
		M.timing = { smash = now() - t0 }
		-- what was pulled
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
		local special = not isSkill and (hero.id == "horizon" or hero.id == "cupidium")
		local color = rcolor(hero.rarity)
		S.fin = hero.fin
		local m0 = now()
		stepDice(luck)
		M.timing.dice = now() - m0
		if special then
			-- Event Horizon / Cupidium keep their own convene
			S.gui.Enabled = false
			Convene.play(hero.id)
			S.gui.Enabled = true
		else
			m0 = now()
			local gates = {}
			for _, b in Luck.BASE[kind] do if b.tier <= tierOf(hero.rarity) then table.insert(gates, b.id) end end
			if #gates == 0 then gates = { hero.rarity } end
			if #list > 1 then S.streaks = newStreaks(list, best) end
			stepFlight(hero.rarity, gates, S.streaks)
			M.timing.flight = now() - m0
			m0 = now()
			setDOF(true, 9 * K)
			stepLand()
			if #list > 1 then stepTen(list, isSkill, best) end
			local orb = newOrb(CFrame.new(DAIS - V(0, 3 * K, 0)), 1.6, isSkill)
			S.orb = orb
			S.beams = newBeams(12, 11 * K, Color3.fromRGB(255, 244, 214))
			camCut(CFrame.lookAt(DAIS + V(0, 1.9 * K, 7.3 * K), DAIS + V(0, 1.3 * K, 0)), 50)
			setDOF(true, 7.3 * K)
			stepOrbRise(orb, S.beams)
			stepShakes(orb, hero, kind, luck.L)
			stepTension(orb)
			if tierOf(hero.rarity) <= 2 then stepCrack(orb, color) else stepBurst(orb, color, hero.rarity) end
			if S.oneLabel then S.oneLabel:Destroy(); S.oneLabel = nil end
			M.timing.orb = now() - m0
			M.timing.total = now() - t0
			orb.destroy()
			S.beams.destroy()
			S.orb, S.beams = nil, nil
		end
		if S.puppet then S.puppet.destroy(); S.puppet = nil end
		stepReveal(hero, isSkill)
		if #list > 1 then grid(list, isSkill) end
		S.pulled = true
		M.timing.reveal = now() - t0
		if RunService:IsStudio() then
			local parts = {}
			for k, v in M.timing do table.insert(parts, string.format("%s=%.2f", k, v)) end
			me:SetAttribute("CineTiming", table.concat(parts, " "))
		end
	end)
	if not ok then warn("[SummonCine]", err) end
	local pulled = S and S.pulled
	-- control always comes back, even if the clean-up itself fails
	local okF, errF = pcall(finish)
	if not okF then
		warn("[SummonCine] finish", errF)
		pcall(function()
			local cam = workspace.CurrentCamera
			cam.CameraType = Enum.CameraType.Custom
			for _, g in me.PlayerGui:GetChildren() do if g:IsA("ScreenGui") and g.Name ~= "SummonCine" then g.Enabled = true end end
		end)
	end
	M.running = false
	if pulled and opts.ask and not isSkill then task.spawn(function() opts.ask("showOff") end) end
end

return M
