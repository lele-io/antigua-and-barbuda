--!strict
-- Luck dice and finishes for the summon cutscene (docs/prompts/PROMPT_SNIPE.md, Phase A). Numbers live in Config.SUMMON.
-- One roll of 2-3 dice gives LUCK xN (faces added up). N is a REAL multiplier on the weight of the boosted rarities of that pull
-- (Config.SUMMON.boostFrom). Those weights are first divided by DIV[kind], solved at load so the average over every dice roll keeps the
-- ticket's old drop rates. The server rolls everything; the odds screen shows the same numbers (Luck.average, Luck.rates).
local Shared = script.Parent
local C = require(Shared.Config)
local Rackets = require(Shared.Rackets)
local Tech = require(Shared.Techniques)
local S = C.SUMMON
local M = {}

local function sorted(t: { [number]: number }): { { number } }
	local out, tot = {}, 0
	for k, w in t do tot += w end
	for k, w in t do table.insert(out, { k, w / tot }) end
	table.sort(out, function(a, b) return a[1] < b[1] end)
	return out
end
M.COUNTS = sorted(S.dice.count) -- { { dice, chance } }
M.FACES = sorted(S.dice.face) -- { { face, chance } }

-- every possible total with its chance
local DIST = {}
do
	local acc = {}
	for _, c in M.COUNTS do
		local dist: { [number]: number } = { [0] = 1 }
		for _ = 1, c[1] do
			local nd = {}
			for t, p in dist do for _, f in M.FACES do nd[t + f[1]] = (nd[t + f[1]] or 0) + p * f[2] end end
			dist = nd
		end
		for t, p in dist do acc[t] = (acc[t] or 0) + p * c[2] end
	end
	for t, p in acc do table.insert(DIST, { t, p }) end
	table.sort(DIST, function(a, b) return a[1] < b[1] end)
end
M.DIST = DIST -- { { total, chance } }

-- base weights per ticket kind ("weight" = Spin, "lucky", "daily", "scroll"), rarest last
local BASE: { [string]: { { id: string, w: number, tier: number } } } = {}
for _, k in { "weight", "lucky", "daily", "scroll" } do
	local list = {}
	for _, r in Rackets.RARITIES do
		local w = if k == "scroll" then Tech.RATES[r.id] else r[k]
		if type(w) == "number" and w > 0 then table.insert(list, { id = r.id, w = w, tier = r.tier }) end
	end
	BASE[k] = list
end
M.BASE = BASE

local DIV: { [string]: number } = {}
for k, list in BASE do
	local from, B, R = S.boostFrom[k] or 2, 0, 0
	for _, q in list do if q.tier >= from then B += q.w else R += q.w end end
	if B == 0 or R == 0 then DIV[k] = 1; continue end
	local target = B / (B + R)
	local function f(D)
		local s = 0
		for _, e in DIST do local b = B * e[1] / D; s += e[2] * b / (b + R) end
		return s
	end
	local lo, hi = -4, 14 -- log2 of the divisor
	for _ = 1, 60 do
		local mid = (lo + hi) / 2
		if f(2 ^ mid) > target then lo = mid else hi = mid end
	end
	DIV[k] = 2 ^ ((lo + hi) / 2)
end
M.DIV = DIV

-- chance (0..1) of each rarity for one pull with LUCK xL
function M.rates(kind: string, L: number): { [string]: number }
	local from, D, out, tot = S.boostFrom[kind] or 2, DIV[kind] or 1, {}, 0
	for _, q in BASE[kind] do
		local w = if q.tier >= from and DIV[kind] ~= 1 then q.w * L / D else q.w
		out[q.id] = w
		tot += w
	end
	for id, w in out do out[id] = w / tot end
	return out
end
-- the real odds of one pull before the dice are rolled
function M.average(kind: string): { [string]: number }
	local avg = {}
	for _, e in DIST do for id, p in M.rates(kind, e[1]) do avg[id] = (avg[id] or 0) + e[2] * p end end
	return avg
end
-- chance of the boosted rarities together at LUCK xL
function M.boosted(kind: string, L: number): number
	local from, r, s = S.boostFrom[kind] or 2, M.rates(kind, L), 0
	for _, q in BASE[kind] do if q.tier >= from then s += r[q.id] end end
	return s
end
function M.oneIn(kind: string, L: number, id: string): number
	local r = Rackets.RARITY[id]
	if r and r.odds then return r.odds end
	local p = M.rates(kind, L)[id]
	return if p and p > 0 then math.max(1, math.round(1 / p)) else 1
end

local function weighted(rng: Random, list: { { number } }): number
	local x = rng:NextNumber()
	for _, q in list do x -= q[2]; if x <= 0 then return q[1] end end
	return list[#list][1]
end
-- { faces }, total
function M.roll(rng: Random): ({ number }, number)
	local faces, total = {}, 0
	for _ = 1, weighted(rng, M.COUNTS) do
		local f = weighted(rng, M.FACES)
		table.insert(faces, f)
		total += f
	end
	return faces, total
end
function M.pick(rng: Random, kind: string, L: number): string
	local r, x, last = M.rates(kind, L), rng:NextNumber(), "common"
	for _, q in BASE[kind] do
		last = q.id
		x -= r[q.id]
		if x <= 0 then return q.id end
	end
	return last
end

-- racket pull: (racket, new pity, guaranteed?)
function M.racket(rng: Random, kind: string, pity: number, L: number): (any, number, boolean)
	if rng:NextInteger(1, 1562500) == 1 then return Rackets.BY_ID.cupidium, pity, false end -- never touches the pity count
	if rng:NextInteger(1, 137500) == 1 then return Rackets.BY_ID.horizon, 0, false end -- same odds on every ticket
	local id, forced = "common", false
	if pity + 1 >= 40 then
		id, forced = if rng:NextNumber() < 0.8 then "legendary" else "mythical", true
	else
		id = M.pick(rng, kind, L)
	end
	local pool = {}
	for _, r in Rackets.LIST do if r.rarity == id and not r.exclusive then table.insert(pool, r) end end
	return pool[rng:NextInteger(1, #pool)], if Rackets.RARITY[id].tier >= 4 then 0 else pity + 1, forced
end
function M.skill(rng: Random, L: number): any
	local rarity = M.pick(rng, "scroll", L)
	local pool = {}
	for _, s in Tech.LIST do if s.rarity == rarity and not s.pass and not s.boss then table.insert(pool, s) end end
	return pool[rng:NextInteger(1, #pool)]
end
M.FIN_ORDER = { "rainbow", "shiny" }
function M.finish(rng: Random): string?
	for _, k in M.FIN_ORDER do if rng:NextInteger(1, S.finish[k].oneIn) == 1 then return k end end
	return nil
end
-- rank of a finish, for "keep the best"
function M.finRank(f: string?): number return if f == "rainbow" then 2 elseif f == "shiny" then 1 else 0 end

return M
