--!strict
-- Techniques, awakenings, Stands and the stat effect of every buff (src/skills.js, src/player.js:163-211, src/jojo/data.js)
local D = require(script.Parent.Data.SkillData) :: any
local J = require(script.Parent.Data.JojoData) :: any
local M = { BY_ID = {} :: { [string]: any }, LIST = D.skills, AWAKEN = D.awaken, DEBUFF = D.debuffs, DEBUFF_BY = D.debuffBy, RATES = D.rates,
	DUPE_YEN = D.dupeYen, INSTANT_CD = D.instantCd, STANDS = J.STANDS, ST = J.ST, ZONE_CD = J.ZONE_CD }
for _, s in J.JOJO_SKILLS do table.insert(M.LIST, s) end
for k, a in J.JOJO_AWAKEN do M.AWAKEN[k] = a end
for _, s in M.LIST do M.BY_ID[s.id] = s end
M.DEBUFF_BY.whitesnake = "confiscated"
M.DEBUFF.dilated = { name = "Time Dilated", color = "#8a4dff", dur = 10, fx = "25% slower, weaker shots, your returns bend toward the black hole" }
M.DEBUFF.spent = { name = "Spent", color = "#6b5a85", dur = 3, fx = "30% slower after Schwarzschild Throne" }
M.DEBUFF.lovestruck = { name = "Lovestruck", color = "#ff4f93", dur = 2, fx = "your next hit flies 20% slower" }
M.DEBUFF.thorned = { name = "Thorned", color = "#e0203c", dur = 1, fx = "30% slower" }
M.DEBUFF.cubound = { name = "Rooted", color = "#ff2c4c", dur = 0.7, fx = "can't move, jump or dash, but you can swing" }
M.DEBUFF.burnout = { name = "Burnt out", color = "#8a8a92", dur = 6, fx = "technique and awakening sealed" }
M.DEBUFF.zslow = { name = "Bogged Down", color = "#b08a5a", dur = 0.2, fx = "40% slower" }
M.DEBUFF.zcut = { name = "Slashed", color = "#ff1a3a", dur = 0.2, fx = "20% weaker shots, 15% slower" }
M.DEBUFF.cracked = { name = "Cracked Racket", color = "#b0102a", dur = 10, fx = "10% weaker shots" }
M.DEBUFF.fainted = { name = "Fainted", color = "#ff1f3d", dur = 1.8, fx = "out cold: can't move" }
M.DEBUFF.iced = { name = "Ice Rink", color = "#bfefff", dur = 10, fx = "slippery floor: slow to start and stop" }
M.DEBUFF.rubbered = { name = "Rubber Court", color = "#ffffff", dur = 10, fx = "you bounce when you land" }
M.DEBUFF.warped = { name = "Slowed", color = "#3dff8a", dur = 3.5, fx = "the world crawls" }

-- Multipliers while a buff or debuff is active
M.EFFECT = {
	hacked = { move = 0.7, reach = 0.85 }, wind = { move = 1.25 }, wall = { reach = 1.5 }, flow = { reach = 1.35, chargeTime = 0.5 }, meteor = { jump = 1.22 },
	bolt = { move = 1.1, dashSpeed = 1.3, dashCd = 0.12 }, frozen = { move = 0.55, jump = 0.8, dashCd = 2 }, rubber = { reach = 2 }, wheel = { reach = 1.2, move = 1.1 },
	asura = { reach = 1.4, shot = 1.12 }, demon = { move = 1.2, jump = 1.15, reach = 1.15, shot = 1.1 }, pressed = { move = 0.15, jump = 0.5, dashCd = 4 },
	domain = { reach = 0.7, chargeTime = 1.6 }, confiscated = { reach = 0.85 }, gummed = { move = 0.65, dashCd = 1.5 }, infinity = { reach = 1.6 }, scorched = { move = 0.65 },
	rooted = { move = 0.75, dashCd = 4 }, cleaved = { move = 0.8, reach = 0.8 }, valkyrie = { reach = 1.3, move = 1.15 }, zephyr = { move = 1.2, jump = 1.12, dashCd = 0.5 },
	timestop = { move = 0.3, jump = 0.5, dashCd = 2.5 }, quaked = { move = 0.5, jump = 0.4, dashCd = 3 }, decayed = { reach = 0.75, shot = 0.85 }, trampled = { move = 0.6, dashCd = 3 },
	susanoo = { reach = 1.5, shot = 1.12 }, compass = { move = 1.25, reach = 1.2, chargeTime = 0.5 }, titan = { reach = 1.6, jump = 1.15, shot = 1.1, move = 0.9 },
	dilated = { move = 0.75, shot = 0.85 }, spent = { move = 0.7 }, thorned = { move = 0.7 }, bloomrush = { move = 1.15 }, cubound = { move = 0, jump = 0, dashSpeed = 0 },
	zslow = { move = 0.6 }, zcut = { shot = 0.8, move = 0.85 }, cracked = { shot = 0.9 }, fainted = { move = 0.05, jump = 0, reach = 0.4, dashCd = 20 },
	armored = { reach = 1.25, shot = 1.1 }, berserk = { shot = 1.15, reach = 1.1, jump = 1.12 }, warped = { move = 0.45, jump = 0.7, dashCd = 2.5, chargeTime = 1.8 },
} :: { [string]: { [string]: number } }

function M.derived(d0: any, a: { buffs: { [string]: number }, skill: string, mul: any?, perk: string?, stand: string? }): any
	local d = table.clone(d0)
	local function apply(m: any) if m then for k, v in m do if d[k] then d[k] *= v end end end end
	if a.perk == "lash" then d.reach *= 1.1 elseif a.perk == "piston" then d.shot *= 1.04 end
	local S = a.stand and M.STANDS[a.stand]
	if S and S.range == "close" then d.shot *= 1.06; d.reach *= 1.05 end
	for k, left in a.buffs do
		if k == "negative" then
			-- Negative Hollow: 1.3 s collapsed, then slow
			if left > 1.7 then apply({ move = 0.05, jump = 0, dashCd = 20, reach = 0.5, chargeTime = 3 }) else apply({ move = 0.4, jump = 0.25, dashCd = 8, chargeTime = 2 }) end
		else
			apply(M.EFFECT[k])
		end
	end
	if a.buffs.awaken and M.AWAKEN[a.skill] then
		apply(M.AWAKEN[a.skill].m)
		apply(({ rubber = { dashSpeed = 1.45 }, berserk = { dashCd = 0.7 }, armored = { dashCd = 0.7 } } :: any)[a.skill])
	end
	if a.buffs.rubbered then d.bounce = 1 end
	apply(a.mul)
	return d
end

-- A boss technique used by a player is slightly weaker the easier its boss is
local ORDER = { "frieza", "dio", "aizen", "hisoka", "ironclad", "higuruma", "sukuna", "akaza", "whitebeard", "madara", "founder" }
function M.strength(isBoss: boolean, boss: string?): number
	local i = not isBoss and boss and table.find(ORDER, boss)
	return if i then 0.9 + 0.1 * (i - 1) / (#ORDER - 1) else 1
end

function M.summon(rng: Random): any
	local x, rarity = rng:NextNumber() * 100, "uncommon"
	for _, r in { "uncommon", "rare", "epic", "legendary" } do rarity = r; x -= M.RATES[r]; if x <= 0 then break end end
	local pool = {}
	for _, s in M.LIST do if s.rarity == rarity and not s.pass and not s.boss then table.insert(pool, s) end end
	return pool[rng:NextInteger(1, #pool)]
end
return M
