--!nonstrict
-- Player bodies: the player's own Roblox avatar, or a plain R15 body for bots. The server makes them once and keeps them in
-- ReplicatedStorage; each client clones and poses the ones in its match, so no body movement is ever replicated or trusted.
local Players = game:GetService("Players")
local Shared = game:GetService("ReplicatedStorage").Shared
local Rackets = require(Shared.Rackets)
local C = require(Shared.Config)
local Bosses = require(Shared.Data.BossData)
local M = {}
local folder = Instance.new("Folder")
folder.Name = "Bodies"; folder.Parent = game:GetService("ReplicatedStorage")
local cache: { [number]: HumanoidDescription } = {}

local function description(userId: number?): HumanoidDescription?
	if not userId or userId <= 0 then return nil end
	if cache[userId] then return cache[userId] end
	for i = 1, 3 do
		local ok, d = pcall(function() return Players:GetHumanoidDescriptionFromUserIdAsync(userId) end)
		if ok and d then cache[userId] = d; return d end
		task.wait(i)
	end
	return nil
end
Players.PlayerRemoving:Connect(function(p) cache[p.UserId] = nil end)

local function part(parent, name, size, cf, color, material)
	local p = Instance.new("Part")
	p.Name, p.Size, p.CFrame, p.Color, p.Material = name, size, cf, color, material or Enum.Material.SmoothPlastic
	p.CanCollide, p.CanQuery, p.CanTouch, p.Massless, p.Anchored = false, false, false, true, false
	p.TopSurface, p.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
	p.Parent = parent
	return p
end
-- A racket built from parts: handle, throat, oval head, strings
function M.racket(id: string): Model
	local r = Rackets.BY_ID[id] or Rackets.BY_ID.practice
	local frame, accent = Color3.fromHex(r.frame), Color3.fromHex(r.accent)
	local tier = Rackets.RARITY[r.rarity].tier
	local mat = if tier >= 5 then Enum.Material.Neon elseif tier >= 3 then Enum.Material.Metal else Enum.Material.SmoothPlastic
	local m = Instance.new("Model")
	m.Name = "Racket"
	local grip = part(m, "Grip", Vector3.new(0.22, 1, 0.22), CFrame.new(), Color3.fromHex("#2b2622"), Enum.Material.Fabric)
	m.PrimaryPart = grip
	local rest = { part(m, "Shaft", Vector3.new(0.14, 0.9, 0.14), CFrame.new(0, 0.95, 0), frame, mat) }
	local n, rx, ry = 14, 0.62, 0.8
	for i = 1, n do
		local a, b = (i - 1) / n * math.pi * 2, i / n * math.pi * 2
		local p0, p1 = Vector3.new(math.cos(a) * rx, 2.15 + math.sin(a) * ry, 0), Vector3.new(math.cos(b) * rx, 2.15 + math.sin(b) * ry, 0)
		table.insert(rest, part(m, "Rim", Vector3.new(0.13, 0.13, (p1 - p0).Magnitude + 0.06), CFrame.lookAt((p0 + p1) / 2, p1), if i % 2 == 0 and tier >= 1 then accent else frame, mat))
	end
	if id == "horizon" then
		-- a black hole where the strings would be: black ball, bright discs, violet shards
		local black = part(m, "Hole", Vector3.new(0.74, 0.74, 0.3), CFrame.new(0, 2.15, 0), Color3.new(), Enum.Material.Neon)
		black.Shape = Enum.PartType.Block
		local s = Instance.new("SpecialMesh"); s.MeshType = Enum.MeshType.Sphere; s.Parent = black
		table.insert(rest, black)
		for i, q in { { 1.5, "#4a1a9a", 0.45 }, { 1.22, "#c77dff", 0.25 }, { 0.98, "#ffe0b0", 0 } } do
			local d = part(m, "Disc", Vector3.new(0.03 + i * 0.015, q[1], q[1]), CFrame.new(0, 2.15, 0) * CFrame.Angles(0, math.pi / 2, 0) * CFrame.Angles(0, 0, 0.12), Color3.fromHex(q[2]), Enum.Material.Neon)
			d.Shape, d.Transparency = Enum.PartType.Cylinder, q[3]
			table.insert(rest, d)
		end
		for i = 1, 6 do
			local a = i / 6 * math.pi * 2
			table.insert(rest, part(m, "Shard", Vector3.new(0.1, 0.34, 0.1), CFrame.new(math.cos(a) * 0.82, 2.15 + math.sin(a) * 1, 0) * CFrame.Angles(0, 0, a - math.pi / 2), Color3.fromHex("#b04aff"), Enum.Material.Neon))
		end
	elseif id == "cupidium" then
		-- a golden bow with a heart for a head and an arrow on the string
		local gold, pink = Color3.fromHex("#ffd25c"), Color3.fromHex("#ff5c9a")
		for _, q in { { -0.2, 2.35, 0.62 }, { 0.2, 2.35, -0.62 } } do
			local h = part(m, "Heart", Vector3.new(0.56, 0.95, 0.2), CFrame.new(q[1], q[2] - 0.12, 0) * CFrame.Angles(0, 0, q[3]), pink, Enum.Material.Neon)
			h.Transparency = 0.25
			local s = Instance.new("SpecialMesh"); s.MeshType = Enum.MeshType.Sphere; s.Parent = h
			table.insert(rest, h)
		end
		for _, e in { -1, 1 } do
			for i = 1, 5 do table.insert(rest, part(m, "Wing", Vector3.new(0.09, 0.5 - i * 0.05, 0.05), CFrame.new(e * (0.68 + i * 0.07), 2.35 + i * 0.06, 0) * CFrame.Angles(0, 0, -e * (0.5 + i * 0.22)) * CFrame.new(0, 0.2, 0), Color3.fromHex("#fff4d8"), Enum.Material.Neon)) end
		end
		table.insert(rest, part(m, "Arrow", Vector3.new(0.07, 2.1, 0.07), CFrame.new(0, 2.2, 0.16), gold, Enum.Material.Metal))
		for _, e in { -1, 1 } do table.insert(rest, part(m, "Tip", Vector3.new(0.07, 0.3, 0.07), CFrame.new(e * 0.08, 3.18, 0.16) * CFrame.Angles(0, 0, e * 0.65), gold, Enum.Material.Metal)) end
	end
	local net = part(m, "Strings", Vector3.new(rx * 1.75, ry * 1.8, 0.03), CFrame.new(0, 2.15, 0), accent:Lerp(Color3.new(1, 1, 1), 0.5), Enum.Material.SmoothPlastic)
	net.Transparency = 0.55
	table.insert(rest, net)
	for _, p in rest do
		local w = Instance.new("WeldConstraint")
		w.Part0, w.Part1, w.Parent = grip, p, p
	end
	return m
end

-- What a body looks like, from a match list entry
function M.look(q)
	local boss = q.boss and Bosses.bosses[q.boss]
	return { color = if boss then Color3.fromHex(boss.c1) else C.TEAM[q.team], skin = (boss and boss.skin) or q.skin, legs = boss and boss.c2,
		scale = (boss and math.min(boss.scale, 1.8)) or q.scale, noRacket = (boss and boss.hands ~= nil) or q.wall }
end
function M.create(name: string, userId: number?, racket: string, opt: any): Model
	local desc = if userId then description(userId) else nil
	if not desc then
		desc = Instance.new("HumanoidDescription")
		local skin = Color3.fromHex(opt.skin or "#e8b48f")
		desc.HeadColor, desc.LeftArmColor, desc.RightArmColor = skin, skin, skin
		desc.TorsoColor, desc.LeftLegColor, desc.RightLegColor = opt.color, Color3.fromHex(opt.legs or "#2a2a33"), Color3.fromHex(opt.legs or "#2a2a33")
	end
	local ok, rig = pcall(function() return Players:CreateHumanoidModelFromDescriptionAsync(desc, Enum.HumanoidRigType.R15) end)
	if not ok then
		-- an avatar item failed to load: use a plain body
		rig = Players:CreateHumanoidModelFromDescriptionAsync(Instance.new("HumanoidDescription"), Enum.HumanoidRigType.R15)
	end
	rig.Name = name
	local hum = rig:FindFirstChildOfClass("Humanoid")
	hum.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
	hum.EvaluateStateMachine = false
	for _, s in rig:GetDescendants() do
		if s:IsA("LuaSourceContainer") then s:Destroy()
		elseif s:IsA("BasePart") then s.CanCollide, s.CanQuery, s.CanTouch, s.Massless = false, false, false, true end
	end
	if opt.scale and opt.scale ~= 1 then rig:ScaleTo(rig:GetScale() * opt.scale) end
	local root = rig:FindFirstChild("HumanoidRootPart")
	root.Anchored = true
	rig.PrimaryPart = root
	local hand = rig:FindFirstChild("RightHand")
	if hand and not opt.noRacket then
		local rk = M.racket(racket)
		if opt.scale then rk:ScaleTo(opt.scale) end
		local grip = hand:FindFirstChild("RightGripAttachment")
		local at = hand.CFrame * (if grip then grip.CFrame else CFrame.new(0, -0.15, 0)) * CFrame.Angles(math.rad(-90), 0, 0) * CFrame.new(0, 0.3, 0)
		rk:PivotTo(at)
		local w = Instance.new("WeldConstraint")
		w.Part0, w.Part1, w.Parent = hand, rk.PrimaryPart, rk
		rk.Parent = rig
	end
	if not userId then
		local mark = Instance.new("Highlight")
		mark.FillTransparency, mark.OutlineColor, mark.OutlineTransparency = 1, opt.color, 0.3
		mark.DepthMode = Enum.HighlightDepthMode.Occluded
		mark.Parent = rig
	end
	rig.Parent = folder
	return rig
end
return M
