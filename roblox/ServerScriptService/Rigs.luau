--!nonstrict
-- Player bodies: the player's own Roblox avatar, or a plain R15 body for bots. The server makes them once and keeps them in
-- ReplicatedStorage; each client clones and poses the ones in its match, so no body movement is ever replicated or trusted.
local Players = game:GetService("Players")
local Shared = game:GetService("ReplicatedStorage").Shared
local Rackets = require(Shared.Rackets)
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
	local net = part(m, "Strings", Vector3.new(rx * 1.75, ry * 1.8, 0.03), CFrame.new(0, 2.15, 0), accent:Lerp(Color3.new(1, 1, 1), 0.5), Enum.Material.SmoothPlastic)
	net.Transparency = 0.55
	table.insert(rest, net)
	for _, p in rest do
		local w = Instance.new("WeldConstraint")
		w.Part0, w.Part1, w.Parent = grip, p, p
	end
	return m
end

function M.create(name: string, player: Player?, racket: string, opt: any): Model
	local desc = if player then description(player.UserId) else nil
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
	if not player then
		local mark = Instance.new("Highlight")
		mark.FillTransparency, mark.OutlineColor, mark.OutlineTransparency = 1, opt.color, 0.3
		mark.DepthMode = Enum.HighlightDepthMode.Occluded
		mark.Parent = rig
	end
	rig.Parent = folder
	return rig
end
return M
