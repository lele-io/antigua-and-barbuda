--!nonstrict
-- Makes the lobby feel alive (docs/research/alive_maps.md): small motion, particles, things that react to you, ambient sound.
-- Client only, one update loop, cheap: far / off-screen things don't animate, slow things update at 10 Hz, parts move with BulkMoveTo.
-- Works on whatever the lobby build made (Models named by their Blender model in workspace.Arena); the match arenas are left alone.
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local SoundService = game:GetService("SoundService")
local AssetService = game:GetService("AssetService")
local me = Players.LocalPlayer
local V = Vector3.new

local M = { on = false }
-- ambient sounds: uploaded audio asset ids (models/export/audio/*.wav, uploaded by the owner). Missing ids = that sound is skipped.
-- Files: wind.wav, falls.wav, bird1-3.wav, chime.wav (made by models/make_ambient.py).
M.SOUNDS = { wind = nil, falls = nil, birds = { nil, nil, nil }, chime = nil }

local S = 3
-- Storybook island (Maps.STORYBOOK, models/i2/anchors.json): portal centre, the tree's trunk base, the main island's two waterfalls
local PORTAL = V(0, 7.6, -9.55) * S -- the portal's centre (studs)
local TREE_BASE = V(-11.65, -0.24, -5.85) * S
local FALLS = { V(-10.8, 0, 14.2), V(-15.3, 0, 9.7) } -- metres; they drop to y -24
local swirl = nil -- { labels = { { label, speed } }, neon = portal part }
local makeSwirl
local root = nil
local sway = {} -- { parts, base = { CFrame }, pivot, amp, speed, phase, r (studs, for culling) }
local drift = {} -- { parts, base, speed, phase }
local bushes = {} -- { parts, base, pivot, kick = 0 }
local lights = {} -- { light, base, kind }
local portal = nil -- { parts, base, pivot, axis, light, lightBase }
local dust = nil
local foot = nil

local function partsOf(model)
	local list, base = {}, {}
	for _, p in model:GetChildren() do
		if p:IsA("BasePart") then table.insert(list, p); table.insert(base, p.CFrame) end
	end
	return list, base
end
local function onScreen(pos, r)
	local cam = workspace.CurrentCamera
	local d = (pos - cam.CFrame.Position).Magnitude
	if d < r then return true, d end
	local v, vis = cam:WorldToViewportPoint(pos)
	local s = cam.ViewportSize
	return vis and v.X > -r * 4 and v.X < s.X + r * 4 and v.Y > -r * 4 and v.Y < s.Y + r * 4, d
end

-- pieces arrive a moment after the Model (LobbyMesh decodes them): wait until the model stops growing
local function whenLoaded(model, fn)
	task.spawn(function()
		local n, still = -1, 0
		while model.Parent and still < 3 do
			task.wait(0.5)
			local c = #model:GetChildren()
			if c > 0 and c == n then still += 1 else still = 0 end
			n = c
		end
		if model.Parent then fn(model) end
	end)
end

-- the Storybook portal: a slow purple swirl (owner 2026-12-18). The portal mesh is a flat Neon arch; over it two layers of one generated
-- spiral image (EditableImage, no upload) turn opposite ways on a SurfaceGui. Made once per lobby; Rotation is the only per-frame cost.
local swirlImg = nil
local function swirlImage()
	if swirlImg then return swirlImg end
	local N = 256
	local ok, img = pcall(AssetService.CreateEditableImage, AssetService, { Size = Vector2.new(N, N) })
	if not ok or not img then return nil end
	local buf = buffer.create(N * N * 4)
	for y = 0, N - 1 do
		for x = 0, N - 1 do
			local dx, dy = (x + 0.5) / N * 2 - 1, (y + 0.5) / N * 2 - 1
			local r = math.sqrt(dx * dx + dy * dy)
			local o = (y * N + x) * 4
			if r < 1 then
				local th = math.atan2(dy, dx)
				local arm = (math.sin(th * 3 + r * 9) + 1) / 2 -- three arms winding in
				arm = arm * arm * arm
				local a = math.clamp((1 - r) * 2.2, 0, 1) * (0.18 + 0.82 * arm) * math.clamp(r * 4, 0.35, 1)
				local w = math.clamp(1 - r * 1.4, 0, 1) -- whiter toward the eye
				buffer.writeu8(buf, o, math.floor(150 + 105 * w))
				buffer.writeu8(buf, o + 1, math.floor(70 + 150 * w * arm))
				buffer.writeu8(buf, o + 2, 255)
				buffer.writeu8(buf, o + 3, math.floor(a * 255))
			end
		end
		if y % 32 == 31 then task.wait() end
	end
	img:WritePixelsBuffer(Vector2.zero, Vector2.new(N, N), buf)
	swirlImg = img
	return img
end
makeSwirl = function(model, arena)
	local neon = model:FindFirstChild("I2Shrine__portal")
	if not neon then return end
	neon.Color = Color3.fromRGB(120, 48, 200) -- dark enough that Neon keeps its hue (bright purple blooms to white)
	-- the model's portal plane stops ~0.6 m above the arch floor and the sky showed through under it (owner 2026-12-19):
	-- a copy of the plane 0.7 m lower and 1 cm behind fills the strip (a plain Neon part rendered a different purple)
	local old = neon.Parent:FindFirstChild("PortalFill")
	if old then old:Destroy() end
	local fill = neon:Clone()
	fill.Name = "PortalFill"
	fill.CFrame = neon.CFrame + V(0, -0.7, -0.01) * S
	fill.Parent = neon.Parent
	local img = swirlImage()
	local labels = {}
	if img then
		local face = Instance.new("Part")
		face.Name, face.Anchored, face.CanCollide, face.CanQuery, face.CanTouch, face.Transparency, face.CastShadow = "PortalSwirl", true, false, false, false, 1, false
		face.Size = V(4.8, 4.8, 0.05) * S
		face.CFrame = CFrame.lookAt(V(0, 8.0, -9.5) * S, V(0, 8.0, 0) * S) -- front face toward the plaza (+z)
		local sg = Instance.new("SurfaceGui")
		sg.Face, sg.LightInfluence, sg.Brightness, sg.SizingMode, sg.PixelsPerStud = Enum.NormalId.Front, 0, 1.6, Enum.SurfaceGuiSizingMode.PixelsPerStud, 24
		sg.Parent = face
		for i, q in { { 1, 0.3, 0.05 }, { 0.62, -0.5, 0.25 } } do
			local l = Instance.new("ImageLabel")
			l.BackgroundTransparency, l.AnchorPoint, l.Position, l.Size = 1, Vector2.new(0.5, 0.5), UDim2.fromScale(0.5, 0.5), UDim2.fromScale(q[1], q[1])
			l.ImageContent, l.ImageTransparency, l.ZIndex = Content.fromObject(img), q[3], i
			l.Parent = sg
			table.insert(labels, { label = l, speed = q[2] })
		end
		face.Parent = arena
	end
	swirl = { labels = labels, neon = neon, fill = fill }
end

local function scan(arena)
	swirl = nil
	table.clear(sway); table.clear(drift); table.clear(bushes); table.clear(lights)
	portal = nil
	for _, m in arena:GetDescendants() do
		if m:IsA("Model") then
			local n = m.Name
			if n == "CherryTree" or n == "I2Tree" then
				whenLoaded(m, function(model)
					local parts, base = partsOf(model)
					local pivot = model:GetPivot().Position
					local lo = math.huge
					for _, p in parts do lo = math.min(lo, p.Position.Y - p.Size.Y / 2) end
					local at = if n == "I2Tree" then CFrame.new(TREE_BASE) else CFrame.new(pivot.X, lo, pivot.Z)
					table.insert(sway, { parts = parts, base = base, pivot = at, amp = math.rad(if n == "I2Tree" then 0.6 else 0.9), speed = 0.55, phase = 0, r = 60 })
				end)
			elseif n == "I2Shrine" then
				whenLoaded(m, function(model) makeSwirl(model, arena) end)
			elseif n:match("^Bush") then
				whenLoaded(m, function(model)
					local parts, base = partsOf(model)
					local cf, size = model:GetBoundingBox()
					local b = { parts = parts, base = base, pivot = CFrame.new(cf.Position - V(0, size.Y / 2, 0)), kick = 0, phase = math.random() * 6, r = size.Magnitude }
					table.insert(bushes, b)
				end)
			elseif n:match("^Cloud") then
				whenLoaded(m, function(model)
					local parts, base = partsOf(model)
					local p = model:GetPivot().Position
					-- clouds below the plaza drift a little faster than the ones on the horizon
					table.insert(drift, { parts = parts, base = base, at = p, speed = if p.Y < 0 then 0.9 else 0.5, phase = math.random() * 100 })
				end)
			elseif n == "PortalFx" then
				whenLoaded(m, function(model)
					local parts, base = partsOf(model)
					portal = { parts = parts, base = base, centre = PORTAL }
				end)
			end
		elseif m:IsA("PointLight") then
			local c = m.Color
			table.insert(lights, { light = m, base = m.Brightness, range = m.Range, warm = c.R > c.B, phase = math.random() * 50, at = m.Parent.Position })
		end
	end
	-- dust motes drifting in the low sun over the plaza (one emitter, a few particles)
	if dust then dust:Destroy() end
	dust = Instance.new("Part")
	dust.Name, dust.Anchored, dust.CanCollide, dust.CanQuery, dust.CanTouch, dust.Transparency = "AliveDust", true, false, false, false, 1
	dust.Size, dust.CFrame = V(30, 4, 30) * S, CFrame.new(V(0, 3, 0) * S)
	local e = Instance.new("ParticleEmitter")
	e.Texture = "rbxasset://textures/particles/sparkles_main.dds"
	e.Rate, e.Lifetime, e.Speed = 4, NumberRange.new(6, 9), NumberRange.new(0.3, 0.8)
	e.SpreadAngle, e.Acceleration = Vector2.new(180, 180), V(0.15, 0.05, 0)
	e.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0), NumberSequenceKeypoint.new(0.3, 0.12), NumberSequenceKeypoint.new(1, 0) })
	e.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.3, 0.35), NumberSequenceKeypoint.new(1, 1) })
	e.Color, e.LightEmission, e.Brightness = ColorSequence.new(Color3.fromRGB(255, 226, 160)), 0.8, 2
	e.Parent = dust
	dust.Parent = arena
	-- waterfall mist at the foot of each waterfall is in the Blender model; here: the soft spray around the main island's falls
	for _, f in FALLS do
		local at = f + V(0, -22, 0)
		local p = Instance.new("Part")
		p.Anchored, p.CanCollide, p.CanQuery, p.CanTouch, p.Transparency, p.Size = true, false, false, false, 1, V(4, 2, 4) * S
		p.CFrame, p.Name = CFrame.new(at * S), "AliveMist"
		local m = Instance.new("ParticleEmitter")
		m.Texture = "rbxasset://textures/particles/smoke_main.dds"
		m.Rate, m.Lifetime, m.Speed, m.SpreadAngle = 3, NumberRange.new(3, 5), NumberRange.new(1, 2), Vector2.new(60, 60)
		m.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 4), NumberSequenceKeypoint.new(1, 10) })
		m.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.3, 0.6), NumberSequenceKeypoint.new(1, 1) })
		m.Color, m.Parent = ColorSequence.new(Color3.fromRGB(246, 240, 255)), p
		p.Parent = arena
	end
end

-- ------------------------------------------------------------------ footstep puffs (your own avatar only; others' are not worth the cost)
local function makeFoot(ch)
	local hrp = ch:WaitForChild("HumanoidRootPart", 5)
	if not hrp then return end
	local a = Instance.new("Attachment")
	a.Position, a.Name = V(0, -2.9, 0), "AliveFoot"
	a.Parent = hrp
	local e = Instance.new("ParticleEmitter")
	e.Texture, e.Enabled = "rbxasset://textures/particles/smoke_main.dds", false
	e.Lifetime, e.Speed, e.SpreadAngle = NumberRange.new(0.5, 0.8), NumberRange.new(1, 2), Vector2.new(70, 70)
	e.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.6), NumberSequenceKeypoint.new(1, 1.6) })
	e.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.55), NumberSequenceKeypoint.new(1, 1) })
	e.Color, e.Acceleration = ColorSequence.new(Color3.fromRGB(236, 214, 190)), V(0, 1, 0)
	e.Parent = a
	foot = { e = e, hrp = hrp, hum = ch:FindFirstChildOfClass("Humanoid"), t = 0 }
end
me.CharacterAdded:Connect(makeFoot)
if me.Character then task.spawn(makeFoot, me.Character) end

-- ------------------------------------------------------------------ ambient audio (Audio API: player -> wire -> emitter / output)
local audio = {}
local function wire(a, b)
	local w = Instance.new("Wire")
	w.SourceInstance, w.TargetInstance, w.Parent = a, b, a
end
local function player(id, loop, vol, parent)
	if not id then return nil end
	local p = Instance.new("AudioPlayer")
	p.Asset, p.Looping, p.Volume, p.Parent = id, loop, vol, parent
	return p
end
local function startAudio(arena)
	for _, a in audio do if a.Parent then a:Destroy() end end
	table.clear(audio)
	local out = SoundService:FindFirstChild("AliveOut")
	if not out then
		out = Instance.new("AudioDeviceOutput")
		out.Name, out.Parent = "AliveOut", SoundService
	end
	-- wind: everywhere, not positional
	local wind = player(M.SOUNDS.wind, true, 0.35, SoundService)
	if wind then wire(wind, out); wind:Play(); table.insert(audio, wind) end
	-- the main island's waterfalls: positional, heard near the plaza edge
	for _, f in FALLS do
		local at = f + V(0, -5, 0)
		local p = Instance.new("Part")
		p.Anchored, p.CanCollide, p.CanQuery, p.CanTouch, p.Transparency, p.Size, p.CFrame = true, false, false, false, 1, V(1, 1, 1), CFrame.new(at * S)
		p.Parent = arena
		local fall = player(M.SOUNDS.falls, true, 0.6, p)
		if fall then
			local em = Instance.new("AudioEmitter")
			em.Parent = p
			wire(fall, em)
			fall:Play()
			table.insert(audio, fall)
		end
	end
end
local nextBird = 4
local function birds(dt)
	nextBird -= dt
	if nextBird > 0 then return end
	nextBird = 6 + math.random() * 10 -- random, never a loop you can count
	local ids = {}
	for _, id in M.SOUNDS.birds do if id then table.insert(ids, id) end end
	if #ids == 0 or not root then return end
	local cam = workspace.CurrentCamera.CFrame
	local p = Instance.new("Part")
	p.Anchored, p.CanCollide, p.CanQuery, p.CanTouch, p.Transparency, p.Size = true, false, false, false, 1, V(1, 1, 1)
	p.CFrame = CFrame.new(cam.Position + V(math.random(-60, 60), math.random(10, 30), math.random(-60, 60)))
	p.Parent = root
	local a = player(ids[math.random(1, #ids)], false, 0.4, p)
	local em = Instance.new("AudioEmitter")
	em.Parent = p
	wire(a, em)
	a.PlaybackSpeed = 0.9 + math.random() * 0.25
	a:Play()
	task.delay(6, function() p:Destroy() end)
end

-- ------------------------------------------------------------------ the loop
local t, slow, chimeT = 0, 0, 0
local moveParts, moveCFs = {}, {}
local function push(parts, cfs)
	for i, p in parts do table.insert(moveParts, p); table.insert(moveCFs, cfs[i]) end
end
local function step(dt)
	if not M.on or not root or not root.Parent then return end
	t += dt
	table.clear(moveParts); table.clear(moveCFs)
	local cam = workspace.CurrentCamera
	local mePos = me.Character and me.Character:FindFirstChild("HumanoidRootPart") and me.Character.HumanoidRootPart.Position
	-- tree: slow two-frequency sway from the trunk base
	for _, s in sway do
		local vis = onScreen(s.pivot.Position, s.r)
		if vis and #s.parts > 0 then
			local a = math.sin(t * s.speed) * s.amp + math.sin(t * s.speed * 2.3 + 1) * s.amp * 0.35
			local b = math.cos(t * s.speed * 0.8) * s.amp * 0.6
			local rot = s.pivot * CFrame.Angles(b, 0, a) * s.pivot:Inverse()
			local cfs = {}
			for i, c in s.base do cfs[i] = rot * c end
			push(s.parts, cfs)
		end
	end
	-- bushes: still unless you brush past; then a short springy shake
	if mePos then
		for _, b in bushes do
			local d = (b.pivot.Position - mePos) * V(1, 0, 1)
			if d.Magnitude < b.r * 0.6 + 2 and b.kick < 0.3 then b.kick = 1 end
		end
	end
	for _, b in bushes do
		if b.kick > 0 then
			b.kick = math.max(0, b.kick - dt * 1.4)
			local a = math.sin(t * 22 + b.phase) * math.rad(5) * b.kick
			local rot = b.pivot * CFrame.Angles(a * 0.6, 0, a) * b.pivot:Inverse()
			local cfs = {}
			for i, c in b.base do cfs[i] = if b.kick > 0 then rot * c else c end
			push(b.parts, cfs)
		end
	end
	-- portal: the swirl turns slowly about the portal's axis (z) and breathes brighter as you walk up to it
	if portal and onScreen(portal.centre, 40) then
		local rot = CFrame.new(portal.centre) * CFrame.Angles(0, 0, t * 0.35) * CFrame.new(-portal.centre)
		local cfs = {}
		for i, c in portal.base do cfs[i] = rot * c end
		push(portal.parts, cfs)
	end
	-- the portal's swirl: two layers turning opposite ways (degrees per second), the arch's Neon breathing
	if swirl and onScreen(PORTAL, 40) then
		for _, l in swirl.labels do l.label.Rotation = (t * 57.3 * l.speed) % 360 end
	end
	-- slow things at 10 Hz: clouds, lights
	slow += dt
	if slow >= 0.1 then
		slow = 0
		for _, c in drift do
			if #c.parts > 0 then
				local off = V(math.sin((t + c.phase) * 0.02) * 6, 0, math.cos((t + c.phase) * 0.015) * 4) * c.speed
				local cfs = {}
				for i, b in c.base do cfs[i] = b + off end
				push(c.parts, cfs)
			end
		end
		local near = mePos or cam.CFrame.Position
		if swirl and swirl.neon.Parent then
			swirl.neon.Color = Color3.fromRGB(112, 44, 190):Lerp(Color3.fromRGB(150, 70, 230), (math.sin(t * 0.9) + 1) / 2)
			swirl.fill.Color = swirl.neon.Color
		end
		for _, l in lights do
			if l.light.Parent then
				if l.warm then -- lantern: gentle flame flicker
					l.light.Brightness = l.base * (0.9 + 0.1 * math.noise(t * 2.2, l.phase))
				elseif (l.at - PORTAL).Magnitude < 12 then -- the portal's glow wakes up as you come close
					local d = (near - l.at).Magnitude
					l.light.Brightness = l.base * (1 + 0.6 * math.clamp(1 - (d - 12) / 40, 0, 1)) * (0.92 + 0.08 * math.sin(t * 1.7))
				end
			end
		end
	end
	if #moveParts > 0 then workspace:BulkMoveTo(moveParts, moveCFs, Enum.BulkMoveMode.FireCFrameChanged) end
	-- footsteps: a puff every stride while running on the ground
	if foot and foot.hum and foot.hrp.Parent then
		local v = foot.hrp.AssemblyLinearVelocity * V(1, 0, 1)
		if v.Magnitude > 6 and foot.hum.FloorMaterial ~= Enum.Material.Air then
			foot.t -= dt
			if foot.t <= 0 then foot.t = 0.32; foot.e:Emit(2) end
		end
	end
	birds(dt)
	-- the portal rings softly when you walk up to it (once, then rests 20 s)
	chimeT -= dt
	if mePos and M.SOUNDS.chime and chimeT <= 0 and (mePos - PORTAL).Magnitude < 30 then
		chimeT = 20
		local a = player(M.SOUNDS.chime, false, 0.5, SoundService)
		local out = SoundService:FindFirstChild("AliveOut")
		if a and out then wire(a, out); a:Play(); task.delay(4, function() a:Destroy() end) end
	end
end
RunService.Heartbeat:Connect(step)

-- the lobby is rebuilt after each match: follow workspace.Arena
local function attach(arena)
	root = arena
	M.on = true
	task.delay(1, function() if root == arena then scan(arena); startAudio(arena) end end)
end
function M.lobby(on) -- Main: true when the lobby is up, false in a match
	M.on = on
	if on then
		local a = workspace:FindFirstChild("Arena")
		if a then attach(a) end
	end
end
return M
