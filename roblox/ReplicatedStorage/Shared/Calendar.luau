--!strict
-- Days, Monday weeks, two-week pass seasons and months, all in UTC
local M = {}
function M.day(now: number): number return now // 86400 end
function M.week(now: number): number return (now // 86400 + 3) // 7 end
function M.season(now: number): number return M.week(now) // 2 end
function M.month(now: number): number local t = os.date("!*t", now) :: any; return t.year * 12 + t.month end
function M.weekEnds(now: number): number return ((M.week(now) + 1) * 7 - 3) * 86400 end
function M.seasonEnds(now: number): number return ((M.season(now) + 1) * 14 - 3) * 86400 end
return M
