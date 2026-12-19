--!nonstrict
-- Builds the court and the current map on each client (maps: Maps.luau, pieces: MapKit.luau) and sets its light. The net stands at x = 0.
local Lighting = game:GetService("Lighting")
local TweenService = game:GetService("TweenService")
local C = require(game:GetService("ReplicatedStorage").Shared.Config)
local Kit = require(script.Parent.MapKit)
local Maps = require(script.Parent.Maps)
local M = {}
local folder, current, scene, hidden
local net = {} -- the mesh and the tape: { part, size, position }

local function rgb(hex) return Color3.fromHex(hex) end
local box, at = Kit.box, Vector3.new

-- Court, net and floor: the same size and place on every map
local function court(L, root)
	local AX, AZ, HL, HW, N = C.ARENA_X, C.ARENA_Z, C.HALF_L, C.HALF_W, C.NET_H
	local flat, mat = { shadow = false }, Enum.Material.SmoothPlastic
	Kit.root = scene
	if L.ground then
		local ground = rgb(L.ground)
		box(at(AX * 2 + 2, 1.6, AZ * 2 + 2), at(0, -0.84, 0), ground, L.floorMat or mat, nil, { refl = L.refl })
		if L.floor == "paving" then
			for x = -22, 20, 3 do for i = 0, 10 do
				local z = -14 + i * 2.8
				if math.abs(x + 1.5) > 9 or math.abs(z) > 5.6 then box(at(2.9, 0.05, 2.7), at(x + 1.5, -0.045, z), Kit.shade(ground, Kit.r(-0.14, 0.08)), mat) end
			end end
		end
		box(at(AX * 2 + 5, 3, AZ * 2 + 5), at(0, -3.2, 0), Kit.shade(ground, -0.25), Enum.Material.Slate)
		for _, s in { -1, 1 } do -- low wall around the play area
			box(at(0.6, 0.7, AZ * 2 + 2), at(s * (AX + 0.7), 0.3, 0), L.wall)
			box(at(AX * 2 + 2, 0.7, 0.6), at(0, 0.3, s * (AZ + 0.7)), L.wall)
			if L.trim then
				box(at(0.12, 0.08, AZ * 2 + 2), at(s * (AX + 0.4), 0.69, 0), L.trim, Enum.Material.Neon)
				box(at(AX * 2 + 2, 0.08, 0.12), at(0, 0.69, s * (AZ + 0.4)), L.trim, Enum.Material.Neon)
			end
		end
	end
	Kit.root = root
	for _, s in { -1, 1 } do box(at(HL + 1, 0.06, HW * 2 + 2), at(s * (HL + 1) / 2, -0.032, 0), if s < 0 then L.a else L.b, mat) end
	local line, w, post = L.line or "#fcf5e0", 0.08, L.post or "#4a3f3a"
	local function ln(x, z, sx, sz) box(at(sx, 0.02, sz), at(x, 0.006, z), line, mat, nil, flat) end
	for _, s in { -1, 1 } do
		ln(s * HL, 0, w, HW * 2 + w); ln(0, s * HW, HL * 2 + w, w)
		ln(s * 1.98, 0, w, HW * 2); ln(0, s * (HW - 0.7), HL * 2, w); ln(s * (HL - 0.76), 0, w, HW * 2)
		ln(s * (1.98 + HL) / 2, 0, HL - 1.98, w)
		Kit.cyl(0.16, N + 0.1, at(0, (N + 0.1) / 2, s * (HW + 0.3)), post, Enum.Material.Metal)
		if L.postCap then
			Kit.cyl(0.5, 0.2, at(0, 0.1, s * (HW + 0.3)), post, Enum.Material.Metal); Kit.cyl(0.32, 0.3, at(0, 0.32, s * (HW + 0.3)), post, Enum.Material.Metal)
			Kit.cyl(0.28, 0.12, at(0, 1.1, s * (HW + 0.3)), post, Enum.Material.Metal); Kit.blob(at(0.3, 0.46, 0.3), at(0, N + 0.28, s * (HW + 0.3)), "#f0b850", Enum.Material.Metal)
		end
	end
	net = {}
	local function strand(...) local p = Kit.box(...); table.insert(net, { p, p.Size, p.Position }); return p end
	strand(at(0.03, 0.82, HW * 2 + 0.5), at(0, N - 0.45, 0), "#f7f0db", mat, nil, { t = 0.68 })
	strand(at(0.06, 0.09, HW * 2 + 0.6), at(0, N - 0.04, 0), "#fffdf4", mat)
	for i = 0, 40 do strand(at(0.03, 0.8, 0.014), at(0, N - 0.45, -HW + i * HW / 20), "#f4ecd8", mat, nil, { t = 0.35, shadow = false }) end
	for i = 1, 5 do strand(at(0.03, 0.014, HW * 2 + 0.5), at(0, N - 0.06 - i * 0.14, 0), "#f4ecd8", mat, nil, { t = 0.35, shadow = false }) end
	Kit.root = scene
	if L.night or L.floods then
		for _, x in { -1, 1 } do for _, z in { -1, 1 } do
			local pos = at(x * 12, 11, z * 15.6)
			if not L.indoor then Kit.cyl(0.25, 11, at(pos.X, 5.5, pos.Z), "#3a3844", Enum.Material.Metal) end
			local lamp = box(at(1.6, 0.8, 0.3), pos, L.lamp, Enum.Material.Neon, CFrame.lookAt(pos, at(x * 4, 0, 0)).Rotation)
			local spot = Kit.light(lamp, L.lamp, 30, 1.1 * (L.lampK or 1), "SpotLight")
			spot.Face, spot.Angle, spot.Shadows = Enum.NormalId.Front, 115, x == z
		end end
	end
end

function M.build(name)
	name = if Maps[name or ""] then name else "court"
	local key = name .. C.COURT
	if current == key then return end
	current = key
	if folder then folder:Destroy() end
	local L = Maps[name]
	local root = Instance.new("Folder")
	root.Name = "Arena"
	scene, hidden = Instance.new("Folder"), false
	scene.Name = "Scene"
	Kit.begin(scene, 7)
	if not L.noCourt then court(L, root) end
	Kit.root = scene
	if L.sky then Kit.sky(L.sky) end
	L.build()
	scene.Parent = root
	root.Parent = workspace
	folder = root
	M.tint(L)
end
-- A domain covers the map: everything but the court and the net goes away
function M.hide(on)
	if hidden == on or not scene then return end
	hidden = on
	scene.Parent = if on then nil else folder
end
-- Mugetsu cuts the net down to 62% of its height
function M.cutNet(on)
	local k = if on then 0.62 else 1
	for _, q in net do
		q[1].Size = if q[2].Y > 1 then Vector3.new(q[2].X, q[2].Y * k, q[2].Z) else q[2]
		q[1].Position = Vector3.new(q[3].X, q[3].Y * k, q[3].Z)
	end
end
function M.retint() M.tint(Maps[current]) end
local function effect(class, name, props)
	local o = Lighting:FindFirstChild(name) or Instance.new(class)
	o.Name = name
	for k, v in props do o[k] = v end
	o.Parent = Lighting
end
function M.tint(L)
	local night = L.night == true
	Lighting.ClockTime, Lighting.GeographicLatitude = L.clock, L.lat or 32
	Lighting.Brightness, Lighting.ExposureCompensation = L.bright, L.exposure or (if night then 0.25 else 0)
	Lighting.Ambient, Lighting.OutdoorAmbient, Lighting.ColorShift_Top = rgb(L.ambient), rgb(L.out), rgb(L.top)
	Lighting.ColorShift_Bottom = if L.bottom then rgb(L.bottom) else Color3.new(0, 0, 0)
	Lighting.EnvironmentDiffuseScale, Lighting.EnvironmentSpecularScale = L.envD or 0.35, L.envS or 0.4
	Lighting.ShadowSoftness, Lighting.GlobalShadows = L.soft or 0.25, true
	local air = rgb(L.air)
	local A = L.atm or {}
	effect("Atmosphere", "RallyAir", { Density = L.haze, Offset = A.offset or 0, Color = air, Decay = if A.decay then rgb(A.decay) else air, Glare = A.glare or 0, Haze = A.haze or 0 })
	local rays = Lighting:FindFirstChild("RallyRays")
	if L.rays then effect("SunRaysEffect", "RallyRays", { Intensity = L.rays[1], Spread = L.rays[2] }) elseif rays then rays:Destroy() end
	effect("BloomEffect", "RallyBloom", { Intensity = L.bloom or 0.3, Size = L.bloomSize or 22, Threshold = L.bloomAt or 1.8 })
	effect("ColorCorrectionEffect", "RallyGrade", { Saturation = L.sat or 0.02, Contrast = L.contrast or 0.04, TintColor = if L.grade then rgb(L.grade) else Color3.new(1, 1, 1) })
end

-- A coloured wash over the world while an awakening runs
local wash
function M.wash(color)
	if not wash then
		wash = Instance.new("ColorCorrectionEffect")
		wash.Parent = Lighting
	end
	local goal = if color then { TintColor = Color3.new(1, 1, 1):Lerp(color, 0.28), Contrast = 0.12, Saturation = 0.1 } else { TintColor = Color3.new(1, 1, 1), Contrast = 0, Saturation = 0 }
	TweenService:Create(wash, TweenInfo.new(0.5), goal):Play()
end
return M
