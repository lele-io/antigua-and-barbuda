--!nonstrict
-- Shared UI parts. Every colour, size and font comes from Shared/Theme (brief section 12).
local RS = game:GetService("ReplicatedStorage")
local Currency = require(RS:WaitForChild("Shared"):WaitForChild("Currency"))
local Theme = require(RS.Shared:WaitForChild("Theme"))
local TweenService = game:GetService("TweenService")
local Players = game:GetService("Players")
local Cos = require(RS.Shared.Cosmetics)
local M = {}
local function hex(s) return Color3.fromHex(s) end
M.hex = hex
M.Theme = Theme
local T = Theme.COL
M.T = T
-- Old colour names, mapped onto the theme so screens not rebuilt yet still match
M.COL = { bg = T.navy, panel = T.base, card = T.base2, line = T.base3, text = T.text, dim = T.dim, clay = T.lead, chalk = T.text,
	win = T.go, lose = T.red, sun = T.gold, ink = T.navy, aqua = T.aqua }
local C = M.COL
M.BODY = Theme.FONT.body
M.BOLD = Theme.FONT.bold
M.HEAD = Theme.FONT.display
local SZ = Theme.SIZE

-- Create an instance: make("Frame", { props }, { children })
function M.make(class, props, kids)
	local o = Instance.new(class)
	if o:IsA("GuiObject") then o.BorderSizePixel = 0 end
	if o:IsA("TextLabel") or o:IsA("TextButton") or o:IsA("TextBox") then
		o.FontFace, o.TextColor3, o.BackgroundTransparency, o.TextSize = M.BODY, C.text, 1, SZ.body
	end
	local parent = nil
	for k, v in props or {} do if k == "Parent" then parent = v else o[k] = v end end
	for _, c in kids or {} do c.Parent = o end
	if parent then o.Parent = parent end
	return o
end
local make = M.make
function M.round(r) return make("UICorner", { CornerRadius = UDim.new(0, r or Theme.CORNER.m) }) end
function M.stroke(color, t, trans) return make("UIStroke", { Color = color or T.navy, Thickness = t or Theme.EDGE, Transparency = trans or 0, ApplyStrokeMode = Enum.ApplyStrokeMode.Border }) end
-- dark edge on display text (the logo's look)
function M.ink(t) return make("UIStroke", { Color = T.navy, Thickness = t or 2, ApplyStrokeMode = Enum.ApplyStrokeMode.Contextual, LineJoinMode = Enum.LineJoinMode.Round }) end
function M.pad(x, y) return make("UIPadding", { PaddingLeft = UDim.new(0, x), PaddingRight = UDim.new(0, x), PaddingTop = UDim.new(0, y or x), PaddingBottom = UDim.new(0, y or x) }) end
function M.list(dir, gap, h, v)
	return make("UIListLayout", { FillDirection = if dir == "x" then Enum.FillDirection.Horizontal else Enum.FillDirection.Vertical, Padding = UDim.new(0, gap or 8), SortOrder = Enum.SortOrder.LayoutOrder,
		HorizontalAlignment = h or Enum.HorizontalAlignment.Left, VerticalAlignment = v or Enum.VerticalAlignment.Top })
end
function M.text(str, size, color, font, props)
	local o = make("TextLabel", { Text = str, TextSize = math.max(size or SZ.body, 14), TextColor3 = color or C.text, FontFace = font or M.BODY, AutomaticSize = Enum.AutomaticSize.Y, Size = UDim2.new(1, 0, 0, 0), TextWrapped = true,
		TextXAlignment = Enum.TextXAlignment.Left })
	if font == M.HEAD then M.ink(if (size or 0) >= 30 then 3 else 2).Parent = o end
	for k, v in props or {} do o[k] = v end
	return o
end
-- Our own drawn picture
function M.icon(name, size, props)
	local o = make("ImageLabel", { Image = Theme.art(name), BackgroundTransparency = 1, Size = UDim2.fromOffset(size or 32, size or 32), ScaleType = Enum.ScaleType.Fit })
	for k, v in props or {} do o[k] = v end
	return o
end
M.click = function() end -- set by Main to the click sound

local function tween(o, t, goal, style) TweenService:Create(o, TweenInfo.new(t, style or Enum.EasingStyle.Quad, Enum.EasingDirection.Out), goal):Play() end
M.tween = tween
-- press feedback for anything clickable: quick squash, sound
local function squash(o)
	local sc = o:FindFirstChild("Press") or make("UIScale", { Name = "Press", Parent = o })
	sc.Scale = 0.92
	tween(sc, 0.22, { Scale = 1 }, Enum.EasingStyle.Back)
end
M.squash = squash

-- kind: "go" (green: Play, Start, Claim, Ready), "main" (orange), "gold" (rewards and paying), "aqua" (info), "dark" or "ghost"
local KIND = {
	go = { T.go, T.goD, T.navy }, main = { T.lead, T.leadD, T.navy }, gold = { T.gold, T.goldD, T.navy }, aqua = { T.aqua, T.aquaD, T.navy },
	dark = { T.base2, T.navy, T.text }, ghost = { T.base, T.navy, T.text }, off = { T.base, T.navy, T.dim },
}
-- Slanted scoreboard button with a thick bottom edge that sinks when pressed.
-- The root is a TextButton so callers can still set Text, TextSize, FontFace and TextColor3 on it; a child label mirrors them.
function M.button(label, kind, fn, props)
	local k = KIND[kind or "dark"] or KIND.dark
	local b = make("TextButton", { Text = label, TextSize = SZ.button, FontFace = M.HEAD, TextColor3 = k[3], TextTransparency = 1, BackgroundTransparency = 1,
		Size = UDim2.new(0, 160, 0, 48), AutoButtonColor = false, TextWrapped = true, SelectionImageObject = nil })
	local d = Theme.DEPTH
	local function slab(name, color, z, extra)
		return make("ImageLabel", { Name = name, Image = Theme.art("btn_face"), ScaleType = Enum.ScaleType.Slice, SliceCenter = Theme.SLICE.btn, SliceScale = 0.5,
			ImageColor3 = color, BackgroundTransparency = 1, ZIndex = z, Size = UDim2.new(1, extra, 1, extra - d), Position = UDim2.fromOffset(-extra / 2, -extra / 2), Parent = b })
	end
	local under = slab("Under", T.navy, 1, 6); under.Position += UDim2.fromOffset(0, d)
	local edge = slab("Edge", k[2], 2, 0); edge.Position += UDim2.fromOffset(0, d)
	local rim = slab("Rim", T.navy, 3, 6)
	local face = slab("Face", k[1], 4, 0)
	local txt = make("TextLabel", { Name = "Label", BackgroundTransparency = 1, Size = UDim2.new(1, -28, 1, 0), Position = UDim2.fromOffset(14, 0), ZIndex = 5,
		Text = label, TextSize = SZ.button, FontFace = M.HEAD, TextColor3 = k[3], TextWrapped = true, Parent = face })
	if k[3] ~= T.navy then M.ink(1.5).Parent = txt end
	make("UITextSizeConstraint", { MinTextSize = 14, MaxTextSize = 48, Parent = txt })
	for _, prop in { "Text", "TextSize", "FontFace", "TextColor3", "TextXAlignment", "TextScaled" } do
		b:GetPropertyChangedSignal(prop):Connect(function() txt[prop] = b[prop] end)
	end
	for key, v in props or {} do b[key] = v end
	txt.Text, txt.TextSize, txt.FontFace, txt.TextColor3 = b.Text, b.TextSize, b.FontFace, b.TextColor3
	b:SetAttribute("kind", kind or "dark")
	local base = k[1]
	local function sink(down)
		local y = if down then d - 1 else 0
		tween(face, Theme.TIME.press, { Position = UDim2.fromOffset(0, y) }); tween(rim, Theme.TIME.press, { Position = UDim2.fromOffset(-3, y - 3) })
	end
	local function hover(on) if b.Active then tween(face, Theme.TIME.hover, { ImageColor3 = if on then base:Lerp(Color3.new(1, 1, 1), 0.16) else base }) end end
	b.MouseEnter:Connect(function() hover(true) end)
	b.MouseLeave:Connect(function() hover(false); sink(false) end)
	b.SelectionGained:Connect(function() hover(true) end)
	b.SelectionLost:Connect(function() hover(false) end)
	b.MouseButton1Down:Connect(function() if b.Active then sink(true) end end)
	b.MouseButton1Up:Connect(function() sink(false) end)
	if fn then b.Activated:Connect(function() if b.Active then M.click(); squash(b); fn(b) end end) end
	-- gamepad: a visible selection ring
	b.SelectionImageObject = make("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 8, 1, 8), Position = UDim2.fromOffset(-4, -4) }, { M.round(10), M.stroke(T.aqua, 3) })
	return b
end
function M.disable(b, why)
	b.Active, b.Selectable = false, false
	local face, edge = b:FindFirstChild("Face"), b:FindFirstChild("Edge")
	if face then face.ImageColor3 = KIND.off[1]; edge.ImageColor3 = KIND.off[2]; face.Label.TextColor3 = KIND.off[3]
	else b.BackgroundColor3, b.TextColor3 = C.panel, C.dim end
	if why then b.Text = why end
	return b
end
-- A see-through panel over the world: violet, navy outline, a faint net mesh inside
function M.panel(props, kids)
	local o = make("Frame", { BackgroundColor3 = T.base, BackgroundTransparency = Theme.PANEL_ALPHA, Size = UDim2.new(1, 0, 0, 0), AutomaticSize = Enum.AutomaticSize.Y, ClipsDescendants = false },
		{ M.round(Theme.CORNER.l), M.stroke(T.navy, Theme.EDGE) })
	make("ImageLabel", { Name = "Mesh", Image = Theme.art("mesh"), ScaleType = Enum.ScaleType.Tile, TileSize = UDim2.fromOffset(24, 24), ImageColor3 = T.text, ImageTransparency = 0.95,
		BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), ZIndex = 0, Parent = o }, { M.round(Theme.CORNER.l) })
	for k, v in props or {} do o[k] = v end
	for _, c in kids or {} do c.Parent = o end
	return o
end
function M.card(props, kids)
	local o = make("Frame", { BackgroundColor3 = T.base2, Size = UDim2.new(1, 0, 0, 0), AutomaticSize = Enum.AutomaticSize.Y }, { M.round(Theme.CORNER.m), M.pad(14, 12), M.stroke(T.navy, 2) })
	for k, v in props or {} do o[k] = v end
	for _, c in kids or {} do c.Parent = o end
	return o
end
-- Soft stripes inside a coloured area (never flat empty boxes)
function M.stripes(parent, alpha)
	return make("ImageLabel", { Name = "Stripes", Image = Theme.art("stripes"), ScaleType = Enum.ScaleType.Tile, TileSize = UDim2.fromOffset(48, 48), ImageColor3 = Color3.new(1, 1, 1),
		ImageTransparency = alpha or 0.88, BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), ZIndex = 0, Parent = parent })
end
-- Currency chip: real icon on the left (overhangs the chip), the number big and bold, the name small under it.
-- onPlus adds a green "+" (Feathers: opens where they are spent). M.setPill pops the chip, counts up and plays a coin sound.
M.coin = function() end -- set by Main to the coin sound
function M.pill(iconName, value, props, name, onPlus, compact)
	if compact then return M.chip(iconName, value, props, name, onPlus) end
	local o = make("Frame", { BackgroundColor3 = Color3.new(1, 1, 1), BackgroundTransparency = 0.05, Size = UDim2.fromOffset(0, 58), AutomaticSize = Enum.AutomaticSize.X },
		{ M.round(14), M.stroke(T.navy, 2.5), M.list("x", 4, nil, Enum.VerticalAlignment.Center), make("UIPadding", { PaddingLeft = UDim.new(0, 56), PaddingRight = UDim.new(0, if onPlus then 5 else 12) }) })
	make("UIGradient", { Rotation = 90, Color = ColorSequence.new(T.base2, T.base), Parent = o })
	local ic = M.icon("cur_" .. iconName, 62, { Name = "Icon", AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.new(0, -6, 0.5, 0), ZIndex = 3, Parent = o })
	make("UIScale", { Parent = ic })
	local col = make("Frame", { BackgroundTransparency = 1, Size = UDim2.fromOffset(0, 54), AutomaticSize = Enum.AutomaticSize.X, LayoutOrder = 2, Parent = o },
		{ M.list("y", -3, Enum.HorizontalAlignment.Left, Enum.VerticalAlignment.Center) })
	local t = make("TextLabel", { Name = "Value", Text = value, FontFace = M.HEAD, TextSize = 32, TextColor3 = T.text, AutomaticSize = Enum.AutomaticSize.X, Size = UDim2.fromOffset(0, 32),
		TextXAlignment = Enum.TextXAlignment.Left, LayoutOrder = 1, Parent = col })
	M.ink(2).Parent = t
	if name then
		make("TextLabel", { Name = "Name", Text = name, FontFace = M.BOLD, TextSize = 15, TextColor3 = T.gold, TextTransparency = 0.1, AutomaticSize = Enum.AutomaticSize.X, Size = UDim2.fromOffset(0, 16),
			TextXAlignment = Enum.TextXAlignment.Left, LayoutOrder = 2, Parent = col })
	end
	if onPlus then
		local b = make("TextButton", { Name = "Plus", Text = "+", FontFace = M.HEAD, TextSize = 30, TextColor3 = T.text, AutoButtonColor = false, BackgroundColor3 = T.lead, Size = UDim2.fromOffset(40, 40), LayoutOrder = 3, Parent = o },
			{ M.round(10), M.stroke(T.navy, 2) })
		M.ink(2).Parent = b
		make("UIPadding", { PaddingBottom = UDim.new(0, 3), Parent = b })
		b.Activated:Connect(function() M.click(); squash(b); onPlus() end)
	end
	o:SetAttribute("n", tonumber((string.gsub(value, ",", ""))) or 0)
	for k, v in props or {} do o[k] = v end
	return o
end
-- Compact chip for the top bar: icon, number; the name shows on hover (a tooltip under the chip)
function M.chip(iconName, value, props, name, onPlus)
	local o = make("TextButton", { Text = "", AutoButtonColor = false, BackgroundColor3 = T.base, BackgroundTransparency = 0.12, Size = UDim2.fromOffset(0, 38), AutomaticSize = Enum.AutomaticSize.X },
		{ M.round(19), M.stroke(T.navy, 2), M.list("x", 4, nil, Enum.VerticalAlignment.Center), make("UIPadding", { PaddingLeft = UDim.new(0, 36), PaddingRight = UDim.new(0, if onPlus then 4 else 12) }),
			make("UISizeConstraint", { MinSize = Vector2.new(78, 38) }) })
	local ic = M.icon("cur_" .. iconName, 40, { Name = "Icon", AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.new(0, -4, 0.5, 0), ZIndex = 3, Parent = o })
	make("UIScale", { Parent = ic })
	local t = make("TextLabel", { Name = "Value", Text = value, FontFace = M.HEAD, TextSize = 21, TextColor3 = T.text, AutomaticSize = Enum.AutomaticSize.X, Size = UDim2.fromOffset(0, 38),
		TextXAlignment = Enum.TextXAlignment.Left, LayoutOrder = 2, Parent = o })
	M.ink(1.5).Parent = t
	if onPlus then
		local b = make("TextButton", { Name = "Plus", Text = "+", FontFace = M.HEAD, TextSize = 24, TextColor3 = T.text, AutoButtonColor = false, BackgroundColor3 = T.lead, Size = UDim2.fromOffset(30, 30), LayoutOrder = 3, Parent = o },
			{ M.round(15), M.stroke(T.navy, 2) })
		M.ink(1.5).Parent = b
		make("UIPadding", { PaddingBottom = UDim.new(0, 2), Parent = b })
		b.Activated:Connect(function() M.click(); squash(b); onPlus() end)
	end
	if name then
		local tip = make("TextLabel", { Name = "Tip", Text = name, FontFace = M.BOLD, TextSize = 14, TextColor3 = T.text, BackgroundColor3 = T.navy, AutomaticSize = Enum.AutomaticSize.X,
			AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 1, 6), Size = UDim2.fromOffset(0, 24), Visible = false, ZIndex = 10, Parent = o }, { M.round(6), make("UIPadding", { PaddingLeft = UDim.new(0, 8), PaddingRight = UDim.new(0, 8) }) })
		o.MouseEnter:Connect(function() tip.Visible = true end)
		o.MouseLeave:Connect(function() tip.Visible = false end)
		o.SelectionGained:Connect(function() tip.Visible = true end)
		o.SelectionLost:Connect(function() tip.Visible = false end)
	end
	o:SetAttribute("n", tonumber((string.gsub(value, ",", ""))) or 0)
	for k, v in props or {} do o[k] = v end
	return o
end
-- Shows a new amount on a chip: pop + count up (down without the pop) + coin sound when it grows
function M.setPill(o, n)
	local from = o:GetAttribute("n") or 0
	o:SetAttribute("n", n)
	local lbl = o:FindFirstChild("Value", true)
	if n == from or not o:GetAttribute("shown") then
		o:SetAttribute("shown", true)
		lbl.Text = if o:GetAttribute("short") then M.short(n) else M.num(n)
		return
	end
	local id = (o:GetAttribute("run") or 0) + 1
	o:SetAttribute("run", id)
	local up = n > from
	if up then
		M.coin()
		local sc = o.Icon.UIScale
		sc.Scale = 1.35
		tween(sc, 0.35, { Scale = 1 }, Enum.EasingStyle.Back)
		lbl.TextColor3 = T.gold
		tween(lbl, 0.6, { TextColor3 = T.text })
	end
	task.spawn(function()
		local t0, dur = os.clock(), math.clamp(math.abs(n - from) / 400, 0.35, 0.9)
		while o:GetAttribute("run") == id do
			local k = math.min(1, (os.clock() - t0) / dur)
			local v = from + (n - from) * (1 - (1 - k) ^ 3)
			lbl.Text = if o:GetAttribute("short") then M.short(v) else M.num(v)
			if k >= 1 then break end
			task.wait()
		end
	end)
end
-- Big object icon with its label under it, no box (menu tabs). Wiggles on hover; a "!" only when something can really be claimed.
function M.iconTab(iconName, label, fn, props)
	local small = props and props.Compact
	if props then props.Compact = nil end
	local isz = if small then 28 else 54
	local b, ic, t
	if small then -- one slim row: icon left, label right (owner: the tall bar covered the shrine)
		b = make("TextButton", { Text = "", AutoButtonColor = false, BackgroundTransparency = 1, Size = UDim2.fromOffset(0, 40), AutomaticSize = Enum.AutomaticSize.X },
			{ make("UIPadding", { PaddingLeft = UDim.new(0, 38), PaddingRight = UDim.new(0, 8) }) })
		ic = M.icon(iconName, isz, { Name = "Icon", AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.new(0, -34, 0.5, 0), Parent = b })
		t = make("TextLabel", { Name = "Label", Text = label, FontFace = M.HEAD, TextSize = 16, TextColor3 = T.text, Size = UDim2.fromOffset(0, 40), AutomaticSize = Enum.AutomaticSize.X,
			TextWrapped = false, Parent = b })
		M.ink(2).Parent = t
	else
		b = make("TextButton", { Text = "", AutoButtonColor = false, BackgroundTransparency = 1, Size = UDim2.fromOffset(114, 84) })
		ic = M.icon(iconName, isz, { Name = "Icon", AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 0), Parent = b })
		t = make("TextLabel", { Name = "Label", Text = label, FontFace = M.HEAD, TextSize = SZ.tab, TextColor3 = T.text, AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, 0),
			Size = UDim2.new(1, 16, 0, 24), TextWrapped = false, Parent = b })
		M.ink(2).Parent = t
		make("UITextSizeConstraint", { MinTextSize = 14, MaxTextSize = SZ.tab, Parent = t })
		t.TextScaled = true
	end
	local bar = make("Frame", { Name = "SelBar", AnchorPoint = if small then Vector2.zero else Vector2.new(0.5, 0), Position = if small then UDim2.new(0, -36, 1, -3) else UDim2.new(0.5, 0, 1, 4),
		Size = if small then UDim2.new(1, 44, 0, 4) else UDim2.fromOffset(44, 5), BackgroundColor3 = T.lead, Visible = false, Parent = b }, { M.round(3) })
	local badge = M.icon("alert", if small then 16 else 24, { Name = "Badge", Position = if small then UDim2.new(0, -14, 0, -2) else UDim2.new(0.5, 14, 0, -4), Visible = false, ZIndex = 3, Parent = b })
	local function wiggle(on)
		tween(ic, Theme.TIME.hover, { Rotation = if on then -8 else 0, Size = UDim2.fromOffset(isz + (if on then 6 else 0), isz + (if on then 6 else 0)) }, Enum.EasingStyle.Back)
	end
	b.MouseEnter:Connect(function() wiggle(true) end)
	b.MouseLeave:Connect(function() wiggle(false) end)
	b.SelectionGained:Connect(function() wiggle(true) end)
	b.SelectionLost:Connect(function() wiggle(false) end)
	if fn then b.Activated:Connect(function() M.click(); squash(b); fn(b) end) end
	b.SelectionImageObject = make("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 8, 1, 8), Position = UDim2.fromOffset(-4, -4) }, { M.round(12), M.stroke(T.aqua, 3) })
	for k, v in props or {} do b[k] = v end
	return b
end
-- Tab state: orange bar under the selected one, "!" badge only when something can really be claimed
function M.setTab(b, selected, hasBadge)
	b.SelBar.Visible = selected
	b.Badge.Visible = hasBadge == true
end
-- Cooldown of a round button. k: 0 = ready, 1 = just used; secs shown while recharging
function M.cool(b, k, secs)
	b.Inner.Cooldown.Size = UDim2.fromScale(1, math.clamp(k, 0, 1))
	b.Seconds.Text = if k > 0 and secs and secs > 0 then (if secs < 10 then string.format("%.1f", secs) else tostring(math.ceil(secs))) else ""
	b.Inner.Ring.Transparency = if k > 0 then 0.6 else 0
end
-- Round icon button with its key on it and a cooldown that fills (match HUD, walk view)
function M.roundButton(iconName, key, size, color, props)
	local s = size or 72
	local b = make("TextButton", { Text = "", AutoButtonColor = false, BackgroundColor3 = T.base, BackgroundTransparency = 0.05, Size = UDim2.fromOffset(s, s) },
		{ make("UICorner", { CornerRadius = UDim.new(0.5, 0) }), M.stroke(T.navy, 3) })
	local ring = make("UIStroke", { Name = "Ring", Color = color or T.lead, Thickness = 3, ApplyStrokeMode = Enum.ApplyStrokeMode.Border })
	-- the ring sits on an inner frame so the navy outline stays outside it
	local inner = make("Frame", { Name = "Inner", BackgroundTransparency = 1, Size = UDim2.new(1, -6, 1, -6), Position = UDim2.fromOffset(3, 3), Parent = b }, { make("UICorner", { CornerRadius = UDim.new(0.5, 0) }), ring })
	M.icon(iconName, math.floor(s * 0.62), { Name = "Icon", AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), ZIndex = 2, Parent = b })
	-- cooldown: a dark cover that shrinks from the top as it recharges
	local cd = make("Frame", { Name = "Cooldown", AnchorPoint = Vector2.new(0, 1), Position = UDim2.fromScale(0, 1), Size = UDim2.fromScale(1, 0), BackgroundColor3 = T.navy, BackgroundTransparency = 0.35, ZIndex = 3, Parent = inner },
		{ make("UICorner", { CornerRadius = UDim.new(0.5, 0) }) })
	local cdText = make("TextLabel", { Name = "Seconds", Text = "", FontFace = M.HEAD, TextSize = math.floor(s * 0.36), TextColor3 = T.text, Size = UDim2.fromScale(1, 1), ZIndex = 4, Parent = b })
	M.ink(2).Parent = cdText
	if key and key ~= "" then
		local kc = make("TextLabel", { Name = "Key", Text = key, FontFace = M.HEAD, TextSize = 15, TextColor3 = T.navy, BackgroundColor3 = T.text, AnchorPoint = Vector2.new(0.5, 0.5),
			Position = UDim2.new(0.5, 0, 1, -2), Size = UDim2.fromOffset(0, 22), AutomaticSize = Enum.AutomaticSize.X, ZIndex = 5, Parent = b }, { M.round(6), M.stroke(T.navy, 2), M.pad(6, 0) })
		kc.BackgroundTransparency = 0
	end
	b.MouseButton1Down:Connect(function() squash(b) end)
	b.SelectionImageObject = make("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 8, 1, 8), Position = UDim2.fromOffset(-4, -4) }, { make("UICorner", { CornerRadius = UDim.new(0.5, 0) }), M.stroke(T.aqua, 3) })
	for k, v in props or {} do b[k] = v end
	return b
end
function M.row(kids, gap, props)
	local o = make("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 0), AutomaticSize = Enum.AutomaticSize.Y }, { M.list("x", gap or 8) })
	o.UIListLayout.Wraps = true
	for k, v in props or {} do o[k] = v end
	for i, c in kids or {} do c.LayoutOrder = i; c.Parent = o end
	return o
end
function M.col(kids, gap, props)
	local o = make("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 0), AutomaticSize = Enum.AutomaticSize.Y }, { M.list("y", gap or 8) })
	for k, v in props or {} do o[k] = v end
	for i, c in kids or {} do c.LayoutOrder = i; c.Parent = o end
	return o
end
function M.bar(k, color, h)
	return make("Frame", { BackgroundColor3 = C.bg, Size = UDim2.new(1, 0, 0, h or 10), ClipsDescendants = true }, { M.round(6),
		make("Frame", { Name = "Fill", BackgroundColor3 = color or C.clay, Size = UDim2.fromScale(math.clamp(k, 0, 1), 1) }, { M.round(6) }) })
end
function M.scroll(props)
	local o = make("ScrollingFrame", { BackgroundTransparency = 1, CanvasSize = UDim2.new(), AutomaticCanvasSize = Enum.AutomaticSize.Y, ScrollBarThickness = 6, ScrollBarImageColor3 = C.line, Size = UDim2.fromScale(1, 1),
		ScrollingDirection = Enum.ScrollingDirection.Y, VerticalScrollBarInset = Enum.ScrollBarInset.ScrollBar }, {})
	for k, v in props or {} do o[k] = v end
	return o
end
function M.gui(name, order, insets)
	return make("ScreenGui", { Name = name, DisplayOrder = order, ResetOnSpawn = false, ScreenInsets = insets or Enum.ScreenInsets.CoreUISafeInsets, ZIndexBehavior = Enum.ZIndexBehavior.Sibling,
		Parent = Players.LocalPlayer:WaitForChild("PlayerGui") })
end
function M.num(n)
	local s, k = tostring(math.floor(n)), nil
	repeat s, k = string.gsub(s, "^(-?%d+)(%d%d%d)", "%1,%2") until k == 0
	return s
end
local NAMES = { yen = `{Currency.NAME}`, spins = "Spin", lucky = "Lucky Spin", dspins = "Daily Spin", scrolls = "Technique Scroll", tok = "Token", xp = "Pass XP" }
local ORDER = { "yen", "xp", "tok", "spins", "lucky", "dspins", "scrolls" }
-- "500 Yen, 2 Spins"
function M.reward(r, Rackets, Tech)
	local out = {}
	for _, k in ORDER do
		local n = r[k]
		if n then table.insert(out, M.num(n) .. " " .. NAMES[k] .. (if n ~= 1 and k ~= "yen" and k ~= "xp" then "s" else "")) end
	end
	if r.racket then table.insert(out, Rackets.BY_ID[r.racket].name) end
	if r.skill then table.insert(out, Tech.BY_ID[r.skill].name) end
	if r.stand then table.insert(out, "Phantom: " .. Tech.STANDS[r.stand].name) end
	if r.trail then table.insert(out, "Trail: " .. Cos.TRAILS[r.trail].name) end
	if r.title then table.insert(out, "Title: " .. Cos.TITLES[r.title].name) end
	return table.concat(out, ", ")
end
function M.sum(list)
	local total, items = {}, {}
	for _, r in list do
		for k, v in r do if type(v) == "number" then total[k] = (total[k] or 0) + v else table.insert(items, { [k] = v }) end end
	end
	if next(total) then table.insert(items, 1, total) end
	return items
end
-- ------------------------------------------------------------------ viral look (owner 2026-12-19, Theme.V)
local V = Theme.V
M.V = V
-- "1.99K", "25K", "2.5M"
function M.short(n)
	n = math.floor(n or 0)
	local function f(x, unit)
		local s = if x < 10 then string.format("%.2f", x) elseif x < 100 then string.format("%.1f", x) else tostring(math.floor(x))
		if s:find("%.") then s = s:gsub("0+$", ""):gsub("%.$", "") end
		return s .. unit
	end
	if n < 1000 then return tostring(n) elseif n < 1e6 then return f(math.floor(n / 10) / 100, "K") elseif n < 1e9 then return f(math.floor(n / 1e4) / 100, "M") end
	return f(math.floor(n / 1e7) / 100, "B")
end
-- black edge: Contextual on text, Border on frames
function M.vink(o, t)
	local text = o:IsA("TextLabel") or o:IsA("TextButton") or o:IsA("TextBox")
	return make("UIStroke", { Color = V.ink, Thickness = t or (if text then Theme.VTEXT else Theme.VSTROKE), LineJoinMode = Enum.LineJoinMode.Round,
		ApplyStrokeMode = if text then Enum.ApplyStrokeMode.Contextual else Enum.ApplyStrokeMode.Border, Parent = o })
end
-- white chunky text with a black edge
function M.vlabel(str, size, props)
	local o = make("TextLabel", { Text = str, FontFace = M.HEAD, TextSize = size or 20, TextColor3 = Color3.new(1, 1, 1), BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, size or 20),
		TextWrapped = false })
	M.vink(o, if (size or 20) >= 30 then 3 elseif (size or 20) <= 16 then 2 else Theme.VTEXT)
	for k, v in props or {} do o[k] = v end
	return o
end
-- One shared clock for every animated rainbow edge (rarest items)
local rainbows = setmetatable({}, { __mode = "k" })
local RAINBOW = ColorSequence.new({ ColorSequenceKeypoint.new(0, Color3.fromRGB(255, 70, 90)), ColorSequenceKeypoint.new(0.17, Color3.fromRGB(255, 170, 40)),
	ColorSequenceKeypoint.new(0.34, Color3.fromRGB(255, 240, 70)), ColorSequenceKeypoint.new(0.5, Color3.fromRGB(80, 230, 110)), ColorSequenceKeypoint.new(0.67, Color3.fromRGB(70, 170, 255)),
	ColorSequenceKeypoint.new(0.84, Color3.fromRGB(170, 90, 255)), ColorSequenceKeypoint.new(1, Color3.fromRGB(255, 70, 90)) })
game:GetService("RunService").Heartbeat:Connect(function()
	local r = (os.clock() * 90) % 360
	for g in rainbows do if g.Parent then g.Rotation = r end end
end)
-- Turns an outline (UIStroke) or a frame's background into the turning rainbow
function M.rainbow(o)
	local g = make("UIGradient", { Color = RAINBOW, Parent = o })
	rainbows[g] = true
	return g
end
-- The rarest items: the block's black outline becomes a thick turning rainbow
function M.rainbowEdge(b, t)
	local e = b.Back:FindFirstChildOfClass("UIStroke")
	e.Color, e.Thickness = Color3.new(1, 1, 1), t or 4.5
	M.rainbow(e)
	return b
end
-- A rounded block with a darker bottom lip and a black outline. Returns root (TextButton), face (Frame).
-- The face sinks onto the lip while pressed (press-down animation).
local function block(color, w, h, fn, round)
	local c = V[color] or color
	local face, lip = c[1], c[2]
	local L = Theme.VLIP
	local root = make("TextButton", { Text = "", AutoButtonColor = false, BackgroundTransparency = 1, Size = UDim2.fromOffset(w, h) })
	local back = make("Frame", { Name = "Back", BackgroundColor3 = lip, Size = UDim2.fromScale(1, 1), Parent = root }, { M.round(round or Theme.VCORNER) })
	local edge = M.vink(back)
	local top = make("Frame", { Name = "Face", BackgroundColor3 = face, Size = UDim2.new(1, 0, 1, -L), ZIndex = 2, Parent = root }, { M.round(round or Theme.VCORNER) })
	-- a soft light from the top (glossy, never flat)
	make("UIGradient", { Rotation = 90, Color = ColorSequence.new(Color3.new(1, 1, 1), Color3.fromRGB(205, 205, 205)), Parent = top })
	-- a thin bright rim inside the outline
	make("UIStroke", { Color = face:Lerp(Color3.new(1, 1, 1), 0.45), Thickness = 2, Transparency = 0.15, ApplyStrokeMode = Enum.ApplyStrokeMode.Border, Parent = top })
	local down = false
	local function sink(on)
		if on == down then return end
		down = on
		tween(top, Theme.TIME.press, { Position = UDim2.fromOffset(0, if on then L - 1 else 0) })
	end
	root.MouseButton1Down:Connect(function() if root.Active then sink(true) end end)
	root.MouseButton1Up:Connect(function() sink(false) end)
	root.MouseLeave:Connect(function() sink(false) end)
	root.MouseEnter:Connect(function() if root.Active then tween(top, Theme.TIME.hover, { BackgroundColor3 = face:Lerp(Color3.new(1, 1, 1), 0.14) }) end end)
	root.MouseLeave:Connect(function() tween(top, Theme.TIME.hover, { BackgroundColor3 = face }) end)
	root.SelectionGained:Connect(function() top.BackgroundColor3 = face:Lerp(Color3.new(1, 1, 1), 0.14) end)
	root.SelectionLost:Connect(function() top.BackgroundColor3 = face end)
	if fn then root.Activated:Connect(function() if root.Active then M.click(); squash(root); fn(root) end end) end
	root.SelectionImageObject = make("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 10, 1, 10), Position = UDim2.fromOffset(-5, -5) }, { M.round((round or Theme.VCORNER) + 4), M.stroke(Color3.new(1, 1, 1), 3) })
	return root, top, edge
end
M.block = block
-- Icon tile (menu column, track rewards): square block, big glossy icon sticking out above it, label over the bottom edge.
-- opts: label, top (text above the tile, e.g. a countdown), iconScale (default 1.12), labelSize
function M.vtile(iconName, color, fn, size, opts)
	opts = opts or {}
	local s = size or 84
	local root, face = block(color, s, s, fn)
	local k = opts.iconScale or 1.12
	local ic = M.icon(iconName, math.floor(s * k), { Name = "Icon", AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.new(0.5, 0, 0.5, if opts.label then -s * 0.12 else -2), ZIndex = 3, Parent = face })
	make("UIScale", { Parent = ic })
	if opts.label then
		M.vlabel(opts.label, opts.labelSize or math.max(14, math.floor(s * 0.25)), { Name = "Label", AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, 2),
			Size = UDim2.new(1, 12, 0, math.floor(s * 0.3)), TextScaled = true, ZIndex = 4, Parent = face }, nil)
		make("UITextSizeConstraint", { MaxTextSize = opts.labelSize or math.max(14, math.floor(s * 0.25)), MinTextSize = 12, Parent = face.Label })
	end
	if opts.top then
		M.vlabel(opts.top, 18, { Name = "Top", AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 0, 6), Size = UDim2.new(1, 20, 0, 20), ZIndex = 5, Parent = root })
	end
	-- "!" when something can really be claimed
	local badge = make("TextLabel", { Name = "Badge", Text = "!", FontFace = M.HEAD, TextSize = 20, TextColor3 = Color3.new(1, 1, 1), BackgroundColor3 = V.red[1], AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.new(1, -4, 0, 4), Size = UDim2.fromOffset(26, 26), Visible = false, ZIndex = 6, BackgroundTransparency = 0, Parent = root }, { make("UICorner", { CornerRadius = UDim.new(0.5, 0) }) })
	M.vink(badge, 2.5)
	local function wiggle(on) tween(ic.UIScale, Theme.TIME.hover, { Scale = if on then 1.1 else 1 }, Enum.EasingStyle.Back); tween(ic, Theme.TIME.hover, { Rotation = if on then -6 else 0 }) end
	root.MouseEnter:Connect(function() wiggle(true) end)
	root.MouseLeave:Connect(function() wiggle(false) end)
	root.SelectionGained:Connect(function() wiggle(true) end)
	root.SelectionLost:Connect(function() wiggle(false) end)
	return root
end
-- Wide button in the same look: optional icon on the left that sticks out (like the pass button in viral_2)
function M.vbutton(label, color, fn, props, iconName)
	local p = props or {}
	local sz = p.Size or UDim2.fromOffset(220, 60)
	p.Size = nil
	local root, face = block(color, sz.X.Offset, sz.Y.Offset, fn)
	root.Size = sz
	local h = sz.Y.Offset
	local ts = p.TextSize or math.floor(h * 0.42)
	p.TextSize = nil
	if iconName then
		M.icon(iconName, math.floor(h * 1.05), { Name = "Icon", AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.new(0, math.floor(h * 0.45), 0.5, -3), ZIndex = 3, Parent = face })
	end
	local pad = if iconName then math.floor(h * 0.95) else 10
	M.vlabel(label, ts, { Name = "Label", Position = UDim2.fromOffset(pad, 0), Size = UDim2.new(1, -pad - 10, 1, 0), TextScaled = true, ZIndex = 4, Parent = face })
	make("UITextSizeConstraint", { MaxTextSize = ts, MinTextSize = 12, Parent = face.Label })
	for k, v in p do root[k] = v end
	return root
end
-- Grey out a block (Back + Face) and stop it reacting
function M.vdisable(b, why)
	b.Active, b.Selectable = false, false
	b.Face.BackgroundColor3, b.Back.BackgroundColor3 = Color3.fromRGB(150, 150, 160), Color3.fromRGB(95, 95, 105)
	local l = b.Face:FindFirstChild("Label")
	if why and l then l.Text = why end
	return b
end
-- Black "ODDS" pill in the top left of a random reward; opens its real odds
function M.odds(parent, fn)
	local b = make("TextButton", { Name = "Odds", Text = "ODDS", FontFace = M.HEAD, TextSize = 13, TextColor3 = Color3.new(1, 1, 1), AutoButtonColor = false, BackgroundColor3 = Color3.fromRGB(30, 26, 34),
		Position = UDim2.fromOffset(-4, -6), Size = UDim2.fromOffset(46, 20), ZIndex = 8, BackgroundTransparency = 0, Parent = parent }, { M.round(6) })
	make("UIStroke", { Color = Color3.fromRGB(200, 200, 210), Thickness = 1.5, ApplyStrokeMode = Enum.ApplyStrokeMode.Border, Parent = b })
	b.Activated:Connect(function() M.click(); squash(b); fn() end)
	return b
end
-- Currency for the HUD: big glossy icon, big short number (1.99K), black edge, no box. Works with M.setPill.
function M.vcurrency(iconName, color, props)
	local o = make("TextButton", { Text = "", AutoButtonColor = false, BackgroundTransparency = 1, Size = UDim2.fromOffset(0, 62), AutomaticSize = Enum.AutomaticSize.X },
		{ M.list("x", 6, nil, Enum.VerticalAlignment.Center) })
	local ic = M.icon(iconName, 62, { Name = "Icon", LayoutOrder = 1, Parent = o })
	make("UIScale", { Parent = ic })
	local t = M.vlabel("0", 44, { Name = "Value", TextColor3 = color or Color3.new(1, 1, 1), AutomaticSize = Enum.AutomaticSize.X, Size = UDim2.fromOffset(0, 48),
		TextXAlignment = Enum.TextXAlignment.Left, LayoutOrder = 2, Parent = o })
	t.UIStroke.Thickness = 3
	o:SetAttribute("short", true)
	o:SetAttribute("base", color or Color3.new(1, 1, 1))
	for k, v in props or {} do o[k] = v end
	return o
end

return M
