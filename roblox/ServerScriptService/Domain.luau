--!nonstrict
-- Awakening cutscenes, the domain an awakening opens, and domain clashes (src/match.js startCine, openDomain, startClash, tickClash).
-- A clash is decided here: clients only report key presses.
local Shared = game:GetService("ReplicatedStorage").Shared
local Net = require(Shared.Net)
local Tech = require(Shared.Techniques)
local Cine = require(Shared.Data.CineData)
local max, min, clamp = math.max, math.min, math.clamp
local M = {}
local READY, AFTER, HELP, BURNOUT = 2.6, 2, 0.5, 6
local DUR = { keys = 10, mash = 6, react = 14, slice = 8 }
local MODES = { "keys", "mash", "react", "slice" }

function M.theme(p) return if p.boss == "founder" then "paths" else Cine.DOMAIN_OF[p.skill] or "void" end
local function active(D) return D ~= nil and (if D.hz then (D.owner.thrT or 0) > 0 else D.owner.buffs.awaken ~= nil) end
local function openFor(m, p, theme, hz)
	m.domain = { owner = p, theme = theme, hz = hz }
	m:emit("domain", { theme, p.side, p.id })
end
-- p has just awakened: a cutscene, or a clash when the other side's domain is still up
function M.awakened(m, p)
	local D = m.domain
	if active(D) and D.owner.team ~= p.team and not m.clash and #m.humans > 0 then M.clash(m, D.owner, p); return end
	local cam = Cine.CAM[Cine.LIB[p.skill] or "roar"]
	local last = cam[#cam].k
	m.hold = last[#last][1]
	m:emit("cine", { p.id, p.skill, m.hold })
	openFor(m, p, M.theme(p))
end
function M.throne(m, p) openFor(m, p, "throne", true) end -- the black hole swallows whatever domain was there
function M.tick(m)
	if m.domain and not m.clash and not active(m.domain) then m.domain = nil; m:emit("domainOff") end
end

-- ------------------------------------------------------------------ clash
function M.clash(m, a, b)
	local rng = m.rng
	local c = { own = { a, b }, mode = MODES[rng:NextInteger(1, 4)], t = -READY, n = {}, st = {}, sent = 0 }
	c.dur = DUR[c.mode]
	for _, q in m.actors do c.n[q.id], c.st[q.id] = 0, { i = 1, streak = 0, at = -9, nextT = 0.4, cut = {}, rt = {} } end
	local info = {}
	if c.mode == "keys" then
		c.keys = {}
		for i = 1, 120 do c.keys[i] = rng:NextInteger(1, 4) end
		info = c.keys
	elseif c.mode == "react" then
		c.go, c.wins = {}, { [a.team] = 0, [b.team] = 0 }
		local t = 1 + rng:NextNumber() * 1.8
		for i = 1, 3 do c.go[i] = t; t += 2.3 + rng:NextNumber() * 1.8 end
		c.dur, c.round = c.go[3] + 1.4, 1
	elseif c.mode == "slice" then
		c.orbs = {}
		local t, bombs = 0.2, 0
		while t < c.dur - 1.4 do
			local side = rng:NextNumber() < 1 / 3
			local bomb = rng:NextNumber() < 0.15 or (bombs < 2 and t > c.dur * (0.35 + 0.25 * bombs))
			if bomb then bombs += 1 end
			local o
			if side then
				local d, y = if rng:NextNumber() < 0.5 then -1 else 1, rng:NextNumber(68, 92)
				o = { t = t, x = 50 - d * 56, y = y, vx = d * rng:NextNumber(22, 34), vy = -math.sqrt(150 * (y - rng:NextNumber(12, 32))), g = 75, bomb = bomb }
			else
				local x, g = rng:NextNumber(15, 85), 75
				o = { t = t, x = x, y = 108, vx = (rng:NextNumber(20, 80) - x) / 2.2, vy = -math.sqrt(2 * g * rng:NextNumber(74, 94)), g = g, bomb = bomb }
			end
			table.insert(c.orbs, o)
			t += rng:NextNumber(0.3, 0.6)
		end
		info = c.orbs
	end
	m.clash = c
	m:emit("clash", { a = a.id, b = b.id, ta = m.domain.theme, tb = M.theme(b), hz = m.domain.hz, mode = c.mode, ready = READY, dur = c.dur, info = info, names = { (Tech.AWAKEN[a.skill] or { name = "Domain" }).name, (Tech.AWAKEN[b.skill] or { name = "Domain" }).name } })
end
local function keyPoints(c, q, good)
	local s = c.st[q.id]
	local pts = 0
	if good then
		s.streak += 1
		pts = 3 * (if q.kind ~= "human" then 1 elseif s.streak >= 3 then 2 elseif s.streak == 2 then 1.5 else 1)
	else s.streak = 0 end
	c.n[q.id] = c.n[q.id] * 0.7 + pts -- recent prompts count most
end
-- What a client may send during a clash: one number. Everything is checked against what the server itself generated.
function M.press(m, p, v)
	local c = m.clash
	if not c or c.t < 0 or type(v) ~= "number" or v ~= v then return end
	local q
	for _, h in m.humans do if h.player == p then q = h end end
	if not q then return end
	local s = c.st[q.id]
	if c.mode == "keys" then
		local i, key = v // 10, v % 10 -- prompt number and key
		if i < s.i or i > s.i + 3 or c.t - s.at < 0.04 then return end
		s.at = c.t
		keyPoints(c, q, c.keys[i] == key)
		s.i = i + 1
	elseif c.mode == "mash" then
		if c.t - s.at < 0.045 then return end
		s.at = c.t
		c.n[q.id] += 1
	elseif c.mode == "react" then
		local i = c.round
		if s.rt[i] then return end
		local rt = c.t - p:GetNetworkPing() - c.go[i]
		s.rt[i] = if rt < 0 then 9 else rt -- before GO: that round is lost
		Net.Event:FireClient(p, "clashMs", if rt < 0 then -1 else math.floor(rt * 1000))
	elseif c.mode == "slice" then
		local o = c.orbs[v]
		if not o or s.cut[v] or c.t < o.t - 0.1 or c.t > o.t + 3.4 then return end
		s.cut[v] = true
		c.n[q.id] = max(0, c.n[q.id] + (if o.bomb then -2 else 1))
	end
end
local function bot(m, c, q, dt)
	local s, lv, rng = c.st[q.id], q.level or 0.5, m.rng
	if c.mode == "keys" then
		if c.t >= s.nextT then
			s.nextT = c.t + 0.62 - 0.17 * c.t / c.dur + rng:NextNumber(0.2, 0.35)
			local x, pf = rng:NextNumber(), 0.25 + 0.5 * lv
			if x < pf then keyPoints(c, q, true) elseif x < pf + (1 - pf) * 0.6 then c.n[q.id] = c.n[q.id] * 0.7 + 1.5 else keyPoints(c, q, false) end
		end
	elseif c.mode == "mash" then
		if c.t >= s.nextT then s.nextT, s.rate = c.t + rng:NextNumber(0.25, 0.9), (4 + 5 * lv) * rng:NextNumber(0.45, 1.55) end
		c.n[q.id] += (s.rate or 5) * dt
	elseif c.mode == "react" then
		local i = c.round
		s.want = s.want or {}
		s.want[i] = s.want[i] or 0.39 - 0.125 * lv + rng:NextNumber(-0.045, 0.06)
		if not s.rt[i] and c.t >= c.go[i] + s.want[i] then s.rt[i] = s.want[i] end
	elseif c.mode == "slice" then
		for i, o in c.orbs do
			if not s.cut[i] and c.t > o.t + 0.9 then
				s.cut[i] = true
				if not o.bomb and rng:NextNumber() < 0.35 + 0.3 * lv then c.n[q.id] += 1 end
			end
		end
	end
end
function M.tickClash(m, dt)
	local c = m.clash
	c.t += dt
	if c.t < 0 then return end
	for _, q in m.actors do if q.kind == "bot" and not q.wall then bot(m, c, q, dt) end end
	local a, b = c.own[1], c.own[2]
	if c.mode == "keys" then -- an unanswered prompt runs out after 2 s
		for _, h in m.humans do
			local s = c.st[h.id]
			if c.t - max(0, s.at) > 2.3 then s.at = c.t; s.i += 1; keyPoints(c, h, false); Net.Event:FireClient(h.player, "clashSkip", s.i) end
		end
	elseif c.mode == "react" then
		local i = c.round
		if not c.went and c.t >= c.go[i] then c.went = true; m:emit("clashGo", i) end
		if c.t >= c.go[i] + 1.2 then
			local best = { [a.team] = 9, [b.team] = 9 }
			for _, q in m.actors do best[q.team] = min(best[q.team], c.st[q.id].rt[i] or 9) end
			local w = if best[a.team] == best[b.team] then nil elseif best[a.team] < best[b.team] then a.team else b.team
			if w then c.wins[w] += 1 end
			m:emit("clashRound", { i = i, win = w, ms = { math.floor(best[1] * 1000), math.floor(best[2] * 1000) } })
			c.round += 1
			c.went = false
			if c.round > 3 or c.wins[a.team] == 2 or c.wins[b.team] == 2 then c.t = c.dur end
		end
	end
	local function power(o)
		if c.mode == "react" then return c.wins[o.team] end
		local n = 0
		for _, q in m.actors do if q.team == o.team then n += c.n[q.id] * (if q == o then 1 else HELP) end end
		return n * (if c.mode == "keys" then (Tech.AWAKEN[o.skill] or {}).ref or (if o.boss then 1.2 else 1) else 1)
	end
	local pa, pb = power(a), power(b)
	for i, o in { a, b } do -- Mahoraga adapts to how fast you are: always a close fight
		if o.skill == "wheel" and o.kind == "bot" then
			c.adapt = c.adapt or (if m.rng:NextNumber() < 0.5 then m.rng:NextNumber(0.8, 0.86) else m.rng:NextNumber(1.14, 1.2))
			if i == 1 then pa = pb * c.adapt else pb = pa * c.adapt end
		end
	end
	local k = if pa + pb <= 0 then 0.5 else pa / (pa + pb)
	if m.tick % 6 == 0 then m:emit("clashPush", { k, c.n }) end
	if c.t < c.dur then return end
	m.clash = nil
	m.hold = AFTER
	local winner = if math.abs(k - 0.5) < 0.01 then nil elseif k > 0.5 then a else b
	for _, o in { a, b } do
		if o ~= winner then
			if o.thrT and o.thrT > 0 then o.thrT = 0.01 end
			o.buffs.awaken, o.buffs.burnout = nil, BURNOUT
			for id in o.buffs do if Tech.BY_ID[id] and not Tech.DEBUFF[id] then o.buffs[id] = nil end end
			o.arm = {}
			m:refresh(o)
			m:pop("BURNOUT: TECHNIQUE SEALED", "#8a8a92", o)
		end
	end
	if winner == b then openFor(m, b, M.theme(b)) elseif not winner then m.domain = nil end
	m:emit("clashEnd", { win = winner and winner.id, theme = winner and m.domain.theme, side = winner and winner.side, after = AFTER })
end
M.clamp = clamp
return M
