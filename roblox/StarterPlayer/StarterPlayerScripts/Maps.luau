--!nonstrict
-- Every map: its light, its painted sky, and a function that builds the scenery around the court. Metres; the net stands at x = 0 and
-- the usual view looks along +X, so the main set piece of each map stands at +X. Keep x beyond 33 or z beyond 16 clear of the camera.
local K = require(script.Parent.MapKit)
local Mesh = require(script.Parent.LobbyMesh)
local LobbyWorld = require(script.Parent.LobbyWorld)
local IslandGuide = require(script.Parent.IslandGuide)
local STUDS = require(game:GetService("ReplicatedStorage").Shared.Config).STUDS
local MAT, V, rad, pi = K.MAT, Vector3.new, math.rad, math.pi
local box, cyl, blob, wedge, yaw, r, pick, shade = K.box, K.cyl, K.blob, K.wedge, K.yaw, K.r, K.pick, K.shade
local ZERO = Vector3.zero
local CITY = { "#ffe08a", "#ffd25a", "#7ff0ff", "#4fc8ff", "#ffffff" }
local M = {}

-- ------------------------------------------------------------------ floating ruins (default court and lobby)
local STONE, MOSS = "#c9bba6", { "#86a03c", "#9ab548", "#6d8a34" }
local function slabs(x1, x2, z1, z2, color, gap, skip)
	local x = x1
	while x < x2 - 0.2 do
		local w = math.min(r(2.2, 3.6), x2 - x)
		if x2 - x - w < 1 then w = x2 - x end
		local z = z1 + r(-1, 0)
		while z < z2 do
			local d = r(2.4, 4.6)
			local a, b = math.max(z, z1), math.min(z + d, z2)
			if b - a > 0.3 and not (skip and skip(x + w / 2, (a + b) / 2)) then box(V(w - 0.1, 0.3, b - a - 0.1), V(x + w / 2, -0.19 + r(-0.02, 0), (a + b) / 2), shade(color, r(-0.12, 0.1)), MAT.SmoothPlastic) end
			z += d
		end
		x += w
	end
	if gap then box(V(x2 - x1, 1, z2 - z1), V((x1 + x2) / 2, -0.78, (z1 + z2) / 2), gap, MAT.Grass) end
end
local ISLANDS = { "IslandArch", "IslandSpire", "IslandPebble", "IslandTerrace" }
local SIZE = { IslandArch = 16, IslandSpire = 18, IslandPebble = 9, IslandTerrace = 17 } -- widths in metres (Blender models)
-- A floating island made in Blender (models/lobby_islands.py), turned so its waterfall side faces the usual view (+Z), plus
-- floating rubble around it. kind: one of ISLANDS, or a number to pick one.
local function island(x, y, z, s, kind, turn)
	local name = if type(kind) == "string" then kind else ISLANDS[(math.floor(math.abs(x + z)) % #ISLANDS) + 1]
	local k = s / SIZE[name]
	Mesh.place(name, CFrame.new(x, y, z) * CFrame.Angles(0, turn or K.r(-0.4, 0.4), 0), k, K.root)
	for i = 1, 3 do
		local a = K.r(0, pi * 2)
		local at = V(x + math.cos(a) * s * K.r(0.65, 0.9), y - s * K.r(0.15, 0.6), z + math.sin(a) * s * K.r(0.5, 0.8))
		Mesh.place("Rubble" .. i, CFrame.new(at) * CFrame.Angles(0, K.r(0, 6), 0), k * K.r(0.8, 1.5), K.root)
	end
end
local function cloudSea(colors, y)
	for i = 1, 70 do
		local a, d = i / 70 * pi * 8 + r(-0.2, 0.2), 38 + (i / 70) ^ 0.8 * 95
		Mesh.place("Cloud" .. (i % 3 + 1), CFrame.new(math.cos(a) * d, (y or -15) + r(-3, 3) - d * 0.02, math.sin(a) * d) * yaw(r(0, 6)), r(16, 30) / 5.5, K.root)
	end
end
local function skyClouds(n, r1, r2, y1, y2, size) -- puffy clouds around the horizon (Blender models)
	for i = 1, n do
		local a, d = i / n * pi * 2 + r(-0.2, 0.2), r(r1, r2)
		Mesh.place("Cloud" .. (i % 3 + 1), CFrame.new(math.cos(a) * d, r(y1, y2), math.sin(a) * d) * yaw(r(0, 6)), size * r(0.6, 1.4) / 4, K.root)
	end
end
local function mountain(az, dist, h) -- a cluster of stepped rock spires far out in the cloud sea
	local c = K.dir(az, 0) * dist
	for i = 1, 4 do
		local k = if i == 1 then 1.15 else K.r(0.5, 0.85)
		local at = c + V(K.r(-0.3, 0.3) * h, -10, if i == 1 then 0 else K.r(-0.9, 0.9) * h)
		Mesh.place("Spire" .. ((i - 1) % 3 + 1), CFrame.new(at) * CFrame.Angles(0, K.r(0, 6), 0), V(h * k * 0.5, h * k * 0.55, h * k * 0.5), K.root)
	end
end
local DAWN = { -- warm sun on one side, blue on the other
	stops = { { 0, "#e9b8d8" }, { 0.12, "#c9a6e8" }, { 0.35, "#86a0f4" }, { 1, "#3f78e6" } },
	warm = { { 0, "#ffd08a" }, { 0.12, "#ffb27a" }, { 0.35, "#f4a0b4" }, { 1, "#6f8cf0" } },
	below = "#e6b4d0", az = -0.75, sun = { 9, 15, "#ffd877" },
}
local PUFFS = { "#ffd9c4", "#f6c3d6", "#e8c0ea", "#ffe6cc" }
M.court = { clock = 17.1, bright = 2.5, ambient = "#6a5a78", out = "#8a7896", top = "#4a2c14", a = "#4f9a5e", b = "#4f9a5e", post = "#c8913c", postCap = true, line = "#fbf8ea", haze = 0.03, air = "#f0c0c8", sky = DAWN,
	build = function()
		slabs(-22.6, 22.6, -15.6, 15.6, "#b9a4ad", "#8a9a4a", function(x, z) return math.abs(x) < 8.2 and math.abs(z) < 4 end)
		for i = 0, 6 do blob(V(46 - i * 6, 7, 33 - i * 4.4), V(0, -4.5 - i * 3, 0), shade("#8d8296", -i * 0.05), MAT.Slate) end
		-- parapet: low wall with blocks and gold carvings
		for _, q in { -1, 1 } do
			for x = -21, 21, 4.2 do
				local h = r(0.9, 1.5)
				box(V(1.6, h, 1.5), V(x, h / 2, q * 15.9), shade(STONE, r(-0.1, 0.08)))
				box(V(1.8, 0.25, 1.7), V(x, h, q * 15.9), shade(STONE, 0.15))
				box(V(0.9, 0.12, 0.06), V(x, h * 0.5, q * 15.12), "#d9a048", nil, CFrame.Angles(0, 0, rad(45)))
				if x < 20 then box(V(2.8, r(0.4, 0.8), 0.8), V(x + 2.1, 0.25, q * 16), shade(STONE, r(-0.15, 0))) end
				if r(0, 1) < 0.5 then blob(V(1.3, 0.35, 1.2), V(x, h + 0.1, q * 15.9), pick(MOSS), MAT.Grass) end
			end
			for z = -14, 14, 4 do
				local h = r(0.8, 1.2)
				box(V(1.4, h, 1.5), V(q * 22.9, h / 2, z), shade(STONE, r(-0.1, 0.08)))
				box(V(1.6, 0.22, 1.7), V(q * 22.9, h, z), shade(STONE, 0.15))
				if z < 13 then box(V(0.7, r(0.3, 0.6), 2.6), V(q * 23, 0.2, z + 2), shade(STONE, r(-0.15, 0))) end
			end
		end
		-- vine-covered arches and columns at the corners
		for _, q in { -1, 1 } do
			for _, e in { -1, 1 } do
				local x = e * 21.2
				if e == 1 then
					K.column(x - 5, q * 17, 0, 9, 1.5, STONE, { ivy = 12 })
					K.column(x, q * 17, 0, 8, 1.3, STONE, { ivy = 7 })
					K.column(x + 1, q * 11.5, 0, 6.4, 1.1, STONE, { ivy = 3 })
					K.column(x + 1.4, q * 7.6, 0, 2.8, 1.1, STONE, { broken = true })
					for i = 0, 8 do
						local a = i / 8 * pi
						box(V(0.95, 1.25, 1.5), V(x - 2.5 + math.cos(a) * 2.5, 9.2 + math.sin(a) * 2.3, q * 17), shade(STONE, r(-0.08, 0.1)), nil, CFrame.Angles(0, 0, a - pi / 2))
						blob(V(0.8, r(0.6, 1.8), 0.9), V(x - 2.5 + math.cos(a) * 2.6, 9 + math.sin(a) * 2.5, q * (17 - 0.6)), pick(MOSS), MAT.Grass)
					end
				else
					cyl(1.5, 5.5, V(x + 2, 0.8, q * 12.4), STONE, nil, CFrame.Angles(rad(90), rad(35 * q), 0))
					cyl(1.8, 0.6, V(x + 3.8, 0.9, q * 12.4 + 2.2), "#d9a860", nil, CFrame.Angles(rad(90), rad(35 * q), 0))
				end
				for _ = 1, 6 do
					local s = r(0.4, 1.7)
					local at = V(x + r(-2, 1), s * 0.3, q * r(11, 14.6))
					K.rock(at, s, STONE, MAT.SmoothPlastic)
					if s > 1 then blob(V(s, 0.3, s), at + V(0, s * 0.45, 0), pick(MOSS), MAT.Grass) end
				end
			end
		end
		for _ = 1, 46 do
			local x, z = r(-22, 22), r(-15, 15)
			if math.abs(x) > 10.4 or math.abs(z) > 6.6 then blob(V(r(0.3, 1.1), 0.14, r(0.3, 0.9)), V(x, -0.03, z), pick(MOSS), MAT.Grass, nil, { shadow = false }) end
		end
		island(88, 12, 26, 19, true); island(104, 7, -2, 9, true); island(82, 13, 64, 16, true); island(-90, 10, -40, 18, true); island(-70, 8, 74, 14, true); island(10, 11, 100, 17, true); island(0, 9, -96, 15, true)
		for _, q in { { -0.28, 120, 26 }, { 0.42, 124, 22 }, { 2.4, 120, 24 }, { 3.6, 124, 28 }, { 1.4, 126, 22 }, { -1.7, 122, 24 } } do mountain(q[1], q[2], q[3], "#9a8fc4") end
		cloudSea(PUFFS)
		skyClouds(16, 115, 135, 34, 66, 15)
		K.particles(V(50, 1, 36), V(0, 7, 0), { tex = "spark", rate = 6, life = 7, speed = 0.4, size = 0.12, color = "#fff0c0", glow = 0.6, spread = 180 })
	end }

local function cherry(x, z, y, s)
	local pts = { V(x, y, z), V(x + 0.6 * s, y + 2.4 * s, z + 0.5 * s), V(x - 0.3 * s, y + 4.6 * s, z + 0.2 * s), V(x + 0.8 * s, y + 7 * s, z - 0.6 * s) }
	for i = 2, #pts do K.beam(pts[i - 1], pts[i], (1.5 - i * 0.22) * s, "#5c3f38", MAT.Wood) end
	for i = 1, 9 do
		local a, h = i / 9 * pi * 2, r(5, 8)
		local tip = V(x + math.cos(a) * r(2.6, 5) * s, y + h * s, z + math.sin(a) * r(2.6, 5) * s)
		K.beam(pts[if i % 2 == 0 then 3 else 4], tip, 0.4 * s, "#5c3f38", MAT.Wood)
		for _ = 1, 4 do blob(V(1, 0.75, 1) * s * r(1.6, 3), tip + V(r(-1.2, 1.2), r(-0.4, 1.2), r(-1.2, 1.2)) * s, pick({ "#ffb3d2", "#ff9cc4", "#ffc9de", "#f58bb8" }), MAT.Grass) end
	end
	for _ = 1, 8 do blob(V(1, 0.7, 1) * s * r(1.8, 3), V(x + r(-2, 2) * s, y + r(6.5, 9) * s, z + r(-2, 2) * s), pick({ "#ffb3d2", "#ffc9de", "#ff9cc4" }), MAT.Grass) end
	K.particles(V(9, 1, 9) * s, V(x, y + 6 * s, z), { tex = "spark", rate = 14, life = 8, speed = 0.8, size = 0.16, color = "#ffb0d4", dir = Enum.NormalId.Bottom, spread = 50, acc = V(0.25, -0.05, 0.1) })
end
local function crystal(pos, h)
	local w = h * 0.4
	K.peak(pos, w, h / 2, "#7cd4ff", MAT.Glass, 0.4); K.peak(pos, w, h / 2, "#5cc0f8", MAT.Glass, 0.4, true)
	K.light(blob(V(w * 0.6, h * 0.7, w * 0.6), pos, "#4fb4f0", MAT.Neon), "#6ad0ff", 14, 1.4)
end
-- Lobby hub: shrine with a portal on a floating island, a cherry tree and a practice court in the middle of the plaza (seen from the title screen)
-- golden hour with real shadows: low warm sun, dark ambient for contrast, light haze, sun rays (owner 2026-12-18: "washed out, no contrast")
-- sun from the right, 26 degrees up: the Blender bake (models/lobby_toon.py SUN) uses the same direction (0.854, 0.435, 0.284)
M.lobby = { clock = 7.8, lat = 40, bright = 3, exposure = -0.25, ambient = "#2e2440", out = "#5c5070", top = "#ffc488", bottom = "#3a2a50", noCourt = true,
	envD = 0.25, envS = 0.2, soft = 0.12, haze = 0.14, air = "#f0d0c4", atm = { offset = 0.12, decay = "#8c6aa8", glare = 0.5, haze = 0.8 }, rays = { 0.06, 0.55 },
	bloom = 0.3, bloomSize = 26, bloomAt = 1.9, contrast = 0.2, sat = 0.1, grade = "#fff4e8",
	-- golden hour over a cloud sea (mood of docs/refs/LOBBY_26): blue sky overhead, peach and gold toward the sun, a warm cream sea below
	sky = { stops = { { 0, "#f6dccb" }, { 0.07, "#cfc8e4" }, { 0.22, "#98b4e8" }, { 0.55, "#6890dc" }, { 1, "#4268c4" } },
		warm = { { 0, "#ffe6a8" }, { 0.07, "#ffc47c" }, { 0.2, "#f6a890" }, { 0.45, "#aeb0e0" }, { 1, "#4a6cc6" } }, below = "#dcc0d0", az = -0.3, sun = { 12, 15, "#ffd877" } },
	-- the 2e toon remake: NOT built since the owner picked the Storybook island (2026-12-18); kept until the owner OKs the swap
	buildToon = function()
		-- toon remake (docs/specs/lobby_toon.md): worn stone floor on the court grid, a real practice court, 4 wall variants
		Mesh.placeToon("PlazaFloor", CFrame.identity, 1, K.root)
		Mesh.placeToon("Court", CFrame.identity, 1, K.root)
		Mesh.placeToon("CourtNet", CFrame.identity, 1, K.root)
		Mesh.placeToon("MainIsland", CFrame.new(0, -0.36, 0), 1, K.root) -- grass lip, strata, underside, spikes, roots, waterfalls
		local WALLS = { "Wall1", "Wall2", "Wall1", "Wall3", "Wall2", "Wall1", "Wall4", "Wall2", "Wall3", "Wall1", "Wall2", "Wall4", "Wall1" } -- no two the same side by side
		for i = 0, 39 do
			local a = i / 40 * pi * 2
			local p = V(math.cos(a) * 17.7, 0, math.sin(a) * 12.85)
			local gap = false -- openings where the bridges leave (walk view, LobbyMap.RIM_GAPS)
			for _, g in { { pi / 2, 0.2 } } do if math.abs(math.atan2(math.sin(a - g[1]), math.cos(a - g[1]))) < g[2] then gap = true end end
			if not (a > 3.5 and a < 5.2) and not gap then
				Mesh.placeToon(WALLS[i % #WALLS + 1], CFrame.new(p) * K.toward(p, ZERO) * CFrame.Angles(0, pi, 0), V(1, r(0.72, 0.92), 1), K.root)
			end
		end
		-- shrine at the back (-Z): one Blender model (steps, masonry, gate, arch, columns, banners, lanterns, crystals); lights and the swirl stay here
		Mesh.placeToon("Shrine", CFrame.identity, 1, K.root)
		local function glowAt(pos, color, range, k) K.light(box(V(0.2, 0.2, 0.2), pos, color, nil, nil, { t = 1, shadow = false }), color, range, k) end
		for _, q in { -1, 1 } do
			glowAt(V(-6 + q * 5.4, 2.3, -6.4), "#ffc060", 4.5, 0.9) -- lantern pool stays on the stairs (12 m reached the court as a bright spot)
			glowAt(V(-6 + q * 4.3, 11.6, -14), "#6ad0ff", 8.4, 0.63)
		end
		glowAt(V(-6, 15.4, -13.6), "#6ad0ff", 12, 0.72)
		local pc = V(-6, 6.6, -13.6)
		Mesh.placeToon("PortalFx", CFrame.identity, 1, K.root) -- swirl discs and spiral arms (Blender glow mesh)
		K.light(box(V(0.2, 0.2, 0.2), pc + V(0, 0, 2), "#b060ff", nil, nil, { t = 1 }), "#b878ff", 12, 0.8) -- stronger washed the shrine and plaza out
		K.particles(V(5, 5, 0.4), pc + V(0, 0, 0.8), { rate = 14, life = 2.5, speed = 1, size = 0.2, color = "#e0a8ff", glow = 1, spread = 180 })
		Mesh.placeToon("CherryTree", CFrame.new(-16.5, 0.6, -8.5), 1, K.root)
		K.particles(V(12, 1, 12), V(-16.5, 8.7, -8.5), { tex = "spark", rate = 14, life = 8, speed = 0.8, size = 0.16, color = "#ffb0d4", dir = Enum.NormalId.Bottom, spread = 50, acc = V(0.25, -0.05, 0.1) })
		for i = 1, 12 do local s = r(0.5, 1.4); Mesh.placeToon("Boulder" .. (i % 3 + 1), CFrame.new(-16 + r(-2.5, 2.5), s * 0.35, -8 + r(-3, 3)) * CFrame.Angles(0, r(0, 6), 0), s, K.root) end
		for i = 1, 26 do Mesh.placeToon("Bush" .. (i % 2 + 1), CFrame.new(pick({ r(-17, -10), r(3, 13) }), 0, r(-12.5, -10)) * yaw(r(0, 6)), r(0.8, 1.9), K.root) end
		-- back islands at real scale (22-30 m wide, 60-100 m out), each with ruins, trees and a waterfall; rubble floats around them
		for _, q in { { "BackIslandA", -62, 3, -74, 0.45, 1 }, { "BackIslandB", 60, 1, -68, -0.5, 1 }, { "BackIslandC", 98, 9, -20, 1.9, 1 }, { "BackIslandA", -8, 16, -132, 2.6, 1.25 } } do
			Mesh.placeToon(q[1], CFrame.new(q[2], q[3], q[4]) * yaw(q[5]), q[6], K.root)
			for i = 1, 3 do
				local a = r(0, pi * 2)
				Mesh.placeToon("Rubble" .. i, CFrame.new(q[2] + math.cos(a) * r(16, 22), q[3] - r(3, 9), q[4] + math.sin(a) * r(12, 18)) * yaw(r(0, 6)), r(1.2, 2.2), K.root)
			end
		end
		for i = 1, 70 do -- sea of clouds (kept 50 m+ out: nearer ones filled the menu camera's corners)
			local a, d = i / 70 * pi * 8 + r(-0.2, 0.2), 50 + (i / 70) ^ 0.8 * 90
			Mesh.placeToon("Cloud" .. (i % 3 + 1), CFrame.new(math.cos(a) * d, -24 + r(-3, 3) - d * 0.02, math.sin(a) * d) * yaw(r(0, 6)), r(16, 30) / 5.5, K.root)
		end
		for i = 1, 50 do -- a deeper, denser layer: from above the sea reads as clouds, not as a flat haze colour
			local a, d = i / 50 * pi * 6 + r(-0.3, 0.3), 10 + (i / 50) ^ 0.7 * 140
			Mesh.placeToon("Cloud" .. (i % 3 + 1), CFrame.new(math.cos(a) * d, -46 + r(-4, 4), math.sin(a) * d) * yaw(r(0, 6)), r(30, 46) / 5.5, K.root)
		end
		for i = 1, 16 do -- puffy clouds around the horizon
			local a, d = i / 16 * pi * 2 + r(-0.2, 0.2), r(115, 135)
			Mesh.placeToon("Cloud" .. (i % 3 + 1), CFrame.new(math.cos(a) * d, r(30, 64), math.sin(a) * d) * yaw(r(0, 6)), 16 * r(0.6, 1.4) / 4, K.root)
		end
		LobbyWorld.build(K) -- walk view: the other islands, bridges, Shuttle Lifts and invisible collision (brief section 16)
	end }

-- Storybook island (owner 2026-12-18, models/export/island2, IMPORT.md there): replaces the toon remake's main island, plaza, wall,
-- shrine, court and tree. From the toon set only the clouds stay. Island origin = world origin; all models are in island axes (metres).
M.LOBBY_STYLE = "storybook" -- "toon" builds the old toon remake (kept, disabled, until the owner OKs the Storybook island)
M.STORYBOOK = { "I2Island", "I2Plaza", "I2Wall", "I2Shrine", "I2Tree", "I2Green", "I2Court", "I2Board", "I2Stalls", "I2Falls", "I2Spires", "I2Islets" }
M.guide = nil -- IslandGuide's stop() for the current lobby
local function storybook()
	for _, n in M.STORYBOOK do Mesh.placeToon(n, CFrame.identity, 1, K.root) end
	local function glowAt(pos, color, range, k) K.light(box(V(0.2, 0.2, 0.2), pos, color, nil, nil, { t = 1, shadow = false }), color, range, k) end
	for _, x in { -3.6, 3.6 } do glowAt(V(x, 1.9, -1.3), "#ffc060", 4.5, 0.9) end -- lanterns at the foot of the stairs
	for _, p in { V(4.7, 1.7, 9.1), V(5.6, 1.7, -3.1), V(11.2, 1.7, 9.6), V(12.3, 1.7, -2.6), V(-7.5, 1.5, 4.6), V(-4.1, 1.5, 2.1) } do
		glowAt(p, "#ffcf80", 4, 0.55) -- court lamps and the leaderboard's two lamps
	end
	glowAt(V(0, 15.4, -9.3), "#8ad8ff", 10, 0.6) -- the crystal crown over the gate
	local pc = V(0, 7.6, -9.55) -- portal centre (its face is at z -9.55, x +-2.5, y 3.5 .. 11.3)
	K.light(box(V(0.2, 0.2, 0.2), pc + V(0, 0, 1.6), "#b060ff", nil, nil, { t = 1 }), "#b878ff", 12, 0.8)
	K.particles(V(4.4, 6.5, 0.4), pc + V(0, 0, 0.5), { rate = 12, life = 2.5, speed = 0.8, size = 0.2, color = "#e0a8ff", glow = 1, spread = 180 })
	K.particles(V(9, 1, 9), V(-7.5, 10.5, -6), { tex = "spark", rate = 12, life = 8, speed = 0.8, size = 0.16, color = "#ffb0d4", dir = Enum.NormalId.Bottom, spread = 50, acc = V(0.25, -0.05, 0.1) })
	for i = 1, 70 do -- sea of clouds (the toon set's Cloud1-3)
		local a, d = i / 70 * pi * 8 + r(-0.2, 0.2), 50 + (i / 70) ^ 0.8 * 90
		Mesh.placeToon("Cloud" .. (i % 3 + 1), CFrame.new(math.cos(a) * d, -30 + r(-3, 3) - d * 0.02, math.sin(a) * d) * yaw(r(0, 6)), r(16, 30) / 5.5, K.root)
	end
	for i = 1, 50 do
		local a, d = i / 50 * pi * 6 + r(-0.3, 0.3), 10 + (i / 50) ^ 0.7 * 140
		Mesh.placeToon("Cloud" .. (i % 3 + 1), CFrame.new(math.cos(a) * d, -50 + r(-4, 4), math.sin(a) * d) * yaw(r(0, 6)), r(30, 46) / 5.5, K.root)
	end
	for i = 1, 16 do -- puffy clouds around the horizon, none behind the shrine (they hung dark over the menu shot)
		local a, d = i / 16 * pi * 2 + r(-0.2, 0.2), r(115, 135)
		if math.abs(math.atan2(math.sin(a - pi * 1.5), math.cos(a - pi * 1.5))) < 0.9 then continue end
		Mesh.placeToon("Cloud" .. (i % 3 + 1), CFrame.new(math.cos(a) * d, r(30, 64), math.sin(a) * d) * yaw(r(0, 6)), 16 * r(0.6, 1.4) / 4, K.root)
	end
	LobbyWorld.build(K, "storybook") -- walk view: collision, bridge, the other islands, lifts
	-- signs, pads, floor arrows, board text (they find the floor by raycast: the collision above is already there)
	if M.guide then M.guide() end
	M.guide = IslandGuide.build(K.root, CFrame.identity, STUDS)
end
M.lobby.build = function()
	if M.LOBBY_STYLE == "toon" then M.lobby.buildToon() else storybook() end
end

-- ------------------------------------------------------------------ Adam Smasher: rooftop over a neon city at night
M.cyber = { clock = 0, night = true, bright = 1.2, ambient = "#8c94c8", out = "#98a4dc", top = "#10183a", ground = "#343a60", refl = 0.12, a = "#31406e", b = "#1f5a6a", wall = "#2c3354", trim = "#27e0ff", haze = 0.05, air = "#18204a", lamp = "#dfeaff",
	sky = { stops = { { 0, "#4a6fc0" }, { 0.1, "#5a4fa8" }, { 0.3, "#2c2a6c" }, { 1, "#0a0d2a" } }, warm = { { 0, "#4ad0d8" }, { 0.12, "#a05cc0" }, { 0.32, "#3a2c78" }, { 1, "#0a0d2a" } }, below = "#0a1430", az = 0.35, stars = 500 },
	build = function()
		local moon = K.disc(0.36, rad(19), 30, "#e8eefc", 0, 140)
		for _ = 1, 9 do local s = r(0.08, 0.26); K.frame(moon, r(0.15, 0.7), r(0.2, 0.75), s, s, pick({ "#b4c4e8", "#c8d4f0", "#a0b8e0" }), 0.5).BackgroundTransparency = 0.35 end
		K.clouds(12, 118, 132, 22, 36, 15, { "#6a5cb8", "#b46cc0", "#4a8ab0", "#3a3c88" }, 4)
		-- the ring road far below
		for _, q in { { 9, "#ffd67a" }, { 14, "#46e6e0" }, { 19, "#46e6e0" }, { 24, "#ff5a4a" } } do
			for i = 0, 35 do local a = i / 36 * pi * 2; box(V(0.9, 0.4, 0.9), V(62 + math.cos(a) * q[1], -34, math.sin(a) * q[1]), q[2], MAT.Neon) end
		end
		box(V(290, 0.5, 290), V(0, -36, 0), "#0c1734", MAT.SmoothPlastic, nil, { refl = 0.2, shadow = false })
		for i = 1, 8 do local a = i / 8 * pi * 2; for d = 28, 78, 5 do for _, q in { -1, 1 } do box(V(0.8, 0.4, 0.8), V(62 + math.cos(a) * d - math.sin(a) * q * 2, -34, math.sin(a) * d + math.cos(a) * q * 2), if q < 0 then "#ffce6a" else "#4ad8e8", MAT.Neon) end end end
		for i = 1, 46 do
			local a = i / 46 * pi * 2 + r(-0.05, 0.05)
			local d = if i % 3 == 0 then r(50, 64) elseif i % 3 == 1 then r(70, 92) else r(98, 118)
			local w, h = r(11, 18), r(44, 78)
			if not (math.abs(a - pi * 2) < 0.16 or a < 0.16) or d > 95 then
				local warm = r(0, 1) < 0.4
				K.tower(math.cos(a) * d, math.sin(a) * d, w, h, -36, pick({ "#2a3468", "#243058", "#343c78" }), if warm then { "#ffd25a", "#ffe9a0", "#ffb040" } else { "#6ff0ff", "#3fa8f0", "#c8f4ff" }, { rows = 16, floor = 4 })
				if i % 2 == 0 then
					local c = pick({ "#ff3b7c", "#21e0f0", "#ffd23d", "#8a5cff", "#4dffb0" })
					local p = V(math.cos(a) * (d - w * 0.5 - 0.4), r(2, 12), math.sin(a) * (d - w * 0.5 - 0.4))
					if i % 4 == 0 then K.sign(V(2.6, 13, 0.4), p, ZERO, c, pick({ "RALLY", "NITE", "VOLT", "CHROME" }), "#0c1030", true) else K.sign(V(8, 3.6, 0.4), p, ZERO, c, pick({ "SMASH!", "NOVA CAFE", "PIXEL PAWN", "24H RAMEN", "SHUTTLE CO" }), "#0c1030") end
				end
				if h > 66 then K.box(V(0.3, 8, 0.3), V(math.cos(a) * d, h - 32, math.sin(a) * d), "#20264a"); blob(V(0.9, 0.9, 0.9), V(math.cos(a) * d, h - 28, math.sin(a) * d), "#ff3b3b", MAT.Neon) end
			end
		end
		-- sky bridge with billboards across the view, and a screen tower
		box(V(7, 7, 74), V(84, 11, 0), "#2a3468", nil, nil, { shadow = false })
		for i, q in { { -22, "#ff9a3c", "RACKETS" }, { -11, "#7fe9ff", "AIR TRAIN" }, { 0, "#36c0ff", "CITY CUP" }, { 11, "#ffd23d", "LUCKY PAWN" }, { 22, "#ff4d8d", "NEON BAR" } } do K.sign(V(9, if i % 2 == 0 then 4 else 5, 0.4), V(80.2, if i % 2 == 0 then 12 else 10.5, q[1]), V(0, 0, q[1]), q[2], q[3], "#101430") end
		for i = 0, 3 do K.sign(V(8, 4.2, 0.5), V(48, -12 + i * 6, 27), ZERO, pick({ "#ff5a4a", "#ff8a3c", "#b04cff" }), pick({ "GAME ON", "EL RALLY", "SMASH TV" }), "#fff4d0") end
		for _, q in { -1, 1 } do cyl(0.5, 30, V(48.6, -6, 27 + q * 4.4), "#20264a", MAT.Metal) end
		-- rooftop dressing: vents, pipes, neon edge, railing
		for _, q in { -1, 1 } do
			for x = -20, 20, 5 do box(V(0.12, 1.1, 0.12), V(x, 1.1, q * 15.4), "#3a4474", MAT.Metal) end
			box(V(44, 0.1, 0.12), V(0, 1.65, q * 15.4), "#4a5690", MAT.Metal)
			for _ = 1, 3 do local x = r(-20, 20); box(V(r(2, 4), r(1.2, 2.2), 2), V(x, -0.3, q * 17.6), "#2a3056", MAT.Metal); cyl(1.2, 0.2, V(x, 0.9, q * 17.6), "#141a34", MAT.Metal) end
		end
		K.sign(V(11, 3, 0.4), V(25.6, 3.2, 0), ZERO, "#ff2d6a", "RALLY RIOT", "#fff0f6")
	end }

-- ------------------------------------------------------------------ Higuruma: dark theatre under red light
M.colony = { clock = 0, night = true, bright = 0.6, indoor = true, ambient = "#c08890", out = "#a86a74", top = "#300810", ground = "#4a2a26", floorMat = MAT.WoodPlanks, a = "#7a3f36", b = "#5f3040", wall = "#2a1418", haze = 0, air = "#200408", lamp = "#ffb0a0", lampK = 1.5,
	sky = { stops = { { 0, "#1a0508" }, { 1, "#080204" } }, below = "#0c0304", az = 0 },
	build = function()
		local W, D, H = 40, 27, 21
		box(V(W * 2 + 14, 1, D * 2), V(4, -1.4, 0), "#4a2822", MAT.WoodPlanks)
		for _, q in { -1, 1 } do
			box(V(W * 2 + 14, H, 1), V(4, H / 2 - 1, q * D), "#6a3038", nil, nil, { shadow = false })
			for x = -32, 40, 8 do
				box(V(1.4, H, 0.8), V(x, H / 2 - 1, q * (D - 0.7)), "#8a3c42", nil, nil, { shadow = false })
				if x % 16 == 0 then K.light(box(V(0.8, 1.5, 0.4), V(x, 9, q * (D - 1.3)), "#ff5a48", MAT.Neon), "#ff3a30", 12, 1.1) end
			end
			for row = 0, 2 do -- rows of theatre seats facing the court, some knocked over
				box(V(42, 0.6, 2.2), V(0, -0.8 + row * 0.6, q * (17.6 + row * 2.3)), "#5a3030", MAT.WoodPlanks)
				for x = -19, 19, 2 do
					if r(0, 1) < 0.88 then
						local tip = if r(0, 1) < 0.12 then CFrame.Angles(r(-1, 1), r(-1, 1), r(-1, 1)) else CFrame.identity
						local y = 0 + row * 0.6
						box(V(1.4, 0.35, 1), V(x, y, q * (17.4 + row * 2.3)), "#a02838", MAT.Fabric, tip); box(V(1.4, 1.2, 0.3), V(x, y + 0.55, q * (18 + row * 2.3)), "#8a2030", MAT.Fabric, tip)
					end
				end
			end
			local ex = box(V(2, 1, 0.3), V(-30, 6, q * (D - 1)), "#0c8a64", MAT.Neon); K.text(K.gui(ex, if q < 0 then Enum.NormalId.Back else Enum.NormalId.Front, 120, 60), "EXIT", "#eafff4"); K.light(ex, "#30e0a8", 9, 0.9)
		end
		box(V(1, H, D * 2), V(-37, H / 2 - 1, 0), "#2e1418", nil, nil, { shadow = false })
		box(V(W * 2 + 14, 1, D * 2), V(4, H - 1, 0), "#3a161c", nil, nil, { shadow = false })
		for x = -28, 40, 8 do box(V(0.8, 1.1, D * 2), V(x, H - 2.2, 0), "#50242a", MAT.Metal, nil, { shadow = false }) end
		-- stage: apron, curtains, scales of justice, broken seats and a judge's bench
		box(V(14, 2, 44), V(33, 0, 0), "#6a3428", MAT.WoodPlanks); box(V(0.5, 2.1, 44), V(25.9, 0, 0), "#3a1a1a")
		box(V(1, H, D * 2), V(46, H / 2 - 1, 0), "#7a1424", nil, nil, { shadow = false })
		for _, q in { -1, 1 } do for i = 0, 8 do cyl(1.7, 18, V(40 + (i % 2) * 0.5, 9.5, q * (9 + i * 1.6)), if i % 2 == 0 then "#b01c30" else "#8a1426", MAT.Fabric) end end
		for z = -22, 22, 2.2 do blob(V(1, 3.4, 2.6), V(39.4, 18.6, z), "#a01a2c", MAT.Fabric) end
		box(V(4, 4, 11), V(38, 3, 0), "#4c281e", MAT.Wood); box(V(4.6, 0.5, 12), V(38, 5.2, 0), "#6e3c2a", MAT.Wood)
		cyl(0.4, 8, V(38, 9.4, 0), "#e0b050", MAT.Metal); K.beam(V(38, 13, -4), V(38, 13, 4), 0.35, "#e0b050", MAT.Metal); blob(V(1, 1, 1), V(38, 13.6, 0), "#f4c860", MAT.Metal)
		for _, q in { -1, 1 } do for _, u in { -0.8, 0.8 } do K.beam(V(38, 13, q * 4), V(38 + u, 9.8, q * 4 + u * 0.8), 0.08, "#e0b050", MAT.Metal) end; blob(V(3, 0.7, 3), V(38, 9.6, q * 4), "#e0b050", MAT.Metal) end
		for _, q in { { 26, -8, "#ff3a30" }, { 26, 8, "#ff3a30" }, { 30, 0, "#ff6040" }, { -14, -12, "#3a5cff" }, { -14, 12, "#3a5cff" } } do -- shafts of light
			local p = box(V(0.9, 0.9, 1.4), V(q[1], 18, q[2]), "#181014", MAT.Metal, CFrame.Angles(rad(-90), 0, 0))
			local l = K.light(p, q[3], 38, 3.4, "SpotLight"); l.Angle, l.Face = 50, Enum.NormalId.Front
			cyl(3.4, 17, V(q[1], 9.4, q[2]), q[3], MAT.Neon, nil, { t = 0.955 })
		end
		for _ = 1, 16 do box(V(1.4, 0.3, 1.1), V(r(27, 33), 1.4, r(-18, 18)), "#7a2430", MAT.Wood, CFrame.Angles(r(-1, 1), r(0, 6), r(-1, 1))) end
		K.particles(V(60, 14, 40), V(0, 8, 0), { rate = 10, life = 8, speed = 0.2, size = 0.07, color = "#ffb0a0", glow = 0.5, t = 0.4, spread = 180 })
	end }

-- ------------------------------------------------------------------ Hisoka: tower arena with a full crowd and a giant screen
M.heavens = { clock = 13, bright = 1.6, ambient = "#8890a8", out = "#8890a8", top = "#181c30", ground = "#d9ab6c", floorMat = MAT.WoodPlanks, a = "#7cc0dc", b = "#7cc0dc", wall = "#5fae8c", haze = 0, air = "#c8d8e8", lamp = "#ffffff", lampK = 0.6, floods = true, indoor = true,
	sky = { stops = { { 0, "#5a5470" }, { 1, "#2c2840" } }, below = "#4a4460", az = 0 },
	build = function()
		local skin = { "#ffffff", "#8fb8d8", "#e8a0a0", "#f0d890", "#a8d8a8", "#c8a8e0", "#4a5a78", "#f4c8a0" }
		-- stands: rising rings of benches, crowd drawn as rows of heads
		local function stand(cx, cz, len, rot)
			for row = 0, 8 do
				local out = rot * V(0, 0, 1)
				local p = V(cx, 1.2 + row * 1.5, cz) + out * (row * 2.1)
				box(V(len + row * 2.2, 1.5, 2.2), p, if row % 2 == 0 then "#cfdde6" else "#b8cbd8", nil, rot, { shadow = false })
				box(V(len + row * 2.2, 0.3, 0.7), p + out * -0.3 + V(0, 0.9, 0), "#6aa6cc", nil, rot, { shadow = false })
				local n = math.floor(len / 1.5)
				local back = box(V(len, 1.7, 0.1), p + out * 0.2 + V(0, 1.7, 0), "#ffffff", nil, rot, { t = 1, shadow = false })
				local g = K.gui(back, Enum.NormalId.Front, 1024, 40)
				for i = 0, n - 1 do
					if r(0, 1) < 0.84 then
						local x, up = (i + r(0.2, 0.5)) / n, r(0, 0.12)
						K.frame(g, x, 0.42 + up, 0.62 / n, 0.6, pick(skin), 0.25); K.frame(g, x + 0.12 / n, 0.06 + up, 0.4 / n, 0.36, pick({ "#f4d0b0", "#d8a078", "#8a5c40", "#3a2c2c" }), 0.5)
					end
				end
			end
		end
		stand(0, 18.6, 46, yaw(0)); stand(0, -18.6, 46, yaw(pi)); stand(-35, 0, 30, yaw(-pi / 2))
		for _, q in { -1, 1 } do stand(-27.5, q * 16.8, 10, yaw(if q > 0 then -pi / 4 else pi + pi / 4)) end
		for _, q in { -1, 1 } do box(V(48, 2.2, 0.6), V(0, 0.6, q * 16.9), "#4f9f80", nil); box(V(48, 0.3, 0.8), V(0, 1.8, q * 16.9), "#e8f4ee") end
		-- screen wall at +X with trusses
		box(V(10, 3, 46), V(33, 0.4, 0), "#4a5a88"); box(V(6, 2.4, 36), V(35.5, 3, 0), "#5a6ea4")
		for z = -16, 16, 2 do box(V(0.4, 1.6, 1.1), V(32.4, 3.1, z), "#2c3454") end
		box(V(1.4, 20, 30), V(38, 14, 0), "#51639c"); box(V(1.6, 20.6, 0.5), V(37.8, 14, 15), "#c0d0ff", MAT.Neon); box(V(1.6, 20.6, 0.5), V(37.8, 14, -15), "#c0d0ff", MAT.Neon); box(V(1.6, 0.5, 30.4), V(37.8, 24.2, 0), "#c0d0ff", MAT.Neon)
		local scr = box(V(26, 13, 0.4), V(36.9, 16, 0), "#101828", nil, K.toward(V(36.9, 0, 0), ZERO))
		local g = K.gui(scr, Enum.NormalId.Front, 832, 416)
		K.frame(g, 0, 0, 0.62, 1, "#1fb8b0"); K.frame(g, 0.5, 0, 0.5, 1, "#f0508c")
		for i = 0, 9 do K.frame(g, i / 10, 0, 0.003, 1, "#9af0e8").BackgroundTransparency = 0.4; K.frame(g, 0, i / 10, 1, 0.005, "#9af0e8").BackgroundTransparency = 0.4 end
		K.frame(g, -0.1, 0.72, 0.6, 0.4, "#3c50d8", nil, -6); K.frame(g, 0.54, 0.72, 0.6, 0.4, "#ffce4a", nil, 6)
		for i = 0, 5 do K.frame(g, 0.36, 0.2, 0.28, 0.5, if i < 5 then "#ff7aa8" else "#ffffff", if i < 5 then 0.05 else 0.5, i * 18) end
		K.text(g, "VS", "#f0508c", 0.38, 0.24, 0.24, 0.42); K.text(g, "YOU", "#ffffff", 0.04, 0.32, 0.3, 0.3); K.text(g, "RIVAL", "#ffffff", 0.66, 0.32, 0.32, 0.3); K.text(g, "FLOOR 200", "#ffffff", 0.3, 0.78, 0.4, 0.16)
		for _, q in { -1, 1 } do
			for i = 0, 3 do
				local z, h = q * (17.5 + i * 2.6), 19 - i * 3
				for _, u in { -0.6, 0.6 } do for _, w in { -0.6, 0.6 } do box(V(0.16, h, 0.16), V(35 - i * 0.6 + u, h / 2 + 1, z + w), "#aab4e0", MAT.Metal) end end
				for y = 2, h, 1.4 do K.beam(V(34.4 - i * 0.6, y, z - 0.6), V(34.4 - i * 0.6, y + 1.4, z + 0.6), 0.12, "#aab4e0", MAT.Metal) end
			end
		end
		-- roof ring with lamps
		for i = 0, 23 do local a = i / 24 * pi * 2; blob(V(2, 0.8, 2), V(math.cos(a) * 32, 25, math.sin(a) * 26), "#fff6d8", MAT.Neon); K.beam(V(math.cos(a) * 60, 24, math.sin(a) * 52), V(math.cos(a) * 14, 31, math.sin(a) * 12), 0.7, "#4c4a66", MAT.Metal, { shadow = false }) end
		box(V(130, 1, 110), V(0, 33, 0), "#37344c", nil, nil, { shadow = false })
	end }

-- ------------------------------------------------------------------ Sukuna: the big crossing at night, half of it on fire
M.shibuya = { clock = 0, night = true, bright = 1.2, ambient = "#a88c9c", out = "#a8848c", top = "#38141a", ground = "#44465a", a = "#7c3038", b = "#384460", wall = "#4a4654", haze = 0.08, air = "#4a1a18", lamp = "#ffe4d0",
	sky = { stops = { { 0, "#38406e" }, { 0.2, "#1c2248" }, { 1, "#080a1c" } }, warm = { { 0, "#ffb030" }, { 0.12, "#e84c1c" }, { 0.4, "#7a1a18" }, { 1, "#1a0810" } }, below = "#180c14", az = -0.35, stars = 120 },
	build = function()
		box(V(290, 0.4, 290), V(0, -1.2, 0), "#34364a", MAT.SmoothPlastic, nil, { shadow = false })
		for _, q in { -1, 1 } do -- zebra crossings around the court
			for x = -21, 21, 1.7 do box(V(0.9, 0.05, 5), V(x, -0.93, q * 20), "#d8dce8") end
			for z = -14, 14, 1.7 do box(V(5, 0.05, 0.9), V(q * 27.5, -0.93, z), "#d8dce8") end
			for i = 0, 11 do box(V(1, 0.05, 4.6), V(34 + i * 1.5, -0.92, q * (17 + i * 1.5)), "#c8ccd8", nil, yaw(q * rad(45))) end
		end
		-- round tower with a red crown, straight ahead
		cyl(13, 46, V(78, 22, 4), "#6a7c68"); for i = 0, 8 do box(V(0.5, 0.7, 6), V(71.6, 8 + i * 4, 4), "#1c241c") end
		for i = 0, 3 do cyl(13.2 - i * 0.1, 3, V(78, 1.5 + i * 3, 4), "#9ae04a", MAT.Neon, nil, { t = 0.35 + i * 0.16 }) end
		K.sign(V(8, 3.4, 0.4), V(71, 42, 4), V(0, 0, 4), "#2a0a0c", "301", "#ff3a30")
		box(V(18, 30, 16), V(90, 14, -10), "#3c4254", nil, nil, { shadow = false }); box(V(18, 30, 16), V(90, 14, 20), "#3c4254", nil, nil, { shadow = false })
		local burnt, cool = { "#ffb030", "#ff7a20", "#ffe070" }, { "#7fe9d8", "#e8f4ff", "#ffd890", "#5aa8e0" }
		for i = 1, 34 do
			local a = i / 34 * pi * 2
			if math.abs(math.sin(a)) > 0.16 or math.cos(a) < 0 then
				local d, w, h = r(46, 58) + (i % 2) * 22, r(13, 18), r(22, 52)
				local hot = math.cos(a + 0.35) > 0.35 or i % 9 == 0
				local x, z = math.cos(a) * d * 1.1, math.sin(a) * d
				K.tower(x, z, w, h, -1, if hot then "#6a3226" else pick({ "#343a58", "#3e4464", "#2e3450" }), if hot then burnt else cool, { rows = 12 })
				if hot then
					for _ = 1, 3 do K.fire(V(x * 0.9 + r(-4, 4), h * r(0.3, 1) - 1, z * 0.9 + r(-4, 4)), r(3, 5.5)) end
					for _ = 1, 4 do blob(V(1, 0.8, 1) * r(3, 7), V(x + r(-5, 5), h + r(0, 4), z + r(-5, 5)), pick({ "#ff7a1c", "#ffb030", "#e0401a" }), MAT.Neon, nil, { t = 0.25 }) end
				elseif i % 2 == 0 then K.sign(V(9, 5.5, 0.5), V(x * 0.86, h * 0.6, z * 0.86), ZERO, pick({ "#5ad0b0", "#ff6a5a", "#a8e060", "#e8f0ff" }), pick({ "SHUTTLE TV", "ENJOY!", "MIKAN", "COFFEE", "RALLY FM" }), "#14182a") end
			end
		end
		for _ = 1, 15 do -- cars with red tail lights
			local a, d = r(0, 6.28), r(31, 44)
			local p, y = V(math.cos(a) * d, -0.4, math.sin(a) * d), yaw(r(0, 6))
			if math.abs(p.Z) > 17 or math.abs(p.X) > 34 then
				box(V(1.9, 0.8, 4.4), p, pick({ "#2a2e3e", "#e8e8ee", "#5a2028", "#1c2030" }), nil, y); box(V(1.6, 0.6, 2.2), p + V(0, 0.65, 0), "#10131e", MAT.Glass, y)
				for _, q in { -0.6, 0.6 } do box(V(0.5, 0.25, 0.1), p + y * V(q, 0.1, 2.22), "#ff3028", MAT.Neon, y) end
			end
		end
		for _ = 1, 26 do local a = r(-0.9, 0.9); local s = r(0.5, 2.4); K.rock(V(math.cos(a) * r(27, 46), s * 0.2 - 1, math.sin(a) * r(27, 44)), s, "#4a4048") end
		for _, q in { { 30, -19 }, { 33, 15 }, { 38, -9 }, { -30, 20 } } do K.fire(V(q[1], -0.8, q[2]), 2.6) end
		K.particles(V(70, 1, 60), V(5, 0, 0), { rate = 40, life = 6, speed = 2.4, size = 0.12, color = "#ffb040", color2 = "#ff3010", glow = 1, spread = 30, acc = V(0.3, 0.1, 0) })
		for i = 1, 14 do local a = -0.35 + r(-0.8, 0.8); K.cloud(V(math.cos(a) * 125, r(34, 62), math.sin(a) * 125), r(16, 26), pick({ "#5a1a14", "#3a1216", "#8a2c18" }), 3) end
	end }

-- ------------------------------------------------------------------ Aizen: cracked pillars high over a town
M.karakura = { clock = 14, bright = 2.2, ambient = "#606c80", out = "#7c8ca0", top = "#1c1c14", ground = "#98a49c", a = "#4c8494", b = "#5c6ca0", wall = "#dfe6dc", haze = 0.04, air = "#c8e4ec",
	sky = { stops = { { 0, "#c4ecf0" }, { 0.15, "#6cc8dc" }, { 0.5, "#2a9cc8" }, { 1, "#1478b0" } }, below = "#a8c8b0", az = 0 },
	build = function()
		-- the town far below: river, railway, hundreds of small houses, hills
		box(V(290, 0.5, 290), V(0, -42, 0), "#8fa878", MAT.Grass, nil, { shadow = false })
		box(V(16, 0.4, 300), V(60, -41.6, 0), "#4f9ab0", nil, yaw(rad(28)), { shadow = false, refl = 0.15 })
		K.beam(V(20, -38, -130), V(95, -38, 130), 2.4, "#a87850", nil, { shadow = false })
		for _ = 1, 330 do
			local a, d = r(0, 6.28), 26 + 112 * math.sqrt(r(0, 1))
			local s, h = r(2.6, 5.5), r(2, 9)
			box(V(s, h, s * r(0.7, 1.5)), V(math.cos(a) * d, -41.5 + h / 2, math.sin(a) * d), pick({ "#eef0ea", "#d8dcd8", "#c4ccd0", "#e4d8c8", "#b4907c" }), nil, yaw(r(0, 3)), { shadow = false })
		end
		for _ = 1, 40 do local a, d = r(0, 6.28), r(30, 135); blob(V(9, 5, 9) * r(0.6, 1.4), V(math.cos(a) * d, -41, math.sin(a) * d), "#5c8a4a", MAT.Grass, nil, { shadow = false }) end
		for i = 1, 16 do local a = i / 16 * pi * 2; blob(V(50, 26, 40), V(math.cos(a) * 134, -42, math.sin(a) * 134), pick({ "#6a9468", "#7aa478", "#88a88c" }), MAT.Grass, nil, { shadow = false }) end
		-- the court stands on one broken pillar; three more stand around it
		local function pillar(x, z, w, top, dark)
			local c = "#dfe8da"
			box(V(w, 42 + top, w), V(x, (top - 42) / 2, z), c)
			for i = 0, 4 do wedge(V(w / 5, r(2, 9), w), V(x - w / 2 + (i + 0.5) * w / 5, top + 2, z), shade(c, r(-0.08, 0.05)), nil, yaw(pick({ 0, pi }))) end
			for _ = 1, 7 do -- cracks
				local y, o = r(top * 0.1, top), r(-w / 2, w / 2)
				for k = 0, 2 do box(V(0.12, 4, 0.2), V(x - w / 2 - 0.02, y - k * 3.2, z + o + k * r(-1, 1)), "#7c8a80", nil, CFrame.Angles(r(-0.5, 0.5), 0, 0)) end
			end
			if dark then box(V(w + 0.1, 42 + top, 0.3), V(x, (top - 42) / 2, z - w / 2 - 0.1), "#4a4258") end
		end
		box(V(46, 40, 33), V(0, -21.8, 0), "#c8d2c4", MAT.Slate)
		pillar(58, -17, 15, 34, true); pillar(70, 30, 13, 19); pillar(-58, 34, 14, 24, true); pillar(-50, -46, 13, 15); pillar(20, 62, 13, 22); pillar(14, -60, 14, 27, true)
		-- sliced office blocks: the top half has slid off along a bright cut
		for _, q in { { 46, 46, 11, 1 }, { 40, -44, 12, -1 }, { -34, 56, 11, 1 }, { -30, -54, 12, -1 } } do
			local rot = K.toward(V(q[1], 0, q[2]), ZERO)
			K.tower(q[1], q[2], q[3], 36, -42, "#b4bcc0", { "#5c6c78", "#4c5c68" }, { fill = 1, full = 1, rows = 12, roof = false })
			local tilt = rot * CFrame.Angles(0, 0, rad(9 * q[4]))
			local up = box(V(q[3], 19, q[3] * 0.9), V(q[1] + q[4] * 1.4, 4.6, q[2]), "#b4bcc0", nil, tilt)
			local g = K.gui(up, Enum.NormalId.Front, 128, 220); for y = 0, 5 do for x = 0, 4 do K.frame(g, 0.07 + x * 0.18, 0.06 + y * 0.16, 0.11, 0.09, "#5c6c78") end end
			box(V(q[3] * 1.1, 0.7, q[3]), V(q[1] + q[4] * 0.7, -5.2, q[2]), "#ffffff", MAT.Neon, tilt)
		end
		for _ = 1, 54 do -- rubble
			local a, s = r(0, 6.28), r(0.8, 3.4)
			local x, z = math.cos(a) * r(23.4, 27), math.sin(a) * r(16.6, 19)
			if math.abs(x) > 23 or math.abs(z) > 16.4 then K.rock(V(x, s * 0.1 - 1, z), s, "#b8c8b8") end
		end
		for _, q in { -1, 1 } do for _ = 1, 8 do K.rock(V(r(24, 30), r(-1, 1), q * r(6, 18)), r(2, 5), "#aebfb0") end end
		K.clouds(22, 92, 128, -8, 30, 24, { "#ffffff", "#dfe4e8", "#c4ccd4" }, 5)
		K.clouds(10, 60, 90, -24, -14, 12, { "#ffffff", "#eef4f8" }, 3)
	end }

-- ------------------------------------------------------------------ Frieza: his home base on a dark planet, and Namek
local function bulb(x, z, s, kind)
	local W, P = "#f2f2fa", "#c06a9c"
	if kind == 1 then -- big ship-like dome with a head on a neck
		blob(V(26, 20, 24) * s, V(x, 3 * s, z), W); cyl(25 * s, 3.2 * s, V(x, 4 * s, z), P); cyl(25.2 * s, 0.4 * s, V(x, 5.8 * s, z), W)
		blob(V(14, 18, 14) * s, V(x + 3 * s, 15 * s, z - 3 * s), W); cyl(5 * s, 14 * s, V(x + 5 * s, 22 * s, z + 4 * s), W)
		blob(V(15, 11, 14) * s, V(x + 4 * s, 27 * s, z + 4 * s), W); box(V(0.6, 1.2, 8) * s, V(x - 3 * s, 28 * s, z + 4 * s), "#ffb020", MAT.Neon)
		cyl(4 * s, 13 * s, V(x + 8 * s, 36 * s, z + 8 * s), W); blob(V(8, 3.4, 13) * s, V(x + 8 * s, 43 * s, z + 10 * s), W); blob(V(3, 5, 4) * s, V(x + 1 * s, 35 * s, z + 3 * s), P)
	elseif kind == 2 then -- pod with ribbed pink belly
		blob(V(14, 22, 14) * s, V(x, 6 * s, z), W); blob(V(13, 16, 11) * s, V(x - 1.6 * s, 5 * s, z), P)
		for i = 0, 6 do cyl((13.4 - math.abs(i - 2) * 0.9) * s, 0.25 * s, V(x - 1.2 * s, (i * 1.9) * s, z), "#8a4470") end
		cyl(2.4 * s, 12 * s, V(x, 20 * s, z), W); box(V(0.3, 9, 0.3) * s, V(x, 30 * s, z), W)
	elseif kind == 3 then -- dish on a stalk
		blob(V(9, 14, 9) * s, V(x, 2 * s, z), W); cyl(5 * s, 14 * s, V(x, 8 * s, z), W); cyl(22 * s, 2 * s, V(x, 18 * s, z), W); cyl(19 * s, 3.4 * s, V(x, 15.4 * s, z), P); blob(V(18, 8, 18) * s, V(x, 13 * s, z), W)
		blob(V(4, 6, 4) * s, V(x, 21 * s, z), W); box(V(0.3, 7, 0.3) * s, V(x, 27 * s, z), W)
	else -- low dome with a window band
		blob(V(20, 15, 18) * s, V(x, 1 * s, z), W); cyl(18.6 * s, 2 * s, V(x, 3.4 * s, z), P); blob(V(9, 6, 8) * s, V(x, 8 * s, z), W)
	end
	for _ = 1, 4 do blob(V(1.4, 1.4, 1.4) * s, V(x - 8.6 * s + r(-1, 1) * s, r(4, 7) * s, z + r(-6, 6) * s), "#14101e") end
end
M.conquest = { clock = 13, bright = 2, ambient = "#6a6a94", out = "#7478a8", top = "#201830", ground = "#5a5478", a = "#b0669a", b = "#7a78b8", wall = "#f0f0fa", haze = 0, air = "#101018",
	sky = { stops = { { 0, "#9af0b4" }, { 0.05, "#4ad8b0" }, { 0.1, "#14343c" }, { 0.14, "#06060e" }, { 1, "#020206" } }, below = "#2a8a78", az = 0, stars = 260 },
	build = function()
		local moon = K.disc(0.36, rad(19), 42, "#8c3a5e", 0, 141)
		K.frame(moon, 0.3, 0.02, 0.68, 0.9, "#a85a7c", 0.5).BackgroundTransparency = 0.5
		for _ = 1, 24 do local s = r(0.03, 0.1); local f = K.frame(moon, r(0.5, 0.82), r(0.14, 0.76), s, s, "#c88aa4", 0.5); f.BackgroundTransparency = 0.5; K.frame(f, 0.2, 0.2, 0.7, 0.7, "#7c3050", 0.5) end
		K.disc(-0.5, rad(17), 10, "#5a64b8", 0, 140); K.disc(-0.8, rad(28), 3, "#e0d890", 0, 140); K.disc(2.6, rad(26), 24, "#5a64b8", 0, 140)
		for i = 0, 5 do blob(V(44 - i * 5, 8, 32 - i * 4), V(0, -5.2 - i * 3, 0), shade("#a85878", -i * 0.06), MAT.Slate) end
		box(V(292, 0.6, 292), V(0, -14, 0), "#37b494", nil, nil, { refl = 0.1, shadow = false })
		bulb(62, 6, 1, 1); bulb(54, -24, 0.85, 2); bulb(66, 36, 0.9, 3); bulb(44, 22, 0.55, 4); bulb(80, -44, 0.8, 4); bulb(-62, -20, 0.9, 1); bulb(-56, 26, 0.8, 2); bulb(10, 56, 0.8, 3); bulb(-14, -54, 0.85, 4); bulb(26, -52, 0.7, 2); bulb(-26, 58, 0.7, 4)
		for i = 1, 60 do
			local a = i / 60 * pi * 2
			local x, z = math.cos(a) * r(34, 64), math.sin(a) * r(26, 52)
			blob(V(14, 7, 12), V(x, -7, z), "#a84f74", MAT.Slate, nil, { shadow = false }); blob(V(10, 5, 9), V(x, -3.6, z), "#1c3450", MAT.Grass, nil, { shadow = false })
			blob(V(1, 0.9, 1) * r(1.2, 2.2), V(x + r(-4, 4), -0.9, z + r(-4, 4)), "#c4d4ec")
		end
	end }
M.namek = { clock = 14, bright = 2.6, ambient = "#667a50", out = "#8a9c6a", top = "#24200c", ground = "#d2a858", a = "#7a58a8", b = "#4f9a78", wall = "#e0bc74", haze = 0.02, air = "#b8d878",
	sky = { stops = { { 0, "#c4e88a" }, { 0.2, "#8ccc58" }, { 0.6, "#62b440" }, { 1, "#489a30" } }, below = "#4ab0a8", az = 0 },
	build = function()
		box(V(292, 0.6, 292), V(0, -8, 0), "#3fb0bc", nil, nil, { refl = 0.12, shadow = false })
		for i = 0, 2 do blob(V(64 - i * 4, 8, 50 - i * 4), V(0, -4.9 - i * 2, 0), shade("#c89a4c", -i * 0.1), MAT.Sand) end
		for i = 1, 26 do
			local a, d = i / 26 * pi * 2, r(48, 118)
			local x, z, s = math.cos(a) * d, math.sin(a) * d, r(10, 24)
			blob(V(s, s * 0.5, s * 0.8), V(x, -8, z), "#4a9a68", MAT.Grass, nil, { shadow = false })
			if i % 2 == 0 then box(V(s * 0.35, r(8, 22), s * 0.35), V(x, 0, z), shade("#b4884c", r(-0.1, 0.1)), MAT.Slate, CFrame.Angles(r(-0.1, 0.1), r(0, 6), r(-0.1, 0.1)), { shadow = false }) end
			for _ = 1, 2 do local tx, tz, h = x + r(-4, 4), z + r(-4, 4), r(6, 12); cyl(0.5, h, V(tx, -6 + h / 2, tz), "#a8784c"); blob(V(3.6, 3.4, 3.6), V(tx, -5 + h, tz), "#3f9c8c", MAT.Grass, nil, { shadow = false }) end
		end
		for _, q in { { 36, -14 }, { 38, 17 }, { -36, 16 }, { -38, -12 } } do -- curling dust
			for i = 0, 9 do local a = i * 0.7; blob(V(1, 1, 1) * (4.2 - i * 0.3), V(q[1] + math.cos(a) * i * 0.35, i * 1.1 - 1, q[2] + math.sin(a) * i * 0.35), shade("#ffffff", -r(0, 0.1)), nil, nil, { shadow = false }) end
		end
		for _ = 1, 40 do local a = r(0, 6.28); K.rock(V(math.cos(a) * r(25, 30), -0.8, math.sin(a) * r(17.6, 22)), r(0.5, 2.2), "#b88a48") end
		K.clouds(20, 112, 132, 14, 58, 17, { "#f8cc50", "#f0b83c", "#ffe080" }, 5)
	end }

-- ------------------------------------------------------------------ Madara: the valley with the two stone founders
local function founder(x, z, s, q) -- q = side (-1 left, 1 right); the two statues face each other across the falls
	local C1, C2 = "#c4ccb0", "#98a488"
	local rot = yaw(if q < 0 then pi else 0) * CFrame.identity
	local function at(v) return V(x, 0, z) + rot * (v * s) end
	local function b(size, pos, c, tilt) return box(size * s, at(pos), shade(c or C1, r(-0.05, 0.05)), MAT.Concrete, rot * (tilt or CFrame.identity)) end
	b(V(9, 1.4, 9), V(0, -5, 0), C2)
	for _, u in { -1.8, 1.8 } do b(V(2.6, 1.2, 4.2), V(u, -3.8, -0.8)); b(V(2.2, 4, 2.4), V(u, -1.6, 0)) end
	b(V(7.4, 7.4, 5), V(0, 3, 0.2), C2); b(V(6.6, 7.2, 0.5), V(0, 3, -2.5)) -- robe
	for i = -2, 2 do b(V(0.3, 7, 0.4), V(i * 1.35, 3, -2.8), C2) end
	b(V(7, 1, 5), V(0, 7.1, 0), C2)
	b(V(6.4, 5.6, 4.6), V(0, 10.2, 0)) -- chest armour
	for i = 0, 3 do b(V(6.7, 0.28, 4.9), V(0, 8.3 + i * 1.3, 0), C2); end
	for i = -1, 1 do b(V(0.28, 5, 4.95), V(i * 1.7, 10.2, 0), C2) end
	for _, u in { -1, 1 } do
		for i = 0, 2 do b(V(2.7, 1.5, 4.6), V(u * (4.2 + i * 0.35), 12.4 - i * 1.6, 0), if i % 2 == 0 then C1 else shade(C1, 0.08), CFrame.Angles(0, 0, rad(-12 * u))) end
	end
	b(V(2.6, 7, 3), V(-4.4, 6.6, -0.4), C2); b(V(2, 2, 3.4), V(-3.8, 4.6, -2.6)); b(V(0.6, 0.6, 9), V(-4.6, 4.2, 1), C2, CFrame.Angles(rad(-14), 0, 0)) -- hand on the sword
	b(V(2.6, 4.4, 3.2), V(4.2, 8.6, -1.6), C2, CFrame.Angles(rad(30), 0, 0)); b(V(2.8, 6.6, 2.8), V(3.4, 11.4, -4), C1, CFrame.Angles(rad(-12), 0, 0)) -- raised arm
	b(V(1.5, 1.8, 1.5), V(3.2, 15.4, -4.8)); b(V(0.42, 2.4, 0.42), V(2.95, 17, -5)); b(V(0.42, 2.4, 0.42), V(3.45, 17, -5))
	b(V(2.2, 1.6, 2.2), V(0, 13.6, 0))
	blob(V(3.6, 4.8, 3.9) * s, at(V(0, 16, -0.3)), C1, MAT.Concrete); b(V(0.6, 1, 0.8), V(0, 15.8, -2.3)); b(V(2.6, 0.4, 0.4), V(0, 16.8, -2), C2)
	if q < 0 then -- wild spiky mane
		blob(V(4.8, 4.4, 4.6) * s, at(V(0, 17.4, 0.6)), C2, MAT.Concrete)
		for i = 0, 10 do local a = (i / 10 - 0.5) * 2.6; wedge(V(1.6, 6.4, 2.2) * s, at(V(math.sin(a) * 2.6, 14.4 + (i % 3) * 2, 2.6 + (i % 2) * 0.8)), C2, MAT.Concrete, rot * CFrame.Angles(rad(118), 0, a * 0.5)) end
		b(V(1.2, 5, 0.8), V(-1.7, 15, -1.8), C2)
	else -- long straight hair with a headband
		b(V(4, 2.2, 4.2), V(0, 18, 0.3), C2); b(V(4.2, 7.6, 1.6), V(0, 13.8, 2.1), C2); b(V(0.8, 5, 2), V(-1.9, 15, 0), C2); b(V(0.8, 5, 2), V(1.9, 15, 0), C2); b(V(3.7, 0.8, 0.3), V(0, 17.6, -2), "#a8b498")
	end
end
M.valley = { clock = 14.6, bright = 2.5, ambient = "#748498", out = "#8c9cb0", top = "#2c2814", ground = "#7c8474", a = "#6c7c4c", b = "#4c7c84", wall = "#a0a892", haze = 0.02, air = "#b8d8ec",
	sky = { stops = { { 0, "#b4e0f4" }, { 0.2, "#58a8ec" }, { 0.6, "#2870d8" }, { 1, "#1c54bc" } }, below = "#4a90a8", az = 0 },
	build = function()
		box(V(292, 0.6, 292), V(0, -6.4, 0), "#3f90ac", nil, nil, { refl = 0.18, shadow = false })
		for i = 0, 2 do blob(V(54 - i * 4, 7, 40 - i * 4), V(0, -4.4 - i * 2, 0), "#78806e", MAT.Slate) end
		founder(66, -17, 1.75, -1); founder(66, 17, 1.75, 1)
		K.waterfall(74, 0, 15, 25, 32, yaw(pi / 2))
		for i = 0, 8 do blob(V(6, 3, 6) * r(0.7, 1.2), V(71 + r(-2, 2), -5.5, r(-9, 9)), "#f4fbff", nil, nil, { t = 0.15, shadow = false }) end
		-- cliffs on both sides and behind the falls: stacked leaning slabs with green tops
		local function cliff(x, z, h, s)
			for k = 0, 3 do box(V(s * r(0.9, 1.3), h / 4 * 1.2, s * r(0.9, 1.3)), V(x + r(-1.4, 1.4), -7 + h / 4 * (k + 0.5), z + r(-1.4, 1.4)), shade(pick({ "#c8c09c", "#b4b89c", "#a0ac9c" }), r(-0.1, 0.08)), MAT.Slate, CFrame.Angles(r(-0.1, 0.1), r(-0.4, 0.4), r(-0.1, 0.1)), { shadow = false }) end
			blob(V(s * 1.6, 5, s * 1.6), V(x, h - 7, z), pick({ "#5f9048", "#74a054", "#4f803c" }), MAT.Grass, nil, { shadow = false })
			if r(0, 1) < 0.4 then blob(V(6, 5, 6), V(x + r(-3, 3), h - 3, z + r(-3, 3)), "#3f7038", MAT.Grass, nil, { shadow = false }) end
		end
		for _, q in { -1, 1 } do for x = -70, 92, 11 do cliff(x + r(-2, 2), q * (42 + r(-3, 3) + (if x > 45 then 2 else 0)), r(26, 36), 13); cliff(x, q * 58, r(30, 42), 15) end end
		for z = -34, 34, 11 do if math.abs(z) > 7 then cliff(88, z, r(30, 35), 14) end; cliff(102, z, r(27, 32), 14) end
		for i = 1, 12 do blob(V(50, 30, 40), V(math.cos(i) * 132, -4, math.sin(i) * 132), "#5a88b0", MAT.Slate, nil, { shadow = false }) end
		for _ = 1, 30 do local a = r(0, 6.28); K.rock(V(math.cos(a) * r(27, 34), -3.8, math.sin(a) * r(20, 26)), r(1.4, 4), "#808a78") end
		K.clouds(18, 118, 134, 34, 66, 15, { "#ffffff", "#e4e8fc", "#d4d8f4" }, 3)
	end }

-- ------------------------------------------------------------------ DIO: the mansion in Cairo
local function dome(x, z, y, w, h, wall, cap)
	cyl(w, h, V(x, y + h / 2, z), wall, nil, nil, { shadow = false }); cyl(w * 1.08, h * 0.08, V(x, y + h, z), shade(wall, 0.15), nil, nil, { shadow = false }); blob(V(w, w * 0.95, w), V(x, y + h * 1.02, z), cap, nil, nil, { shadow = false })
	cyl(w * 0.05, w * 0.5, V(x, y + h + w * 0.65, z), "#e0b060", MAT.Metal)
	for i = 0, 5 do local a = i / 6 * pi * 2; box(V(w * 0.16, h * 0.34, 0.5), V(x + math.cos(a) * w * 0.5, y + h * 0.6, z + math.sin(a) * w * 0.5), "#20181c", nil, yaw(-a + pi / 2)) end
end
local function house(x, z, w, h, wall, glow, y)
	y = y or -1
	local pos, rot = V(x, y + h / 2, z), K.toward(V(x, 0, z), V(x * 0.9, 0, 0))
	local p = box(V(w, h, w), pos, wall, nil, rot, { shadow = false })
	box(V(w * 1.06, 0.6, w * 1.06), pos + V(0, h / 2, 0), shade(wall, 0.12), nil, rot, { shadow = false })
	local g = K.gui(p, Enum.NormalId.Front, 240, math.clamp(math.floor(240 * h / w), 80, 500))
	g.LightInfluence = if glow then 0 else 1
	local rows = math.max(1, math.floor(h / 4.5))
	for i = 0, rows - 1 do
		for c = 0, 2 do
			local lit = glow and r(0, 1) < 0.3
			local col = if lit then "#ffc060" elseif glow then "#1c1418" else "#4a342c"
			K.frame(g, 0.12 + c * 0.3, (i + 0.32) / rows, 0.15, 0.5 / rows, col); K.frame(g, 0.12 + c * 0.3, (i + 0.2) / rows, 0.15, 0.3 / rows, col, 0.5)
		end
	end
	if glow then p:FindFirstChildOfClass("SurfaceGui").LightInfluence = 0 end
end
M.cairo = { clock = 0, night = true, bright = 1.1, ambient = "#8a6c88", out = "#8c6484", top = "#2c1030", ground = "#a08a5c", floor = "paving", a = "#b48c48", b = "#7c5490", wall = "#b8a070", haze = 0.02, air = "#38103c", lamp = "#ffe0b0",
	sky = { stops = { { 0, "#5a2468" }, { 0.2, "#2c1240" }, { 1, "#0a0612" } }, warm = { { 0, "#ff3cc0" }, { 0.2, "#b81c8c" }, { 0.5, "#4a1050" }, { 1, "#0c0614" } }, below = "#241424", az = 0, stars = 160 },
	build = function()
		box(V(292, 0.5, 292), V(0, -1.4, 0), "#6a5840", MAT.Sand, nil, { shadow = false })
		local W1, W2 = "#c4b078", "#a8925c"
		-- the mansion: walls, crenellations, three domed towers, stepped garden wall, palms, door
		box(V(26, 24, 50), V(74, 11, 0), W1); box(V(0.6, 2, 50), V(60.9, 15, 0), W2); box(V(2, 1.4, 52), V(60.6, 22, 0), shade(W1, 0.1))
		for z = -25, 25, 2.5 do box(V(1.8, 2.2, 1.3), V(60.6, 24, z), shade(W1, 0.08)) end
		dome(63, -26, -1, 11, 33, W1, "#8a744c"); dome(63, 26, -1, 11, 28, W1, "#8a744c"); dome(78, 4, 18, 14, 18, W1, "#9a8254"); dome(88, -34, -1, 9, 26, W2, "#8a744c")
		for _, z in { -17, -9, 9, 17 } do for _, y in { 8, 17 } do box(V(0.5, 3.6, 2), V(60.9, y, z), "#1a1018"); cyl(2, 0.5, V(60.9, y + 1.8, z), "#1a1018", nil, CFrame.Angles(0, 0, rad(90))) end end
		box(V(0.7, 8, 6), V(60.8, 3, 0), "#3a2430", MAT.Wood); cyl(6, 0.7, V(60.8, 7, 0), "#3a2430", MAT.Wood, CFrame.Angles(0, 0, rad(90))); box(V(0.9, 5.6, 2.2), V(60.5, 2, 0), "#ff48b8", MAT.Neon)
		for i = -8, 8 do if math.abs(i) > 1 then local h = 5 + (i % 2) * 1.4; box(V(1.6, h, 3), V(46, h / 2 - 1, i * 3), W2); box(V(1.8, 0.5, 1.5), V(46, h - 0.8, i * 3), shade(W2, 0.15)) end end
		for _, q in { { 50, -20, 12 }, { 51, -11, 9 }, { 50, 12, 11 }, { 52, 21, 13 }, { 30, 24, 8 }, { 28, -24, 8 }, { -32, 24, 9 }, { -34, -22, 9 } } do K.palm(q[1], q[2], -1, q[3]) end
		for _ = 1, 22 do blob(V(1, 0.8, 1) * r(2, 4), V(r(48, 56), 0.4, r(-26, 26)), pick({ "#2c4a2c", "#38583a" }), MAT.Grass) end
		-- pink aura climbing off the roof
		for i = 1, 46 do
			local z, h = r(-46, 46), r(14, 34)
			local y = 18 - math.abs(z) * 0.2
			blob(V(r(2, 5), h, r(3, 7)), V(r(88, 102), y + h * 0.4, z), pick({ "#e01ca0", "#ff3cc0", "#a8148c", "#c4189c" }), MAT.Neon, CFrame.Angles(r(-0.4, 0.4), 0, r(-0.15, 0.15)), { t = r(0.25, 0.6) })
		end
		K.particles(V(8, 2, 60), V(80, 24, 0), { tex = "fire", rate = 30, life = 2.6, speed = 9, size = 8, size2 = 2, color = "#ff48c8", color2 = "#8c10a0", glow = 1, t = 0.3, spread = 20 })
		for _, q in { -1, 1 } do for i = 0, 6 do house(-44 + i * 14, q * (27 + r(0, 3)), r(10, 13), r(11, 19), pick({ "#b09c68", "#a08c60", "#8c7c58" }), true); house(-40 + i * 16, q * 46, 14, r(16, 26), pick({ "#80704c", "#6c5f48" }), true) end end
		for i = 0, 4 do house(-56, -32 + i * 16, 13, r(12, 20), "#94825a", true) end
		dome(-58, 10, 10, 11, 12, "#a08c60", "#6c6080"); dome(20, 50, 10, 12, 16, "#9c8860", "#6c6080"); dome(-10, -52, 10, 12, 16, "#9c8860", "#6c6080")
		for _, q in { { 24.6, -17 }, { 24.6, 17 }, { -24.6, -17 }, { -24.6, 17 } } do cyl(0.2, 4, V(q[1], 1.2, q[2]), "#2c2430", MAT.Metal); K.light(blob(V(0.8, 1, 0.8), V(q[1], 3.6, q[2]), "#ffc870", MAT.Neon), "#ffb050", 13, 1.1) end
	end }
-- The same city at sunset, seen from the rooftops (first three Stardust Crusade fights)
M.cairodusk = { clock = 17.3, bright = 2.5, ambient = "#6c4a50", out = "#8c6258", top = "#5a2c0c", ground = "#cc9460", floor = "paving", a = "#c87a48", b = "#9c5c50", wall = "#d8a878", haze = 0.06, air = "#f08a48",
	sky = { stops = { { 0, "#e08a50" }, { 0.15, "#b85a48" }, { 0.45, "#7a3444" }, { 1, "#3c1c34" } }, warm = { { 0, "#ffdc70" }, { 0.12, "#ff9c38" }, { 0.4, "#d85c34" }, { 1, "#5c2438" } }, below = "#8c5040", az = -0.2, sun = { 4, 20, "#fff0a0" } },
	build = function()
		box(V(292, 0.5, 292), V(0, -22, 0), "#7c4c40", nil, nil, { shadow = false })
		box(V(46, 21, 33), V(0, -12.2, 0), "#b47c58")
		for i = 1, 90 do
			local a = i * 2.39996
			local d = 34 + 92 * math.sqrt(i / 90)
			local x, z, h = math.cos(a) * d * 1.1, math.sin(a) * d, r(10, 21)
			house(x, z, r(10, 16), h, pick({ "#c08860", "#a8705c", "#cc9c70", "#9c6458" }), false, -22)
			if i % 4 == 0 then box(V(4, 3, 4), V(x, h - 20.6, z), "#a87058", nil, nil, { shadow = false }) end
		end
		dome(52, -20, -8, 17, 10, "#c08c60", "#5c4450"); dome(48, 27, -10, 15, 9, "#b47c58", "#6a4c54"); dome(90, 34, -8, 10, 22, "#b47c58", "#6a4c54"); dome(-50, 24, -8, 15, 9, "#b47c58", "#5c4450"); dome(-40, -44, -8, 14, 12, "#b47c58", "#6a4c54")
		for _, q in { { 44, -46, 30 }, { 78, -14, 24 }, { 84, 10, 20 }, { -70, -10, 28 } } do box(V(6, q[3], 6), V(q[1], q[3] / 2 - 16, q[2]), "#c48c60", nil, nil, { shadow = false }); K.peak(V(q[1], q[3] - 16, q[2]), 6.6, 8, "#6c4c54") end
		for _, q in { { 30, 22 }, { 28, -23 }, { -29, 22 }, { -30, -22 } } do K.palm(q[1], q[2], -16, 19) end
		K.clouds(16, 116, 132, 20, 50, 13, { "#ffb050", "#ff8c40", "#e87848" }, 3)
	end }

-- ------------------------------------------------------------------ Akaza: the derailed train before dawn
local function wagon(pos, rot, flesh)
	local function p(size, o, c, m) return box(size, pos + rot * o, c, m, rot) end
	p(V(4.4, 3.6, 17), V(0, 2.8, 0), "#5c586c", MAT.Metal); p(V(4.8, 0.5, 17.6), V(0, 4.9, 0), "#44405a", MAT.Metal); p(V(3.2, 0.8, 17), V(0, 5.4, 0), "#504c64", MAT.Metal); p(V(4.5, 0.3, 17.1), V(0, 1.7, 0), "#a88a48", MAT.Metal)
	for i = -3, 3 do for _, q in { -1, 1 } do p(V(0.1, 1.3, 1.3), V(q * 2.23, 3.3, i * 2.2), if r(0, 1) < 0.5 then "#ffb860" else "#141420", if r(0, 1) < 0.5 then MAT.Neon else MAT.Glass) end end
	for _, u in { -6, 6 } do for _, q in { -1.7, 1.7 } do for _, w in { -1, 1 } do cyl(1.5, 0.35, pos + rot * V(q, 0.3, u + w), "#16141c", MAT.Metal, rot * CFrame.Angles(0, 0, rad(90))) end end end
	for _ = 1, flesh do blob(V(r(1.6, 3.6), r(1, 2.2), r(1.6, 3.6)), pos + rot * V(r(-2.4, 2.4), r(1, 5.8), r(-8, 8)), pick({ "#a04078", "#c05088", "#803064" }), MAT.SmoothPlastic, nil, { refl = 0.05 }) end
end
M.train = { clock = 5.2, night = true, bright = 1.4, ambient = "#8ca4c4", out = "#98b0d0", top = "#182840", ground = "#74707a", floorMat = MAT.Ground, a = "#5c4a58", b = "#3c5468", wall = "#565460", haze = 0.12, air = "#3c5c78", lamp = "#e0ecff",
	sky = { stops = { { 0, "#4a7894" }, { 0.2, "#284a6c" }, { 0.6, "#142844" }, { 1, "#0a1428" } }, warm = { { 0, "#f0a878" }, { 0.08, "#8c7c90" }, { 0.25, "#345474" }, { 1, "#0a1428" } }, below = "#1c2c38", az = 0.2, stars = 120 },
	build = function()
		box(V(292, 0.6, 292), V(0, -1.6, 0), "#48645c", MAT.Grass, nil, { shadow = false })
		-- rails curving off towards the dawn, then the wrecked train
		for i = 0, 50 do
			local x, z = -60 + i * 3.6, 24 + math.sin(i * 0.06) * 14 - 6
			box(V(0.7, 0.25, 4.4), V(x, -1.1, z), "#4a3a34", MAT.Wood, yaw(rad(r(-4, 4))))
			for _, q in { -1.3, 1.3 } do box(V(3.8, 0.22, 0.2), V(x, -0.9, z + q), "#8c909c", MAT.Metal, yaw(-math.cos(i * 0.06) * 0.23)) end
		end
		wagon(V(38, -1.2, -14), yaw(rad(22)) * CFrame.Angles(0, 0, rad(58)), 15); wagon(V(44, -1, 3), yaw(rad(-26)) * CFrame.Angles(0, 0, rad(14)), 13); wagon(V(37, -1.2, 20), yaw(rad(64)) * CFrame.Angles(0, 0, rad(86)), 11)
		wagon(V(8, -1, -25), yaw(rad(82)), 12); wagon(V(-16, -1.2, -27), yaw(rad(100)) * CFrame.Angles(0, 0, rad(30)), 8)
		local e = V(56, 0, -4) -- the engine on its nose
		cyl(5, 15, e + V(0, 5, 0), "#44445c", MAT.Metal, CFrame.Angles(0, 0, rad(62))); cyl(1.6, 3.4, e + V(-6, 10.4, 0), "#34344a", MAT.Metal, CFrame.Angles(0, 0, rad(62))); box(V(5, 6, 5.4), e + V(7, 2.6, 0), "#4c4c64", MAT.Metal, CFrame.Angles(0, 0, rad(-28)))
		K.light(blob(V(1.6, 1.6, 1.6), e + V(-7.4, 7.2, 0), "#ffe8a8", MAT.Neon), "#ffd890", 22, 2)
		for _, q in { { 34, -20 }, { 43, 12 }, { 14, -22 }, { 52, -12 } } do K.fire(V(q[1], -0.6, q[2]), 2.2) end
		K.particles(V(14, 1, 10), V(52, 6, -2), { tex = "smoke", rate = 10, life = 6, speed = 3, size = 5, size2 = 14, color = "#3c4454", t = 0.45, spread = 18 })
		for i = 1, 130 do -- pine forest, gap towards the dawn
			local a, d = r(0, 6.28), r(44, 112)
			local x, z = math.cos(a) * d, math.sin(a) * d
			if not (x > 30 and math.abs(z) < 24) then
				local h = r(10, 20)
				cyl(0.7, h * 0.5, V(x, h * 0.2, z), "#241c20", MAT.Wood, nil, { shadow = false })
				for k = 0, 2 do blob(V(h * (0.42 - k * 0.1), h * 0.42, h * (0.42 - k * 0.1)), V(x, h * (0.38 + k * 0.22), z), shade("#3c6468", r(-0.2, 0.12)), MAT.Grass, nil, { shadow = false }) end
			end
		end
		for i = 1, 12 do blob(V(60, r(26, 44), 40), V(math.cos(i * 0.52) * 134, -4, math.sin(i * 0.52) * 134), "#34587c", nil, nil, { shadow = false }) end
		for _ = 1, 40 do local a = r(0, 6.28); K.rock(V(math.cos(a) * r(25, 32), -1, math.sin(a) * r(17.4, 22)), r(0.4, 1.8), "#50505c") end
		K.particles(V(90, 1, 70), V(10, 0, 0), { tex = "smoke", rate = 9, life = 9, speed = 0.5, size = 7, size2 = 12, color = "#8cacc4", t = 0.86, spread = 60 })
	end }

-- ------------------------------------------------------------------ Whitebeard: on the deck of the white whale ship
M.mobydick = { clock = 14, bright = 2.7, ambient = "#62748c", out = "#8494ac", top = "#28200c", ground = "#d0a468", floorMat = MAT.WoodPlanks, a = "#c8905c", b = "#5c8cb8", wall = "#a8b850", haze = 0.01, air = "#c8e4f8",
	sky = { stops = { { 0, "#a8e0f8" }, { 0.15, "#4ca0ec" }, { 0.5, "#2060d0" }, { 1, "#1848b0" } }, below = "#2878b8", az = 0 },
	build = function()
		box(V(292, 0.6, 292), V(0, -17, 0), "#2c84c4", nil, nil, { refl = 0.1, shadow = false })
		for _ = 1, 90 do local a, d = r(0, 6.28), r(32, 138); box(V(r(4, 12), 0.2, 0.7), V(math.cos(a) * d, -16.6, math.sin(a) * d), pick({ "#ffffff", "#8cd0f0", "#5cb0e0" }), nil, yaw(r(-0.5, 0.5)), { shadow = false }) end
		-- hull
		box(V(64, 8, 36), V(-4, -5.4, 0), "#c49c64", MAT.WoodPlanks); box(V(64, 7, 34), V(-4, -12.6, 0), "#2c50a0", MAT.WoodPlanks)
		for _, q in { -1, 1 } do
			for x = -32, 24, 4 do box(V(1.6, 2, 0.4), V(x, -5.4, q * 18.1), "#f4f4f4"); box(V(1, 1.3, 0.5), V(x, -5.4, q * 18.2), "#1c1c28") end
			box(V(60, 0.5, 0.7), V(-4, -1.4, q * 18.1), "#ffffff")
			for x = -32, 24, 1.6 do cyl(0.28, 1.6, V(x, 0.1, q * 17.2), "#f8f8f4") end
			box(V(58, 0.35, 0.8), V(-4, 1, q * 17.2), "#a8bc50", MAT.Wood)
		end
		-- the whale's head at the bow
		blob(V(60, 34, 46), V(60, -4, 0), "#dfe9e6"); blob(V(58, 22, 47), V(61, 5, 0), "#ffffff")
		for i = -6, 6 do local z = i * 3.2; blob(V(58.6 * math.sqrt(1 - (z / 24) ^ 2), 32 * math.sqrt(1 - (z / 24) ^ 2), 0.3), V(60, -4.6, z), "#9cb0b0") end
		box(V(1, 4, 40), V(31, 0.8, 0), "#f4f6f4"); for z = -18, 18, 2 do box(V(1.1, 3.4, 0.14), V(30.9, 0.8, z), "#b8c8c8") end
		for _, q in { -1, 1 } do
			blob(V(1.6, 1.6, 0.8), V(48, 7.6, q * 21.6), "#1c2430")
			K.beam(V(31, -8, q * 18.6), V(32, 6, q * 18.6), 1.4, "#f0c838", MAT.Metal); blob(V(2.4, 2.4, 1.6), V(32.4, 7, q * 18.6), "#f0c838", MAT.Metal); box(V(0.7, 6, 0.7), V(30, -3, q * 19.4), "#2c3038", MAT.Metal); box(V(4, 0.7, 0.7), V(30, -5.6, q * 19.4), "#2c3038", MAT.Metal)
		end
		-- masts with furled sails and rigging, outside the side lines
		for _, m in { { 28, -13, 46, 2.2 }, { -33, 13, 44, 2.2 }, { 4, 21, 36, 1.5 }, { 4, -21, 36, 1.5 } } do
			local x, z, h = m[1], m[2], m[3]
			cyl(m[4], h, V(x, h / 2 - 2, z), "#a87040", MAT.Wood); for y = 4, h - 6, 7 do cyl(m[4] * 1.15, 0.6, V(x, y, z), "#d8c090") end
			cyl(m[4] * 2.4, 2, V(x, h * 0.62, z), "#4c5468", MAT.Wood)
			for k, y in { h * 0.5, h * 0.78 } do
				local w = (if z == 0 then 40 else 22) - k * 6
				K.beam(V(x, y, z - w / 2), V(x, y, z + w / 2), 0.7, "#a87040", MAT.Wood)
				for i = 0, 4 do blob(V(2.6, 3.8 + (i % 2), w / 4.4), V(x - 0.8, y - 1.5, z - w / 2 + (i + 0.5) * w / 5), if i % 2 == 0 then "#ffffff" else "#ececf0", nil, nil, { shadow = false }) end
			end
			for _, q in { -1, 1 } do for i = 0, 3 do K.beam(V(x, h * 0.6, z), V(x + (i - 1.5) * 2.4, 0.6, if z == 0 then q * 17 else z + q * 3), 0.1, "#2c2420") end end
		end
		box(V(0.1, 4, 6), V(28, 42, -9.6), "#1c1c24", MAT.Fabric); blob(V(0.3, 1.8, 1.8), V(27.9, 42.2, -9.6), "#ffffff")
		-- stern cabin
		box(V(8, 6, 34), V(-38, 2, 0), "#c8a060", MAT.WoodPlanks); box(V(8.6, 0.8, 35), V(-38, 5.2, 0), "#a8bc50", MAT.Wood); for z = -14, 14, 4 do box(V(0.3, 2.6, 2), V(-33.9, 2.4, z), if z == -2 or z == 2 then "#6a4028" else "#7c4c60", MAT.Wood) end
		for _ = 1, 12 do cyl(1.4, 1.8, V(pick({ r(-31, -25), r(23.4, 28) }), 0, pick({ r(-16, -12), r(12, 16) })), "#9c6438", MAT.Wood) end
		K.clouds(26, 104, 134, 2, 34, 20, { "#ffffff", "#e8f4fc", "#d0e8f8" }, 5)
	end }

-- ------------------------------------------------------------------ The Rumbling reaches the harbour town
local function titan(x, z, s, y, c)
	local rot = K.toward(V(x, 0, z), V(0, 0, z * 0.6))
	local function b(size, o, col) return blob(size * s, V(x, y, z) + rot * (o * s), col or shade(c, r(-0.08, 0.06)), MAT.SmoothPlastic, rot, { shadow = false }) end
	b(V(11, 16, 7), V(0, 4, 0)); b(V(15, 8, 7.4), V(0, 11, 0)); b(V(4.6, 6.4, 5), V(0, 18, -0.6)); b(V(1.8, 0.4, 0.8), V(0, 16.5, -2.7), "#e8c8a8")
	for _, q in { -1, 1 } do b(V(4, 15, 4.4), V(q * 8, 4, 0)); b(V(0.9, 0.6, 0.8), V(q * 1.1, 18.8, -2.9), "#2c0c0c"); b(V(0.7, 12, 0.6), V(q * 2.4, 5.4, -3.3), "#d87c60"); b(V(6, 1.2, 0.8), V(q * 3, 11.6, -3.4), "#d87c60") end
end
M.rumble = { clock = 17.2, bright = 2.1, ambient = "#74607c", out = "#8c7490", top = "#48240c", ground = "#8c8078", floor = "paving", a = "#a8604c", b = "#6c6080", wall = "#a89c90", haze = 0.04, air = "#c8a8b8",
	sky = { stops = { { 0, "#dcb8c8" }, { 0.2, "#a494cc" }, { 0.6, "#6c70b0" }, { 1, "#444c8c" } }, warm = { { 0, "#ffd08c" }, { 0.2, "#ff9c68" }, { 0.5, "#b87ca4" }, { 1, "#4c508c" } }, below = "#8c7c90", az = -0.5, sun = { 12, 14, "#ffe0a0" } },
	build = function()
		box(V(46, 20, 33), V(0, -11.8, 0), "#7c7068", MAT.Slate)
		box(V(292, 0.5, 292), V(0, -22, 0), "#6c5c58", nil, nil, { shadow = false })
		box(V(40, 0.5, 290), V(84, -21.4, 0), "#50589c", nil, nil, { refl = 0.15, shadow = false })
		for i = 0, 8 do box(V(14, 1.2, 3), V(70, -20.8, -56 + i * 14), "#4c4450", nil, nil, { shadow = false }) end
		for i = 1, 120 do -- red roofs going down to the harbour
			local a = i * 2.39996
			local d = 30 + 84 * math.sqrt(i / 120)
			local x, z = math.cos(a) * d, math.sin(a) * d
			if x < 62 then
				local w, h, q = r(6, 9), r(7, 13), yaw(pick({ 0, pi / 2 }))
				box(V(w, h, w), V(x, h / 2 - 22, z), pick({ "#d8c8b0", "#c0a898", "#a89cac", "#b4a080" }), nil, q, { shadow = false })
				for _, u in { 0, pi } do wedge(V(w * 1.1, w * 0.5, w * 0.56), V(x, h - 22 + w * 0.25, z) + q * yaw(u) * V(0, 0, w * 0.27), pick({ "#c4542c", "#a84428", "#d06434" }), nil, q * yaw(u) * yaw(pi)) end
				if i % 3 == 0 then box(V(0.9, 3, 0.9), V(x + w * 0.2, h - 18, z), "#7c4438", nil, nil, { shadow = false }) end
			end
		end
		-- the wall of titans in the steam, and the rib cage behind them
		for i = -6, 6 do titan(112 - math.abs(i) * 2.4, i * 15.5 + r(-2, 2), 1.35 + r(-0.1, 0.14), 2, if i % 2 == 0 then "#a8402c" else "#8c3430") end
		for i = -4, 4 do titan(126, i * 17 + 8, 1.5, 4, "#b87474") end
		local rib = "#6c5c74"
		box(V(3, 60, 3), V(128, 44, 0), rib, nil, nil, { shadow = false }); blob(V(12, 8, 12), V(128, 78, 0), rib, nil, nil, { shadow = false })
		for i = 1, 8 do
			for _, q in { -1, 1 } do
				local prev
				for k = 0, 5 do
					local a = k / 5 * 2.3
					local p = V(128 - math.sin(a) * 6, 84 - i * 1.4 - (1 - math.cos(a)) * (9 + i * 3.4), q * math.sin(a) * (12 + i * 5))
					if prev then K.beam(prev, p, 1.2, rib, nil, { shadow = false }) end
					prev = p
				end
			end
		end
		for i = 1, 46 do K.cloud(V(r(94, 112), r(-20, 4), -84 + i / 46 * 168), r(13, 22), pick({ "#f4dcd4", "#dcc8d8", "#c8b4d0", "#ffe8d0" }), 4) end
		for i = 1, 16 do K.cloud(V(r(108, 122), r(20, 52), r(-90, 90)), r(16, 28), pick({ "#e8c4c4", "#c4acd0", "#f8d4b4" }), 3) end
		K.clouds(14, 112, 130, 30, 60, 17, { "#c8acc8", "#f0c0a8", "#a494c4" }, 3)
		K.particles(V(60, 1, 60), V(6, 8, 0), { tex = "smoke", rate = 5, life = 8, speed = 0.8, size = 0.3, size2 = 0.2, color = "#ffd0a0", glow = 0.4, t = 0.2, spread = 180 })
		for _, q in { -1, 1 } do for _ = 1, 10 do K.rock(V(r(-22, 22), -0.6, q * r(16.8, 18.4)), r(0.6, 2), "#8c8078") end end
	end }

-- ------------------------------------------------------------------ the moon (Fly Me to the Moon event)
M.moon = { clock = 10, bright = 2.2, ambient = "#4c5064", out = "#545a70", top = "#101014", ground = "#7c7e8a", a = "#3c5c9c", b = "#8c5c7c", wall = "#c4c6d0", haze = 0, air = "#05060c",
	sky = { stops = { { 0, "#05060e" }, { 1, "#020308" } }, below = "#05060c", az = 0, stars = 900 },
	build = function()
		local e = K.disc(0.34, rad(18), 40, "#2c74d8", 0, 141)
		for _ = 1, 9 do K.frame(e, r(0.15, 0.6), r(0.15, 0.75), r(0.12, 0.28), r(0.08, 0.2), pick({ "#4ca85c", "#7cb46c", "#c8b478" }), 0.5, r(-40, 40)) end
		for _ = 1, 9 do K.frame(e, r(0.08, 0.5), r(0.1, 0.85), r(0.2, 0.4), 0.03, "#ffffff", 0.5).BackgroundTransparency = 0.35 end
		box(V(292, 0.6, 292), V(0, -1.8, 0), "#8c8e98", MAT.Sand, nil, { shadow = false })
		for i = 1, 30 do local a, d = i / 30 * pi * 2, r(80, 134); blob(V(r(30, 54), r(12, 34), r(24, 40)), V(math.cos(a) * d, -3, math.sin(a) * d), shade("#9496a0", r(-0.2, 0.1)), MAT.Sand, nil, { shadow = false }) end
		for _, q in { { 44, -20, 9 }, { 50, 24, 12 }, { -44, 24, 10 }, { -48, -22, 8 }, { 6, 34, 7 }, { -4, -32, 8 }, { 70, 0, 14 } } do
			for i = 0, 17 do local a = i / 18 * pi * 2; blob(V(q[3] * 0.5, 2.6, q[3] * 0.5), V(q[1] + math.cos(a) * q[3], -1.5, q[2] + math.sin(a) * q[3]), "#a4a6b0", MAT.Sand) end
			cyl(q[3] * 1.8, 0.2, V(q[1], -1.4, q[2]), "#6c6e7a", MAT.Sand)
		end
		for _ = 1, 60 do local a = r(0, 6.28); K.rock(V(math.cos(a) * r(26, 60), -1.2, math.sin(a) * r(18, 50)), r(0.4, 3), "#8c8e98") end
		local c = V(36, 0, -19) -- lander and flag
		cyl(5, 2.4, c + V(0, 2.4, 0), "#d8a840", MAT.Foil); cyl(3.6, 2.6, c + V(0, 4.8, 0), "#d8dae4", MAT.Metal); blob(V(1.6, 1.6, 1.6), c + V(-1.6, 5, 0), "#2c3448", MAT.Glass)
		for i = 0, 3 do local a = i * pi / 2 + 0.78; K.beam(c + V(math.cos(a) * 2, 2, math.sin(a) * 2), c + V(math.cos(a) * 4.4, -1.2, math.sin(a) * 4.4), 0.25, "#c8cad4", MAT.Metal); cyl(1.4, 0.2, c + V(math.cos(a) * 4.4, -1.3, math.sin(a) * 4.4), "#c8cad4", MAT.Metal) end
		cyl(0.12, 5, V(32, 1, 18), "#e8e8f0", MAT.Metal); box(V(0.08, 1.8, 3), V(32, 2.8, 19.6), "#ff5a8c", MAT.Fabric)
	end }
return M
