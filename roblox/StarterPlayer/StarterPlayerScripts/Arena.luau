--!nonstrict
-- Builds the court and the current map on each client (maps: Maps.luau, pieces: MapKit.luau) and sets its light. The net stands at x = 0.
local Lighting = game:GetService("Lighting")
local TweenService = game:GetService("TweenService")
local C = require(game:GetService("ReplicatedStorage").Shared.Config)
local Kit = require(script.Parent.MapKit)
local Maps = require(script.Parent.Maps)
local M = {}
local folder, current

local function rgb(hex) return Color3.fromHex(hex) end
local box, at = Kit.box, Vector3.new

-- Court, net and floor: the same size and place on every map
local function court(L)
	local AX, AZ, HL, HW, N = C.ARENA_X, C.ARENA_Z, C.HALF_L, C.HALF_W, C.NET_H
	local flat, mat = { shadow = false }, Enum.Material.SmoothPlastic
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
	box(at(0.03, 0.82, HW * 2 + 0.5), at(0, N - 0.45, 0), "#f7f0db", mat, nil, { t = 0.68 })
	box(at(0.06, 0.09, HW * 2 + 0.6), at(0, N - 0.04, 0), "#fffdf4", mat)
	for i = 0, 40 do box(at(0.03, 0.8, 0.014), at(0, N - 0.45, -HW + i * HW / 20), "#f4ecd8", mat, nil, { t = 0.35, shadow = false }) end
	for i = 1, 5 do box(at(0.03, 0.014, HW * 2 + 0.5), at(0, N - 0.06 - i * 0.14, 0), "#f4ecd8", mat, nil, { t = 0.35, shadow = false }) end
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
	if current == name then return end
	current = name
	if folder then folder:Destroy() end
	local L = Maps[name]
	local root = Instance.new("Folder")
	root.Name = "Arena"
	Kit.begin(root, 7)
	if not L.noCourt then court(L) end
	if L.sky then Kit.sky(L.sky) end
	L.build()
	root.Parent = workspace
	folder = root
	M.tint(L)
end
local function effect(class, name, props)
	local o = Lighting:FindFirstChild(name) or Instance.new(class)
	o.Name = name
	for k, v in props do o[k] = v end
	o.Parent = Lighting
end
function M.tint(L)
	local night = L.night == true
	Lighting.ClockTime, Lighting.GeographicLatitude = L.clock, 32
	Lighting.Brightness, Lighting.ExposureCompensation = L.bright, if night then 0.25 else 0
	Lighting.Ambient, Lighting.OutdoorAmbient, Lighting.ColorShift_Top = rgb(L.ambient), rgb(L.out), rgb(L.top)
	Lighting.EnvironmentDiffuseScale, Lighting.EnvironmentSpecularScale = 0.35, 0.4
	Lighting.ShadowSoftness, Lighting.GlobalShadows = 0.25, true
	local air = rgb(L.air)
	effect("Atmosphere", "RallyAir", { Density = L.haze, Offset = 0, Color = air, Decay = air, Glare = 0, Haze = 0 })
	effect("BloomEffect", "RallyBloom", { Intensity = 0.3, Size = 22, Threshold = 1.8 })
	effect("ColorCorrectionEffect", "RallyGrade", { Saturation = 0.02, Contrast = 0.04, TintColor = Color3.new(1, 1, 1) })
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
