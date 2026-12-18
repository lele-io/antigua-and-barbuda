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

return M
