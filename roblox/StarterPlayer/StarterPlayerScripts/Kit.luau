--!nonstrict
-- Small UI helpers shared by the HUD and the menus
local Currency = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared"):WaitForChild("Currency"))
local TweenService = game:GetService("TweenService")
local Players = game:GetService("Players")
local Cos = require(game:GetService("ReplicatedStorage").Shared.Cosmetics)
local M = {}
local function hex(s) return Color3.fromHex(s) end
M.hex = hex
M.COL = { bg = hex("#14110e"), panel = hex("#1f1a16"), card = hex("#2b241e"), line = hex("#4a3f35"), text = hex("#f3ede2"), dim = hex("#b3a796"), clay = hex("#f07a3e"), chalk = hex("#fbf6ea"),
	win = hex("#74d38f"), lose = hex("#ff8070"), sun = hex("#ffcf5c"), ink = hex("#1c1713") }
local C = M.COL
M.BODY = Font.fromEnum(Enum.Font.GothamMedium)
M.BOLD = Font.fromEnum(Enum.Font.GothamBold)
M.HEAD = Font.fromEnum(Enum.Font.FredokaOne)

-- Create an instance: make("Frame", { props }, { children })
function M.make(class, props, kids)
	local o = Instance.new(class)
	if o:IsA("GuiObject") then o.BorderSizePixel = 0 end
	if o:IsA("TextLabel") or o:IsA("TextButton") or o:IsA("TextBox") then
		o.FontFace, o.TextColor3, o.BackgroundTransparency, o.TextSize = M.BODY, C.text, 1, 16
	end
	local parent = nil
	for k, v in props or {} do if k == "Parent" then parent = v else o[k] = v end end
	for _, c in kids or {} do c.Parent = o end
	if parent then o.Parent = parent end
	return o
end
local make = M.make
function M.round(r) return make("UICorner", { CornerRadius = UDim.new(0, r or 10) }) end
function M.stroke(color, t, trans) return make("UIStroke", { Color = color or C.line, Thickness = t or 1, Transparency = trans or 0, ApplyStrokeMode = Enum.ApplyStrokeMode.Border }) end
function M.pad(x, y) return make("UIPadding", { PaddingLeft = UDim.new(0, x), PaddingRight = UDim.new(0, x), PaddingTop = UDim.new(0, y or x), PaddingBottom = UDim.new(0, y or x) }) end
function M.list(dir, gap, h, v)
	return make("UIListLayout", { FillDirection = if dir == "x" then Enum.FillDirection.Horizontal else Enum.FillDirection.Vertical, Padding = UDim.new(0, gap or 8), SortOrder = Enum.SortOrder.LayoutOrder,
		HorizontalAlignment = h or Enum.HorizontalAlignment.Left, VerticalAlignment = v or Enum.VerticalAlignment.Top })
end
function M.text(str, size, color, font, props)
	local o = make("TextLabel", { Text = str, TextSize = size or 16, TextColor3 = color or C.text, FontFace = font or M.BODY, AutomaticSize = Enum.AutomaticSize.Y, Size = UDim2.new(1, 0, 0, 0), TextWrapped = true,
		TextXAlignment = Enum.TextXAlignment.Left })
	for k, v in props or {} do o[k] = v end
	return o
end
M.click = function() end -- set by Main to the click sound
-- kind: "main" (clay), "gold", "dark" or "ghost"
function M.button(label, kind, fn, props)
	local bg = if kind == "main" then C.clay elseif kind == "gold" then C.sun elseif kind == "ghost" then C.panel else C.card
	local b = make("TextButton", { Text = label, TextSize = 17, FontFace = M.BOLD, TextColor3 = if kind == "gold" or kind == "main" then C.ink else C.text, BackgroundTransparency = 0, BackgroundColor3 = bg,
		Size = UDim2.new(0, 160, 0, 44), AutoButtonColor = false, TextWrapped = true }, { M.round(10), M.pad(10, 4) })
	if kind ~= "main" and kind ~= "gold" then M.stroke(C.line).Parent = b end
	for k, v in props or {} do b[k] = v end
	local base = b.BackgroundColor3
	local function hover(on) if b.Active then TweenService:Create(b, TweenInfo.new(0.12), { BackgroundColor3 = if on then base:Lerp(Color3.new(1, 1, 1), 0.14) else base }):Play() end end
	b.MouseEnter:Connect(function() hover(true) end)
	b.MouseLeave:Connect(function() hover(false) end)
	b.SelectionGained:Connect(function() hover(true) end)
	b.SelectionLost:Connect(function() hover(false) end)
	if fn then b.Activated:Connect(function() if b.Active then M.click(); fn(b) end end) end
	return b
end
function M.disable(b, why)
	b.Active, b.Selectable, b.BackgroundColor3, b.TextColor3 = false, false, C.panel, C.dim
	if why then b.Text = why end
	return b
end
function M.card(props, kids)
	local o = make("Frame", { BackgroundColor3 = C.card, Size = UDim2.new(1, 0, 0, 0), AutomaticSize = Enum.AutomaticSize.Y }, { M.round(12), M.pad(14, 12) })
	for k, v in props or {} do o[k] = v end
	for _, c in kids or {} do c.Parent = o end
	return o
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
return M
