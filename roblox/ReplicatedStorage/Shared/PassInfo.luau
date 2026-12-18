--!strict
-- Rally Pass reward tables. The theme alternates content: Edgerunners before the JoJo season, JoJo from 2026-12-14.
local D = require(script.Parent.Data.PassData) :: any
local Calendar = require(script.Parent.Calendar)
local JOJO = Calendar.season(1797206400) -- 2026-12-14 00:00 UTC
local M = { TIERS = 50, XP = 400, JOJO = JOJO, NAME = { cyber = "Edgerunners", jojo = "JoJo's Bizarre Adventure" } :: { [string]: string } }
function M.theme(season: number): string return if season >= JOJO then "jojo" else "cyber" end
function M.free(t: number, theme: string): any return (if theme == "jojo" then D.jojoFree else D.free)[t] end
function M.gold(t: number, theme: string): any return (if theme == "jojo" then D.jojoGold else D.gold)[t] end
function M.bonus(k: number): any
	return if k % 10 == 0 then { lucky = 2, scrolls = 1 } elseif k % 5 == 0 then { lucky = 1 } elseif k % 3 == 0 then { scrolls = 1 } elseif k % 2 == 0 then { spins = 1 } else { yen = 1000, tok = 10 }
end
function M.tierPrice(xp: number): number return 100 + 8 * math.min(50, xp // M.XP + 1) end
function M.missionText(id: string, n: number): string
	local c = D.cond[id]
	return if n == 1 then c.one else (string.gsub(c.many, "987", tostring(n)))
end
return M
