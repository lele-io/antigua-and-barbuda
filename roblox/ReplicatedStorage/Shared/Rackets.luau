--!strict
-- Racket stats, fuse ranks, swerve chances and drop odds (src/rackets.js)
local Data = require(script.Parent.Data.RacketData) :: any
local Jojo = require(script.Parent.Data.JojoData) :: any
local M = {}
export type Stats = { movement: number, dash: number, jump: number, power: number, speed: number, reach: number, spin: number }
local ORDER = { "movement", "dash", "jump", "power", "speed", "reach", "spin" }
M.STATS = ORDER
M.RARITIES = Data.rarities
M.RARITY = {} :: { [string]: any }
for i, r in Data.rarities do r.tier = i - 1; M.RARITY[r.id] = r end
M.LIST = Data.rackets
for _, r in Jojo.JOJO_RACKETS do
	local s = {}
	for i, k in ORDER do s[k] = r[6][i] end
	table.insert(M.LIST, { id = r[1], name = r[2], rarity = r[3], model = "classic", frame = r[4], accent = r[5], stats = s, blurb = r[7], exclusive = "pass" })
end
M.BY_ID = {} :: { [string]: any }
for _, r in M.LIST do M.BY_ID[r.id] = r end

function M.bossWeapon(r: any): boolean return r.exclusive ~= nil and r.exclusive ~= "pass" end

-- Fusing: each rank adds 1 to the two best stats; the others rise weakest first (boss weapons raise all of them every rank)
function M.stats(id: string, rank: number?): Stats
	local r = M.BY_ID[id] or M.BY_ID.practice
	local n = math.clamp(rank or 0, 0, 4)
	local s: any = {}
	if r.id == "jackpot" then for _, k in ORDER do s[k] = 1 + n end; return s end
	if r.id == "cupidium" then for _, k in ORDER do s[k] = 17 + 0.5 * n end; return s end -- its own cap
	local adj = Data.patch.adjust[r.id] or {}
	for _, k in ORDER do s[k] = math.clamp(r.stats[k] + (adj[k] or 0), 1, if r.rarity == "singular" then 14 else 12) end
	if n == 0 then return s end
	local best = table.clone(ORDER)
	table.sort(best, function(a, b)
		if r.stats[a] ~= r.stats[b] then return r.stats[a] > r.stats[b] end
		return (table.find(ORDER, a) :: number) < (table.find(ORDER, b) :: number)
	end)
	local lift = ({ 1, 2, 3, 5 })[n]
	for i, k in best do
		if i <= 2 or M.bossWeapon(r) then s[k] = math.min(14, s[k] + n)
		elseif #best - i < lift then s[k] = math.min(14, s[k] + 1) end
	end
	return s
end

function M.derive(s: Stats)
	return {
		move = 5 + 0.33 * s.movement, dashSpeed = 12 + 1.1 * s.dash, dashCd = math.max(0.15, 0.95 - 0.045 * s.dash),
		jump = 6.4 + 0.36 * s.jump, shot = 16.5 + 0.75 * s.power, chargeTime = math.max(0.15, 0.95 - 0.045 * s.speed),
		recover = math.max(0.04, 0.24 - 0.0125 * s.speed), reach = 1.45 + 0.1 * s.reach, spin = 0.32 * s.spin,
	}
end

function M.juke(id: string, rank: number?): { chance: number, late: number }
	local r, n = M.BY_ID[id] or M.BY_ID.practice, rank or 0
	local J = Data.juke[r.rarity]
	if r.id == "pickle" and n >= 4 then return { chance = 1, late = 0 } end
	local base = if r.id == "pickle" then 0.72 else J.chance
	return { chance = if n > 0 then math.min(0.9, base + (if M.bossWeapon(r) then 0.05 else 0.03) * n) else base, late = if r.id == "pickle" then 0 else J.late }
end

-- kind: "weight" (Spin), "lucky" or "daily". Returns the racket and the new pity count.
function M.summon(rng: Random, kind: string, pity: number): (any, number)
	if rng:NextInteger(1, 1562500) == 1 then return M.BY_ID.cupidium, pity end -- never touches the pity count
	if rng:NextInteger(1, 137500) == 1 then return M.BY_ID.horizon, 0 end -- same odds on every ticket
	local id = "common"
	if pity + 1 >= 40 then
		id = if rng:NextNumber() < 0.8 then "legendary" else "mythical"
	else
		local x = rng:NextNumber() * 100
		for _, r in M.RARITIES do
			if r[kind] > 0 then id = r.id; x -= r[kind]; if x <= 0 then break end end
		end
	end
	local pool = {}
	for _, r in M.LIST do if r.rarity == id and not r.exclusive then table.insert(pool, r) end end
	return pool[rng:NextInteger(1, #pool)], if M.RARITY[id].tier >= 4 then 0 else pity + 1
end

function M.random(rng: Random, maxTier: number): string
	local pool = {}
	for _, r in M.LIST do if M.RARITY[r.rarity].tier <= math.min(5, maxTier) and not r.exclusive and r.id ~= "jackpot" then table.insert(pool, r.id) end end
	return pool[rng:NextInteger(1, #pool)]
end
function M.fuseCost(id: string, rank: number): number return 100 * (M.RARITY[M.BY_ID[id].rarity].tier + 1) * (1 + rank) end
-- Yen for a spare copy of an R5 racket
M.SELL = { common = 10, uncommon = 20, rare = 40, epic = 75, legendary = 150, mythical = 250, transcendent = 500, singular = 1000, cupidium = 2000 }
M.DUPE = { 20, 40, 80, 160, 400, 1000, 2000, 4000, 8000 }
return M
