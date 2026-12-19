--!strict
-- The one style sheet for every screen (brief section 12). No screen types a colour, size or font of its own.
-- Colours: one theme from our sunset sky, stone island, logo and portal. Base violet ~60%, orange ~20%, aqua ~8%, gold ~6%, green ~3%.
-- Sizes: from the website's style.css (button 18 px, tabs 16 px, headings 26 px, score 38 px, banners 64+ px), scaled for Roblox.
local T = {}
local hex = Color3.fromHex

T.COL = {
	base = hex("#221C4E"), -- panels, see-through over the world
	base2 = hex("#352C73"), -- raised cards, inactive tabs
	base3 = hex("#4A3F94"), -- card edges, dividers
	lead = hex("#FF7A3C"), -- headers, selected tabs, borders, power meter, normal buttons
	leadD = hex("#C2502A"),
	aqua = hex("#3FD0E8"), -- information, progress, dash, links, hover
	aquaD = hex("#1F8FB0"),
	gold = hex("#FFC62E"), -- currency, rewards, PERFECT, pass
	goldD = hex("#C98A12"),
	go = hex("#4BD84B"), -- only Play, Start, Claim and Ready
	goD = hex("#2A9A3A"),
	text = hex("#FFF3D6"), -- cream text and icons on panels
	dim = hex("#CFC4EC"), -- secondary text (contrast 9:1 on base)
	navy = hex("#141A3C"), -- outlines and shadows, never pure black
	red = hex("#FF4D5E"), -- danger and "!" badges only
}

-- Rarity colours mean something, so they may leave the theme (web `src/rackets.js:6-15`)
T.RARITY = {
	common = hex("#B8C0CC"),
	uncommon = hex("#5BE37D"),
	rare = hex("#4AA8FF"),
	epic = hex("#B45CFF"),
	legendary = hex("#FFC23D"),
	mythical = hex("#FF3D6E"),
	transcendent = hex("#8FFCFF"),
	singular = hex("#C77DFF"),
}

-- Text sizes in px at 1080p. Body never under 16, never under 14 on a phone.
T.SIZE = {
	small = 15,
	body = 17,
	button = 20,
	tab = 18,
	title = 28,
	big = 40,
	score = 44,
	hero = 64,
}

-- Spacing and corners
T.GAP = { xs = 4, s = 8, m = 12, l = 16, xl = 24 }
T.CORNER = { s = 8, m = 14, l = 20 }
T.TOUCH = 44 -- smallest touch target

-- Fonts: chunky display letters for titles, buttons and numbers; a clear font for longer text
T.FONT = {
	-- Wide geometric heavy sans with a thick black stroke, like the viral reference video (owner 2026-12-19: Fredoka "didn't look right")
	display = Font.new("rbxasset://fonts/families/GothamSSm.json", Enum.FontWeight.Heavy),
	body = Font.new("rbxasset://fonts/families/GothamSSm.json", Enum.FontWeight.Medium),
	bold = Font.new("rbxasset://fonts/families/GothamSSm.json", Enum.FontWeight.Bold),
}

-- Panels over the 3D world stay see-through
T.PANEL_ALPHA = 0.12
T.EDGE = 3 -- outline thickness
T.DEPTH = 5 -- thick bottom edge on buttons, sinks when pressed

-- Motion: menus calm and quick, big moves only for rewards
T.TIME = { press = 0.08, hover = 0.12, page = 0.18, view = 0.6 }

-- Art: our own drawings (tools/ui_art/make_art.py). In Studio tests they load from the local content folder.
-- After the owner approves uploading, put each asset id in UPLOADED and nothing else changes.
T.UPLOADED = {
	cur_feather = "rbxassetid://109476501686461",
	cur_spin = "rbxassetid://100446731802676",
	cur_lucky = "rbxassetid://116482580224312",
	cur_scroll = "rbxassetid://120308909567291",
	cur_token = "rbxassetid://122832353900395",
} :: { [string]: string }
function T.art(name: string): string
	return T.UPLOADED[name] or ("rbxasset://textures/rallyriot/" .. name .. ".png")
end
-- 9-slice centres of the shapes (pixels inside the source images)
T.SLICE = {
	btn = Rect.new(30, 10, 98, 54), -- 128 x 64, slanted ends live in the fixed side columns
	panel = Rect.new(24, 24, 72, 72), -- 96 x 96
	tab = Rect.new(10, 10, 98, 54),
}

-- The viral Roblox look (owner 2026-12-19, refs docs/refs/viral_ui/viral_1..6): thick black outlines on everything, white chunky
-- text with a black edge, saturated rounded tiles with a darker bottom lip, big glossy icons that stick out of their tile.
-- Each colour is { face, lip }.
T.V = {
	ink = hex("#120A14"), -- the outline colour (near black)
	yellow = { hex("#FFD23D"), hex("#D98E00") },
	red = { hex("#FF4B55"), hex("#B51F35") },
	blue = { hex("#3FA8FF"), hex("#1C5FC4") },
	purple = { hex("#A45CFF"), hex("#6528BD") },
	green = { hex("#5BE046"), hex("#2B9128") },
	orange = { hex("#FF9A1F"), hex("#C25A00") },
	pink = { hex("#FF6FB5"), hex("#C2337B") },
	dark = { hex("#3B2F52"), hex("#211A30") },
	white = { hex("#FFFFFF"), hex("#C9CEDB") },
}
T.VSTROKE = 3.5 -- outline on buttons, tiles, icons
T.VTEXT = 2.5 -- edge on text (3 on big text)
T.VLIP = 6 -- the darker bottom lip; the face sinks onto it when pressed
T.VCORNER = 14
-- Seasonal dressing for the Pass page and event screens: "snow" (snow caps, bells, falling flakes) or nil. December by default.
function T.dress(now: number): string?
	local m = (os.date("!*t", now) :: any).month
	return if m == 12 then "snow" else nil
end

return T
