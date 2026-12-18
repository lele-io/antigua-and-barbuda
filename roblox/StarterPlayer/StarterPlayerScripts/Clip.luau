--!nonstrict
-- Plays a saved match through the same code as a live one, with a bar to pause, change speed and jump (src/replay.js ReplayDriver)
local Shared = game:GetService("ReplicatedStorage").Shared
local C = require(Shared.Config)
local Kit = require(script.Parent.Kit)
local Ghosts = require(script.Parent.Ghosts)
local M = { cur = nil, dispatch = nil, rewind = nil, onClose = function() end }
local make, COL = Kit.make, Kit.COL
local ACTOR = 14
local SPEEDS = { 0.25, 0.5, 1, 2 }

local gui = Kit.gui("ClipBar", 8)
gui.Enabled = false
local bar = make("Frame", { AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -10), Size = UDim2.new(0.94, 0, 0, 84), BackgroundColor3 = COL.bg, BackgroundTransparency = 0.1, Active = true, Parent = gui }, { Kit.round(14), Kit.stroke(COL.line, 2), make("UISizeConstraint", { MaxSize = Vector2.new(760, 84) }) })
local track = make("TextButton", { Text = "", AutoButtonColor = false, BackgroundTransparency = 0, BackgroundColor3 = COL.card, Position = UDim2.new(0, 16, 0, 10), Size = UDim2.new(1, -32, 0, 16), Parent = bar }, { Kit.round(8) })
local fill = make("Frame", { BackgroundColor3 = COL.clay, Size = UDim2.fromScale(0, 1), Parent = track }, { Kit.round(8) })
local marks = make("Frame", { BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), ZIndex = 3, Parent = track })
local info = Kit.text("", 14, COL.text, Kit.BOLD, { AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -16, 0, 42), Size = UDim2.new(0.3, 0, 0, 20), TextXAlignment = Enum.TextXAlignment.Right, Parent = bar })
local btns = Kit.row({}, 8, { Position = UDim2.fromOffset(16, 34), Size = UDim2.new(0.7, -16, 0, 40), Parent = bar })
local function b(label, w, fn) return Kit.button(label, "dark", fn, { Size = UDim2.fromOffset(w, 40), TextSize = 14, Parent = btns }) end
local pauseB = b("Pause", 84, function() M.pause() end)
local speedB = b("Speed x1", 92, function() local c = M.cur; c.si = c.si % #SPEEDS + 1; M.label() end)
local viewB = b("Ghost camera", 130, function() Ghosts.mode = if Ghosts.mode == "video" then "ghost" else "video"; M.label() end)
b("Close", 74, function() M.onClose() end)

function M.label()
	local c = M.cur
	pauseB.Text, speedB.Text, viewB.Text = if c.paused then "Play" else "Pause", "Speed x" .. SPEEDS[c.si], if Ghosts.mode == "video" then "Video camera" else "Ghost camera"
end
function M.pause() local c = M.cur; if not c then return end; if c.T >= c.last then M.seek(0) end; c.paused = not c.paused; M.label() end
local function clock(t) t = math.max(0, math.floor(t / 60)); return string.format("%d:%02d", t // 60, t % 60) end
function M.start(v)
	local n = buffer.len(v.frames) // v.size
	M.cur = { v = v, T = 0, i = 1, si = 3, paused = false, n = n, last = if n > 0 then buffer.readu32(v.frames, (n - 1) * v.size) else 60, f = 0 }
	Ghosts.mode = "video"
	Ghosts.reset()
	marks:ClearAllChildren()
	for _, e in v.ev do
		if e[2] == "point" then make("Frame", { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.fromScale(e[1] / M.cur.last, 0), Size = UDim2.new(0, 2, 1, 0), BackgroundColor3 = C.TEAM[e[3].team] or COL.chalk, Parent = marks }) end
	end
	gui.Enabled = true
	M.label()
end
function M.stop() M.cur, gui.Enabled = nil, false end
-- Jump: back to the serve before that moment, with the effects that were on
function M.seek(T)
	local c = M.cur
	if not c then return end
	local at = 1
	for i, e in c.v.ev do if e[1] > T then break end; if e[2] == "serve" then at = i end end
	M.rewind()
	local buffs, domain, skill = {}, nil, {}
	for i = 1, at - 1 do
		local e = c.v.ev[i]
		if e[2] == "buffs" then buffs[e[3][1]] = e[3] elseif e[2] == "domain" then domain = e[3] elseif e[2] == "domainOff" then domain = nil elseif e[2] == "clashEnd" then domain = nil end
	end
	for _, x in buffs do M.dispatch("buffs", x) end
	if domain then M.dispatch("domain", domain) end
	local e = c.v.ev[at]
	c.i, c.T, c.f = at, if e then e[1] else 0, 0
end
track.Activated:Connect(function(i)
	local c = M.cur
	if c then M.seek(math.clamp((i.Position.X - track.AbsolutePosition.X) / track.AbsoluteSize.X, 0, 1) * c.last) end
end)
local function pose(c, f, i)
	local b, o = c.v.frames, f * c.v.size + 4 + (i - 1) * ACTOR
	local function r(k) return buffer.readi16(b, o + k) / 100 end
	return { x = r(0), y = r(2), z = r(4), vx = r(6), vz = r(8), fx = buffer.readi8(b, o + 10) / 127, fz = buffer.readi8(b, o + 11) / 127, sw = buffer.readu8(b, o + 12), charge = buffer.readu8(b, o + 13) / 255 }
end
-- Advances the clip. Returns how much match time passed; poses is filled for this moment
function M.frame(dt, poses)
	local c = M.cur
	if c.paused then return 0 end
	dt *= SPEEDS[c.si]
	c.T += dt * 60
	while c.v.ev[c.i] and c.v.ev[c.i][1] <= c.T do
		local e = c.v.ev[c.i]
		c.i += 1
		M.dispatch(e[2], e[3])
		if M.cur ~= c then return 0 end
	end
	local b, size = c.v.frames, c.v.size
	if c.f > 0 and buffer.readu32(b, c.f * size) > c.T then c.f = 0 end
	while c.f + 1 < c.n and buffer.readu32(b, (c.f + 1) * size) <= c.T do c.f += 1 end
	if c.n > 0 then
		local t0 = buffer.readu32(b, c.f * size)
		local t1 = if c.f + 1 < c.n then buffer.readu32(b, (c.f + 1) * size) else t0
		local k = if t1 > t0 then math.clamp((c.T - t0) / math.min(t1 - t0, 4), 0, 1) else 0
		for i = 1, (size - 4) // ACTOR do
			local p, q = pose(c, c.f, i), pose(c, math.min(c.f + 1, c.n - 1), i)
			if math.abs(p.x - q.x) + math.abs(p.z - q.z) < 3 then p.x += (q.x - p.x) * k; p.y += (q.y - p.y) * k; p.z += (q.z - p.z) * k end
			local o = poses[i] or {}
			for key, v in p do o[key] = v end
			o.tx, o.ty, o.tz, o.age = p.x, p.y, p.z, 0
			poses[i] = o
		end
	end
	if c.T >= c.last then c.paused = true; M.label() end
	fill.Size = UDim2.fromScale(math.clamp(c.T / c.last, 0, 1), 1)
	info.Text = clock(c.T) .. " / " .. clock(c.last)
	return dt
end
return M
