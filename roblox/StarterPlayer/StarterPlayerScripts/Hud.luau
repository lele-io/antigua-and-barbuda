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

-- score
local top = make("Frame", { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 4), Size = UDim2.fromOffset(330, 58), BackgroundColor3 = COL.bg, BackgroundTransparency = 0.2, Parent = gui }, { Kit.round(14) })
local function side(x, align)
	local n = Kit.text("", 14, COL.text, Kit.BOLD, { Position = UDim2.new(x, if x == 0 then 12 else -12, 0, 8), AnchorPoint = Vector2.new(x, 0), Size = UDim2.new(0.34, 0, 0, 42), TextXAlignment = align, AutomaticSize = Enum.AutomaticSize.None, TextTruncate = Enum.TextTruncate.AtEnd, TextWrapped = true, Parent = top })
	return n
end
local nameL, nameR = side(0, Enum.TextXAlignment.Left), side(1, Enum.TextXAlignment.Right)
local score = Kit.text("0 - 0", 34, COL.chalk, Kit.HEAD, { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.45), Size = UDim2.fromOffset(120, 40), TextXAlignment = CENTER, AutomaticSize = Enum.AutomaticSize.None, TextWrapped = false, Parent = top })
local dotL = make("Frame", { Size = UDim2.fromOffset(120, 4), AnchorPoint = Vector2.new(0, 1), Position = UDim2.new(0, 12, 1, -3), BackgroundColor3 = C.TEAM[1], Parent = top }, { Kit.round(2) })
local dotR = make("Frame", { Size = UDim2.fromOffset(120, 4), AnchorPoint = Vector2.new(1, 1), Position = UDim2.new(1, -12, 1, -3), BackgroundColor3 = C.TEAM[2], Parent = top }, { Kit.round(2) })
local sub = Kit.text("", 14, COL.sun, Kit.BOLD, { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 66), Size = UDim2.fromOffset(420, 20), TextXAlignment = CENTER, TextStrokeTransparency = 0.5, Parent = gui })
local menu = Kit.button("Menu", "dark", function() M.onPause() end, { AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -8, 0, 6), Size = UDim2.fromOffset(74, 38), TextSize = 14, Parent = gui })

-- meters: bottom centre on a computer, above the thumbs on a phone
local meters = make("Frame", { AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -14), Size = UDim2.fromOffset(460, 0), AutomaticSize = Enum.AutomaticSize.Y, BackgroundTransparency = 1, Parent = gui }, { Kit.list("x", 8, Enum.HorizontalAlignment.Center, Enum.VerticalAlignment.Bottom) })
local function meter(order, color)
	local fill = make("Frame", { BackgroundColor3 = color, Size = UDim2.fromScale(0, 1) }, { Kit.round(8) })
	local label = Kit.text("", 13, COL.chalk, Kit.BOLD, { Size = UDim2.fromScale(1, 1), AutomaticSize = Enum.AutomaticSize.None, TextXAlignment = CENTER, TextStrokeTransparency = 0.5, TextTruncate = Enum.TextTruncate.AtEnd, TextWrapped = false, ZIndex = 3 })
	local f = make("Frame", { LayoutOrder = order, Size = UDim2.fromOffset(106, 26), BackgroundColor3 = COL.bg, BackgroundTransparency = 0.15, ClipsDescendants = true, Parent = meters }, { Kit.round(8), fill, label })
	return { f = f, set = function(k, text, c)
		fill.Size = UDim2.fromScale(math.clamp(k, 0, 1), 1)
		if label.Text ~= text then label.Text = text end
		if c then fill.BackgroundColor3 = c end
	end }
end
local mPower, mDash, mSkill, mAwk, mRush, mDuo = meter(1, COL.clay), meter(2, Kit.hex("#5aa8c8")), meter(3, COL.sun), meter(4, Kit.hex("#b45cff")), meter(5, COL.win), meter(6, COL.win)
local powers = make("Frame", { AnchorPoint = Vector2.new(0, 1), Position = UDim2.new(0, 14, 1, -14), Size = UDim2.fromOffset(190, 0), AutomaticSize = Enum.AutomaticSize.Y, BackgroundTransparency = 1, Parent = gui }, { Kit.list("y", 4) })
local rows = {}
-- Event Horizon / Cupidium: one bar per power (what the server sent: { name, fill, text, key? })
function M.powers(list)
	local touch = Controls.isTouch()
	powers.Position, powers.AnchorPoint = if touch then UDim2.new(0, 14, 0, 70) else UDim2.new(0, 14, 1, -14), Vector2.new(0, if touch then 0 else 1)
	for i, q in list do
		local w = rows[i]
		if not w then
			local fill = make("Frame", { BackgroundColor3 = COL.win, Size = UDim2.fromScale(0, 1) }, { Kit.round(6) })
			local name = Kit.text("", 13, COL.chalk, Kit.BOLD, { Position = UDim2.fromOffset(8, 0), Size = UDim2.new(1, -16, 1, 0), AutomaticSize = Enum.AutomaticSize.None, TextStrokeTransparency = 0.5, ZIndex = 3 })
			local val = Kit.text("", 13, COL.chalk, Kit.BOLD, { Position = UDim2.fromOffset(8, 0), Size = UDim2.new(1, -16, 1, 0), AutomaticSize = Enum.AutomaticSize.None, TextXAlignment = Enum.TextXAlignment.Right, TextStrokeTransparency = 0.5, ZIndex = 3 })
			w = { f = make("Frame", { LayoutOrder = i, Size = UDim2.new(1, 0, 0, 22), BackgroundColor3 = COL.bg, BackgroundTransparency = 0.15, ClipsDescendants = true, Parent = powers }, { Kit.round(6), fill, name, val }), fill = fill, name = name, val = val }
			rows[i] = w
		end
		w.f.Visible = true
		w.fill.Size, w.name.Text, w.val.Text = UDim2.fromScale(q[2], 1), if q[4] and not touch then `{q[1]} [{Controls.label(q[4])}]` else q[1], q[3]
		w.fill.BackgroundColor3 = (if M.cupid then Kit.hex("#d8407a") else Kit.hex("#7a3ad0")):Lerp(COL.bg, if q[2] >= 1 then 0 else 0.35)
	end
	for i = #list + 1, #rows do rows[i].f.Visible = false end
end
local chips = make("Frame", { AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -50), Size = UDim2.fromOffset(700, 24), BackgroundTransparency = 1, Parent = gui }, { Kit.list("x", 6, Enum.HorizontalAlignment.Center) })
local hint = Kit.text("", 18, COL.chalk, Kit.BOLD, { AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -84), Size = UDim2.fromOffset(520, 24), TextXAlignment = CENTER, TextStrokeTransparency = 0.4, Parent = gui })
local rally = Kit.text("", 24, COL.sun, Kit.HEAD, { AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -14, 0.2, 0), Size = UDim2.fromOffset(160, 30), TextXAlignment = Enum.TextXAlignment.Right, TextStrokeTransparency = 0.5, Parent = gui })
local pops = make("Frame", { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.fromScale(0.5, 0.18), Size = UDim2.fromOffset(600, 150), BackgroundTransparency = 1, Parent = gui }, { Kit.list("y", 2, Enum.HorizontalAlignment.Center) })
local frame = make("Frame", { Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Parent = full }, { make("UIStroke", { Name = "Edge", Thickness = 14, Transparency = 1, ApplyStrokeMode = Enum.ApplyStrokeMode.Border, BorderStrokePosition = Enum.BorderStrokePosition.Inner }) })

local popN = 0
function M.pop(text, color, size)
	popN += 1
	local o = Kit.text(text, size or 26, Kit.hex(color or "#fbf6ea"), Kit.HEAD, { TextXAlignment = CENTER, TextStrokeTransparency = 0.35, LayoutOrder = popN, Parent = pops })
	local kids = {}
	for _, c in pops:GetChildren() do if c:IsA("TextLabel") then table.insert(kids, c) end end
	table.sort(kids, function(a, b) return a.LayoutOrder < b.LayoutOrder end)
	while #kids > 3 do table.remove(kids, 1):Destroy() end
	local s = make("UIScale", { Scale = 0.6, Parent = o })
	TweenService:Create(s, TweenInfo.new(0.18, Enum.EasingStyle.Back), { Scale = 1 }):Play()
	TweenService:Create(o, TweenInfo.new(0.35, Enum.EasingStyle.Quad, Enum.EasingDirection.In, 0, false, 1), { TextTransparency = 1, TextStrokeTransparency = 1 }):Play()
	Debris:AddItem(o, 1.4)
end
-- a name banner when someone uses a technique or awakens
function M.cut(a, text, color, big)
	local c = Kit.hex(color)
	local o = make("Frame", { AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.new(0, -380, if big then 0.36 else 0.5, 0), Size = UDim2.fromOffset(if big then 380 else 280, if big then 72 else 50), BackgroundColor3 = COL.bg, BackgroundTransparency = 0.15, Parent = gui },
		{ Kit.round(8), make("Frame", { Size = UDim2.new(0, 6, 1, 0), BackgroundColor3 = c }),
			Kit.text(a.name, 13, COL.dim, Kit.BODY, { Position = UDim2.fromOffset(18, 6) }),
			Kit.text(text, if big then 26 else 19, c:Lerp(Color3.new(1, 1, 1), 0.25), Kit.HEAD, { Position = UDim2.fromOffset(18, 22), Size = UDim2.new(1, -24, 0, if big then 40 else 24), AutomaticSize = Enum.AutomaticSize.None, TextScaled = true }) })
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
	dotL.BackgroundTransparency, dotR.BackgroundTransparency = if m.serveTeam == m.team then 0 else 0.75, if m.serveTeam and m.serveTeam ~= m.team then 0 else 0.75
end
function M.start(m)
	cur = m
	gui.Enabled, full.Enabled = true, true
	nameL.Text, nameR.Text = names(m, m.team), names(m, 3 - m.team)
	dotL.BackgroundColor3, dotR.BackgroundColor3 = C.TEAM[m.team], C.TEAM[3 - m.team]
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
local SK = { requiem = "Return to Zero", kcrimson = "Time erased!", guard = "GUARDED", web = "Caught in the web", zone = "Zone return", duo = "Partner return", hollow = "Ghost return" }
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
	if q.team == 0 then M.pop("BITES THE DUST: point erased", "#ff8ad8"); return end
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
		make("Frame", { Size = UDim2.fromOffset(0, 24), AutomaticSize = Enum.AutomaticSize.X, BackgroundColor3 = COL.bg, BackgroundTransparency = 0.15, Parent = chips }, { Kit.round(12), Kit.stroke(color, 1), Kit.pad(10, 2),
			make("TextLabel", { Text = name, TextSize = 13, FontFace = Kit.BOLD, TextColor3 = color:Lerp(Color3.new(1, 1, 1), 0.4), AutomaticSize = Enum.AutomaticSize.X, Size = UDim2.fromScale(0, 1) }) })
		if D and not was[k] then bad = D end
	end
	if bad then M.pop(bad.name .. "!", "#ff8070", 28) end
	local a = cur and cur.mine
	local glow = if list.awaken and a then Tech.BY_ID[a.skill].color else nil
	if glow then frame.Edge.Color = Kit.hex(glow) end
	TweenService:Create(frame.Edge, TweenInfo.new(0.4), { Transparency = if glow then 0.45 else 1 }):Play()
end
local function cd(left, name, key) return if left > 0 then `{name} {math.ceil(left)}s` else (if key ~= "" then `{name} [{key}]` else name) end
function M.frame(m, dt)
	local s, d = m.sim, m.d
	if not d then return end
	local touch = Controls.isTouch()
	meters.Position = if touch then UDim2.new(0.5, -20, 1, -8) else UDim2.new(0.5, 0, 1, -14)
	local p = if s.sw == 1 then s.charge else 0
	mPower.set(p, "Power", if p >= 1 then Kit.hex("#ff5ca8") elseif p >= 0.66 then COL.clay elseif p >= 0.33 then COL.sun else Kit.hex("#6fb6ff"))
	mDash.set(1 - s.dashCd / d.dashCd, cd(0, "Dash", if touch then "" else Controls.label("dash")))
	local a = m.mine
	if a.skill ~= "" then
		local S = Tech.BY_ID[a.skill]
		mSkill.set(1 - m.cds[1] / S.cd, cd(m.cds[1], S.name, if touch then "" else Controls.label("skill")), Kit.hex(S.color):Lerp(Color3.new(), 0.25))
		local aw = m.buffs[m.me].awaken
		mAwk.set(if aw then 1 else m.cds[2], if aw then "AWAKENED" elseif m.cds[2] >= 1 then (if touch then "AWAKEN!" else `Awaken [{Controls.label("awaken")}]`) else `Awaken {math.floor(m.cds[2] * 100)}%`)
	end
	mRush.set(1 - m.cds[3] / Tech.ST.RUSH_CD, cd(m.cds[3], "Rush", if touch then "" else Controls.label("rush")))
	mDuo.set(1 - m.cds[4] / Tech.ST.DUO_CD, cd(m.cds[4], "Partner", if touch then "" else Controls.label("duo")))
	if m.q.timeLimit and (m.state == "rally" or m.state == "serve") and not m.paused then
		m.clock = (m.clock or 0) + dt
		sub.Text = math.max(0, math.ceil(m.q.timeLimit - m.clock)) .. " s left"
	end
end
M.menuButton = menu
return M
