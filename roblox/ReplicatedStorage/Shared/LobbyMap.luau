--!strict
-- Walkable lobby layout (brief section 16), shared by the client (builds it) and the server (lifts, spawn, falls).
-- All positions in metres (x right, y up, z toward the spawn); multiply by Config.STUDS for studs.
-- Main island = the Storybook island (owner 2026-12-18, models/export/island2): shrine + Summon Portal at the back (-z), court on its own
-- terrace on the right (+x), leaderboard and the three stalls on the left. You spawn on it (south side, facing the shrine); the 1v1 lift is
-- its PLAY pad. Through the rim wall's south opening a bridge leads to the lift plaza, then the old spawn island and the grey islands.
local M = {}
local V = Vector3.new

-- islands: centre, radius x / z, top height. `grey` ones are blockout shapes until their models are made (step 3).
M.ISLANDS = {
	{ id = "main", at = V(0, 0, 0), rx = 17.7, rz = 17.7, top = 0 }, -- the Storybook island (Blender model, round)
	{ id = "lifts", name = "Shuttle Lifts", at = V(0, 0, 44), rx = 14, rz = 14, top = 0, grey = true },
	{ id = "spawn", name = "Spawn", at = V(0, 0, 80), rx = 9, rz = 8, top = 0, grey = true },
	-- everything new sits south of the plaza (+z), behind the menu camera: the menu shot stays the toon plaza only
	{ id = "boss", name = "Boss Gate", at = V(-38, 1.2, 20), rx = 10, rz = 9, top = 1.2, grey = true },
	{ id = "sim", name = "Simulation Hall", at = V(38, 1.2, 20), rx = 10, rz = 9, top = 1.2, grey = true },
	{ id = "race", name = "Race Stable", at = V(-46, 0, 50), rx = 12, rz = 10, top = 0, grey = true },
	{ id = "fair", name = "Event Fair", at = V(46, 0, 50), rx = 12, rz = 10, top = 0, grey = true },
	{ id = "train", name = "Training Courts", at = V(-36, 0, 82), rx = 12, rz = 9, top = 0, grey = true },
	{ id = "locker", name = "Locker Room + Shop", at = V(36, 0, 82), rx = 10, rz = 8, top = 0, grey = true },
}
-- owner 2026-12-19: the grey blockout islands, their bridges and the lift ring were "bad" and cluttered: off until real models exist.
-- The data stays; the Storybook island's south opening is walled off (IslandCollision, OPEN_EXIT = false in island2_preview.py).
M.OUTER = false
M.BY_ID = {} :: { [string]: any }
for _, q in M.ISLANDS do M.BY_ID[q.id] = q end

-- bridges: from, to (metres, walking surface height), width. link() runs edge to edge between two islands
local function edge(q, toward)
	local d = (toward - q.at) * V(1, 0, 1)
	local u = d.Unit
	local r = 1 / math.sqrt((u.X / q.rx) ^ 2 + (u.Z / q.rz) ^ 2) -- ellipse radius in that direction
	return V(q.at.X, q.top, q.at.Z) + u * (r - 0.6)
end
local function link(a, b, w)
	local A, B = M.BY_ID[a], M.BY_ID[b]
	return { a = edge(A, B.at), b = edge(B, A.at), w = w }
end
M.BRIDGES = {
	{ a = V(0.3, 0, 16.9), b = V(0.3, 0, 30.2), w = 3.2 }, -- island -> lifts, through the rim wall's south opening (x -1.5 .. 2.1)
	{ a = V(0, 0, 57.8), b = V(0, 0, 72.2), w = 4 }, -- lifts -> spawn
	link("lifts", "race", 3.5), link("lifts", "fair", 3.5), -- leave the lift plaza at about 8 and 172 degrees, clear of the pads
	link("race", "boss", 3.5), link("fair", "sim", 3.5),
	link("spawn", "train", 3.5), link("spawn", "locker", 3.5),
}
-- openings in the old toon plaza's rim wall (Maps.lobbyToon only, kept until the owner OKs the Storybook island)
M.RIM_GAPS = { { math.pi / 2, 0.2 } }

M.SPAWN = CFrame.lookAt(V(0, 2, 13.2), V(0, 2, -9)) -- island (0, 0, 13.2), facing the shrine (owner 2026-12-18)
M.FALL_Y = -40 -- below this you are put back at the spawn (the Storybook island's underside reaches -29 m)
M.PLAZA_BACK = M.SPAWN

-- Shuttle Lifts: a ring around the lift plaza's fountain. Step 1 has one working lift; the rest are placed (step 2 wires them).
-- kind: what it starts. seats = humans on it; bots fill the other places.
M.LIFTS = {
	-- the Storybook island's PLAY pad (IslandGuide draws it): at / r replace the ring spot, off = where you stand after it
	{ id = "bot1", label = "1v1 vs bots", sub = "Normal", kind = "bot", size = 1, level = 0.3, seats = 1, ring = 60, live = true,
		at = V(0, 0, 4.2), r = 1.8, off = V(0, 1, 7.2), island = true },
	{ id = "bot2", label = "2v2 vs bots", sub = "Normal", kind = "bot", size = 2, level = 0.3, seats = 2, ring = 30 },
	{ id = "bot3", label = "3v3 vs bots", sub = "Normal", kind = "bot", size = 3, level = 0.3, seats = 3, ring = 330 },
	{ id = "pvp1", label = "1v1 vs players", sub = "Online", kind = "online", size = 1, seats = 2, ring = 120 },
	{ id = "pvp2", label = "2v2 vs players", sub = "Online", kind = "online", size = 2, seats = 4, ring = 150 },
	{ id = "boss", label = "Bosses together", sub = "Up to 4", kind = "boss", size = 4, seats = 4, ring = 210 },
	{ id = "party", label = "Private party", sub = "Your party only", kind = "party", size = 3, seats = 6, ring = 240 },
}
M.LIFT_R = 2.2 -- pad radius (m): lifts are 30 degrees apart on the ring, so pads stay 0.8 m apart
M.LIFT_RING = 10 -- ring radius around the fountain (m)
M.LIFT_WAIT, M.LIFT_FULL_WAIT = 15, 5
-- ring = angle in degrees on the ring (0 = +x, 90 = toward the spawn). 0 / 90 / 180 / 270 are the four bridge paths: kept free
function M.liftAt(q): Vector3
	if q.at then return q.at end
	local c, a = M.BY_ID.lifts.at, math.rad(q.ring)
	return c + V(math.cos(a) * M.LIFT_RING, 0, math.sin(a) * M.LIFT_RING)
end
-- where you stand after stepping off a lift (Leave, or back from its match): just inside the ring, facing the fountain
function M.offPad(q): (Vector3, Vector3)
	if q.off then return q.off, V(0, q.off.Y, -9) end -- island lift: face the shrine
	local at, c = M.liftAt(q), M.BY_ID.lifts.at
	local out = ((at - c) * V(1, 0, 1)).Unit
	local to = at - out * (M.LIFT_R + 1.2) + V(0, 1, 0)
	return to, V(c.X, to.Y, c.Z)
end
M.LIFT_BY = {} :: { [string]: any }
for _, q in M.LIFTS do M.LIFT_BY[q.id] = q end
return M
