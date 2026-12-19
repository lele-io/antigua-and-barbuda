--!nonstrict
-- Walk view in the lobby (brief section 16): your own avatar walks the islands with the normal Roblox controls and camera.
-- Menu view = the fixed menu shot; switching tweens the camera 0.6 s between the two. The server anchors the avatar in the menu view.
-- Also: "in menu" tags over avatars of players in the menu, other avatars hidden while you play a match, the lift HUD.
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Net = require(Shared.Net)
local Map = require(Shared.LobbyMap)
local Kit = require(script.Parent.Kit)
local LobbyWorld = require(script.Parent.LobbyWorld)
local me = Players.LocalPlayer

local M = { view = "menu", inMatch = false }
local SWITCH = 0.6
local blend = 0 -- 0 = menu shot, 1 = following the avatar
local tween = nil -- { from, to, t }
local controls = nil
local function getControls()
	if controls then return controls end
	local pm = me:WaitForChild("PlayerScripts"):FindFirstChild("PlayerModule")
	if pm then
		local ok, mod = pcall(require, pm)
		if ok then controls = mod:GetControls() end
	end
	return controls
end
local function canMove(on)
	local c = getControls()
	if c then if on then c:Enable() else c:Disable() end end
end

-- where the follow camera sits: behind and above the avatar, looking where it looks
local function followCF()
	local ch = me.Character
	local hrp = ch and ch:FindFirstChild("HumanoidRootPart")
	if not hrp then return nil end
	local look = hrp.CFrame.LookVector * Vector3.new(1, 0, 1)
	if look.Magnitude < 0.01 then look = Vector3.new(0, 0, -1) end
	local head = hrp.Position + Vector3.new(0, 4.5, 0)
	return CFrame.lookAt(head - look.Unit * 14 + Vector3.new(0, 4, 0), head)
end

-- called by Play.frame while no match runs. menuCF = this frame's menu shot. Returns true when the walk camera owns the frame.
function M.frame(dt, cam, menuCF)
	if tween then
		tween.t = math.min(1, tween.t + dt / SWITCH)
		local k = TweenService:GetValue(tween.t, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut)
		local target = followCF() or menuCF
		local a, b = if tween.to == 1 then menuCF else target, if tween.to == 1 then target else menuCF
		if tween.from then a = tween.from end
		cam.CameraType = Enum.CameraType.Scriptable
		cam.CFrame = a:Lerp(b, k)
		cam.FieldOfView = 50 + (70 - 50) * (if tween.to == 1 then k else 1 - k)
		if tween.t >= 1 then
			blend, tween = tween.to, nil
			if blend == 1 then
				local hum = me.Character and me.Character:FindFirstChildOfClass("Humanoid")
				cam.CameraType = Enum.CameraType.Custom
				cam.CameraSubject = hum
				cam.FieldOfView = 70
			end
		end
		return true
	end
	if blend == 1 then
		if cam.CameraType ~= Enum.CameraType.Custom then
			cam.CameraType = Enum.CameraType.Custom
			cam.CameraSubject = me.Character and me.Character:FindFirstChildOfClass("Humanoid")
		end
		return true
	end
	return false
end

function M.setView(v)
	if v == M.view then return end
	M.view = v
	local cam = workspace.CurrentCamera
	tween = { to = if v == "walk" then 1 else 0, t = 0, from = if v == "menu" and blend == 1 then cam.CFrame else nil }
	canMove(v == "walk")
	task.spawn(Net.Action.InvokeServer, Net.Action, "view", v)
end

-- a match takes the camera; when it ends we come back to the view we left
function M.match(on)
	M.inMatch = on
	if on then
		tween, blend = nil, 0
		canMove(false)
	else
		task.spawn(Net.Action.InvokeServer, Net.Action, "lobbyBack")
		if M.view == "walk" then blend, tween = 0, { to = 1, t = 0.5 }; canMove(true) end
	end
	M.refreshAvatars()
end

-- ------------------------------------------------------------------ other avatars: hidden in matches, "in menu" tag
local function setHidden(ch, hide)
	for _, d in ch:GetDescendants() do
		if d:IsA("BasePart") or d:IsA("Decal") then d.LocalTransparencyModifier = if hide then 1 else 0 end
	end
	local tag = ch:FindFirstChild("RR_InMenu")
	if tag then tag.Enabled = not hide and tag.Enabled end
end
local function tagOf(p)
	local ch = p.Character
	local head = ch and ch:FindFirstChild("Head")
	if not head then return nil end
	local tag = ch:FindFirstChild("RR_InMenu")
	if not tag then
		tag = Instance.new("BillboardGui")
		tag.Name, tag.Size, tag.StudsOffset, tag.AlwaysOnTop, tag.MaxDistance = "RR_InMenu", UDim2.fromOffset(110, 30), Vector3.new(0, 3.2, 0), false, 120
		tag.Adornee = head
		local t = Instance.new("TextLabel")
		t.Size, t.BackgroundColor3, t.BackgroundTransparency, t.Text = UDim2.fromScale(1, 1), Color3.fromRGB(34, 28, 56), 0.15, "in menu"
		t.TextColor3, t.TextScaled, t.FontFace = Color3.fromRGB(255, 233, 176), true, Font.new("rbxasset://fonts/families/GothamSSm.json", Enum.FontWeight.Heavy)
		local c = Instance.new("UICorner"); c.CornerRadius = UDim.new(0.5, 0); c.Parent = t
		local pad = Instance.new("UIPadding"); pad.PaddingTop, pad.PaddingBottom = UDim.new(0.15, 0), UDim.new(0.15, 0); pad.Parent = t
		t.Parent = tag
		tag.Parent = ch
	end
	return tag
end
function M.refreshAvatars()
	for _, p in Players:GetPlayers() do
		local ch = p.Character
		if not ch then continue end
		local hide = M.inMatch or (p ~= me and p:GetAttribute("InMatch") == true)
		setHidden(ch, hide)
		local tag = tagOf(p)
		if tag then tag.Enabled = not hide and p ~= me and p:GetAttribute("InMenu") == true end
	end
end
local function watch(p)
	p:GetAttributeChangedSignal("InMenu"):Connect(M.refreshAvatars)
	p:GetAttributeChangedSignal("InMatch"):Connect(M.refreshAvatars)
	p.CharacterAdded:Connect(function(ch)
		ch:WaitForChild("Head", 5)
		M.refreshAvatars()
		if p == me then canMove(M.view == "walk" and not M.inMatch) end
	end)
end
for _, p in Players:GetPlayers() do watch(p) end
Players.PlayerAdded:Connect(watch)

-- ------------------------------------------------------------------ lift HUD: what you're waiting for, countdown, Leave
local gui = Instance.new("ScreenGui")
gui.Name, gui.ResetOnSpawn, gui.IgnoreGuiInset, gui.DisplayOrder = "LiftHud", false, false, 5
local box = Instance.new("Frame")
box.AnchorPoint, box.Position, box.Size = Vector2.new(0.5, 0), UDim2.new(0.5, 0, 0, 70), UDim2.fromOffset(330, 140)
box.BackgroundColor3, box.BackgroundTransparency, box.Visible = Color3.fromRGB(28, 22, 48), 0.1, false
Instance.new("UICorner", box).CornerRadius = UDim.new(0, 14)
local stroke = Instance.new("UIStroke"); stroke.Color, stroke.Thickness = Color3.fromRGB(125, 255, 184), 2; stroke.Parent = box
local line1 = Instance.new("TextLabel")
line1.BackgroundTransparency, line1.Position, line1.Size, line1.TextScaled = 1, UDim2.fromOffset(14, 8), UDim2.new(1, -28, 0, 30), true
line1.TextColor3, line1.FontFace, line1.TextXAlignment = Color3.new(1, 1, 1), Font.new("rbxasset://fonts/families/GothamSSm.json", Enum.FontWeight.Heavy), Enum.TextXAlignment.Left
line1.Parent = box
local line2 = line1:Clone()
line2.Position, line2.Size, line2.TextColor3 = UDim2.fromOffset(14, 42), UDim2.new(1, -28, 0, 28), Color3.fromRGB(255, 214, 120)
line2.Parent = box
local leave = Kit.button("Leave", "dark", function() task.spawn(Net.Action.InvokeServer, Net.Action, "liftLeave") end,
	{ AnchorPoint = Vector2.new(1, 1), Position = UDim2.new(1, -12, 1, -10), Size = UDim2.fromOffset(110, 48), Parent = box })
-- the Storybook PLAY pad is the 1v1 lift: every other mode is one click away (Main sets openPlay = Menu.open("play"))
M.openPlay = nil
Kit.button("All modes", "main", function() if M.openPlay then M.openPlay() end end,
	{ AnchorPoint = Vector2.new(0, 1), Position = UDim2.new(0, 12, 1, -10), Size = UDim2.fromOffset(170, 48), Parent = box })
box.Parent = gui
gui.Parent = me:WaitForChild("PlayerGui")

local mine = nil
function M.lift(msg)
	LobbyWorld.setLift(msg)
	local here = false
	for _, n in msg.names do if n.id == me.UserId then here = true end end
	if here then
		mine = msg.id
		local q = Map.LIFT_BY[msg.id]
		line1.Text = q.label .. " · " .. q.sub
		line2.Text = if msg.left then `Starting in {msg.left}` else "Waiting for players"
		box.Visible = not M.inMatch
	elseif mine == msg.id then
		mine, box.Visible = nil, false
	end
end
function M.liftGo(msg)
	LobbyWorld.launch(msg.id)
	mine, box.Visible = nil, false
end
-- signs need the current state once (players already on lifts when you join)
task.spawn(function()
	local ok, out = pcall(Net.Action.InvokeServer, Net.Action, "lifts")
	if ok and type(out) == "table" and out.lifts then
		task.wait(2) -- the lobby builds first
		for _, l in out.lifts do LobbyWorld.setLift(l) end
	end
end)
RunService.Heartbeat:Connect(function() if box.Visible and M.inMatch then box.Visible = false end end)
return M
