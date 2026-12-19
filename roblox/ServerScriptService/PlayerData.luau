--!nonstrict
-- Saved player data: one entry per player (player_{UserId}), session lock, retries, autosave, save on leave and shutdown.
local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Shared = game:GetService("ReplicatedStorage").Shared
local Net = require(Shared.Net)
local Ranks = require(Shared.Ranks)
local Cos = require(Shared.Cosmetics)

local M = { changed = nil }
local AUTOSAVE, STALE = 60, 180
-- A place that is not published (or Studio without API access) has no data store. Studio also gets its own store name,
-- so a playtest can never touch real players' saves.
local ok, store = pcall(function() return DataStoreService:GetDataStore(if RunService:IsStudio() then "RallyRiot_v1_studio" else "RallyRiot_v1") end)
M.online = ok and game.PlaceId ~= 0
local memory = {}
local JOB = if game.JobId ~= "" then game.JobId else "studio"
if not M.online then print("[Rally Riot] This place is not published, so progress is kept in memory only.") end

local function fresh()
	return {
		v = 1, yen = 0, spins = 3, lucky = 1, dspins = 0, scrolls = 0, tok = 0, pity = 0,
		inv = { practice = 1 }, ranks = {}, racket = "practice", skills = {}, skill = "", stands = {}, stand = "",
		rating = 1000, peak = 1000, ranked = { w = 0, l = 0 }, league = { season = -1, pts = 0, w = 0, l = 0, div = 0 },
		stats = { matches = 0, wins = 0, hits = 0, smashes = 0, perfects = 0, longest = 0, wall = 0, endless = 0, night = 0 }, endless = { k = 1, lv = 0.4 },
		bossBeat = {}, bossClaimed = {}, shards = {}, settings = { keys = {} }, sim = {}, seenHelp = false,
		cos = { trails = {}, titles = {}, trail = "", title = "" }, fin = {}, cineSeen = 0, clips = {}, arc = {}, arcSave = {}, arcOn = "", races = {}, raceSet = {},
	}
end
local function fill(d, base)
	for k, v in base do
		if d[k] == nil then d[k] = v elseif type(v) == "table" and type(d[k]) == "table" then fill(d[k], v) end
	end
	return d
end

local live = {} -- [Player] = { data, save (bool), dirty }
local function key(p) return "player_" .. p.UserId end
local function attempt(tries, fn)
	local err
	for i = 1, tries do
		local good, r = pcall(fn)
		if good then return true, r end
		err = r
		if i < tries then task.wait(2 ^ i) end
	end
	return false, err
end

local function read(p)
	if not M.online then return true, memory[p.UserId] end
	local held = false
	for try = 1, 5 do
		held = false
		local good, value = attempt(3, function()
			return store:UpdateAsync(key(p), function(old)
				local now = os.time()
				held = false
				if old and old.lock and old.lock.job ~= JOB and now - old.lock.t < STALE then held = true; return nil end
				old = old or { data = fresh() }
				old.lock = { job = JOB, t = now }
				return old, { p.UserId }
			end)
		end)
		if not good then return false, "The save service did not answer." end
		if not held then return true, value and value.data end
		if not p.Parent then return false, "left" end
		task.wait(5)
	end
	return false, "Your save is still open in another server."
end
local function write(p, entry, release)
	if not entry.save then return true end
	if not M.online then memory[p.UserId] = entry.data; return true end
	local lost = false
	local good, err = attempt(3, function()
		return store:UpdateAsync(key(p), function(old)
			lost = old ~= nil and old.lock ~= nil and old.lock.job ~= JOB -- another server took over: never overwrite its newer save
			if lost then return nil end
			return { data = entry.data, lock = if release then nil else { job = JOB, t = os.time() } }, { p.UserId }
		end)
	end)
	if lost then entry.save = false elseif good then task.spawn(M.saved, p, entry.data) end
	if not good then warn("[Rally Riot] Could not save", p.UserId, err) end
	return good and not lost
end

function M.load(p)
	local good, data = read(p)
	local entry = { data = fill(if good and data then data else fresh(), fresh()), save = good }
	if not p.Parent then -- left while loading: release the lock, or the next server would have to wait for it
		write(p, entry, true)
		return nil
	end
	live[p] = entry
	if not good then
		Net.Event:FireClient(p, "toast", { "Your progress could not be loaded, so this session will not be saved. " .. tostring(data) .. " Please rejoin in a few minutes.", "#ff8070" })
	end
	M.onLoad(p, entry.data)
	return entry.data
end
function M.saved(_p, _d) end -- set by Boards
function M.onLoad(_p, _d) end -- set by Main (weekly rollovers)
function M.get(p) return live[p] and live[p].data end
function M.saving(p) return live[p] ~= nil and live[p].save end
function M.saveNow(p) if live[p] then task.spawn(write, p, live[p], false) end end
function M.leaderstats(p)
	local d = M.get(p)
	if not d then return end
	local ls = p:FindFirstChild("leaderstats")
	if not ls then
		ls = Instance.new("Folder"); ls.Name = "leaderstats"
		for _, n in { "Rank", "Wins", "Title" } do local v = Instance.new(if n == "Wins" then "IntValue" else "StringValue"); v.Name = n; v.Parent = ls end
		ls.Parent = p
	end
	ls.Rank.Value = Ranks.rankOf(d.rating).name .. " " .. d.rating
	ls.Wins.Value = d.stats.wins
	local T = Cos.TITLES[d.cos.title]
	ls.Title.Value = if T then T.name else "-"
end
-- Send the profile to its owner
function M.push(p)
	local d = M.get(p)
	if d then Net.Event:FireClient(p, "profile", d); M.leaderstats(p) end
end
function M.leave(p)
	local entry = live[p]
	if not entry then return end
	live[p] = nil
	write(p, entry, true)
end

task.spawn(function()
	while true do
		task.wait(AUTOSAVE)
		for p, entry in table.clone(live) do task.spawn(write, p, entry, false) end
	end
end)
game:BindToClose(function()
	local left = 0
	for p, entry in table.clone(live) do
		left += 1
		live[p] = nil
		task.spawn(function() write(p, entry, true); left -= 1 end)
	end
	local t = os.clock()
	while left > 0 and os.clock() - t < 25 do task.wait() end
end)
M.Players = Players
return M
