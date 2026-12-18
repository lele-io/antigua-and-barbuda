--!nonstrict
-- Every match kind: what the request becomes on the server, and what a result pays (src/modes.js, src/events.js, src/main.js)
local Shared = game:GetService("ReplicatedStorage").Shared
local Rackets = require(Shared.Rackets)
local Tech = require(Shared.Techniques)
local Calendar = require(Shared.Calendar)
local Ranks = require(Shared.Ranks)
local B = require(Shared.Data.BossData)
local D = require(Shared.Data.ModeData)
local Events = require(Shared.Data.EventData)
local Shot = require(script.Parent.Shot)
local Progress = require(script.Parent.Progress)
local M = {}
local rng = Random.new()
local NAMES = { "Shuttlebug", "Lobzilla", "Dropkick", "Feathers", "Smashley", "Rallycat", "Topspinner", "Clearwater", "Backhand Bo", "Drop Shot Dot", "Sir Smashalot", "Net Ninja", "Lobster", "Captain Clear",
	"Feather Fury", "Shuttle Puff", "Wristy", "Hairpin Hana", "Jump Smash Jo", "Corner Kid", "Spin Doctor", "Baseline Bea", "Rally Ricky", "Sweet Spot", "Bounce Castle", "Racket Rascal", "Flick Fox", "Mr. Lob",
	"Nettie", "Lineout Lou", "Birdbrain", "Double Fault", "Drive Thru", "Sky Lift", "Grip Tape", "Pocket Rocket", "Feather Duster", "Cross Court Cass", "Sling Shot", "Volley Polly", "Overhead Ollie", "Swerve Sully", "Net Sprinter", "Kit Kourt", "Sliceopath", "Deuce Wild", "Ace Adventure", "Smash Badger", "Courtney", "Gutstring Gus", "Dink Dynasty", "Shuttlecraft",
	"Tiny Tornado", "Whiffy", "Kiwi Kick" }
local SKINS = { "#f1c7a3", "#d99f76", "#a86b45", "#7a4a2e", "#ffdcc2" }
local LEVELS = { 0.2, 0.3, 0.4, 0.85, 1 }
local NIGHTMARE = { move = 1.12, reach = 1.1, shot = 1.06, dashCd = 0.85 }
local ARENAS = { "cyber", "colony", "heavens", "shibuya", "karakura", "conquest", "valley", "cairo", "train", "mobydick", "namek", "rumble" }

local MOD, BLESS, CHROME = {}, {}, {}
for _, m in D.mods do MOD[m.id] = m end
for _, m in D.bless do BLESS[m.id] = m end
for _, m in D.chrome do CHROME[m.id] = m end
local function merge(a, b)
	local out = table.clone(a or {})
	for k, v in b or {} do out[k] = (out[k] or 1) * v end
	return out
end
local function all(k, cd) return { move = k, reach = k, shot = k, cd = cd } end
local function count(list, id)
	local n = 0
	for _, x in list do if x == id then n += 1 end end
	return n
end
local function oneOf(list, v) return table.find(list, v) ~= nil end
local function isBoss(id) return type(id) == "string" and table.find(B.order, id) ~= nil end
local int = Progress.int

-- ------------------------------------------------------------------ actors
local function human(p, d, o)
	local racket = o.racket or d.racket
	local stand = if o.noStand or d.stand == "" then nil else d.stand
	local S = stand and Tech.STANDS[stand]
	return { kind = "human", player = p, name = p.DisplayName, racket = racket, rank = d.ranks[racket] or 0, skill = o.skill or (S and S.tech) or d.skill, stand = stand, mul = o.myMul, awk = math.min(1, o.startAwk or 0), trail = d.cos.trail, title = d.cos.title }
end
local function bot(team, level, o)
	return { kind = "bot", team = team, name = o.names(), racket = Rackets.random(rng, Shot.tier(level).rackets), level = level, skin = SKINS[rng:NextInteger(1, #SKINS)],
		mul = if level >= 0.95 and team == 2 then table.clone(NIGHTMARE) else nil }
end
local function bossActor(id, level)
	local X = B.bosses[id]
	return { kind = "bot", team = 2, name = X.name, racket = X.racket, level = level or X.level, boss = id, skill = if X.omni then X.omni[rng:NextInteger(1, #X.omni)] else X.skill or "" }
end
local function namer()
	local left = table.clone(NAMES)
	return function() return table.remove(left, rng:NextInteger(1, #left)) end
end

-- o: one player's match setup. Returns the config for Match.new
local function solo(p, d, o)
	o.names = namer()
	local size, level = o.size or 1, o.level or 0.3
	if o.casual and rng:NextNumber() < 0.04 then o.boss = B.order[rng:NextInteger(1, #B.order)] end -- a boss sometimes crashes a casual match
	local mods = {}
	for _, id in o.mods or {} do mods[id] = true end
	local me = human(p, d, o)
	me.team = 1
	local list = { me }
	for _ = 2, if o.solo then 1 else size do table.insert(list, bot(1, level, o)) end
	for i = 1, size do
		local q
		if o.bosses then q = bossActor(o.bosses[i]) elseif o.boss and i == 1 then q = bossActor(o.boss, o.bossLevel) else q = bot(2, level, o) end
		if o.wall then q.wall, q.name, q.mul, q.skin = true, "The Wall", nil, "#8d8a86" end
		if o.endless then q.name, q.racket, q.skill, q.noAwaken, q.mul, q.scale, q.skin = "The Wheelbearer", "storm", "wheel", true, nil, 1.35, "#e9e2d2" end
		if o.foeName and i == 1 then q.name = o.foeName end
		table.insert(list, q)
	end
	if mods.outnumbered then
		local q = bot(2, math.max(0.4, level), o)
		q.name = "Reinforcement"
		table.insert(list, q)
	end
	local start = o.startScore or { 0, 0 }
	local foeMul, pace = o.foeMul, o.pace or 1
	if mods.jugger then foeMul = merge(foeMul, all(1.15)) end
	if mods.frenzy then foeMul = merge(foeMul, { cd = 0.5 }) end
	for _, q in list do
		if q.team ~= 2 then continue end
		if foeMul then q.mul = merge(q.mul, foeMul) end
		if mods.elite and not q.boss then
			for _, l in LEVELS do if l > q.level + 0.001 then q.level = l; break end end
		end
	end
	if mods.heavy then me.mul = merge(me.mul, { move = 0.85 }) end
	if mods.short then me.mul = merge(me.mul, { reach = 0.85 }) end
	if mods.feather then me.mul = merge(me.mul, { move = 1.15 }) end
	if mods.long then me.mul = merge(me.mul, { reach = 1.2 }) end
	if mods.sealed then me.skill = "" end
	if mods.dormant then me.noAwaken = true end
	if mods.deficit then start = { start[1], start[2] + 4 } end
	if mods.head then start = { start[1] + 3, start[2] } end
	if mods.rapid then pace *= 1.15 end
	if mods.slow then pace *= 0.85 end
	local rewardK = o.rewardK or 1
	if next(mods) then
		local k = 1
		for id in mods do k += MOD[id].k end
		rewardK *= math.max(0.2, k)
	end
	local bossId = o.boss or (o.bosses and o.bosses[1])
	local arena = o.arena or (if bossId then B.bosses[bossId].arena else nil)
	if arena == "random" then arena = ARENAS[rng:NextInteger(1, #ARENAS)] end
	return {
		kind = o.kind or "bot", size = size, list = list, points = o.points or (if size == 1 then 11 else 15), level = if o.boss then o.bossLevel or B.bosses[o.boss].level else level,
		pace = (Shot.tier(level).pace or 1) * pace, g = o.g, timeLimit = o.timeLimit, startScore = start, noMarker = mods.blind, hawk = o.hawk or mods.hawk, wall = o.wall, endless = o.endless,
		court = bossId and B.bosses[bossId].court, arena = arena, boss = bossId, bosses = o.bosses, label = o.label, rewardK = rewardK, sim = o.sim, mods = o.mods, crisis = o.crisis, trial = o.trial,
	}
end

-- ------------------------------------------------------------------ Simulation state (resets with the pass season)
local function seeded(n, tag) return Random.new(n * 7919 + tag) end
local function shuffled(list, r)
	local a = table.clone(list)
	for i = #a, 2, -1 do
		local j = r:NextInteger(1, i)
		a[i], a[j] = a[j], a[i]
	end
	return a
end
local function matrixList(season)
	local ids, out = shuffled(B.order, seeded(season, 1)), {}
	for _, id in B.order do if table.find(ids, id) <= 5 then table.insert(out, id) end end -- easiest first
	return out
end
function M.state(d)
	local now = os.time()
	local season, day, S = Calendar.season(now), Calendar.day(now), d.sim
	S.holo = S.holo or {}
	if S.season ~= season then
		S.season = season
		S.crisis = { best = 0 }
		for _, k in { "gate", "matrix", "rush", "tower", "moon", "dust" } do S[k] = { best = 0, got = {} } end
		S.simu = { done = {}, got = {} }
		S.camp = { day = -1, tasks = {}, stamps = 1, w = 1, taken = {} }
		S.matrixList, S.simuList = matrixList(season), {}
		for i, o in shuffled(D.simu, seeded(season, 2)) do if i <= 6 then table.insert(S.simuList, o.id) end end
	end
	local K = S.camp
	if K.day ~= day then
		K.day, K.login, K.tasks = day, false, {}
		for i, t in shuffled(D.tasks, seeded(day, 3)) do if i <= 3 then table.insert(K.tasks, { id = t.id, n = 0, got = false }) end end
	end
	return S
end
local function sigils()
	local pool, out = table.clone(D.bless), {}
	for _ = 1, 3 do
		local total = 0
		for _, b in pool do total += if b.t == 3 then 0.5 else 1 end -- gold sigils turn up half as often
		local x, pick = rng:NextNumber() * total, #pool
		for i, b in pool do
			x -= if b.t == 3 then 0.5 else 1
			if x <= 0 then pick = i; break end
		end
		table.insert(out, table.remove(pool, pick).id)
	end
	return out
end
local function chromeOffer(run)
	local pool = {}
	for _, c in D.chrome do
		if not (c.id == "ripper" and run.hum >= 100) and not (c.id == "trauma" and table.find(run.chrome, "trauma")) then table.insert(pool, c.id) end
	end
	local a = shuffled(pool, rng)
	return { a[1], a[2], a[3] }
end
local function gateFoe(f)
	if f % 5 == 0 then return { boss = B.order[math.min(#B.order, math.floor((f / 5 - 1) * #B.order / 3 + rng:NextNumber() * 3) + 1)], level = if f >= 15 then 1 else 0.85 } end
	return { level = if f <= 2 then 0.4 elseif f <= 6 then 0.85 else 1 }
end

-- ------------------------------------------------------------------ requests. Each returns a config or an error text.
local R = {}
function R.bot(p, d, q)
	if not oneOf(LEVELS, q.level) or not int(q.size, 1, 3) then return "Unknown match" end
	return solo(p, d, { level = q.level, size = q.size, casual = true })
end
function R.boss(p, d, q) return if isBoss(q.boss) or q.boss == "founder" then solo(p, d, { boss = q.boss }) else "Unknown boss" end
function R.omni(p, d) return solo(p, d, { boss = "omni", label = "Final Challenge" }) end
function R.brawl(p, d, q)
	local l = q.bosses
	if type(l) ~= "table" or not (#l == 2 or #l == 3) then return "Pick 2 or 3 bosses" end
	for i, id in ipairs(l) do if not isBoss(id) or table.find(l, id) ~= i then return "Pick different bosses" end end
	return solo(p, d, { bosses = { l[1], l[2], l[3] }, size = #l, solo = true, points = 11, label = "Boss Brawl" })
end
function R.wall(p, d) return solo(p, d, { wall = true, level = 0.85, label = "The Wall" }) end
function R.endless(p, d)
	return solo(p, d, { endless = { k = 1 + (d.endless.k - 1) * 0.75 }, level = math.max(0.2, 0.4 + (d.endless.lv - 0.4) * 0.75), label = "Endless" })
end
function R.league(p, d, q)
	if not int(q.size, 1, 3) then return "Unknown match" end
	Progress.league(d, p.UserId, p.DisplayName)
	local div = Ranks.DIVS[d.league.div + 1]
	return solo(p, d, { kind = "league", size = q.size, level = div.level, label = div.name })
end
function R.rankedBot(p, d) return solo(p, d, { kind = "rankedBot", level = Ranks.botLevel(d.rating), label = "Ranked vs bot" }) end
function R.trial(p, d, q)
	local i = q.i
	if not int(i, 1, #Events.trials) then return "Unknown trial" end
	if i > 1 and not d.trials.stars[Events.trials[i - 1].id] then return "Clear the stage before it first" end
	local t = Events.trials[i]
	local c = t.cfg
	return solo(p, d, { size = c.size, level = c.level, points = c.points, boss = c.boss, bossLevel = c.boss and c.level, solo = c.solo, foeMul = if c.k then all(c.k) else nil, trial = t.id, label = t.name })
end
function R.crisis(p, d, q)
	local mods = q.mods
	if type(mods) ~= "table" or #mods > #D.mods or not (oneOf(LEVELS, q.level) or isBoss(q.boss)) then return "Unknown setup" end
	local clean, seen = {}, {}
	for _, id in ipairs(mods) do
		if type(id) ~= "string" or not MOD[id] or seen[id] then return "Unknown modifier" end
		seen[id] = true
		table.insert(clean, id)
	end
	return solo(p, d, { level = if q.boss then nil else q.level, boss = q.boss, mods = clean, crisis = true, label = "Danger Dial" })
end
function R.holo(p, d, q)
	local S = M.state(d)
	if not isBoss(q.boss) or not int(q.lv, 1, #D.holo) then return "Unknown hologram" end
	local top = 0
	for _, n in S.holo do top = math.max(top, n) end
	if q.lv > math.max((S.holo[q.boss] or 0) + 1, top) then return "Clear the level before it first" end
	local H = D.holo[q.lv]
	return solo(p, d, { boss = q.boss, bossLevel = H.level, points = H.pts, foeMul = all(H.mul, 1 / H.mul), rewardK = 1 + (q.lv - 1) * 0.15, sim = { mode = "holo", boss = q.boss, lv = q.lv }, label = "Hologram " .. H.n })
end
function R.gate(p, d)
	local run = M.state(d).gate.run
	if not run then return "Start a run first" end
	if run.offer then return "Pick a sigil first" end
	local f, foeDef, my = run.floor, run.foe, {}
	local function has(id) return count(run.bless, id) end
	local grow = if foeDef.boss then (1 + math.max(0, f - 5) * 0.03) * (if foeDef.boss == "ironclad" then 1 else 1.06) else 1 + (f - 1) * 0.03
	local foe = all(grow)
	for _, id in run.bless do my = merge(my, BLESS[id].mul); foe = merge(foe, BLESS[id].foe) end
	return solo(p, d, { level = foeDef.level, boss = foeDef.boss, bossLevel = foeDef.boss and foeDef.level, points = 5, myMul = my, foeMul = foe, startAwk = has("awake") * 0.35 + has("spark2") * 0.2 + has("burst"),
		startScore = { math.min(4, has("lead") + has("ward")), 0 }, hawk = has("eye") > 0, pace = 0.92 ^ has("tempo"), rewardK = 1 + has("gold") * 0.25 + has("gamble") * 0.5, sim = { mode = "gate" }, label = "Gate " .. f })
end
function M.matrixRacket(id)
	local r = Rackets.BY_ID[id]
	return r and (Rackets.RARITY[r.rarity].tier >= 4 or Rackets.bossWeapon(r))
end
function M.matrixSkill(id)
	local s = Tech.BY_ID[id]
	return s and (s.rarity == "legendary" or s.rarity == "mythical" or s.rarity == "transcendent" or s.boss ~= nil)
end
function R.matrix(p, d)
	local S = M.state(d)
	local run = S.matrix.run
	if not run then return "Start a run first" end
	local rk, sk = d.racket, d.skill
	if not M.matrixRacket(rk) then return "The Matrix needs a Legendary or better racket, or a boss weapon" end
	if table.find(run.rk, rk) then return "That racket is locked until this round ends" end
	if sk ~= "" and (not M.matrixSkill(sk) or table.find(run.sk, sk)) then sk = "" end
	local k, id = 1 + (run.round - 1) * 0.15, S.matrixList[run.idx]
	return solo(p, d, { boss = id, bossLevel = if run.round >= 2 then 1 else B.bosses[id].level, points = 7, racket = rk, skill = sk, noStand = true, foeMul = all(k, 1 / k), rewardK = k,
		sim = { mode = "matrix", rk = rk, sk = sk }, label = `Matrix {run.round}-{run.idx}` })
end
function R.tower(p, d)
	local run = M.state(d).tower.run
	if not run then return "Start a run first" end
	if run.offer then return "Install chrome first" end
	local F, my = D.tower[run.floor], {}
	local foe = all(F.k or 1)
	for _, id in run.chrome do my = merge(my, CHROME[id].mul); foe = merge(foe, CHROME[id].foe) end
	if run.psycho then my = merge(my, { move = 1.15, reach = 1.15, shot = 1.15, cd = 0.7 }) end
	return solo(p, d, { level = F.level, boss = F.boss, bossLevel = F.boss and F.level, points = F.pts, myMul = my, foeMul = foe, mods = F.mods, hawk = table.find(run.chrome, "kiroshi") ~= nil, arena = "cyber",
		sim = { mode = "tower" }, label = `Chrome Tower {run.floor}F` })
end
function R.moon(p, d, q)
	if not int(q.i, 1, #D.moon) or q.i > M.state(d).moon.best + 1 then return "Clear the leg before it first" end
	local X = D.moon[q.i]
	return solo(p, d, { level = X.level, points = X.pts, arena = X.arena, g = X.g, foeMul = all(X.k), sim = { mode = "moon", i = q.i }, label = X.name })
end
function R.dust(p, d, q)
	if not int(q.i, 1, #D.dust) or q.i > M.state(d).dust.best + 1 then return "Win the fight before it first" end
	local X = D.dust[q.i]
	return solo(p, d, { level = X.level, points = X.pts, arena = if X.boss then "cairo" else "cairodusk", boss = X.boss, bossLevel = X.boss and X.level, foeName = if X.boss then nil else X.name, foeMul = all(X.k), sim = { mode = "dust", i = q.i }, label = X.name })
end
function R.rush(p, d, q)
	if not (q.level == 0.4 or q.level == 0.85 or q.level == 1) then return "Unknown match" end
	return solo(p, d, { level = q.level, points = 999, timeLimit = 120, sim = { mode = "rush", level = q.level }, label = "Two-Minute Rush" })
end
function R.simu(p, d, q)
	local S = M.state(d)
	for _, o in D.simu do
		if o.id == q.id and table.find(S.simuList, o.id) then
			local c = o.cfg
			return solo(p, d, { size = c.size, level = c.level, points = c.points, wall = c.wall, boss = c.boss, mods = c.mods, sim = { mode = "simu", id = o.id }, label = o.text })
		end
	end
	return "Unknown objective"
end
function M.build(p, d, q)
	local f = type(q) == "table" and type(q.kind) == "string" and R[q.kind]
	if not f then return "Unknown match" end
	local cfg = f(p, d, q)
	if type(cfg) == "table" then cfg.req = q end
	return cfg
end
-- Online match: players (with their profiles) split into two teams by rating, bots in the empty seats
function M.online(entries, size, ranked)
	local o = { names = namer() }
	table.sort(entries, function(a, b) return a.d.rating > b.d.rating end)
	local order, list, n, sum = { 1, 2, 2, 1, 1, 2 }, {}, { 0, 0 }, 0
	for i, e in entries do
		local q = human(e.p, e.d, {})
		q.team, q.rating = order[i], e.d.rating
		n[q.team] += 1
		sum += e.d.rating
		table.insert(list, q)
	end
	local level = Ranks.botLevel(sum / #entries)
	for t = 1, 2 do
		for _ = n[t] + 1, size do
			local q = bot(t, level, o)
			q.mul, q.rating = nil, Ranks.botRating(level)
			table.insert(list, q)
		end
	end
	return { kind = if ranked then "ranked" else "online", size = size, list = list, points = if size == 1 then 11 else 15, level = level, online = #entries > 1, label = if ranked then "Ranked" else "Online" }
end

-- Party match (src/online.js): teams take turns in the order people joined, or everyone (4 at most) against one boss
function M.party(entries, mode, size, boss)
	local list, o, label = {}, { names = namer() }, nil
	local cfg = { kind = "online", online = #entries > 1, size = size, list = list, req = { kind = "party" } }
	if mode == "boss" then
		local X, k = B.bosses[boss], ({ 1, 1, 1.2, 1.35 })[#entries]
		for _, e in entries do local q = human(e.p, e.d, {}); q.team = 1; table.insert(list, q) end
		local b = bossActor(boss)
		if k > 1 then b.mul = { move = k, reach = k, dashCd = 1 / k } end
		table.insert(list, b)
		cfg.boss, cfg.level, cfg.court, cfg.arena, cfg.size = boss, X.level, math.max(k, X.court or 1), if X.arena == "random" then ARENAS[rng:NextInteger(1, #ARENAS)] else X.arena, math.min(3, #entries)
		cfg.points, label = if #entries == 1 then 11 else 15, "Party vs " .. X.name
	else
		local n, sum = { 0, 0 }, 0
		for i, e in entries do
			local q = human(e.p, e.d, {})
			q.team = (i - 1) % 2 + 1
			n[q.team] += 1
			sum += e.d.rating
			table.insert(list, q)
		end
		cfg.level = Ranks.botLevel(sum / #entries)
		for t = 1, 2 do for _ = n[t] + 1, size do table.insert(list, bot(t, cfg.level, o)) end end
		cfg.points, label = if size == 1 then 11 else 15, `Party {size}v{size}`
	end
	cfg.label = label
	return cfg
end

-- ------------------------------------------------------------------ results: lines for the end screen, rewards into d, and the next stage
local SIMU_OK = {
	perf = function(r) return r.won and r.stats.perfects >= 6 end,
	notech = function(r) return r.won and r.stats.skills == 0 end,
	smash = function(r) return r.won and r.stats.smashes >= 8 end,
	fast = function(r) return r.won and r.stats.dur <= 180 end,
	rally = function(r) return r.stats.longest >= 20 end,
	frieza = function(r) return r.won and r.theirs <= 5 end,
	swerve = function(r) return r.won and r.stats.swerves >= 5 end,
	streak = function(r) return r.stats.streak >= 6 end,
	nodash = function(r) return r.won and r.stats.dashes == 0 end,
	shut = function(r) return r.won and r.theirs <= 2 end,
}
function M.rushScore(r, level)
	local s = r.stats
	local raw = r.mine * 120 + s.hits * 6 + s.smashes * 35 + s.perfects * 25 + s.longest * 15 + s.swerves * 10 - r.theirs * 40
	return math.max(0, math.round(raw * (if level == 1 then 2 elseif level == 0.85 then 1.5 else 1)))
end
local function taskDef(id) for _, t in D.tasks do if t.id == id then return t end end; return nil end
function M.finish(d, r, cfg)
	local S, lines, got, nextReq = M.state(d), {}, {}, nil
	local function give(x) Progress.grant(d, x, got) end
	local function say(t) table.insert(lines, t) end
	local function once(list, k, rw) if rw and not table.find(list, k) then table.insert(list, k); give(rw) end end
	local s = r.stats
	local done = { play2 = 1, win1 = if r.won then 1 else 0, smash6 = s.smashes, perf5 = s.perfects, sim1 = if cfg.sim or cfg.mods then 1 else 0, boss1 = if r.won and cfg.boss then 1 else 0, rally15 = s.longest, tech3 = s.skills }
	for _, t in S.camp.tasks do
		local T, was = taskDef(t.id), t.n
		t.n = math.min(T.n, if T.max then math.max(was, done[t.id]) else was + done[t.id])
		if was < T.n and t.n >= T.n then say("Stamp task done: " .. T.text) end
	end
	if cfg.crisis and r.won then
		local k = 0
		for _, id in cfg.mods do k += math.max(0, MOD[id].k) end
		local sc = math.round(k * 100 * (if cfg.boss then 1.5 else 1))
		if sc > S.crisis.best then S.crisis.best = sc; say("New Crisis score: " .. sc) end
	end
	if cfg.trial then
		local st = if r.won then 1 + (if r.mine - r.theirs >= 4 then 1 else 0) + (if r.theirs <= 2 then 1 else 0) else 0
		local old = d.trials.stars[cfg.trial] or 0
		if st > old then d.trials.stars[cfg.trial] = st; give({ tok = 10 * (st - old) }) end
		say(`{st} of 3 stars`)
	end
	local X = cfg.sim
	local mode = X and X.mode
	if mode == "holo" and r.won then
		for i = (S.holo[X.boss] or 0) + 1, X.lv do
			S.holo[X.boss] = i
			give(D.holo[i].r)
			if i == 6 then give({ racket = B.bosses[X.boss].racketReward }) end
		end
		say(`Hologram {D.holo[X.lv].n} cleared`)
		if X.lv < 6 then nextReq = { kind = "holo", boss = X.boss, lv = X.lv + 1 } end
	elseif mode == "gate" and S.gate.run then
		local G = S.gate
		local run = G.run
		if r.won then
			say(`Gate {run.floor} cleared`)
			if run.floor > G.best then
				G.best = run.floor
				give({ yen = math.round(120 * run.floor * (1 + count(run.bless, "gold") * 0.25 + count(run.bless, "gamble") * 0.5)) })
				once(G.got, run.floor, D.gateRw[tostring(run.floor)])
			end
			if run.floor >= 15 then
				say("All gates cleared!")
				G.run = nil
			else
				run.floor += 1
				run.offer, run.foe = sigils(), gateFoe(run.floor)
			end
		else
			run.lives -= 1
			say(if run.lives > 0 then `Lost a life ({run.lives} left)` else "Out of lives: the run is over")
			if run.lives <= 0 then G.run = nil end
		end
	elseif mode == "matrix" and S.matrix.run then
		local E = S.matrix
		local run = E.run
		table.insert(run.rk, X.rk)
		if X.sk ~= "" then table.insert(run.sk, X.sk) end
		local n = (run.round - 1) * 5 + run.idx
		if r.won then
			say(`Matrix {run.round}-{run.idx} cleared`)
			if n > E.best then
				E.best = n
				give({ yen = 120 * run.round, tok = 10 })
				once(E.got, n, D.endRw[tostring(n)])
			end
			run.idx += 1
			if run.idx > 5 and run.round >= 6 then
				say("The Matrix is complete!")
				E.run = nil
			elseif run.idx > 5 then
				run.round += 1
				run.idx, run.rk, run.sk = 1, {}, {}
				say("Round complete: the bosses return stronger")
			end
		else
			say(`The run ends at {run.round}-{run.idx} ({n - 1} bosses beaten)`)
			E.run = nil
		end
	elseif mode == "tower" and S.tower.run then
		local T = S.tower
		local run = T.run
		if r.won then
			say(`{D.tower[run.floor].name} cleared ({run.floor}F)`)
			T.best = math.max(T.best, run.floor)
			once(T.got, run.floor, D.towerRw[tostring(run.floor)])
			if run.floor >= #D.tower then
				say("You made it out of the tower.")
				T.run = nil
			elseif run.psycho then
				say("Meltdown: your chrome burns you out. The run ends here.")
				T.run = nil
			else
				run.floor += 1
				run.offer = chromeOffer(run)
			end
		else
			run.lives -= 1
			if run.lives > 0 then
				say("First Aid pulls you out: one more try")
				local i = table.find(run.chrome, "trauma")
				if i then table.remove(run.chrome, i) end
			else
				say(`Flatlined on {run.floor}F. The run is over.`)
				T.run = nil
			end
		end
	elseif (mode == "moon" or mode == "dust") and r.won then
		local T, L = S[mode], D[mode]
		say(L[X.i].name .. (if mode == "moon" then " cleared" else " defeated"))
		T.best = math.max(T.best, X.i)
		once(T.got, X.i, D[mode .. "Rw"][X.i])
		if X.i < #L then nextReq = { kind = mode, i = X.i + 1 } end
	elseif mode == "rush" then
		local sc = M.rushScore(r, X.level)
		say(`Rush score: {sc}`)
		if sc > S.rush.best then S.rush.best = sc; say("New season best!") end
		for i, rw in D.rushRw do if sc >= rw[1] then once(S.rush.got, i, rw[2]) end end
	elseif mode == "simu" and not S.simu.done[X.id] then
		local ok = if SIMU_OK[X.id] then SIMU_OK[X.id](r) else r.won
		if ok then S.simu.done[X.id] = true end
		say(if ok then "Objective complete! Claim it on the Simulation page." else "Objective not met: try again")
	end
	if cfg.endless and r.endless then
		d.endless.k, d.endless.lv = r.endless.k, r.endless.lv
		say(`{r.adapts} adaptations`)
	end
	if r.won and cfg.boss then
		for _, id in cfg.bosses or { cfg.boss } do Progress.bossWin(d, id, lines) end
	end
	return lines, got, nextReq
end

-- ------------------------------------------------------------------ Simulation page buttons
local A = Progress.actions
function A.gateStart(d)
	local G = M.state(d).gate
	if G.run then return "A run is already going" end
	G.run = { floor = 1, lives = 3, bless = {}, foe = gateFoe(1) }
	return {}
end
function A.gatePick(d, id)
	local run = M.state(d).gate.run
	if not run or not run.offer or not table.find(run.offer, id) then return "Not on offer" end
	table.insert(run.bless, id)
	if id == "life" or id == "phoenix" then run.lives += 1 end
	run.offer = nil
	return {}
end
function A.matrixStart(d)
	local E = M.state(d).matrix
	if E.run then return "A run is already going" end
	E.run = { round = 1, idx = 1, rk = {}, sk = {} }
	return {}
end
function A.towerStart(d)
	local T = M.state(d).tower
	if T.run then return "A run is already going" end
	local run = { floor = 1, lives = 1, hum = 100, psycho = false, chrome = {} }
	run.offer = chromeOffer(run)
	T.run = run
	return {}
end
function A.towerPick(d, id)
	local run = M.state(d).tower.run
	if not run or not run.offer or not table.find(run.offer, id) then return "Not on offer" end
	if id ~= "ripper" then table.insert(run.chrome, id) end
	if id == "trauma" then run.lives += 1 end
	run.hum = math.min(100, run.hum - CHROME[id].hum)
	if run.hum <= 0 then run.psycho = true end
	run.offer = nil
	return {}
end
function A.endRun(d, mode)
	local S = M.state(d)
	if not (mode == "gate" or mode == "matrix" or mode == "tower") or not S[mode].run then return "No run to end" end
	S[mode].run = nil
	return {}
end
function A.simuClaim(d)
	local S = M.state(d)
	local Q, got, left = S.simu, {}, 0
	for _, id in S.simuList do
		if Q.done[id] and not Q.got[id] then Q.got[id] = true; Progress.grant(d, D.simuRw, got) end
		if not Q.got[id] then left += 1 end
	end
	if left == 0 and not Q.all then Q.all = true; Progress.grant(d, D.simuAll, got) end
	return if #got > 0 then { got = got } else "Nothing to claim yet"
end
function A.stamps(d)
	local K, n = M.state(d).camp, 0
	if not K.login then K.login = true; n += 1 end
	for _, t in K.tasks do
		local T = taskDef(t.id)
		if t.n >= T.n and not t.got then t.got = true; n += T.st end
	end
	if n == 0 then return "Nothing to claim yet" end
	K.stamps += n
	return { stamps = n }
end
function A.wheel(d)
	local K = M.state(d).camp
	if K.stamps < 1 then return "Not enough stamps" end
	K.stamps -= 1
	local got, weights, total = {}, {}, 0
	local W = D.wheels[K.w] -- nil after the last wheel: the Encore wheel takes the rest
	for i, e in W or D.encore do
		weights[i] = if not W then e[1] elseif table.find(K.taken, i) then 0 elseif i == 1 then 0.5 else 1
		total += weights[i]
	end
	local x, slot = rng:NextNumber() * total, 1
	for i, w in weights do
		if w > 0 then
			slot = i
			x -= w
			if x <= 0 then break end
		end
	end
	if not W then
		Progress.grant(d, D.encore[slot][2], got)
	elseif slot == 1 then -- the grand prize pays everything still on the wheel and opens the next one
		for i, g in W do if weights[i] > 0 then Progress.grant(d, g, got) end end
		K.w, K.taken = K.w + 1, {}
	else
		Progress.grant(d, W[slot], got)
		table.insert(K.taken, slot)
	end
	return { got = got, slot = slot, grand = W ~= nil and slot == 1 }
end
return M
