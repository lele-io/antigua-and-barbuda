--!nonstrict
-- Keyboard, mouse, gamepad and touch through the Input Action System. Match code reads `Controls.frame()` once per tick.
local UIS = game:GetService("UserInputService")
local Players = game:GetService("Players")
local GuiService = game:GetService("GuiService")
local Kit = require(script.Parent.Kit)
local Keys = require(game:GetService("ReplicatedStorage").Shared.Keys)
local make = Kit.make
local K = Enum.KeyCode
local M = { yaw = 0, pitch = 0.3, dist = 9, sens = 1, playing = false, menu = true, held = {}, edge = {}, onMenu = function() end }

local KEYS = { swing = { K.MouseLeftButton, K.ButtonR2 }, jump = { K.Space, K.ButtonA }, dash = { K.LeftShift, K.ButtonB }, skill = { K.Q, K.ButtonX }, awaken = { K.G, K.ButtonY },
	rush = { K.Z, K.ButtonL1 }, duo = { K.X, K.ButtonR1 }, power1 = { K.E, K.DPadLeft }, power2 = { K.F, K.DPadRight }, throne = { K.H, K.DPadUp },
	ghostUp = { K.Space, K.ButtonA }, ghostDown = { K.LeftShift, K.ButtonB }, ghostFast = { K.F, K.ButtonX } }
M.KEYS = KEYS
local touch, move = nil, nil
local context = make("InputContext", { Name = "Match", Enabled = false, Parent = Players.LocalPlayer:WaitForChild("PlayerGui") })
local function action(name, kind) return make("InputAction", { Name = name, Type = kind, Parent = context }) end
local buttons = {}

-- ------------------------------------------------------------------ touch controls
local LABEL = { swing = "SWING", jump = "JUMP", dash = "DASH", skill = "TECH", awaken = "AWAKEN", rush = "RUSH", duo = "PARTNER", power1 = "POWER 1", power2 = "POWER 2", throne = "THRONE" }
local stick, knob
local function buildTouch()
	touch = Kit.gui("TouchControls", 4)
	touch.Enabled = false
	local function button(name, x, y, size)
		local b = make("TextButton", { Name = name, Text = LABEL[name], TextSize = 13, FontFace = Kit.BOLD, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.new(1, x, 1, y), Size = UDim2.fromOffset(size, size),
			BackgroundTransparency = 0.35, BackgroundColor3 = if name == "swing" then Kit.COL.clay else Kit.COL.card, Parent = touch }, { Kit.round(size), Kit.stroke(Kit.COL.chalk, 2, 0.5) })
		buttons[name] = b
	end
	button("swing", -84, -96, 112); button("jump", -186, -56, 76); button("dash", -178, -148, 72)
	button("skill", -92, -206, 68); button("awaken", -24, -190, 60); button("rush", -250, -120, 58); button("duo", -256, -50, 58)
	button("power1", -160, -232, 56); button("power2", -226, -192, 56); button("throne", -24, -258, 56)
	stick = make("Frame", { Size = UDim2.fromOffset(130, 130), AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.new(0, 110, 1, -110), BackgroundTransparency = 0.65, BackgroundColor3 = Kit.COL.card, Parent = touch },
		{ Kit.round(65), Kit.stroke(Kit.COL.chalk, 2, 0.6) })
	knob = make("Frame", { Size = UDim2.fromOffset(56, 56), AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), BackgroundTransparency = 0.25, BackgroundColor3 = Kit.COL.chalk, Parent = stick }, { Kit.round(28) })
end
buildTouch()
local bound = {} -- [action] = its keyboard binding
for name, keys in KEYS do
	local a = action(name, Enum.InputActionType.Bool)
	for i, k in keys do
		local b = make("InputBinding", { KeyCode = k, Parent = a })
		if i == 1 then bound[name] = b end
	end
	local touchButton = buttons[({ ghostUp = "jump", ghostDown = "dash" })[name] or name]
	if touchButton then make("InputBinding", { UIButton = touchButton, Parent = a }) end
	a.Pressed:Connect(function()
		if not M.live() then return end
		M.held[name] = true
		M.edge[name] = true
	end)
	a.Released:Connect(function() M.held[name] = false end)
end
move = action("move", Enum.InputActionType.Direction2D)
local walk = make("InputBinding", { Up = K.W, Down = K.S, Left = K.A, Right = K.D, Parent = move })
make("InputBinding", { Up = K.Up, Down = K.Down, Left = K.Left, Right = K.Right, Parent = move })
make("InputBinding", { KeyCode = K.Thumbstick1, Parent = move })
local look = action("look", Enum.InputActionType.Direction2D)
make("InputBinding", { KeyCode = K.Thumbstick2, Parent = look })
local pause = action("pause", Enum.InputActionType.Bool)
local pauseKey = make("InputBinding", { KeyCode = K.P, Parent = pause })
make("InputBinding", { KeyCode = K.ButtonSelect, Parent = pause })
pause.Pressed:Connect(function() if not UIS:GetFocusedTextBox() then M.onMenu() end end)
local free = action("cursor", Enum.InputActionType.Bool)
make("InputBinding", { KeyCode = K.LeftAlt, Parent = free })
free.Pressed:Connect(function() M.freeCursor = true end)
free.Released:Connect(function() M.freeCursor = false end)

-- The player's own keys (settings.keys)
function M.bind(saved)
	for name, b in bound do
		local k = K[Keys.of(saved, name)]
		KEYS[name][1], b.KeyCode = k, k
	end
	for _, q in { { "up", "Up" }, { "down", "Down" }, { "left", "Left" }, { "right", "Right" } } do walk[q[2]] = K[Keys.of(saved, q[1])] end
	pauseKey.KeyCode = K[Keys.of(saved, "pause")]
end

-- one finger on the left half moves, one anywhere else turns the camera
local moveTouch, lookTouch, moveFrom, tx, ty = nil, nil, nil, 0, 0
UIS.InputBegan:Connect(function(i, taken)
	if i.UserInputType ~= Enum.UserInputType.Touch or taken or not M.live() then return end
	if i.Position.X < touch.AbsoluteSize.X * 0.4 and not moveTouch then
		moveTouch, moveFrom = i, i.Position
		stick.Position = UDim2.fromOffset(i.Position.X - touch.AbsolutePosition.X, i.Position.Y - touch.AbsolutePosition.Y)
	elseif not lookTouch then lookTouch = i end
end)
UIS.InputChanged:Connect(function(i, taken)
	if i == moveTouch then
		local dx, dy = i.Position.X - moveFrom.X, i.Position.Y - moveFrom.Y
		local l = math.max(50, math.sqrt(dx * dx + dy * dy))
		tx, ty = dx / l, -dy / l
		knob.Position = UDim2.new(0.5, tx * 42, 0.5, -ty * 42)
	elseif i == lookTouch then M.turn(i.Delta.X * 1.6, i.Delta.Y * 1.6)
	elseif i.UserInputType == Enum.UserInputType.MouseWheel and M.live() and not taken then M.dist = math.clamp(M.dist - i.Position.Z * 0.8, 3, 30) end
end)
UIS.InputEnded:Connect(function(i)
	if i == moveTouch then
		moveTouch, tx, ty = nil, 0, 0
		knob.Position, stick.Position = UDim2.fromScale(0.5, 0.5), UDim2.new(0, 110, 1, -110)
	elseif i == lookTouch then lookTouch = nil end
end)
local function clear()
	table.clear(M.held)
	table.clear(M.edge)
	moveTouch, lookTouch, tx, ty = nil, nil, 0, 0
end
UIS.WindowFocusReleased:Connect(clear)

-- ------------------------------------------------------------------ state
function M.live() return M.playing and not M.menu and not M.hold and not GuiService.MenuIsOpen and not UIS:GetFocusedTextBox() end
function M.isTouch() return UIS.PreferredInput == Enum.PreferredInput.Touch end
function M.set(playing, menu)
	M.playing, M.menu = playing, menu
	context.Enabled = playing
	if menu or not playing then clear() else GuiService.SelectedObject = nil end
	M.layout()
end
function M.layout(me)
	M.me = me or M.me
	touch.Enabled = M.playing and not M.menu and M.isTouch()
	local w = M.watching == true
	for name, b in buttons do if w then b.Visible = name == "jump" or name == "dash" elseif name == "swing" or name == "jump" or name == "dash" then b.Visible = true end end
	buttons.jump.Text, buttons.dash.Text = if w then "UP" else LABEL.jump, if w then "DOWN" else LABEL.dash
	buttons.jump.Position, buttons.dash.Position = if w then UDim2.new(1, -84, 1, -230) else UDim2.new(1, -186, 1, -56), if w then UDim2.new(1, -84, 1, -146) else UDim2.new(1, -178, 1, -148)
	if M.me and not w then
		buttons.skill.Visible, buttons.awaken.Visible = M.me.skill ~= "", M.me.skill ~= ""
		local P = M.me.powers or {}
		for _, k in { "power1", "power2", "throne" } do buttons[k].Visible = P[k] ~= nil; buttons[k].Text = P[k] or "" end
		buttons.rush.Visible, buttons.duo.Visible = M.me.rush == true, M.me.duo == true
	end
end
UIS:GetPropertyChangedSignal("PreferredInput"):Connect(function() clear(); M.layout() end)
-- Name of the key or button that does `name` on the device in use
function M.label(name)
	if M.isTouch() then return "" end
	local pad = UIS.PreferredInput == Enum.PreferredInput.Gamepad
	local k = KEYS[name][if pad then 2 else 1]
	if k == K.MouseLeftButton then return "Click" end
	if k == K.MouseRightButton then return "Right click" elseif k == K.MouseMiddleButton then return "Middle click" end
	local s = UIS:GetStringForKeyCode(k)
	return if pad then k.Name:gsub("Button", "") elseif s == "" or s == " " then k.Name:gsub("Left", "") else s
end
function M.turn(dx, dy)
	M.yaw += dx * 0.0035 * M.sens
	M.pitch = math.clamp(M.pitch + dy * 0.0035 * M.sens, -0.1, 1.2)
end
function M.update(dt)
	local lock = M.live() and not M.freeCursor and UIS.PreferredInput == Enum.PreferredInput.KeyboardAndMouse
		and (not M.clip or UIS:IsMouseButtonPressed(Enum.UserInputType.MouseButton2)) -- a clip has buttons to click: hold the right button to look around
	-- only hand the mouse back once when the lock ends: writing Default every frame broke the lobby camera's hold-right-click
	-- look and shift lock (owner 2026-12-19), which set MouseBehavior themselves
	if lock then
		if UIS.MouseBehavior ~= Enum.MouseBehavior.LockCenter then UIS.MouseBehavior = Enum.MouseBehavior.LockCenter end
	elseif M.locked then
		UIS.MouseBehavior = Enum.MouseBehavior.Default
	end
	if lock ~= M.locked then UIS.MouseIconEnabled = not lock end
	M.locked = lock
	if lock then
		local d = UIS:GetMouseDelta()
		M.turn(d.X, d.Y)
	end
	if M.live() then
		local v = look:GetState()
		if typeof(v) == "Vector2" and v.Magnitude > 0.12 then M.turn(v.X * dt * 900, -v.Y * dt * 600) end
	end
end
local function moving()
	local v = move:GetState()
	local x, y = tx, ty
	if typeof(v) == "Vector2" and v.Magnitude > 0.15 then x, y = v.X, v.Y end
	local c, s = math.cos(M.yaw), math.sin(M.yaw)
	return c * y - s * x, s * y + c * x
end
-- A spectator's flight: along the view, up or down, fast
function M.fly()
	if not M.live() then return 0, 0, 0, false end
	local x, z = moving()
	return x, z, (if M.held.ghostUp then 1 else 0) - (if M.held.ghostDown then 1 else 0), M.held.ghostFast == true
end
-- Movement in world metres plus the buttons pressed since the last tick
function M.frame()
	local e, h = M.edge, M.held
	local out = { mx = 0, mz = 0, jump = false, dash = false, swing = false, tap = false, rel = false, skill = false, awaken = false, rush = false, duo = false, power1 = false, power2 = false, throne = false }
	if M.live() then
		out.mx, out.mz = moving()
		local l = math.sqrt(out.mx ^ 2 + out.mz ^ 2)
		if l > 1 then out.mx /= l; out.mz /= l end
		out.jump, out.dash = (e.jump or h.jump) == true, e.dash == true
		out.swing, out.tap = h.swing == true, e.swing == true
		out.skill, out.awaken, out.rush, out.duo = e.skill == true, e.awaken == true, e.rush == true, e.duo == true
		out.power1, out.power2, out.throne = e.power1 == true, e.power2 == true, e.throne == true
	end
	table.clear(e)
	return if M.pilot then M.pilot(out) else out
end
return M
