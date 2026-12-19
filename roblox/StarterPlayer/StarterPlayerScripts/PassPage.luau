--!nonstrict
-- Rally Pass page in the viral Roblox layout (owner 2026-12-19, ref docs/refs/viral_ui/viral_3.png):
-- title bar with the season and "ENDS IN", Rewards / Quests / Shop tabs, XP bar + tier counter, a Free row (blue) and a Gold row
-- (yellow) with lock badges, the best Gold reward shown big on the left. A Premium / Premium Plus upsell box exists but stays OFF
-- until Config.PASS_PRODUCTS has both product ids (no Robux purchase works before that). Seasonal dressing (snow, bells) comes from
-- Theme.dress. Everything is drawn on a fixed 1000 x 580 canvas and scaled to the screen.
local RS = game:GetService("ReplicatedStorage")
local Shared = RS:WaitForChild("Shared")
local TweenService = game:GetService("TweenService")
local Config = require(Shared.Config)
local Rackets = require(Shared.Rackets)
local Tech = require(Shared.Techniques)
local Pass = require(Shared.PassInfo)
local PassData = require(Shared.Data.PassData)
local Calendar = require(Shared.Calendar)
local Currency = require(Shared.Currency)
local Kit = require(script.Parent.Kit)
local make, V, Theme = Kit.make, Kit.V, Kit.Theme
local AUTO = Enum.AutomaticSize

local M = {}
local ctx -- set by Menu: P, act, confirm, odds, rw, now, close, popup
local root, canvas, scale
local tab = "Rewards"
local W, H = 1000, 580
-- colours of each pass theme: title bar, body, panel
local LOOK = {
	jojo = { bar = V.purple, body = Color3.fromRGB(58, 26, 84), panel = Color3.fromRGB(36, 16, 54) },
	cyber = { bar = V.pink, body = Color3.fromRGB(60, 22, 70), panel = Color3.fromRGB(34, 12, 44) },
}
local PRODUCTS = Config.PASS_PRODUCTS or {}

local function txt(str, size, props) return Kit.vlabel(str, size, props) end
local function clockText(t)
	local s = math.max(0, t - ctx.now())
	if s >= 86400 then return `{s // 86400}d {s % 86400 // 3600}h` end
	if s >= 3600 then return `{s // 3600}h {s % 3600 // 60}m` end
	return string.format("%d:%02d", s // 60, s % 60)
end

-- ------------------------------------------------------------------ rewards as tiles
local RANDOM = { spins = "spin", lucky = "lucky", dspins = "daily", scrolls = "scroll" } -- random rewards: they get an ODDS badge
local ICON = { yen = "v_feather", spins = "v_spin", lucky = "v_lucky", dspins = "v_spin", scrolls = "v_scroll", tok = "v_token", xp = "v_star" }
local NAME = { spins = "Spin", lucky = "Lucky", dspins = "Daily Spin", scrolls = "Scroll", tok = "Tokens", xp = "XP" }
-- The main thing in a reward: an item first, then the rarest ticket, then Feathers
local function main(r)
	if r.racket then
		local rk = Rackets.BY_ID[r.racket]
		return { icon = "v_loadout", label = if rk then rk.name else r.racket, tier = if rk then Rackets.RARITY[rk.rarity].tier else 0, color = rk and Kit.hex(Rackets.RARITY[rk.rarity].color) }
	end
	if r.stand then return { icon = "v_summon", label = (Tech.STANDS[r.stand] and Tech.STANDS[r.stand].name) or "Stand", tier = 5 } end
	if r.skill then return { icon = "v_sim", label = (Tech.BY_ID[r.skill] and Tech.BY_ID[r.skill].name) or "Technique", tier = 4 } end
	if r.trail then return { icon = "v_play", label = "Trail", tier = 2 } end
	if r.title then return { icon = "v_crown", label = "Title", tier = 2 } end
	for _, k in { "lucky", "dspins", "spins", "scrolls", "tok", "xp" } do
		if r[k] then return { icon = ICON[k], label = `x{r[k]} {NAME[k]}`, odds = RANDOM[k], tier = 0 } end
	end
	return { icon = "v_feather", label = "+" .. Kit.short(r.yen or 0), tier = 0, yenOnly = true }
end

-- One reward tile. state: "locked" | "ready" | "claimed" | "open" (reached later)
local function rewardTile(r, gold, state, size)
	local m = main(r)
	local s = size or 112
	local b = Kit.vtile(m.icon, if gold then "yellow" else "blue", function() if state == "ready" then ctx.act("claimPass") end end, s, { iconScale = 0.78 })
	local face = b.Face
	b.Face.Icon.Position = UDim2.new(0.5, 0, 0.5, -8)
	local lbl = txt(m.label, 18, { AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -2), Size = UDim2.new(1, -6, 0, 22), TextScaled = true, ZIndex = 5, Parent = face })
	make("UITextSizeConstraint", { MaxTextSize = 18, MinTextSize = 11, Parent = lbl })
	if m.color then lbl.TextColor3 = m.color end
	if r.yen and not m.yenOnly then -- Feathers on the side of an item reward
		local f = make("Frame", { AnchorPoint = Vector2.new(0, 0), Position = UDim2.fromOffset(4, if m.odds then 18 else 2), Size = UDim2.fromOffset(0, 20), AutomaticSize = AUTO.X, BackgroundTransparency = 1, ZIndex = 5, Parent = face },
			{ Kit.list("x", 1, nil, Enum.VerticalAlignment.Center) })
		Kit.icon("v_feather", 20, { ZIndex = 5, LayoutOrder = 1, Parent = f })
		txt("+" .. Kit.short(r.yen), 14, { AutomaticSize = AUTO.X, Size = UDim2.fromOffset(0, 18), ZIndex = 5, LayoutOrder = 2, Parent = f })
	end
	if m.tier >= 6 then Kit.rainbowEdge(b) end -- the rarest items
	if m.odds and state ~= "claimed" then
		local o = Kit.odds(b, function() ctx.odds(m.odds) end)
		o.Position = UDim2.fromOffset(-6, -8)
	end
	if state == "locked" then
		Kit.icon("v_lock", 34, { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.new(1, -6, 0, 6), ZIndex = 7, Parent = b })
	elseif state == "claimed" then
		local cover = make("Frame", { BackgroundColor3 = Color3.new(0, 0, 0), BackgroundTransparency = 0.45, Size = UDim2.fromScale(1, 1), ZIndex = 6, Parent = face }, { Kit.round(Theme.VCORNER) })
		local ok = txt("✓", 46, { TextColor3 = V.green[1], Size = UDim2.fromScale(1, 1), ZIndex = 7, Parent = cover })
		ok.TextScaled = false
	elseif state == "ready" then
		b.Badge.Visible = true
		local g = make("UIStroke", { Color = Color3.new(1, 1, 1), Thickness = 3, ApplyStrokeMode = Enum.ApplyStrokeMode.Border, Parent = face })
		TweenService:Create(g, TweenInfo.new(0.6, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), { Transparency = 0.8 }):Play()
	end
	return b
end
M.rewardTile = rewardTile

-- ------------------------------------------------------------------ frame
local function block(parent, color, props, kids)
	local o = make("Frame", { BackgroundColor3 = color, Parent = parent }, { Kit.round(Theme.VCORNER) })
	Kit.vink(o)
	for k, v in props or {} do o[k] = v end
	for _, c in kids or {} do c.Parent = o end
	return o
end
local content -- the part below the XP row, redrawn per tab
local function build(gui)
	root = make("TextButton", { Name = "PassPage", Text = "", AutoButtonColor = false, BackgroundColor3 = Color3.new(0, 0, 0), BackgroundTransparency = 0.45, Position = UDim2.fromOffset(-300, -300), Size = UDim2.new(1, 600, 1, 600), Visible = false, ZIndex = 6, Parent = gui })
	-- the backdrop reaches past the safe area; the canvas sits in a frame that matches the screen
	local holder = make("Frame", { Name = "Holder", BackgroundTransparency = 1, Position = UDim2.fromOffset(300, 300), Size = UDim2.new(1, -600, 1, -600), Parent = root })
	canvas = make("Frame", { Name = "Canvas", AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.new(0.5, 0, 0.5, 10), Size = UDim2.fromOffset(W, H), BackgroundTransparency = 1, Parent = holder })
	scale = make("UIScale", { Parent = canvas })
	local function fit()
		local sz = gui.AbsoluteSize
		-- short phone screens use nearly all the height (the title bar may pass under Roblox's top bar buttons' row, never under the buttons)
		local top = if sz.Y < 500 then 8 else game:GetService("GuiService").TopbarInset.Max.Y
		scale.Scale = math.min((sz.X - 24) / W, (sz.Y - top - 14) / (H + 34), 1.25)
		canvas.Position = UDim2.new(0.5, 0, 0.5, top / 2 + 8)
	end
	gui:GetPropertyChangedSignal("AbsoluteSize"):Connect(fit)
	fit()
end

local function draw()
	local p = ctx.P()
	if not p or not root.Visible then return end
	for _, c in canvas:GetChildren() do if not c:IsA("UIScale") then c:Destroy() end end
	local S = p.pass
	local theme = Pass.theme(S.season)
	local look = LOOK[theme] or LOOK.cyber
	local lvl = math.min(50, S.xp // Pass.XP)

	-- body and title bar
	local body = block(canvas, look.body, { Position = UDim2.fromOffset(0, 60), Size = UDim2.fromOffset(W, H - 60) })
	Kit.stripes(body, 0.95)
	local bar = block(canvas, look.bar[1], { Size = UDim2.fromOffset(W, 84), ZIndex = 2 })
	make("UIGradient", { Rotation = 90, Color = ColorSequence.new(Color3.new(1, 1, 1), Color3.fromRGB(190, 190, 190)), Parent = bar })
	Kit.icon("v_pass", 132, { Position = UDim2.fromOffset(-34, -40), Rotation = -12, ZIndex = 4, Parent = bar })
	txt((string.upper(Pass.NAME[theme] or "Rally Pass"):gsub("SEASON", "PASS")), 50, { Position = UDim2.fromOffset(110, 6), Size = UDim2.fromOffset(500, 72), TextXAlignment = Enum.TextXAlignment.Left, ZIndex = 4, Parent = bar })
	local ends = make("Frame", { AnchorPoint = Vector2.new(1, 0.5), Position = UDim2.new(1, -96, 0.5, 0), Size = UDim2.fromOffset(0, 50), AutomaticSize = AUTO.X, BackgroundTransparency = 1, ZIndex = 4, Parent = bar },
		{ Kit.list("x", 8, nil, Enum.VerticalAlignment.Center) })
	Kit.icon("v_clock", 48, { LayoutOrder = 1, ZIndex = 4, Parent = ends })
	txt("ENDS IN", 24, { AutomaticSize = AUTO.X, Size = UDim2.fromOffset(0, 30), LayoutOrder = 2, ZIndex = 4, Parent = ends })
	local endT = txt(clockText(Calendar.seasonEnds(ctx.now())), 38, { TextColor3 = V.yellow[1], AutomaticSize = AUTO.X, Size = UDim2.fromOffset(0, 44), LayoutOrder = 3, ZIndex = 4, Parent = ends })
	task.spawn(function() while endT.Parent do endT.Text = clockText(Calendar.seasonEnds(ctx.now())); task.wait(1) end end)
	local x = Kit.vtile("close", "red", function() ctx.close() end, 64, { iconScale = 0.6 })
	x.AnchorPoint, x.Position, x.ZIndex, x.Parent = Vector2.new(0.5, 0.5), UDim2.new(1, -18, 0, 10), 5, canvas

	-- tabs + Tokens
	local tabs = make("Frame", { Position = UDim2.fromOffset(16, 96), Size = UDim2.fromOffset(600, 50), BackgroundTransparency = 1, Parent = canvas }, { Kit.list("x", 12, nil, Enum.VerticalAlignment.Center) })
	for i, q in { { "Rewards", "v_gift" }, { "Quests", "v_events" }, { "Shop", "v_shop" } } do
		local b = Kit.vbutton(string.upper(q[1]), if tab == q[1] then "red" else "dark", function() tab = q[1]; draw() end, { Size = UDim2.fromOffset(180, 48), TextSize = 24, LayoutOrder = i, Parent = tabs }, q[2])
		if tab ~= q[1] then b.Face.Label.TextTransparency = 0.15 end
	end
	local tokBox = block(canvas, Color3.fromRGB(30, 14, 40), { AnchorPoint = Vector2.new(1, 0), Position = UDim2.fromOffset(W - 16, 98), Size = UDim2.fromOffset(150, 44) })
	Kit.icon("v_token", 52, { AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.new(0, -14, 0.5, 0), ZIndex = 2, Parent = tokBox })
	txt(Kit.short(p.tok or 0), 28, { Position = UDim2.fromOffset(40, 0), Size = UDim2.new(1, -48, 1, 0), TextXAlignment = Enum.TextXAlignment.Right, Parent = tokBox })

	-- left: the best Gold reward, big, and how to get the Gold row
	local left = block(canvas, Color3.fromRGB(70, 170, 255), { Position = UDim2.fromOffset(16, 160), Size = UDim2.fromOffset(236, H - 176) })
	make("UIGradient", { Rotation = 90, Color = ColorSequence.new(Color3.fromRGB(120, 210, 255), Color3.fromRGB(60, 140, 235)), Parent = left })
	txt("GOLD PASS", 30, { TextColor3 = V.yellow[1], Position = UDim2.fromOffset(0, 8), Size = UDim2.new(1, 0, 0, 34), Parent = left })
	local best, bestTier, bestAt = nil, -1, 0
	for i = 1, 50 do
		local r = Pass.gold(i, theme)
		if r then
			local m = main(r)
			local t = m.tier + (if r.racket then 1 else 0)
			if t > bestTier or (t == bestTier and i > bestAt) then best, bestTier, bestAt = m, t, i end
		end
	end
	if best then
		Kit.icon(best.icon, 170, { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 40), Parent = left })
		txt(best.label, 24, { TextColor3 = best.color or Color3.new(1, 1, 1), Position = UDim2.fromOffset(8, 210), Size = UDim2.new(1, -16, 0, 28), TextScaled = true, Parent = left })
		txt(`Tier {bestAt}`, 18, { Position = UDim2.fromOffset(0, 238), Size = UDim2.new(1, 0, 0, 22), Parent = left })
	end
	local goldBtn = Kit.vbutton(if S.gold then "GOLD UNLOCKED" else `GOLD  {Kit.short(10000)}`, "yellow", function() if not S.gold then ctx.act("goldPass") end end,
		{ AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 272), Size = UDim2.fromOffset(212, 62), TextSize = 24, Parent = left }, if S.gold then "v_crown" else "v_feather")
	if S.gold then goldBtn.Active = false end
	if not S.gold and (p.yen or 0) < 10000 then Kit.vdisable(goldBtn, `{Kit.short(10000)} {Currency.NAME}`) end
	-- the Robux upsell: only once both shop products exist (owner: keep it OFF until then)
	if PRODUCTS.premium and PRODUCTS.plus then
		local MPS = game:GetService("MarketplaceService")
		local me = game:GetService("Players").LocalPlayer
		local up = Kit.vbutton("PREMIUM", "yellow", function() MPS:PromptProductPurchase(me, PRODUCTS.premium) end, { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 342), Size = UDim2.fromOffset(212, 52), TextSize = 22, Parent = left }, "v_crown")
		local plus = Kit.vbutton("PREMIUM PLUS: SKIP 10 TIERS", "purple", function() MPS:PromptProductPurchase(me, PRODUCTS.plus) end, { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 400), Size = UDim2.fromOffset(212, 60), TextSize = 18, Parent = left }, "v_crown")
		Kit.rainbowEdge(plus)
		up.Name, plus.Name = "Premium", "PremiumPlus"
	else
		txt("Earn Feathers by playing: the Gold row is never real money.", 15, { Position = UDim2.fromOffset(12, 346), Size = UDim2.new(1, -24, 0, 60), TextWrapped = true, Parent = left })
	end

	-- XP: star with the tier, bar, counter
	local star = Kit.icon("v_star", 74, { Position = UDim2.fromOffset(266, 154), Parent = canvas })
	txt(tostring(lvl), 30, { Position = UDim2.fromOffset(0, 6), Size = UDim2.fromScale(1, 1), Parent = star })
	local xpBar = block(canvas, Color3.fromRGB(24, 18, 28), { Position = UDim2.fromOffset(350, 160), Size = UDim2.fromOffset(440, 40), ClipsDescendants = false })
	local k = if lvl >= 50 then 1 else (S.xp % Pass.XP) / Pass.XP
	make("Frame", { BackgroundColor3 = V.green[1], Size = UDim2.new(k, 0, 1, 0), Visible = k > 0, Parent = xpBar }, { Kit.round(Theme.VCORNER) })
	txt(if lvl >= 50 then "MAX" else `{S.xp % Pass.XP} / {Pass.XP} XP`, 24, { Size = UDim2.fromScale(1, 1), ZIndex = 2, Parent = xpBar })
	txt(`TIER {lvl} / 50`, 30, { AnchorPoint = Vector2.new(1, 0), Position = UDim2.fromOffset(W - 18, 160), Size = UDim2.fromOffset(180, 40), TextXAlignment = Enum.TextXAlignment.Right, Parent = canvas })
	local hint = make("Frame", { Position = UDim2.fromOffset(350, 204), Size = UDim2.fromOffset(400, 26), BackgroundTransparency = 1, Parent = canvas }, { Kit.list("x", 6, nil, Enum.VerticalAlignment.Center) })
	Kit.icon("v_events", 26, { LayoutOrder = 1, Parent = hint })
	txt("Earn XP through quests and matches", 18, { TextColor3 = Color3.fromRGB(150, 225, 255), AutomaticSize = AUTO.X, Size = UDim2.fromOffset(0, 22), LayoutOrder = 2, Parent = hint })

	-- the tab's content
	content = block(canvas, look.panel, { Position = UDim2.fromOffset(266, 238), Size = UDim2.fromOffset(W - 282, H - 254) })
	if tab == "Rewards" then
		-- row labels
		local free = Kit.vtile("v_spin", "blue", nil, 96, { label = "FREE", iconScale = 0.8 })
		free.Position, free.Parent = UDim2.fromOffset(10, 44), content
		local gold = Kit.vtile("v_crown", "yellow", nil, 96, { label = "GOLD", iconScale = 0.8 })
		gold.Position, gold.Parent = UDim2.fromOffset(10, 178), content
		local track = make("ScrollingFrame", { Position = UDim2.fromOffset(118, 2), Size = UDim2.new(1, -122, 1, -4), BackgroundTransparency = 1, ScrollingDirection = Enum.ScrollingDirection.X,
			CanvasSize = UDim2.new(), AutomaticCanvasSize = AUTO.X, ScrollBarThickness = 8, ScrollBarImageColor3 = V.yellow[1], Parent = content },
			{ Kit.list("x", 10), make("UIPadding", { PaddingLeft = UDim.new(0, 8), PaddingTop = UDim.new(0, 8), PaddingRight = UDim.new(0, 16) }) })
		for i = 1, 50 do
			local c = make("Frame", { Size = UDim2.fromOffset(118, 290), BackgroundTransparency = 1, LayoutOrder = i, Parent = track })
			local cur = i == math.min(50, lvl + 1)
			local tag = block(c, if cur then V.yellow[1] elseif i <= lvl then V.green[2] else Color3.fromRGB(24, 18, 28), { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 0), Size = UDim2.fromOffset(64, 28) })
			txt(tostring(i), 22, { Size = UDim2.fromScale(1, 1), TextColor3 = if cur then V.ink else Color3.new(1, 1, 1), Parent = tag })
			local got, gotG = table.find(S.claimed, i), table.find(S.claimedGold, i)
			local fs = if got then "claimed" elseif i <= lvl then "ready" else "locked"
			local gs = if gotG then "claimed" elseif i <= lvl and S.gold then "ready" else "locked"
			local a = rewardTile(Pass.free(i, theme) or {}, false, fs, 112)
			a.Position, a.Parent = UDim2.fromOffset(3, 38), c
			local b = rewardTile(Pass.gold(i, theme) or {}, true, gs, 112)
			b.Position, b.Parent = UDim2.fromOffset(3, 172), c
		end
		-- start at the current tier
		task.defer(function() track.CanvasPosition = Vector2.new(math.max(0, (lvl - 1) * 128), 0) end)
		-- Claim all, when anything is ready
		local ready = false
		for i = 1, lvl do if not table.find(S.claimed, i) or (S.gold and not table.find(S.claimedGold, i)) then ready = true; break end end
		if ready then
			local ca = Kit.vbutton("CLAIM ALL", "green", function() ctx.act("claimPass") end, { AnchorPoint = Vector2.new(1, 1), Position = UDim2.new(1, -10, 0, -8), Size = UDim2.fromOffset(170, 46), TextSize = 22, Parent = content }, "v_gift")
			ca.ZIndex = 3
		end
	elseif tab == "Quests" then
		local list = make("ScrollingFrame", { Position = UDim2.fromOffset(8, 8), Size = UDim2.new(1, -16, 1, -16), BackgroundTransparency = 1, CanvasSize = UDim2.new(), AutomaticCanvasSize = AUTO.Y,
			ScrollBarThickness = 8, ScrollBarImageColor3 = V.yellow[1], Parent = content }, { Kit.list("y", 10), make("UIPadding", { PaddingRight = UDim.new(0, 12), PaddingTop = UDim.new(0, 4), PaddingLeft = UDim.new(0, 4) }) })
		local n = 0
		local function quest(str, have, need, pay, got)
			n += 1
			local q = block(list, Color3.fromRGB(70, 44, 96), { Size = UDim2.new(1, -4, 0, 70), LayoutOrder = n })
			txt(str .. (if got then "  ✓" else ""), 20, { Position = UDim2.fromOffset(14, 6), Size = UDim2.new(0.62, 0, 0, 26), TextXAlignment = Enum.TextXAlignment.Left, TextScaled = true, TextTransparency = if got then 0.4 else 0, Parent = q })
			local bar = block(q, Color3.fromRGB(24, 18, 28), { Position = UDim2.fromOffset(14, 38), Size = UDim2.new(0.62, 0, 0, 22) })
			make("Frame", { BackgroundColor3 = V.blue[1], Size = UDim2.new(math.clamp(have / need, 0, 1), 0, 1, 0), Visible = have > 0, Parent = bar }, { Kit.round(Theme.VCORNER) })
			txt(`{math.min(have, need)} / {need}`, 16, { Size = UDim2.fromScale(1, 1), ZIndex = 2, Parent = bar })
			txt(pay, 20, { AnchorPoint = Vector2.new(1, 0.5), Position = UDim2.new(1, -14, 0.5, 0), Size = UDim2.new(0.34, 0, 0, 26), TextColor3 = V.yellow[1], TextXAlignment = Enum.TextXAlignment.Right, TextScaled = true, Parent = q })
		end
		local function head(str)
			n += 1
			txt(str, 26, { Size = UDim2.new(1, 0, 0, 32), TextXAlignment = Enum.TextXAlignment.Left, LayoutOrder = n, Parent = list })
		end
		n += 1
		Kit.vbutton("CLAIM FINISHED", "green", function() ctx.act("claimMissions") end, { Size = UDim2.fromOffset(240, 50), TextSize = 22, LayoutOrder = n, Parent = list }, "v_gift")
		for _, kind in { "daily", "weekly" } do
			head(if kind == "daily" then "DAILY" else "WEEKLY")
			local pay = PassData[kind]
			for _, q in p.quests[kind] do quest(Pass.missionText(q.id, q.need), q.n, q.need, `+{pay.xp} XP  +{Kit.short(pay.yen)} {Currency.NAME}`, q.got) end
		end
		local E = PassData.events[p.event.week % #PassData.events + 1]
		head("OPERATION: " .. string.upper(E.name))
		for i, s in E.steps do quest(Pass.missionText(s[1], s[2]), p.event.n[i] or 0, s[2], "step " .. i, p.event.got[i]) end
	else -- Shop: buy a tier, redo, Gold, past passes
		local list = make("ScrollingFrame", { Position = UDim2.fromOffset(8, 8), Size = UDim2.new(1, -16, 1, -16), BackgroundTransparency = 1, CanvasSize = UDim2.new(), AutomaticCanvasSize = AUTO.Y,
			ScrollBarThickness = 8, ScrollBarImageColor3 = V.yellow[1], Parent = content }, { Kit.list("y", 12), make("UIPadding", { PaddingRight = UDim.new(0, 12), PaddingTop = UDim.new(0, 6), PaddingLeft = UDim.new(0, 6) }) })
		local n = 0
		local function offer(icon, title, sub, label, color, fn, can)
			n += 1
			local q = block(list, Color3.fromRGB(70, 44, 96), { Size = UDim2.new(1, -6, 0, 84), LayoutOrder = n })
			Kit.icon(icon, 84, { Position = UDim2.fromOffset(4, -6), Parent = q })
			txt(title, 24, { Position = UDim2.fromOffset(96, 10), Size = UDim2.new(1, -330, 0, 30), TextXAlignment = Enum.TextXAlignment.Left, TextScaled = true, Parent = q })
			txt(sub, 16, { Position = UDim2.fromOffset(96, 44), Size = UDim2.new(1, -330, 0, 30), TextXAlignment = Enum.TextXAlignment.Left, TextWrapped = true, TextColor3 = Color3.fromRGB(220, 210, 240), Parent = q })
			local b = Kit.vbutton(label, color, fn, { AnchorPoint = Vector2.new(1, 0.5), Position = UDim2.new(1, -12, 0.5, 0), Size = UDim2.fromOffset(210, 56), TextSize = 22, Parent = q })
			if can == false then Kit.vdisable(b) end
			return b
		end
		local price = Pass.tierPrice(S.xp)
		offer("v_star", "Buy a tier", "Jump to the next tier at once.", `{price} TOKENS`, "purple", function() ctx.act("buyTier") end, lvl < 50 and (p.tok or 0) >= price)
		offer("v_crown", "Gold row", "Unlock every Gold reward of this pass.", if S.gold then "UNLOCKED" else `{Kit.short(10000)} {string.upper(Currency.NAME)}`, "yellow",
			function() ctx.act("goldPass") end, not S.gold and (p.yen or 0) >= 10000)
		if lvl >= 50 then
			offer("v_trophy", "Redo the pass", "Back to tier 0, every reward again. Gold stays.", "1,000 TOKENS", "red", function()
				ctx.confirm("Go back to tier 0 and earn every reward again for 1,000 Tokens? Unclaimed rewards are paid first, Gold stays unlocked.", function() ctx.act("redoPass") end)
			end, (p.tok or 0) >= 1000)
		end
		-- ended passes: unlock, earn XP, claim
		for _, th in { "cyber", "jojo" } do
			if th == theme or (th == "jojo" and S.season <= Pass.JOJO) then continue end
			local Q = p.arc[th]
			if not Q then
				offer("v_pass", Pass.NAME[th], "An ended pass. Unlock it to play it again.", "1,200 TOKENS", "orange", function()
					ctx.confirm("Unlock the " .. Pass.NAME[th] .. " pass for 1,200 Tokens?", function() ctx.act("arcUnlock", th) end)
				end, (p.tok or 0) >= 1200)
			else
				local l = math.min(50, Q.xp // 400)
				offer("v_pass", `{Pass.NAME[th]}: tier {l}`, if p.arcOn == th then "Match XP goes to this pass too." else "Switch it on to earn match XP for it.",
					if p.arcOn == th then "EARNING XP" else "EARN XP HERE", "blue", function() ctx.act("arcPlay", if p.arcOn == th then "" else th) end)
				offer("v_gift", `{Pass.NAME[th]}: rewards`, "Claim every reached tier.", "CLAIM ALL", "green", function() ctx.act("arcClaim", th) end)
			end
		end
	end
	M.dress(Theme.dress(ctx.now()), bar, left)
end
M.draw = draw

-- ------------------------------------------------------------------ seasonal dressing (optional layer)
-- "snow": snow caps on the title bar and the left card, two bells, a few falling flakes. nil: nothing.
function M.dress(kind, bar, left)
	if kind ~= "snow" then return end
	local function cap(parent, x, w, h)
		local c = make("Frame", { BackgroundColor3 = Color3.new(1, 1, 1), Position = UDim2.fromOffset(x, -h * 0.45), Size = UDim2.fromOffset(w, h), ZIndex = 6, Parent = parent },
			{ make("UICorner", { CornerRadius = UDim.new(0.5, 0) }) })
		make("UIStroke", { Color = Color3.fromRGB(170, 200, 235), Thickness = 2, Parent = c })
	end
	for i, q in { { 120, 120, 26 }, { 230, 90, 20 }, { 330, 150, 28 }, { 470, 110, 22 }, { 640, 130, 26 }, { 790, 100, 22 } } do cap(bar, q[1], q[2], q[3]) end
	cap(left, 10, 120, 24); cap(left, 110, 110, 20)
	Kit.icon("v_bell", 60, { Position = UDim2.new(1, -430, 0, -12), Rotation = -14, ZIndex = 6, Parent = bar })
	Kit.icon("v_bell", 46, { Position = UDim2.new(1, -392, 0, -4), Rotation = 12, ZIndex = 6, Parent = bar })
	-- flakes drift down over the page, clipped to it
	local sky = make("Frame", { Name = "Snow", BackgroundTransparency = 1, ClipsDescendants = true, Size = UDim2.fromScale(1, 1), ZIndex = 9, Parent = canvas })
	for i = 1, 28 do
		local f = make("Frame", { BackgroundColor3 = Color3.new(1, 1, 1), BackgroundTransparency = 0.25, Size = UDim2.fromOffset(6 + i % 4 * 2, 6 + i % 4 * 2), ZIndex = 9, Parent = sky },
			{ make("UICorner", { CornerRadius = UDim.new(0.5, 0) }) })
		local x = math.random()
		local function fall()
			if not f.Parent then return end
			f.Position = UDim2.new(x, 0, 0, -12)
			local t = TweenService:Create(f, TweenInfo.new(6 + math.random() * 5, Enum.EasingStyle.Linear), { Position = UDim2.new(x + (math.random() - 0.5) * 0.08, 0, 1, 12) })
			t.Completed:Connect(fall)
			t:Play()
		end
		task.delay(math.random() * 8, fall)
	end
end

function M.init(gui, c)
	ctx = c
	build(gui)
end
function M.open(t)
	if t == "Missions" then t = "Quests" elseif t == "Past passes" then t = "Shop" end
	if t then tab = t end
	root.Visible = true
	draw()
end
function M.close() if root then root.Visible = false; for _, c in canvas:GetChildren() do if not c:IsA("UIScale") then c:Destroy() end end end end
return M
