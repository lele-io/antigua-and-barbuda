--!nonstrict
-- The Rumbling on this screen: ten wall titans marching across his half, the Founding Titan hanging behind them, heat circles
local TweenService = game:GetService("TweenService")
local Debris = game:GetService("Debris")
local Shared = game:GetService("ReplicatedStorage").Shared
local C = require(Shared.Config)
local T = require(Shared.Titans)
local MK = require(script.Parent.MapKit)
local Fx = require(script.Parent.Fx)
local V, S = Vector3.new, C.STUDS
local M = { on = false, side = 1 }
local folder, walkers, heats, part = nil, {}, {}, 0
local MUSCLE, SINEW, BONE, DARK = "#8e5a50", "#b8857a", "#e8dcc4", "#4a2a26"
local H = T.H * S

-- Pieces are made around the origin, feet at y = 0, facing -Z. limb: which joint swings it ("" = none)
local function piece(w, limb, size, pos, color, shape, rot)
	local p = (if shape == "ball" then MK.blob else MK.box)(V(1, 1, 1), V(0, 0, 0), color, Enum.Material.SmoothPlastic)
	p.Size, p.CFrame = size * H, CFrame.new(pos * H) * (rot or CFrame.identity)
	table.insert(w.parts, p)
	table.insert(w.home, p.CFrame)
	table.insert(w.limb, limb)
end
local JOINT = { legL = V(-0.07, 0.45, 0) * H, legR = V(0.07, 0.45, 0) * H, armL = V(-0.15, 0.76, 0) * H, armR = V(0.15, 0.76, 0) * H }
local function titan()
	local w = { parts = {}, home = {}, limb = {}, alpha = 0 }
	piece(w, "", V(0.2, 0.14, 0.13), V(0, 0.5, 0), MUSCLE, "ball")
	piece(w, "", V(0.24, 0.3, 0.15), V(0, 0.68, 0), MUSCLE, "ball")
	for i = 0, 3 do piece(w, "", V(0.2 - i * 0.015, 0.014, 0.16), V(0, 0.74 - i * 0.045, -0.004), BONE) end
	piece(w, "", V(0.06, 0.06, 0.06), V(0, 0.85, 0), SINEW)
	piece(w, "", V(0.1, 0.13, 0.11), V(0, 0.92, 0), SINEW, "ball")
	piece(w, "", V(0.075, 0.03, 0.03), V(0, 0.89, -0.045), BONE) -- bare teeth
	for _, s in { -1, 1 } do piece(w, "", V(0.018, 0.014, 0.01), V(s * 0.024, 0.935, -0.053), "#ffd27a", "ball") end
	for _, s in { -1, 1 } do
		local leg, arm = if s < 0 then "legL" else "legR", if s < 0 then "armL" else "armR"
		piece(w, leg, V(0.095, 0.24, 0.1), V(s * 0.07, 0.35, 0), MUSCLE, "ball")
		piece(w, leg, V(0.07, 0.22, 0.075), V(s * 0.07, 0.14, 0), SINEW, "ball")
		piece(w, leg, V(0.075, 0.03, 0.13), V(s * 0.07, 0.015, -0.025), DARK)
		piece(w, arm, V(0.08, 0.2, 0.08), V(s * 0.165, 0.68, 0), MUSCLE, "ball")
		piece(w, arm, V(0.06, 0.2, 0.06), V(s * 0.175, 0.52, -0.01), SINEW, "ball")
		piece(w, arm, V(0.055, 0.06, 0.06), V(s * 0.178, 0.41, -0.015), DARK, "ball")
	end
	return w
end
local function statue(side) -- the Founding Titan: a hanging skeleton of endless ribs, far behind the court
	local at = V(side * 35, 16, 0)
	local dark = "#c9b89a"
	local function b(size, x, y, z, color, rot) MK.box(size, at + V(side * x, y, z), color or BONE, Enum.Material.SmoothPlastic, rot) end
	for i = -9, 9 do -- spine across the sky, a rib pair on every joint
		local y = 5 - (i / 9) ^ 2 * 5
		b(V(1.5, 1.2, 1.7), 0, y, i * 1.9, dark)
		for k = 0, 4 do
			local a = k / 4 * 1.7
			for _, s in { -1, 1 } do b(V(0.4, 2.2 - k * 0.2, 0.45), s * math.sin(a) * 3.4, y - 1 - (1 - math.cos(a)) * 4.4 - k * 0.6, i * 1.9, nil, CFrame.Angles(0, 0, -side * s * (0.9 - a * 0.7))) end
		end
	end
	b(V(3.4, 3.8, 3.2), -5.2, 3.2, 0, SINEW) -- head bowed toward the court
	b(V(1.2, 1.1, 2.6), -6.8, 1.6, 0, BONE)
	for _, s in { -1, 1 } do
		MK.box(V(0.3, 0.5, 0.7), at + V(side * -6.95, 3.6, s * 0.8), "#7affc8", Enum.Material.Neon)
		b(V(1.2, 9, 1.2), -3, -2.5, s * 6, MUSCLE, CFrame.Angles(s * 0.16, 0, side * 0.3))
		for k = 1, 7 do b(V(0.5, 6 + k % 3 * 2, 0.5), -2 + k * 0.4, 1 - k * 0.4, s * (1 + k * 0.5), "#3a2a22", CFrame.Angles(s * 0.1 * k, 0, 0)) end
	end
end
function M.start(side)
	M.stop()
	M.on, M.side, part = true, side, 0
	folder = Instance.new("Folder")
	folder.Name = "GiantsMarch"
	MK.begin(folder, 5)
	for i = 1, T.N do walkers[i] = titan(); walkers[i].alpha = if i <= T.ON_DUTY then 1 else 0 end
	statue(side)
	for _, p in folder:GetDescendants() do if p:IsA("BasePart") then p.CanQuery, p.CanCollide, p.CanTouch = false, false, false end end
	folder.Parent = workspace
end
function M.stop()
	M.on = false
	if folder then folder:Destroy(); folder = nil end
	table.clear(walkers); table.clear(heats)
end
function M.swat(i) if walkers[i] then walkers[i].swat = 0.5 end end
function M.heat(x, z)
	local pos = V(x * S, 0.12, z * S)
	local function disc(r, t)
		local p = Instance.new("Part")
		p.Shape, p.Size, p.Material, p.Color, p.Transparency = Enum.PartType.Cylinder, V(0.08, r * 2 * S, r * 2 * S), Enum.Material.Neon, Color3.fromHex("#ff6a2a"), t
		p.Anchored, p.CanCollide, p.CanQuery, p.CanTouch, p.CastShadow = true, false, false, false, false
		p.CFrame = CFrame.new(pos) * CFrame.Angles(0, 0, math.pi / 2)
		p.Parent = workspace
		Debris:AddItem(p, T.HEAT_T + 0.5)
		return p
	end
	disc(T.HEAT_R, 0.7)
	local grow = disc(0.2, 0.35)
	TweenService:Create(grow, TweenInfo.new(T.HEAT_T, Enum.EasingStyle.Linear), { Size = V(0.1, T.HEAT_R * 2 * S, T.HEAT_R * 2 * S) }):Play()
	task.delay(T.HEAT_T, function()
		if not M.on then return end
		Fx.pillar(pos, Color3.fromHex("#ff6a2a"))
		Fx.sound("skill", 0.7)
	end)
end
-- t: the server's titan clock. aside: 0..1, they step to the sidelines for the entrance scene
function M.frame(t, n, dt, aside)
	if not M.on then return end
	local parts, cfs = {}, {}
	part = aside or 0
	for i, w in walkers do
		local x, z, dir = T.at(i, t, M.side)
		z += (math.sign(if z == 0 then dir else z) * (C.HALF_W + 2.5) - z) * part
		w.alpha += ((if i <= n then 1 else 0) - w.alpha) * (1 - math.exp(-3 * dt))
		w.swat = math.max(0, (w.swat or 0) - dt)
		local step = t * 2.6 + i
		local swing, up = math.sin(step) * 0.38, math.abs(math.cos(step)) * 0.12 * S
		local root = CFrame.new(x * S, up - (1 - w.alpha) * H, z * S) * CFrame.Angles(0, if dir > 0 then math.pi else 0, 0) * CFrame.Angles(0, 0, math.sin(step) * 0.03)
		for k, p in w.parts do
			local limb, cf = w.limb[k], w.home[k]
			if limb ~= "" then
				local a = if limb == "legL" then swing elseif limb == "legR" then -swing elseif limb == "armL" then -swing * 0.7 else swing * 0.7
				if w.swat > 0 and limb == "armR" then a = -math.sin(w.swat / 0.5 * math.pi) * 2.4 end
				local j = JOINT[limb]
				cf = CFrame.new(j) * CFrame.Angles(a, 0, 0) * CFrame.new(-j) * cf
			end
			table.insert(parts, p); table.insert(cfs, root * cf)
		end
	end
	workspace:BulkMoveTo(parts, cfs, Enum.BulkMoveMode.FireCFrameChanged)
end
return M
