--!strict
-- IslandGuide: the glowing place markers for the "Storybook" island (island2 export), so players know where to go and what
-- each place is (owner 2026-12-18). Ported from the web lab's Map 2 markers (racket-game src/island/pop.js), drawn in the
-- Storybook palette: floating signs (BillboardGui), glowing floor pads, one chevron arrow run on the floor
-- from the spawn to the PLAY pad, and the text on the leaderboard board and the three stall signs (SurfaceGui).
-- Nothing here needs an uploaded asset: every piece is a Part, Beam, PointLight or GUI.
--
-- Spots are in metres, island axes (= the island2 .glb files: +Y up, origin = island centre on the plaza floor).
-- Usage (client):  local stop = IslandGuide.build(workspace.Lobby, CFrame.new(islandOrigin), Config.STUDS)
--                  stop()   -- removes everything (call when the lobby is torn down)

local RunService = game:GetService("RunService")

local IslandGuide = {}

local FONT = Font.new("rbxasset://fonts/families/GothamSSm.json", Enum.FontWeight.Heavy)
local INK = Color3.fromRGB(43, 32, 51)

type Spot = { key: string, title: string, sub: string, color: Color3, sign: Vector3, pad: Vector3?, padR: number?, size: number, quiet: boolean?, top: number? }

-- Storybook palette: warm golden-hour hues that still read from far away
local SPOTS: { Spot } = {
	{ key = "play", title = "PLAY", sub = "Stand here to queue", color = Color3.fromRGB(110, 230, 120),
		sign = Vector3.new(0, 4.7, 4.2), pad = Vector3.new(0, 0, 4.2), padR = 1.8, size = 5.5, top = 0.074 },
	{ key = "practice", title = "PRACTICE", sub = "", color = Color3.fromRGB(110, 185, 255),
		sign = Vector3.new(8.5, 4.2, 3.25), pad = Vector3.new(7.85, 0, 10.72), padR = 0.95, size = 5.5, top = 0.072 },
	{ key = "summon", title = "SUMMON", sub = "Up the stairs", color = Color3.fromRGB(205, 140, 255),
		sign = Vector3.new(0, 17.8, -8.0), size = 7 },
	{ key = "leaderboard", title = "LEADERBOARD", sub = "Top players", color = Color3.fromRGB(255, 205, 90),
		sign = Vector3.new(-6.3, 5.6, 2.6), size = 6.5, quiet = true },
	{ key = "shop", title = "SHOP", sub = "", color = Color3.fromRGB(255, 120, 110),
		sign = Vector3.new(-12.17, 3.9, 3.26), pad = Vector3.new(-9.563, 0, 2.562), padR = 0.8, size = 2.8, quiet = true, top = 0.085 },
	{ key = "events", title = "EVENTS", sub = "", color = Color3.fromRGB(80, 220, 230),
		sign = Vector3.new(-9.36, 3.9, 8.43), pad = Vector3.new(-7.357, 0, 6.624), padR = 0.8, size = 2.8, quiet = true, top = 0.076 },
	{ key = "trade", title = "TRADE", sub = "", color = Color3.fromRGB(195, 140, 255),
		sign = Vector3.new(-4.52, 3.9, 11.76), pad = Vector3.new(-3.548, 0, 9.242), padR = 0.8, size = 2.8, quiet = true, top = 0.074 },
}
IslandGuide.SPOTS = SPOTS -- the game reads the pad spots (metres, island axes) to hook them to menus (Maps / IslandHub)
IslandGuide.board = nil :: SurfaceGui? -- the TOP PLAYERS face after build(), for setBoard with live rows
-- quiet = no floating sign (owner 2026-12-19: "too cluttered"): the board and the stall plaques already carry their names
-- floor arrows (from, to, colour key): spawn -> PLAY pad only (owner 2026-12-19: one step at a time; the other three runs were cut)
local ARROWS = {
	{ Vector3.new(0, 0, 11.8), Vector3.new(0, 0, 6.1), "play" },
}
-- text faces: centre, outward normal, size (m)
local BOARD = { at = Vector3.new(-6.594, 2.2, 2.208), n = Vector3.new(0.6, 0, 0.8), w = 2.3, h = 2.4 }
local STALL_SIGNS = {
	{ at = Vector3.new(-10.934, 2.57, 2.93), n = Vector3.new(0.966, 0, -0.259), text = "SHOP" },
	{ at = Vector3.new(-8.412, 2.57, 7.575), n = Vector3.new(0.743, 0, -0.669), text = "EVENTS" },
	{ at = Vector3.new(-4.057, 2.57, 10.568), n = Vector3.new(0.358, 0, -0.934), text = "TRADE" },
}

local function part(parent: Instance, props: { [string]: any }): Part
	local p = Instance.new("Part")
	p.Anchored = true; p.CanCollide = false; p.CanQuery = false; p.CanTouch = false; p.CastShadow = false
	p.TopSurface = Enum.SurfaceType.Smooth; p.BottomSurface = Enum.SurfaceType.Smooth
	for k, v in props do (p :: any)[k] = v end
	p.Parent = parent
	return p
end

local function stroke(gui: GuiObject, thick: number, color: Color3?)
	local s = Instance.new("UIStroke"); s.Thickness = thick; s.Color = color or INK; s.LineJoinMode = Enum.LineJoinMode.Round
	s.Parent = gui
end

-- floating sign: big title with a white-to-colour gradient and a thick ink outline, small subtitle, soft glow behind
local function sign(parent: Instance, at: Vector3, spot: Spot, k: number)
	local anchor = part(parent, { Name = "Sign_" .. spot.key, Size = Vector3.one * 0.2, Transparency = 1, CFrame = CFrame.new(at) })
	local bb = Instance.new("BillboardGui")
	bb.Size = UDim2.fromScale(spot.size * k, spot.size * k * 0.36)
	bb.LightInfluence = 0; bb.MaxDistance = 600; bb.ResetOnSpawn = false
	bb.Adornee = anchor; bb.Parent = anchor
	local glow = Instance.new("ImageLabel")   -- soft halo: rounded frame with heavy transparency (no uploaded image needed)
	glow.BackgroundColor3 = spot.color; glow.BackgroundTransparency = 0.82; glow.Size = UDim2.fromScale(0.9, 0.62)
	glow.Position = UDim2.fromScale(0.05, 0.04); glow.Parent = bb
	local gc = Instance.new("UICorner"); gc.CornerRadius = UDim.new(0.5, 0); gc.Parent = glow
	local t = Instance.new("TextLabel")
	t.BackgroundTransparency = 1; t.Size = UDim2.fromScale(1, spot.sub ~= "" and 0.7 or 1); t.FontFace = FONT
	t.Text = spot.title; t.TextScaled = true; t.TextColor3 = Color3.new(1, 1, 1); t.Parent = bb
	stroke(t, 4)
	local g = Instance.new("UIGradient"); g.Rotation = 90
	g.Color = ColorSequence.new({ ColorSequenceKeypoint.new(0, Color3.new(1, 1, 1)), ColorSequenceKeypoint.new(0.55, spot.color), ColorSequenceKeypoint.new(1, spot.color) })
	g.Parent = t
	if spot.sub ~= "" then
		local s = Instance.new("TextLabel")
		s.BackgroundTransparency = 1; s.Size = UDim2.fromScale(1, 0.3); s.Position = UDim2.fromScale(0, 0.7); s.FontFace = FONT
		s.Text = spot.sub; s.TextScaled = true; s.TextColor3 = Color3.new(1, 1, 1); s.Parent = bb
		stroke(s, 2.5)
	end
	return anchor
end

-- glowing pad: neon ring + see-through disc + a point light
local function pad(parent: Instance, at: Vector3, r: number, color: Color3, k: number)
	local m = Instance.new("Model"); m.Name = "Pad"; m.Parent = parent
	local up = CFrame.Angles(0, 0, math.rad(90))
	local disc = part(m, { Name = "Disc", Shape = Enum.PartType.Cylinder, Material = Enum.Material.Neon, Color = color, Transparency = 0.72,
		Size = Vector3.new(0.04 * k, 2 * r * k, 2 * r * k), CFrame = CFrame.new(at + Vector3.new(0, 0.03 * k, 0)) * up })
	-- ring = 40 short neon segments (a see-through part does not hide what is under it, so a disc-in-disc ring would read as solid)
	local segs = {}
	local N = 40
	for i = 0, N - 1 do
		local ang = i / N * math.pi * 2
		local seg = part(m, { Name = "Ring", Material = Enum.Material.Neon, Color = color, Transparency = 0.1,
			Size = Vector3.new(0.1 * k, 0.05 * k, 2 * math.pi * r * k / N * 1.08),
			CFrame = CFrame.new(at + Vector3.new(math.cos(ang) * r * k, 0.035 * k, math.sin(ang) * r * k)) * CFrame.Angles(0, -ang, 0) })
		table.insert(segs, seg)
	end
	-- no light column any more: walking into one washed the whole screen out (owner 2026-12-19)
	local light = Instance.new("PointLight"); light.Color = color; light.Range = 6 * k * math.max(r, 0.8); light.Brightness = 0.55; light.Parent = disc -- 1.2 lit every slab edge around the spawn pad bright cyan
	return { segs = segs, disc = disc }
end

-- floor arrow: a run of neon chevrons; a light wave travels toward the goal
local function arrows(parent: Instance, from: Vector3, to: Vector3, color: Color3, k: number, origin: CFrame, ground: (Vector3) -> Vector3)
	local list = {}
	local d = (to - from); d = Vector3.new(d.X, 0, d.Z)
	local L = d.Magnitude; local dir = d.Unit
	local n = math.max(2, math.floor(L / 0.9))
	local yaw = math.atan2(-dir.X, -dir.Z)
	for i = 0, n - 1 do
		local p = from + dir * (L * (i + 0.5) / n)
		local g = ground(p) -- the flat collision under the tiles: lift the chevron over the tallest tile top (0.085 m), or it sank into it
		local base = CFrame.new(Vector3.new(g.X, math.max(g.Y + 0.04 * k, origin.Position.Y + 0.105 * k), g.Z)) * (origin - origin.Position) * CFrame.Angles(0, yaw, 0)
		for _, s in { -1, 1 } do
			local bar = part(parent, { Name = "Chevron", Material = Enum.Material.Neon, Color = color, Transparency = 0.35,
				Size = Vector3.new(0.12 * k, 0.03 * k, 0.55 * k),
				CFrame = base * CFrame.new(s * 0.19 * k, 0, 0.19 * k) * CFrame.Angles(0, s * math.rad(45), 0) })
			table.insert(list, { p = bar, i = i, n = n })
		end
	end
	return list
end

-- text on a flat face (leaderboard board, stall signs): a thin invisible part facing along n with a SurfaceGui on its front
local function face(parent: Instance, origin: CFrame, at: Vector3, n: Vector3, w: number, h: number, k: number): (Part, SurfaceGui)
	local p = part(parent, { Name = "Face", Transparency = 1, Size = Vector3.new(w * k, h * k, 0.02 * k),
		CFrame = origin * CFrame.lookAt(at * k + n * 0.03 * k, at * k + n * 2 * k) })
	local sg = Instance.new("SurfaceGui"); sg.Face = Enum.NormalId.Front; sg.LightInfluence = 0.3; sg.PixelsPerStud = 40
	sg.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud; sg.Parent = p
	return p, sg
end

-- rows = { { name, wins } } sorted best first (pass live data; placeholder rows until then)
function IslandGuide.setBoard(sg: SurfaceGui, rows: { { any } })
	sg:ClearAllChildren()
	local bg = Instance.new("Frame"); bg.Size = UDim2.fromScale(1, 1); bg.BackgroundColor3 = Color3.fromRGB(42, 34, 56); bg.Parent = sg
	stroke(bg, 6, Color3.fromRGB(200, 154, 74))
	local title = Instance.new("TextLabel"); title.BackgroundTransparency = 1; title.Size = UDim2.fromScale(1, 0.14)
	title.FontFace = FONT; title.TextScaled = true; title.Text = "TOP PLAYERS"; title.TextColor3 = Color3.fromRGB(232, 194, 122); title.Parent = bg
	local medal = { Color3.fromRGB(255, 210, 63), Color3.fromRGB(207, 214, 228), Color3.fromRGB(215, 138, 79) }
	for i = 1, math.min(7, #rows) do
		local r = Instance.new("TextLabel"); r.BackgroundTransparency = i % 2 == 0 and 1 or 0.9; r.BackgroundColor3 = Color3.new(1, 1, 1)
		r.Size = UDim2.fromScale(0.9, 0.1); r.Position = UDim2.fromScale(0.05, 0.16 + (i - 1) * 0.115); r.FontFace = FONT
		r.TextScaled = true; r.TextXAlignment = Enum.TextXAlignment.Left
		r.RichText = true
		local c = medal[i] or Color3.new(1, 1, 1)
		r.Text = ("<font color=\"#%s\">%d.</font>  %s   <font color=\"#e8c27a\">%s</font>"):format(c:ToHex(), i, tostring(rows[i][1]), tostring(rows[i][2]))
		r.TextColor3 = Color3.new(1, 1, 1); r.Parent = bg
	end
end

-- origin: CFrame of the island centre (plaza floor) in the world; k: studs per metre (Config.STUDS). Returns stop().
function IslandGuide.build(parent: Instance, origin: CFrame, k: number?): () -> ()
	local K = k or 3
	local root = Instance.new("Folder"); root.Name = "IslandGuide"; root.Parent = parent
	local byKey: { [string]: Color3 } = {}
	local pads = {}
	-- pads sit on whatever floor is under them (the island model must already be in the world)
	local rp = RaycastParams.new(); rp.FilterType = Enum.RaycastFilterType.Exclude; rp.FilterDescendantsInstances = { root }
	local function ground(p: Vector3): Vector3
		local w = origin * CFrame.new(p * K)
		local hit = workspace:Raycast(w.Position + Vector3.new(0, 6 * K, 0), Vector3.new(0, -12 * K, 0), rp)
		return hit and hit.Position or w.Position
	end
	-- the floor tiles are uneven slabs with raised edges; the game can't raycast them (the meshes are CanQuery false, only the flat
	-- collision is), so the ring sank into the tiles (owner 2026-12-19: "still phasing thru"). `top` = highest tile surface under
	-- the pad footprint (+20 cm), measured on the island2 .glb in headless Blender; the pad sits 2 cm above it.
	local function padAt(sp: Spot): Vector3
		local w = ground(sp.pad :: Vector3)
		if not sp.top then return w end
		return Vector3.new(w.X, (origin * CFrame.new(Vector3.new(0, (sp.top + 0.02) * K, 0))).Position.Y, w.Z)
	end
	for _, s in SPOTS do
		byKey[s.key] = s.color
		if not s.quiet then sign(root, (origin * CFrame.new(s.sign * K)).Position, s, K) end
		if s.pad then table.insert(pads, pad(root, padAt(s), s.padR or 1, s.color, K)) end
	end
	-- (no spawn pad: a glowing ring where you appear did nothing, owner 2026-12-19 "too cluttered")
	local chev = {}
	for _, a in ARROWS do
		for _, c in arrows(root, a[1], a[2], byKey[a[3]], K, origin, ground) do table.insert(chev, c) end
	end
	local _, board = face(root, origin, BOARD.at, BOARD.n, BOARD.w, BOARD.h, K)
	IslandGuide.board = board
	IslandGuide.setBoard(board, { { "Rally King", "48 W" }, { "Smash Queen", "43 W" }, { "Shuttle Ace", "38 W" }, { "Net Ninja", "33 W" },
		{ "Drop Shot", "28 W" }, { "Court Kid", "23 W" }, { "Lob Lord", "18 W" } })
	for _, s in STALL_SIGNS do
		local _, sg = face(root, origin, s.at, s.n, 1.5, 0.5, K)
		local bg = Instance.new("TextLabel"); bg.Size = UDim2.fromScale(1, 1); bg.BackgroundColor3 = Color3.fromRGB(107, 64, 38)
		bg.FontFace = FONT; bg.TextScaled = true; bg.Text = s.text; bg.TextColor3 = Color3.fromRGB(243, 220, 174); bg.Parent = sg
		stroke(bg, 4, Color3.fromRGB(58, 34, 22))
		local pd = Instance.new("UIPadding"); pd.PaddingTop = UDim.new(0.12, 0); pd.PaddingBottom = UDim.new(0.12, 0); pd.Parent = bg
	end
	-- animation: chevron wave toward the goal, pad rings breathe
	local t = 0
	local conn = RunService.RenderStepped:Connect(function(dt)
		t += dt
		for _, c in chev do
			local w = (math.sin((c.i / c.n) * 6 - t * 4) + 1) / 2
			c.p.Transparency = 0.15 + 0.6 * (1 - w)
		end
		local glow = 0.1 + 0.25 * (1 + math.sin(t * 3)) / 2
		for _, p in pads do
			for _, sg in p.segs do sg.Transparency = glow end
			p.disc.Transparency = 0.62 + glow * 0.4
		end
	end)
	return function()
		conn:Disconnect()
		root:Destroy()
	end
end

return IslandGuide
