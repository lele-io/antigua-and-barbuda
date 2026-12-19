--!nonstrict
-- Title screen, menu pages, results, pop-ups. Everything shown here comes from the server's copy of the profile.
local Currency = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared"):WaitForChild("Currency"))
local GuiService = game:GetService("GuiService")
local UIS = game:GetService("UserInputService")
local TweenService = game:GetService("TweenService")
local Debris = game:GetService("Debris")
local Shared = game:GetService("ReplicatedStorage").Shared
local C = require(Shared.Config)
local Net = require(Shared.Net)
local Rackets = require(Shared.Rackets)
local Tech = require(Shared.Techniques)
local Ranks = require(Shared.Ranks)
local Calendar = require(Shared.Calendar)
local Pass = require(Shared.PassInfo)
local B = require(Shared.Data.BossData)
local D = require(Shared.Data.ModeData)
local Events = require(Shared.Data.EventData)
local PassData = require(Shared.Data.PassData)
local SkillData = require(Shared.Data.SkillData)
local Cos = require(Shared.Cosmetics)
local Info = require(Shared.PowerInfo)
local Keys = require(Shared.Keys)
local Controls = require(script.Parent.Controls)
local SummonCine = require(script.Parent.SummonCine)
local Luck = require(Shared.Luck)
task.delay(12, SummonCine.preload) -- build the orb / pedestal meshes before the first summon
local Fx = require(script.Parent.Fx)
local Kit = require(script.Parent.Kit)
local PassPage = require(script.Parent.PassPage)
local make, COL, text, button, card, row, col = Kit.make, Kit.COL, Kit.text, Kit.button, Kit.card, Kit.row, Kit.col
local M = { profile = nil, clock = 0, onSettings = function() end, onLeave = function() end, onClip = function() end }
local CENTER, AUTO = Enum.TextXAlignment.Center, Enum.AutomaticSize

local gui = Kit.gui("Menu", 10)
local page, tab, sel = nil, {}, {} -- open page, tab per page, selections per page
local draw

local function P() return M.profile end
local function now() return os.time() + M.clock end
local function left(t)
	local s = math.max(0, t - now())
	return if s >= 86400 then `{s // 86400}d {s % 86400 // 3600}h` elseif s >= 3600 then `{s // 3600}h {s % 3600 // 60}m` else `{s // 60}m`
end
local function rw(r) return Kit.reward(r, Rackets, Tech) end
local function rcolor(id) return Kit.hex((Rackets.RARITY[id] or { color = "#ff5a4a" }).color) end

-- ------------------------------------------------------------------ toasts, reward pop-up
local toasts = make("Frame", { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 170), Size = UDim2.fromOffset(440, 0), AutomaticSize = AUTO.Y, BackgroundTransparency = 1, ZIndex = 50, Parent = gui }, { Kit.list("y", 6, Enum.HorizontalAlignment.Center) })
function M.toast(str, color)
	local o = text(str, 16, COL.text, Kit.BOLD, { TextXAlignment = CENTER, BackgroundTransparency = 0.05, BackgroundColor3 = COL.panel, Parent = toasts })
	Kit.pad(14, 10).Parent = o
	Kit.round(10).Parent = o
	Kit.stroke(if color then Kit.hex(color) else COL.clay, 2).Parent = o
	Debris:AddItem(o, 3.4)
end
local overlay
local function closeOverlay()
	if overlay then overlay:Destroy(); overlay = nil end
end
local function popup(title, kids, width)
	closeOverlay()
	local inner = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.new(0.94, 0, 0, 0), AutomaticSize = AUTO.Y, BackgroundColor3 = COL.panel, Active = true },
		{ Kit.round(16), Kit.pad(22, 20), Kit.stroke(COL.line, 2), Kit.list("y", 12, Enum.HorizontalAlignment.Center), make("UISizeConstraint", { MaxSize = Vector2.new(width or 560, 2000) }) })
	text(title, 26, COL.chalk, Kit.HEAD, { TextXAlignment = CENTER }).Parent = inner
	for i, k in kids do k.LayoutOrder = i; k.Parent = inner end
	overlay = make("TextButton", { Text = "", AutoButtonColor = false, Position = UDim2.fromOffset(-200, -200), Size = UDim2.new(1, 400, 1, 400), BackgroundColor3 = COL.bg, BackgroundTransparency = 0.35, ZIndex = 30, Parent = gui }, { inner })
	return inner
end
local function focus(b) if UIS.PreferredInput == Enum.PreferredInput.Gamepad then GuiService.SelectedObject = b end end
function M.rewards(got)
	local kids = {}
	for _, r in Kit.sum(got) do table.insert(kids, text(rw(r), 18, COL.sun, Kit.BOLD, { TextXAlignment = CENTER })) end
	local ok = button("Done", "main", closeOverlay)
	table.insert(kids, ok)
	popup("Items obtained", kids)
	Fx.sound("summon")
	focus(ok)
end

-- Ask the server for something. Errors become a toast, a new profile replaces the old one.
local busy = false
local function ask(name, ...)
	if busy then return nil end
	busy = true
	local ok, out = pcall(Net.Action.InvokeServer, Net.Action, name, ...)
	busy = false
	if not ok then M.toast("The server did not answer. Try again."); return nil end
	if out.error then M.toast(out.error, "#ff8070"); return nil end
	if out.profile then M.profile = out.profile end
	return out
end
M.ask = ask
local function act(name, ...)
	local out = ask(name, ...)
	if out then
		draw()
		if out.got then M.rewards(out.got) end
	end
	return out
end
local function play(req)
	if ask("play", req) then M.close() end
end
M.play = play

-- ------------------------------------------------------------------ menu view (brief section 16: the lobby behind a 2D menu)
-- Logo top left, tab bar along the top, currencies top right, player card bottom left, Play bottom right, party bottom centre.
local T, Theme = Kit.T, Kit.Theme
local title = make("Frame", { Name = "MenuView", Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Parent = gui })
-- safe margins: nothing touches the screen edge
make("UIPadding", { PaddingLeft = UDim.new(0.012, 0), PaddingRight = UDim.new(0.012, 0), PaddingTop = UDim.new(0, 4), PaddingBottom = UDim.new(0.012, 0), Parent = title })
-- each group scales around its own anchor, so bottom groups stay at the bottom
local scales = {}
local function scaled(o) table.insert(scales, make("UIScale", { Parent = o })); return o end
-- Viral layout (owner 2026-12-19, refs docs/refs/viral_ui): currencies top left, event timers top right, a column of icon tiles on the
-- left (Deal, Shop, Summon, Pass, Index), PLAY bottom right, the other pages as a short tile row at the bottom. Nothing else.
-- (The logo, the player card and the top tab bar were cut: owner "nothing else unless needed".)
local V = Kit.V
-- currencies (icon + big number in short form, 1.99K); a tap opens where they are used
local CHIPS = { { "yen", "v_feather", Currency.NAME, V.yellow[1] }, { "spins", "v_spin", "Spins", Color3.fromRGB(110, 200, 255) }, { "lucky", "v_lucky", "Lucky", V.green[1] },
	{ "scrolls", "v_scroll", "Scrolls", Color3.new(1, 1, 1) }, { "tok", "v_token", "Tokens", Color3.fromRGB(205, 160, 255) } }
local function shop() M.open("shop") end
local pill, walkPill, purseChip = {}, {}, {}
local function purseColumn(parent, into)
	local box = scaled(make("Frame", { Name = "Purse", Position = UDim2.fromOffset(16, 8), Size = UDim2.fromOffset(0, 0), AutomaticSize = AUTO.XY, BackgroundTransparency = 1, Parent = parent },
		{ Kit.list("y", 2) }))
	for i, q in { CHIPS[1], CHIPS[2] } do
		local o = Kit.vcurrency(q[2], q[4], { LayoutOrder = i, Parent = box })
		o.Activated:Connect(function() Kit.click(); shop() end)
		into[q[1]] = o
	end
	return box
end
local purseTop = purseColumn(title, pill)
-- event timers, top right: "<EVENT> IN 16:06", the event's name in its colour
local timerBox = scaled(make("Frame", { Name = "Timers", AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -16, 0, 10), Size = UDim2.fromOffset(0, 0), AutomaticSize = AUTO.XY,
	BackgroundTransparency = 1, Parent = title }, { Kit.list("y", 2, Enum.HorizontalAlignment.Right) }))
local timerRows = {}
local function timerRow(i, color)
	local r = make("Frame", { Size = UDim2.fromOffset(0, 30), AutomaticSize = AUTO.X, BackgroundTransparency = 1, LayoutOrder = i, Parent = timerBox }, { Kit.list("x", 6, nil, Enum.VerticalAlignment.Center) })
	local ic = Kit.icon("v_clock", 30, { LayoutOrder = 1, Parent = r })
	local name = Kit.vlabel("", 24, { TextColor3 = color, AutomaticSize = AUTO.X, Size = UDim2.fromOffset(0, 28), LayoutOrder = 2, Parent = r })
	local rest = Kit.vlabel("", 24, { AutomaticSize = AUTO.X, Size = UDim2.fromOffset(0, 28), LayoutOrder = 3, Parent = r })
	timerRows[i] = { r = r, ic = ic, name = name, rest = rest }
end
timerRow(1, V.yellow[1])
timerRow(2, Color3.fromRGB(110, 200, 255))
timerRow(3, V.pink[1])
-- left column of tiles
local column = scaled(make("Frame", { Name = "Column", Position = UDim2.fromOffset(22, 170), Size = UDim2.fromOffset(92, 0), AutomaticSize = AUTO.Y,
	BackgroundTransparency = 1, Parent = title }, { Kit.list("y", 26, Enum.HorizontalAlignment.Center) }))
local colList = column:FindFirstChildOfClass("UIListLayout")
local colGrid = make("UIGridLayout", { CellSize = UDim2.fromOffset(86, 86), CellPadding = UDim2.fromOffset(20, 30), SortOrder = Enum.SortOrder.LayoutOrder })
local tabBtn = {}
local COLUMN = {
	{ "deal", "v_deal", "Deal!", "purple", function() M.open("events", "Token Exchange") end },
	{ "shop", "v_shop", "Shop", "green", shop },
	{ "summon", "v_summon", "Summon", "blue", function() M.open("summon") end },
	{ "pass", "v_pass", "Pass", "orange", function() M.open("pass") end },
	{ "index", "v_index", "Index", "red", function() M.open("loadout", "Rackets") end },
}
for i, q in COLUMN do
	tabBtn[q[1]] = Kit.vtile(q[2], q[4], q[5], 86, { label = q[3], top = if q[1] == "deal" then " " else nil })
	tabBtn[q[1]].LayoutOrder, tabBtn[q[1]].Parent = i, column
end
Kit.rainbowEdge(tabBtn.deal) -- the deal tile wears the rainbow edge (viral_1)
-- the other pages: a short tile row at the bottom centre
local navRow = scaled(make("Frame", { Name = "Nav", AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -14), Size = UDim2.fromOffset(0, 74), AutomaticSize = AUTO.X,
	BackgroundTransparency = 1, Parent = title }, { Kit.list("x", 18, nil, Enum.VerticalAlignment.Bottom) }))
for i, q in { { "loadout", "v_loadout", "Loadout", "pink" }, { "events", "v_events", "Events", "yellow" }, { "sim", "v_sim", "Modes", "blue" }, { "social", "v_social", "Social", "green" } } do
	tabBtn[q[1]] = Kit.vtile(q[2], q[4], function() M.open(q[1]) end, 66, { label = q[3] })
	tabBtn[q[1]].LayoutOrder, tabBtn[q[1]].Parent = i, navRow
end
-- settings: a small gear under the timers
local gear = scaled(Kit.vtile("v_settings", "dark", function() M.open("settings") end, 50, { iconScale = 0.95 }))
gear.AnchorPoint, gear.Position, gear.Parent = Vector2.new(1, 0), UDim2.new(1, -18, 0, 118), title
-- PLAY and Explore island, bottom right
local goBox = scaled(make("Frame", { AnchorPoint = Vector2.new(1, 1), Position = UDim2.new(1, -20, 1, -18), Size = UDim2.fromOffset(290, 0), AutomaticSize = AUTO.Y, BackgroundTransparency = 1, Parent = title },
	{ Kit.list("y", 14, Enum.HorizontalAlignment.Right) }))
local walkBtn = Kit.vbutton("Explore island", "blue", function() M.setView("walk") end, { Size = UDim2.fromOffset(230, 54), TextSize = 22, LayoutOrder = 1, Parent = goBox }, "v_social")
local playBtn = Kit.vbutton("PLAY", "green", function() M.open("play") end, { Size = UDim2.fromOffset(290, 92), TextSize = 50, LayoutOrder = 2, Parent = goBox }, "v_play")

-- Walk view: the same lobby, the same currencies top left, Menu and Play. Tab or the buttons switch (Controls and Main own the camera move).
local walkHud = make("Frame", { Name = "WalkView", Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Visible = false, Parent = gui })
make("UIPadding", { PaddingLeft = UDim.new(0.012, 0), PaddingRight = UDim.new(0.012, 0), PaddingTop = UDim.new(0, 4), PaddingBottom = UDim.new(0.012, 0), Parent = walkHud })
purseColumn(walkHud, walkPill)
local menuBtn = scaled(Kit.vbutton("Menu", "purple", function() M.setView("menu") end, { AnchorPoint = Vector2.new(0, 1), Position = UDim2.new(0, 18, 1, -22), Size = UDim2.fromOffset(170, 56), TextSize = 26, Parent = walkHud }, "v_index"))
scaled(Kit.vbutton("PLAY", "green", function() M.open("play") end, { AnchorPoint = Vector2.new(1, 1), Position = UDim2.new(1, -18, 1, -22), Size = UDim2.fromOffset(190, 64), TextSize = 32, Parent = walkHud }, "v_play"))
-- (the Q / B round buttons did nothing in the lobby: removed, owner 2026-12-19)
-- key hints: nobody knew Tab switches between the menu and the island (owner 2026-12-19). A key cap on both switch buttons;
-- hidden on touch and gamepad, where the button itself is the way.
local keyCaps = {}
local function keyCap(btn)
	local cap = Kit.vlabel("Tab", 17, { Name = "KeyCap", AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.new(1, -6, 0, 2), Size = UDim2.fromOffset(46, 26),
		BackgroundColor3 = Color3.new(1, 1, 1), BackgroundTransparency = 0, TextColor3 = V.ink, ZIndex = 9, Parent = btn })
	cap.UIStroke:Destroy()
	Kit.round(7).Parent = cap
	Kit.vink(make("Frame", { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Parent = cap }, { Kit.round(7) }), 2.5)
	table.insert(keyCaps, cap)
end
keyCap(walkBtn)
keyCap(menuBtn)
local function refreshCaps()
	local kb = UIS.PreferredInput == Enum.PreferredInput.KeyboardAndMouse
	local name = Keys.of(M.profile and M.profile.settings and M.profile.settings.keys, "view")
	for _, c in keyCaps do c.Visible = kb; c.Text = name or "Tab" end
end
UIS:GetPropertyChangedSignal("PreferredInput"):Connect(refreshCaps)

M.view = "menu"
M.onView = function(_view: string) end -- Main moves the camera
function M.setView(v)
	if v == M.view then return end
	M.view = v
	title.Visible = v == "menu" and not M.inMatch and page == nil
	walkHud.Visible = v == "walk" and not M.inMatch and page == nil
	M.onView(v)
end

-- "16:06" under an hour, "5h 12m" under a day, else "2d 23h"
local function clockText(t)
	local s = math.max(0, t - now())
	if s >= 86400 then return `{s // 86400}d {s % 86400 // 3600}h` end
	if s >= 3600 then return `{s // 3600}h {s % 3600 // 60}m` end
	return string.format("%d:%02d", s // 60, s % 60)
end
-- The timers: only real ones (free spin, this week's deals, the pass season)
local function timers()
	local p = P()
	if not p then return end
	local day = Calendar.day(now())
	local list = {}
	if p.daily == day then table.insert(list, { "FREE SPIN", " IN " .. clockText((day + 1) * 86400) }) else table.insert(list, { "FREE SPIN", " READY!" }) end
	table.insert(list, { "NEW DEALS", " IN " .. clockText(Calendar.weekEnds(now())) })
	table.insert(list, { string.upper(Pass.NAME[Pass.theme(p.pass.season)] or "PASS"), " ENDS IN " .. clockText(Calendar.seasonEnds(now())) })
	for i, r in timerRows do
		local q = list[i]
		r.r.Visible = q ~= nil
		if q then r.name.Text, r.rest.Text = q[1], q[2] end
	end
	tabBtn.deal.Top.Text = clockText(Calendar.weekEnds(now()))
end
task.spawn(function() while true do pcall(timers); task.wait(1) end end)

-- What the HUD shows from the profile; "!" only when something can really be claimed
local function hud(p)
	refreshCaps()
	for k, o in pill do Kit.setPill(o, p[k] or 0) end
	for k, o in walkPill do Kit.setPill(o, p[k] or 0) end
	for k, o in purseChip do Kit.setPill(o, p[k] or 0) end
	local day = Calendar.day(os.time())
	tabBtn.summon.Badge.Visible = p.daily ~= day
	tabBtn.shop.Badge.Visible = p.daily ~= day
	local K = p.event and p.event.check
	tabBtn.events.Badge.Visible = K ~= nil and K.day ~= day and K.n < 7
	local S = p.pass
	local lvl = math.min(50, S.xp // Pass.XP)
	local ready = false
	for i = 1, lvl do if not table.find(S.claimed, i) or (S.gold and not table.find(S.claimedGold, i)) then ready = true; break end end
	tabBtn.pass.Badge.Visible = ready
	timers()
end
local queueBar = make("Frame", { AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -14), Size = UDim2.fromOffset(430, 54), BackgroundColor3 = COL.panel, Visible = false, ZIndex = 20, Parent = gui }, { Kit.round(12), Kit.stroke(COL.clay, 2) })
local queueText = text("", 15, COL.text, Kit.BOLD, { Position = UDim2.fromOffset(16, 0), Size = UDim2.new(1, -130, 1, 0), AutomaticSize = AUTO.None, Parent = queueBar })
button("Cancel", "dark", function() if ask("unqueue") then queueBar.Visible = false end end, { AnchorPoint = Vector2.new(1, 0.5), Position = UDim2.new(1, -8, 0.5, 0), Size = UDim2.fromOffset(96, 38), Parent = queueBar })
function M.queue(q)
	queueBar.Visible = true
	queueText.Text = `{if q.ranked then "Ranked" else "Online"} {q.size}v{q.size}: {q.n} of {q.need} players. Bots fill in after {math.max(0, 12 - q.wait)} s.`
end

-- ------------------------------------------------------------------ page window
local window = Kit.panel({ AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.new(1, -20, 1, -16), AutomaticSize = AUTO.None, BackgroundTransparency = 0.08, Visible = false, Active = true, ZIndex = 5, Parent = gui },
	{ make("UISizeConstraint", { MaxSize = Vector2.new(1180, 800) }) })
local head = text("", 28, COL.chalk, Kit.HEAD, { Position = UDim2.fromOffset(22, 10), Size = UDim2.new(0.45, 0, 0, 40), AutomaticSize = AUTO.None, TextWrapped = false, Parent = window })
-- the same currency chips on every menu page (top right, left of the close button)
local purse = make("Frame", { AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -74, 0, 12), Size = UDim2.fromOffset(0, 40), AutomaticSize = AUTO.X, BackgroundTransparency = 1, Parent = window },
	{ Kit.list("x", 6, nil, Enum.VerticalAlignment.Center) })
for i, q in CHIPS do purseChip[q[1]] = Kit.pill((q[2]:gsub("^v_", "")), "0", { LayoutOrder = i, Parent = purse }, q[3], if i == 1 then shop else nil, true) end
local closeBtn = make("ImageButton", { Image = Kit.Theme.art("close"), BackgroundTransparency = 1, AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -10, 0, 8), Size = UDim2.fromOffset(46, 46), Parent = window })
closeBtn.Activated:Connect(function() Kit.click(); M.close() end)
local tabsRow = make("ScrollingFrame", { Position = UDim2.fromOffset(18, 56), Size = UDim2.new(1, -36, 0, 52), BackgroundTransparency = 1, ScrollBarThickness = 0, CanvasSize = UDim2.new(), AutomaticCanvasSize = AUTO.X, ScrollingDirection = Enum.ScrollingDirection.X, Parent = window }, { Kit.list("x", 8) })
local body = Kit.scroll({ Position = UDim2.fromOffset(18, 104), Size = UDim2.new(1, -30, 1, -116), Parent = window })
make("UIListLayout", { Padding = UDim.new(0, 10), SortOrder = Enum.SortOrder.LayoutOrder, Parent = body })
make("UIPadding", { PaddingRight = UDim.new(0, 10), PaddingLeft = UDim.new(0, 2), PaddingTop = UDim.new(0, 2), PaddingBottom = UDim.new(0, 12), Parent = body })

local order = 0
local function add(o) order += 1; o.LayoutOrder = order; o.Parent = body; return o end
local function h(str) return add(text(str, 20, COL.chalk, Kit.HEAD)) end
local function para(str, color) return add(text(str, 15, color or COL.dim)) end
-- A fixed-width tile: heading, lines, button
local function tile(w, name, lines, label, kind, fn, accent)
	local kids = { text(name, 17, if accent then accent:Lerp(COL.chalk, 0.3) else COL.chalk, Kit.BOLD) }
	for _, l in lines do table.insert(kids, if type(l) == "string" then text(l, 14, COL.dim) else l) end
	if label then
		local b = button(label, kind or "dark", fn, { Size = UDim2.new(1, 0, 0, 40), TextSize = 15 })
		if not fn then Kit.disable(b) end
		table.insert(kids, b)
	end
	local c = card({ Size = UDim2.fromOffset(w, 0) }, { col(kids, 7) })
	if accent then Kit.stroke(accent, 2, 0.35).Parent = c end
	return c
end
local function choose(list, value, fn, w)
	local kids = {}
	for _, q in list do table.insert(kids, button(q[1], if q[2] == value then "main" else "dark", function() fn(q[2]); draw() end, { Size = UDim2.fromOffset(w or 110, 40), TextSize = 15 })) end
	return row(kids)
end
local LEVEL = { { "Easy", 0.2 }, { "Normal", 0.3 }, { "Hard", 0.4 }, { "Expert", 0.85 }, { "Nightmare", 1 } }
local SIZES = { { "1v1", 1 }, { "2v2", 2 }, { "3v3", 3 } }
local function pick(k, default) if sel[k] == nil then sel[k] = default end; return sel[k] end

local Pages = {}
-- ------------------------------------------------------------------ play
Pages.play = { "Play", { "Casual", "Online", "Bosses", "Special" }, function(t)
	if t == "Casual" then
		h("Play against bots")
		add(choose(SIZES, pick("size", 1), function(v) sel.size = v end))
		add(choose(LEVEL, pick("level", 0.3), function(v) sel.level = v end, 120))
		para(if sel.size == 1 then `First to 11, win by 2. Harder bots pay more {Currency.NAME}.` else "First to 15, win by 2. Bots fill your team and theirs.")
		add(button("Start match", "gold", function() play({ kind = "bot", size = sel.size, level = sel.level }) end, { Size = UDim2.fromOffset(240, 54), TextSize = 20 }))
	elseif t == "Online" then
		h("Play with people in this server")
		add(choose(SIZES, pick("size", 1), function(v) sel.size = v end))
		para("Waits up to 12 seconds for other players. Bots take the empty seats, so a match always starts.")
		add(button("Find a match", "gold", function() if ask("queue", sel.size, false) then M.close() end end, { Size = UDim2.fromOffset(240, 54), TextSize = 20 }))
	elseif t == "Bosses" then
		para("Easiest first. The first win against each boss unlocks their weapon and technique.")
		local kids = {}
		for i, id in B.order do
			local X, p = B.bosses[id], P()
			local beat, claimed = p.bossBeat[id], p.bossClaimed[id]
			local c = tile(236, `{i}. {X.name}`, { X.blurb, if claimed then `Beaten. Weapon shards: {p.shards[id] or 0} of 20` elseif beat then "Beaten. Rewards are ready." else "Reward: " .. (if X.racketReward then Rackets.BY_ID[X.racketReward].name else Tech.BY_ID[X.skill].name) },
				if beat and not claimed then "Claim rewards" else "Fight", if beat and not claimed then "gold" else "main", function() if beat and not claimed then act("claimBoss", id) else play({ kind = "boss", boss = id }) end end, Kit.hex(X.color))
			table.insert(kids, c)
		end
		local F, p = B.bosses.founder, P() -- not in the order: the other modes never roll him
		local claim = p.bossBeat.founder and not p.bossClaimed.founder
		table.insert(kids, tile(236, "The World Colossus", { F.blurb, "You serve every point. Reward: " .. Tech.BY_ID[F.skill].name }, if claim then "Claim rewards" else "Fight", if claim then "gold" else "main",
			function() if claim then act("claimBoss", "founder") else play({ kind = "boss", boss = "founder" }) end end, Kit.hex(F.color)))
		add(row(kids, 10))
	else
		local p, chosen = P(), pick("brawl", {})
		local omni = B.bosses.omni
		add(row({
			tile(310, "The Wall", { "One rally. It never misses and never smashes. Your score is the rally length.", `Best: {p.stats.wall} shots` }, "Start", "main", function() play({ kind = "wall" }) end),
			tile(310, "Endless", { "One opponent that adapts to you point by point. Leave from the menu to finish the run.", `Best: {p.stats.endless} points` }, "Start", "main", function() play({ kind = "endless" }) end),
			tile(310, omni.name, { omni.blurb }, if p.bossBeat.omni and not p.bossClaimed.omni then "Claim rewards" else "Fight", "main", function() if p.bossBeat.omni and not p.bossClaimed.omni then act("claimBoss", "omni") else play({ kind = "omni" }) end end, Kit.hex(omni.color)),
		}, 10))
		h("Boss Brawl: you alone against 2 or 3 bosses")
		local kids = {}
		for _, id in B.order do
			local i = table.find(chosen, id)
			table.insert(kids, button(B.bosses[id].name, if i then "main" else "dark", function()
				if i then table.remove(chosen, i) elseif #chosen < 3 then table.insert(chosen, id) end
				draw()
			end, { Size = UDim2.fromOffset(164, 40), TextSize = 14 }))
		end
		add(row(kids))
		local b = add(button("Start the brawl", "gold", function() play({ kind = "brawl", bosses = chosen }) end, { Size = UDim2.fromOffset(240, 50) }))
		if #chosen < 2 then Kit.disable(b, "Pick 2 or 3 bosses") end
	end
end }

-- ------------------------------------------------------------------ ranked and leagues
Pages.rank = { "Ranked and leagues", { "Ranked", "Weekly league", "This server" }, function(t)
	local p = P()
	if t == "Ranked" then
		local R, nextR = Ranks.rankOf(p.rating), nil
		for _, r in Ranks.RANKS do if r.min > p.rating then nextR = r; break end end
		add(card({}, { col({ text(R.name, 30, Kit.hex(R.color), Kit.HEAD), text(`Rating {p.rating}. Best {p.peak}. {p.ranked.w} wins, {p.ranked.l} losses.`, 16),
			Kit.bar(if nextR then (p.rating - R.min) / (nextR.min - R.min) else 1, Kit.hex(R.color)), text(if nextR then `{nextR.min - p.rating} rating to {nextR.name}` else "Top rank", 14, COL.dim) }, 8) }))
		add(choose(SIZES, pick("size", 1), function(v) sel.size = v end))
		add(row({ button("Find ranked match", "gold", function() if ask("queue", sel.size, true) then M.close() end end, { Size = UDim2.fromOffset(230, 50) }),
			button("Ranked vs bot", "main", function() play({ kind = "rankedBot" }) end, { Size = UDim2.fromOffset(190, 50) }) }))
		para("Win to gain rating, lose and it drops. Beating someone rated higher is worth more. Leaving a ranked match counts as a loss. A bot match moves your rating half as much.")
	elseif t == "Weekly league" then
		local L = p.league
		local div = Ranks.DIVS[L.div + 1]
		add(card({}, { col({ text(div.name, 26, Kit.hex(div.color), Kit.HEAD), text(`{L.pts} points this week. Win +3, loss +1. Ends in {left(Ranks.EPOCH + (Ranks.season(now()) + 1) * Ranks.WEEK)}.`, 16) }, 6) }))
		add(choose(SIZES, pick("size", 1), function(v) sel.size = v end))
		add(button("Play a league match", "gold", function() play({ kind = "league", size = sel.size }) end, { Size = UDim2.fromOffset(230, 50) }))
		local holder = add(col({}, 4))
		task.spawn(function()
			local out = ask("standings")
			if not out or not holder.Parent then return end
			for i, r in out.rows do
				card({ LayoutOrder = i, Parent = holder, BackgroundColor3 = if r.you then COL.clay:Lerp(COL.bg, 0.5) else COL.card }, { text(`{i}.  {r.name}{if r.bot then " (bot)" else ""}`, 16), text(tostring(r.pts), 16, COL.sun, Kit.BOLD, { TextXAlignment = Enum.TextXAlignment.Right }) })
			end
		end)
		para(`Your seven rivals are bots. Finish the week near the top to move up a division and earn {Currency.NAME} and Spins.`)
	else
		local holder = add(col({}, 4))
		task.spawn(function()
			local out = ask("players")
			if not out or not holder.Parent then return end
			for i, r in out.rows do
				card({ LayoutOrder = i, Parent = holder }, { text(`{i}.  {r.name}   {Ranks.rankOf(r.rating).name}`, 16), text(`{r.rating} rating   {r.wins} wins   Wall {r.wall}`, 15, COL.dim, nil, { TextXAlignment = Enum.TextXAlignment.Right }) })
			end
		end)
	end
end }

-- ------------------------------------------------------------------ loadout
local STAT = { movement = "Movement", dash = "Dash", jump = "Jump", power = "Power", speed = "Swing speed", reach = "Reach", spin = "Spin" }
local function tier(r) return Rackets.RARITY[r.rarity].tier end
-- rackets with a rendered picture (the owner's roster); the rest show the racket icon until their models exist
local PIC = { practice = true, birch = true, rec = true, gale = true, copper = true, pebble = true, tide = true, frost = true, thorn = true, storm = true, venom = true, comet = true,
	solar = true, abyss = true, thunderhook = true, starfall = true, eclipse = true, seraph = true, pickle = true, aurora = true, genesis = true }
Pages.loadout = { "Loadout", { "Rackets", "Techniques", "Phantoms", "Trails", "Titles" }, function(t)
	local p = P()
	if t == "Rackets" then
		local Theme, T = Kit.Theme, Kit.T
		local id = pick("racket", p.racket)
		local r, rank, n = Rackets.BY_ID[id], p.ranks[id] or 0, p.inv[id] or 0
		local owned = n > 0
		local function pic(q, dark) return if PIC[q.id] then Theme.art("racket_" .. q.id .. (if dark then "_dark" else "")) else Theme.art("loadout") end
		-- every racket, owned first by rarity; the ones you do not own are dark shapes
		local list, have = {}, 0
		for _, q in Rackets.LIST do if not q.hidden then table.insert(list, q); if (p.inv[q.id] or 0) > 0 then have += 1 end end end
		table.sort(list, function(x, y)
			local ox, oy = (p.inv[x.id] or 0) > 0, (p.inv[y.id] or 0) > 0
			if ox ~= oy then return ox end
			if tier(x) ~= tier(y) then return tier(x) > tier(y) end
			return x.name < y.name
		end)
		local split = add(make("Frame", { Size = UDim2.new(1, 0, 0, 0), AutomaticSize = AUTO.Y, BackgroundTransparency = 1 }))
		-- right: the picked racket
		local info = Kit.panel({ AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, 0, 0, 0), Size = UDim2.new(0.36, 0, 0, 0), BackgroundColor3 = T.base2, BackgroundTransparency = 0.05, Parent = split })
		Kit.pad(16, 14).Parent = info
		local inner = col({}, 8, { Parent = info })
		local stage = make("Frame", { Size = UDim2.new(1, 0, 0, 230), BackgroundTransparency = 1, LayoutOrder = 1, Parent = inner })
		make("ImageLabel", { Image = Theme.art("glow"), ImageColor3 = rcolor(r.rarity), ImageTransparency = 0.45, BackgroundTransparency = 1, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(260, 260), Parent = stage })
		local big = make("ImageLabel", { Image = pic(r, not owned), ImageColor3 = if owned then Color3.new(1, 1, 1) else T.base3, BackgroundTransparency = 1, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(220, 220), ScaleType = Enum.ScaleType.Fit, Parent = stage })
		big.Rotation = -6
		TweenService:Create(big, TweenInfo.new(2.4, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), { Rotation = 6 }):Play() -- turns slowly
		text(if owned then `{r.name}` else "???", Theme.SIZE.title, rcolor(r.rarity), Kit.HEAD, { LayoutOrder = 2, Parent = inner })
		text(`{(Rackets.RARITY[r.rarity] or r).name}{if owned then "  ·  R" .. (rank + 1) .. "  ·  You own " .. n else ""}`, Theme.SIZE.body, T.dim, Kit.BOLD, { LayoutOrder = 3, Parent = inner })
		if owned then
			if r.blurb then text(r.blurb, Theme.SIZE.small, T.text, nil, { LayoutOrder = 4, Parent = inner }) end
			local st, juke = Rackets.stats(id, rank), Rackets.juke(id, rank)
			local max = if r.rarity == "singular" or r.rarity == "cupidium" then 19 else 14
			for i, k in Rackets.STATS do
				make("Frame", { Size = UDim2.new(1, 0, 0, 20), BackgroundTransparency = 1, LayoutOrder = 10 + i, Parent = inner }, {
					text(STAT[k], Theme.SIZE.small, T.text, Kit.BOLD, { Size = UDim2.new(0.42, 0, 1, 0), AutomaticSize = AUTO.None }),
					make("Frame", { Position = UDim2.new(0.42, 0, 0, 5), Size = UDim2.new(0.58, -34, 0, 10), BackgroundTransparency = 1 }, { Kit.bar(math.min(1, st[k] / max), T.aqua) }),
					text(tostring(st[k]), Theme.SIZE.small, T.text, Kit.HEAD, { AnchorPoint = Vector2.new(1, 0), Position = UDim2.fromScale(1, 0), Size = UDim2.new(0, 28, 1, 0), AutomaticSize = AUTO.None, TextXAlignment = Enum.TextXAlignment.Right }) })
			end
			text(`Swerve chance {math.round(juke.chance * 100)}%`, Theme.SIZE.small, T.aqua, Kit.BOLD, { LayoutOrder = 20, Parent = inner })
			local equip = button(if id == p.racket then "Equipped" else "Equip", "main", function() act("equip", "racket", id) end, { Size = UDim2.new(1, 0, 0, 50), LayoutOrder = 21, Parent = inner })
			if id == p.racket then Kit.disable(equip) end
			local cost = Rackets.fuseCost(id, rank)
			local fuse = button(if rank >= 4 then "Max rank" else `Fuse to R{rank + 2}: {Kit.num(cost)} {Currency.NAME}`, "gold", function() act("fuse", id) end, { Size = UDim2.new(1, 0, 0, 46), TextSize = 17, LayoutOrder = 22, Parent = inner })
			if rank >= 4 or n < 2 then Kit.disable(fuse, if rank < 4 then "Fuse needs a duplicate" else nil) end
			if rank >= 4 and n > 1 then button(`Sell one: {Rackets.SELL[r.rarity] or 0} {Currency.NAME}`, "dark", function() act("sell", id) end, { Size = UDim2.new(1, 0, 0, 44), TextSize = 16, LayoutOrder = 23, Parent = inner }) end
			for i, q in Info.POWERS[id] or {} do
				local on = rank >= q.rank
				text(`R{q.rank + 1}  {q.name}{if q.key then " [" .. Controls.label(q.key) .. "]" else ""}`, Theme.SIZE.small, if on then rcolor(r.rarity) else T.dim, Kit.BOLD, { LayoutOrder = 30 + i * 2, Parent = inner })
				text(q.text, Theme.SIZE.small, if on then T.text else T.dim, nil, { LayoutOrder = 31 + i * 2, Parent = inner })
			end
		else
			text("Not in your collection yet. Summon it with Spins.", Theme.SIZE.body, T.text, nil, { LayoutOrder = 4, Parent = inner })
		end
		-- left: the grid
		local left = make("Frame", { Size = UDim2.new(0.64, -14, 0, 0), AutomaticSize = AUTO.Y, BackgroundTransparency = 1, Parent = split }, { Kit.list("y", 8) })
		text(`{have} of {#list} collected`, Theme.SIZE.body, T.dim, Kit.BOLD, { LayoutOrder = 1, Parent = left })
		local grid = make("Frame", { Size = UDim2.new(1, 0, 0, 0), AutomaticSize = AUTO.Y, BackgroundTransparency = 1, LayoutOrder = 2, Parent = left },
			{ make("UIGridLayout", { CellSize = UDim2.fromOffset(128, 160), CellPadding = UDim2.fromOffset(10, 10), SortOrder = Enum.SortOrder.LayoutOrder }) })
		for i, q in list do
			local c, have1 = p.inv[q.id] or 0, (p.inv[q.id] or 0) > 0
			local col0 = rcolor(q.rarity)
			local cardB = make("TextButton", { Text = "", AutoButtonColor = false, LayoutOrder = i, BackgroundTransparency = 0, BackgroundColor3 = if have1 then col0:Lerp(T.base2, 0.35) else T.base, Parent = grid },
				{ Kit.round(Theme.CORNER.m), make("UIStroke", { ApplyStrokeMode = Enum.ApplyStrokeMode.Border, Color = if q.id == id then T.gold elseif have1 then T.navy else T.base3, Thickness = if q.id == id then 4 else 3 }) })
			if have1 then Kit.stripes(cardB, 0.86) end
			make("ImageLabel", { Image = pic(q, not have1), ImageColor3 = if have1 then Color3.new(1, 1, 1) else T.base3, BackgroundTransparency = 1, Position = UDim2.fromOffset(10, 6), Size = UDim2.new(1, -20, 0, 112), ScaleType = Enum.ScaleType.Fit, ZIndex = 2, Parent = cardB })
			local nm = text(if have1 then q.name else "???", Theme.SIZE.small, T.text, Kit.HEAD, { AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -6), Size = UDim2.new(1, -10, 0, 34), AutomaticSize = AUTO.None,
				TextXAlignment = CENTER, TextYAlignment = Enum.TextYAlignment.Bottom, ZIndex = 2, Parent = cardB })
			make("UITextSizeConstraint", { MinTextSize = 14, MaxTextSize = Theme.SIZE.small, Parent = nm })
			nm.TextScaled = true
			if c > 1 then text(`x{c}`, Theme.SIZE.small, T.gold, Kit.HEAD, { AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -8, 0, 4), Size = UDim2.fromOffset(40, 20), AutomaticSize = AUTO.None, TextXAlignment = Enum.TextXAlignment.Right, ZIndex = 3, Parent = cardB }) end
			if q.id == p.racket then
				text("EQUIPPED", 14, T.navy, Kit.HEAD, { BackgroundTransparency = 0, BackgroundColor3 = T.gold, Position = UDim2.fromOffset(6, 6), Size = UDim2.fromOffset(78, 20), AutomaticSize = AUTO.None, TextXAlignment = CENTER, ZIndex = 3, Parent = cardB }, nil).UIStroke:Destroy()
			end
			cardB.Activated:Connect(function() Kit.click(); Kit.squash(cardB); sel.racket = q.id; draw() end)
		end
	elseif t == "Techniques" then
		para(`Press {Controls.label("skill")} in a match to use it. Hits fill the awakening bar; {Controls.label("awaken")} awakens when it is full.`)
		local list, kids = {}, {}
		for id in p.skills do if Tech.BY_ID[id] then table.insert(list, Tech.BY_ID[id]) end end
		table.sort(list, function(a, b) local x, y = tier(Rackets.RARITY[a.rarity] and a or { rarity = "legendary" }), tier(Rackets.RARITY[b.rarity] and b or { rarity = "legendary" }); if x ~= y then return x > y end; return a.name < b.name end)
		for _, s in list do
			local A, on = Tech.AWAKEN[s.id], p.skill == s.id
			table.insert(kids, tile(312, s.name, { `{s.text} Cooldown {s.cd} s.`, if A then `Awakening, {A.name}: {A.text}` else "No awakening." }, if on then "Unequip" else "Equip", if on then "dark" else "main", function() act("equip", "skill", if on then "" else s.id) end, Kit.hex(s.color)))
		end
		if #list == 0 then para("You have no techniques yet. Summon them with Technique Scrolls, or beat a boss.") end
		add(row(kids, 10))
	elseif t == "Trails" or t == "Titles" then
		local slot = if t == "Trails" then "trail" else "title"
		local list, kids = if t == "Trails" then Cos.TRAILS else Cos.TITLES, {}
		para(if t == "Trails" then "The colour your own shots leave behind. A technique or a swerve keeps its own colour. They come from the Rally Pass." else "Shown under your name in a match and on the player list. They come from the Rally Pass.")
		local ids = {}
		for id in list do table.insert(ids, id) end
		table.sort(ids, function(a, b) local x, y = p.cos[slot .. "s"][a] == true, p.cos[slot .. "s"][b] == true; if x ~= y then return x end; return list[a].name < list[b].name end)
		for _, id in ids do
			local own, on = p.cos[slot .. "s"][id], p.cos[slot] == id
			table.insert(kids, tile(232, list[id].name, { list[id].text or (if slot == "trail" then "Phantom Season trail." else "Name title.") }, if not own then "Not owned" elseif on then "Take off" else "Use", if on then "dark" else "main", if own then function() act("equip", slot, if on then "" else id) end else nil, Kit.hex(list[id].color)))
		end
		add(row(kids, 10))
	else
		para("A Phantom fights beside you. Some take the technique slot. They come from the Rally Pass.")
		local kids = {}
		for id in p.stands do
			local S, on = Tech.STANDS[id], p.stand == id
			local moves = {}
			for _, k in S.kit do table.insert(moves, ({ rush = `Rush [{Controls.label("rush")}]`, duo = `Partner [{Controls.label("duo")}]`, guard = "Guard", range = "Longer reach", zone = "Zone return" })[k] or k) end
			table.insert(kids, tile(312, S.name, { "Called by " .. S.user, table.concat(moves, ", "), if S.tech then "Takes the technique slot: " .. Tech.BY_ID[S.tech].name else "Keeps your own technique" }, if on then "Send away" else "Call", if on then "dark" else "main", function() act("equip", "stand", if on then "" else id) end, Kit.hex(S.color)))
		end
		if #kids == 0 then para("You have no Phantoms yet.") end
		add(row(kids, 10))
	end
end }

-- ------------------------------------------------------------------ summon
local function pct(x) return string.format("%.4g%%", x) end
local oddsPopup -- below, with the other pop-ups
local devPull -- Studio-only test hook, set by the Summon page code below
Pages.summon = { "Summon", { "Rackets", "Techniques" }, function(t)
	local p = P()
	local field = { spin = "spins", lucky = "lucky", daily = "dspins", scroll = "scrolls" }
	local function enough(kind, n) return (P()[field[kind]] or 0) >= n end
	local function pull(kind, n)
		return function()
			if SummonCine.running then return end
			-- tickets are checked here first (the toss happens before the server rolls); the server checks again
			if not enough(kind, n) then M.toast(if kind == "scroll" then "Not enough Technique Scrolls" else "Not enough tickets", "#ff8070"); return end
			closeOverlay()
			-- the Smash Summon (SummonCine.luau): toss (the server grades the press on its own clock) -> the server rolls -> cutscene.
			-- Event Horizon / Cupidium play their own convene inside it. BACK: rackets end in the lobby with the new racket in hand;
			-- scrolls come back to this page. SUMMON AGAIN starts the next pull at once (no walk back to the shrine).
			local toLobby = kind ~= "scroll"
			while true do
				local again = SummonCine.play({
					kind = kind, n = n,
					toss = function() return ask("toss") end,
					request = function() return if kind == "scroll" then ask("scroll", n) else ask("summon", kind, n) end,
					ask = function(...) return ask(...) end,
					onBack = if toLobby then function() M.close() end else nil,
					canAgain = function() return enough(kind, n) end,
				})
				if again ~= "again" then break end
				if not enough(kind, n) then
					SummonCine.cancelAgain()
					M.toast(if kind == "scroll" then "Not enough Technique Scrolls" else "Not enough tickets", "#ff8070")
					if toLobby then M.close() end
					break
				end
			end
			if not toLobby then draw() end
		end
	end
	devPull = pull
	local function ticket(name, note, have, kind)
		local one, ten = button("SMASH! x1", "main", pull(kind, 1), { Size = UDim2.new(0.5, -4, 0, 42), TextScaled = true }), button("SMASH! x10", "gold", pull(kind, 10), { Size = UDim2.new(0.5, -4, 0, 42), TextScaled = true })
		if have < 1 then Kit.disable(one) end
		if have < 10 then Kit.disable(ten) end
		-- every random reward has its own ODDS button (each ticket boosts different tiers)
		local odds = button("ODDS", "dark", function() oddsPopup(kind) end, { Size = UDim2.new(1, 0, 0, 30) })
		return tile(300, name, { note, `You have {have}`, row({ one, ten }), odds })
	end
	local function buy(label, what)
		local b = button(`{label}: {Kit.num(C.PRICES[what])} {Currency.NAME}`, "dark", function() act("buy", what) end, { Size = UDim2.fromOffset(230, 44), TextSize = 15 })
		if p.yen < C.PRICES[what] then Kit.disable(b) end
		return b
	end
	if t == "Rackets" then
		add(row({ ticket("Spin", "Any rarity", p.spins, "spin"), ticket("Lucky Spin", "Rare or better", p.lucky, "lucky"), ticket("Daily Spin", "Uncommon or better", p.dspins, "daily") }, 10))
		add(card({}, { col({ text(`Guaranteed Legendary or Mythical in {40 - p.pity} pulls`, 15, COL.sun, Kit.BOLD), Kit.bar(p.pity / 40, COL.sun), text("Every racket pull counts. A Legendary or better resets it. The guaranteed pull is 80% Legendary, 20% Mythical.", 13, COL.dim) }, 6) }))
		local free = button("Free Daily Spin", "gold", function() act("daily") end, { Size = UDim2.fromOffset(230, 44) })
		if p.daily == Calendar.day(now()) then Kit.disable(free, `Next free spin in {left((Calendar.day(now()) + 1) * 86400)}`) end
		add(row({ free, buy("1 Spin", "spin"), buy("10 Spins", "spin10"), buy("1 Lucky Spin", "lucky") }))
		h("Drop rates")
		local pool, total = {}, { weight = 0, lucky = 0, daily = 0 }
		for _, r in Rackets.LIST do if not r.exclusive then pool[r.rarity] = (pool[r.rarity] or 0) + 1 end end
		for _, r in Rackets.RARITIES do for k in total do total[k] += r[k] end end
		local avg = { weight = Luck.average("weight"), lucky = Luck.average("lucky"), daily = Luck.average("daily") } -- luck dice included
		for _, r in Rackets.RARITIES do
			local function o(k) return pct((avg[k][r.id] or 0) * 100) end
			add(card({}, { text(`{r.name}  ({pool[r.id] or 0} rackets, equal chance each)`, 15, rcolor(r.id), Kit.BOLD), text(`Spin {o("weight")}    Lucky {o("lucky")}    Daily {o("daily")}`, 15, COL.text, nil, { TextXAlignment = Enum.TextXAlignment.Right }) }))
		end
		add(button("ODDS: luck dice, finishes, every number", "dark", function() oddsPopup("spin") end, { Size = UDim2.fromOffset(360, 44) }))
		add(card({}, { text("Event Horizon: 1 in 137,500 on every racket ticket", 15, rcolor("singular"), Kit.BOLD) }))
		add(card({}, { text("Cupidium: 1 in 1,562,500 on every racket ticket", 15, rcolor("cupidium"), Kit.BOLD) }))
		para(`All tickets are earned in the game or bought with {Currency.NAME}, which you earn by playing. A duplicate pays {Currency.NAME} and can be fused.`)
	else
		add(row({ ticket("Technique Scroll", "One random technique", p.scrolls, "scroll") }))
		add(row({ buy("1 Scroll", "scroll"), buy("10 Scrolls", "scroll10") }))
		h("Drop rates")
		for _, r in Rackets.RARITIES do
			local w = SkillData.rates[r.id] and Luck.average("scroll")[r.id] * 100
			if w then add(card({}, { text(r.name, 15, rcolor(r.id), Kit.BOLD), text(`{pct(w)}    duplicate pays {SkillData.dupeYen[r.id]} {Currency.NAME}`, 15, COL.text, nil, { TextXAlignment = Enum.TextXAlignment.Right }) })) end
		end
		para("Every technique of a rarity has the same chance. Boss techniques are not in this pool: beat the boss.")
		add(button("ODDS: luck dice, every number", "dark", function() oddsPopup("scroll") end, { Size = UDim2.fromOffset(360, 44) }))
	end
end }

-- ------------------------------------------------------------------ pass
-- Two taps for anything that cannot be undone
local function confirm(str, fn)
	local ok = button("Yes", "gold", function() closeOverlay(); fn() end, { Size = UDim2.fromOffset(180, 46) })
	popup("Are you sure?", { text(str, 16, COL.text, nil, { TextXAlignment = CENTER }), ok, button("No", "dark", closeOverlay, { Size = UDim2.fromOffset(180, 46) }) })
	focus(ok)
end
-- ------------------------------------------------------------------ odds (every random reward shows an ODDS badge that opens these)
function oddsPopup(kind)
	local kids = {}
	local function line(name, value, color)
		local r = make("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 26) })
		text(name, 17, color, Kit.HEAD, { Size = UDim2.new(0.6, 0, 1, 0), AutomaticSize = AUTO.None, Parent = r })
		text(value, 17, COL.text, Kit.HEAD, { AnchorPoint = Vector2.new(1, 0), Position = UDim2.fromScale(1, 0), Size = UDim2.new(0.4, 0, 1, 0), AutomaticSize = AUTO.None, TextXAlignment = Enum.TextXAlignment.Right, Parent = r })
		table.insert(kids, r)
	end
	local key = if kind == "scroll" then "scroll" else ({ spin = "weight", lucky = "lucky", daily = "daily" })[kind] or "weight"
	local title = ({ spin = "Spin odds", lucky = "Lucky Spin odds", daily = "Daily Spin odds", scroll = "Technique Scroll odds" })[kind] or "Odds"
	local function sub(str) table.insert(kids, text(str, 15, COL.sun, Kit.HEAD)) end
	sub("Each pull, dice included")
	local avg = Luck.average(key)
	for _, b in Luck.BASE[key] do line(Rackets.RARITY[b.id].name, pct(avg[b.id] * 100), rcolor(b.id)) end
	if key ~= "scroll" then
		line("Event Horizon", "1 in 137,500", rcolor("singular"))
		line("Cupidium", "1 in 1,562,500", rcolor("cupidium"))
	end
	table.insert(kids, text(if key == "scroll" then "Every technique of a rarity has the same chance." else "Every racket of a rarity has the same chance.", 14, COL.dim))
	-- the luck dice: how they roll and what each total does
	local from = C.SUMMON.boostFrom[key] or 2
	local boostName = Rackets.RARITIES[from + 1].name .. " or better"
	sub("Luck dice")
	local cs, fs = {}, {}
	for _, c in Luck.COUNTS do table.insert(cs, `{c[1]} dice {pct(c[2] * 100)}`) end
	for _, f in Luck.FACES do table.insert(fs, `x{f[1]} {pct(f[2] * 100)}`) end
	table.insert(kids, text(`{table.concat(cs, ", ")}. Each die: {table.concat(fs, ", ")}. The faces add up to LUCK xN (x10 rolls once for all ten).`, 14, COL.text))
	if Luck.DIV[key] == 1 then
		table.insert(kids, text("This ticket is already " .. boostName .. ": luck does not change it.", 14, COL.dim))
	else
		table.insert(kids, text(`LUCK multiplies the chance of {boostName}. Your average odds above already include it.`, 14, COL.dim))
		local box = col({}, 2)
		for _, e in Luck.DIST do
			local r = make("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, -8, 0, 22), Parent = box })
			text(`LUCK x{e[1]}  ({pct(e[2] * 100)} of rolls)`, 15, COL.text, Kit.HEAD, { Size = UDim2.new(0.6, 0, 1, 0), AutomaticSize = AUTO.None, Parent = r })
			text(`{boostName}: {pct(Luck.boosted(key, e[1]) * 100)}`, 15, COL.sun, Kit.HEAD, { AnchorPoint = Vector2.new(1, 0), Position = UDim2.fromScale(1, 0), Size = UDim2.new(0.4, 0, 1, 0), AutomaticSize = AUTO.None, TextXAlignment = Enum.TextXAlignment.Right, Parent = r })
		end
		table.insert(kids, box)
	end
	-- the Smash Summon hit (docs/prompts/FIX_PHASE_A.md): shown as its own numbers
	local PF = C.SUMMON.perfect
	sub("Your hit")
	table.insert(kids, text(`GOOD and GREAT roll the dice above. PERFECT adds one more die (x{PF.face}). The base is set so the average over all hits (about {math.round(PF.rate * 100)}% PERFECT) gives the odds at the top.`, 14, COL.text))
	if Luck.DIV[key] ~= 1 then
		line("GOOD / GREAT hit", `{boostName} {pct(Luck.boostedAvg(key, Luck.DIST_PLAIN) * 100)}`, COL.text)
		line("PERFECT hit", `{boostName} {pct(Luck.boostedAvg(key, Luck.DIST_PERFECT) * 100)}`, Color3.fromHex("#ffc83d"))
	end
	if key ~= "scroll" then
		sub("Finish (racket look)")
		for _, f in Luck.FIN_ORDER do
			local q = C.SUMMON.finish[f]
			line(if f == "rainbow" then "Rainbow" else "Shiny", `1 in {q.oneIn}  (+{math.round(q.payK * 100)}% match pay)`, if f == "rainbow" then COL.sun else Color3.fromHex("#ffe14d"))
		end
		table.insert(kids, text("Rolled on every racket pull. The pay bonus counts while that racket is equipped.", 14, COL.dim))
		table.insert(kids, text("Pity: the 40th pull without a Legendary is 80% Legendary, 20% Mythical.", 14, COL.dim))
	end
	-- one scrolling list: it is long, and a phone screen is short
	local body = Kit.scroll({ Size = UDim2.new(1, 0, 0, math.max(160, math.min(520, gui.AbsoluteSize.Y - 190))) })
	local inner = col(kids, 6, { Size = UDim2.new(1, -12, 0, 0) })
	inner.Parent = body
	local ok = button("OK", "main", closeOverlay)
	popup(title, { body, ok }, 520)
	focus(ok)
end
M.odds = oddsPopup

-- ------------------------------------------------------------------ shop (the Shop tile): tickets for Feathers, the free daily spin
Pages.shop = { "Shop", {}, function()
	local p = P()
	local function offer(icon, name, note, what, odds)
		local price = C.PRICES[what]
		local b = Kit.vbutton(`{Kit.short(price)}`, "green", function() act("buy", what) end, { Size = UDim2.fromOffset(170, 52), TextSize = 24 }, "v_feather")
		if p.yen < price then Kit.vdisable(b) end
		local t = Kit.vtile(icon, "blue", nil, 110, { iconScale = 0.85 })
		if odds then Kit.odds(t, function() oddsPopup(odds) end) end
		return card({ Size = UDim2.fromOffset(230, 0) }, { col({ t, text(name, 18, COL.chalk, Kit.HEAD, { TextXAlignment = CENTER }), text(note, 14, COL.dim, nil, { TextXAlignment = CENTER }), b }, 8, { }) })
	end
	local free = Kit.vbutton("FREE DAILY SPIN", "yellow", function() act("daily") end, { Size = UDim2.fromOffset(300, 58), TextSize = 24 }, "v_gift")
	if p.daily == Calendar.day(now()) then Kit.vdisable(free, `Next in {left((Calendar.day(now()) + 1) * 86400)}`) end
	add(free)
	local r = row({ offer("v_spin", "1 Spin", "Any rarity", "spin", "spin"), offer("v_spin", "10 Spins", "Any rarity", "spin10", "spin"), offer("v_lucky", "Lucky Spin", "Rare or better", "lucky", "lucky"),
		offer("v_scroll", "Technique Scroll", "One technique", "scroll", "scroll"), offer("v_scroll", "10 Scrolls", "Ten techniques", "scroll10", "scroll") }, 14)
	for _, c in r:GetChildren() do if c:IsA("Frame") then c:FindFirstChildOfClass("Frame").UIListLayout.HorizontalAlignment = Enum.HorizontalAlignment.Center end end
	add(r)
	para(`Everything here costs {Currency.NAME}, which you earn by playing. Spend tickets on the Summon page.`)
end }

PassPage.init(gui, { P = P, now = now, act = function(...) return act(...) end, confirm = confirm, odds = oddsPopup, close = function() M.close() end })

-- ------------------------------------------------------------------ events
Pages.events = { "Events", { "Check-in", "Court Trials", "Token Exchange" }, function(t)
	local p = P()
	if t == "Check-in" then
		para("Claim once a day, seven days a week. Resets on Monday (UTC).")
		local K, kids = p.event.check, {}
		for i, r in Events.checkin do
			local today = i == K.n + 1 and K.day ~= Calendar.day(now())
			table.insert(kids, tile(180, "Day " .. i, { rw(r) }, if i <= K.n then "Claimed" elseif today then "Claim" else "Later", "gold", if today then function() act("checkin") end else nil))
		end
		add(row(kids, 10))
	elseif t == "Court Trials" then
		local n = 0
		for _, s in p.trials.stars do n += s end
		add(button("Claim star rewards", "main", function() act("milestone") end, { Size = UDim2.fromOffset(220, 44) }))
		local line = {}
		for i, m in Events.milestones do table.insert(line, `{m[1]} stars: {rw(m[2])}{if p.trials.got[tostring(i)] then " (claimed)" else ""}`) end
		para(`You have {n} of 24 stars. 1 star for a win, +1 for winning by 4, +1 for conceding 2 or fewer.\n{table.concat(line, "\n")}`)
		local kids = {}
		for i, q in Events.trials do
			local open = i == 1 or p.trials.stars[Events.trials[i - 1].id]
			table.insert(kids, tile(312, `{i}. {q.name}`, { q.text, `{p.trials.stars[q.id] or 0} of 3 stars` }, if open then "Start" else "Clear the stage before it", "main", if open then function() play({ kind = "trial", i = i }) end else nil))
		end
		add(row(kids, 10))
	else
		local kids = {}
		for _, s in Events.shop do
			local n = s.stock - (p.event.shop[s.id] or 0)
			table.insert(kids, tile(220, rw(s.r), { `{n} left this week` }, if n > 0 then `{s.cost} Tokens` else "Sold out", "gold", if n > 0 and p.tok >= s.cost then function() act("exchange", s.id) end else nil))
		end
		table.insert(kids, tile(220, "Rally Pass tier", { "One tier up right away" }, `{Pass.tierPrice(p.pass.xp)} Tokens`, "gold", if p.tok >= Pass.tierPrice(p.pass.xp) then function() act("buyTier") end else nil))
		add(row(kids, 10))
		para("Tokens come from trials, the Rally Pass and Simulation.")
	end
end }

-- ------------------------------------------------------------------ simulation
local function mile(list, got, best)
	local out = {}
	for _, q in list do table.insert(out, `{q[1]}: {rw(q[2])}{if table.find(got, q[3] or q[1]) then " (claimed)" elseif best >= q[1] then " (reached)" else ""}`) end
	para("Rewards, once a season\n" .. table.concat(out, "\n"))
end
local function keyed(t)
	local out = {}
	for k, r in t do table.insert(out, { tonumber(k), r }) end
	table.sort(out, function(a, b) return a[1] < b[1] end)
	return out
end
local function byId(list, id) for _, q in list do if q.id == id then return q end end; return nil end
local function runButtons(mode, kind, can)
	local go = button("Play the next stage", "gold", function() play({ kind = kind }) end, { Size = UDim2.fromOffset(230, 50) })
	if not can then Kit.disable(go) end
	add(row({ go, button("End this run", "dark", function() act("endRun", mode) end, { Size = UDim2.fromOffset(150, 50) }) }))
end
Pages.sim = { "Simulation", { "Holograms", "Danger Dial", "Fifteen Doors", "Matrix", "Rush", "Objectives", "Stamps", "Tower", "Moon", "Stardust" }, function(t)
	local S = P().sim
	if t == "Holograms" then
		para("Every boss at six strengths. First clears pay. Level VI also gives the boss's weapon.")
		local id = pick("holo", B.order[1])
		local names, top = {}, 0
		for _, q in B.order do table.insert(names, { B.bosses[q].name, q }) end
		for _, n in S.holo do top = math.max(top, n) end
		add(choose(names, id, function(v) sel.holo = v end, 164))
		local kids, done = {}, S.holo[id] or 0
		for i, H in D.holo do
			local open = i <= math.max(done + 1, top)
			table.insert(kids, tile(220, "Level " .. H.n, { `Boss stats x{H.mul}, first to {H.pts}`, rw(H.r), if i <= done then "Cleared" else "" }, if open then "Start" else "Locked", "main", if open then function() play({ kind = "holo", boss = id, lv = i }) end else nil))
		end
		add(row(kids, 10))
	elseif t == "Danger Dial" then
		para(`Pick modifiers. Harder ones raise the {Currency.NAME} and your Crisis score. Season best: {S.crisis.best}`)
		add(choose(LEVEL, pick("level", 0.3), function(v) sel.level = v end, 120))
		local mods, k, sc, kids = pick("mods", {}), 1, 0, {}
		for _, m in D.mods do
			local i = table.find(mods, m.id)
			if i then k += m.k; sc += math.max(0, m.k) end
			table.insert(kids, button(`{m.name} ({if m.k > 0 then "+" else ""}{math.round(m.k * 100)}%)\n{m.text}`, if i then "main" else "dark", function() if i then table.remove(mods, i) else table.insert(mods, m.id) end; draw() end, { Size = UDim2.fromOffset(312, 58), TextSize = 13 }))
		end
		add(row(kids))
		add(button(`Start: rewards x{string.format("%.2f", math.max(0.2, k))}, score {math.round(sc * 100)}`, "gold", function() play({ kind = "crisis", level = sel.level, mods = mods }) end, { Size = UDim2.fromOffset(330, 50) }))
	elseif t == "Fifteen Doors" then
		local G = S.gate
		local run = G.run
		para(`15 floors, first to 5. Pick a sigil after every floor. 3 lives. Best floor: {G.best}`)
		if not run then
			add(button("Start a run", "gold", function() act("gateStart") end, { Size = UDim2.fromOffset(230, 50) }))
		else
			para(`Floor {run.floor}. Lives {run.lives}. Next: {if run.foe.boss then B.bosses[run.foe.boss].name else "a bot"}`, COL.text)
			if run.offer then
				local kids = {}
				for _, id in run.offer do local q = byId(D.bless, id); table.insert(kids, tile(250, q.name, { q.text }, "Take", "gold", function() act("gatePick", id) end, ({ Kit.hex("#4aa8ff"), Kit.hex("#b45cff"), COL.sun })[q.t or 1])) end
				add(row(kids, 10))
			end
			local own = {}
			for _, id in run.bless do table.insert(own, byId(D.bless, id).name) end
			if #own > 0 then para("Sigils: " .. table.concat(own, ", ")) end
			runButtons("gate", "gate", not run.offer)
		end
		mile(keyed(D.gateRw), G.got, G.best)
	elseif t == "Matrix" then
		local E = S.matrix
		local run, p = E.run, P()
		para(`Five bosses a round, six rounds, each round stronger. A racket and a technique can be used once per round. One loss ends the run. Best: {E.best} bosses`)
		if not run then
			add(button("Start a run", "gold", function() act("matrixStart") end, { Size = UDim2.fromOffset(230, 50) }))
		else
			local line = {}
			for i, id in S.matrixList do table.insert(line, (if i < run.idx then "beaten " elseif i == run.idx then "NEXT " else "") .. B.bosses[id].name) end
			para(`Round {run.round}: {table.concat(line, ", ")}`, COL.text)
			local used = {}
			for _, id in run.rk do table.insert(used, Rackets.BY_ID[id].name) end
			for _, id in run.sk do table.insert(used, Tech.BY_ID[id].name) end
			para(`Equipped: {Rackets.BY_ID[p.racket].name}. Needs a Legendary or better racket, or a boss weapon.{if #used > 0 then " Locked this round: " .. table.concat(used, ", ") else ""}`)
			runButtons("matrix", "matrix", true)
		end
		mile(keyed(D.endRw), E.got, E.best)
	elseif t == "Rush" then
		para(`120 seconds. Points, hits, smashes, perfects and long rallies all score. Season best: {S.rush.best}`)
		local v = pick("rush", 0.4)
		add(choose({ { "Hard x1", 0.4 }, { "Expert x1.5", 0.85 }, { "Nightmare x2", 1 } }, v, function(x) sel.rush = x end, 140))
		add(button("Start", "gold", function() play({ kind = "rush", level = sel.rush }) end, { Size = UDim2.fromOffset(230, 50) }))
		local list = {}
		for i, q in D.rushRw do table.insert(list, { q[1], q[2], i }) end
		mile(list, S.rush.got, S.rush.best)
	elseif t == "Objectives" then
		add(button("Claim finished objectives", "main", function() act("simuClaim") end, { Size = UDim2.fromOffset(260, 44) }))
		local kids = {}
		for _, id in S.simuList do
			local q, done = byId(D.simu, id), S.simu.done[id]
			table.insert(kids, tile(312, q.text, { if S.simu.got[id] then "Claimed" elseif done then "Done: claim it" else "Pays " .. rw(D.simuRw) }, if done then "Completed" else "Start", "main", if done then nil else function() play({ kind = "simu", id = id }) end))
		end
		add(row(kids, 10))
		para("All six also pay " .. rw(D.simuAll))
	elseif t == "Stamps" then
		local K = S.camp
		add(row({ button("Claim stamps", "main", function() local out = act("stamps"); if out then M.toast(`+{out.stamps} stamps`, "#ffcf5c") end end, { Size = UDim2.fromOffset(170, 48) }),
			button(`Spin the wheel ({K.stamps} stamps)`, "gold", function() act("wheel") end, { Size = UDim2.fromOffset(250, 48) }) }))
		for _, q in K.tasks do local T = byId(D.tasks, q.id); para(`{T.text}: {q.n} of {T.n}, {T.st} stamp{if T.st > 1 then "s" else ""}{if q.got then " (claimed)" else ""}`, COL.text) end
		local W, kids, total = D.wheels[K.w], {}, 0
		for i, e in W or D.encore do total += if not W then e[1] elseif table.find(K.taken, i) then 0 elseif i == 1 then 0.5 else 1 end
		h(if W then `Wheel {K.w} of {#D.wheels}` else "Encore wheel")
		for i, e in W or D.encore do
			local gone = W and table.find(K.taken, i)
			local w = if not W then e[1] elseif i == 1 then 0.5 else 1
			table.insert(kids, tile(220, if W and i == 1 then "GRAND PRIZE" else rw(if W then e else e[2]), { if W and i == 1 then rw(e) .. " and everything left on the wheel" else "", if gone then "Won" else pct(w / total * 100) }, nil, nil, nil, if W and i == 1 then COL.sun else nil))
		end
		add(row(kids, 10))
		para("Logging in gives 1 stamp a day. Three tasks a day give more.")
	elseif t == "Tower" then
		local T = S.tower
		local run = T.run
		para(`Eight floors. Pick an implant before each one; they cost Control. At 0 Control you get +15% to everything, but the run ends after that floor. Best: {T.best}F`)
		if not run then
			add(button("Enter the tower", "gold", function() act("towerStart") end, { Size = UDim2.fromOffset(230, 50) }))
		else
			local F = D.tower[run.floor]
			para(`{run.floor}F, {F.name}: {F.foe}, first to {F.pts}. Control {run.hum}. Lives {run.lives}.`, COL.text)
			if run.offer then
				local kids = {}
				for _, id in run.offer do local q = byId(D.chrome, id); table.insert(kids, tile(270, q.name, { q.text, `Control {if q.hum >= 0 then "-" else "+"}{math.abs(q.hum)}` }, "Install", "gold", function() act("towerPick", id) end)) end
				add(row(kids, 10))
			end
			runButtons("tower", "tower", not run.offer)
		end
		mile(keyed(D.towerRw), T.got, T.best)
	else
		local mode = if t == "Moon" then "moon" else "dust"
		local X, kids = S[mode], {}
		para(if mode == "moon" then "Five legs. Gravity gets lighter on the way." else "Four fights in order, in Cairo at night.")
		for i, q in D[mode] do
			local open = i <= X.best + 1
			table.insert(kids, tile(260, `{i}. {q.name}`, { q.text, rw(D[mode .. "Rw"][i]) .. (if i <= X.best then " (claimed)" else "") }, if open then "Start" else "Locked", "main", if open then function() play({ kind = mode, i = i }) end else nil))
		end
		add(row(kids, 10))
	end
end }

-- ------------------------------------------------------------------ social: party, trade, clips, leaderboards
local social = { party = nil, parties = {}, trades = nil, people = {}, posted = nil }
local function dash(s, d) return if s == nil or s == "" then d else s end
local function refresh(what) -- ask once when the tab opens, then draw again
	if sel.asked == what then return end
	sel.asked = what
	task.spawn(function()
		local out = ask(what)
		if not out then return end
		if what == "parties" then social.parties, social.party = out.list, out.party
		elseif what == "trades" then social.trades, social.people = out.offers, out.people
		else social.posted = out.posted end
		if page == "social" then draw() end
	end)
end
function M.setParty(q) social.party = q; if page == "social" then draw() end end
function M.setTrades(q) social.trades = q; if page == "social" then draw() end end
local function items(s)
	local out = {}
	for _, id in s.rk do table.insert(out, Rackets.BY_ID[id].name) end
	for _, id in s.sk do table.insert(out, Tech.BY_ID[id].name) end
	return if #out > 0 then table.concat(out, ", ") else "nothing"
end
local RACES = { { "Course 1", 1 }, { "Course 2", 2 }, { "Course 3", 3 }, { "Course 4", 4 }, { "Course 5", 5 }, { "Course 6", 6 }, { "Course 7", 7 }, { "Course 8", 8 }, { "Course 9", 9 } }
M.RACES = RACES
local function partyTab()
	local Y, me = social.party, game.Players.LocalPlayer.UserId
	if not Y then
		refresh("parties")
		local code = make("TextBox", { PlaceholderText = "Code", Text = "", TextSize = 18, FontFace = Kit.BOLD, ClearTextOnFocus = false, BackgroundTransparency = 0, BackgroundColor3 = COL.card, Size = UDim2.fromOffset(150, 46) }, { Kit.round(10), Kit.stroke(COL.line) })
		add(row({ button("Create a party", "gold", function() ask("partyNew") end, { Size = UDim2.fromOffset(200, 46) }), code, button("Join", "main", function() ask("partyJoin", code.Text) end, { Size = UDim2.fromOffset(100, 46) }),
			button("Refresh", "dark", function() sel.asked = nil; draw() end, { Size = UDim2.fromOffset(110, 46) }) }))
		h("Open parties in this server")
		if #social.parties == 0 then para("None right now.") end
		local kids = {}
		for _, q in social.parties do
			local what = if q.mode == "boss" then "vs " .. B.bosses[q.boss].name elseif q.mode == "race" then "Race" else `{q.size}v{q.size}`
			table.insert(kids, tile(260, q.host .. "'s party", { `{what}. {q.n} of 6 players{if q.specs > 0 then ", " .. q.specs .. " watching" else ""}`, if q.playing then "Playing now" .. (if q.score then `: {q.score[1]} - {q.score[2]}` else "") else "Code " .. q.code },
				if q.playing then "Watch" else "Join", "main", function() ask("partyJoin", q.code, q.playing) end))
		end
		add(row(kids, 10))
		return
	end
	local host, ready, all, member = Y.host == me, false, true, false
	h("Party code: " .. Y.code)
	for i, q in Y.members do
		if q.id == me then ready, member = q.ready, true end
		all = all and q.ready
		add(card({}, { text(`{i}.  {q.name}{if q.host then " (host)" else ""}`, 17, if q.ready then COL.win else COL.text, Kit.BOLD), text(`{q.gear}   {if q.ready then "READY" else "not ready"}`, 14, COL.dim, nil, { TextXAlignment = Enum.TextXAlignment.Right }) }))
	end
	if #Y.specs > 0 then para("Watching: " .. table.concat(Y.specs, ", ")) end
	local function set(k) return function(v) task.spawn(ask, "partySet", k, v) end end
	if host then
		add(choose({ { "Teams", "teams" }, { "vs Boss", "boss" }, { "Horse race", "race" } }, Y.mode, set("mode"), 130))
		if Y.mode == "teams" then add(choose(SIZES, Y.size, set("size")))
		elseif Y.mode == "boss" then
			local names = {}
			for _, id in B.order do table.insert(names, { B.bosses[id].name, id }) end
			table.insert(names, { "The World Colossus", "founder" })
			add(choose(names, Y.boss, set("boss"), 164))
		else add(choose(RACES, Y.map, set("map"), 200)) end
		add(choose({ { "Public", true }, { "Private", false } }, Y.public, set("public"), 110))
	else
		para("Mode: " .. (if Y.mode == "teams" then `{Y.size}v{Y.size}` elseif Y.mode == "boss" then "everyone vs " .. B.bosses[Y.boss].name else "horse race, " .. RACES[Y.map][1]) .. ". The host picks it.")
	end
	para(if Y.mode == "boss" then "Up to 4 players against one boss. With 3 or 4 the court is bigger." elseif Y.mode == "race" then "Everyone rides. Rivals fill the grid." else "Teams alternate in the order people joined. Bots take the empty seats.")
	local btns = {}
	if member then table.insert(btns, button(if ready then "Not ready" else "Ready", if ready then "dark" else "main", function() ask("partyReady", not ready) end, { Size = UDim2.fromOffset(150, 50) })) end
	if host then
		local go = button("Start", "gold", function() if ask("partyStart") then M.close() end end, { Size = UDim2.fromOffset(170, 50) })
		if not all or Y.playing then Kit.disable(go, if Y.playing then "Playing" else "Waiting for Ready") end
		table.insert(btns, go)
	end
	table.insert(btns, button("Change loadout", "dark", function() M.open("loadout") end, { Size = UDim2.fromOffset(170, 50) }))
	table.insert(btns, button("Leave the party", "dark", function() sel.asked = nil; ask("partyLeave") end, { Size = UDim2.fromOffset(170, 50) }))
	add(row(btns))
end
local function tradeTab()
	local p = P()
	refresh("trades")
	local T = pick("trade", { to = nil, give = { rk = {}, sk = {} }, want = { rk = {}, sk = {} }, side = "give" })
	for _, o in social.trades or {} do
		local btns = if o.mine then { button("Cancel", "dark", function() act("tradeAct", o.id, "cancel") end, { Size = UDim2.fromOffset(110, 42) }) }
			else { button("Accept", "gold", function() confirm(`Give {items(o.want)} and get {items(o.give)}?`, function() act("tradeAct", o.id, "accept") end) end, { Size = UDim2.fromOffset(110, 42) }), button("Decline", "dark", function() act("tradeAct", o.id, "decline") end, { Size = UDim2.fromOffset(110, 42) }) }
		add(card({}, { col({ text(if o.mine then "Your offer to " .. o.name else o.name .. " offers you a trade", 17, COL.sun, Kit.BOLD), text(`{if o.mine then "You give" else "You get"}: {items(o.give)}\n{if o.mine then "You get" else "You give"}: {items(o.want)}`, 15), row(btns) }, 6) }))
	end
	h("New offer")
	if #social.people == 0 then para("Nobody else is in this server."); add(button("Refresh", "dark", function() sel.asked = nil; draw() end, { Size = UDim2.fromOffset(120, 42) })); return end
	local names = {}
	for _, q in social.people do table.insert(names, { q.name, q.id }) end
	add(choose(names, T.to, function(v) T.to = v end, 170))
	para(`You give: {items(T.give)}\nYou get: {items(T.want)}`, COL.text)
	add(choose({ { "Pick what you give", "give" }, { "Pick what you get", "want" } }, T.side, function(v) T.side = v end, 190))
	local S, list = T[T.side], {}
	if T.side == "give" then
		for id, n in p.inv do if n > 0 and Rackets.BY_ID[id] then table.insert(list, { "rk", Rackets.BY_ID[id], n }) end end
		for id in p.skills do if Tech.BY_ID[id] then table.insert(list, { "sk", Tech.BY_ID[id], 1 }) end end
	else
		for _, r in Rackets.LIST do table.insert(list, { "rk", r, 4 }) end
		for _, s in Tech.BY_ID do table.insert(list, { "sk", s, 1 }) end
	end
	local function rank(o) local R = Rackets.RARITY[o.rarity]; return if R then R.tier else 3.5 end
	table.sort(list, function(a, b) if a[1] ~= b[1] then return a[1] < b[1] end; if rank(a[2]) ~= rank(b[2]) then return rank(a[2]) > rank(b[2]) end; return a[2].name < b[2].name end)
	local kids = {}
	for _, q in list do
		local n = 0
		for _, id in S[q[1]] do if id == q[2].id then n += 1 end end
		table.insert(kids, button(q[2].name .. (if n > 0 then `  ({n})` elseif T.side == "give" and q[3] > 1 then `  x{q[3]}` else ""), if n > 0 then "main" else "dark", function()
			if n >= q[3] or #S.rk + #S.sk >= 4 then for i = #S[q[1]], 1, -1 do if S[q[1]][i] == q[2].id then table.remove(S[q[1]], i) end end -- one more tap clears it
			else table.insert(S[q[1]], q[2].id) end
			draw()
		end, { Size = UDim2.fromOffset(188, 46), TextSize = 14 }))
	end
	add(row({ button("Send the offer", "gold", function()
		if not T.to then M.toast("Pick a player first"); return end
		if act("tradeNew", T.to, T.give, T.want) then sel.trade = nil; draw(); M.toast("Offer sent", "#74d38f") end
	end, { Size = UDim2.fromOffset(200, 48) }), button("Clear", "dark", function() sel.trade = nil; draw() end, { Size = UDim2.fromOffset(100, 48) }) }))
	para(`Up to 4 things per side. Asking for nothing makes it a gift. Nothing moves until they accept. A technique you already own pays 1,500 {Currency.NAME} instead.`)
	add(row(kids))
end
local function clipsTab()
	refresh("clips")
	local which = pick("clips", "mine")
	add(choose({ { "My clips", "mine" }, { "Posted", "posted" } }, which, function(v) sel.clips = v; sel.asked = nil end, 140))
	local list, kids = if which == "mine" then P().clips else social.posted or {}, {}
	if #list == 0 then para(if which == "mine" then "No clips yet. Press Save clip after a match." else "Nobody has posted a clip yet.") end
	for _, c in list do
		local d = os.date("*t", c.at)
		local lines = { `{c.names[1]} vs {c.names[2]}`, `{if c.wall then c.rally .. "-shot rally" else c.score[1] .. " - " .. c.score[2]}   {c.dur // 60}:{string.format("%02d", c.dur % 60)}`, `By {c.by}, {d.day}/{d.month}/{d.year}` }
		local btns = { button("Watch", "main", function()
			M.toast("Loading the clip...")
			local out = ask("clipWatch", c.id)
			if out then M.onClip(out.clip) end
		end, { Size = UDim2.new(1, 0, 0, 40) }) }
		local function does(what, label) table.insert(btns, button(label, "dark", function()
			local function go() local out = act("clipAct", c.id, what); if out then social.posted = out.posted; draw() end end
			if what == "delete" then confirm("Delete this clip for good?", go) else go() end
		end, { Size = UDim2.new(0.5, -4, 0, 38), TextSize = 14 })) end
		if which == "mine" then does(if c.posted then "unpost" else "post", if c.posted then "Unpost" else "Post"); does("delete", "Delete") end
		table.insert(kids, card({ Size = UDim2.fromOffset(300, 0) }, { col({ text(c.mode, 17, COL.sun, Kit.BOLD), text(table.concat(lines, "\n"), 14, COL.dim), row(btns) }, 7) }))
	end
	add(row(kids, 10))
end
local function lapText(ms) return string.format("%d:%06.3f", ms // 60000, ms % 60000 / 1000) end
M.lapText = lapText
local BOARDS = { { "Wins", "wins" }, { "Rating", "rating" }, { "Win rate", "rate" }, { "Smashes", "smash" }, { "Best rally", "rally" }, { "Collection", "coll" }, { "Pass tier", "pass" }, { "The Wall", "wall" }, { "Nightmare", "night" }, { "Races", "race" } }
local function boardTab()
	local id = pick("board", "wins")
	add(choose(BOARDS, id, function(v) sel.board = v end, 120))
	if id == "race" then add(choose(RACES, pick("boardMap", 1), function(v) sel.boardMap = v end, 200)) end
	local holder = add(col({}, 4))
	task.spawn(function()
		local out = ask("board", if id == "race" then "race" .. sel.boardMap else id)
		if not out or not holder.Parent then return end
		for i, r in out.rows do
			card({ LayoutOrder = i, Parent = holder, BackgroundColor3 = if r.you then COL.clay:Lerp(COL.bg, 0.5) else COL.card }, { text(`{i}.  {r.name}`, 16), text(if id == "race" then lapText(600000 - r.v) elseif id == "rate" then r.v .. "%" else Kit.num(r.v), 16, COL.sun, Kit.BOLD, { TextXAlignment = Enum.TextXAlignment.Right }) })
		end
		text(if #out.rows == 0 then "Nobody is on this board yet." elseif out.all then "Every player. Updates when progress saves." else "Players in this server.", 14, COL.dim, nil, { LayoutOrder = 99, Parent = holder })
	end)
end
Pages.social = { "Social", { "Party", "Trade", "Clips", "Leaderboards" }, function(t)
	if t == "Party" then partyTab() elseif t == "Trade" then tradeTab() elseif t == "Clips" then clipsTab() else boardTab() end
end }

-- ------------------------------------------------------------------ settings and help
local function setting(k, v)
	P().settings[k] = v
	M.onSettings(P().settings)
	draw()
	task.spawn(Net.Action.InvokeServer, Net.Action, "setting", k, v)
end
local MOUSE = { [Enum.UserInputType.MouseButton1] = "MouseLeftButton", [Enum.UserInputType.MouseButton2] = "MouseRightButton", [Enum.UserInputType.MouseButton3] = "MouseMiddleButton" }
local function rebind(q)
	popup("Press a key", { text(`{q[2]}\nEscape cancels. A key that is already in use swaps places.`, 16, COL.text, nil, { TextXAlignment = CENTER }) })
	task.wait(0.15)
	local c
	c = UIS.InputBegan:Connect(function(i)
		local key = MOUSE[i.UserInputType] or (if i.UserInputType == Enum.UserInputType.Keyboard then i.KeyCode.Name else nil)
		if not key then return end
		c:Disconnect()
		closeOverlay()
		if key == "Escape" then return end
		if act("bindKey", q[1], key) then M.onSettings(P().settings) end
	end)
end
Pages.settings = { "Settings", { "General", "Keys" }, function(t)
	local s = P().settings
	if t == "Keys" then
		para("Keyboard and mouse. Gamepad and touch buttons stay as they are.")
		for _, q in Keys.LIST do
			local k = Enum.KeyCode[Keys.of(s.keys, q[1])]
			local str = UIS:GetStringForKeyCode(k)
			add(card({}, { text(q[2], 16, COL.text, nil, { Size = UDim2.new(1, -190, 0, 40), AutomaticSize = AUTO.None }), button(if str:match("%g") then str:upper() else (k.Name:gsub("(%l)(%u)", "%1 %2")), "dark", function() rebind(q) end, { AnchorPoint = Vector2.new(1, 0), Position = UDim2.fromScale(1, 0), Size = UDim2.fromOffset(180, 40) }) }))
		end
		add(button("Back to the default keys", "dark", function() if act("bindKey", "reset") then M.onSettings(P().settings) end end, { Size = UDim2.fromOffset(250, 44) }))
		return
	end
	local function choice(name, k, default, list)
		add(text(name, 16, COL.text, Kit.BOLD))
		add(choose(list, if s[k] == nil then default else s[k], function(v) setting(k, v) end, 100))
	end
	choice("Camera", "first", 0, { { "Behind", 0 }, { "First person", 1 } })
	choice("Camera distance", "zoom", 9, { { "Near", 6 }, { "Normal", 9 }, { "Far", 13 } })
	choice("Look sensitivity", "sens", 1, { { "0.5", 0.5 }, { "0.75", 0.75 }, { "1", 1 }, { "1.5", 1.5 }, { "2", 2 } })
	choice("Volume", "volume", 0.7, { { "Off", 0 }, { "Low", 0.35 }, { "Normal", 0.7 }, { "High", 1 } })
	choice("Screen shake", "shake", 1, { { "Off", 0 }, { "Half", 0.5 }, { "Full", 1 } })
	choice("Effects", "fx", 1, { { "Low", 0.35 }, { "Full", 1 } })
end }
Pages.help = { "How to play", {}, function()
	local function key(k) local s = Controls.label(k); return if s == "" then "" else ` [{s}]` end
	for _, q in {
		{ "Goal", "Hit the shuttle over the net so it lands inside their court. First to 11 in 1v1, 15 in teams, win by 2 (4 extra points at most)." },
		{ "Swing" .. key("swing"), "Tap for a quick shot. Hold to charge; a held swing lets go by itself when the shuttle reaches your racket. The crosshair is where the shot goes." },
		{ "Smash", "Jump, hold a charge of at least half, and meet the shuttle high. You cannot smash right at the net." },
		{ "Jump" .. key("jump") .. " and dash" .. key("dash"), "Dash to reach a far shot. It works in the air too." },
		{ "Technique" .. key("skill") .. " and awakening" .. key("awaken"), "Equip one in Loadout. Hits fill the awakening bar." },
		{ "Swerve", "Some shots bend to the far side. Better rackets swerve more often." },
		{ "Serve", "You have 15 seconds, then it is served for you." },
		{ "Racket powers", "Event Horizon and Cupidium have powers that unlock with every fuse rank. Loadout lists them with their keys." },
		{ "Parties, trades and clips", "All under Social, with the people in this server. After a match you can save it as a clip and watch it again." },
		{ `{Currency.NAME}`, "Every match pays, win or lose. Spend it on Spins and fusing duplicates." },
	} do add(card({}, { col({ text(q[1], 17, COL.sun, Kit.BOLD), text(q[2], 15) }, 4) })) end
end }

-- ------------------------------------------------------------------ window control
local drawn = nil
function draw()
	local p = P()
	if p then hud(p) end
	if not page or not p then return end
	if page == "pass" then PassPage.draw(); return end -- its own viral layout (PassPage.luau)
	local Q = Pages[page]
	local t = tab[page] or Q[2][1]
	local id = page .. (t or "")
	local at = if drawn == id then body.CanvasPosition else Vector2.zero
	drawn = id
	for _, c in body:GetChildren() do if c:IsA("GuiObject") then c:Destroy() end end
	for _, c in tabsRow:GetChildren() do if c:IsA("GuiObject") then c:Destroy() end end
	order = 0
	head.Text = Q[1]
	for i, name in Q[2] do
		button(name, if name == t then "main" else "dark", function() tab[page] = name; sel.asked = nil; draw() end, { LayoutOrder = i, Size = UDim2.fromOffset(#name * 10 + 44, 40), TextWrapped = false, TextSize = 17, Parent = tabsRow })
	end
	tabsRow.Visible = #Q[2] > 0
	body.Position, body.Size = UDim2.fromOffset(18, if #Q[2] > 0 then 104 else 60), UDim2.new(1, -30, 1, if #Q[2] > 0 then -116 else -72)
	Q[3](t)
	task.defer(function() body.CanvasPosition = at end)
end
local function chatWindow(on)
	local w = game:GetService("TextChatService"):FindFirstChildOfClass("ChatWindowConfiguration")
	if w then w.Enabled = on end
end
function M.open(name, t)
	if not P() then M.toast("Still loading your progress"); return end
	closeOverlay()
	chatWindow(false)
	page = name
	if t then tab[name] = t end
	sel.asked = nil
	title.Visible, walkHud.Visible = false, false
	if name == "pass" then
		window.Visible = false
		PassPage.open(t)
		return
	end
	PassPage.close()
	window.Visible = true
	draw()
	focus(closeBtn)
end
M.inMatch = false
function M.close()
	chatWindow(true)
	page, drawn = nil, nil
	window.Visible = false
	PassPage.close()
	title.Visible = not M.inMatch and M.view == "menu"
	walkHud.Visible = not M.inMatch and M.view == "walk"
	if not M.inMatch and M.view == "menu" then focus(playBtn) end
end
function M.match(on)
	M.inMatch = on
	closeOverlay()
	if on then queueBar.Visible = false end
	M.close()
end
function M.setProfile(p)
	M.profile = p
	draw()
end
function M.hasOverlay() return overlay ~= nil end
function M.isOpen() return page ~= nil or overlay ~= nil end -- IslandHub: a pad does not open a menu over another one
function M.pause(solo, onResume, kind)
	local go = button("Resume", "main", function() closeOverlay(); onResume() end, { Size = UDim2.fromOffset(260, 50) })
	popup(if solo then "Paused" else "Menu", { text(if solo then "The match is waiting for you." else "The match goes on while this is open.", 15, COL.dim, nil, { TextXAlignment = CENTER }), go,
		button(if kind == "endless" then "End the run" elseif kind == "watch" then "Stop watching" elseif kind == "ranked" then "Leave (counts as a loss)" else "Leave the match", "dark", function() closeOverlay(); M.onLeave() end, { Size = UDim2.fromOffset(260, 50) }) })
	focus(go)
end
M.closePopup = closeOverlay

-- ------------------------------------------------------------------ results
function M.over(q)
	if q.watch then
		local go = button("Leave", "dark", function() closeOverlay(); M.onLeave() end, { Size = UDim2.fromOffset(160, 50) })
		popup(`{q.score[1]} - {q.score[2]}`, { text(`Match over. Longest rally {q.stats.longest}. If the host starts a rematch you keep watching.`, 16, COL.text, nil, { TextXAlignment = CENTER }), go })
		focus(go)
		return
	end
	local s, kids = q.stats, {}
	local function line(str, size, color) table.insert(kids, text(str, size, color, Kit.BOLD, { TextXAlignment = CENTER })) end
	if q.wall then line(`{s.longest}-shot rally`, 34, COL.chalk) else line(`{q.score[q.team]} - {q.score[3 - q.team]}`, 40, COL.chalk) end
	line(`+{Kit.num(q.yen)} {Currency.NAME}   +{math.floor(q.xp)} Pass XP`, 18, COL.sun)
	if q.change then line(`Rating {q.rating} ({if q.change >= 0 then "+" else ""}{q.change})`, 18, if q.change >= 0 then COL.win else COL.lose) end
	line(`{s.hits} hits   {s.smashes} smashes   {s.perfects} perfects   longest rally {s.longest}`, 14, COL.dim)
	for _, l in q.lines do line(l, 15, COL.text) end
	for _, r in Kit.sum(q.got) do line("Reward: " .. rw(r), 15, COL.sun) end
	local btns = {}
	local function leave(fn) return function() closeOverlay(); M.onLeave(); if fn then fn() end end end
	local function again(req) return function()
		closeOverlay()
		if req.kind == "party" then if ask("partyStart") and social.party and social.party.host ~= game.Players.LocalPlayer.UserId then M.toast("The host sees that you want a rematch"); M.over(q) end
		elseif req.kind == "queue" then M.onLeave(); ask("queue", req.size, req.ranked) else ask("play", req) end
	end end
	if q.next then table.insert(btns, button("Next", "gold", again(q.next), { Size = UDim2.fromOffset(150, 50) })) end
	if q.run then table.insert(btns, button("Continue the run", "gold", leave(function() M.open("sim") end), { Size = UDim2.fromOffset(190, 50) }))
	elseif q.req then table.insert(btns, button(if q.req.kind == "queue" then "Find another" elseif q.req.kind == "party" then "Rematch" else "Play again", "main", again(q.req), { Size = UDim2.fromOffset(160, 50) })) end
	local save
	save = button("Save clip", "dark", function() if ask("clipSave") then Kit.disable(save, "Saved"); M.toast("Saved. Watch it under Social, Clips", "#74d38f") end end, { Size = UDim2.fromOffset(130, 50) })
	table.insert(btns, save)
	table.insert(btns, button("Menu", "dark", leave(), { Size = UDim2.fromOffset(120, 50) }))
	local r = row(btns, 10)
	r.UIListLayout.HorizontalAlignment = Enum.HorizontalAlignment.Center
	table.insert(kids, r)
	popup(if q.wall or q.endless then q.label elseif q.won then "VICTORY" else "DEFEAT", kids)
	Fx.sound(if q.won then "win" else "lose")
	focus(btns[1])
end
-- one scale for the menu view: 1 at 1080p, smaller on phones (text stays at least 14 px)
-- also by width (wide-short windows cut the right side off), with safe margins and the logo under Roblox's own top bar buttons
local GuiService = game:GetService("GuiService")
local function fit()
	local sz = gui.AbsoluteSize
	-- phones (short screens) never go under 0.62, or the tiles get too small to tap
	local k = math.clamp(math.min(sz.Y / 860, sz.X / 1500), if sz.Y < 520 then 0.62 else 0.5, 1.05)
	for _, sc in scales do sc.Scale = k end
	-- the currencies sit under Roblox's own top bar buttons
	local top = GuiService.TopbarInset.Max.Y
	purseTop.Position = UDim2.fromOffset(16, top + 4)
	for _, c in walkHud:GetChildren() do if c.Name == "Purse" then c.Position = UDim2.fromOffset(16, top + 4) end end
	-- the left column starts under the currencies and must fit above the bottom edge: one column of 5 tiles (534 px plus the
	-- countdown), or on short phones two columns of 3 rows (330 px), so the tiles stay big enough to tap
	local colTop = top + 4 + 2 * 64 * k + 22 * k
	local two = sz.Y < 520
	colList.Parent, colGrid.Parent = if two then nil else column, if two then column else nil
	column.Size = UDim2.fromOffset(if two then 200 else 92, 0)
	column.Position = UDim2.fromOffset(22, colTop)
	column.UIScale.Scale = math.min(k, (sz.Y - colTop - 16) / (if two then 340 else 540))
end
GuiService:GetPropertyChangedSignal("TopbarInset"):Connect(fit)
gui:GetPropertyChangedSignal("AbsoluteSize"):Connect(fit)
fit()
-- Studio-only test hook (never live): LocalPlayer attribute DevSummon = "spin:1" / "spin:10" / "lucky:1" / "scroll:1" runs that pull
if game:GetService("RunService"):IsStudio() then
	local lp = game:GetService("Players").LocalPlayer
	lp:GetAttributeChangedSignal("DevSummon"):Connect(function()
		local v = lp:GetAttribute("DevSummon")
		local kind, n = string.match(type(v) == "string" and v or "", "^(%a+):(%d+)")
		if not kind then return end
		lp:SetAttribute("DevSummon", "")
		ask("cineSeen") -- harmless action: brings back the current profile (DevGrant tickets) before the local ticket check
		M.open("summon")
		for _ = 1, 30 do if devPull then break end task.wait(0.1) end
		if devPull then devPull(kind, tonumber(n))() end
	end)
end
return M
