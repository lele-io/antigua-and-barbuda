--!nonstrict
-- Set pieces of the awakening domains, rebuilt from parts after src/domainprops.js. Metres. Everything stands outside the court
-- (|x| > 11 or |z| > 7). sx = the side of whoever opened the domain: the centrepiece stands behind them.
local K = require(script.Parent.MapKit)
local V, A, pi, MAT = Vector3.new, CFrame.Angles, math.pi, Enum.Material
local box, cyl, blob, peak, r, pick = K.box, K.cyl, K.blob, K.peak, K.r, K.pick
local NEON, FLAT = MAT.Neon, { shadow = false }
local anim -- { function(t) } of the world being built
local function around(n, r0, r1, fn)
	for i = 1, n do
		local a, d = i / n * pi * 2 + r(-0.2, 0.2), r(r0, r1)
		fn(math.cos(a) * d * 1.3, math.sin(a) * d, i, a)
	end
end
-- A group standing at (x, y, z) whose local +Z looks at the court
local function group(x, y, z, yaw)
	local cf = CFrame.new(x, y, z) * A(0, yaw or math.atan2(-x, -z), 0)
	local g = { cf = cf, parts = {} }
	local function keep(p) table.insert(g.parts, p); return p end
	function g.box(sx, sy, sz, c, px, py, pz, rot, m, o) return keep(box(V(sx, sy, sz), cf * V(px, py, pz), c, m, cf.Rotation * (rot or CFrame.identity), o)) end
	function g.cyl(d, h, c, px, py, pz, rot, m, o) return keep(cyl(d, h, cf * V(px, py, pz), c, m, cf.Rotation * (rot or CFrame.identity), o)) end
	function g.ball(sx, sy, sz, c, px, py, pz, rot, m, o) return keep(blob(V(sx, sy, sz), cf * V(px, py, pz), c, m, cf.Rotation * (rot or CFrame.identity), o)) end
	function g.sub(px, py, pz, ry) local w = cf * V(px, py, pz); local _, y0 = cf:ToOrientation(); return group(w.X, w.Y, w.Z, y0 + (ry or 0)) end
	return g
end
local function move(parts, fn) -- fn(t) = CFrame offset in metres about the group's pivot
	local S, home, pivot = 3, {}, nil
	for i, p in parts do home[i] = p.CFrame; pivot = (pivot or Vector3.zero) + p.Position / #parts end
	local P = CFrame.new(pivot)
	for i, c in home do home[i] = P:Inverse() * c end
	table.insert(anim, function(t)
		local q = P * fn(t, S)
		for i, p in parts do if p.Parent then p.CFrame = q * home[i] end end
	end)
end
local function bob(parts, h)
	local f = r(0, 6)
	move(parts, function(t, S) return CFrame.new(0, math.sin(t * 0.8 + f) * (h or 0.5) * S, 0) end)
end
-- a ring of straight bars in the local XY plane
local function ring(g, R, w, c, px, py, pz, from, to, m, o, flat)
	local n = math.max(10, math.floor(R * 2.2))
	from, to = from or 0, to or pi * 2
	local s = (to - from) / n
	for i = 0, n - 1 do
		local a = from + (i + 0.5) * s
		local rot = if flat then A(0, -a, 0) else A(0, 0, a)
		local at = if flat then V(px + math.cos(a) * R, py, pz + math.sin(a) * R) else V(px + math.cos(a) * R, py + math.sin(a) * R, pz)
		g.box(w, if flat then w * 0.3 else R * s + w * 0.4, if flat then R * s + w * 0.4 else w, c, at.X, at.Y, at.Z, rot, m or NEON, o)
	end
end
local function katana(g, len, wrap, at, k)
	k = k or 1
	for _, q in { { V(0.13 * k, len, 0.05 * k), len / 2, "#d8dce6" }, { V(0.4 * k, 0.07, 0.4 * k), 0, "#c9a24a" }, { V(0.14 * k, len * 0.28, 0.14 * k), -len * 0.14, wrap } } do
		local c = g.cf * at * CFrame.new(0, q[2], 0)
		table.insert(g.parts, box(q[1], c.Position, q[3], MAT.SmoothPlastic, c.Rotation, FLAT))
	end
end
local M = {}

function M.shrine(sx)
	local s = group(sx * 31, 0, 0)
	for _ = 1, 110 do
		local a, d = r(0, 6.28), math.sqrt(r(0, 1)) * 13
		local k = r(0.9, 2)
		s.ball(k, k * 0.9, k, K.shade("#efe6d6", r(-0.25, 0)), math.cos(a) * d, math.max(0, (1 - d / 13) * 7) + r(0, 0.5), math.sin(a) * d, nil, nil, FLAT)
	end
	s.box(14, 3, 10, "#1a0608", 0, 5.5, 0)
	for _, x in { -5.5, -2, 2, 5.5 } do for _, z in { -3.6, 3.6 } do s.cyl(0.95, 8, "#8a0c16", x, 11, z) end end
	for i, q in { { 14, 10, 15 }, { 10, 7, 19.5 }, { 6, 4.5, 23.5 } } do
		s.box(q[1] + 1.2, 0.35, q[2] + 1.2, if i == 3 then "#c9a24a" else "#8a0c16", 0, q[3], 0)
		for k = 1, 4 do s.box(q[1] * (1 - k * 0.22), 0.7, q[2] * (1 - k * 0.22), "#1a0608", 0, q[3] + k * 0.62 - 0.2, 0) end
		for _, x in { -1, 1 } do s.ball(0.4, 2.2, 0.4, "#c9a24a", x * (q[1] / 2 + 0.6), q[3] + 0.7, q[2] / 2 + 0.6, A(0, 0, -x * 0.9)) end
	end
	s.ball(8.4, 6.4, 2.4, "#2a0004", 0, 10.5, 5)
	s.ball(6, 4.4, 1, "#ff2233", 0, 10.5, 5.9, nil, NEON, { t = 0.45 })
	for i = -4, 4 do
		s.ball(0.6, 2.4, 0.6, "#efe6d6", i * 0.85, 12.6 - math.abs(i) * 0.16, 6.2)
		s.ball(0.55, 2, 0.55, "#efe6d6", i * 0.85, 8.5 + math.abs(i) * 0.16, 6.2)
	end
	for _, x in { -1, 1 } do
		s.ball(1.4, 9, 1.4, "#efe6d6", x * 3, 28, 0, A(0, 0, -x * 0.45))
		K.light(s.ball(1.4, 1.4, 1.4, "#ff3a3a", x * 6, 13.3, 5.2, nil, NEON), "#ff3a3a", 18, 2)
	end
	around(24, 15, 34, function(x, z)
		if math.abs(x - sx * 31) < 14 then return end
		cyl(0.24, r(1, 2.2), V(x, 0.15, z), "#e8dcc4", nil, A(pi / 2, r(0, 3), 0), FLAT)
		blob(V(0.45, 0.4, 0.45), V(x + 0.3, 0.2, z), "#e8dcc4", nil, nil, FLAT)
	end)
end
function M.court(sx)
	local b = group(sx * 20, 0, 0)
	b.box(10, 4.5, 3, "#4a2a16", 0, 2.25, 0, nil, MAT.Wood); b.box(10.4, 0.4, 3.4, "#2a170c", 0, 4.6, 0); b.box(10.2, 0.25, 0.2, "#e8c35a", 0, 3.6, 1.55)
	b.box(12, 9, 1, "#2a170c", 0, 4.5, -2.2, nil, MAT.Wood)
	b.cyl(3.2, 0.1, "#e8c35a", 0, 7.2, -1.64, A(pi / 2, 0, 0), NEON, { t = 0.3 })
	-- Judgeman
	for i = 0, 4 do b.cyl(3.2 - i * 0.55, 0.9, "#121014", 0, 5.2 + i * 0.85, -0.6) end
	b.ball(2.3, 2.3, 2.3, "#f2f0ec", 0, 9.4, -0.5)
	for _, x in { -0.42, 0.42 } do for _, t in { 0.6, -0.6 } do b.box(0.5, 0.08, 0.05, "#121014", x, 9.65, 0.62, A(0, 0, t)) end end
	b.box(0.9, 0.06, 0.05, "#121014", 0, 9, 0.6); b.box(2.4, 0.12, 2.4, "#121014", 0, 10.4, -0.6); b.cyl(2, 0.6, "#121014", 0, 10.7, -0.6)
	for _, z in { -11, 11 } do local p = group(0, 0, z); p.box(3, 2.2, 1.6, "#4a2a16", 0, 1.1, 0, nil, MAT.Wood); p.box(3.2, 0.2, 1.8, "#e8c35a", 0, 2.25, 0) end
	for _, z in { -8.5, 8.5 } do
		box(V(26, 0.18, 0.22), V(0, 1.1, z), "#4a2a16", MAT.Wood)
		for x = -13, 13, 1.3 do cyl(0.16, 1.05, V(x, 0.52, z), "#2a170c") end
	end
	for _, x in { -8, 0, 8 } do for _, z in { -8, 8 } do
		cyl(0.05, 6, V(x, 15, z), "#121014", nil, nil, FLAT); cyl(1.1, 0.5, V(x, 12, z), "#e8c35a")
		K.light(blob(V(0.5, 0.5, 0.5), V(x, 11.7, z), "#fff2c0", NEON), "#ffe8a8", 14, 1)
	end end
	around(14, 17, 24, function(x, z)
		if math.abs(x - sx * 20) < 8 then return end
		local n = group(x, 0, z); n.box(4, 0.4, 1, "#4a2a16", 0, 0.8, 0); n.box(4, 1.2, 0.2, "#2a170c", 0, 1.5, -0.45)
	end)
end
function M.circus()
	for i = 0, 27 do
		local a = i / 28 * pi * 2
		local x, z = math.cos(a) * 39, math.sin(a) * 30
		box(V(8, 16, 0.3), V(x, 8, z), if i % 2 == 0 then "#ff5fb4" else "#f8f2ea", nil, K.toward(V(x, 0, z), Vector3.zero), FLAT)
	end
	local S = { "♠", "♥", "♣", "♦" }
	around(16, 14, 22, function(x, z, i)
		local rot = K.toward(V(x, 0, z), Vector3.zero) * A(r(-0.2, 0.1), 0, r(-0.3, 0.3))
		local p = box(V(2.4, 3.4, 0.08), V(x, 1.6, z), "#f8f4ee", nil, rot)
		for _, f in { Enum.NormalId.Front, Enum.NormalId.Back } do K.text(K.gui(p, f, 120, 170), S[i % 4 + 1], if i % 2 == 1 then "#d8204a" else "#1f1b24", 0.1, 0.2, 0.8, 0.6) end
	end)
	for _, z in { -24, 24 } do cyl(0.9, 22, V(0, 11, z), "#f8f2ea") end
	for _, x in { -12, 12 } do for _, z in { -9, 9 } do local p = box(V(1, 0.6, 1), V(x, 16, z), "#ffd0ec", NEON); local l = K.light(p, "#ffd0ec", 25, 2, "SpotLight"); l.Face = Enum.NormalId.Bottom end end
end
local ROMAN = { "XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI" }
function M.timestop(sx)
	around(9, 18, 28, function(x, z)
		local R, y = r(2.5, 5), r(8, 18)
		local g = group(x, y, z)
		g.cyl(R * 2.12, 0.3, "#c9a24a", 0, 0, -0.1, A(pi / 2, 0, 0))
		local p = g.box(R * 2, R * 2, 0.1, "#f4ead0", 0, 0, 0.1, A(0, pi, r(-0.4, 0.4)), nil, { t = 1, shadow = false })
		local gui = K.gui(p, Enum.NormalId.Front, 256, 256)
		K.frame(gui, 0.02, 0.02, 0.96, 0.96, "#f4ead0", 0.5)
		for i = 0, 11 do local a = i / 12 * pi * 2 - pi / 2; K.text(gui, ROMAN[i + 1], "#2a2010", 0.5 + math.cos(a) * 0.38 - 0.07, 0.5 + math.sin(a) * 0.38 - 0.06, 0.14, 0.12, Enum.Font.Garamond) end
		K.frame(gui, 0.48, 0.2, 0.04, 0.32, "#2a2010"); K.frame(gui, 0.5, 0.48, 0.26, 0.03, "#2a2010", nil, 20)
	end)
	around(10, 20, 32, function(x, z)
		local g, R = group(x, r(6, 20), z, r(0, 3)), r(1.5, 3.5)
		g.cyl(R * 2, R * 0.25, "#b8902a", 0, 0, 0, A(pi / 2, 0, 0), MAT.Metal)
		for i = 0, 11 do local a = i / 12 * pi * 2; g.box(R * 0.3, R * 0.3, R * 0.25, "#b8902a", math.cos(a) * R, math.sin(a) * R, 0, A(0, 0, a), MAT.Metal) end
	end)
	around(40, 13, 26, function(x, z) blob(V(0.16, 1, 0.16), V(x, r(1.5, 7), z), "#d8dce8", MAT.Metal, A(r(0, 3), r(0, 3), r(0, 3)), FLAT) end)
	around(14, 16, 30, function(x, z) K.rock(V(x, r(3, 12), z), r(0.8, 2.2), "#8a7a5a") end)
	local d = group(sx * 16, 9, r(-3, 3), if sx > 0 then -1.2 else 1.9) -- the road roller
	d.box(3.6, 2.2, 2.4, "#f2c81a", 0, 1.6, 0); d.box(1.8, 1.4, 2.2, "#f2c81a", -0.8, 3.3, 0); d.box(1.6, 0.15, 2.3, "#1f1b24", -0.8, 4.1, 0)
	d.cyl(2.4, 2.6, "#8a8a92", 2.3, 1.2, 0, A(pi / 2, 0, 0), MAT.Metal); d.cyl(2, 2.6, "#1f1b24", -1.6, 1, 0, A(pi / 2, 0, 0)); d.box(0.3, 1.4, 0.3, "#1f1b24", 1.2, 3.1, 0.9)
end
local KANJI = { "羅", "針", "破", "壊", "殺", "式", "乱", "式", "冠", "先", "滅", "式" }
function M.compass()
	local p = box(V(34, 0.02, 34), V(0, -0.045, 0), "#000000", nil, nil, { t = 1, shadow = false })
	local g = K.gui(p, Enum.NormalId.Top, 1024, 1024)
	for _, q in { { 0.96, 8 }, { 0.88, 3 }, { 0.6, 5 }, { 0.28, 5 } } do
		local f = K.frame(g, 0.5 - q[1] / 2, 0.5 - q[1] / 2, q[1], q[1], "#000000", 0.5)
		f.BackgroundTransparency = 1
		local s = Instance.new("UIStroke"); s.Color, s.Thickness = Color3.fromHex("#9fe2ff"), q[2]; s.Parent = f
	end
	for i = 0, 11 do
		local a = i / 12 * pi * 2
		local function bar(R, len, turn, w)
			local x, y = 0.5 + math.cos(a) * R, 0.5 + math.sin(a) * R
			K.frame(g, x - len / 2, y - w / 2, len, w, "#9fe2ff", nil, math.deg(a) + turn)
		end
		bar(0.27, 0.42, 0, if i % 3 == 0 then 0.01 else 0.006)
		for _, R in { 0.22, 0.34, 0.43 } do bar(R, 0.07, 45, 0.005); bar(R, 0.07, -45, 0.005) end
		local b = a + pi / 12
		K.text(g, KANJI[i + 1], "#c8ecff", 0.5 + math.cos(b) * 0.37 - 0.03, 0.5 + math.sin(b) * 0.37 - 0.03, 0.06, 0.06)
	end
	around(34, 20, 34, function(x, z)
		local h = r(8, 16)
		cyl(0.8, h * 0.4, V(x, h * 0.2, z), "#1a1210", nil, nil, FLAT)
		for k = 0, 2 do peak(V(x, h * (0.2 + k * 0.2), z), h * 0.44 * (1 - k * 0.22), h * 0.4, if k == 2 then "#c8d8ea" else "#0e1a22", nil, r(0, 1)) end
	end)
	around(10, 14, 16, function(x, z)
		cyl(0.6, 1.2, V(x, 0.6, z), "#6a6a72", MAT.Slate); box(V(0.9, 0.7, 0.9), V(x, 1.5, z), "#6a6a72", MAT.Slate); peak(V(x, 1.85, z), 1.5, 0.6, "#6a6a72")
		K.light(blob(V(0.5, 0.5, 0.95), V(x, 1.5, z), "#ffb85a", NEON), "#ffb85a", 7, 1.5)
	end)
end
function M.namek(sx)
	around(30, 15, 30, function(x, z) local h = r(4, 8); cyl(0.3, h, V(x, h / 2, z), "#4a6a5a"); local k = r(2, 3.6); blob(V(k, k, k), V(x, h + 0.6, z), "#3aa8b8") end)
	around(12, 24, 36, function(x, z) local h, w = r(8, 22), r(4, 8); cyl(w * 0.95, h, V(x, h / 2, z), pick({ "#6a9a8a", "#5a8a7a" }), MAT.Slate); cyl(w * 1.15, 1.2, V(x, h, z), "#5a8a7a") end)
	around(16, 16, 28, function(x, z) local k = r(6, 12); blob(V(k, k * 0.3, k), V(x, 0, z), "#2f8a6a", MAT.Grass) end)
	for i = 0, 2 do K.disc(math.atan2(-38, -30 + i * 9), 0.55 + i * 0.05, 14, "#fff6d8", 0.1, 130) end
	local s = group(sx * 22, 12, -6, 0)
	s.ball(10, 3.8, 10, "#e8e4f0", 0, 0, 0); s.ball(4.4, 4.4, 4.4, "#d8b0f0", 0, 1.4, 0, nil, MAT.Glass)
	ring(s, 5, 0.5, "#c77dff", 0, 0, 0, nil, nil, NEON, nil, true)
	for i = 0, 2 do local a = i / 3 * pi * 2 + 0.5; s.cyl(0.35, 4, "#b8b4c0", math.cos(a) * 3, -2.4, math.sin(a) * 3, A(-math.sin(a) * 0.3, 0, math.cos(a) * 0.3)) end
	bob(s.parts, 0.8)
end
function M.susanoo(sx)
	local s, c = group(sx * 26, 0, 0), "#7a4ad8"
	local o = { t = 0.35, shadow = false }
	for i = 0, 4 do s.cyl(13 - i * 1.7, 3, K.shade(c, -0.1 + i * 0.05), 0, 1.5 + i * 2.7, 0, nil, NEON, o) end
	s.box(11, 8, 5, c, 0, 17, 0, nil, NEON, o)
	for _, x in { -1, 1 } do
		s.ball(7.2, 4.8, 6, c, x * 7, 20, 0, nil, NEON, o)
		s.cyl(2.7, 8, c, x * 8.5, 15, 2, A(-0.4, 0, x * 0.35), NEON, o); s.ball(4, 4, 4, c, x * 9.5, 11, 5, nil, NEON, o)
		s.ball(5, 17, 0.8, "#b08aff", x * 11, 27, -3, A(0, 0, -x * 0.9), NEON, { t = 0.6, shadow = false })
		s.ball(1.2, 7, 1.2, c, x * 2.4, 29, -0.5, A(0, 0, -x * 0.5), NEON, o)
		s.ball(1.1, 0.7, 0.6, "#ff2a2a", x * 1.1, 25, 3, nil, NEON)
	end
	s.ball(6.4, 7.4, 6.4, c, 0, 24.5, 0, nil, NEON, o)
	local m = group(-sx * 10, 42, -34)
	for _ = 1, 7 do m.box(r(6, 11), r(6, 11), r(6, 11), K.shade("#4a3a30", r(-0.2, 0.1)), r(-3, 3), r(-3, 3), r(-3, 3), A(r(0, 3), r(0, 3), 0), MAT.Slate) end
	K.fire(V(-sx * 10, 48, -34), 14)
end
function M.quake(sx)
	for _, z in { -1, 1 } do for i = 0, 8 do peak(V(-36 + i * 9, 0, z * r(24, 28)), r(7, 11), r(10, 18), pick({ "#cfeaff", "#9fd0f0" }), MAT.Ice, r(0, 1.5)) end end
	for i, q in { { sx * 32, 10, "#f2f0ec", "#f8f8f8" }, { sx * 28, -14, "#6a3a1a", "#f2f0ec" }, { -sx * 34, 14, "#2d4a9e", "#f2f0ec" }, { -sx * 30, -16, "#6a3a1a", "#1f1b24" } } do
		local s = group(q[1], 0, q[2], r(-0.6, 0.6) + (if q[1] > 0 then pi else 0))
		s.box(12, 3, 4, q[3], 0, 1, 0); s.box(4, 3, 2.4, q[3], 7, 1.6, 0, A(0, 0, 0.25))
		if i == 1 then s.ball(6.6, 4.8, 4.8, "#f4f4f4", 8.5, 2.4, 0); for _, z in { -1, 1 } do s.ball(0.6, 0.6, 0.6, "#1f1b24", 10.8, 3.2, z * 1.4) end end
		for _, x in { -3, 2 } do s.cyl(0.45, 12, "#4a2a16", x, 8, 0); s.box(0.15, 5, 7, q[4], x + 0.3, 9, 0) end
		bob(s.parts, 0.35)
	end
	local f = group(-sx * 46, 0, 0)
	f.box(14, 16, 14, "#d8d4cc", 0, 8, 0); f.box(8, 10, 8, "#d8d4cc", 0, 21, 0); peak(f.cf * V(0, 26, 0), 11, 6, "#2d4a9e")
	for _, x in { -8, 8 } do f.cyl(4.4, 20, "#d8d4cc", x, 10, 8); peak(f.cf * V(x, 20, 8), 5, 4, "#2d4a9e") end
end
function M.ruins()
	around(26, 18, 34, function(x, z)
		local w, h, rot = r(3, 6), r(6, 20), A(r(-0.12, 0.12), r(0, 3), r(-0.12, 0.12))
		box(V(w, h, w), V(x, h / 2 - 0.5, z), pick({ "#8a8a90", "#6a6a72", "#9a9286" }), MAT.Concrete, rot)
		for k = 1, math.floor(h / 4) do box(V(w * 0.7, 0.8, w + 0.08), V(x, k * 3.4, z), "#2a2a30", nil, rot, FLAT) end
		box(V(w * 0.6, r(1, 3), w * 0.5), V(x + r(-1, 1), h, z), "#8a8a90", MAT.Concrete, rot * A(0, 0, r(-0.6, 0.6)))
	end)
	around(44, 12, 26, function(x, z) K.rock(V(x, 0.3, z), r(0.6, 2), "#7a7470", MAT.Concrete) end)
end
function M.mirror(sx)
	local p = group(sx * 50, 0, 0)
	p.ball(44, 20, 44, "#f2f0ec", 0, 0, 0)
	for _, q in { { -14, 8, 34 }, { -18, -6, 28 }, { 16, 2, 40 }, { 14, -10, 24 }, { -4, -16, 30 } } do p.cyl(3.6, q[3], "#f2f0ec", q[1], q[3] / 2, q[2]); peak(p.cf * V(q[1], q[3], q[2]), 4.4, 4, "#f2f0ec") end
	around(22, 15, 30, function(x, z)
		local h = r(3, 6)
		local g = group(x, 0, z, r(0, 6))
		g.cyl(0.35, h, "#dde6ec", 0, h / 2, 0)
		for k = 0, 3 do g.cyl(0.16, 2, "#dde6ec", 0, h * r(0.6, 1), 0, A(r(-1, 1), r(0, 6), r(0.5, 1.1) * (if k % 2 == 1 then 1 else -1)), nil, FLAT) end
	end)
	around(14, 14, 28, function(x, z) local k = r(6, 12); blob(V(k, k * 0.2, k), V(x, 0, z), "#e8e4da", MAT.Sand) end)
end
function M.void()
	local g = group(16, 26, 0, 0)
	for i = 1, 260 do -- a three-armed galaxy
		local R = r(0, 1) ^ 0.6 * 40
		local a = i % 3 * 2.09 + R * 0.12 + r(-0.35, 0.35)
		local k = r(0.25, 0.7)
		local y = r(-1.5, 1.5)
		g.box(k, k, k, if R < 8 then "#fff6e8" elseif i % 4 == 0 then "#d0a8ff" else "#8fb8ff", math.cos(a) * R, y + math.sin(a) * R * 0.5, math.sin(a) * R * 0.85, nil, NEON, FLAT)
	end
	g.ball(6, 6, 6, "#fff2e0", 0, 0, 0, nil, NEON, { t = 0.2 })
	g.ball(10, 8, 10, "#fff2e0", 0, 0, 0, nil, NEON, { t = 0.75 })
end
function M.paths(sx)
	local light = { t = 0.35, shadow = false }
	local n = 0
	local function branch(a, dir, len, w, depth)
		local b = a + dir * len
		n += 1
		K.beam(a, b, w, if depth < 2 then "#e8f6ff" else "#bfe8ff", NEON, if depth < 2 then FLAT else light)
		if depth > 3 then return end
		for _ = 1, 3 do branch(b, (dir + V(r(-0.9, 0.9), r(-0.15, 0.4), r(-0.9, 0.9))).Unit, len * r(0.55, 0.75), w * 0.55, depth + 1) end
	end
	branch(V(sx * 34, 0, 0), V(0, 1, 0), 16, 2.6, 0)
	blob(V(10, 10, 10), V(sx * 34, 14, 0), "#bfe8ff", NEON, nil, { t = 0.8, shadow = false })
	around(22, 22, 60, function(x, z) local k = r(8, 20); blob(V(k, k * 0.18, k), V(x, 0, z), "#cbb48e", MAT.Sand) end)
	around(50, 14, 40, function(x, z) blob(V(0.25, 0.25, 0.25), V(x, r(0.5, 12), z), "#bfe8ff", NEON, nil, FLAT) end)
end
function M.netspace(sx)
	local m = group(sx * 46, 30, 0)
	local pts = {}
	for i = 0, 59 do local y = 1 - (i + 0.5) / 30; local R = math.sqrt(1 - y * y); local a = i * 2.39996; pts[i] = V(math.cos(a) * R, y, math.sin(a) * R) * 16 end
	for i = 0, 59 do for j = i + 1, 59 do
		if (pts[i] - pts[j]).Magnitude < 8 then
			local a, b = m.cf * pts[i], m.cf * pts[j]
			K.beam(a, b, 0.14, "#e8fbff", NEON, { t = 0.2, shadow = false })
		end
	end end
	around(26, 16, 34, function(x, z, i)
		local s, c = r(1.2, 3.4), if i % 3 ~= 0 then "#00f0ff" else "#ff3df0"
		local g = group(x, r(3, 16), z, r(0, 3))
		for _, a in { -1, 1 } do for _, b in { -1, 1 } do
			g.box(s, 0.07, 0.07, c, 0, a * s / 2, b * s / 2, nil, NEON); g.box(0.07, s, 0.07, c, a * s / 2, 0, b * s / 2, nil, NEON); g.box(0.07, 0.07, s, c, a * s / 2, b * s / 2, 0, nil, NEON)
		end end
		g.box(s * 0.5, s * 0.5, s * 0.5, c, 0, 0, 0, nil, NEON, { t = 0.7 })
		bob(g.parts, 0.6)
	end)
	for _, z in { -1, 1 } do -- walls of ICE
		for i = 0, 11 do for j = 0, 3 do box(V(3, 3, 0.06), V(-20 + i * 3.4 + (j % 2) * 1.7, 1.8 + j * 3.2, z * 22), "#00f0ff", NEON, A(0, 0, pi / 4), { t = 0.86, shadow = false }) end end
	end
	around(40, 14, 36, function(x, z) local h = r(8, 26); box(V(0.08, h, 0.08), V(x, h / 2 + r(2, 10), z), "#7ff8ff", NEON, nil, { t = 0.5, shadow = false }) end)
end
function M.rage(sx)
	around(14, 16, 30, function(x, z)
		local rot = A(r(-0.2, 0.2), r(0, 6), r(-0.4, 0.4))
		box(V(4.2, 1.1, 2), V(x, 0.7, z), "#5a2a1a", MAT.CorrodedMetal, rot); box(V(2.2, 0.8, 1.8), V(x, 1.5, z), "#2a2224", MAT.Metal, rot * A(0, 0, r(-0.4, 0.4)))
	end)
	around(12, 14, 26, function(x, z, i) cyl(1.2, 1.6, V(x, 0.8, z), "#2a2224", MAT.Metal); if i % 2 == 0 then K.fire(V(x, 1.7, z), 1.6) end end)
	around(10, 20, 30, function(x, z) cyl(0.35, 9, V(x, 4.5, z), "#2a2224", MAT.Metal, A(0, 0, r(-0.5, 0.5))); blob(V(1, 1, 1), V(x, r(2, 8), z), "#ff3b3b", NEON) end)
	around(24, 28, 40, function(x, z) local h, w = r(10, 26), r(4, 8); box(V(w, h, w), V(x, h / 2, z), "#140808"); box(V(w + 0.1, 0.3, w + 0.1), V(x, r(2, h - 1), z), "#ff3b3b", NEON) end)
	local g = group(sx * 40, 18, 0)
	ring(g, 15, 0.9, "#ff2a2a", 0, 0, 0, 0, pi * 1.7)
	ring(g, 11, 0.5, "#ff6a3a", 0, 0, 0, 1, 1 + pi * 1.2)
end
function M.mahoraga(sx)
	local w = group(sx * 34, 26, 0)
	local R, gold = 14, "#c9a85a"
	ring(w, R, 1.8, gold, 0, 0, 0, nil, nil, MAT.Metal); ring(w, R * 0.32, 1.4, gold, 0, 0, 0, nil, nil, MAT.Metal)
	w.cyl(4.4, 1.6, "#16161a", 0, 0, 0, A(pi / 2, 0, 0))
	for i = 0, 7 do
		local a = i / 8 * pi * 2
		local c, s = math.cos(a), math.sin(a)
		w.box(R - 2, 0.9, 0.9, gold, c * (R / 2 + 1), s * (R / 2 + 1), 0, A(0, 0, a), MAT.Metal)
		w.cyl(1.6, 5, gold, c * (R + 3), s * (R + 3), 0, A(0, 0, a + pi / 2), MAT.Metal); w.ball(2.6, 2.6, 2.6, gold, c * (R + 6), s * (R + 6), 0, nil, MAT.Metal)
	end
	local f = w.cf.Rotation
	move(w.parts, function(t) return f * A(0, 0, math.floor(t / 1.5) * pi / 4 + math.clamp((t % 1.5) / 0.4, 0, 1) * pi / 4) * f:Inverse() end)
	for _ = 1, 12 do
		local x, z, k = r(-30, 30), r(-22, 22), r(4, 12)
		if math.abs(x) > 12 or math.abs(z) > 8 then cyl(k * 1.06, 0.02, V(x, -0.045, z), "#8a8268", NEON, nil, { t = 0.5, shadow = false }); cyl(k, 0.03, V(x, -0.035, z), "#020204", nil, nil, FLAT) end
	end
	around(26, 30, 40, function(x, z) peak(V(x, 0, z), r(2.4, 4.8), r(6, 18), "#16161a", MAT.Slate, r(0, 3)) end)
end
function M.purgatory(sx)
	around(54, 12.5, 32, function(x, z, i) katana({ cf = CFrame.identity, parts = {} }, r(1.6, 3), ({ "#111116", "#f2f0ea", "#b3122a", "#3a1a5a" })[i % 4 + 1], CFrame.new(x, r(1.6, 2.6), z) * A(pi + r(-0.35, 0.35), r(0, 6), r(-0.35, 0.35))) end)
	for _, zz in { -24, 24 } do for _, xx in { -14, 14 } do
		local t = group(xx, 0, zz)
		for _, px in { -3, 3 } do t.cyl(0.8, 9, "#b3122a", px, 4.5, 0) end
		t.box(9.4, 0.7, 0.9, "#141012", 0, 9.3, 0); t.box(8.2, 0.45, 0.6, "#b3122a", 0, 7.6, 0); t.box(0.5, 1.4, 0.4, "#b3122a", 0, 8.4, 0)
	end end
	for i = 0, 5 do ring(group(r(-40, 40), r(22, 36), (if i % 2 == 0 then 1 else -1) * r(28, 44)), r(14, 22), 0.8, if i % 3 == 0 then "#ff3d8a" else "#d36bff", 0, 0, 0, if i % 2 == 0 then 0.4 else 1.4, if i % 2 == 0 then 2.2 else 3.2, NEON, { t = 0.35, shadow = false }) end
	local a, shade = group(sx * 40, 0, 0), "#1a0a26"
	for i = 0, 7 do a.cyl(18 - i * 2.1, 3.4, shade, 0, 1.7 + i * 3.2, 0) end
	a.ball(26, 40, 22, "#b04aff", 0, 15, -1, nil, NEON, { t = 0.88, shadow = false })
	for _, q in { { 0, 0, 0 }, { -0.9, -3.2, -1.5 }, { 0.9, 3.2, -1.5 } } do
		local h = a.sub(q[2], 27, q[3], q[1])
		h.ball(5.2, 5.2, 5.2, shade, 0, 0, 0)
		for _, e in { -1, 1 } do h.box(0.9, 0.25, 0.3, "#ff3a5a", e * 0.9, 0.5, 2.5, nil, NEON); h.ball(0.7, 2.6, 0.7, shade, e * 1.3, 2.8, 0, A(0, 0, -e * 0.3)) end
		katana(h, 6, "#f2f0ea", CFrame.new(3, -0.9, 2.4) * A(0, 0, pi / 2), 2.5)
	end
	for _, e in { -1, 1 } do for _, q in { { 22, 0.5 }, { 18, 0.95 }, { 14, 1.4 } } do
		local at = CFrame.new(e * 5, q[1], 0.8) * A(0, 0, -e * q[2])
		local c = a.cf * at
		cyl(1.8, 9, (c * CFrame.new(0, 4.5, 0)).Position, shade, nil, c.Rotation); blob(V(2.4, 2.4, 2.4), (c * CFrame.new(0, 9.2, 0)).Position, shade)
		katana(a, 11, if e > 0 then "#3a1a5a" else "#b3122a", at * CFrame.new(0, 9.2, 0.6) * A(0, 0, e * 0.25), 3.2)
	end end
end
function M.thriller(sx)
	local h = group(sx * 40, 0, 0)
	for _, q in { { 0, 0, 14, 16 }, { 6, -9, 8, 22 }, { -6, 9, 8, 20 }, { -9, 0, 6, 28 } } do
		local x, z, w, t = q[2], q[1], q[3], q[4]
		h.box(w, t, w * 0.8, "#3a2a44", x, t / 2, z, A(0, 0, r(-0.06, 0.06))); peak(h.cf * V(x, t, z), w * 1.2, w * 0.9, "#1e1426")
		for _ = 1, 4 do h.box(1.2, 1.8, 0.2, "#ffd27a", x + r(-w / 3, w / 3), r(3, t - 2), z + w * 0.41, nil, NEON) end
	end
	around(16, 18, 30, function(x, z)
		local g = group(x, 0, z, r(0, 6))
		g.cyl(0.9, 7, "#2a1c22", 0, 3.5, 0, A(0, 0, r(-0.25, 0.25)))
		for i = 0, 2 do g.cyl(0.25, 3.2, "#2a1c22", r(-1, 1), r(4.5, 6.8), 0, A(0, 0, r(0.7, 1.3) * (if i % 2 == 1 then 1 else -1)), nil, FLAT) end
	end)
	around(26, 13, 20, function(x, z) local g = group(x, 0, z); g.box(1, 1.6, 0.3, "#6a6474", 0, 0.8, 0, A(0, 0, r(-0.2, 0.2)), MAT.Slate); g.box(0.18, 0.9, 0.12, "#6a6474", 0, 2, 0); g.box(0.55, 0.18, 0.12, "#6a6474", 0, 2.1, 0) end)
	around(10, 14, 22, function(x, z) blob(V(1.4, 1.1, 1.4), V(x, 0.5, z), "#ff8a2a") end)
	around(14, 12, 26, function(x, z) local k = r(1.6, 3.2); bob({ blob(V(k, k * 1.25, k), V(x, r(5, 12), z), "#ff9ad5", NEON, nil, { t = 0.45, shadow = false }) }, 0.8) end)
end
function M.cyber()
	around(30, 18, 34, function(x, z, i)
		local h, w = r(10, 34), r(3, 6)
		box(V(w, h, w), V(x, h / 2, z), "#0a1410")
		for _ = 1, 4 do box(V(w + 0.06, 0.15, w + 0.06), V(x, r(2, h), z), if i % 2 == 0 then "#3dff8a" else "#ff2d6e", NEON) end
	end)
end
function M.ice() around(40, 15, 32, function(x, z) peak(V(x, -0.5, z), r(1.6, 4.4), r(4, 12), pick({ "#e8f8ff", "#9fd8ff" }), MAT.Ice, r(0, 3)) end) end
function M.fire()
	around(26, 16, 32, function(x, z, i) local h = r(5, 14); peak(V(x, 0, z), r(4, 8), h, "#2a1410", MAT.Basalt, r(0, 3)); if i % 4 == 0 then K.fire(V(x, h - 0.5, z), 2.5) end; blob(V(1.4, 1.4, 1.4), V(x, h, z), "#ff7a2a", NEON) end)
	around(14, 13, 22, function(x, z) cyl(r(3, 6), 0.03, V(x, -0.04, z), "#ff5a1a", NEON) end)
end
function M.forest() around(44, 15, 32, function(x, z) K.tree(x, z, 0, r(6, 13), "#2f7a3e", "#4a2e1a") end) end
function M.ocean()
	around(40, 14, 30, function(x, z, i) local h = r(2, 7); cyl(0.35, h, V(x, h / 2, z), if i % 3 ~= 0 then "#ff7fae" else "#ffb35a", nil, A(0, 0, r(-0.3, 0.3))); local k = r(0.8, 1.8); blob(V(k, k, k), V(x, h, z), "#6ad8c8") end)
end
function M.moon() around(18, 14, 30, function(x, z) ring(group(x, 0.05, z, 0), r(1.5, 3.5), 0.7, "#4a4a58", 0, 0, 0, nil, nil, MAT.Slate, nil, true) end) end
function M.storm()
	around(18, 16, 30, function(x, z) local h = r(10, 22); cyl(0.45, h, V(x, h / 2, z), "#3a3428", MAT.Metal); blob(V(1, 1, 1), V(x, h, z), "#fff27a", NEON) end)
	around(10, 22, 34, function(x, z) bob({ K.rock(V(x, r(10, 20), z), r(4, 8), "#4a4030") }, 1) end)
end
function M.wind()
	around(12, 18, 32, function(x, z)
		local g, k = group(x, r(6, 16), z), r(4, 8)
		g.cyl(k, 0.6, "#6ad89a", 0, 0, 0, nil, MAT.Grass)
		for i = 1, 3 do g.cyl(k * (1 - i * 0.26), 1.2, "#8a7a5a", 0, -i * 1.1 + 0.2, 0, nil, MAT.Slate) end
		g.cyl(0.3, 1.2, "#5a4030", 0, 0.8, 0); g.ball(1.8, 2.2, 1.8, "#2f7a3e", 0, 2.2, 0, nil, MAT.Grass)
		bob(g.parts, 0.7)
	end)
end
function M.steam()
	for i = 0, 39 do local a = i / 40 * pi * 2; local x, z = math.cos(a) * 45.6, math.sin(a) * 38; box(V(7, 22, 3), V(x, 11, z), K.shade("#b8ad98", r(-0.06, 0.06)), MAT.Brick, K.toward(V(x, 0, z), Vector3.zero)) end
	for _, q in { { 0.3, 1 }, { 2.6, 1.3 }, { 4.2, 0.9 } } do
		local s = q[2]
		local t = group(math.cos(q[1]) * 47.5, 18, math.sin(q[1]) * 39)
		t.ball(8 * s, 9 * s, 8 * s, "#d89a7a", 0, 4 * s, 0); t.ball(8.4 * s, 4 * s, 8.4 * s, "#3a2418", 0, 7.4 * s, -0.4)
		for _, x in { -1, 1 } do t.ball(1.2 * s, 1.2 * s, 0.8 * s, "#1f1b24", x * 1.4 * s, 5 * s, 3.6 * s); for i = 0, 3 do t.ball(1.4 * s, 1.2 * s, 3 * s, "#d89a7a", x * (5 + i * 1.3) * s, 4.2, 2.2) end end
		t.box(4 * s, 0.9 * s, 0.6 * s, "#f2ece0", 0, 2.2 * s, 3.7 * s)
	end
end
function M.stone() around(20, 16, 28, function(x, z) local h = r(6, 14); cyl(2.2, h, V(x, h / 2, z), "#8a8070", MAT.Slate); box(V(3, 0.8, 3), V(x, h, z), "#6a6458", MAT.Slate) end) end
function M.space()
	for _, q in { { -30, 20, -36, 8, "#c77dff" }, { 44, 30, 20, 5, "#5ad1ff" }, { 10, 34, -46, 12, "#ff9f5a" } } do
		blob(V(q[4] * 2, q[4] * 2, q[4] * 2), V(q[1], q[2], q[3]), q[5])
		cyl(q[4] * 3.6, 0.2, V(q[1], q[2], q[3]), "#e8d0ff", NEON, A(0.4, 0, 0.2), { t = 0.6, shadow = false })
	end
end
function M.abyss() around(34, 14, 30, function(x, z) peak(V(x, -1, z), r(1.2, 3.2), r(5, 16), "#140a1c", MAT.Slate, r(0, 3)) end) end
function M.cartoon()
	K.clouds(16, 22, 38, 8, 18, 7, { "#ffffff" }, 4)
	blob(V(10, 10, 10), V(20, 28, -34), "#fff27a", NEON)
end
function M.blackflash()
	around(28, 14, 28, function(x, z)
		local h, t = r(3, 8), r(0, 3)
		peak(V(x, h * 0.35, z), r(1.6, 3.4), h, "#120004", MAT.Glass, t); peak(V(x, h * 0.35, z), 2, h * 0.4, "#120004", MAT.Glass, t, true)
		blob(V(0.6, 0.6, 0.6), V(x, 0.4, z), "#ff2244", NEON)
	end)
end
-- Schwarzschild Throne: the black hole that hangs over the court
function M.throne()
	local g = group(0, 24, -38)
	g.ball(26, 26, 26, "#000000", 0, 0, 0, nil, nil, FLAT)
	for i, q in { { 64, "#5a1a9a", 0.75 }, { 54, "#b04aff", 0.6 }, { 44, "#ff9a4a", 0.45 }, { 35, "#fff0d0", 0.1 } } do g.cyl(q[1], 0.12 + i * 0.12, q[2], 0, 0, 0, A(0.2, 0, 0.16), NEON, { t = q[3], shadow = false }) end
	for i, q in { { 33, "#b04aff", 0.7 }, { 30, "#ffb06a", 0.4 }, { 27.6, "#fff4e0", 0 } } do g.cyl(q[1], 0.2, q[2], 0, 0, -3 - (4 - i) * 0.3, A(pi / 2, 0, 0), NEON, { t = q[3], shadow = false }) end
	around(34, 15, 34, function(x, z) bob({ K.rock(V(x, r(2, 18), z), r(0.6, 2.6), "#2a1f3a") }, 1) end)
end
-- Build a world's props. Returns a function to call every frame with the time.
function M.build(theme, sx)
	anim = {}
	local f = M[theme]
	if f and theme ~= "build" then f(sx) end
	local list = anim
	return function(t) for _, q in list do q(t) end end
end
return M
