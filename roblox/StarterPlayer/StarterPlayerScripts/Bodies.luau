--!nonstrict
-- Local copies of the players' bodies: places them every frame, plays the run / idle / jump animations, and swings the racket arm
local RS = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local C = require(RS.Shared.Config)
local Cos = require(RS.Shared.Cosmetics)
local S = C.STUDS
local M = {}
M.__index = M
local ANIM = { run = "rbxassetid://913376220", idle = "rbxassetid://507766388", jump = "rbxassetid://507765000", fall = "rbxassetid://507767968" }
local RAD = math.rad

local folder = Instance.new("Folder")
folder.Name = "MatchBodies"
folder.Parent = workspace
local active = {}

local function joint(rig, partName, jointName)
	local p = rig:FindFirstChild(partName)
	local j = p and p:FindFirstChild(jointName)
	if j and (j:IsA("Motor6D") or j:IsA("AnimationConstraint")) then return j end
	for _, d in rig:GetDescendants() do if d.Name == jointName and (d:IsA("Motor6D") or d:IsA("AnimationConstraint")) then return d end end
	return nil
end

function M.new(name, info)
	local src = name and RS:WaitForChild("Bodies"):WaitForChild(name, 10)
	if not src then return nil end
	local rig = src:Clone()
	rig.Parent = folder
	local root = rig.HumanoidRootPart
	root.Anchored = true
	local hum = rig:FindFirstChildOfClass("Humanoid")
	for _, d in rig:GetDescendants() do if d:IsA("AnimationConstraint") then d.IsKinematic = true end end
	local self = setmetatable({ rig = rig, root = root, tracks = {}, mode = "", arm = 0, lean = 0, height = hum.HipHeight + root.Size.Y / 2, info = info,
		shoulder = joint(rig, "RightUpperArm", "RightShoulder"), elbow = joint(rig, "RightLowerArm", "RightElbow"), waist = joint(rig, "UpperTorso", "Waist") }, M)
	self.joints = {}
	for _, q in { { "UpperTorso", "Waist" }, { "Head", "Neck" }, { "RightUpperArm", "RightShoulder" }, { "LeftUpperArm", "LeftShoulder" }, { "RightLowerArm", "RightElbow" }, { "LeftLowerArm", "LeftElbow" }, { "RightHand", "RightWrist" }, { "LeftHand", "LeftWrist" },
		{ "RightUpperLeg", "RightHip" }, { "LeftUpperLeg", "LeftHip" }, { "RightLowerLeg", "RightKnee" }, { "LeftLowerLeg", "LeftKnee" } } do self.joints[q[2]] = joint(rig, q[1], q[2]) end
	local animator = hum:FindFirstChildOfClass("Animator") or Instance.new("Animator", hum)
	for k, id in ANIM do
		local a = Instance.new("Animation")
		a.AnimationId = id
		local ok, t = pcall(animator.LoadAnimation, animator, a)
		if ok then
			t.Priority = if k == "idle" then Enum.AnimationPriority.Idle else Enum.AnimationPriority.Movement
			t.Looped = k ~= "jump"
			self.tracks[k] = t
		end
	end
	-- a ring on the floor in the team colour, and a name tag
	local ring = Instance.new("Part")
	ring.Shape, ring.Size, ring.Color, ring.Material, ring.Transparency = Enum.PartType.Cylinder, Vector3.new(0.06, 3.4, 3.4), C.TEAM[info.team], Enum.Material.Neon, 0.55
	ring.Anchored, ring.CanCollide, ring.CanQuery, ring.CanTouch, ring.CastShadow = true, false, false, false, false
	ring.Parent = rig
	self.ring = ring
	local tag = Instance.new("BillboardGui")
	tag.Size, tag.StudsOffsetWorldSpace, tag.Adornee, tag.MaxDistance, tag.LightInfluence = UDim2.fromScale(6, 0.9), Vector3.new(0, self.height + 1.2, 0), root, 160, 0
	local label = Instance.new("TextLabel")
	label.Size, label.BackgroundTransparency, label.Text, label.TextScaled = UDim2.fromScale(1, 1), 1, info.name, true
	label.FontFace, label.TextColor3, label.TextStrokeTransparency = Font.fromEnum(Enum.Font.GothamBold), C.TEAM[info.team]:Lerp(Color3.new(1, 1, 1), 0.55), 0.4
	label.Parent = tag
	local T = Cos.TITLES[info.title or ""]
	if T then -- the title the player wears, under the name
		tag.Size, label.Size = UDim2.fromScale(7, 1.5), UDim2.fromScale(1, 0.6)
		local t = label:Clone()
		t.Text, t.Position, t.Size, t.TextColor3, t.Parent = T.name, UDim2.fromScale(0, 0.6), UDim2.fromScale(1, 0.4), Color3.fromHex(T.color), tag
	end
	tag.Parent = rig
	tag.Enabled = not info.me
	self.tag, self.tagOn = tag, not info.me
	local aura = Instance.new("ParticleEmitter")
	aura.Texture, aura.Rate, aura.Enabled, aura.Lifetime, aura.Speed = "rbxasset://textures/particles/sparkles_main.dds", 28, false, NumberRange.new(0.5, 0.9), NumberRange.new(2, 5)
	aura.Size, aura.LightEmission, aura.SpreadAngle = NumberSequence.new(0.9, 0), 0.8, Vector2.new(40, 40)
	aura.Parent = root
	self.aura = aura
	table.insert(active, self)
	return self
end
function M:play(mode, speed)
	local t = self.tracks[mode]
	if mode ~= self.mode then
		local old = self.tracks[self.mode]
		if old then old:Stop(0.12) end
		if t then t:Play(0.12) end
		self.mode = mode
	end
	if t and speed then t:AdjustSpeed(speed) end
end
-- p: { x, y, z, vx, vz, fx, fz, sw, charge } in metres. sw: 0 idle, 1 charge, 2 swing, 3 recover
function M:pose(p, dt)
	if self.cine then -- a cutscene moves the body
		self.root.CFrame = self.cine.cf
		self:play("idle", 0)
		return
	end
	self.root.CFrame = CFrame.lookAlong(Vector3.new(p.x * S, p.y * S + self.height, p.z * S), Vector3.new(p.fx, 0, p.fz))
	self.ring.CFrame = CFrame.new(p.x * S, 0.08, p.z * S) * CFrame.Angles(0, 0, math.pi / 2)
	local v = math.sqrt(p.vx ^ 2 + p.vz ^ 2)
	if p.y > 0.08 then self:play(if self.lastY and p.y < self.lastY then "fall" else "jump") elseif v > 0.6 then
		local back = p.vx * p.fx + p.vz * p.fz < -0.3 * v
		self:play("run", v * S / 15 * (if back then -1 else 1))
	else self:play("idle", 1) end
	self.lastY = p.y
	-- arm: -1 pulled back behind the head, 0 ready, 1 followed through
	if p.sw ~= self.sw then self.sw, self.swT = p.sw, 0 end
	self.swT += dt
	local goal, rate = 0, 12
	if p.sw == 1 then goal, rate = -0.45 - 0.55 * p.charge, 14 elseif p.sw == 2 then goal, rate = 1, 34 elseif p.sw == 3 then goal, rate = 0.7, 10 end
	self.arm += (goal - self.arm) * (1 - math.exp(-rate * dt))
	self.busy = p.sw ~= 0 or math.abs(self.arm) > 0.05
end
function M:applyArm()
	if self.cine then
		for n, j in self.joints do j.Transform = j.Transform:Lerp(self.cine.j[n] or CFrame.identity, self.cine.w) end
		return
	end
	local a = self.arm
	if not self.shoulder then return end
	-- ready: racket up in front. Charge lifts the arm over the shoulder, the swing brings it down across the body.
	local up = if a < 0 then 70 - a * 110 else 70 - a * 35
	local out = if a < 0 then 12 - a * 22 else 12 - a * 45
	local rest = if self.busy then 1 else 0.55
	local pose = CFrame.Angles(RAD(up), 0, RAD(out))
	self.shoulder.Transform = self.shoulder.Transform:Lerp(pose, rest)
	if self.elbow then self.elbow.Transform = self.elbow.Transform:Lerp(CFrame.Angles(RAD(if a < 0 then 45 - a * 55 else 45 - a * 40), 0, 0), rest) end
	if self.waist and self.busy then self.waist.Transform *= CFrame.Angles(0, RAD(-a * 22), 0) end
end
-- Cupid's Arrow: the racket head grows (k = 3) or goes back (k = 1)
function M:bigRacket(k)
	local rk = self.rig:FindFirstChild("Racket")
	if not rk or not rk.PrimaryPart then return end
	local g = rk.PrimaryPart
	for _, p in rk:GetChildren() do
		if not p:IsA("BasePart") or p == g or p.Name == "Shaft" then continue end
		local w = p:FindFirstChildOfClass("WeldConstraint")
		local home = p:GetAttribute("Home") or g.CFrame:ToObjectSpace(p.CFrame)
		local size = p:GetAttribute("HomeSize") or p.Size
		p:SetAttribute("Home", home); p:SetAttribute("HomeSize", size)
		if w then w.Enabled = false end
		p.Size = size * k
		local y0 = 1.35 -- the throat: the head grows away from it
		p.CFrame = g.CFrame * (CFrame.new(home.X * k, y0 + (home.Y - y0) * k, home.Z * k) * home.Rotation)
		if w then w.Enabled = true end
	end
end
function M:glow(color)
	self.aura.Enabled = color ~= nil
	if color then self.aura.Color = ColorSequence.new(color) end
end
-- A see-through copy of this body in its current pose
local function ghost(self, color, t)
	local g = Instance.new("Model")
	local root
	for _, d in self.rig:GetDescendants() do
		if d:IsA("BasePart") and d ~= self.ring and d.Transparency < 0.9 or d == self.root then
			local p = d:Clone()
			for _, k in p:GetDescendants() do if not k:IsA("DataModelMesh") then k:Destroy() end end
			p.Anchored, p.Material, p.Color, p.LocalTransparencyModifier, p.CastShadow = true, Enum.Material.Neon, color, 0, false
			if p:IsA("MeshPart") then p.TextureID = "" end
			local m = p:FindFirstChildOfClass("SpecialMesh")
			if m then m.TextureId = "" end
			p.Transparency = if d == self.root then 1 else t
			p.Parent = g
			if d == self.root then root = p end
		end
	end
	g.PrimaryPart = root
	return g
end
function M:spirit(color, k)
	local g = ghost(self, color, 0.45)
	g:ScaleTo(k)
	g.Parent = workspace
	return g
end
function M:after(color, life)
	local g = ghost(self, color, 0.55)
	g.Parent = workspace
	for _, p in g:GetChildren() do if p.Transparency < 1 then game:GetService("TweenService"):Create(p, TweenInfo.new(life), { Transparency = 1 }):Play() end end
	game:GetService("Debris"):AddItem(g, life)
end
local tagsOn = true
function M.tags(on) -- no name tags in cutscenes
	if tagsOn == on then return end
	tagsOn = on
	for _, b in active do b.tag.Enabled = on and b.tagOn end
end
function M:hide(on)
	if self.hidden == on then return end
	self.hidden = on
	for _, d in self.rig:GetDescendants() do
		if d:IsA("BasePart") and not d:FindFirstAncestor("Racket") and d ~= self.ring then d.LocalTransparencyModifier = if on then 1 else 0 end
	end
end
function M:destroy()
	local i = table.find(active, self)
	if i then table.remove(active, i) end
	self.rig:Destroy()
end
RunService.PreSimulation:Connect(function() for _, b in active do b:applyArm() end end)
return M
