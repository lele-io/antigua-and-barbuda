--!nonstrict
-- Domain clash screen: the bar, the four mini games (keys, mash, reaction, slice) and the side camera. The server keeps the score.
local UIS = game:GetService("UserInputService")
local TweenService = game:GetService("TweenService")
local Shared = game:GetService("ReplicatedStorage").Shared
local C = require(Shared.Config)
local Net = require(Shared.Net)
local Cine = require(Shared.Data.CineData)
local Kit = require(script.Parent.Kit)
local Controls = require(script.Parent.Controls)
local Fx = require(script.Parent.Fx)
local make, COL = Kit.make, Kit.COL
local MID = Enum.TextXAlignment.Center
local M = { cur = nil }
local NAME = { keys = "PRESS THE KEY", mash = "MASH!", react = "REACTION · best of 3", slice = "SLICE THE SHUTTLES" }
local HOW = { keys = "Press each key as it appears. Wrong keys break your streak.", mash = "Press Space or click as fast as you can.", react = "Press as soon as GO appears. Pressing early loses the round.", slice = "Swipe through the shuttles. Bombs cost 2 points." }
local KEYS, PAD = { "W", "A", "S", "D" }, { "Y", "X", "A", "B" }
local CODE = { [Enum.KeyCode.W] = 1, [Enum.KeyCode.A] = 2, [Enum.KeyCode.S] = 3, [Enum.KeyCode.D] = 4, [Enum.KeyCode.Up] = 1, [Enum.KeyCode.Left] = 2, [Enum.KeyCode.Down] = 3, [Enum.KeyCode.Right] = 4,
	[Enum.KeyCode.ButtonY] = 1, [Enum.KeyCode.ButtonX] = 2, [Enum.KeyCode.ButtonA] = 3, [Enum.KeyCode.ButtonB] = 4 }

local gui = Kit.gui("Clash", 7, Enum.ScreenInsets.None)
gui.Enabled = false
local function label(size, color, font, props) local o = Kit.text("", size, color, font, props); o.TextXAlignment = props.TextXAlignment or MID; o.TextStrokeTransparency = 0.4; o.Parent = gui; return o end
local bar = make("Frame", { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.fromScale(0.5, 0.09), Size = UDim2.fromScale(0.7, 0.035), BackgroundColor3 = COL.ink, ClipsDescendants = true, Parent = gui }, { Kit.round(10), Kit.stroke(COL.chalk, 3) })
local left = make("Frame", { Size = UDim2.fromScale(0.5, 1), Parent = bar })
local right = make("Frame", { AnchorPoint = Vector2.new(1, 0), Position = UDim2.fromScale(1, 0), Size = UDim2.fromScale(0.5, 1), Parent = bar })
local nL = label(22, COL.chalk, Kit.HEAD, { Position = UDim2.fromScale(0.15, 0.14), Size = UDim2.fromScale(0.34, 0.06), TextXAlignment = Enum.TextXAlignment.Left })
local nR = label(22, COL.chalk, Kit.HEAD, { Position = UDim2.fromScale(0.51, 0.14), Size = UDim2.fromScale(0.34, 0.06), TextXAlignment = Enum.TextXAlignment.Right })
local mode = label(30, COL.sun, Kit.HEAD, { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.fromScale(0.5, 0.03), Size = UDim2.fromScale(0.8, 0.05) })
local how = label(18, COL.chalk, Kit.BOLD, { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.fromScale(0.5, 0.21), Size = UDim2.fromScale(0.8, 0.04) })
local big = label(80, COL.chalk, Kit.HEAD, { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromScale(0.9, 0.2) })
local clock = label(24, COL.chalk, Kit.BOLD, { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.fromScale(0.5, 0.135), Size = UDim2.fromScale(0.1, 0.04) })
local keyBox = make("TextLabel", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.55), Size = UDim2.fromOffset(120, 120), BackgroundColor3 = COL.chalk, BackgroundTransparency = 0, TextColor3 = COL.ink, FontFace = Kit.HEAD, TextSize = 70, Parent = gui }, { Kit.round(18) })
local pad = make("Frame", { AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.fromScale(0.5, 0.97), Size = UDim2.fromOffset(440, 96), BackgroundTransparency = 1, Parent = gui }, { Kit.list("x", 12, Enum.HorizontalAlignment.Center) })
for i = 1, 4 do
	Kit.button(KEYS[i], "main", function() M.key(i) end, { Size = UDim2.fromOffset(96, 96), TextSize = 40, LayoutOrder = i, Parent = pad })
end
local field = make("Frame", { Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Parent = gui })

local function send(v) Net.Event:FireServer("clash", v) end
local function pulse(color)
	keyBox.BackgroundColor3 = color
	TweenService:Create(keyBox, TweenInfo.new(0.2), { BackgroundColor3 = COL.chalk }):Play()
end
local function draw(c) keyBox.Text = (if UIS.PreferredInput == Enum.PreferredInput.Gamepad then PAD else KEYS)[c.q.info[c.i]] or "" end
function M.key(k)
	local c = M.cur
	if not c or c.t < 0 or c.ended or c.q.mode ~= "keys" or c.watch or c.t - (c.last or -1) < 0.06 then return end
	c.last = c.t
	send(c.i * 10 + k)
	local good = c.q.info[c.i] == k
	pulse(if good then COL.win else COL.lose)
	Fx.sound(if good then "perfect" else "lose", if good then 1 + math.min(c.streak, 6) * 0.06 else 1.4)
	c.streak = if good then c.streak + 1 else 0
	c.i += 1
	c.since = c.t
	draw(c)
end
local function tap()
	local c = M.cur
	if not c or c.t < 0 or c.ended or c.watch then return end
	if c.q.mode == "mash" then
		if c.t - (c.last or -1) < 0.05 then return end
		c.last = c.t; c.mine += 1
		send(1); Fx.sound("hit", 1.2, 0.5); Fx.kick(0.08)
		big.Text = tostring(c.mine)
	elseif c.q.mode == "react" and not c.pressed then
		c.pressed = true
		send(1); Fx.sound("perfect")
		big.Text = if c.goT then `{math.floor((os.clock() - c.goT) * 1000)} ms` else "TOO EARLY"
		big.TextColor3 = if c.goT then COL.chalk else COL.lose
	end
end
UIS.InputBegan:Connect(function(i)
	if not M.cur or UIS:GetFocusedTextBox() then return end
	if CODE[i.KeyCode] and M.cur.q.mode == "keys" then M.key(CODE[i.KeyCode]); return end
	if i.KeyCode == Enum.KeyCode.Space or i.KeyCode == Enum.KeyCode.ButtonA or i.KeyCode == Enum.KeyCode.ButtonR2 or i.UserInputType == Enum.UserInputType.MouseButton1 or i.UserInputType == Enum.UserInputType.Touch then tap() end
end)

local function domainColor(theme) return if theme == "throne" then Color3.fromHex("#b04aff") else Color3.fromHex((Cine.THEME[theme] or Cine.THEME.void).floor2) end
function M.start(m, q)
	M.stop()
	local A, B = m.q.actors[q.a], m.q.actors[q.b]
	local flip = A.team ~= 1 -- left on the screen = the team on x < 0
	M.cur = { q = q, t = -q.ready, i = 1, since = 0, streak = 0, mine = 0, k = 0.5, shown = 0.5, flip = flip, orbs = {}, watch = m.watch, names = { [q.a] = A.name, [q.b] = B.name }, team = m.team, teams = { [q.a] = A.team, [q.b] = B.team } }
	left.BackgroundColor3, right.BackgroundColor3 = domainColor(if flip then q.tb else q.ta), domainColor(if flip then q.ta else q.tb)
	nL.Text = `{if flip then B.name else A.name}\n{if flip then q.names[2] else q.names[1]}`
	nR.Text = `{if flip then A.name else B.name}\n{if flip then q.names[1] else q.names[2]}`
	mode.Text, how.Text, big.Text, big.TextColor3, clock.Text = "DOMAIN CLASH", (if m.watch then "" else NAME[q.mode] .. ". " .. HOW[q.mode]), "", COL.chalk, ""
	keyBox.Visible, pad.Visible = false, false
	gui.Enabled = true
	Controls.hold = true
	Fx.sound("awaken"); Fx.kick(1)
end
function M.stop()
	if not M.cur then return end
	M.cur = nil
	gui.Enabled, Controls.hold = false, false
	field:ClearAllChildren()
end
function M.push(q) if M.cur then M.cur.k = q[1] end end
function M.go() local c = M.cur; if c and not c.pressed then c.goT = os.clock(); big.Text, big.TextColor3 = "GO!", COL.win; Fx.sound("win") end end
function M.round(q)
	local c = M.cur
	if not c then return end
	c.goT, c.pressed = nil, true
	local function ms(v) return if v >= 9000 then "no time" else v .. " ms" end
	big.Text = `{if q.win == nil then "DRAW" elseif c.watch then "ROUND OVER" elseif q.win == c.team then "ROUND WON" else "ROUND LOST"}\n{ms(q.ms[c.team])} : {ms(q.ms[3 - c.team])}`
	big.TextColor3 = if q.win == c.team then COL.win else COL.lose
	task.delay(0.9, function() if M.cur == c and not c.ended then c.pressed = false; if not c.goT then big.Text, big.TextColor3 = "WAIT...", COL.chalk end end end)
end
function M.skip(i) local c = M.cur; if c and i > c.i then c.i, c.since, c.streak = i, c.t, 0; pulse(COL.lose); draw(c) end end
function M.finish(q)
	local c = M.cur
	if not c then return end
	c.ended = true
	keyBox.Visible, pad.Visible = false, false
	field:ClearAllChildren()
	mode.Text, how.Text, clock.Text = "", "", ""
	local w = q.win
	local team = if w then c.teams[w] else nil
	big.Text = if not w then "BOTH DOMAINS SHATTER" elseif c.watch then c.names[w]:upper() .. " WINS THE CLASH" elseif team == c.team then "CLASH WON" else "CLASH LOST"
	big.TextColor3 = if not w then COL.chalk elseif team == c.team then COL.win else COL.lose
	Controls.hold = false
	Fx.sound("awaken"); Fx.kick(1)
	task.delay(q.after * 0.7, function() if M.cur == c then M.stop() end end)
end

-- slice: shuttles and bombs thrown over the screen, in percent of it
local lastP
local function slice(c, size)
	local p = UIS:GetMouseLocation()
	for i, o in c.q.info do
		local e = c.t - o.t
		local w = c.orbs[i]
		if e < 0 or w == false then continue end
		local x, y = o.x + o.vx * e, o.y + o.vy * e + o.g * e * e / 2
		if not w then
			w = make("TextLabel", { Text = if o.bomb then "💣" else "🏸", AnchorPoint = Vector2.new(0.5, 0.5), TextScaled = true, Size = UDim2.fromScale(0.12, 0.12), Parent = field }, { make("UIAspectRatioConstraint", {}) })
			c.orbs[i] = w
		end
		if e > 3.3 or (y > 115 and o.vy + o.g * e > 0) then w:Destroy(); c.orbs[i] = false; continue end
		w.Position, w.Rotation = UDim2.fromScale(x / 100, y / 100), e * 140
		if lastP and (p - lastP).Magnitude > 3 then
			local at, d = Vector2.new(x / 100 * size.X, y / 100 * size.Y), p - lastP
			local k = math.clamp((at - lastP):Dot(d) / d:Dot(d), 0, 1)
			if (lastP + d * k - at).Magnitude < size.Y * 0.065 then
				send(i)
				Fx.sound(if o.bomb then "smash" else "hit")
				w.Text = if o.bomb then "-2" else "+1"
				w.TextColor3, w.Rotation = if o.bomb then COL.lose else COL.win, 0
				TweenService:Create(w, TweenInfo.new(0.35), { TextTransparency = 1 }):Play()
				task.delay(0.4, function() w:Destroy() end)
				c.orbs[i] = false
			end
		end
	end
	if lastP and (p - lastP).Magnitude > 4 then
		local mid, d = (p + lastP) / 2, p - lastP
		local f = make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromOffset(mid.X, mid.Y), Size = UDim2.fromOffset(d.Magnitude + 6, 6), Rotation = math.deg(math.atan2(d.Y, d.X)), BackgroundColor3 = COL.chalk, Parent = field }, { Kit.round(3) })
		TweenService:Create(f, TweenInfo.new(0.25), { BackgroundTransparency = 1, Size = UDim2.fromOffset(d.Magnitude, 1) }):Play()
		task.delay(0.26, function() f:Destroy() end)
	end
	lastP = p
end
-- Runs every frame while a clash is on. Returns the camera.
function M.frame(dt, cam)
	local c = M.cur
	if not c then return nil end
	local was = c.t
	c.t += dt
	if was < 0 and c.t >= 0 then
		mode.Text, big.Text = NAME[c.q.mode], if c.q.mode == "react" then "WAIT..." else ""
		keyBox.Visible = c.q.mode == "keys" and not c.watch
		pad.Visible = keyBox.Visible and Controls.isTouch()
		lastP = nil
		if c.q.mode == "keys" then draw(c) end
	elseif c.t < 0 then big.Text = tostring(math.ceil(-c.t)) end
	if not c.ended then
		c.shown += (c.k - c.shown) * (1 - math.exp(-8 * dt))
		local k = if c.flip then 1 - c.shown else c.shown
		left.Size, right.Size = UDim2.fromScale(k, 1), UDim2.fromScale(1 - k, 1)
		if c.t >= 0 and c.q.mode ~= "react" then clock.Text = tostring(math.max(0, math.ceil(c.q.dur - c.t))) end
		if c.t >= 0 and c.q.mode == "slice" and not c.watch then slice(c, cam.ViewportSize) end
	end
	local S = C.STUDS
	local sway = math.sin(c.t * 0.5) * 1.2
	return CFrame.lookAt(Vector3.new(sway, 5.5, 13) * S, Vector3.new(0, 4.5, -4) * S), 68
end
return M
