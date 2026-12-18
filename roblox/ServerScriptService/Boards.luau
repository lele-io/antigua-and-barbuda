--!nonstrict
-- Leaderboards over every player (src/players.js): one sorted store per board, written when a player's progress saves.
-- A place that is not published has no stores, so it shows the players in this server.
local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Shared = game:GetService("ReplicatedStorage").Shared
local Rackets = require(Shared.Rackets)
local PlayerData = require(script.Parent.PlayerData)
local M = { actions = {} }
local VALUE = {
	wins = function(d) return d.stats.wins end,
	rate = function(d) return if d.stats.matches >= 5 then math.round(d.stats.wins / d.stats.matches * 100) else 0 end,
	smash = function(d) return d.stats.smashes end,
	rally = function(d) return d.stats.longest end,
	coll = function(d) local n = 0; for id, c in d.inv do if c > 0 and Rackets.BY_ID[id] then n += 1 end end; return n end,
	pass = function(d) return d.pass and d.pass.xp // 400 or 0 end,
	wall = function(d) return d.stats.wall end,
	night = function(d) return d.stats.night end,
	rating = function(d) return d.rating end,
}
for i = 1, 9 do -- races: best lap per course in ms. Sorted stores go highest first, so the time is kept as a countdown from 10 minutes
	VALUE["race" .. i] = function(d) local t = d.races[tostring(i)]; return if t then math.max(0, 600000 - t) else 0 end
end
local store = {}
if PlayerData.online then
	for id in VALUE do pcall(function() store[id] = DataStoreService:GetOrderedDataStore("Board_" .. id .. (if RunService:IsStudio() then "_studio" else "")) end) end
end
local sent = setmetatable({}, { __mode = "k" })
function PlayerData.saved(p, d)
	local S = sent[p] or {}
	sent[p] = S
	for id, f in VALUE do
		local v = f(d)
		if store[id] and v > 0 and S[id] ~= v then
			S[id] = v
			pcall(store[id].SetAsync, store[id], tostring(p.UserId), v)
		end
	end
end
local names, cache = {}, {}
local function nameOf(id)
	if not names[id] then
		local ok, n = pcall(Players.GetNameFromUserIdAsync, Players, id)
		names[id] = if ok then n else "Player"
	end
	return names[id]
end
function M.actions.board(p, _, id)
	if type(id) ~= "string" or not VALUE[id] then return "Unknown board" end
	local rows = {}
	if store[id] then
		local c = cache[id]
		if not c or os.clock() - c.t > 60 then
			local ok, page = pcall(function() return store[id]:GetSortedAsync(false, 50):GetCurrentPage() end)
			if not ok then return "The leaderboard did not answer. Try again." end
			c = { t = os.clock(), page = page }
			cache[id] = c
		end
		for i, e in c.page do local uid = tonumber(e.key); rows[i] = { name = nameOf(uid), v = e.value, you = uid == p.UserId } end
	else
		for _, q in Players:GetPlayers() do
			local d = PlayerData.get(q)
			if d and d.pass and VALUE[id](d) > 0 then table.insert(rows, { name = q.DisplayName, v = VALUE[id](d), you = q == p }) end
		end
		table.sort(rows, function(a, b) return a.v > b.v end)
	end
	return { rows = rows, all = store[id] ~= nil }
end
return M
