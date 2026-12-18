--!nonstrict
-- Play with friends (src/online.js): public or private parties in this server, teams or everyone against a boss, ghosts who watch
local HttpService = game:GetService("HttpService")
local Shared = game:GetService("ReplicatedStorage").Shared
local Net = require(Shared.Net)
local Rackets = require(Shared.Rackets)
local Tech = require(Shared.Techniques)
local B = require(Shared.Data.BossData)
local PlayerData = require(script.Parent.PlayerData)
local M = { actions = {}, of = {}, start = nil, watch = nil, inMatch = nil } -- of[Player] = party. Main fills in start, watch, inMatch
local ABC, MAX = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 6
local parties, rng = {}, Random.new()

local function state(P)
	local rows, specs = {}, {}
	for i, p in P.members do
		local d = PlayerData.get(p)
		local r, S = Rackets.BY_ID[d.racket], Tech.STANDS[d.stand]
		local skill = if S and S.tech then S.tech else d.skill
		rows[i] = { id = p.UserId, name = p.DisplayName, host = p == P.host, ready = P.ready[p] == true, gear = `{r.name} R{(d.ranks[d.racket] or 0) + 1}, {if Tech.BY_ID[skill] then Tech.BY_ID[skill].name else "no technique"}{if S then ", Phantom: " .. S.name else ""}` }
	end
	for i, p in P.specs do specs[i] = p.DisplayName end
	return { code = P.code, public = P.public, mode = P.mode, size = P.size, boss = P.boss, map = P.map, members = rows, specs = specs, playing = P.match ~= nil, host = P.host.UserId }
end
local function everyone(P, fn) for _, p in P.members do fn(p) end; for _, p in P.specs do fn(p) end end
function M.tell(P) local s = state(P); everyone(P, function(p) Net.Event:FireClient(p, "party", s) end) end
function M.leave(p)
	local P = M.of[p]
	if not P then return end
	M.of[p] = nil
	P.ready[p] = nil
	for _, l in { P.members, P.specs } do local i = table.find(l, p); if i then table.remove(l, i) end end
	if p.Parent then Net.Event:FireClient(p, "party", nil) end
	if #P.members == 0 then
		for _, q in P.specs do M.of[q] = nil; if q.Parent then Net.Event:FireClient(q, "party", nil) end end
		parties[P.code] = nil
		return
	end
	if P.host == p then P.host = P.members[1] end -- the next one in line takes over
	M.tell(P)
end
function M.unready(p) local P = M.of[p]; if P and P.ready[p] then P.ready[p] = nil; M.tell(P) end end
local function join(P, p, watch)
	if M.of[p] == P then return end
	M.leave(p)
	M.of[p] = P
	local spec = watch or #P.members >= MAX or P.match ~= nil
	table.insert(if spec then P.specs else P.members, p)
	M.tell(P)
	if P.match and spec then M.watch(p, P.match) end
end
function M.actions.parties(p)
	local out = {}
	for _, P in parties do
		if P.public then table.insert(out, { code = P.code, host = P.host.DisplayName, n = #P.members, specs = #P.specs, mode = P.mode, size = P.size, boss = P.boss, playing = P.match ~= nil, score = P.match and P.match.score and { P.match.score[1], P.match.score[2] } }) end
	end
	return { list = out, party = M.of[p] and state(M.of[p]) }
end
function M.actions.partyNew(p)
	M.leave(p)
	local code
	repeat
		code = ""
		for _ = 1, 5 do local i = rng:NextInteger(1, #ABC); code ..= string.sub(ABC, i, i) end
	until not parties[code]
	local P = { code = code, host = p, members = { p }, specs = {}, ready = {}, public = true, mode = "teams", size = 1, boss = B.order[1], map = 1 }
	parties[code] = P
	M.of[p] = P
	M.tell(P)
	return {}
end
function M.actions.partyJoin(p, _, code, watch)
	local P = type(code) == "string" and #code <= 12 and parties[string.upper(code)]
	if not P then return "No party with that code in this server" end
	if M.inMatch(p) then return "You are in a match" end
	join(P, p, watch == true)
	return {}
end
function M.actions.partyLeave(p) M.leave(p); return {} end
function M.actions.partyReady(p, _, on)
	local P = M.of[p]
	if not P or not table.find(P.members, p) then return "You are not in a party" end
	P.ready[p] = if on == true then true else nil
	M.tell(P)
	return {}
end
function M.actions.partySet(p, _, k, v)
	local P = M.of[p]
	if not P or P.host ~= p then return "Only the host can change that" end
	if k == "public" and type(v) == "boolean" then P.public = v
	elseif k == "mode" and (v == "teams" or v == "boss" or v == "race") then P.mode = v
	elseif k == "size" and (v == 1 or v == 2 or v == 3) then P.size = v
	elseif k == "map" and type(v) == "number" and v % 1 == 0 and v >= 1 and v <= 9 then P.map = v
	elseif k == "boss" and type(v) == "string" and (table.find(B.order, v) or v == "founder") then P.boss = v
	else return "Unknown setting" end
	M.tell(P)
	return {}
end
function M.actions.partyStart(p)
	local P = M.of[p]
	if not P then return "You are not in a party" end
	if P.host ~= p then -- others ask the host for a rematch
		Net.Event:FireClient(P.host, "toast", { p.DisplayName .. " wants a rematch!", "#ffcf5c" })
		return {}
	end
	if P.match then return "The party is already playing" end
	if not P.played then for _, q in P.members do if not P.ready[q] then return "Everyone has to press Ready first" end end end
	for _, q in P.members do if M.inMatch(q) then return q.DisplayName .. " is still in a match" end end
	P.size = math.max(P.size, math.ceil(#P.members / 2))
	P.played = true -- a rematch does not ask for Ready again
	local err = M.start(P)
	if err then return err end
	M.tell(P)
	return {}
end
-- the match is over or closed
function M.ended(m) for _, P in parties do if P.match == m then P.match = nil; P.played = true; table.clear(P.ready); M.tell(P) end end end
M.state = state
M.id = function() return HttpService:GenerateGUID(false) end
return M
