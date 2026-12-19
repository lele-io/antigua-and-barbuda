--!nonstrict
-- Building blocks for the maps: parts in metres, painted skies, clouds, lit towers, signs, particles. Nothing here is an uploaded asset.
local C = require(game:GetService("ReplicatedStorage").Shared.Config)
local S = C.STUDS
local M = { root = nil, rng = Random.new(7) }
local MAT, V, rad = Enum.Material, Vector3.new, math.rad
M.MAT = MAT

local function rgb(c) return if type(c) == "string" then Color3.fromHex(c) else c end
M.rgb = rgb
function M.begin(root, seed) M.root, M.rng = root, Random.new(seed or 7) end
function M.r(a, b) return a + (b - a) * M.rng:NextNumber() end
local r = M.r
function M.pick(t) return t[M.rng:NextInteger(1, #t)] end
function M.shade(c, k) c = rgb(c); return if k < 0 then c:Lerp(Color3.new(), -k) else c:Lerp(Color3.new(1, 1, 1), k) end

-- Box: size and position in metres; rot = CFrame of the rotation; o = { t = transparency, shadow = false, refl, shape }
function M.box(size, pos, color, mat, rot, o)
	local p = Instance.new("Part")
	p.Size, p.CFrame, p.Color, p.Material = size * S, CFrame.new(pos * S) * (rot or CFrame.identity), rgb(color), mat or MAT.SmoothPlastic
	p.Anchored, p.CanCollide, p.CanTouch, p.CanQuery = true, false, false, false
	p.TopSurface, p.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
	if p.Material == MAT.Neon then p.CastShadow = false end
	if o then
		if o.t then p.Transparency = o.t end
		if o.shadow == false then p.CastShadow = false end
		if o.refl then p.Reflectance = o.refl end
		if o.shape then p.Shape = o.shape end
	end
	p.Parent = M.root
	return p
end
local box = M.box
function M.cyl(d, h, pos, color, mat, rot, o) -- upright cylinder
	local p = box(V(h, d, d), pos, color, mat, (rot or CFrame.identity) * CFrame.Angles(0, 0, rad(90)), o)
	p.Shape = Enum.PartType.Cylinder
	return p
end
function M.blob(size, pos, color, mat, rot, o) -- ellipsoid
	local p = box(size, pos, color, mat, rot, o)
	local m = Instance.new("SpecialMesh")
	m.MeshType = Enum.MeshType.Sphere
	m.Parent = p
	return p
end
function M.wedge(size, pos, color, mat, rot)
	local w = Instance.new("WedgePart")
	w.Size, w.CFrame, w.Color, w.Material = size * S, CFrame.new(pos * S) * (rot or CFrame.identity), rgb(color), mat or MAT.SmoothPlastic
	w.Anchored, w.CanCollide, w.CanTouch, w.CanQuery = true, false, false, false
	w.Parent = M.root
	return w
end
function M.peak(pos, w, h, color, mat, turn, down) -- pyramid standing on pos (or hanging from it)
	for i = 0, 3 do
		local rot = CFrame.Angles(0, (turn or 0) + i * math.pi / 2, 0)
		local p = Instance.new("CornerWedgePart")
		local at = pos + rot * V(-w / 4, if down then -h / 2 else h / 2, w / 4)
		p.Size, p.Color, p.Material = V(w / 2, h, w / 2) * S, M.shade(color, (i % 2) * 0.12 - 0.06), mat or MAT.SmoothPlastic
		p.CFrame = CFrame.new(at * S) * rot
		if down then p.CFrame = CFrame.new((pos + rot * V(-w / 4, -h / 2, -w / 4)) * S) * rot * CFrame.Angles(math.pi, 0, 0) end
		p.Anchored, p.CanCollide, p.CanTouch, p.CanQuery, p.CastShadow = true, false, false, false, false
		p.Parent = M.root
	end
end
function M.yaw(a) return CFrame.Angles(0, a, 0) end
function M.toward(pos, target) -- rotation that points the front (-Z) of a part at a target on the same height
	return CFrame.lookAt(V(pos.X, 0, pos.Z), V(target.X, 0, target.Z)).Rotation
end
function M.beam(a, b, d, color, mat, o) -- square bar between two points
	return box(V(d, d, (b - a).Magnitude), (a + b) / 2, color, mat, CFrame.lookAt(a, b).Rotation, o)
end
function M.light(part, color, range, brightness, class)
	local l = Instance.new(class or "PointLight")
	l.Color, l.Range, l.Brightness = rgb(color), math.min(range * S, 119), brightness
	l.Parent = part
	return l
end

-- A panel with its own unlit picture on one face
function M.gui(part, face, w, h)
	local g = Instance.new("SurfaceGui")
	g.Face, g.SizingMode, g.CanvasSize, g.LightInfluence = face or Enum.NormalId.Front, Enum.SurfaceGuiSizingMode.FixedSize, Vector2.new(w, h), 0
	g.ClipsDescendants, g.MaxDistance = true, 5000 -- the sky panels are up to 600 studs away
	g.Parent = part
	return g
end
function M.frame(parent, x, y, w, h, color, round, rot) -- fractions of the panel
	local f = Instance.new("Frame")
	f.Position, f.Size, f.BackgroundColor3, f.BorderSizePixel, f.Rotation = UDim2.fromScale(x, y), UDim2.fromScale(w, h), rgb(color), 0, rot or 0
	if round then local c = Instance.new("UICorner"); c.CornerRadius = UDim.new(round, 0); c.Parent = f end
	f.Parent = parent
	return f
end
function M.text(parent, s, color, x, y, w, h, font)
	local t = Instance.new("TextLabel")
	t.Position, t.Size, t.BackgroundTransparency, t.Text, t.TextColor3, t.TextScaled = UDim2.fromScale(x or 0.05, y or 0.1), UDim2.fromScale(w or 0.9, h or 0.8), 1, s, rgb(color), true
	t.Font = font or Enum.Font.GothamBlack
	t.Parent = parent
	return t
end
-- Lit sign: text on a glowing board, front face towards `target`
function M.sign(size, pos, target, back, text, color, vertical)
	local p = box(size, pos, M.shade(back, -0.3), MAT.Metal, M.toward(pos, target))
	local g = M.gui(p, Enum.NormalId.Front, math.clamp(size.X * 40, 40, 600), math.clamp(size.Y * 40, 40, 600))
	M.frame(g, 0, 0, 1, 1, back)
	if vertical then
		local n = utf8.len(text)
		local i = 0
		for _, c in utf8.codes(text) do M.text(g, utf8.char(c), color, 0.1, 0.04 + i * 0.92 / n, 0.8, 0.9 / n); i += 1 end
	elseif text ~= "" then M.text(g, text, color) end
	return p, g
end

local function seq(stops)
	local k = {}
	for _, q in stops do table.insert(k, ColorSequenceKeypoint.new(q[1], rgb(q[2]))) end
	return ColorSequence.new(k)
end
local function sample(stops, t)
	for i = 2, #stops do
		if t <= stops[i][1] then
			local a, b = stops[i - 1], stops[i]
			return rgb(a[2]):Lerp(rgb(b[2]), (t - a[1]) / math.max(1e-6, b[1] - a[1]))
		end
	end
	return rgb(stops[#stops][2])
end
-- Painted sky: 48 tall panels and a lid. q.stops = {height 0..1 (horizon to top), colour}; q.warm = the stops on the sun's side;
-- q.below = colour under the horizon; q.az = direction of the sun in radians (0 = +X); q.sun = { elevation in degrees, size in m, colour }; q.stars = count
local R, TOP, LOW = 150, 120, 60
function M.dir(az, el) return V(math.cos(az) * math.cos(el), math.sin(el), math.sin(az) * math.cos(el)) end
function M.sky(q)
	local n, H = 48, TOP + LOW
	for i = 0, n - 1 do
		local a = i / n * math.pi * 2
		local pos = V(math.cos(a) * R, (TOP - LOW) / 2, math.sin(a) * R)
		local p = box(V(2 * R * math.tan(math.pi / n) + 0.5, H, 1), pos, q.below, MAT.SmoothPlastic, M.toward(pos, V(0, 0, 0)), { shadow = false })
		local near = if q.warm then math.max(0, math.cos(a - q.az)) ^ 1.6 else 0
		local stops, top = {}, TOP / H
		for k = 0, 8 do -- top of the panel first
			local h = 1 - k / 8
			local c = sample(q.stops, h)
			if q.warm then c = c:Lerp(sample(q.warm, h), near) end
			table.insert(stops, { k / 8 * top, c })
		end
		table.insert(stops, { math.min(top + 0.02, 0.99), rgb(q.below) })
		table.insert(stops, { 1, rgb(q.below) })
		local g = M.gui(p, Enum.NormalId.Front, 64, 512)
		local f = M.frame(g, 0, 0, 1, 1, "#ffffff")
		local grad = Instance.new("UIGradient")
		grad.Color, grad.Rotation = seq(stops), 90
		grad.Parent = f
		for _ = 1, math.floor((q.stars or 0) / n) do
			local s = M.frame(g, r(0, 1), r(0, top * 0.95), 0.024, 0.003, "#ffffff", 0.5)
			s.BackgroundTransparency = r(0, 0.6)
		end
	end
	local lid = box(V(R * 2.1, 1, R * 2.1), V(0, TOP, 0), q.stops[#q.stops][2], MAT.SmoothPlastic, nil, { shadow = false })
	M.frame(M.gui(lid, Enum.NormalId.Bottom, 64, 64), 0, 0, 1, 1, q.stops[#q.stops][2])
	local base = box(V(R * 2.1, 1, R * 2.1), V(0, -LOW, 0), q.below, MAT.SmoothPlastic, nil, { shadow = false })
	M.frame(M.gui(base, Enum.NormalId.Top, 64, 64), 0, 0, 1, 1, q.below)
	if q.sun then
		M.disc(q.az, rad(q.sun[1]), q.sun[2] * 1.9, q.sun[3], 0.75, 134)
		M.disc(q.az, rad(q.sun[1]), q.sun[2] * 1.35, q.sun[3], 0.5, 133)
		M.disc(q.az, rad(q.sun[1]), q.sun[2], M.shade(q.sun[3], 0.5), 0, 132)
	end
end
-- Flat round picture in the sky (sun, moon, planets). Returns the panel's gui.
function M.disc(az, el, size, color, t, dist)
	local d = M.dir(az, el) * (dist or 140)
	local p = box(V(size, size, 0.2), d, color, MAT.SmoothPlastic, CFrame.lookAt(d, V(0, 0, 0)).Rotation, { shadow = false, t = 1 })
	local g = M.gui(p, Enum.NormalId.Front, 256, 256)
	local f = M.frame(g, 0, 0, 1, 1, color, 0.5)
	f.BackgroundTransparency = t or 0
	return g, f
end
-- A cloud: a few overlapping ellipsoids
function M.cloud(pos, size, color, lumps, t)
	for _ = 1, lumps or 4 do
		local k = r(0.45, 1)
		M.blob(V(size * k, size * k * r(0.35, 0.55), size * k * r(0.6, 1)), pos + V(r(-0.5, 0.5) * size, r(-0.1, 0.14) * size, r(-0.5, 0.5) * size), M.shade(color, r(-0.06, 0.12)), MAT.SmoothPlastic, M.yaw(r(0, 6)), { shadow = false, t = t })
	end
end
function M.clouds(n, r1, r2, y1, y2, size, colors, lumps)
	for i = 1, n do
		local a, d = i / n * math.pi * 2 + r(-0.2, 0.2), r(r1, r2)
		M.cloud(V(math.cos(a) * d, r(y1, y2), math.sin(a) * d), size * r(0.6, 1.4), M.pick(colors), lumps)
	end
end

-- Building with rows of lit windows on the side that faces the court
function M.tower(x, z, w, h, base, color, lit, o)
	o = o or {}
	local pos, rot = V(x, base + h / 2, z), M.toward(V(x, 0, z), o.target or V(0, 0, 0))
	if o.yaw then rot = M.yaw(o.yaw) end
	local p = box(V(w, h, w * (o.deep or 0.9)), pos, color, o.mat or MAT.SmoothPlastic, rot, { shadow = o.shadow or false })
	if o.roof ~= false then box(V(w * 0.5, 1.6, w * 0.4), pos + V(0, h / 2 + 0.8, 0), M.shade(color, -0.2), MAT.SmoothPlastic, rot, { shadow = false }) end
	local rows = math.clamp(math.floor(h / (o.floor or 3.2)), 2, o.rows or 14)
	for _, face in o.faces or { Enum.NormalId.Front } do
		local g = M.gui(p, face, 128, math.clamp(math.floor(128 * h / w), 64, 512))
		for i = 0, rows - 1 do
			if r(0, 1) < (o.full or 0.82) then
				local f = M.frame(g, 0.06, (i + 0.25) / rows, 0.88, 0.5 / rows, M.pick(lit))
				local keys, on = {}, false
				local cells = 5
				for c = 0, cells - 1 do
					local v = if r(0, 1) < (o.fill or 0.6) then 0 else 1
					table.insert(keys, NumberSequenceKeypoint.new(c / cells, v))
					table.insert(keys, NumberSequenceKeypoint.new((c + 0.78) / cells, v))
					table.insert(keys, NumberSequenceKeypoint.new((c + 0.79) / cells, 1))
					if c < cells - 1 then table.insert(keys, NumberSequenceKeypoint.new((c + 0.99) / cells, 1)) end
					on = on or v == 0
				end
				keys[#keys] = NumberSequenceKeypoint.new(1, 1)
				local grad = Instance.new("UIGradient")
				grad.Transparency = NumberSequence.new(keys)
				grad.Parent = f
				if not on then f:Destroy() end
			end
		end
	end
	return p, rot
end

-- Particles with the engine's own textures
local TEX = { fire = "rbxasset://textures/particles/fire_main.dds", smoke = "rbxasset://textures/particles/smoke_main.dds", spark = "rbxasset://textures/particles/sparkles_main.dds" }
function M.particles(size, pos, q)
	local p = box(size, pos, "#ffffff", MAT.SmoothPlastic, nil, { t = 1, shadow = false })
	local e = Instance.new("ParticleEmitter")
	e.Texture, e.Rate, e.Lifetime, e.Speed = TEX[q.tex or "spark"], q.rate or 10, NumberRange.new(q.life or 4, (q.life or 4) * 1.6), NumberRange.new((q.speed or 1) * S * 0.6, (q.speed or 1) * S)
	e.Color = ColorSequence.new(rgb(q.color), rgb(q.color2 or q.color))
	e.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, (q.size or 0.3) * S), NumberSequenceKeypoint.new(1, (q.size2 or q.size or 0.3) * S) })
	e.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.15, q.t or 0), NumberSequenceKeypoint.new(0.8, q.t or 0), NumberSequenceKeypoint.new(1, 1) })
	e.EmissionDirection, e.SpreadAngle = q.dir or Enum.NormalId.Top, Vector2.new(q.spread or 25, q.spread or 25)
	e.Acceleration = (q.acc or Vector3.zero) * S
	e.LightEmission, e.LightInfluence, e.Rotation, e.RotSpeed = q.glow or 0, if (q.glow or 0) > 0 then 0 else 1, NumberRange.new(0, 360), NumberRange.new(-40, 40)
	e.Parent = p
	return p, e
end
function M.fire(pos, size)
	M.particles(V(size, 0.2, size), pos, { tex = "fire", rate = 14, life = 0.9, speed = size * 1.6, size = size * 0.9, size2 = size * 0.2, color = "#ffb040", color2 = "#ff3010", glow = 0.8, spread = 12 })
end
function M.waterfall(x, z, w, top, h, rot)
	for i = 0, 2 do box(V(w * (1 - i * 0.28), h, 0.25), V(x, top - h / 2, z) + (rot or CFrame.identity) * V(0, 0, -0.14 * i), M.pick({ "#cfeaff", "#e8f6ff", "#b4dcfa" }), MAT.SmoothPlastic, rot, { t = 0.15 + i * 0.1, shadow = false }) end
	M.particles(V(w, 0.4, 1), V(x, top - h + 0.5, z), { tex = "smoke", rate = 10, life = 1.4, speed = 1.5, size = w * 0.3, size2 = w * 0.6, color = "#f4fbff", t = 0.6, spread = 60 })
end
function M.palm(x, z, y, h)
	local top = V(x + r(-0.6, 0.6), y + h, z + r(-0.6, 0.6))
	M.beam(V(x, y, z), top, 0.45, "#6a4c34", MAT.Wood)
	for i = 0, 7 do
		local a = i / 8 * math.pi * 2 + r(-0.2, 0.2)
		local d = V(math.cos(a), 0, math.sin(a))
		M.beam(top, top + d * 1.8 + V(0, 0.5, 0), 0.34, "#3f7038", MAT.Grass)
		M.beam(top + d * 1.8 + V(0, 0.5, 0), top + d * 3.2 + V(0, -0.7, 0), 0.26, "#4a8040", MAT.Grass)
	end
end
function M.tree(x, z, y, h, leaf, wood)
	M.cyl(h * 0.09, h * 0.6, V(x, y + h * 0.3, z), wood or "#5a4030", MAT.Wood)
	for _ = 1, 4 do M.blob(V(h * 0.5, h * 0.42, h * 0.5) * r(0.7, 1.1), V(x + r(-0.16, 0.16) * h, y + h * r(0.6, 0.9), z + r(-0.16, 0.16) * h), M.shade(leaf, r(-0.15, 0.1)), MAT.Grass) end
end
function M.rock(pos, size, color, mat)
	return box(V(size * r(0.7, 1.2), size * r(0.6, 1.1), size * r(0.7, 1.2)), pos, M.shade(color, r(-0.15, 0.1)), mat or MAT.Slate, CFrame.Angles(r(-0.5, 0.5), r(0, 6), r(-0.5, 0.5)))
end
-- Fluted column with a base and capital; broken = shorter, no capital
function M.column(x, z, y, h, d, color, o)
	o = o or {}
	box(V(d * 1.7, d * 0.55, d * 1.7), V(x, y + d * 0.28, z), color)
	M.cyl(d, h, V(x, y + d * 0.5 + h / 2, z), color)
	for i = 0, 7 do
		local a = i / 8 * math.pi * 2
		box(V(0.1, h, 0.1), V(x + math.cos(a) * d * 0.5, y + d * 0.5 + h / 2, z + math.sin(a) * d * 0.5), M.shade(color, -0.12), nil, M.yaw(-a))
	end
	if not o.broken then
		M.cyl(d * 1.25, d * 0.25, V(x, y + d * 0.5 + h, z), M.shade(color, 0.1))
		box(V(d * 1.6, d * 0.4, d * 1.6), V(x, y + d * 0.8 + h, z), color)
	end
	if o.ivy then
		for _ = 1, o.ivy do
			local a, yy = r(0, 6.28), r(0.2, 1)
			M.blob(V(0.5, r(0.5, 1.3), 0.5), V(x + math.cos(a) * d * 0.55, y + d * 0.5 + h * yy, z + math.sin(a) * d * 0.55), M.pick({ "#6f8f3a", "#86a544", "#587a34" }), MAT.Grass)
		end
	end
end
return M
