--!nonstrict
-- A boss walks on: he drops onto his side, the camera pushes in on him, his name comes up (src/match.js renderBoss)
local TweenService = game:GetService("TweenService")
local Shared = game:GetService("ReplicatedStorage").Shared
local C = require(Shared.Config)
local B = require(Shared.Data.BossData)
local Kit = require(script.Parent.Kit)
local Fx = require(script.Parent.Fx)
local V, S = Vector3.new, C.STUDS
local M = { cur = nil, TIME = 5 }
local gui = Kit.gui("BossIntro", 6, Enum.ScreenInsets.None)
gui.Enabled = false
local MID = Enum.TextXAlignment.Center
local tapes = {}
for i = 1, 2 do
	local f = Kit.make("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, if i == 1 then 0.1 else 0.92), Size = UDim2.fromScale(1.3, 0.07), Rotation = if i == 1 then -2 else 2, ClipsDescendants = true, Parent = gui })
	tapes[i] = { f = f, t = Kit.text("", 24, Color3.new(), Kit.HEAD, { Size = UDim2.fromScale(3, 1), AutomaticSize = Enum.AutomaticSize.None, TextWrapped = false, Parent = f }) }
end
local tag = Kit.text("", 18, Kit.COL.chalk, Kit.BOLD, { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.fromScale(0.5, 0.66), Size = UDim2.fromScale(0.9, 0.04), TextXAlignment = MID, TextStrokeTransparency = 0.4, Parent = gui })
local name = Kit.text("", 60, Kit.COL.chalk, Kit.HEAD, { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.fromScale(0.5, 0.7), Size = UDim2.fromScale(0.9, 0.11), AutomaticSize = Enum.AutomaticSize.None, TextScaled = true, TextXAlignment = MID, TextStrokeTransparency = 0.2, Parent = gui })
local sub = Kit.text("", 20, Kit.COL.chalk, Kit.BOLD, { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.fromScale(0.5, 0.81), Size = UDim2.fromScale(0.9, 0.05), TextXAlignment = MID, TextStrokeTransparency = 0.4, Parent = gui })
local function sm(a, b, t) t = math.clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) end

function M.start(m)
	M.stop()
	local list = {}
	for i, a in m.q.actors do if a.boss then table.insert(list, i) end end
	local X = B.bosses[m.q.actors[list[1]].boss]
	M.cur = { m = m, t = 0, list = list, X = X, scale = math.min(X.scale or 1.2, 1.8), landed = false, named = false }
	local col = Kit.hex(X.color)
	for i, w in tapes do
		w.f.BackgroundColor3, w.t.Text = col, string.rep(X.tapes and X.tapes[i] or X.name .. " · ", 14)
		w.t.TextColor3 = if col.R * 0.3 + col.G * 0.59 + col.B * 0.11 > 0.45 then Kit.COL.ink else Kit.COL.chalk
	end
	tag.Text, name.Text, sub.Text = "", "", ""
	gui.Enabled = true
end
function M.stop()
	local c = M.cur
	if not c then return end
	M.cur, gui.Enabled = nil, false
	for _, i in c.list do local b = c.m.bodies[i]; if b then b.cine = nil end end
end
-- Runs every frame. Returns the camera, or nil once it is over
function M.frame(dt)
	local c = M.cur
	if not c then return nil end
	c.t += dt
	local t, m, X = c.t, c.m, c.X
	if t >= M.TIME or m.state ~= "intro" then M.stop(); return nil end
	for i, w in tapes do w.t.Position = UDim2.fromScale((if i == 1 then -1 else -0.4) + t * (if i == 1 then 0.05 else -0.05), 0) end
	if t > 2.6 and not c.named then
		c.named = true
		tag.Text, sub.Text = X.tag or "", X.sub or ""
		name.Text = if #c.list > 1 then "BOSS BRAWL" else X.name
		name.TextColor3 = Kit.hex(X.color):Lerp(Color3.new(1, 1, 1), 0.35)
		local s = Kit.make("UIScale", { Scale = 1.6, Parent = name })
		TweenService:Create(s, TweenInfo.new(0.25, Enum.EasingStyle.Back), { Scale = 1 }):Play()
		Fx.sound("awaken", 0.8); Fx.kick(0.8)
	end
	local side = if m.q.actors[c.list[1]].team == 1 then -1 else 1
	if X.behind then -- up from the court, past his titans, to the Founding Titan himself
		local k = sm(0.2, 4.4, t)
		return CFrame.lookAt(V(-side * (12 - 4 * k), 4 + 13 * k, 0) * S, V(side * 6, 6, 0):Lerp(V(side * 35, 16, 0), k) * S), 55, 1 - sm(3.9, 4.9, t)
	end
	local fall = math.max(0, 1.45 - t)
	local y = math.min(16, fall * fall * 7.5)
	local first
	for _, i in c.list do
		local p, b = m.poses[i], m.bodies[i]
		if not p then continue end
		first = first or p
		if b then b.cine = { j = {}, w = 0, cf = CFrame.lookAlong(V(p.x * S, y * S + b.height, p.z * S), V(-side, 0, 0)) } end
		if fall <= 0 and not c.landed then
			Fx.burst(V(p.x * S, 0.4, p.z * S), Kit.hex(X.color), 60, 40, 1.6, 0.9)
			Fx.shock(V(p.x * S, 0.2, p.z * S), Kit.hex(X.color), 18, true); Fx.shock(V(p.x * S, 0.3, p.z * S), Color3.new(1, 1, 1), 11, true)
		end
	end
	if fall <= 0 and not c.landed and first then c.landed = true; Fx.kick(1); Fx.sound("smash", 0.6); Fx.sound("awaken", 1.2) end
	if not first then return CFrame.lookAt(V(-side * 4, 3, 5) * S, V(side * 5, 2, 0) * S), 55 end
	local k, sc = sm(1.6, 4.6, t), c.scale
	local d = math.max(0.75, sc)
	local base = V(first.x, 0, first.z)
	local pos = (base + V(-side * 4.4 * d, 0.7, 2.4 * d)):Lerp(base + V(-side * 3 * d, 1.5 * sc, 0.6), k)
	local look = base + V(0, math.max(1.2 * sc, y * 0.8) + (1.45 * sc - math.max(1.2 * sc, y * 0.8)) * math.min(1, t / 1.6), 0)
	return CFrame.lookAt(pos * S, look * S), 55
end
return M
