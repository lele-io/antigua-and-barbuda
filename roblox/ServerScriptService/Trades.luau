--!nonstrict
-- Trading rackets and techniques with a player in this server (src/trade.js). Nothing moves until the other side accepts; then
-- both sides are checked again and swapped in one step, so an item can never be in two places.
local Players = game:GetService("Players")
local Shared = game:GetService("ReplicatedStorage").Shared
local Net = require(Shared.Net)
local Rackets = require(Shared.Rackets)
local Tech = require(Shared.Techniques)
local PlayerData = require(script.Parent.PlayerData)
local M = { actions = {} }
local MAX_SIDE, MAX_OPEN = 4, 5
local offers, nextId = {}, 0 -- [id] = { id, from, to, give = { rk, sk }, want = { rk, sk } }

local function clean(s)
	if type(s) ~= "table" or type(s.rk) ~= "table" or type(s.sk) ~= "table" then return nil end
	local rk, sk = {}, {}
	if #s.rk + #s.sk > MAX_SIDE then return nil end
	for i = 1, #s.rk do if type(s.rk[i]) ~= "string" or not Rackets.BY_ID[s.rk[i]] then return nil end; rk[i] = s.rk[i] end
	for i = 1, #s.sk do if type(s.sk[i]) ~= "string" or not Tech.BY_ID[s.sk[i]] or table.find(sk, s.sk[i]) then return nil end; sk[i] = s.sk[i] end
	return { rk = rk, sk = sk }
end
local function has(d, s)
	local need = {}
	for _, id in s.rk do need[id] = (need[id] or 0) + 1 end
	for id, n in need do if (d.inv[id] or 0) < n then return false end end
	for _, id in s.sk do if not d.skills[id] then return false end end
	return true
end
local function keepsOne(d, s) -- a player always keeps at least one racket
	local n = 0
	for _, c in d.inv do n += c end
	return n > #s.rk
end
local function take(d, s)
	for _, id in s.rk do
		d.inv[id] -= 1
		if d.inv[id] <= 0 then d.inv[id] = nil end
	end
	if not d.inv[d.racket] then d.racket = if d.inv.practice then "practice" else next(d.inv) end
	for _, id in s.sk do
		d.skills[id] = nil
		if d.skill == id then d.skill = "" end
	end
end
local function add(d, s)
	for _, id in s.rk do d.inv[id] = (d.inv[id] or 0) + 1 end
	for _, id in s.sk do if d.skills[id] then d.yen += 1500 else d.skills[id] = true end end -- a duplicate technique pays Yen
end
local function list(p)
	local out = {}
	for _, o in offers do
		if o.from == p or o.to == p then table.insert(out, { id = o.id, mine = o.from == p, name = (if o.from == p then o.to else o.from).DisplayName, give = o.give, want = o.want }) end
	end
	table.sort(out, function(a, b) return a.id > b.id end)
	return out
end
local function tell(p) Net.Event:FireClient(p, "trades", list(p)) end

function M.actions.trades(p)
	local people = {}
	for _, q in Players:GetPlayers() do if q ~= p and PlayerData.get(q) then table.insert(people, { id = q.UserId, name = q.DisplayName }) end end
	return { offers = list(p), people = people }
end
function M.actions.tradeNew(p, d, to, give, want)
	local q = type(to) == "number" and Players:GetPlayerByUserId(to)
	local g, w = clean(give), clean(want)
	if not q or q == p then return "That player is not in this server" end
	if not g or not w then return "Up to 4 items per side" end
	if #g.rk + #g.sk == 0 then return "Pick at least one thing to offer" end
	if not has(d, g) then return "You do not own everything you offered" end
	if not keepsOne(d, g) then return "Keep at least one racket" end
	if not PlayerData.saving(p) or not PlayerData.saving(q) then return "Trading needs both players' progress to be saved" end
	local n = 0
	for _, o in offers do if o.from == p then n += 1 end end
	if n >= MAX_OPEN then return "You have 5 open offers: cancel one first" end
	nextId += 1
	offers[nextId] = { id = nextId, from = p, to = q, give = g, want = w }
	tell(p); tell(q)
	Net.Event:FireClient(q, "toast", { p.DisplayName .. " sent you a trade offer", "#ffcf5c" })
	return { offers = list(p) }
end
function M.actions.tradeAct(p, d, id, act)
	local o = type(id) == "number" and offers[id]
	if not o or (o.from ~= p and o.to ~= p) then return "That offer is gone" end
	if act == "accept" then
		if o.to ~= p then return "That offer is not for you" end
		local f = PlayerData.get(o.from)
		if not f or not PlayerData.saving(p) or not PlayerData.saving(o.from) then return "Trading needs both players' progress to be saved" end
		if not has(d, o.want) then return "You do not have everything they asked for" end
		if not has(f, o.give) then offers[id] = nil; tell(p); tell(o.from); return "They no longer have what they offered" end
		if #o.want.rk > 0 and not keepsOne(d, o.want) or not keepsOne(f, o.give) then return "Both players must keep at least one racket" end
		offers[id] = nil
		take(f, o.give); take(d, o.want)
		add(f, o.want); add(d, o.give)
		PlayerData.push(p); PlayerData.push(o.from)
		PlayerData.saveNow(p); PlayerData.saveNow(o.from)
		Net.Event:FireClient(o.from, "toast", { p.DisplayName .. " accepted your trade", "#74d38f" })
	elseif act == "decline" or act == "cancel" then
		offers[id] = nil
		if o.to == p then Net.Event:FireClient(o.from, "toast", { p.DisplayName .. " declined your trade", "#ff8070" }) end
	else return "Unknown request" end
	tell(p); tell(if o.from == p then o.to else o.from)
	return { offers = list(p), profile = d }
end
function M.leave(p)
	for id, o in offers do
		if o.from == p or o.to == p then
			offers[id] = nil
			local q = if o.from == p then o.to else o.from
			if q.Parent then tell(q) end
		end
	end
end
return M
