--!nonstrict
-- Shuttle model, trail, hit bursts, landing marker, screen shake, and sounds
local Debris = game:GetService("Debris")
local TweenService = game:GetService("TweenService")
local SoundService = game:GetService("SoundService")
local C = require(game:GetService("ReplicatedStorage").Shared.Config)
local S = C.STUDS
local M = { shake = 0, shakeK = 1, volume = 0.7, amount = 1 }
local folder = Instance.new("Folder")
folder.Name = "Effects"
folder.Parent = workspace

local function part(size, color, mat, shape)
	local p = Instance.new("Part")
	p.Size, p.Color, p.Material, p.Anchored = size, color, mat or Enum.Material.SmoothPlastic, true
	p.CanCollide, p.CanQuery, p.CanTouch, p.CastShadow = false, false, false, false
	if shape then p.Shape = shape end
	p.Parent = folder
	return p
end
-- ------------------------------------------------------------------ shuttle
local WHITE = Color3.new(1, 1, 1)
function M.newShuttle(ghost)
	local m = { parts = {} }
	local cork = part(Vector3.new(0.5, 0.5, 0.5), Color3.fromHex("#fff3d8"), Enum.Material.SmoothPlastic, Enum.PartType.Ball)
	m.cork = cork
	table.insert(m.parts, { cork, CFrame.new() })
	for i = 1, 8 do -- feathers: thin blades that open into a skirt
		local a = i / 8 * math.pi * 2
		local f = part(Vector3.new(0.24, 0.05, 0.85), WHITE, Enum.Material.SmoothPlastic)
		table.insert(m.parts, { f, CFrame.Angles(0, 0, a) * CFrame.new(0, 0.26, 0.55) * CFrame.Angles(math.rad(-20), 0, 0) })
	end
	local a0, a1 = Instance.new("Attachment"), Instance.new("Attachment")
	a0.Position, a1.Position = Vector3.new(0, 0.24, 0), Vector3.new(0, -0.24, 0)
	a0.Parent, a1.Parent = cork, cork
	local trail = Instance.new("Trail")
	trail.Attachment0, trail.Attachment1, trail.Lifetime, trail.FaceCamera, trail.LightEmission = a0, a1, 0.32, true, 0.4
	trail.WidthScale, trail.Transparency = NumberSequence.new(1, 0), NumberSequence.new(0.1, 1)
	trail.Parent = cork
	m.trail = trail
	function m.set(pos, vel, alpha)
		local cf = if vel.Magnitude > 0.5 then CFrame.lookAlong(pos, vel) else CFrame.lookAlong(pos, Vector3.new(0.01, -1, 0))
		for _, p in m.parts do
			p[1].CFrame = cf * p[2]
			p[1].Transparency = alpha or (if ghost then 0.35 else 0)
		end
		trail.Enabled = vel.Magnitude > 0.5 and (alpha or 0) < 0.5
	end
	function m.color(c) trail.Color = ColorSequence.new(c) end
	function m.destroy() for _, p in m.parts do p[1]:Destroy() end end
	m.color(Color3.fromHex("#ff9a4d"))
	return m
end
-- flat rings on the floor
local function ring(color, r, trans)
	local p = part(Vector3.new(0.06, r * 2 * S, r * 2 * S), color, Enum.Material.Neon, Enum.PartType.Cylinder)
	p.Transparency = trans
	return p
end
local FLAT = CFrame.Angles(0, 0, math.pi / 2)
M.shadow, M.marker, M.markerDot = ring(WHITE, 0.22, 0.4), ring(Color3.fromHex("#ff5a4a"), 0.55, 0.45), ring(WHITE, 0.14, 0.1)
function M.place(p, x, z, on)
	p.CFrame = if on then CFrame.new(x * S, 0.07, z * S) * FLAT else CFrame.new(0, -500, 0)
end

for _, p in { M.shadow, M.marker, M.markerDot } do M.place(p, 0, 0, false) end

-- ------------------------------------------------------------------ bursts
function M.burst(pos, color, n, speed, size, life)
	local at = Instance.new("Attachment")
	at.Position = pos
	at.Parent = workspace.Terrain
	local e = Instance.new("ParticleEmitter")
	e.Texture, e.Enabled, e.Color = "rbxasset://textures/particles/sparkles_main.dds", false, ColorSequence.new(color)
	e.Lifetime, e.Speed, e.Size = NumberRange.new((life or 0.4) * 0.6, life or 0.4), NumberRange.new(speed * 0.4, speed), NumberSequence.new(size or 0.8, 0)
	e.SpreadAngle, e.LightEmission, e.Drag = Vector2.new(180, 180), 0.7, 4
	e.Parent = at
	e:Emit(math.ceil(n * M.amount))
	Debris:AddItem(at, 1.5)
end
function M.shock(pos, color, r, flat)
	local p = part(Vector3.new(0.12, 1, 1), color, Enum.Material.Neon, Enum.PartType.Cylinder)
	p.Transparency = 0.35
	p.CFrame = if flat then CFrame.new(pos) * FLAT else CFrame.new(pos) * CFrame.Angles(0, math.pi / 2, 0)
	TweenService:Create(p, TweenInfo.new(0.35, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), { Size = Vector3.new(0.05, r * 2, r * 2), Transparency = 1 }):Play()
	Debris:AddItem(p, 0.4)
end
function M.pillar(pos, color)
	local p = part(Vector3.new(40, 5, 5), color, Enum.Material.Neon, Enum.PartType.Cylinder)
	p.CFrame, p.Transparency = CFrame.new(pos + Vector3.new(0, 20, 0)) * FLAT, 0.4
	TweenService:Create(p, TweenInfo.new(0.7), { Size = Vector3.new(40, 0.2, 0.2), Transparency = 1 }):Play()
	Debris:AddItem(p, 0.8)
	M.shock(pos + Vector3.new(0, 0.2, 0), color, 14, true)
	M.burst(pos + Vector3.new(0, 3, 0), color, 40, 26, 1.4, 0.8)
end
function M.kick(k) M.shake = math.min(1, M.shake + k * M.shakeK) end

-- ------------------------------------------------------------------ sounds. Only files that ship with Roblox, so nothing has to be uploaded.
local FILE = { jump = "action_jump.mp3", land = "action_jump_land.mp3", boom = "impact_explosion_03.mp3", water = "impact_water.mp3", step = "action_footsteps_plastic.mp3", tick = "volume_slider.ogg", fall = "action_falling.ogg" }
-- name -> { file, speed, volume, start (s), length (s) }
local CUE = {
	hit = { "land", 2.3, 0.8 }, power = { "land", 1.7, 1 }, smash = { "boom", 2.6, 0.5, 0, 0.7 }, smash2 = { "land", 1.2, 1 }, serve = { "land", 2.6, 0.6 }, perfect = { "tick", 2.2, 0.8 }, swing = { "jump", 2.4, 0.25 },
	dash = { "jump", 1.7, 0.4 }, jump = { "jump", 1.15, 0.35 }, land = { "land", 1, 0.3 }, floor = { "land", 0.8, 0.6 }, ui = { "tick", 1.4, 0.5 }, win = { "tick", 1, 0.9 }, lose = { "tick", 0.55, 0.9 },
	skill = { "water", 1.9, 0.45, 0, 0.8 }, awaken = { "boom", 0.75, 0.7 }, rally = { "tick", 1, 0.35 }, summon = { "water", 1.2, 0.5 }, rare = { "boom", 1.5, 0.4 }, coin = { "tick", 2.6, 0.55 },
}
local pool = {}
function M.sound(name, pitch, vol)
	local q = CUE[name]
	if not q or M.volume <= 0 then return end
	local list = pool[name] or {}
	pool[name] = list
	local s
	for _, o in list do if not o.IsPlaying then s = o; break end end
	if not s then
		if #list >= 5 then return end
		s = Instance.new("Sound")
		s.SoundId, s.Name = "rbxasset://sounds/" .. FILE[q[1]], name
		s.Parent = SoundService
		table.insert(list, s)
	end
	s.Volume, s.PlaybackSpeed, s.TimePosition = math.min(1, q[3] * (vol or 1)) * M.volume, q[2] * (pitch or 1), q[4] or 0
	s:Play()
	if q[5] then task.delay(q[5], function() s:Stop() end) end
end
local PENTA = { 0, 2, 4, 7, 9 }
-- one pentatonic step per shot of the rally, climbing
function M.note(n)
	n = math.min(n, 14)
	M.sound("rally", 2 ^ ((PENTA[n % 5 + 1] + 12 * (n // 5)) / 12) * 0.8)
end
return M
