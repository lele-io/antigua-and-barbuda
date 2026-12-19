--!nonstrict
-- Storybook island hooks (owner 2026-12-18): the IslandGuide pads and the portal open the real menus in the walk view, and the TOP PLAYERS
-- board shows the real leaderboard. The PLAY pad is the 1v1 vs bots lift (server Lobby.luau: its countdown, Leave and "All modes").
--   court pad -> Play, Casual (there is no separate practice mode: casual vs bots is the practice)
--   SHOP stall -> Summon (tickets are bought there) · EVENTS stall -> Events · TRADE stall -> Social, Trade · portal -> Summon
-- A pad fires once when you step on it and again only after you step off.
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Net = require(Shared.Net)
local C = require(Shared.Config)
local IslandGuide = require(script.Parent.IslandGuide)
local me = Players.LocalPlayer
local S = C.STUDS
local V = Vector3.new

local M = {}
local OPEN = { practice = { "play", "Casual" }, shop = { "summon" }, events = { "events" }, trade = { "social", "Trade" } }
local PORTAL = { at = V(0, 0, -8.7), r = 2.6, minY = 2.6 } -- stand on the shrine landing in front of the portal (metres)
local inside = {} -- key -> true while you stand on it

local Menu, Walk = nil, nil
local function hit(pos, at, r, minY)
	local d = (pos - at) * V(1, 0, 1)
	if d.Magnitude > r then return false end
	if minY then return pos.Y >= minY end
	return math.abs(pos.Y - at.Y) < 3
end
-- the floating signs are for walking around: in the menu view they stacked up over the shot (the menu has its own buttons).
-- Up close a sign fades out (the stall plaques and the glowing pad say the same): at the spawn the three stall signs, a few metres
-- away, filled the top left of the screen on top of each other.
local boards = nil -- { {gui, anchor, near (studs)} }
local function signs(on)
	if not boards then
		local arena = workspace:FindFirstChild("Arena")
		local g = arena and arena:FindFirstChild("IslandGuide", true)
		if not g then return end
		boards = {}
		for _, b in g:GetDescendants() do
			if b:IsA("BillboardGui") and b.Adornee then
				local key = b.Adornee.Name:gsub("^Sign_", "")
				local near = 0
				for _, s in IslandGuide.SPOTS do if s.key == key and s.size < 4 then near = 16 * S end end -- stall signs only (their plaques carry the name)
				table.insert(boards, { b, b.Adornee, near })
			end
		end
	end
	local cam = workspace.CurrentCamera.CFrame.Position
	for _, e in boards do
		local d = e[2].Parent and (e[2].Position - cam).Magnitude or math.huge
		e[1].Enabled = on and d > e[3]
	end
end
function M.lobbyBuilt() boards = nil end
local function step()
	if Walk then signs(Walk.view == "walk") end
	if not Menu or not Walk or Walk.view ~= "walk" or Walk.inMatch then table.clear(inside); return end
	local ch = me.Character
	local hrp = ch and ch:FindFirstChild("HumanoidRootPart")
	if not hrp then return end
	local pos = hrp.Position / S
	local spots = {}
	for _, s in IslandGuide.SPOTS do
		if s.pad and OPEN[s.key] then spots[s.key] = { at = s.pad, r = (s.padR or 1) + 0.35 } end
	end
	spots.portal = PORTAL
	for key, q in spots do
		local on = hit(pos, q.at, q.r, q.minY)
		if on and not inside[key] and not Menu.isOpen() then
			local o = OPEN[key] or { "summon" }
			Menu.open(o[1], o[2])
		end
		inside[key] = on or nil
	end
end

-- TOP PLAYERS board: the "wins" leaderboard, refreshed every minute while you are in the lobby
local function boardRows()
	local ok, out = pcall(Net.Action.InvokeServer, Net.Action, "board", "wins")
	if not ok or type(out) ~= "table" or type(out.rows) ~= "table" then return nil end
	local rows = {}
	for i = 1, math.min(7, #out.rows) do
		local r = out.rows[i]
		table.insert(rows, { r.name, `{r.v} W` })
	end
	if #rows == 0 then rows = { { "Nobody yet", "Win a match!" } } end
	return rows
end
function M.refreshBoard()
	local sg = IslandGuide.board
	if not sg or not sg.Parent then return end
	local rows = boardRows()
	if rows and sg.Parent then IslandGuide.setBoard(sg, rows) end
end

function M.start(menu, walk)
	Menu, Walk = menu, walk
	RunService.Heartbeat:Connect(step)
	task.spawn(function()
		while true do
			if not Walk.inMatch then M.refreshBoard() end
			task.wait(60)
		end
	end)
end
return M
