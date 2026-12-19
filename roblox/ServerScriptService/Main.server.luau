--!nonstrict
-- Server entry: players, matches, the match queue, and the one remote clients may ask things through.
local Currency = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared"):WaitForChild("Currency"))
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Shared = game:GetService("ReplicatedStorage").Shared
local Net = require(Shared.Net)
local Ranks = require(Shared.Ranks)
local Rackets = require(Shared.Rackets)
local Config = require(Shared.Config)
local PlayerData = require(script.Parent.PlayerData)
local Progress = require(script.Parent.Progress)
local Modes = require(script.Parent.Modes)
local Domain = require(script.Parent.Domain)
local Match = require(script.Parent.Match)
local Trades = require(script.Parent.Trades)
local Parties = require(script.Parent.Parties)
local Clips = require(script.Parent.Clips)
local Boards = require(script.Parent.Boards)
local Lobby = require(script.Parent.Lobby)

local matches = {} -- [Player] = match
local running = {} -- set of matches
local watching = {} -- [Player] = match they spectate
local queue = {} -- { p, d, size, ranked, t }
local buckets = {} -- rate limits

local function spend(p, kind, rate, cap)
	local b = buckets[p]
	if not b then return false end
	local now = os.clock()
	local k = b[kind] or { v = cap, t = now }
	b[kind] = k
	k.v, k.t = math.min(cap, k.v + (now - k.t) * rate), now
	if k.v < 1 then return false end
	k.v -= 1
	return true
end

-- ------------------------------------------------------------------ match end
local RUNS = { gate = true, matrix = true, tower = true } -- these continue on their own page instead of "again"
local function settle(m, p, r, cfg)
	local d = PlayerData.get(p)
	if not d then return end
	Progress.refresh(d)
	local a
	for _, q in m.actors do if q.player == p then a = q end end
	r.racket, r.rank = a.racket, a.rank
	local xp0 = d.pass.xp
	local yen = Progress.payout(d, r, cfg)
	local lines, got, nextReq = Modes.finish(d, r, cfg)
	Progress.record(d, r, cfg)
	local change = nil
	if cfg.kind == "ranked" or cfg.kind == "rankedBot" then
		local opp, n, real = 0, 0, false
		for _, L in cfg.list do
			if L.team ~= a.team then
				opp += L.rating or Ranks.botRating(cfg.level)
				n += 1
				real = real or L.kind == "human"
			end
		end
		change = Ranks.elo(d.rating, opp / n, r.won, if real then 32 else 16)
		local was = Ranks.rankOf(d.rating)
		d.rating = math.max(0, d.rating + change)
		d.peak = math.max(d.peak, d.rating)
		d.ranked[if r.won then "w" else "l"] += 1
		local is = Ranks.rankOf(d.rating)
		if is.name ~= was.name then table.insert(lines, if is.min > was.min then "Ranked up to " .. is.name .. "!" else "Dropped to " .. is.name) end
	elseif cfg.kind == "league" then
		Progress.league(d, p.UserId, p.DisplayName)
		d.league.pts += if r.won then 3 else 1
		d.league[if r.won then "w" else "l"] += 1
		table.insert(lines, `League points: +{if r.won then 3 else 1}`)
	end
	PlayerData.push(p)
	Net.Event:FireClient(p, "over", {
		won = r.won, score = { m.score[1], m.score[2] }, team = r.team, yen = yen, xp = d.pass.xp - xp0, lines = lines, got = got, next = nextReq, stats = r.stats, rating = change and d.rating, change = change,
		kind = cfg.kind, wall = cfg.wall, endless = cfg.endless ~= nil, req = cfg.req, run = cfg.sim ~= nil and RUNS[cfg.sim.mode] == true, label = cfg.label,
	})
end
-- Everyone still looking at a match that is going away
local function close(m)
	Parties.ended(m)
	for p, x in table.clone(watching) do if x == m then watching[p] = nil; Net.Event:FireClient(p, "gone", { "The match is over." }) end end
	running[m] = nil
	m:destroy()
end
local function onEnd(m, results)
	running[m] = nil
	Clips.keep(m)
	Parties.ended(m)
	for p, x in watching do if x == m then Net.Event:FireClient(p, "over", { watch = true, won = m.score[1] > m.score[2], team = 1, score = { m.score[1], m.score[2] }, kind = "watch", label = m.cfg.label, stats = { longest = m.longest, dur = m.playT } }) end end
	for p, r in results do task.spawn(settle, m, p, r, m.cfg) end
	task.delay(90, function()
		for p, x in table.clone(matches) do if x == m then matches[p] = nil end end
		for p, x in table.clone(watching) do if x == m then watching[p] = nil end end
		m:destroy()
	end)
end
local function leaveMatch(p, gone)
	local m = matches[p]
	if not m then return end
	matches[p] = nil
	if m.state ~= "over" and m.state ~= "load" then
		if m.endless and not gone then
			m:finish() -- ending an Endless run is how it finishes
		elseif m.cfg.kind == "ranked" then -- leaving a ranked match counts as a loss
			for _, h in table.clone(m.humans) do
				if h.player == p then
					h.stats.longest, h.stats.dur = m.longest, m.playT
					settle(m, p, { won = false, mine = m.score[h.team], theirs = m.score[3 - h.team], stats = h.stats, team = h.team, adapts = 0 }, m.cfg)
				end
			end
		end
	end
	m:leave(p)
	if #m.humans == 0 then close(m) end
end
local function stopWatching(p)
	local m = watching[p]
	if m then watching[p] = nil; m:unwatch(p) end
end
local function launch(cfg, players)
	local m = Match.new(cfg, onEnd)
	for _, p in players do
		Lobby.park(p)
		stopWatching(p)
		leaveMatch(p)
		matches[p] = m
		for i = #queue, 1, -1 do if queue[i].p == p then table.remove(queue, i) end end
	end
	running[m] = true
	task.spawn(m.start, m)
	return m
end

-- ------------------------------------------------------------------ queue (this server only)
local function unqueue(p) for i = #queue, 1, -1 do if queue[i].p == p then table.remove(queue, i) end end end
local function tellQueue()
	for _, e in queue do
		local n = 0
		for _, o in queue do if o.size == e.size and o.ranked == e.ranked then n += 1 end end
		Net.Event:FireClient(e.p, "queue", { size = e.size, ranked = e.ranked, n = n, need = e.size * 2, wait = math.floor(os.clock() - e.t) })
	end
end
local function matchUp()
	for _, ranked in { true, false } do
		for size = 1, 3 do
			local list = {}
			for _, e in queue do if e.size == size and e.ranked == ranked then table.insert(list, e) end end
			if #list == 0 then continue end
			table.sort(list, function(a, b) return a.t < b.t end) -- longest waiting first
			if #list < size * 2 and os.clock() - list[1].t < 12 then continue end -- after 12 s bots fill the empty seats
			local take, players = {}, {}
			for i = 1, math.min(#list, size * 2) do
				take[i], players[i] = list[i], list[i].p
			end
			local cfg = Modes.online(take, size, ranked)
			cfg.req = { kind = "queue", size = size, ranked = ranked }
			launch(cfg, players)
		end
	end
end

-- ------------------------------------------------------------------ what a client may ask
local Ask = {}
-- Smash Summon hit timing, graded on the SERVER's clock (Config.SUMMON.smash): the client asks "toss" when the birdie leaves the
-- portal and sends its pull request when the player presses. The gap between the two arrivals is the player's timing (the network
-- delay is in both, so it cancels out). Whatever grade the client sends is ignored.
local tossAt = {} -- [Player] = os.clock() of the last "toss"
function Ask.toss(p)
	tossAt[p] = os.clock()
	return {}
end
local function serverGrade(p): string
	local t0 = tossAt[p]
	tossAt[p] = nil -- one toss, one pull
	local Z = Config.SUMMON.smash
	if not t0 then return "good" end
	local dt = os.clock() - t0
	if dt < Z.earliest or dt > Z.expire then return "good" end
	local e = math.abs(dt - Z.toss)
	return if e <= Z.perfect + Z.jitter then "perfect" elseif e <= Z.great + Z.jitter then "great" else "good"
end
function Ask.play(p, d, q)
	local cfg = Modes.build(p, d, q)
	if type(cfg) == "string" then return cfg end
	launch(cfg, { p })
	return {}
end
function Ask.queue(p, d, size, ranked)
	if not Progress.int(size, 1, 3) then return "Unknown match" end
	local m = matches[p]
	if m and m.state ~= "over" then return "You are in a match" end
	unqueue(p)
	Parties.leave(p)
	stopWatching(p)
	table.insert(queue, { p = p, d = d, size = size, ranked = ranked == true, t = os.clock() })
	tellQueue()
	return {}
end
function Ask.unqueue(p) unqueue(p); return {} end
function Ask.leave(p) stopWatching(p); leaveMatch(p); return {} end
function Ask.pause(p, _, on)
	local m = matches[p]
	if not m or #m.humans ~= 1 or m.cfg.online then return "This match cannot be paused" end
	m.paused = on == true
	return {}
end
function Ask.standings(p, d)
	Progress.league(d, p.UserId, p.DisplayName)
	return { rows = Ranks.standings(p.UserId, d.league.season, d.league.div, d.league.pts, p.DisplayName, os.time()) }
end
function Ask.players()
	local rows = {}
	for _, q in Players:GetPlayers() do
		local d = PlayerData.get(q)
		if d then table.insert(rows, { name = q.DisplayName, rating = d.rating, wins = d.stats.wins, wall = d.stats.wall, racket = d.racket, skill = d.skill, title = d.cos.title, smashes = d.stats.smashes, longest = d.stats.longest, played = d.stats.matches, pass = d.pass.xp // 400, races = d.races }) end
	end
	table.sort(rows, function(a, b) return a.rating > b.rating end)
	return { rows = rows }
end
-- Studio-only test hook (never in a live server): workspace attribute DevGrant = n gives every player n of each ticket.
if game:GetService("RunService"):IsStudio() then
	workspace:GetAttributeChangedSignal("DevGrant"):Connect(function()
		local n = tonumber(workspace:GetAttribute("DevGrant")) or 0
		for _, q in Players:GetPlayers() do
			local d = PlayerData.get(q)
			if d then d.spins += n; d.lucky += n; d.dspins += n; d.scrolls += n end
		end
	end)
end
Net.Action.OnServerInvoke = function(p, name, ...)
	if type(name) ~= "string" or not spend(p, "ask", 6, 12) then return { error = "Too fast, try again" } end
	local d = PlayerData.get(p)
	if not d then return { error = "Still loading your progress" } end
	Progress.refresh(d)
	Modes.state(d)
	if name == "profile" then return { profile = d, now = os.time() } end
	local out
	if Ask[name] then
		out = Ask[name](p, d, ...)
	elseif Trades.actions[name] then out = Trades.actions[name](p, d, ...)
	elseif Boards.actions[name] then out = Boards.actions[name](p, d, ...)
	elseif Parties.actions[name] then out = Parties.actions[name](p, d, ...)
	elseif Lobby.actions[name] then out = Lobby.actions[name](p, d, ...)
	elseif Clips.actions[name] then
		if not spend(p, "clips", 0.5, 6) then return { error = "Too fast, try again" } end
		out = Clips.actions[name](p, d, ...)
	elseif Progress.actions[name] then
		local args = table.pack(...)
		-- the hit grade of a pull is the server's own (see serverGrade), never the client's
		if name == "summon" then args[3], args.n = serverGrade(p), math.max(args.n, 3)
		elseif name == "scroll" then args[2], args.n = serverGrade(p), math.max(args.n, 2) end
		out = Progress.actions[name](d, table.unpack(args, 1, args.n))
		if type(out) == "table" then out.profile = d; PlayerData.leaderstats(p) end
		if name == "equip" then Parties.unready(p); Lobby.dress(p) end
		if name == "summon" then Lobby.notePull(p, out) end
		-- rage-quit safe: a pull is written to the data store at once, before the client plays the cutscene
		if (name == "summon" or name == "scroll") and type(out) == "table" and not out.error then PlayerData.saveNow(p) end
	else
		out = "Unknown request"
	end
	return if type(out) == "string" then { error = out } else out
end
Net.Input.OnServerEvent:Connect(function(p, b)
	local m = matches[p]
	if not m or not spend(p, "input", 70, 40) then return end
	local frames = Net.unpackInputs(b)
	if not frames then return end
	for _, h in m.humans do if h.player == p then m:onInputs(h, frames) end end
end)

Net.Event.OnServerEvent:Connect(function(p, name, v)
	local m = matches[p]
	if name == "clash" and m and spend(p, "clash", 25, 12) then Domain.press(m, p, v) end
end)

Lobby.launch = launch
Lobby.inMatch = function(p) local m = matches[p]; return (m ~= nil and m.state ~= "over") or watching[p] ~= nil end

-- ------------------------------------------------------------------ parties and spectators
function Parties.inMatch(p) local m = matches[p]; return m ~= nil and m.state ~= "over" end
function Parties.watch(p, m)
	if m.dead or Parties.inMatch(p) then return end
	stopWatching(p)
	leaveMatch(p)
	watching[p] = m
	m:watch(p)
end
function Parties.start(P)
	local entries = {}
	for i, p in P.members do
		local d = PlayerData.get(p)
		if not d then return "Someone is still loading" end
		if P.mode == "boss" and i > 4 then return "A boss fight takes four players at most" end
		entries[i] = { p = p, d = d }
	end
	local m = launch(Modes.party(entries, P.mode, P.size, P.boss), P.members)
	P.match = m
	for _, p in P.specs do Parties.watch(p, m) end
	return nil
end
Net.Ghost.OnServerEvent:Connect(function(p, x, y, z)
	local m = watching[p]
	if not m or not spend(p, "ghost", 14, 6) then return end
	for _, v in { x, y, z } do if type(v) ~= "number" or v ~= v or math.abs(v) > 200 then return end end
	if not (x and y and z) then return end
	for _, h in m.humans do Net.Ghost:FireClient(h.player, p.UserId, p.DisplayName, x, y, z) end
	for _, q in m.specs do if q ~= p then Net.Ghost:FireClient(q, p.UserId, p.DisplayName, x, y, z) end end
end)

-- ------------------------------------------------------------------ lifecycle
PlayerData.onLoad = function(p, d)
	Progress.refresh(d)
	Modes.state(d)
	if not Rackets.BY_ID[d.racket] then d.racket = "practice" end
	local result = Progress.league(d, p.UserId, p.DisplayName)
	if result then Net.Event:FireClient(p, "toast", { `League week over: you placed #{result.place}. +{result.reward.yen} {Currency.NAME}, +{result.reward.spins} Spins`, "#ffd23d" }) end
end
local function join(p)
	if buckets[p] then return end
	buckets[p] = {}
	PlayerData.load(p)
	PlayerData.push(p)
end
Players.PlayerAdded:Connect(join)
for _, p in Players:GetPlayers() do task.spawn(join, p) end
Players.PlayerRemoving:Connect(function(p)
	unqueue(p)
	stopWatching(p)
	leaveMatch(p, true)
	Parties.leave(p)
	Trades.leave(p)
	Clips.leave(p)
	PlayerData.leave(p)
	buckets[p] = nil
	tossAt[p] = nil
end)
RunService.Heartbeat:Connect(function(dt)
	for m in table.clone(running) do
		local ok, err = pcall(m.update, m, dt)
		if ok then continue end
		-- one broken match must not stop the others
		warn("[Rally Riot] A match stopped:", err)
		running[m] = nil
		for p, x in table.clone(matches) do
			if x == m then matches[p] = nil; Net.Event:FireClient(p, "gone", { "The match hit an error and was closed." }) end
		end
		close(m)
	end
end)
task.spawn(function()
	while true do
		task.wait(1)
		if #queue > 0 then matchUp(); tellQueue() end
	end
end)

-- Studio only: lets a test script change a test player's profile (give a technique, Feathers...). Never exists on a live server.
if game:GetService("RunService"):IsStudio() then
	local f = Instance.new("BindableFunction")
	f.Name = "StudioTest"
	-- path like "skills.flame" or "yen"; sets that field of the live profile ("?path" reads it)
	f.OnInvoke = function(p, path, value)
		local d = PlayerData.get(p)
		if not d then return false end
		-- "?inv" reads a field instead (used by the rage-quit test: is the pull in the profile before the cutscene ends?)
		if string.sub(path, 1, 1) == "?" then
			for _, k in string.split(string.sub(path, 2), ".") do d = type(d) == "table" and d[k] or nil end
			return d
		end
		local keys = string.split(path, ".")
		for i = 1, #keys - 1 do
			if type(d[keys[i]]) ~= "table" then d[keys[i]] = {} end
			d = d[keys[i]]
		end
		d[keys[#keys]] = value
		PlayerData.push(p)
		return true
	end
	f.Parent = game:GetService("ServerStorage")
end
