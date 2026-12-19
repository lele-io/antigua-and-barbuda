--!nonstrict
-- Walkable lobby, the world (brief section 16, step 1 = grey shapes): the islands around the toon plaza, bridges, invisible collision
-- for the Blender plaza and shrine (their MeshParts do not collide), and the Shuttle Lifts with their signs.
-- Built by Maps.lobby on every client; layout from Shared/LobbyMap (metres). Grey parts here are a blockout: step 3 replaces them with models.
local Players = game:GetService("Players")
local Shared = game:GetService("ReplicatedStorage").Shared
local C = require(Shared.Config)
local Map = require(Shared.LobbyMap)
local S = C.STUDS
local V = Vector3.new

local M = { lifts = {} } -- [id] = { pad, shuttle = { parts }, gui = { title, seats, count }, at }
local GREY, GREY2, GREY3 = Color3.fromRGB(168, 166, 176), Color3.fromRGB(140, 138, 150), Color3.fromRGB(112, 108, 124)
local K -- MapKit, given by build

local function solid(p) p.CanCollide, p.CanQuery = true, true; return p end
-- signs read from both sides (the back of a MapKit sign is a dark slab)
local function twoSided(board, g)
	local b = g:Clone()
	b.Face, b.Parent = Enum.NormalId.Back, board
	return b
end
local function hidden(size, pos, rot) -- invisible collision, metres
	local p = K.box(size, pos, "#ffffff", nil, rot, { t = 1, shadow = false })
	return solid(p)
end

-- ------------------------------------------------------------------ collision for the Blender plaza, shrine and props
local function plazaCollision()
	-- floor: strips over the island ellipse, top at the tiles (0.08 m)
	local rx, rz, n = 19.4, 14.4, 24
	for i = 0, n - 1 do
		local x0, x1 = -rx + 2 * rx * i / n, -rx + 2 * rx * (i + 1) / n
		local xm = math.max(math.abs(x0), math.abs(x1))
		local h = rz * math.sqrt(math.max(0, 1 - (xm / rx) ^ 2))
		if h > 0.5 then hidden(V(x1 - x0, 1, 2 * h), V((x0 + x1) / 2, -0.42, 0)) end
	end
	hidden(V(23, 1, 9), V(-6, -0.42, -16.5)) -- the shrine lobe behind the plaza
	-- rim wall ring (1.3 m), open where bridges leave
	local m = 64
	for i = 0, m - 1 do
		local a = (i + 0.5) / m * math.pi * 2
		local skip = a > 3.5 and a < 5.2 -- the shrine side has no wall
		for _, g in Map.RIM_GAPS do
			local d = math.abs(math.atan2(math.sin(a - g[1]), math.cos(a - g[1])))
			if d < g[2] then skip = true end
		end
		if skip then continue end
		local p0 = V(math.cos(i / m * math.pi * 2) * 17.7, 0, math.sin(i / m * math.pi * 2) * 12.85)
		local p1 = V(math.cos((i + 1) / m * math.pi * 2) * 17.7, 0, math.sin((i + 1) / m * math.pi * 2) * 12.85)
		local mid = (p0 + p1) / 2
		hidden(V(1, 1.3, (p1 - p0).Magnitude + 0.2), mid + V(0, 0.65, 0), CFrame.lookAt(p0, p1).Rotation)
	end
	-- shrine: stairs as a ramp, the platform, side walls, lantern plinths, gate pillars, portal face, columns
	local st = Instance.new("WedgePart")
	st.Size, st.Transparency, st.Anchored = V(8.4, 3.24, 5.3) * S, 1, true
	st.CFrame = CFrame.new(V(-6, 1.62, -9.5) * S) * CFrame.Angles(0, math.pi, 0)
	st.CanTouch = false
	st.Parent = K.root
	hidden(V(19, 3.2, 6.8), V(-6, 1.6, -15.5))
	for _, q in { -1, 1 } do
		hidden(V(1.1, 3.4, 6), V(-6 + q * 5, 1.7, -9.6))
		hidden(V(1.8, 1.6, 1.8), V(-6 + q * 5.4, 0.8, -6.4))
		hidden(V(1.7, 7, 2), V(-6 + q * 4.3, 6.7, -14))
		local c = K.cyl(1.7, 12, V(-6 + q * 8.2, 9, -14.5), "#ffffff", nil, nil, { t = 1, shadow = false }); solid(c)
	end
	hidden(V(7.6, 7.4, 0.8), V(-6, 6.9, -13.6)) -- the portal itself (opens Summon from the walk view in step 2)
	local col = K.cyl(1.7, 11.4, V(8.4, 5.7, -12.5), "#ffffff", nil, nil, { t = 1, shadow = false }); solid(col)
	local trunk = K.cyl(2.2, 6, V(-16.5, 3, -8.5), "#ffffff", nil, nil, { t = 1, shadow = false }); solid(trunk)
	hidden(V(0.12, 1.5, 8.6), V(0, 0.8, 1.5)) -- the practice court's net
end

-- the Storybook island (owner 2026-12-18): floor boxes + blockers made from the model itself (models/island2_preview.py raycasts a 25 cm
-- grid, flood-fills from the spawn, keeps 1.7 m head room, max 0.5 m steps). Blockers ring every walkable cell: props, the rim wall and
-- the island edge stop you; the rim wall's south opening is left free for the bridge.
local function storybookCollision()
	local D = require(Shared.IslandCollision)
	for _, b in D.floor do
		hidden(V(b[3] - b[1], 1, b[4] - b[2]), V((b[1] + b[3]) / 2, b[5] - 0.5, (b[2] + b[4]) / 2))
	end
	for _, b in D.block do
		local lo = -1.5
		hidden(V(b[3] - b[1], b[5] - lo, b[4] - b[2]), V((b[1] + b[3]) / 2, (b[5] + lo) / 2, (b[2] + b[4]) / 2))
	end
	-- the portal face is an open arch in the mesh: you walked through the purple swirl into the back of the shrine
	hidden(V(5.2, 8, 0.6), V(0, 7.4, -9.6))
end

-- ------------------------------------------------------------------ grey islands and bridges
local function island(q)
	local r = (q.rx + q.rz) / 2
	local top = q.top
	local slab = K.cyl(2 * r, 1.6, V(q.at.X, top - 0.8, q.at.Z), GREY, Enum.Material.Plastic); solid(slab)
	K.cyl(2 * r * 0.78, 3, V(q.at.X, top - 3.1, q.at.Z), GREY2, Enum.Material.Plastic)
	K.cyl(2 * r * 0.45, 3.5, V(q.at.X, top - 6.3, q.at.Z), GREY3, Enum.Material.Plastic)
	-- a low edge so nobody walks off by accident (gaps where bridges meet it are fine: falling puts you back on the plaza)
	if q.name and q.id ~= "spawn" then -- place name on a post facing the lift plaza (you start on the spawn: it needs none)
		local face = Map.BY_ID.lifts.at
		local at = V(q.at.X, top, q.at.Z) + (V(face.X, 0, face.Z) - V(q.at.X, 0, q.at.Z)).Unit * (r - 1.5)
		if q.id == "lifts" then at = V(q.at.X, top, q.at.Z - r + 1.2); face = V(0, 0, 0) end
		local post = K.box(V(0.3, 3.2, 0.3), at + V(0, 1.6, 0), GREY3, Enum.Material.Plastic)
		local board, g = K.sign(V(4.4, 1.3, 0.2), at + V(0, 3.4, 0), if q.id == "lifts" then V(0, 0, 100) else face, "#2a2440", q.name, "#ffe9b0")
		twoSided(board, g)
		solid(post); solid(board)
	end
end
local function bridge(b)
	local len = (b.b - b.a).Magnitude
	local cf = CFrame.lookAt(b.a, b.b).Rotation
	local mid = (b.a + b.b) / 2
	local deck = K.box(V(b.w, 0.4, len + 0.6), mid - V(0, 0.12, 0), GREY, Enum.Material.Plastic, cf)
	solid(deck)
	deck.CFrame = deck.CFrame -- top at the walking height
	for _, sx in { -1, 1 } do
		local off = cf:VectorToWorldSpace(V(sx * (b.w / 2 - 0.15), 0, 0))
		solid(K.box(V(0.25, 0.9, len), mid + off + V(0, 0.45, 0), GREY2, Enum.Material.Plastic, cf))
	end
end
-- what stands on each grey island, as simple shapes (they work in step 2)
local function props()
	local box = function(size, pos, c) return solid(K.box(size, pos, c or GREY2, Enum.Material.Plastic)) end
	local L = Map.BY_ID
	-- lift plaza fountain
	local f = L.lifts.at
	solid(K.cyl(5.5, 0.8, f + V(0, 0.4, 0), GREY2, Enum.Material.Plastic))
	K.cyl(4.6, 0.2, f + V(0, 0.85, 0), "#7cc8f0", Enum.Material.SmoothPlastic)
	solid(K.cyl(1, 2.6, f + V(0, 1.3, 0), GREY3, Enum.Material.Plastic))
	-- boss gate: a path of statues, easiest to hardest
	local b = L.boss.at
	for i = 0, 6 do box(V(1.4, 3.2 + i * 0.25, 1.4), b + V(-7 + i * 2.2, L.boss.top + 1.6 + i * 0.12, -5 + (i % 2) * 1.2)) end
	box(V(6, 6, 1.2), b + V(0, L.boss.top + 3, -8))
	-- simulation hall: a ring of pillars
	local s = L.sim.at
	for i = 0, 7 do
		local a = i / 8 * math.pi * 2
		box(V(1, 6, 1), s + V(math.cos(a) * 7.5, L.sim.top + 3, math.sin(a) * 7))
	end
	box(V(16, 0.6, 15), s + V(0, L.sim.top + 6.3, 0), GREY3)
	-- race stable: barn, fence, start line
	local rc = L.race.at
	box(V(8, 5, 6), rc + V(-3, 2.5, -3))
	for i = 0, 6 do box(V(0.25, 1.1, 0.25), rc + V(2 + i * 1.3, 0.55, 3)) end
	box(V(8, 0.25, 0.15), rc + V(5.9, 1, 3))
	box(V(0.4, 0.05, 6), rc + V(6, 0.03, -2), "#ffffff")
	-- event fair: tents and the prize wheel; Rally Pass stand
	local e = L.fair.at
	for i = 0, 2 do
		local w = Instance.new("WedgePart")
		w.Size, w.Color, w.Material, w.Anchored = V(3, 2.6, 2) * S, GREY2, Enum.Material.Plastic, true
		w.CFrame = CFrame.new((e + V(-6 + i * 4.5, 1.3, -4)) * S)
		w.Parent = K.root
	end
	solid(K.cyl(4, 0.4, e + V(5, 3, 3), GREY3, Enum.Material.Plastic, CFrame.Angles(math.pi / 2, 0, 0)))
	box(V(4, 1, 3), e + V(-4, 0.5, 4))
	-- locker room + shop: open building with a racket wall
	local lk = L.locker.at
	box(V(12, 4.5, 0.5), lk + V(0, 2.25, -5.5))
	box(V(0.5, 4.5, 6), lk + V(-6, 2.25, -2.5))
	box(V(12.5, 0.4, 6.5), lk + V(0, 4.7, -2.6), GREY3)
	-- training courts: two small courts and The Wall
	local t = L.train.at
	for _, dx in { -4.6, 4.6 } do K.box(V(7, 0.05, 11), t + V(dx, 0.03, 0), "#b07a60", Enum.Material.Plastic) end
	box(V(0.15, 1.5, 11), t + V(-4.6, 0.75, 0))
	box(V(5, 4, 1), t + V(4.6, 2, -6.5))
end

-- ------------------------------------------------------------------ Shuttle Lifts
local function liftSign(q, at, face)
	local board, g = K.sign(V(4.2, 2.6, 0.2), at, face, "#221c38", "", "#ffffff")
	solid(board)
	local function lbl(text, y, h, size, color)
		local t = Instance.new("TextLabel")
		t.BackgroundTransparency, t.Text, t.TextColor3, t.TextScaled = 1, text, color or Color3.new(1, 1, 1), true
		t.Position, t.Size, t.FontFace = UDim2.fromScale(0.05, y), UDim2.fromScale(0.9, h), Font.new("rbxasset://fonts/families/GothamSSm.json", Enum.FontWeight.Heavy)
		t.Parent = g
		return t
	end
	local title = lbl(q.label, 0.04, 0.24)
	local sub = lbl(if q.live then q.sub else "Opens in the next update", 0.28, 0.14, nil, Color3.fromRGB(255, 214, 120))
	local seats = Instance.new("Frame")
	seats.BackgroundTransparency, seats.Position, seats.Size = 1, UDim2.fromScale(0.05, 0.46), UDim2.fromScale(0.9, 0.28)
	local lay = Instance.new("UIListLayout")
	lay.FillDirection, lay.HorizontalAlignment, lay.Padding = Enum.FillDirection.Horizontal, Enum.HorizontalAlignment.Center, UDim.new(0.02, 0)
	lay.Parent = seats
	seats.Parent = g
	local count = lbl(if q.live then "Step on to play" else "", 0.76, 0.2, nil, Color3.fromRGB(150, 240, 170))
	local back = twoSided(board, g)
	return { title = title, sub = sub, seats = seats, count = count, back = back }
end
local function shuttle(at, live)
	local parts = {}
	local cork = K.blob(V(1.7, 1.5, 1.7), at + V(0, 0.95, 0), if live then "#fff4e0" else GREY, Enum.Material.SmoothPlastic)
	table.insert(parts, cork)
	local band = K.cyl(1.75, 0.25, at + V(0, 1.45, 0), if live then "#e84a5f" else GREY3, Enum.Material.SmoothPlastic)
	table.insert(parts, band)
	for i = 0, 11 do -- feather skirt: 12 vanes leaning out
		local a = i / 12 * math.pi * 2
		local base = at + V(math.cos(a) * 0.75, 1.6, math.sin(a) * 0.75)
		local tip = at + V(math.cos(a) * 1.9, 4.6, math.sin(a) * 1.9)
		local vane = K.beam(base, tip, 0.12, if live then "#ffffff" else GREY2, Enum.Material.SmoothPlastic)
		vane.Size = V(0.9 * S, 0.1 * S, vane.Size.Z)
		vane.CFrame = CFrame.lookAt((base + tip) / 2 * S, tip * S) * CFrame.Angles(0, 0, a + math.pi / 2)
		table.insert(parts, vane)
	end
	local rim = K.cyl(3.9, 0.2, at + V(0, 4.6, 0), if live then "#ffd23d" else GREY3, Enum.Material.SmoothPlastic)
	table.insert(parts, rim)
	return parts
end
local function lifts(islandOnly)
	local c = Map.BY_ID.lifts.at
	for _, q in Map.LIFTS do
		if islandOnly and not q.island then continue end -- the lift ring sits on the hidden lift plaza
		local at = Map.liftAt(q)
		if q.island then -- the Storybook PLAY pad: IslandGuide draws pad and sign; here only the live seats + countdown, over the pad
			local anchor = K.box(V(0.2, 0.2, 0.2), at + V(0, 3.1, 0), "#ffffff", nil, nil, { t = 1, shadow = false })
			local bb = Instance.new("BillboardGui")
			bb.Size, bb.LightInfluence, bb.MaxDistance, bb.Adornee = UDim2.fromScale(5 * S, 1.3 * S), 0, 120, anchor
			bb.Parent = anchor
			local seats = Instance.new("Frame")
			seats.BackgroundTransparency, seats.Size = 1, UDim2.fromScale(1, 0.45)
			local lay = Instance.new("UIListLayout")
			lay.FillDirection, lay.HorizontalAlignment, lay.Padding = Enum.FillDirection.Horizontal, Enum.HorizontalAlignment.Center, UDim.new(0.02, 0)
			lay.Parent = seats
			seats.Parent = bb
			local count = Instance.new("TextLabel")
			count.BackgroundTransparency, count.Position, count.Size, count.TextScaled = 1, UDim2.fromScale(0, 0.5), UDim2.fromScale(1, 0.5), true
			count.TextColor3, count.FontFace, count.Text = Color3.fromRGB(150, 240, 170), Font.new("rbxasset://fonts/families/GothamSSm.json", Enum.FontWeight.Heavy), ""
			local st = Instance.new("UIStroke"); st.Thickness, st.Color = 2.5, Color3.fromRGB(43, 32, 51); st.Parent = count
			count.Parent = bb
			M.lifts[q.id] = { shuttle = {}, gui = { seats = seats, count = count }, at = at, q = q, island = true }
			continue
		end
		local out = ((at - c) * V(1, 0, 1)).Unit
		-- pad: a small glowing court
		local pad = K.cyl(2 * Map.LIFT_R, 0.18, at + V(0, 0.09, 0), if q.live then "#2f8f6a" else GREY3, Enum.Material.SmoothPlastic)
		solid(pad)
		local ring = K.cyl(2 * Map.LIFT_R + 0.3, 0.12, at + V(0, 0.06, 0), if q.live then "#7dffb8" else GREY2, if q.live then Enum.Material.Neon else Enum.Material.Plastic)
		ring.CastShadow = false
		-- the giant shuttle stands just outside the pad (you stand next to it, not inside it), its sign on top
		local sh = shuttle(at + out * (Map.LIFT_R + 1.6), q.live)
		local signAt = at + out * (Map.LIFT_R + 1.6) + V(0, 6.4, 0) -- the board rides on top of the shuttle, read from the fountain
		local gui = liftSign(q, signAt, V(c.X, signAt.Y, c.Z))
		M.lifts[q.id] = { pad = pad, ring = ring, shuttle = sh, gui = gui, at = at, q = q }
	end
end

-- ------------------------------------------------------------------ live sign state (from the server's "lift" events)
local thumbs = {}
local function face(id)
	if thumbs[id] then return thumbs[id] end
	local ok, url = pcall(Players.GetUserThumbnailAsync, Players, id, Enum.ThumbnailType.HeadShot, Enum.ThumbnailSize.Size48x48)
	thumbs[id] = if ok then url else ""
	return thumbs[id]
end
function M.setLift(msg)
	local L = M.lifts[msg.id]
	if not L or not L.gui.seats.Parent then return end
	for _, ch in L.gui.seats:GetChildren() do if ch:IsA("GuiObject") then ch:Destroy() end end
	-- island pad with nobody on it: no seat discs (an empty grey disc floated over the stairs like a stray ball, menu shot included)
	for i = 1, if L.island and #msg.names == 0 then 0 else msg.seats do
		local n = msg.names[i]
		local img = Instance.new("ImageLabel")
		img.Size, img.BackgroundColor3, img.BackgroundTransparency = UDim2.fromScale(0.2, 1), Color3.fromRGB(60, 52, 90), if n then 0 else 0.5
		local ar = Instance.new("UIAspectRatioConstraint"); ar.Parent = img
		local cr = Instance.new("UICorner"); cr.CornerRadius = UDim.new(0.5, 0); cr.Parent = img
		img.Parent = L.gui.seats
		if n then task.spawn(function() img.Image = face(n.id) end) end
	end
	local free = msg.seats - #msg.names
	L.gui.count.Text = if not L.q.live then "" elseif msg.left then `Starting in {msg.left}` .. (if free > 0 then ` · {free} free` else "") elseif #msg.names == 0 then (if L.island then "" else "Step on to play") else ""
	if L.ring then L.ring.Color = if msg.left then Color3.fromRGB(255, 214, 90) else Color3.fromRGB(125, 255, 184) end
	if L.gui.back then -- the back face shows the same: rebuild it from the front
		local f = L.gui.back.Parent
		L.gui.back:Destroy()
		L.gui.back = L.gui.seats.Parent:Clone() -- after the text changed
		L.gui.back.Face, L.gui.back.Parent = Enum.NormalId.Back, f
	end
end
-- the trip to the match: the feathers close and the shuttle shoots into the sky (client-side show)
function M.launch(id)
	local L = M.lifts[id]
	if not L then return end
	local TS = game:GetService("TweenService")
	if L.island then -- no shuttle on the island: a column of light shoots up from the pad
		local col = K.cyl(2 * (L.q.r or 1.8), 0.2, L.at + V(0, 0.1, 0), "#7dffb8", Enum.Material.Neon, nil, { shadow = false })
		TS:Create(col, TweenInfo.new(1.1, Enum.EasingStyle.Quad, Enum.EasingDirection.In), { Size = V(30 * S, col.Size.Y, col.Size.Z), Transparency = 1,
			CFrame = col.CFrame + V(0, 15 * S, 0) }):Play()
		task.delay(1.3, function() col:Destroy() end)
		return
	end
	for _, p in L.shuttle do
		TS:Create(p, TweenInfo.new(1.1, Enum.EasingStyle.Quad, Enum.EasingDirection.In), { CFrame = p.CFrame + V(0, 60 * S, 0) }):Play()
	end
end

function M.build(kit, style)
	K = kit
	M.lifts = {}
	if style == "storybook" then storybookCollision() else plazaCollision() end
	if Map.OUTER or style ~= "storybook" then
		for _, q in Map.ISLANDS do if q.grey then island(q) end end
		for _, b in Map.BRIDGES do bridge(b) end
		props() -- blockout props of the grey islands
	end
	lifts(style == "storybook" and not Map.OUTER)
end
return M
