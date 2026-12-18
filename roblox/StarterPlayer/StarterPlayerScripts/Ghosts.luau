--!nonstrict
-- Spectators: a free-flying camera for whoever watches, and a little sheet ghost everyone else sees (src/match.js renderGhostCam, makeGhost)
local Shared = game:GetService("ReplicatedStorage").Shared
local C = require(Shared.Config)
local Net = require(Shared.Net)
local Controls = require(script.Parent.Controls)
local Kit = require(script.Parent.Kit)
local V, S = Vector3.new, C.STUDS
local M = { pos = V(0, 5, 14), mode = "ghost" }
local list = {}
local sendT = 0

local function build(name)
	local m = Instance.new("Model")
	m.Name = "Ghost"
	local function p(size, cf, color, shape, t)
		local o = Instance.new("Part")
		o.Size, o.CFrame, o.Color, o.Material, o.Transparency = size, cf, color, Enum.Material.SmoothPlastic, t or 0.45
		if shape then o.Shape = shape end
		o.Anchored, o.CanCollide, o.CanQuery, o.CanTouch, o.CastShadow = true, false, false, false, false
		o.Parent = m
		return o
	end
	local white = Color3.fromHex("#eaf2ff")
	local head = p(V(2.6, 2.6, 2.6), CFrame.identity, white, Enum.PartType.Ball)
	m.PrimaryPart = head
	p(V(2.4, 2.5, 2.5), CFrame.new(0, -1.2, 0) * CFrame.Angles(0, 0, math.pi / 2), white, Enum.PartType.Cylinder)
	for i = 0, 4 do local a = i / 5 * math.pi * 2; p(V(0.9, 0.9, 0.9), CFrame.new(math.cos(a) * 0.85, -2.5, math.sin(a) * 0.85), white, Enum.PartType.Ball) end
	for _, s in { -1, 1 } do p(V(0.36, 0.55, 0.2), CFrame.new(s * 0.45, 0.2, -1.22), Color3.fromHex("#22263a"), nil, 0.1) end
	local tag = Kit.make("BillboardGui", { Size = UDim2.fromScale(6, 0.9), StudsOffsetWorldSpace = V(0, 2.2, 0), Adornee = head, MaxDistance = 160, LightInfluence = 0, Parent = m })
	Kit.make("TextLabel", { Size = UDim2.fromScale(1, 1), Text = name, TextScaled = true, FontFace = Kit.BOLD, TextColor3 = white, TextStrokeTransparency = 0.4, Parent = tag })
	m.Parent = workspace
	return m
end
Net.Ghost.OnClientEvent:Connect(function(id, name, x, y, z)
	local g = list[id]
	if not g then g = { m = build(name), at = V(x, y, z), to = V(x, y, z) }; list[id] = g end
	g.to, g.seen = V(x, y, z), os.clock()
end)
function M.clear() for _, g in list do g.m:Destroy() end; table.clear(list) end
function M.frame(dt)
	for id, g in list do
		if os.clock() - g.seen > 2 then g.m:Destroy(); list[id] = nil; continue end
		local was = g.at
		g.at = g.at:Lerp(g.to, 1 - math.exp(-8 * dt))
		local d = g.at - was
		if d.Magnitude > 0.01 and (d.X ~= 0 or d.Z ~= 0) then g.face = V(d.X, 0, d.Z) end
		g.m:PivotTo(CFrame.lookAlong(g.at * S + V(0, math.sin(os.clock() * 2) * 0.4, 0), g.face or V(0, 0, -1)))
	end
end
function M.reset() M.pos = V(0, 6, 15); Controls.yaw, Controls.pitch = -math.pi / 2, 0.25 end
-- The spectator's camera. ball: the shuttle in metres. share: let the players see where I fly
function M.camera(dt, ball, share)
	if M.mode == "video" then -- broadcast: from the side, following the shuttle a little
		M.vid = (M.vid or 0) + ((math.clamp(ball.X, -8, 8)) * 0.35 - (M.vid or 0)) * (1 - math.exp(-2 * dt))
		return CFrame.lookAt(V(M.vid, 6.2, 16.5 * C.COURT) * S, V(M.vid * 1.6, 1.8 + math.clamp(ball.Y - 4, 0, 6) * 0.3, 0) * S), 50
	end
	local mx, mz, up, fast = Controls.fly()
	local k = (if fast then 22 else 9) * dt
	M.pos = V(math.clamp(M.pos.X + mx * k, -45, 45), math.clamp(M.pos.Y + up * k, 0.6, 40), math.clamp(M.pos.Z + mz * k, -45, 45))
	if share then
		sendT -= dt
		if sendT <= 0 then sendT = 0.1; Net.Ghost:FireServer(M.pos.X, M.pos.Y, M.pos.Z) end
	end
	local cy, sy, cp, sp = math.cos(Controls.yaw), math.sin(Controls.yaw), math.cos(Controls.pitch), math.sin(Controls.pitch)
	return CFrame.lookAlong(M.pos * S, V(cy * cp, -sp, sy * cp)), 65
end
return M
