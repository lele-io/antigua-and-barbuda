--!nonstrict
-- Currency, rewards, payouts, shop, gacha, Rally Pass, missions, events, leagues (src/economy.js, src/pass.js, src/events.js)
local Currency = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared"):WaitForChild("Currency"))
local Shared = game:GetService("ReplicatedStorage").Shared
local C = require(Shared.Config)
local Rackets = require(Shared.Rackets)
local Tech = require(Shared.Techniques)
local Luck = require(Shared.Luck)
local Ranks = require(Shared.Ranks)
local Calendar = require(Shared.Calendar)
local Pass = require(Shared.PassInfo)
local Keys = require(Shared.Keys)
local Events = require(Shared.Data.EventData)
local PassData = require(Shared.Data.PassData)
local Bosses = require(Shared.Data.BossData)
local M = {}
local rng = Random.new()
local NUM = { "yen", "spins", "lucky", "dspins", "scrolls", "tok" }

-- ------------------------------------------------------------------ rewards
-- Gives a reward and adds what was really received to `got` (a list the client shows)
function M.grant(d, r, got)
	local out = {}
	for _, k in NUM do if r[k] then d[k] += r[k]; out[k] = r[k] end end
	for kind, pay in { trail = 1000, title = 500 } do -- one you already own pays Yen
		local id, own = r[kind], d.cos[kind .. "s"]
		if not id then continue end
		if own[id] then d.yen += pay; out.yen = (out.yen or 0) + pay; continue end
		own[id], out[kind] = true, id
		if d.cos[kind] == "" then d.cos[kind] = id end
	end
	if r.xp then M.addXp(d, r.xp); out.xp = r.xp end
	if r.racket then d.inv[r.racket] = (d.inv[r.racket] or 0) + 1; out.racket = r.racket end
	if r.skill then
		if d.skills[r.skill] then local y = Tech.DUPE_YEN[Tech.BY_ID[r.skill].rarity]; d.yen += y; out.yen = (out.yen or 0) + y else d.skills[r.skill] = true; out.skill = r.skill end
	end
	if r.stand then d.stands[r.stand] = true; out.stand = r.stand end
	if got then table.insert(got, out) end
	return out
end

-- ------------------------------------------------------------------ calendar rollovers: call before touching pass / events / league
local function pickPool(kind, n, seed)
	local r, pool, out = Random.new(seed), {}, {}
	for _, q in PassData.pool do if q[kind] then table.insert(pool, q) end end
	for _ = 1, n do
		local q = table.remove(pool, r:NextInteger(1, #pool))
		table.insert(out, { id = q.id, n = 0, need = q[kind], got = false })
	end
	return out
end
function M.refresh(d)
	local now = os.time()
	local day, week, season = Calendar.day(now), Calendar.week(now), Calendar.season(now)
	if not d.pass or d.pass.season ~= season then
		if d.pass then -- pay what was earned but not claimed
			local theme = Pass.theme(d.pass.season)
			for t = 1, math.min(50, d.pass.xp // 400) do
				if not table.find(d.pass.claimed, t) then M.grant(d, Pass.free(t, theme)) end
				if d.pass.gold and not table.find(d.pass.claimedGold, t) then M.grant(d, Pass.gold(t, theme)) end
			end
			local old = d.arcSave[theme] -- an ended pass can be unlocked again later and carries on from here
			if theme ~= Pass.theme(season) then d.arcSave[theme] = { xp = math.max(old and old.xp or 0, math.min(d.pass.xp, 20000)), gold = d.pass.gold or (old ~= nil and old.gold) } end
		end
		d.pass = { season = season, xp = 0, gold = false, claimed = {}, claimedGold = {}, bonus = 0 }
	end
	d.quests = d.quests or {}
	if d.quests.day ~= day then d.quests.day = day; d.quests.daily = pickPool("d", PassData.daily.n, day * 31 + 7) end
	if d.quests.week ~= week then d.quests.week = week; d.quests.weekly = pickPool("w", PassData.weekly.n, week * 977 + 3) end
	if not d.event or d.event.week ~= week then
		d.event = { week = week, n = { 0, 0, 0, 0, 0 }, got = { false, false, false, false, false }, fin = false, shop = {}, check = { n = 0, day = -1 } }
	end
	local month = Calendar.month(now)
	if not d.trials or d.trials.month ~= month then d.trials = { month = month, stars = {}, got = {} } end
	return d
end
function M.addXp(d, xp)
	M.refresh(d)
	if d.pass.gold then xp = math.round(xp * 1.25) end
	d.pass.xp += xp
	return xp
end
-- Match XP also goes to the past pass the player is playing again (up to tier 50)
function M.arcXp(d, xp)
	local A = d.arc[d.arcOn]
	if A and d.arcOn ~= Pass.theme(d.pass.season) then A.xp = math.min(20000, A.xp + xp) end
end
local function eventDef(d) return PassData.events[d.event.week % #PassData.events + 1] end
-- inc(id) -> amount for this mission type
local function bump(d, inc)
	local function add(q, id, need)
		local v = inc(id)
		if v <= 0 then return q end
		return math.min(need, if PassData.cond[id].max then math.max(q, v) else q + v)
	end
	for _, list in { d.quests.daily, d.quests.weekly } do for _, q in list do q.n = add(q.n, q.id, q.need) end end
	for i, s in eventDef(d).steps do d.event.n[i] = add(d.event.n[i], s[1], s[2]) end
end
function M.questEvent(d, id, n) M.refresh(d); bump(d, function(k) return if k == id then n else 0 end) end

-- ------------------------------------------------------------------ match payout
local KIND = { ranked = 2, rankedBot = 1.3, league = 1.6 }
function M.difficulty(cfg)
	if KIND[cfg.kind] then return KIND[cfg.kind] end
	if cfg.bosses and #cfg.bosses > 1 then
		local s = 0
		for _, id in cfg.bosses do s += Bosses.bosses[id].mult end
		return math.round(s / #cfg.bosses * 15) / 10
	end
	if cfg.boss then return Bosses.bosses[cfg.boss].mult end
	if cfg.online then return 1.5 end
	local l = cfg.level or 0.3
	return if l >= 0.95 then 5 elseif l >= 0.85 then 2.5 elseif l >= 0.4 then 1.6 elseif l >= 0.3 then 1 else 0.6
end
function M.payout(d, r, cfg)
	local yen
	if cfg.wall then
		local n = r.stats.longest
		yen = (4 * n + 0.08 * n * n) * 1.5
	else
		if r.won then yen = 100 + math.max(0, r.mine - r.theirs) * 12 + (if r.theirs == 0 then 60 else 0) + (if (cfg.level or 0) >= 0.95 then 200 else 0)
		else yen = 30 + math.min(50, r.mine) * 5 end
		yen = (yen + math.min(10, r.stats.smashes) * 3 + math.min(15, r.stats.longest)) * M.difficulty(cfg) * (cfg.rewardK or 1) * 1.5
	end
	if r.racket == "jackpot" then yen *= 3 + (r.rank or 0) end -- Penny Pincher
	local fin = d.fin and d.fin[r.racket] -- Shiny / Rainbow finish: tiny payout bonus (Config.SUMMON.finish)
	if fin and C.SUMMON.finish[fin] then yen *= 1 + C.SUMMON.finish[fin].payK end
	yen = math.round(yen)
	d.yen += yen
	return yen
end
-- Pass XP, missions, weekly event and lifetime stats
function M.record(d, r, cfg)
	M.refresh(d)
	local s, level = r.stats, cfg.level or 0.3
	local st = d.stats
	st.hits += s.hits; st.smashes += s.smashes; st.perfects += s.perfects
	if cfg.wall then st.wall = math.max(st.wall, s.longest)
	elseif cfg.endless then st.endless = math.max(st.endless, r.mine)
	else
		st.matches += 1
		if r.won then st.wins += 1; if (cfg.level or 0) >= 0.95 then st.night += 1 end end
		st.longest = math.max(st.longest, s.longest)
	end
	local online, boss = cfg.online, cfg.boss ~= nil or cfg.bosses ~= nil
	local xp = 60 + (if r.won then 50 else 0) + (if level >= 0.95 then 100 elseif level >= 0.85 then 60 elseif level >= 0.4 then 30 else 0) + (if online then 40 else 0) + (if boss then 80 else 0)
	xp += if cfg.wall then s.longest * 0.5 else math.min(250, s.hits) + math.min(100, r.mine) * 4
	xp = M.addXp(d, math.round(xp * math.max(0.2, cfg.rewardK or 1) * 0.6))
	M.arcXp(d, xp)
	local won, rare = r.won, Rackets.RARITY[(Rackets.BY_ID[r.racket] or Rackets.BY_ID.practice).rarity].tier
	local function b(x) return if x then 1 else 0 end
	bump(d, function(id)
		return if id == "play" then 1 elseif id == "win" then b(won) elseif id == "hard" then b(won and level >= 0.4) elseif id == "expert" then b(won and level >= 0.85)
			elseif id == "nightmare" then b(won and level >= 0.95) elseif id == "boss" then b(won and boss) elseif id == "smash" then s.smashes elseif id == "hits" then s.hits
			elseif id == "rally" then s.longest elseif id == "points" then r.mine elseif id == "crush" then b(won and r.mine - r.theirs >= 7) elseif id == "flawless" then b(won and r.theirs == 0)
			elseif id == "team" then b((cfg.size or 1) > 1) elseif id == "friends" then b(online) elseif id == "perfect" then s.perfects elseif id == "swerve" then s.swerves
			elseif id == "skill" then s.skills elseif id == "dash" then s.dashes elseif id == "epicwin" then b(won and rare >= 3) else 0
	end)
	return xp
end

-- ------------------------------------------------------------------ bosses
function M.bossWin(d, id, lines)
	local B = Bosses.bosses[id]
	if not d.bossBeat[id] then d.bossBeat[id] = true; table.insert(lines, "First win over " .. B.name .. ": claim your rewards on the Bosses page."); return end
	if not B.racketReward or not d.inv[B.racketReward] or rng:NextNumber() >= 0.5 then return end
	d.shards[id] = (d.shards[id] or 0) + 1
	if d.shards[id] >= 20 then
		d.shards[id] -= 20
		d.inv[B.racketReward] += 1
		table.insert(lines, "20 shards forged a copy of " .. Rackets.BY_ID[B.racketReward].name .. ".")
	else
		table.insert(lines, `+1 shard of {Rackets.BY_ID[B.racketReward].name} ({d.shards[id]}/20)`)
	end
end

-- ------------------------------------------------------------------ weekly leagues
function M.league(d, userId, name)
	local now = os.time()
	local season, L = Ranks.season(now), d.league
	if L.season == season then return nil end
	local result = nil
	if L.season >= 0 and L.w + L.l > 0 then
		local rows = Ranks.standings(userId, L.season, L.div, L.pts, name, Ranks.EPOCH + (L.season + 1) * Ranks.WEEK)
		local place = 8
		for i, r in rows do if r.you then place = i end end
		local to = if place <= 2 then math.min(5, L.div + 1) elseif place >= 7 then math.max(0, L.div - 1) else L.div
		local reward = { spins = math.max(0, 6 - place) + L.div, lucky = if place == 1 then 1 + (if L.div >= 3 then 1 else 0) else 0, yen = (9 - place) * 100 * (L.div + 1) }
		M.grant(d, reward)
		result = { place = place, from = L.div, to = to, reward = reward }
	end
	d.league = { season = season, pts = 0, w = 0, l = 0, div = if result then result.to else L.div, last = result or L.last }
	return result
end

-- ------------------------------------------------------------------ actions a player may ask for. Each returns a result table or an error text.
local A = {}
M.actions = A
local TICKET = { spin = { "spins", "weight" }, lucky = { "lucky", "lucky" }, daily = { "dspins", "daily" } }
local function int(v, lo, hi) return type(v) == "number" and v == v and v % 1 == 0 and v >= lo and v <= hi end

function A.buy(d, what)
	local item = ({ spin = { "spins", 1 }, spin10 = { "spins", 10 }, lucky = { "lucky", 1 }, scroll = { "scrolls", 1 }, scroll10 = { "scrolls", 10 } })[what]
	local cost = type(what) == "string" and C.PRICES[what]
	if not item or not cost then return "Unknown item" end
	if d.yen < cost then return `Not enough {Currency.NAME}` end
	d.yen -= cost
	d[item[1]] += item[2]
	return {}
end
-- Studio test hook: workspace attribute ForceRarity = "legendary" (etc.) makes the next pulls that rarity. Never in a live server.
local RunService = game:GetService("RunService")
local function forced(): string?
	if not RunService:IsStudio() then return nil end
	local f = workspace:GetAttribute("ForceRarity")
	return if type(f) == "string" and Rackets.RARITY[f] then f else nil
end
-- The Smash Summon's hit grade ("good" / "great" / "perfect") is graded by the server (Main.server serverGrade); anything else counts as "good".
-- A PERFECT adds one extra die (Config.SUMMON.perfect). luck.L = the multiplier that is really used for this pull.
local HITS = { good = true, great = true, perfect = true }
local function luckRoll(d, hit)
	hit = if type(hit) == "string" and HITS[hit] then hit else "good"
	local faces, total = Luck.roll(rng, hit == "perfect")
	return { faces = faces, total = total, perfect = hit == "perfect" or nil, hit = hit, L = total }
end
M.luckRoll = luckRoll
function A.summon(d, kind, n, hit)
	local T = type(kind) == "string" and TICKET[kind]
	if not T or not (n == 1 or n == 10) then return "Unknown summon" end
	if d[T[1]] < n then return "Not enough tickets" end
	d[T[1]] -= n
	local luck, out = luckRoll(d, hit), {}
	for _ = 1, n do
		local r, guaranteed
		r, d.pity, guaranteed = Luck.racket(rng, T[2], d.pity, luck.L)
		local f = forced()
		if f then
			local pool = {}
			for _, q in Rackets.LIST do if q.rarity == f and not q.exclusive then table.insert(pool, q) end end
			if #pool > 0 then r = pool[rng:NextInteger(1, #pool)] end
		end
		local new = not d.inv[r.id]
		d.inv[r.id] = (d.inv[r.id] or 0) + 1
		local back = 0
		if not new then back = Rackets.DUPE[Rackets.RARITY[r.rarity].tier + 1]; d.yen += back end
		local fin = Luck.finish(rng)
		if fin and Luck.finRank(fin) > Luck.finRank(d.fin[r.id]) then d.fin[r.id] = fin end
		table.insert(out, { id = r.id, new = new, yen = back, fin = fin, oneIn = Luck.oneIn(T[2], luck.L, r.rarity), pity = guaranteed or nil })
	end
	M.questEvent(d, "summon", n)
	return { rackets = out, luck = luck, kind = kind }
end
function A.scroll(d, n, hit)
	if not (n == 1 or n == 10) then return "Unknown summon" end
	if d.scrolls < n then return "Not enough Technique Scrolls" end
	d.scrolls -= n
	local luck, out = luckRoll(d, hit), {}
	for _ = 1, n do
		local s = Luck.skill(rng, luck.L)
		local f = forced()
		if f then
			for _, q in Tech.LIST do if q.rarity == f and not q.pass and not q.boss then s = q; break end end
		end
		local new, back = not d.skills[s.id], 0
		if new then d.skills[s.id] = true; if d.skill == "" then d.skill = s.id end else back = Tech.DUPE_YEN[s.rarity]; d.yen += back end
		table.insert(out, { id = s.id, new = new, yen = back, oneIn = Luck.oneIn("scroll", luck.L, s.rarity) })
	end
	M.questEvent(d, "scroll", n)
	return { skills = out, luck = luck, kind = "scroll" }
end
-- counts watched summon cutscenes (stats only: there is no skip, FIX_PHASE_A). The client also calls it to refresh its profile.
function A.cineSeen(d)
	d.cineSeen = math.min(99, (d.cineSeen or 0) + 1)
	return {}
end
function A.daily(d)
	local day = Calendar.day(os.time())
	if d.daily == day then return "Already claimed today" end
	d.daily = day
	d.dspins += 1
	return { got = { { dspins = 1 } } }
end
function A.equip(d, slot, id)
	if type(id) ~= "string" then return "Unknown item" end
	if slot == "racket" and (d.inv[id] or 0) > 0 then d.racket = id
	elseif slot == "skill" and (id == "" or d.skills[id]) then
		d.skill = id
		local S = Tech.STANDS[d.stand]
		if S and S.tech then d.stand = "" end -- a technique Stand uses the technique slot
	elseif (slot == "trail" or slot == "title") and (id == "" or d.cos[slot .. "s"][id]) then d.cos[slot] = id
	elseif slot == "stand" and (id == "" or d.stands[id]) then d.stand = id
	else return "You do not own that" end
	return {}
end
function A.fuse(d, id)
	if type(id) ~= "string" or not Rackets.BY_ID[id] or (d.inv[id] or 0) < 2 then return "You need a duplicate" end
	local rank = d.ranks[id] or 0
	if rank >= 4 then return "Already at R5" end
	local cost = Rackets.fuseCost(id, rank)
	if d.yen < cost then return `Not enough {Currency.NAME}` end
	d.yen -= cost
	d.inv[id] -= 1
	d.ranks[id] = rank + 1
	M.questEvent(d, "fuse", 1)
	return { rank = rank + 1 }
end
function A.sell(d, id)
	if type(id) ~= "string" or not Rackets.BY_ID[id] or (d.inv[id] or 0) < 2 or (d.ranks[id] or 0) < 4 then return "Only spare copies of an R5 racket can be sold" end
	d.inv[id] -= 1
	local yen = Rackets.SELL[Rackets.BY_ID[id].rarity]
	d.yen += yen
	return { got = { { yen = yen } } }
end
function A.claimPass(d)
	M.refresh(d)
	local P, got, theme = d.pass, {}, Pass.theme(d.pass.season)
	for t = 1, math.min(50, P.xp // 400) do
		if not table.find(P.claimed, t) then table.insert(P.claimed, t); M.grant(d, Pass.free(t, theme), got) end
		if P.gold and not table.find(P.claimedGold, t) then table.insert(P.claimedGold, t); M.grant(d, Pass.gold(t, theme), got) end
	end
	for k = P.bonus + 1, P.xp // 400 - 50 do P.bonus = k; M.grant(d, Pass.bonus(k), got) end
	return if #got > 0 then { got = got } else "Nothing to claim yet"
end
-- Start a pass over at tier 0: what was not claimed yet is paid first, Gold stays
local function redo(d, Q, theme)
	if Q.xp < 20000 then return "Reach tier 50 first" end
	if d.tok < 1000 then return "Not enough tokens" end
	d.tok -= 1000
	local got = {}
	for t = 1, 50 do
		if not table.find(Q.claimed, t) then M.grant(d, Pass.free(t, theme), got) end
		if Q.gold and not table.find(Q.claimedGold, t) then M.grant(d, Pass.gold(t, theme), got) end
	end
	if Q.bonus then for k = Q.bonus + 1, Q.xp // 400 - 50 do M.grant(d, Pass.bonus(k), got) end; Q.bonus = 0 end
	Q.xp, Q.claimed, Q.claimedGold, Q.redo = 0, {}, {}, (Q.redo or 0) + 1
	return { got = got }
end
function A.redoPass(d) M.refresh(d); return redo(d, d.pass, Pass.theme(d.pass.season)) end
local function past(d, th) return (th == "cyber" or th == "jojo") and th ~= Pass.theme(d.pass.season) and (th == "cyber" or d.pass.season > Pass.JOJO) end
function A.arcUnlock(d, th)
	M.refresh(d)
	if not past(d, th) then return "That pass is not over yet" end
	if d.arc[th] then return "Already unlocked" end
	if d.tok < 1200 then return "Not enough tokens" end
	d.tok -= 1200
	local sv, done = d.arcSave[th], {}
	for t = 1, if sv then math.min(50, sv.xp // 400) else 0 do done[t] = t end -- paid when that season ended
	d.arc[th] = { xp = sv and sv.xp or 0, claimed = done, claimedGold = if sv and sv.gold then table.clone(done) else {}, gold = sv ~= nil and sv.gold == true }
	d.arcOn = th
	return {}
end
function A.arcPlay(d, th) if type(th) ~= "string" or (th ~= "" and not d.arc[th]) then return "Unlock it first" end; d.arcOn = th; return {} end
function A.arcGold(d, th)
	local Q = type(th) == "string" and d.arc[th]
	if not Q or Q.gold then return "Nothing to unlock" end
	if d.yen < 10000 then return `Not enough {Currency.NAME}` end
	d.yen -= 10000
	Q.gold = true
	return {}
end
function A.arcClaim(d, th)
	local Q, got = type(th) == "string" and d.arc[th], {}
	if not Q or not past(d, th) then return "Nothing to claim yet" end
	for t = 1, math.min(50, Q.xp // 400) do
		if not table.find(Q.claimed, t) then table.insert(Q.claimed, t); M.grant(d, Pass.free(t, th), got) end
		if Q.gold and not table.find(Q.claimedGold, t) then table.insert(Q.claimedGold, t); M.grant(d, Pass.gold(t, th), got) end
	end
	return if #got > 0 then { got = got } else "Nothing to claim yet"
end
function A.arcRedo(d, th)
	local Q = type(th) == "string" and d.arc[th]
	if not Q or not past(d, th) then return "Unlock it first" end
	return redo(d, Q, th)
end
function A.goldPass(d)
	M.refresh(d)
	if d.pass.gold then return "Already unlocked" end
	if d.yen < 10000 then return `Not enough {Currency.NAME}` end
	d.yen -= 10000
	d.pass.gold = true
	return {}
end
function A.buyTier(d)
	M.refresh(d)
	local cost = Pass.tierPrice(d.pass.xp)
	if d.tok < cost then return "Not enough tokens" end
	d.tok -= cost
	d.pass.xp += 400
	return {}
end
function A.claimMissions(d)
	M.refresh(d)
	local got, xp = {}, 0
	for kind, rw in { daily = PassData.daily, weekly = PassData.weekly } do
		for _, q in d.quests[kind] do
			if q.n >= q.need and not q.got then q.got = true; xp += rw.xp; M.grant(d, { yen = rw.yen }, got) end
		end
	end
	local E, all = eventDef(d), true
	for i, s in E.steps do
		if d.event.n[i] >= s[2] then
			if not d.event.got[i] then d.event.got[i] = true; xp += 220; M.grant(d, { yen = 250, tok = 40 }, got) end
		else all = false end
	end
	if all and not d.event.fin then d.event.fin = true; M.grant(d, E.fin, got); M.grant(d, { tok = 120 }, got) end
	if #got == 0 then return "Nothing to claim yet" end
	table.insert(got, { xp = M.addXp(d, xp) })
	return { got = got }
end
function A.checkin(d)
	M.refresh(d)
	local K, day = d.event.check, Calendar.day(os.time())
	if K.day == day then return "Already checked in today" end
	if K.n >= 7 then return "All seven days are claimed" end
	K.day, K.n = day, K.n + 1
	local got = {}
	M.grant(d, Events.checkin[K.n], got)
	return { got = got }
end
function A.milestone(d)
	M.refresh(d)
	local n, got = 0, {}
	for _, s in d.trials.stars do n += s end
	for i, m in Events.milestones do
		if n >= m[1] and not d.trials.got[tostring(i)] then d.trials.got[tostring(i)] = true; M.grant(d, m[2], got) end
	end
	return if #got > 0 then { got = got } else "Nothing to claim yet"
end
function A.exchange(d, id)
	M.refresh(d)
	for _, s in Events.shop do
		if s.id == id then
			local used = d.event.shop[id] or 0
			if used >= s.stock then return "Sold out this week" end
			if d.tok < s.cost then return "Not enough tokens" end
			d.tok -= s.cost
			d.event.shop[id] = used + 1
			local got = {}
			M.grant(d, s.r, got)
			return { got = got }
		end
	end
	return "Unknown item"
end
function A.claimBoss(d, id)
	local B = type(id) == "string" and Bosses.bosses[id]
	if not B or not d.bossBeat[id] or d.bossClaimed[id] then return "Nothing to claim" end
	d.bossClaimed[id] = true
	local got = {}
	if B.special then M.grant(d, { lucky = 3 }, got) elseif B.skill and B.skill ~= "" then M.grant(d, { skill = B.skill }, got) end
	if B.racketReward then M.grant(d, { racket = B.racketReward }, got) end
	M.grant(d, { yen = math.round(300 * (B.mult or 3) / 50) * 50, scrolls = if B.level >= 0.95 then 2 else 1 }, got)
	return { got = got }
end
local SETTINGS = { sens = { 0.2, 3 }, volume = { 0, 1 }, shake = { 0, 1 }, first = { 0, 1 }, fx = { 0, 1 }, zoom = { 3, 30 } }
function A.setting(d, k, v)
	local R = type(k) == "string" and SETTINGS[k]
	if not R or type(v) ~= "number" or v ~= v then return "Unknown setting" end
	d.settings[k] = math.clamp(v, R[1], R[2])
	return {}
end
function A.bindKey(d, action, key)
	if action == "reset" then d.settings.keys = {}; return {} end
	if type(action) ~= "string" or not Keys.DEFAULT[action] or not Keys.ok(key) then return "That key cannot be used" end
	Keys.set(d.settings.keys, action, key)
	return {}
end
function A.helpSeen(d) d.seenHelp = true; return {} end
M.int = int
return M
