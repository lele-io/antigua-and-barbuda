--!strict
-- Ranked ratings and weekly leagues (git show b6ccda1:src/economy.js)
local M = {}
M.RANKS = { { name = "Bronze", min = 0, color = "#c98a55" }, { name = "Silver", min = 1100, color = "#c9d2dd" }, { name = "Gold", min = 1250, color = "#ffd23d" },
	{ name = "Platinum", min = 1400, color = "#5ff0d6" }, { name = "Diamond", min = 1550, color = "#6fb6ff" }, { name = "Champion", min = 1700, color = "#ff4d8d" } }
M.DIVS = { { name = "Bronze League", color = "#c98a55", level = 0.3 }, { name = "Silver League", color = "#c9d2dd", level = 0.45 }, { name = "Gold League", color = "#ffd23d", level = 0.6 },
	{ name = "Platinum League", color = "#5ff0d6", level = 0.72 }, { name = "Diamond League", color = "#6fb6ff", level = 0.84 }, { name = "Mythic League", color = "#ff4d8d", level = 0.95 } }
M.EPOCH = 1795392000 -- Monday 2026-11-23 00:00 UTC
M.WEEK = 7 * 86400
local RIVALS = { "Feathertop", "Netsplitter", "LobLord", "Kiko", "Ralliana", "Spinzo", "Courtney", "Mo Smash", "Tess Clear", "Drop Daddy", "Wingnut", "Jaxx", "Pip", "Velvet Volley", "Birdcage", "Zuzu" }
function M.rankOf(rating: number): any
	local r = M.RANKS[1]
	for _, q in M.RANKS do if rating >= q.min then r = q end end
	return r
end
function M.elo(mine: number, opp: number, won: boolean, k: number): number
	return math.round(k * ((if won then 1 else 0) - 1 / (1 + 10 ^ ((opp - mine) / 400))))
end
function M.botRating(level: number): number return 900 + level * 800 end
function M.botLevel(rating: number): number return math.clamp((rating - 900) / 800, 0.2, 0.95) end
function M.season(now: number): number return (now - M.EPOCH) // M.WEEK end

export type Row = { name: string, pts: number, you: boolean, bot: boolean }
-- The seven rivals are generated bots whose points rise through the week. The list is the same for everyone who asks.
function M.standings(userId: number, season: number, div: number, myPts: number, name: string, now: number): { Row }
	local rng = Random.new((userId * 7 + season * 1009 + div * 31) % 2 ^ 31)
	local days = math.clamp((now - (M.EPOCH + season * M.WEEK)) / 86400, 0, 7)
	local names = table.clone(RIVALS)
	local rows: { Row } = {}
	for _ = 1, 7 do
		local n = table.remove(names, rng:NextInteger(1, #names)) :: string
		local rate, start = 2 + rng:NextNumber() * 7, rng:NextNumber() * 2
		table.insert(rows, { name = n, pts = math.floor(rate * days + start), you = false, bot = true })
	end
	table.insert(rows, { name = name, pts = myPts, you = true, bot = false })
	table.sort(rows, function(a, b) if a.pts ~= b.pts then return a.pts > b.pts end; if a.you ~= b.you then return a.you end; return a.name < b.name end)
	return rows
end
return M
