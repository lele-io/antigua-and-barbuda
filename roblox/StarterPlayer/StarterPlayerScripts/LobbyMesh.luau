--!nonstrict
-- Models made in Blender (C:/RobloxProject/models/lobby_islands.py, export_luau) shown as MeshParts.
-- Each model is a module in ReplicatedStorage.LobbyMeshes: pieces with a surface kind, a box in metres and the corners
-- (position u16 x3, normal u8 x3, colour 5:5:5) plus triangles (u16 x3), base64. Colours are baked into the corners.
-- Each piece is decoded once into a fixed-size EditableMesh; every copy in the world shares it.
-- When the meshes are uploaded (the owner imports lobby_islands.glb once), UPLOADED maps a piece to its mesh id and no
-- EditableMesh is made for it.
local AssetService = game:GetService("AssetService")
local RS = game:GetService("ReplicatedStorage")
local C = require(RS.Shared.Config)
local S = C.STUDS
local M = {}
M.UPLOADED = {} -- ["IslandArch/1"] = "rbxassetid://..."

local B64 = {}
do
	local a = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
	for i = 1, 64 do B64[string.byte(a, i)] = i - 1 end
end
local function unbase64(s: string): buffer
	local n = #s
	local pad = (if string.byte(s, n) == 61 then 1 else 0) + (if string.byte(s, n - 1) == 61 then 1 else 0)
	local out = buffer.create(n // 4 * 3 - pad)
	local o = 0
	for i = 1, n, 4 do
		local a, b, c, d = string.byte(s, i, i + 3)
		local v = B64[a] * 262144 + B64[b] * 4096 + (B64[c] or 0) * 64 + (B64[d] or 0)
		buffer.writeu8(out, o, v // 65536)
		if c ~= 61 then buffer.writeu8(out, o + 1, (v // 256) % 256) end
		if d ~= 61 then buffer.writeu8(out, o + 2, v % 256) end
		o += 3
	end
	return out
end

local LOOK = {
	rock = { mat = Enum.Material.SmoothPlastic },
	soft = { mat = Enum.Material.SmoothPlastic },
	glow = { mat = Enum.Material.Neon, noShadow = true },
	water = { mat = Enum.Material.SmoothPlastic, t = 0.22, noShadow = true },
	fall = { mat = Enum.Material.SmoothPlastic, t = 0.06, noShadow = true }, -- toon waterfall stripes
	line = { mat = Enum.Material.SmoothPlastic, noShadow = true }, -- court lines: plain paint (Fabric's weave showed as dark dots)
	crystal = { mat = Enum.Material.Glass, t = 0.25, noShadow = true },
	sign = { mat = Enum.Material.SmoothPlastic }, -- plain boards: IslandGuide puts the words on them
	vc = { mat = Enum.Material.Plastic }, -- Storybook preview of a decimated model: its toon texture baked into per-face colours
	ink = { mat = Enum.Material.SmoothPlastic, noShadow = true }, -- inverted-hull outline shell (summon dais / arch, models/summon_cine.py)
}
-- Storybook island (models/export/island2): every glow, crystal and portal piece is Neon in its own colour; waterfalls 0.3 see-through
local NEON = { glow = true, crystal = true, portal = true }
local I2_FALL_T = 0.3

local cache = {} -- model name -> { pieces = { { part = template MeshPart, centre = Vector3 (studs), kind } }, ready = bool }

local function buildPiece(q)
	local raw = unbase64(q.b)
	local n, f = q.v, q.f
	local lo, sz = Vector3.new(q.lo[1], q.lo[2], q.lo[3]), Vector3.new(q.s[1], q.s[2], q.s[3])
	local centre = (lo + sz / 2) * S
	local em = AssetService:CreateEditableMesh()
	if not em then return nil end
	-- corners share positions, normals and colours (flat shading would otherwise triple the vertices)
	local vid, nid, cid = table.create(n), table.create(n), table.create(n)
	local vk, nk, ck = {}, {}, {}
	local oN, oC, oF = n * 6, n * 9, n * 11
	for i = 0, n - 1 do
		local x, y, z = buffer.readu16(raw, i * 6), buffer.readu16(raw, i * 6 + 2), buffer.readu16(raw, i * 6 + 4)
		local key = (x * 65536 + y) * 65536 + z
		local v = vk[key]
		if not v then
			v = em:AddVertex((lo + sz * Vector3.new(x, y, z) / 65535) * S - centre)
			vk[key] = v
		end
		vid[i + 1] = v
		local a, b, c = buffer.readu8(raw, oN + i * 3), buffer.readu8(raw, oN + i * 3 + 1), buffer.readu8(raw, oN + i * 3 + 2)
		local nkey = (a * 256 + b) * 256 + c
		local nn = nk[nkey]
		if not nn then
			local nv = Vector3.new(a - 128, b - 128, c - 128)
			nn = em:AddNormal(if nv.Magnitude > 0 then nv.Unit else Vector3.yAxis)
			nk[nkey] = nn
		end
		nid[i + 1] = nn
		local col = buffer.readu16(raw, oC + i * 2)
		local cc = ck[col]
		if not cc then
			cc = em:AddColor(Color3.new((col // 1024) % 32 / 31, (col // 32) % 32 / 31, col % 32 / 31), 1)
			ck[col] = cc
		end
		cid[i + 1] = cc
		if i % 4000 == 3999 then task.wait() end
	end
	for i = 0, f - 1 do
		local a, b, c = buffer.readu16(raw, oF + i * 6) + 1, buffer.readu16(raw, oF + i * 6 + 2) + 1, buffer.readu16(raw, oF + i * 6 + 4) + 1
		if vid[a] ~= vid[b] and vid[b] ~= vid[c] and vid[a] ~= vid[c] then
			local id = em:AddFace(vid[a], vid[b], vid[c])
			em:SetFaceNormals(id, { nid[a], nid[b], nid[c] })
			em:SetFaceColors(id, { cid[a], cid[b], cid[c] })
		end
		if i % 4000 == 3999 then task.wait() end
	end
	local fixed = AssetService:CreateEditableMeshAsync(Content.fromObject(em), { FixedSize = true })
	em:Destroy()
	if not fixed then return nil end
	local part = AssetService:CreateMeshPartAsync(Content.fromObject(fixed), { CollisionFidelity = Enum.CollisionFidelity.Box, RenderFidelity = Enum.RenderFidelity.Precise })
	return part, centre, fixed
end

local busy = false
local function load(name)
	local c = cache[name]
	if c then
		while not c.ready do task.wait() end
		return c
	end
	c = { pieces = {}, ready = false }
	cache[name] = c
	while busy do task.wait() end
	busy = true
	local data = require(RS.LobbyMeshes[name])
	for i, q in data do
		local id = M.UPLOADED[name .. "/" .. i]
		local part, centre, mesh
		if id then
			part = AssetService:CreateMeshPartAsync(Content.fromUri(id), { CollisionFidelity = Enum.CollisionFidelity.Box })
			centre = (Vector3.new(q.lo[1], q.lo[2], q.lo[3]) + Vector3.new(q.s[1], q.s[2], q.s[3]) / 2) * S
		else
			local ok, a, b, m = pcall(buildPiece, q)
			if ok and a then part, centre, mesh = a, b, m else warn("[LobbyMesh] could not build", name, i, if ok then "memory budget" else a) end
		end
		if not part then continue end
		local look = LOOK[q.k] or LOOK.rock
		part.Anchored, part.CanCollide, part.CanTouch, part.CanQuery = true, false, false, false
		part.Material, part.Color = look.mat, Color3.new(1, 1, 1)
		if look.t then part.Transparency = look.t end
		if look.noShadow then part.CastShadow = false end
		table.insert(c.pieces, { part = part, centre = centre, kind = q.k, mesh = mesh })
	end
	busy = false
	c.ready = true
	return c
end

-- Puts a copy of a model at a CFrame given in metres (the game's map units), scaled (number or Vector3).
-- Runs in its own thread; returns a Model that fills in when the meshes are ready.
function M.place(name: string, cf: CFrame, scale, parent: Instance?)
	local model = Instance.new("Model")
	model.Name = name
	model.Parent = parent
	local k = if typeof(scale) == "Vector3" then scale else Vector3.one * (scale or 1)
	task.spawn(function()
		local c = load(name)
		if not model.Parent then return end
		local at = CFrame.new(cf.Position * S) * cf.Rotation
		for _, p in c.pieces do
			local part = p.part:Clone()
			part.Size = p.part.Size * k
			part.CFrame = at * CFrame.new(p.centre * k)
			part.Parent = model
		end
	end)
	return model
end

-- ------------------------------------------------------------------ toon models (C:/RobloxProject/models/lobby_toon.py, spec docs/specs/lobby_toon.md)
-- Modules in ReplicatedStorage.LobbyToon: pieces k = "tex" (baked toon colour texture), "ink" (inverted-hull outline, ink colour),
-- "net" (thin strands, plain corner colours). Corners: position u16 x3, normal u8 x3, uv u16 x2, colour 5:5:5; then triangles u16 x3.
-- tex = { w, h, z = base64(zstd(RGBA8 rows)) } shown through an EditableImage until the owner imports the .glb + PNG once
-- TOON_UPLOADED[name] = { tex = image id, parts = { { id = mesh id, k = kind, c = { r, g, b }, at = { x, y, z }, size = { x, y, z } } } }:
-- at / size in metres (imported with Scale unit = Studs, so the numbers are the .glb's metres), written by the command line in
-- models/export/lobby_toon/IMPORT.md. Uploaded models never touch the EditableMesh budget.
local Encoding = game:GetService("EncodingService")
local INK = Color3.fromRGB(43, 32, 51)
-- Storybook island, uploaded by the owner 2026-12-19 (Import 3D, Scale Unit Stud, scene position on). turn = the importer turned the
-- meshes 180 degrees about Y (glTF front +Z vs Roblox front -Z): the game turns them back (centre x, z negated, part yawed 180).
M.TOON_UPLOADED = {
	I2Board = { turn = true, tex = "rbxassetid://128844835101220", parts = {
		{ id = "rbxassetid://104845701849674", k = "sign", at = { 6.600, 2.200, -2.200 }, size = { 1.840, 2.400, 1.380 } },
		{ id = "rbxassetid://125865570847312", k = "ink", at = { 6.595, 2.375, -2.276 }, size = { 6.302, 4.838, 6.213 } },
		{ id = "rbxassetid://100879581777663", k = "tex", at = { 6.594, 2.385, -2.281 }, size = { 6.214, 4.770, 6.130 } },
		{ id = "rbxassetid://91408131475855", k = "glow", at = { 5.760, 1.520, -3.320 }, size = { 4.220, 0.520, 3.320 } },
	} },
	I2Court = { turn = true, tex = "rbxassetid://130401177305021", parts = {
		{ id = "rbxassetid://90723593589841", k = "glow", at = { -8.500, 1.720, -3.250 }, size = { 8.241, 0.520, 13.332 } },
		{ id = "rbxassetid://78933279014944", k = "ink", at = { -8.500, 1.275, -3.250 }, size = { 8.890, 2.718, 14.520 } },
		{ id = "rbxassetid://86425692926888", k = "tex", at = { -8.500, 1.275, -3.250 }, size = { 8.796, 2.630, 14.429 } },
		{ id = "rbxassetid://98197714474695", k = "net", at = { -8.500, 1.349, -3.250 }, size = { 5.094, 0.811, 0.474 } },
	} },
	I2Falls = { turn = true, tex = nil, parts = {
		{ id = "rbxassetid://73986224940720", k = "fall", at = { 9.062, -2.950, 13.685 }, size = { 278.368, 42.000, 243.627 } },
	} },
	I2Green = { turn = true, tex = "rbxassetid://133955043326068", parts = { -- petals painted pink + padded (fixed\I2Green_petals.png); imported one 88823384438081 had them black
		{ id = "rbxassetid://138720200816986", k = "ink", at = { 0.853, 0.350, 5.209 }, size = { 21.675, 1.165, 4.898 } },
		{ id = "rbxassetid://120398925980829", k = "tex", at = { 0.055, 4.956, -0.082 }, size = { 35.138, 16.858, 35.160 } },
		{ id = "rbxassetid://84027077458905", k = "tex", at = { 0.055, 4.956, -0.082 }, size = { 35.138, 16.858, 35.160 } },
	} },
	I2Island = { turn = true, tex = "rbxassetid://72553823751911", parts = {
		{ id = "rbxassetid://74664277477767", k = "ink", at = { 0.001, -14.470, -0.052 }, size = { 35.471, 29.185, 35.729 } },
		{ id = "rbxassetid://92778939587766", k = "tex", at = { 0.009, -14.500, -0.067 }, size = { 35.265, 29.000, 35.435 } },
	} },
	I2Islets = { turn = true, tex = "rbxassetid://134185619664803", parts = {
		{ id = "rbxassetid://94628686761530", k = "ink", at = { 13.345, -1.265, 84.223 }, size = { 226.109, 33.410, 121.933 } },
		{ id = "rbxassetid://133152792777242", k = "ink", at = { 8.847, 0.485, 2.223 }, size = { 290.652, 45.776, 239.891 } },
		{ id = "rbxassetid://114928981866172", k = "ink", at = { 8.967, 0.156, 13.769 }, size = { 290.413, 45.117, 262.841 } },
		{ id = "rbxassetid://114790530106126", k = "tex", at = { 13.298, -1.326, 84.208 }, size = { 226.015, 33.334, 121.778 } },
		{ id = "rbxassetid://127843455069937", k = "tex", at = { 8.871, 0.424, 2.177 }, size = { 290.525, 45.698, 239.796 } },
		{ id = "rbxassetid://118836639427313", k = "tex", at = { 8.969, 0.105, 13.769 }, size = { 290.237, 45.060, 262.655 } },
	} },
	I2Plaza = { turn = true, tex = "rbxassetid://140449757123187", parts = {
		{ id = "rbxassetid://108548072818739", k = "tex", at = { 0.246, -0.017, -2.305 }, size = { 33.524, 0.189, 28.232 } },
	} },
	I2Shrine = { turn = true, tex = "rbxassetid://72514746113099", parts = {
		{ id = "rbxassetid://86884921754813", k = "crystal", at = { 0.000, 13.724, 9.475 }, size = { 6.735, 7.683, 0.873 } },
		{ id = "rbxassetid://135991749033992", k = "ink", at = { 0.000, 7.595, 8.096 }, size = { 20.161, 15.285, 15.263 } },
		{ id = "rbxassetid://72010217384227", k = "tex", at = { 0.000, 7.586, 8.119 }, size = { 20.100, 15.172, 15.162 } },
		{ id = "rbxassetid://126804835984528", k = "glow", at = { 0.000, 8.701, 5.923 }, size = { 8.040, 14.343, 9.937 } },
		{ id = "rbxassetid://93122541062675", k = "portal", at = { 0.000, 7.387, 9.550 }, size = { 4.950, 7.785, 0.001 } },
	} },
	I2Spires = { turn = true, tex = "rbxassetid://116443164236632", parts = {
		{ id = "rbxassetid://135023975483201", k = "ink", at = { -8.696, -22.328, 115.717 }, size = { 360.922, 46.310, 156.127 } },
		{ id = "rbxassetid://100230674832379", k = "tex", at = { -8.696, -22.326, 115.710 }, size = { 360.740, 46.145, 155.948 } },
	} },
	I2Stalls = { turn = true, tex = "rbxassetid://127401621470880", parts = {
		{ id = "rbxassetid://103631772723461", k = "ink", at = { 7.907, 1.440, -7.108 }, size = { 11.271, 2.848, 12.075 } },
		{ id = "rbxassetid://71110182965003", k = "tex", at = { 7.912, 1.480, -7.142 }, size = { 11.188, 2.840, 12.055 } },
		{ id = "rbxassetid://117872616802129", k = "sign", at = { 7.249, 2.570, -6.527 }, size = { 7.778, 0.500, 8.638 } },
	} },
	I2Tree = { turn = true, tex = "rbxassetid://103401571042344", parts = {
		{ id = "rbxassetid://119597339146942", k = "ink", at = { 7.103, 7.682, 7.266 }, size = { 11.141, 16.461, 10.965 } },
		{ id = "rbxassetid://139753535613278", k = "ink", at = { 8.667, 7.524, 5.596 }, size = { 9.471, 16.144, 12.502 } },
		{ id = "rbxassetid://87431066402998", k = "tex", at = { 7.104, 7.683, 7.265 }, size = { 11.041, 16.361, 10.866 } },
		{ id = "rbxassetid://74742934753921", k = "tex", at = { 8.666, 7.524, 5.596 }, size = { 9.373, 16.044, 12.408 } },
	} },
	I2Wall = { turn = true, tex = "rbxassetid://74073535073306", parts = {
		{ id = "rbxassetid://101012712588800", k = "ink", at = { 0.071, 0.483, -0.051 }, size = { 34.899, 1.040, 35.133 } },
		{ id = "rbxassetid://98823198131430", k = "tex", at = { 0.074, 0.477, -0.052 }, size = { 34.816, 0.970, 35.034 } },
	} },
}
local toonCache = {}

-- preview only: EditableImages share one memory budget, so most textures are shown at half size (the uploaded PNGs keep full size)
-- flat ground: Fabric (rough) shows no sun glare; Plastic elsewhere (Fabric's weave would show on walls up close)
local FLAT = { PlazaFloor = true, Court = true, I2Plaza = true }
local FULL_TEX = { PlazaFloor = true, Court = true, Shrine = true, I2Plaza = true, I2Shrine = true }
local function toonImage(t, name)
	local raw = Encoding:DecompressBuffer(Encoding:Base64Decode(buffer.fromstring(t.z)), Enum.CompressionAlgorithm.Zstd)
	local w, h = t.w, t.h
	-- far or small things (back islands, clouds, rubble, walls, bushes, boulders): 256 px is plenty at their screen size
	local cap = if FULL_TEX[name] then 4096 elseif string.match(name, "^Back") or string.match(name, "^Cloud") or string.match(name, "^Rubble")
		or string.match(name, "^Wall") or string.match(name, "^Bush") or string.match(name, "^Boulder")
		or name == "I2Islets" or name == "I2Spires" or name == "I2Stalls" or name == "I2Board" then 256 else 512
	while w > cap do -- 2x2 box down
		local w2, h2 = w // 2, h // 2
		local out = buffer.create(w2 * h2 * 4)
		for y = 0, h2 - 1 do
			local r0, r1 = (y * 2) * w * 4, (y * 2 + 1) * w * 4
			for x = 0, w2 - 1 do
				local a, b = r0 + x * 8, r1 + x * 8
				local o = (y * w2 + x) * 4
				for c = 0, 2 do
					buffer.writeu8(out, o + c, (buffer.readu8(raw, a + c) + buffer.readu8(raw, a + 4 + c) + buffer.readu8(raw, b + c) + buffer.readu8(raw, b + 4 + c)) // 4)
				end
				buffer.writeu8(out, o + 3, 255)
			end
			if y % 64 == 63 then task.wait() end
		end
		raw, w, h = out, w2, h2
	end
	local img = AssetService:CreateEditableImage({ Size = Vector2.new(w, h) })
	if not img then error("image budget") end
	img:WritePixelsBuffer(Vector2.zero, img.Size, raw)
	return img
end

local function toonPiece(q)
	local raw = Encoding:Base64Decode(buffer.fromstring(q.b))
	local n, f = q.v, q.f
	local lo, sz = Vector3.new(q.lo[1], q.lo[2], q.lo[3]), Vector3.new(q.s[1], q.s[2], q.s[3])
	local centre = (lo + sz / 2) * S
	local em = AssetService:CreateEditableMesh()
	if not em then return nil end
	local vid, nid, uid, cid = table.create(n), table.create(n), table.create(n), table.create(n)
	local vk, nk, uk, ck = {}, {}, {}, {}
	local oN, oU, oC, oF = n * 6, n * 9, n * 13, n * 15
	for i = 0, n - 1 do
		local x, y, z = buffer.readu16(raw, i * 6), buffer.readu16(raw, i * 6 + 2), buffer.readu16(raw, i * 6 + 4)
		local key = (x * 65536 + y) * 65536 + z
		local v = vk[key]
		if not v then
			v = em:AddVertex((lo + sz * Vector3.new(x, y, z) / 65535) * S - centre)
			vk[key] = v
		end
		vid[i + 1] = v
		local a, b, c = buffer.readu8(raw, oN + i * 3), buffer.readu8(raw, oN + i * 3 + 1), buffer.readu8(raw, oN + i * 3 + 2)
		local nkey = (a * 256 + b) * 256 + c
		local nn = nk[nkey]
		if not nn then
			local nv = Vector3.new(a - 128, b - 128, c - 128)
			nn = em:AddNormal(if nv.Magnitude > 0 then nv.Unit else Vector3.yAxis)
			nk[nkey] = nn
		end
		nid[i + 1] = nn
		local u, w = buffer.readu16(raw, oU + i * 4), buffer.readu16(raw, oU + i * 4 + 2)
		local ukey = u * 65536 + w
		local uu = uk[ukey]
		if not uu then
			uu = em:AddUV(Vector2.new(u / 65535, 1 - w / 65535)) -- Blender UV v runs up, Roblox down
			uk[ukey] = uu
		end
		uid[i + 1] = uu
		local col = buffer.readu16(raw, oC + i * 2)
		local cc = ck[col]
		if not cc then
			cc = em:AddColor(Color3.new((col // 1024) % 32 / 31, (col // 32) % 32 / 31, col % 32 / 31), 1)
			ck[col] = cc
		end
		cid[i + 1] = cc
		if i % 4000 == 3999 then task.wait() end
	end
	for i = 0, f - 1 do
		local a, b, c = buffer.readu16(raw, oF + i * 6) + 1, buffer.readu16(raw, oF + i * 6 + 2) + 1, buffer.readu16(raw, oF + i * 6 + 4) + 1
		if vid[a] ~= vid[b] and vid[b] ~= vid[c] and vid[a] ~= vid[c] then
			local id = em:AddFace(vid[a], vid[b], vid[c])
			em:SetFaceNormals(id, { nid[a], nid[b], nid[c] })
			em:SetFaceUVs(id, { uid[a], uid[b], uid[c] })
			if q.k ~= "tex" and string.sub(q.k, 1, 4) ~= "glow" and not NEON[q.k] then em:SetFaceColors(id, { cid[a], cid[b], cid[c] }) end -- corner colours multiply the texture / Neon colour
		end
		if i % 4000 == 3999 then task.wait() end
	end
	local fixed = AssetService:CreateEditableMeshAsync(Content.fromObject(em), { FixedSize = true })
	em:Destroy()
	if not fixed then return nil end
	local part = AssetService:CreateMeshPartAsync(Content.fromObject(fixed), { CollisionFidelity = Enum.CollisionFidelity.Box, RenderFidelity = Enum.RenderFidelity.Precise })
	return part, centre, fixed
end

local function loadToon(name)
	local c = toonCache[name]
	if c then
		while not c.ready do task.wait() end
		return c
	end
	c = { pieces = {}, ready = false }
	toonCache[name] = c
	while busy do task.wait() end
	busy = true
	local data = require(RS.LobbyToon[name])
	local up = M.TOON_UPLOADED[name]
	local img
	if data.tex and not (up and up.tex) then
		local ok, r = pcall(toonImage, data.tex, name)
		if ok then img = r else warn("[LobbyMesh] texture", name, r) end
	end
	local list = if up and up.parts then up.parts else data
	local colourOf = {} -- uploaded pieces carry no corner colours: glow / crystal / portal take theirs from the preview piece of the same kind
	for _, d in ipairs(data) do if d.c and not colourOf[d.k] then colourOf[d.k] = d.c end end
	for i, q in ipairs(list) do
		if q.id and not q.c then q.c = colourOf[q.k] end
		local part, centre, mesh, turn
		if q.id then
			local ok, r = pcall(AssetService.CreateMeshPartAsync, AssetService, Content.fromUri(q.id), { CollisionFidelity = Enum.CollisionFidelity.Box })
			if ok then
				part, centre = r, Vector3.new(q.at[1], q.at[2], q.at[3]) * S
				part.Size = Vector3.new(q.size[1], q.size[2], q.size[3]) * S
				if up.turn then centre, turn = Vector3.new(-centre.X, centre.Y, -centre.Z), CFrame.Angles(0, math.pi, 0) end
			else warn("[LobbyMesh] uploaded mesh", name, i, r) end
		else
			local ok, a, b, m = pcall(toonPiece, q)
			if ok and a then part, centre, mesh = a, b, m else warn("[LobbyMesh] could not build", name, i, if ok then "memory budget" else a) end
		end
		if not part then continue end
		part.Anchored, part.CanCollide, part.CanTouch, part.CanQuery = true, false, false, false
		part.Material = Enum.Material.SmoothPlastic
		if q.k == "tex" then
			part.Color = Color3.new(1, 1, 1)
			-- Plastic, not SmoothPlastic: SmoothPlastic put a sun hotspot on the flat court and floor. (SurfaceAppearance maps are
			-- plugin-only, so the shipped place file carries SurfaceAppearance + a white roughness map instead: tools/build_place.py)
			part.Material = if FLAT[name] then Enum.Material.Fabric else Enum.Material.Plastic
			local map = if up and up.tex then Content.fromUri(up.tex) elseif img then Content.fromObject(img) else nil
			if map then part.TextureContent = map end
		elseif q.k == "ink" then
			part.Color, part.CastShadow = INK, false
		else -- net strands, glow (lantern cores, crystals), water: plain corner colours
			local glow = string.sub(q.k, 1, 4) == "glow" or (NEON[q.k] and string.sub(name, 1, 2) == "I2")
			local look = if glow then LOOK.glow else LOOK[q.k] or LOOK.rock
			part.Color, part.Material = if glow and q.c then Color3.new(q.c[1], q.c[2], q.c[3]) else Color3.new(1, 1, 1), look.mat
			if look.t then part.Transparency = look.t end
			if q.k == "fall" and string.sub(name, 1, 2) == "I2" then part.Transparency = I2_FALL_T end
			if look.noShadow then part.CastShadow = false end
		end
		part.Name = name .. "__" .. q.k -- Alive / the portal swirl find pieces by name
		table.insert(c.pieces, { part = part, centre = centre, kind = q.k, mesh = mesh, turn = turn })
	end
	busy = false
	c.ready = true
	return c
end

-- Same as place(), for the toon models. Their coordinates are already in the lobby's frame, so cf is usually CFrame.identity.
function M.placeToon(name: string, cf: CFrame, scale, parent: Instance?)
	local model = Instance.new("Model")
	model.Name = name
	model.Parent = parent
	local k = if typeof(scale) == "Vector3" then scale else Vector3.one * (scale or 1)
	task.spawn(function()
		local c = loadToon(name)
		if not model.Parent then return end
		local at = CFrame.new(cf.Position * S) * cf.Rotation
		for _, p in c.pieces do
			local part = p.part:Clone()
			part.Size = p.part.Size * k
			part.CFrame = at * CFrame.new(p.centre * k) * (p.turn or CFrame.identity)
			part.Parent = model
		end
	end)
	return model
end

return M
