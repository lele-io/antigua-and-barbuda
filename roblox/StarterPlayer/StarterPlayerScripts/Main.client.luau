--!nonstrict
-- Client entry: wires the server's events to the match view and the menus
local RunService = game:GetService("RunService")
local StarterGui = game:GetService("StarterGui")
local GuiService = game:GetService("GuiService")
local Players = game:GetService("Players")
local Net = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared").Net)
for _, n in { "Kit", "Controls", "MapKit", "Maps", "Arena", "Bodies", "Fx", "DomainProps", "World", "Cine", "Clash", "PowerFx", "AbFx", "TitanFx", "Intro", "Ghosts", "Clip", "Race", "Hud", "Play", "Menu", "LobbyWorld", "Walk", "Alive", "IslandGuide", "IslandHub" } do script.Parent:WaitForChild(n) end -- scripts are copied in one by one
local Kit = require(script.Parent.Kit)
local Controls = require(script.Parent.Controls)
local Arena = require(script.Parent.Arena)
local Fx = require(script.Parent.Fx)
local Hud = require(script.Parent.Hud)
local Play = require(script.Parent.Play)
local Menu = require(script.Parent.Menu)
local Clip = require(script.Parent.Clip)
local Walk = require(script.Parent.Walk)
local Alive = require(script.Parent.Alive)
local IslandHub = require(script.Parent.IslandHub)
local Keys = require(game:GetService("ReplicatedStorage").Shared.Keys)
Play.walk = Walk
Menu.onView = Walk.setView
Walk.openPlay = function() Menu.open("play") end

Players.LocalPlayer:WaitForChild("PlayerGui").ScreenOrientation = Enum.ScreenOrientation.LandscapeSensor
-- Roblox's player list also uses Tab, which switches our views; players are listed under Social instead (brief section 16)
for _, k in { Enum.CoreGuiType.Health, Enum.CoreGuiType.Backpack, Enum.CoreGuiType.EmotesMenu, Enum.CoreGuiType.PlayerList } do StarterGui:SetCoreGuiEnabled(k, false) end
game:GetService("UserInputService").InputBegan:Connect(function(input, used)
	local ok, key = pcall(function() return Enum.KeyCode[Keys.of(Play.settings and Play.settings.keys, "view")] end) -- mouse buttons aren't KeyCodes
	if not ok then key = Enum.KeyCode.Tab end
	if used or input.KeyCode ~= key or Menu.inMatch or Menu.hasOverlay() then return end
	Menu.close()
	Menu.setView(if Menu.view == "menu" then "walk" else "menu")
end)
Kit.click = function() Fx.sound("ui") end
Kit.coin = function() Fx.sound("coin") end
Arena.build("lobby")
Alive.lobby(true)
IslandHub.start(Menu, Walk)

local over = false -- the result card is up
local function settings(s)
	Play.settings = s
	Fx.volume, Fx.shakeK, Fx.amount = s.volume or 0.7, s.shake or 1, s.fx or 1
	Controls.dist = s.zoom or 9
	Controls.bind(s.keys)
end
Menu.onSettings = settings
local paused = false
local function resume()
	local m = Play.m
	if m and m.paused then
		m.paused = false
		task.spawn(Net.Action.InvokeServer, Net.Action, "pause", false)
	end
	paused = false
	Controls.set(m ~= nil, over)
end
local function pause()
	local m = Play.m
	if not m or over then return end
	if m.clip then Clip.pause(); return end
	if paused then Menu.closePopup(); resume(); return end
	paused = true
	Controls.set(true, true)
	if m.q.solo then
		m.paused = true
		task.spawn(Net.Action.InvokeServer, Net.Action, "pause", true)
	end
	Menu.pause(m.q.solo, resume, if m.watch then "watch" elseif m.q.endless then "endless" else m.q.kind)
end
Controls.onMenu, Hud.onPause = pause, pause
local function toTitle()
	over, paused = false, false
	Play.stop()
	Controls.set(false, true)
	Arena.build("lobby")
	Menu.match(false)
	Walk.match(false)
	Alive.lobby(true)
	IslandHub.lobbyBuilt()
	task.delay(2, IslandHub.refreshBoard) -- the rebuilt board shows the live rows again
end
Menu.onLeave = function()
	local m = Play.m
	local endless = m and m.q.endless and not over
	if m and m.paused then m.paused = false end
	paused = false
	task.spawn(Net.Action.InvokeServer, Net.Action, "leave")
	if not endless then toTitle() end -- an Endless run shows its result card first
end

function Menu.onClip(v)
	over, paused = false, false
	Menu.match(true)
	Play.playClip(v)
	Controls.set(true, false)
end
function Clip.onClose()
	toTitle()
	task.spawn(Net.Action.InvokeServer, Net.Action, "clipStop")
	Menu.open("social", "Clips")
end

local on = {}
function on.party(q) Menu.setParty(q) end
function on.trades(q) Menu.setTrades(q) end
function on.profile(d)
	settings(d.settings)
	Menu.setProfile(d)
end
function on.toast(q) Menu.toast(q[1], q[2]) end
function on.lift(q) Walk.lift(q) end
function on.liftGo(q) Walk.liftGo(q) end
function on.queue(q) if not Play.m then Menu.queue(q) end end
function on.gone(q) toTitle(); Menu.toast(q[1], "#ff8070") end
function on.over(q)
	if not Play.m then return end
	over, paused = true, false
	task.wait(0.45)
	if not over then return end
	Controls.set(true, true)
	Hud.show(false)
	Menu.over(q)
end
function on.start(q)
	over, paused = false, false
	Menu.match(true)
	Walk.match(true)
	Alive.lobby(false)
	Play.event("start", q)
	Controls.set(true, false)
end
Net.Event.OnClientEvent:Connect(function(name, data)
	if on[name] then on[name](data) elseif not (Play.m and Play.m.clip) then Play.event(name, data) end
end)
GuiService.MenuOpened:Connect(function() if Play.m and Play.m.q.solo and not paused and not over then pause() end end)
RunService:BindToRenderStep("RallyRiot", Enum.RenderPriority.Camera.Value, Play.frame)

-- the first profile push can arrive before this script is listening, so ask for it too
task.spawn(function()
	for _ = 1, 20 do
		local ok, out = pcall(Net.Action.InvokeServer, Net.Action, "profile")
		if ok and out.profile then
			Menu.clock = out.now - os.time()
			on.profile(out.profile)
			-- How to play no longer opens on the first join (owner 2026-12-19): a tutorial will take its place
			return
		end
		task.wait(1)
	end
	Menu.toast("Your progress could not be loaded. Try rejoining.", "#ff8070")
end)
