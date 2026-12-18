--!nonstrict
-- In-match display: score, crosshair, meters, buff chips, call-outs
local TweenService = game:GetService("TweenService")
local Debris = game:GetService("Debris")
local Shared = game:GetService("ReplicatedStorage").Shared
local C = require(Shared.Config)
local Tech = require(Shared.Techniques)
local Kit = require(script.Parent.Kit)
local Controls = require(script.Parent.Controls)
local make, COL = Kit.make, Kit.COL
local M = { onPause = function() end }
local CENTER = Enum.TextXAlignment.Center

local gui = Kit.gui("Hud", 2)
gui.Enabled = false
local full = Kit.gui("Crosshair", 1, Enum.ScreenInsets.None)
full.Enabled = false
local cross = make("Frame", { Size = UDim2.fromOffset(26, 26), AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.41), BackgroundTransparency = 1, Parent = full })
for _, q in { { 0.5, 0, 2, 8 }, { 0.5, 1, 2, 8 }, { 0, 0.5, 8, 2 }, { 1, 0.5, 8, 2 } } do
	make("Frame", { AnchorPoint = Vector2.new(q[1], q[2]), Position = UDim2.fromScale(q[1], q[2]), Size = UDim2.fromOffset(q[3], q[4]), BackgroundColor3 = COL.chalk, Parent = cross }, { Kit.stroke(COL.ink, 1, 0.3) })
end

-- score: one panel at the top centre, each side in its team colour
local Theme, T = Kit.Theme, Kit.T
local top = make("Frame", { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 8), Size = UDim2.fromOffset(520, 64), BackgroundColor3 = T.base, BackgroundTransparency = 0.08, Parent = gui },
	{ Kit.round(Theme.CORNER.l), Kit.stroke(T.navy, 3) })
Kit.stripes(top, 0.93)
local function side(x, align)
	local holder = make("Frame", { AnchorPoint = Vector2.new(x, 0.5), Position = UDim2.new(x, if x == 0 then 8 else -8, 0.5, 0), Size = UDim2.new(0.36, 0, 1, -16), BackgroundColor3 = C.TEAM[1], Parent = top },
		{ Kit.round(Theme.CORNER.m), Kit.stroke(T.navy, 2) })
	local n = Kit.text("", Theme.SIZE.body, T.text, Kit.HEAD, { Position = UDim2.fromOffset(10, 0), Size = UDim2.new(1, -20, 1, 0), TextXAlignment = align, AutomaticSize = Enum.AutomaticSize.None,
		TextTruncate = Enum.TextTruncate.AtEnd, TextWrapped = false, Parent = holder })
	return n, holder
end
local nameL, dotL = side(0, Enum.TextXAlignment.Left)
local nameR, dotR = side(1, Enum.TextXAlignment.Right)
local score = Kit.text("0 - 0", Theme.SIZE.score, T.text, Kit.HEAD, { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(130, 56), TextXAlignment = CENTER,
	AutomaticSize = Enum.AutomaticSize.None, TextWrapped = false, Parent = top })
-- the serving side gets a shuttle mark
local serveL = Kit.icon("shuttle", 30, { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.new(0, 0, 1, 0), ZIndex = 3, Parent = dotL })
local serveR = Kit.icon("shuttle", 30, { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.new(1, 0, 1, 0), ZIndex = 3, Parent = dotR })
local sub = Kit.text("", Theme.SIZE.body, T.gold, Kit.HEAD, { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 78), Size = UDim2.fromOffset(420, 22), TextXAlignment = CENTER, Parent = gui })
local menu = Kit.button("Menu", "dark", function() M.onPause() end, { AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -10, 0, 8), Size = UDim2.fromOffset(96, 46), TextSize = Theme.SIZE.small, Parent = gui })

-- abilities: round buttons with their key, bottom centre. Display only; the keys and the phone buttons do the work.
local meters = make("Frame", { AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -18), Size = UDim2.fromOffset(0, 104), AutomaticSize = Enum.AutomaticSize.X, BackgroundTransparency = 1, Parent = gui },
	{ Kit.list("x", 14, Enum.HorizontalAlignment.Center, Enum.VerticalAlignment.Bottom) })
local function meter(order, icon, color, size)
	local holder = make("Frame", { LayoutOrder = order, Size = UDim2.fromOffset(size or 76, 104), BackgroundTransparency = 1, Parent = meters })
	local b = Kit.roundButton(icon, "", size or 76, color, { AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -10), Interactable = false, Parent = holder })
	local key = Kit.text("", 15, T.navy, Kit.HEAD, { BackgroundTransparency = 0, BackgroundColor3 = T.text, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.new(0.5, 0, 1, -8), Size = UDim2.fromOffset(0, 22),
		AutomaticSize = Enum.AutomaticSize.X, TextWrapped = false, TextXAlignment = CENTER, ZIndex = 6, Parent = holder }, nil)
	key:FindFirstChildOfClass("UIStroke"):Destroy()
	Kit.round(6).Parent = key; Kit.stroke(T.navy, 2).Parent = key; Kit.pad(6, 0).Parent = key
	local label = Kit.text("", Theme.SIZE.small, T.text, Kit.HEAD, { AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -(size or 76) - 14), Size = UDim2.fromOffset(150, 18),
		AutomaticSize = Enum.AutomaticSize.None, TextXAlignment = CENTER, TextWrapped = false, Parent = holder })
	return { f = holder, b = b, set = function(k, keyText, secs, name, c)
		Kit.cool(b, k, secs)
		key.Visible = keyText ~= nil and keyText ~= ""
		if key.Text ~= (keyText or "") then key.Text = keyText or "" end
		if label.Text ~= (name or "") then label.Text = name or "" end
		if c then b.Inner.Ring.Color = c end
	end }
end
local mDash = meter(1, "dash", T.aqua, 72)
local mPower = meter(2, "power", T.lead, 88)
local mSkill = meter(3, "technique", T.gold, 80)
local mAwk = meter(4, "awaken", Kit.hex("#B45CFF"), 72)
local mRush = meter(5, "phantom", T.go, 64)
local mDuo = meter(6, "shield", T.go, 64)
-- Event Horizon / Cupidium: one small bar per power, to the right of the buttons
local powers = make("Frame", { AnchorPoint = Vector2.new(0, 1), Position = UDim2.new(0.5, 250, 1, -24), Size = UDim2.fromOffset(210, 0), AutomaticSize = Enum.AutomaticSize.Y, BackgroundTransparency = 1, Parent = gui }, { Kit.list("y", 6) })
local rows = {}
-- one row per power (what the server sent: { name, fill, text, key? })
function M.powers(list)
	local touch = Controls.isTouch()
	powers.Position, powers.AnchorPoint = if touch then UDim2.new(0, 14, 0, 90) else UDim2.new(0.5, 250, 1, -24), Vector2.new(0, if touch then 0 else 1)
	for i, q in list do
		local w = rows[i]
		if not w then
			local fill = make("Frame", { BackgroundColor3 = T.go, Size = UDim2.fromScale(0, 1) }, { Kit.round(Theme.CORNER.s) })
			local name = Kit.text("", Theme.SIZE.small, T.text, Kit.HEAD, { Position = UDim2.fromOffset(10, 0), Size = UDim2.new(1, -20, 1, 0), AutomaticSize = Enum.AutomaticSize.None, ZIndex = 3 })
			local val = Kit.text("", Theme.SIZE.small, T.text, Kit.HEAD, { Position = UDim2.fromOffset(10, 0), Size = UDim2.new(1, -20, 1, 0), AutomaticSize = Enum.AutomaticSize.None, TextXAlignment = Enum.TextXAlignment.Right, ZIndex = 3 })
			w = { f = make("Frame", { LayoutOrder = i, Size = UDim2.new(1, 0, 0, 30), BackgroundColor3 = T.base, BackgroundTransparency = 0.08, ClipsDescendants = true, Parent = powers },
				{ Kit.round(Theme.CORNER.s), Kit.stroke(T.navy, 2), fill, name, val }), fill = fill, name = name, val = val }
			rows[i] = w
		end
		w.f.Visible = true
		w.fill.Size, w.name.Text, w.val.Text = UDim2.fromScale(q[2], 1), if q[4] and not touch then `{q[1]} [{Controls.label(q[4])}]` else q[1], q[3]
		w.fill.BackgroundColor3 = (if M.cupid then Kit.hex("#d8407a") else Kit.hex("#7a3ad0")):Lerp(T.base, if q[2] >= 1 then 0 else 0.35)
	end
	for i = #list + 1, #rows do rows[i].f.Visible = false end
end
local chips = make("Frame", { AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -150), Size = UDim2.fromOffset(700, 30), BackgroundTransparency = 1, Parent = gui }, { Kit.list("x", 6, Enum.HorizontalAlignment.Center) })
local hint = Kit.text("", Theme.SIZE.button, T.text, Kit.HEAD, { AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -184), Size = UDim2.fromOffset(520, 24), TextXAlignment = CENTER, TextStrokeTransparency = 0.4, Parent = gui })
local rally = Kit.text("", Theme.SIZE.title, T.gold, Kit.HEAD, { AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -14, 0.2, 0), Size = UDim2.fromOffset(160, 30), TextXAlignment = Enum.TextXAlignment.Right, TextStrokeTransparency = 0.5, Parent = gui })
local pops = make("Frame", { AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(600, 150), BackgroundTransparency = 1, Parent = gui }, { Kit.list("y", 2, Enum.HorizontalAlignment.Center) })
local frame = make("Frame", { Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Parent = full }, { make("UIStroke", { Name = "Edge", Thickness = 14, Transparency = 1, ApplyStrokeMode = Enum.ApplyStrokeMode.Border, BorderStrokePosition = Enum.BorderStrokePosition.Inner }) })

local popN = 0
function M.pop(text, color, size)
	popN += 1
	local o = Kit.text(text, math.floor((size or 26) * 1.15), Kit.hex(color or "#fbf6ea"), Kit.HEAD, { TextXAlignment = CENTER, LayoutOrder = popN, Parent = pops })
	local ink = o:FindFirstChildOfClass("UIStroke")
	local kids = {}
	for _, c in pops:GetChildren() do if c:IsA("TextLabel") then table.insert(kids, c) end end
	table.sort(kids, function(a, b) return a.LayoutOrder < b.LayoutOrder end)
	while #kids > 3 do table.remove(kids, 1):Destroy() end
	local s = make("UIScale", { Scale = 0.6, Parent = o })
	TweenService:Create(s, TweenInfo.new(0.18, Enum.EasingStyle.Back), { Scale = 1 }):Play()
	TweenService:Create(o, TweenInfo.new(0.35, Enum.EasingStyle.Quad, Enum.EasingDirection.In, 0, false, 1), { TextTransparency = 1 }):Play()
	if ink then TweenService:Create(ink, TweenInfo.new(0.35, Enum.EasingStyle.Quad, Enum.EasingDirection.In, 0, false, 1), { Transparency = 1 }):Play() end
	Debris:AddItem(o, 1.4)
end
-- a name banner when someone uses a technique or awakens
function M.cut(a, text, color, big)
	local c = Kit.hex(color)
	local o = make("Frame", { AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.new(0, -380, if big then 0.36 else 0.5, 0), Size = UDim2.fromOffset(if big then 380 else 280, if big then 80 else 58), BackgroundColor3 = T.base, BackgroundTransparency = 0.05, Parent = gui },
		{ Kit.round(Theme.CORNER.m), Kit.stroke(T.navy, 3), make("Frame", { Size = UDim2.new(0, 8, 1, 0), BackgroundColor3 = c }, { Kit.round(4) }),
			Kit.text(a.name, 14, T.dim, Kit.BOLD, { Position = UDim2.fromOffset(20, 6) }),
			Kit.text(text, if big then 30 else 22, c:Lerp(Color3.new(1, 1, 1), 0.25), Kit.HEAD, { Position = UDim2.fromOffset(20, 24), Size = UDim2.new(1, -24, 0, if big then 40 else 24), AutomaticSize = Enum.AutomaticSize.None, TextScaled = true }) })
	TweenService:Create(o, TweenInfo.new(0.22, Enum.EasingStyle.Quad), { Position = UDim2.new(0, 10, if big then 0.36 else 0.5, 0) }):Play()
	task.delay(if big then 2 else 1.2, function() TweenService:Create(o, TweenInfo.new(0.25), { Position = UDim2.new(0, -400, if big then 0.36 else 0.5, 0) }):Play() end)
	Debris:AddItem(o, 2.6)
end

local cur
local function names(m, team)
	local out = {}
	for _, a in m.q.actors do if a.team == team then table.insert(out, a.name) end end
	return table.concat(out, ", ")
end
local function draw(m)
	local mine, theirs = m.score[m.team], m.score[3 - m.team]
	score.Text = if m.q.wall then tostring(m.rally or 0) else `{mine} - {theirs}`
	serveL.Visible, serveR.Visible = m.serveTeam == m.team, m.serveTeam ~= nil and m.serveTeam ~= m.team
end
function M.start(m)
	cur = m
	gui.Enabled, full.Enabled = true, true
	nameL.Text, nameR.Text = names(m, m.team), names(m, 3 - m.team)
	dotL.BackgroundColor3, dotR.BackgroundColor3 = C.TEAM[m.team]:Lerp(T.base, 0.25), C.TEAM[3 - m.team]:Lerp(T.base, 0.25)
	local a = m.mine
	meters.Visible, chips.Visible, cross.Visible, menu.Visible = not m.watch, not m.watch, not m.watch, not m.clip
	mSkill.f.Visible, mAwk.f.Visible = a.skill ~= "", Tech.AWAKEN[a.skill] ~= nil
	local S = a.stand and Tech.STANDS[a.stand]
	mRush.f.Visible, mDuo.f.Visible = S ~= nil and table.find(S.kit, "rush") ~= nil, S ~= nil and table.find(S.kit, "duo") ~= nil
	hint.Text, rally.Text, sub.Text = "", "", m.q.label or ""
	M.cupid = a.racket == "cupidium"
	M.powers({})
	frame.Edge.Transparency = 1
	draw(m)
	M.buffs({}, {})
end
function M.stop() gui.Enabled, full.Enabled, cur = false, false, nil end
function M.show(on) if cur then gui.Enabled, full.Enabled = on, on end end
function M.intro()
	local q = cur.q
	M.pop(if q.wall then "ONE RALLY. KEEP IT ALIVE." elseif q.endless then "ENDLESS" elseif q.timeLimit then q.timeLimit .. " SECONDS" else "FIRST TO " .. q.points, "#fbf6ea", 34)
end
function M.serve(q)
	draw(cur)
	rally.Text = ""
	hint.Text = if q.by == cur.me then (if Controls.isTouch() then "Your serve: tap SWING" else `Your serve: press {Controls.label("swing")}`) else cur.q.actors[q.by].name .. " serves"
end
local SK = { requiem = "Never Happened", kcrimson = "Time erased!", guard = "GUARDED", web = "Caught in the web", zone = "Zone return", duo = "Partner return", hollow = "Ghost return" }
function M.hit(h, mine)
	hint.Text = ""
	rally.Text = if h.rally >= 2 and not cur.q.wall then h.rally .. " rally" else ""
	if cur.q.wall then draw(cur) end
	if h.rally % 5 == 0 and h.rally > 0 and (h.rally <= 20 or h.rally % 10 == 0) then M.pop(h.rally .. "-SHOT RALLY!", "#ffcf5c") end
	if h.titan and not (cur.team == h.team) then M.pop("SENT BACK!", "#e8d8b8") end
	if SK[h.sk] then M.pop(SK[h.sk], "#8fd3ff") end
	if h.st.j then M.pop("SWERVE!", if h.team == 1 then "#3df5c8" else "#ff7ae0") elseif h.kind == "smash" and mine then M.pop("SMASH!", "#ff6a4a", 32) elseif h.pf and mine then M.pop("PERFECT", "#ffcf5c", 22) end
end
function M.point(q)
	draw(cur)
	hint.Text = ""
	if q.team == 0 then M.pop("ONE MORE TRY: point erased", "#ff8ad8"); return end
	if cur.q.wall then return end
	if cur.watch then
		M.pop("POINT: " .. names(cur, q.team), if q.team == 1 then "#6fa8ff" else "#ff8098", 30)
		if q.matchPoint then M.pop("MATCH POINT: " .. names(cur, q.matchPoint), "#ffcf5c", 22) end
		return
	end
	local won = q.team == cur.team
	M.pop((if won then "POINT!" else "POINT LOST") .. (if q.reason == "out" then " OUT" else ""), if won then "#74d38f" else "#ff8070", 36)
	if q.streak >= 3 then M.pop(q.streak .. " in a row" .. (if won then "!" else " for them"), if won then "#74d38f" else "#ff8070", 20) end
	if q.matchPoint then M.pop("MATCH POINT", if q.matchPoint == cur.team then "#74d38f" else "#ff8070", 24) end
end
function M.buffs(list, was)
	for _, c in chips:GetChildren() do if c:IsA("Frame") then c:Destroy() end end
	local bad = nil
	for k, left in list do
		local D, A, s = Tech.DEBUFF[k], string.sub(k, 1, 1) == "+", Tech.BY_ID[if string.sub(k, 1, 1) == "+" then string.sub(k, 2) else k]
		if k == "awaken" or (A and list[string.sub(k, 2)]) then continue end
		local name = if D then `{D.name}: {D.fx}` elseif A then s.name .. ": next shot" elseif s then s.name else nil
		if not name then continue end
		local color = Kit.hex(if D then "#ff8070" else s.color)
		make("Frame", { Size = UDim2.fromOffset(0, 30), AutomaticSize = Enum.AutomaticSize.X, BackgroundColor3 = T.base, BackgroundTransparency = 0.05, Parent = chips }, { Kit.round(15), Kit.stroke(color, 2), Kit.pad(12, 2),
			make("TextLabel", { Text = name, TextSize = 15, FontFace = Kit.HEAD, TextColor3 = color:Lerp(Color3.new(1, 1, 1), 0.4), AutomaticSize = Enum.AutomaticSize.X, Size = UDim2.fromScale(0, 1) }) })
		if D and not was[k] then bad = D end
	end
	if bad then M.pop(bad.name .. "!", "#ff8070", 28) end
	local a = cur and cur.mine
	local glow = if list.awaken and a then Tech.BY_ID[a.skill].color else nil
	if glow then frame.Edge.Color = Kit.hex(glow) end
	TweenService:Create(frame.Edge, TweenInfo.new(0.4), { Transparency = if glow then 0.45 else 1 }):Play()
end
function M.frame(m, dt)
	local s, d = m.sim, m.d
	if not d then return end
	local touch = Controls.isTouch()
	meters.Position = if touch then UDim2.new(0.5, -20, 1, -8) else UDim2.new(0.5, 0, 1, -18)
	local function key(k) return if touch then "" else Controls.label(k) end
	-- power: the cover drains as the charge fills; the ring warms up from aqua to pink
	local p = if s.sw == 1 then s.charge else 0
	mPower.set(if p > 0 then 1 - p else 0, key("swing"), nil, if p >= 1 then "FULL!" elseif p > 0 then "Power" else "", if p >= 1 then Kit.hex("#ff5ca8") elseif p >= 0.66 then T.lead elseif p >= 0.33 then T.gold else T.aqua)
	mDash.set(math.clamp(s.dashCd / d.dashCd, 0, 1), key("dash"), s.dashCd, "")
	local a = m.mine
	if a.skill ~= "" then
		local S = Tech.BY_ID[a.skill]
		mSkill.set(math.clamp(m.cds[1] / S.cd, 0, 1), key("skill"), m.cds[1], S.name, Kit.hex(S.color))
		-- awakening fills up from hits: the cover drains as the bar fills
		local aw = m.buffs[m.me].awaken
		mAwk.set(if aw or m.cds[2] >= 1 then 0 else 1 - m.cds[2], key("awaken"), nil, if aw then "AWAKENED" elseif m.cds[2] >= 1 then "AWAKEN!" else `{math.floor(m.cds[2] * 100)}%`)
	end
	mRush.set(math.clamp(m.cds[3] / Tech.ST.RUSH_CD, 0, 1), key("rush"), m.cds[3], "Rush")
	mDuo.set(math.clamp(m.cds[4] / Tech.ST.DUO_CD, 0, 1), key("duo"), m.cds[4], "Partner")
	if m.q.timeLimit and (m.state == "rally" or m.state == "serve") and not m.paused then
		m.clock = (m.clock or 0) + dt
		sub.Text = math.max(0, math.ceil(m.q.timeLimit - m.clock)) .. " s left"
	end
end
M.menuButton = menu
return M
