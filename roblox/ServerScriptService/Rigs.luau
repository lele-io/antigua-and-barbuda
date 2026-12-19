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

local RacketBuild = require(Shared.RacketBuild)
-- A racket built from parts (Shared/RacketBuild.luau)
function M.racket(id: string): Model return RacketBuild.build(id) end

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
