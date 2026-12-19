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
}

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
M.TOON_UPLOADED = {}
local toonCache = {}

-- preview only: EditableImages share one memory budget, so most textures are shown at half size (the uploaded PNGs keep full size)
-- flat ground: Fabric (rough) shows no sun glare; Plastic elsewhere (Fabric's weave would show on walls up close)
local FLAT = { PlazaFloor = true, Court = true }
local FULL_TEX = { PlazaFloor = true, Court = true, Shrine = true }
local function toonImage(t, name)
	local raw = Encoding:DecompressBuffer(Encoding:Base64Decode(buffer.fromstring(t.z)), Enum.CompressionAlgorithm.Zstd)
	local w, h = t.w, t.h
	-- far or small things (back islands, clouds, rubble, walls, bushes, boulders): 256 px is plenty at their screen size
	local cap = if FULL_TEX[name] then 4096 elseif string.match(name, "^Back") or string.match(name, "^Cloud") or string.match(name, "^Rubble")
		or string.match(name, "^Wall") or string.match(name, "^Bush") or string.match(name, "^Boulder") then 256 else 512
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
			if q.k ~= "tex" and string.sub(q.k, 1, 4) ~= "glow" then em:SetFaceColors(id, { cid[a], cid[b], cid[c] }) end -- corner colours multiply the texture / Neon colour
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
	for i, q in ipairs(list) do
		local part, centre, mesh
		if q.id then
			local ok, r = pcall(AssetService.CreateMeshPartAsync, AssetService, Content.fromUri(q.id), { CollisionFidelity = Enum.CollisionFidelity.Box })
			if ok then
				part, centre = r, Vector3.new(q.at[1], q.at[2], q.at[3]) * S
				part.Size = Vector3.new(q.size[1], q.size[2], q.size[3]) * S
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
			local glow = string.sub(q.k, 1, 4) == "glow"
			local look = if glow then LOOK.glow else LOOK[q.k] or LOOK.rock
			part.Color, part.Material = if glow and q.c then Color3.new(q.c[1], q.c[2], q.c[3]) else Color3.new(1, 1, 1), look.mat
			if look.t then part.Transparency = look.t end
			if look.noShadow then part.CastShadow = false end
		end
		table.insert(c.pieces, { part = part, centre = centre, kind = q.k, mesh = mesh })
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
			part.CFrame = at * CFrame.new(p.centre * k)
			part.Parent = model
		end
	end)
	return model
end

return M
