--!nonstrict
-- Match replays (src/replay.js). A match records what the server sent: every event with its tick, plus the players' poses 15 times a second.
-- A clip plays through the same code as a live match, so it looks the same. Saved only when the player asks for it.
local DataStoreService = game:GetService("DataStoreService")
local HttpService = game:GetService("HttpService")
local RunService = game:GetService("RunService")
local PlayerData = require(script.Parent.PlayerData)
local Rigs = require(script.Parent.Rigs)
local M = { actions = {}, last = {} } -- last[Player] = the recording of the match they just finished
local MINE, POSTED, EVERY, MAX_BYTES = 30, 60, 4, 2500000
local store
if PlayerData.online then pcall(function() store = DataStoreService:GetDataStore(if RunService:IsStudio() then "RallyRiotClips_studio" else "RallyRiotClips_v1") end) end
local memory = {}
local function copy(v)
	if type(v) ~= "table" then return v end
	local o = {}
	for k, x in v do o[k] = copy(x) end
	return o
end
local function get(key) if store then return store:GetAsync(key) end; return memory[key] end
local function change(key, fn, ids)
	if store then return store:UpdateAsync(key, function(old) return fn(old), ids end) end
	memory[key] = fn(memory[key])
	return memory[key]
end
local function drop(key) if store then store:RemoveAsync(key) else memory[key] = nil end end

-- ------------------------------------------------------------------ recording
function M.record(m, start)
	m.rec = { start = copy(start), ev = {}, frames = buffer.create(4096), len = 0, size = 4 + #m.actors * 14, t0 = m.tick }
	m.rec.start.me, m.rec.start.clip = 0, true
end
function M.event(m, name, data)
	local R = m.rec
	if not R.full and #R.ev < 9000 then table.insert(R.ev, { m.tick - R.t0, name, copy(data) }) end
end
function M.frame(m, snap) -- snap: a packed snapshot; its first bytes are the tick, the count and the poses
	local R = m.rec
	if R.full or m.tick % EVERY ~= 0 then return end
	if R.len + R.size > MAX_BYTES then R.full = true; return end
	if R.len + R.size > buffer.len(R.frames) then
		local b = buffer.create(buffer.len(R.frames) * 2)
		buffer.copy(b, 0, R.frames, 0, R.len)
		R.frames = b
	end
	buffer.writeu32(R.frames, R.len, m.tick - R.t0)
	buffer.copy(R.frames, R.len + 4, snap, 5, R.size - 4)
	R.len += R.size
end
function M.keep(m) -- the match is over: every human may save it
	local R = m.rec
	if not R then return end
	m.rec = nil
	local frames = buffer.create(R.len)
	buffer.copy(frames, 0, R.frames, 0, R.len)
	R.frames, R.dur, R.score, R.rally = frames, (m.tick - R.t0) / 60, { m.score[1], m.score[2] }, m.longest
	for _, h in m.humans do M.last[h.player] = { rec = R, label = m.cfg.label or (if m.cfg.boss then "Boss" else `{m.cfg.size}v{m.cfg.size}`) } end
end

-- ------------------------------------------------------------------ what a player may ask
local A = M.actions
function A.clipSave(p, d)
	local L = M.last[p]
	if not L then return "There is nothing to save" end
	if #d.clips >= MINE then return "You have 30 saved clips: delete one first (Social, Clips)" end
	local R = L.rec
	local names = { {}, {} }
	for _, a in R.start.actors do table.insert(names[a.team], a.name) end
	local info = { id = HttpService:GenerateGUID(false), by = p.DisplayName, uid = p.UserId, names = { table.concat(names[1], ", "), table.concat(names[2], ", ") }, score = R.score, rally = R.rally, wall = R.start.wall, dur = math.round(R.dur), mode = L.label, at = os.time() }
	M.last[p] = nil
	local ok = pcall(change, "clip_" .. info.id, function() return { info = info, start = R.start, ev = R.ev, frames = R.frames, size = R.size } end, { p.UserId })
	if not ok then M.last[p] = L; return "The clip could not be saved. Try again." end
	table.insert(d.clips, 1, info)
	return { profile = d }
end
local board, boardAt = {}, -1e9
local function posted(fresh)
	if fresh or os.clock() - boardAt > 20 then
		local ok, v = pcall(get, "posted")
		if ok then board, boardAt = v or {}, os.clock() end
	end
	return board
end
function A.clips() return { posted = posted() } end
local function mine(d, id) for i, c in d.clips do if c.id == id then return c, i end end; return nil end
function A.clipAct(p, d, id, act)
	local c, i = mine(d, id)
	if not c then return "That clip is gone" end
	local ok = true
	if act == "post" or act == "unpost" or act == "delete" then
		if act == "post" or c.posted then
			ok = pcall(change, "posted", function(l)
				l = l or {}
				for k = #l, 1, -1 do if l[k].id == id then table.remove(l, k) end end
				if act == "post" then table.insert(l, 1, copy(c)) end
				while #l > POSTED do table.remove(l) end
				return l
			end)
		end
		if not ok then return "The clip list did not answer. Try again." end
		c.posted = act == "post" or nil
		if act == "delete" then pcall(drop, "clip_" .. id); table.remove(d.clips, i) end
	else return "Unknown request" end
	return { profile = d, posted = posted(true) }
end
local rigs = {} -- [Player] = the bodies built for the clip they watch
function M.stop(p)
	for _, r in rigs[p] or {} do r:Destroy() end
	rigs[p] = nil
end
function A.clipWatch(p, d, id)
	local allowed = mine(d, id) ~= nil
	for _, c in posted() do if c.id == id then allowed = true end end
	if not allowed or type(id) ~= "string" then return "That clip is gone" end
	local ok, v = pcall(get, "clip_" .. id)
	if not ok or not v then return "That clip is gone" end
	M.stop(p)
	local list, left = {}, 0
	rigs[p] = list
	v = { info = v.info, start = copy(v.start), ev = v.ev, frames = v.frames, size = v.size }
	for i, a in v.start.actors do
		if a.boss == "founder" then a.rig = nil; continue end
		left += 1
		task.spawn(function()
			local good, rig = pcall(Rigs.create, `c{p.UserId}_{i}_{math.floor(os.clock() * 10)}`, a.uid, a.racket, Rigs.look(a))
			if good then a.rig = rig.Name; if rigs[p] == list then table.insert(list, rig) else rig:Destroy() end end
			left -= 1
		end)
	end
	local t0 = os.clock()
	while left > 0 and os.clock() - t0 < 12 do task.wait() end
	return { clip = v }
end
function A.clipStop(p) M.stop(p); return {} end
function M.leave(p) M.stop(p); M.last[p] = nil end
return M
