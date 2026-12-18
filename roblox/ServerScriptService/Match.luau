--!nonstrict
-- One match, run entirely on the server at 60 ticks per second. Players only send inputs; this decides everything.
local Shared = game:GetService("ReplicatedStorage").Shared
local C = require(Shared.Config)
local Net = require(Shared.Net)
local Phys = require(Shared.ShuttlePhysics)
local Sim = require(Shared.PlayerSim)
local Rackets = require(Shared.Rackets)
local Tech = require(Shared.Techniques)
local Bosses = require(Shared.Data.BossData)
local Info = require(Shared.PowerInfo)
local Powers = require(script.Parent.Powers)
local Domain = require(script.Parent.Domain)
local Abil = require(script.Parent.Abil)
local Shot = require(script.Parent.Shot)
local BotBrain = require(script.Parent.BotBrain)
local Rigs = require(script.Parent.Rigs)
local TitanRules = require(script.Parent.TitanRules)
local Clips = require(script.Parent.Clips)
local clamp, abs, max, min, sqrt = math.clamp, math.abs, math.max, math.min, math.sqrt

local M = {}
M.__index = M
local nextId = 0

-- cfg: { size, list = { {kind, team, name, player?, racket, rank?, skill?, stand?, level?, boss?, wall?, mul?, awk?, noAwaken?} },
--   points, pace?, g?, timeLimit?, startScore?, noMarker?, hawk?, wall?, endless?, arena?, label? }, onEnd(match, results)
function M.new(cfg, onEnd)
	nextId += 1
	local k = cfg.court or 1
	C.court(k); Phys.cut(false)
	local self = setmetatable({
		k = k, specs = {},
		id = nextId, cfg = cfg, onEnd = onEnd, rng = Random.new(), actors = {}, humans = {}, state = "load", stateT = 0, tick = 0, acc = 0,
		score = { 0, 0 }, serveTeam = 1, serveIdx = { 0, 0 }, points = cfg.points, pace = cfg.pace or 1, g = C.G * (cfg.g or 1),
		rally = 0, longest = 0, playT = 0, streak = { 0, 0 }, lastKind = "", teamSize = { 0, 0 },
		sh = { st = Phys.new(0, 1.15, 0, 0, 0, 0), flying = false, lastTeam = 0, by = 0, hitId = 0, t = 0, n = 0, netted = false, ts = 1, hist = {} },
	}, M)
	if cfg.startScore then self.score = { cfg.startScore[1], cfg.startScore[2] } end
	self.serveTeam = self.rng:NextInteger(1, 2)
	for i, q in cfg.list do
		self.teamSize[q.team] += 1
		local boss = q.boss and Bosses.bosses[q.boss]
		local side = if q.team == 1 then -1 else 1
		local a = {
			id = i, slot = self.teamSize[q.team], kind = q.kind, player = q.player, team = q.team, side = side, name = q.name,
			racket = q.racket, rank = q.rank or 0, boss = q.boss, wall = q.wall, smashOnly = boss and boss.smashOnly, omni = boss and boss.omni,
			behind = boss and boss.behind, skill = q.skill or "", stand = q.stand, mul = q.mul, awk = q.awk or 0, noAwaken = q.noAwaken,
			skillCd = 0, rushCd = 0, duoCd = 0, rushT = 0, duoT = 0, guardCd = 0, zoneCd = 0, buffs = {}, arm = {}, sim = Sim.new(side),
			queue = {}, seq = 0, ack = 0, budget = 0, seenHit = 0, seenT = 0, aimX = -side * 6, aimZ = 0, saveK = 0, wheelN = 0,
			stats = { hits = 0, smashes = 0, perfects = 0, swerves = 0, skills = 0, dashes = 0, streak = 0, longest = 0 },
		}
		local r = Rackets.BY_ID[q.racket] or Rackets.BY_ID.practice
		a.perk = r.perk and r.perk.id
		a.juke = Rackets.juke(q.racket, a.rank)
		self:base(a)
		self.actors[i] = a
		self:refresh(a)
		if boss and boss.titans then TitanRules.setup(self, a); self.serveTeam = 3 - a.team end
		if q.kind == "bot" then a.brain = BotBrain.new(self, a, q.level or 0.3) else table.insert(self.humans, a) end
	end
	Powers.setup(self)
	if cfg.endless then
		self.endless = { k = cfg.endless.k or 1, level = 0.4, seen = { shots = 0, smash = 0, drop = 0, deep = 0, left = 0 }, adapts = 0, n = 0 }
	end
	self:resetPositions()
	return self
end

-- Stats to movement and shot numbers; off = every stat moved by this much (Cupidium steals hearts)
function M:base(a)
	local s = Rackets.stats(a.racket, a.rank)
	for k, v in s do s[k] = max(1, v + (a.statOff or 0)) end
	local d0 = Rackets.derive(s)
	if a.boss then d0.jump *= 1.12; d0.reach *= 1.1 end
	if a.wall then d0.reach *= 1.3; d0.move *= 1.25 end
	a.d0 = d0
end
function M:start()
	local waits = #self.actors
	for i, a in self.actors do
		local q = self.cfg.list[i]
		if a.behind then waits -= 1; continue end -- the Founding Titan is scenery, not a player body
		task.spawn(function()
			local ok, rig = pcall(Rigs.create, `m{self.id}_{i}`, a.player and a.player.UserId, a.racket, Rigs.look(q))
			if ok then
				a.rig = rig
				if self.dead then rig:Destroy() end
			else
				warn("Could not build a body:", rig)
			end
			waits -= 1
		end)
	end
	local t0 = os.clock()
	while waits > 0 and os.clock() - t0 < 12 do task.wait() end
	if self.dead then return end
	Clips.record(self, self:startData(0))
	self.running = true
	for _, h in self.humans do self:sendStart(h) end
	for _, p in self.specs do Net.Event:FireClient(p, "start", self:startData(0)) end
	self:setState("intro")
end
function M:startData(me)
	local list = {}
	for i, a in self.actors do
		local q = self.cfg.list[i]
		list[i] = { uid = a.player and a.player.UserId, skin = q.skin, scale = q.scale, trail = q.trail, title = q.title, name = a.name, team = a.team, kind = a.kind, racket = a.racket, rank = a.rank, skill = a.skill, stand = a.stand, boss = a.boss, wall = a.wall, rig = a.rig and a.rig.Name }
	end
	local cfg = self.cfg
	local h = self.actors[me]
	return {
		me = me, court = self.k, titanT = self.titans and self.titans.t, kind = cfg.kind, actors = list, points = self.points, score = self.score, noMarker = cfg.noMarker, hawk = cfg.hawk or (h ~= nil and h.perk == "kiroshi"), arena = cfg.arena, label = cfg.label,
		timeLimit = cfg.timeLimit, endless = self.endless ~= nil, wall = cfg.wall, solo = #self.humans == 1, g = self.g, size = cfg.size, boss = cfg.boss,
	}
end
function M:sendStart(h)
	Net.Event:FireClient(h.player, "start", self:startData(h.id))
	self:sendD(h)
end
function M:emit(name, data)
	for _, h in self.humans do Net.Event:FireClient(h.player, name, data) end
	for _, p in self.specs do Net.Event:FireClient(p, name, data) end
	if self.rec then Clips.event(self, name, data) end
end
-- A spectator. Mid-match they get the score, every effect that is on, and then the next shot
function M:watch(p)
	if self.dead or table.find(self.specs, p) then return end
	table.insert(self.specs, p)
	if not self.running then return end
	Net.Event:FireClient(p, "start", self:startData(0))
	for _, a in self.actors do if next(a.buffs) then Net.Event:FireClient(p, "buffs", { a.id, a.buffs }) end end
	if self.domain then Net.Event:FireClient(p, "domain", { self.domain.theme, self.domain.owner.side, self.domain.owner.id }) end
	if self.state == "serve" then Net.Event:FireClient(p, "serve", { by = self.server.id, score = self.score, serveTeam = self.serveTeam, hitId = self.sh.hitId, tt = self.titans and self.titans.t }) end
end
function M:unwatch(p) local i = table.find(self.specs, p); if i then table.remove(self.specs, i) end end
function M:pop(text, color, only)
	if not only then self:emit("pop", { text, color }) elseif only.player then Net.Event:FireClient(only.player, "pop", { text, color }) end
end
function M:sendD(a) if a.player and a.d then Net.Event:FireClient(a.player, "d", { a.d, a.buffs.iced ~= nil }) end end
function M:refresh(a)
	a.d = Tech.derived(a.d0, a)
	if a.cuBig then a.d.reach *= 1.4 end
	if a.string then a.d.sx, a.d.sz = a.string.x, a.string.z end
	if a.pull then a.d.wx, a.d.wz = a.pull.x, a.pull.z end
	if self.state == "load" then return end
	self:sendD(a)
	local list = table.clone(a.buffs)
	for k in a.arm do list["+" .. k] = 0 end
	self:emit("buffs", { a.id, list })
end

-- ------------------------------------------------------------------ flow
function M:homeFor(p)
	local h = C.HOMES[clamp(self.teamSize[p.team], 1, 4)]
	h = h[(p.slot - 1) % #h + 1]
	return p.side * h[1] * self.k, h[2] * self.k * (if p.side < 0 then 1 else -1)
end
function M:serveZ() return (if self.score[self.serveTeam] % 2 == 1 then -1.8 else 1.8) * self.k * (if self.serveTeam == 1 then 1 else -1) end
function M:resetPositions()
	local team = {}
	for _, q in self.actors do if q.team == self.serveTeam then table.insert(team, q) end end
	self.server = team[self.serveIdx[self.serveTeam] % #team + 1]
	local sz = self:serveZ()
	for _, p in self.actors do
		local hx, hz = self:homeFor(p)
		if p == self.server then Sim.place(p.sim, p.side * 6.5 * self.k, sz)
		elseif p.team == self.serveTeam and sqrt((hx - p.side * 6.5 * self.k) ^ 2 + (hz - sz) ^ 2) < 2 then Sim.place(p.sim, p.side * 3.6 * self.k, -math.sign(sz) * 2.6 * self.k)
		else Sim.place(p.sim, hx, hz) end
		p.sim.fx, p.sim.fz = -p.side, 0
		p.sim.locked, p.odm = false, nil
	end
	local sh = self.sh
	sh.flying, sh.lastTeam, sh.netted, sh.down, sh.ts = false, 0, false, nil, 1
	self.rally = 0
	Powers.newRally(self)
end
function M:setState(st)
	self.state, self.stateT = st, 0
	if st == "serve" then
		self:resetPositions()
		self.server.sim.locked = true
		self.sh.hitId += 1
		self:emit("serve", { by = self.server.id, score = self.score, serveTeam = self.serveTeam, hitId = self.sh.hitId, tt = self.titans and self.titans.t })
	elseif st == "intro" then
		self:emit("intro", { points = self.points })
	end
end
function M:winner()
	local a, b = self.score[1], self.score[2]
	if self.timeUp then return if a > b then 1 else 2 end
	if self.cfg.wall then return if a + b > 0 then (if a > b then 1 else 2) else nil end
	if self.endless then return nil end
	local cap = self.points + 4
	if (a >= self.points and a - b >= 2) or a >= cap then return 1 end
	if (b >= self.points and b - a >= 2) or b >= cap then return 2 end
	return nil
end
function M:award(team, reason, x, z)
	if self.state ~= "rally" then return end
	for _, q in self.actors do -- Bites the Dust: a lost point is erased and played again
		if q.team ~= team and q.buffs.btd then
			q.buffs.btd = nil
			self:refresh(q)
			self.state, self.stateT = "point", 0
			self:emit("point", { team = 0, reason = "erased", x = x, z = z, score = self.score, rally = self.rally, streak = 0, serveTeam = self.serveTeam })
			return
		end
	end
	Powers.point(self, team, reason, x, z)
	self.score[team] += 1
	if self.titans then self.serveIdx[self.serveTeam] += 1 -- nobody serves on the Founding Titan's side
	elseif team ~= self.serveTeam then self.serveTeam = team else self.serveIdx[team] += 1 end
	self.longest = max(self.longest, self.rally)
	self.streak[team] += 1
	self.streak[3 - team] = 0
	for _, q in self.actors do
		self:gainAwk(q, if q.team == team then 0.1 else 0.04)
		if q.team == team then q.stats.streak = max(q.stats.streak, self.streak[team]) end
	end
	if self.endless then self:endlessPoint(team) end
	self.state, self.stateT = "point", 0
	local mp = nil
	if not self:winner() then
		for t = 1, 2 do
			self.score[t] += 1
			if self:winner() == t then mp = t end
			self.score[t] -= 1
		end
	end
	self:emit("point", { team = team, reason = reason, x = x, z = z, score = self.score, rally = self.rally, streak = self.streak[team], matchPoint = mp, serveTeam = self.serveTeam })
end
function M:finish()
	if self.state == "over" then return end
	self.state, self.stateT = "over", 0
	self.longest = max(self.longest, self.rally)
	local w = self:winner() or (if self.score[1] > self.score[2] then 1 else 2)
	local results = {}
	for _, h in self.humans do
		local s = h.stats
		s.longest, s.dur = self.longest, self.playT
		results[h.player] = { won = w == h.team, winner = w, mine = self.score[h.team], theirs = self.score[3 - h.team], stats = s, team = h.team,
			adapts = self.endless and self.endless.adapts or 0, endless = self.endless and { k = self.endless.k, lv = self.endless.level } or nil }
	end
	self.onEnd(self, results)
end
function M:destroy()
	if self.dead then return end
	self.dead, self.running = true, false
	for _, a in self.actors do if a.rig then a.rig:Destroy() end end
end
-- A player left: a bot takes the seat, or the match ends when nobody is left
function M:leave(player)
	for i, h in self.humans do
		if h.player == player then
			table.remove(self.humans, i)
			h.kind, h.player, h.skill = "bot", nil, ""
			h.name ..= " (bot)"
			h.brain = BotBrain.new(self, h, 0.4)
			if #self.humans == 0 then self:destroy() else self:emit("left", { h.id, h.name }) end
			return true
		end
	end
	return false
end

-- ------------------------------------------------------------------ ticking
function M:update(dt)
	if not self.running or self.paused then return end
	self.acc = min(self.acc + dt, 0.15)
	while self.acc >= C.TICK and not self.dead do
		self.acc -= C.TICK
		self:step(C.TICK)
	end
end
function M:onInputs(h, frames)
	for _, f in frames do
		if f.seq > h.seq and (h.seq == 0 or f.seq < h.seq + 6000) then h.seq = f.seq; table.insert(h.queue, f) end
	end
	while #h.queue > 30 do table.remove(h.queue, 1) end
end
function M:step(dt)
	self.tick += 1
	C.court(self.k)
	Phys.cut(self.sh.ln)
	if self.clash or (self.hold and self.hold > 0) then -- a cutscene or a domain clash: the whole match stands still
		if self.clash then Domain.tickClash(self, dt) else self.hold -= dt end
		for _, h in self.humans do
			for _, f in h.queue do h.ack = f.seq end
			table.clear(h.queue)
		end
		return
	end
	self.stateT += dt
	local st = self.state
	if st == "over" then return end
	if st == "rally" or st == "serve" then
		self.playT += dt
		if self.cfg.timeLimit and not self.timeUp and self.playT >= self.cfg.timeLimit then self.timeUp = true; self:pop("TIME!", "#ffd23d") end
	end
	if st == "intro" and self.stateT > (if self.cfg.boss then 5 else C.INTRO_T) then self:setState("serve")
	elseif st == "point" and self.stateT > C.POINT_T then
		if self:winner() then self:finish(); return end
		self:setState("serve")
	elseif st == "serve" and self.timeUp then self:finish(); return end
	if self.state == "serve" and self.stateT > C.SERVE_LIMIT and self.server.kind == "human" then
		-- an idle player would hold the match up: serve for them
		local v = self.sh.st
		self:hit(self.server, v.px, v.py, v.pz, -self.server.side * 6, 0, true, 0)
	end

	for _, a in self.actors do
		self:tickBuffs(a, dt)
		if a.behind then continue end
		if a.kind == "bot" then
			self:stepActor(a, a.brain:think(dt), dt)
		else
			-- one input per tick on average; a short burst may catch up after a hitch
			a.budget = min(a.budget + 1, 18)
			local n = if #a.queue > 8 then 3 elseif #a.queue > 3 then 2 else 1
			while n > 0 and a.budget >= 1 and #a.queue > 0 do
				n -= 1
				a.budget -= 1
				local f = table.remove(a.queue, 1)
				a.ack, a.seenHit, a.seenT = f.seq, f.hitId, f.ft
				a.aimX, a.aimZ = f.ax, f.az
				self:stepActor(a, f, dt)
			end
		end
	end
	if self.pw.any then Powers.tick(self, dt) end
	if self.abAny then Abil.tick(self, dt) end
	if self.titans then TitanRules.tick(self, dt) end
	if self.domain then Domain.tick(self) end
	local sh = self.sh
	if sh.flying then
		if not sh.down then self:flyTick(dt) end
		if sh.down then self:judge() end
	elseif self.state ~= "point" then
		local s = self.server.sim
		local cx, _, cz = Sim.hitCenter(s)
		local v = sh.st
		v.px, v.py, v.pz, v.vx, v.vy, v.vz = cx + s.fx * 0.2, 1.15, cz + s.fz * 0.2, 0, 0, 0
	end
	if self.tick % C.SNAP_EVERY == 0 and #self.humans + #self.specs > 0 then
		local sims = {}
		for i, a in self.actors do sims[i] = a.sim end
		for _, h in self.humans do
			local b = Net.packSnapshot(self.tick, sims)
			Net.packOwn(b, h.ack, h.sim, h.skillCd, h.awk, h.rushCd, h.duoCd)
			Net.Snapshot:FireClient(h.player, b)
		end
		local b = Net.packSnapshot(self.tick, sims)
		for _, p in self.specs do Net.Snapshot:FireClient(p, b) end
		if self.rec then Clips.frame(self, b) end
	end
end
function M:flyTick(dt)
	local sh = self.sh
	if sh.orb then -- Photon Sphere: circling its holder
		local O, v = sh.orb, sh.st
		O.n += 1
		sh.n += 1
		local x, y, z = Info.orbit(O, v.px, v.py, v.pz, O.n / Info.HZ.ORBIT)
		sh.hist[sh.n] = { x, y, z, 5 }
		if O.n >= Info.HZ.ORBIT then sh.orb = nil end
		return
	end
	if sh.tp then -- a portal, or a moment of stopped time, on the way
		sh.tp.n -= 1
		if sh.tp.n <= 0 then
			local T = sh.tp
			sh.tp, sh.st, sh.hold, sh.jumped = nil, T.st, T.hold, sh.hitId
		end
	elseif (sh.hold or 0) > 0 then
		sh.hold -= 1
		sh.n += 1
		sh.hist[sh.n] = { sh.st.px, sh.st.py, sh.st.pz, 5 }
		return
	end
	local slow = 1
	if sh.dil then
		sh.dil.n -= 1
		if sh.dil.n < 0 then sh.dil = nil elseif sh.st.px * sh.dil.side > 0 then slow = Info.HZ.DIL_K end
	end
	for _ = 1, 2 do
		local sub = dt / 2 * sh.ts * slow
		sh.t += sub
		local ev, out = Phys.advance(sh.st, sub, sh.netted)
		if ev == "net" then
			local by = self.actors[sh.by]
			if self.cfg.wall then -- The Wall: a net clip rolls over the tape
				local dir = -by.side
				self:redirect(Phys.new(dir * 0.12, C.NET_H + 0.06, sh.st.pz, dir * (if by.wall then 6 else 2.2), if by.wall then 1.5 else 2.4, 0, 0, 0, 0, self.g), "cord")
			elseif by.buffs.crazyd then
				by.buffs.crazyd = nil
				self:refresh(by)
				self:redirect(Phys.new(-by.side * 0.12, C.NET_H + 0.1, sh.st.pz, -by.side * 5, 3, 0, 0, 0, 0, self.g), "crazyd")
			else
				sh.netted = true
			end
		end
		if self:saves() then return end
		if ev == "down" then
			sh.down = { n = sh.n + 1, out = out, waited = 0 }
			break
		end
	end
	sh.n += 1
	local v = sh.st
	sh.hist[sh.n] = { v.px, v.py, v.pz, sqrt(v.vx ^ 2 + v.vy ^ 2 + v.vz ^ 2) }
end
-- The shuttle changed course without a racket hit. Clients get the new flight.
function M:redirect(st, why)
	local sh = self.sh
	sh.st, sh.t, sh.n, sh.netted, sh.down = st, 0, 0, false, nil
	sh.hitId += 1
	sh.tp, sh.hold = nil, 0
	sh.hist = { [0] = { st.px, st.py, st.pz, sqrt(st.vx ^ 2 + st.vy ^ 2 + st.vz ^ 2) } }
	self:emit("turn", { hitId = sh.hitId, st = st, why = why, ts = sh.ts, dil = sh.dil, ln = sh.ln })
end
-- The shuttle is down on the server. Players see it a moment later, so wait until everyone who could still have hit it
-- has sent the input from that moment (0.4 s at most) before the point counts.
function M:judge()
	local sh = self.sh
	local D = sh.down
	D.waited += 1
	if D.waited <= C.MAX_REWIND then
		for _, h in self.humans do
			if h.team ~= sh.lastTeam and not (h.seenHit == sh.hitId % 65536 and h.seenT >= D.n) then return end
		end
	end
	local x, z = sh.st.px, sh.st.pz
	local inside = not D.out and abs(x) <= C.HALF_L + 0.05 and abs(z) <= C.HALF_W + 0.05
	local winner = if inside then (if x < 0 then 2 else 1) else 3 - sh.lastTeam
	sh.flying, sh.down = false, nil
	self:award(winner, if inside then "in" else "out", x, z)
end

function M:stepActor(a, f, dt)
	if self.state == "rally" or self.state == "serve" then
		if f.awaken then self:awaken(a, f) end
		if f.skill then self:useSkill(a, f) end
		if f.rush then self:standRush(a) end
		if f.duo then self:standDuo(a) end
		if f.power1 or f.power2 or f.throne then Powers.use(self, a, f) end
	end
	a.sim.locked = self.state == "serve" and self.server == a
	if a.odm then
		local o = a.odm
		o.t = min(1, o.t + dt / 0.32)
		local k = o.t * o.t * (3 - 2 * o.t)
		a.sim.x, a.sim.z, a.sim.y = o.x0 + (o.x1 - o.x0) * k, o.z0 + (o.z1 - o.z0) * k, math.sin(math.pi * o.t) * 2.2
		if o.t >= 1 then a.odm = nil end
	end
	local ev = Sim.step(a.sim, a.d, f, a.side, dt, a.buffs.iced ~= nil)
	if ev.dashed then a.stats.dashes += 1 end
	if a.sim.sw == 2 and not a.sim.hit then self:tryHit(a, f) end
end
function M:atRacket(p)
	local sh = self.sh
	if self.state ~= "rally" or not sh.flying or sh.down or sh.lastTeam == p.team then return false end
	local b = sh.hist[sh.n]
	local a = sh.hist[sh.n - 1] or b
	local cx, cy, cz = Sim.hitCenter(p.sim)
	local d, x = Sim.closest(cx, cy, cz, a[1], a[2], a[3], b[1], b[2], b[3])
	return x * p.side > 0 and d <= Powers.reach(self, p, b[4]) * 0.95
end
function M:tryHit(p, f)
	local sh = self.sh
	local aimX, aimZ = if p.brain then p.brain.aimX else p.aimX, if p.brain then p.brain.aimZ else p.aimZ
	if self.state == "serve" then
		if self.server ~= p or sh.flying then return end
		p.sim.hit = true
		self:hit(p, sh.st.px, sh.st.py, sh.st.pz, aimX, aimZ, true, 0)
		return
	end
	if self.state ~= "rally" or not sh.flying or sh.lastTeam == p.team then return end
	local n = sh.n
	if p.kind == "human" then
		-- judge the hit against the shuttle the player was looking at, a limited time back
		if f.hitId ~= sh.hitId % 65536 then return end
		n = math.max(0, clamp(f.ft, sh.n - C.MAX_REWIND, sh.n))
	elseif sh.down then
		return
	end
	local b = sh.hist[n]
	if not b then return end
	local a = sh.hist[n - 1] or b
	local cx, cy, cz = Sim.hitCenter(p.sim)
	local d, x, y, z = Sim.closest(cx, cy, cz, a[1], a[2], a[3], b[1], b[2], b[3])
	local reach = Powers.reach(self, p, b[4])
	if d > reach or y < 0.15 or x * p.side <= 0 then return end
	p.sim.hit = true
	local sling = p.slingT and p.slingT > 0 and d > reach - Info.HZ.SLING_REACH
	if sling then p.slingT, p.fling = 0, Info.HZ.SLING_SPEED end
	self:hit(p, x, y, z, aimX, aimZ, false, min(1, d / p.d.reach), sling and "sling")
	p.fling = nil
end
function M:hit(p, x, y, z, aimX, aimZ, serving, closeness, why)
	local h = Shot.compute(self, p, x, y, z, aimX, aimZ, serving, closeness)
	h.pw = why or nil
	self:launch(p, h)
end
function M:launch(p, h)
	local sh = self.sh
	Abil.shot(self, p, h)
	local st = h.shuttle
	sh.down, sh.ts, sh.orb, sh.tp, sh.hold, sh.ln = nil, 1, h.orb, h.tp and table.clone(h.tp), 0, h.ln
	if sh.tp then sh.tp.st = table.clone(sh.tp.st) end
	Phys.cut(sh.ln)
	for _, q in self.actors do
		if q.team ~= p.team then
			if q.buffs.overclock then sh.ts = min(sh.ts, 0.55) end
			if h.kind == "smash" and q.buffs.requiem then -- Requiem: the smash never reaches its end
				q.buffs.requiem = nil
				self:refresh(q)
				local s = Phys.solveShot(st.px, st.py, st.pz, -p.side * 5, 0, 12, 0, 0, { high = true, g = self.g })
				st = Phys.new(st.px, st.py, st.pz, s.vx, s.vy, s.vz, 0, 0, 0, self.g)
				h.kind, h.sk = "hit", "requiem"
			end
			if q.buffs.kcrimson and h.kind ~= "serve" and h.time > 1 then -- King Crimson: 0.6 s of the flight is erased
				for _ = 1, 72 do Phys.step(st, 1 / 120) end
				local L = Phys.simulate(st, 6)
				Sim.place(q.sim, q.side * clamp(L.x * q.side + 0.5, 0.6, C.ARENA_X - 1), L.z, true)
				h.sk = "kcrimson"
			end
		elseif q.skill == "whitesnake" and q.buffs.awaken then
			sh.ts = 1.25 -- Made in Heaven
		end
	end
	sh.st, sh.flying, sh.lastTeam, sh.by, sh.netted = st, true, p.team, p.id, false
	sh.hitId += 1
	sh.t, sh.n = 0, 0
	sh.hist = { [0] = { st.px, st.py, st.pz, sqrt(st.vx ^ 2 + st.vy ^ 2 + st.vz ^ 2) } }
	self.lastKind = h.kind
	if h.kind ~= "serve" then self:gainAwk(p, 0.06 + (if h.pf then 0.04 else 0) + (if h.kind == "smash" then 0.03 else 0)) end
	if self.state == "serve" then
		self.state, self.stateT = "rally", 0
		self.server.sim.locked = false
	end
	self.rally += 1
	local s = p.stats
	s.hits += 1
	if h.kind == "smash" then s.smashes += 1 end
	if h.pf then s.perfects += 1 end
	if st.j then s.swerves += 1 end
	if h.sk == "quake" then self:debuffFoes(p, "quaked") end
	if p.rushT > 0 and h.kind ~= "serve" then self:debuffFoes(p, "quaked", 0.4) end
	if h.kind == "smash" and p.perk == "tremor" then self:debuffFoes(p, "quaked", 0.6) end
	self:turnWheels()
	if self.pw.any then Powers.onHit(self, p, h, st) end
	Abil.onHit(self, p, h, st)
	if self.endless and p.kind == "human" then self:endlessSee(h, st) end
	self:emit("hit", { by = p.id, team = p.team, hitId = sh.hitId, st = st, kind = h.kind, c = h.c, pf = h.pf, sk = h.sk, hidden = h.hidden, decoys = h.decoys, ts = sh.ts, orb = h.orb, dil = sh.dil, pw = h.pw, cu = h.cu, mass = h.mass, core = h.core, as = h.as, ax = h.ax, az = h.az, tp = h.tp, ln = h.ln, dc = h.dc, bf = h.bf, titan = h.titan, tt = self.titans and self.titans.t, rally = self.rally })
	if h.sk then self:refresh(p) end
end

-- ------------------------------------------------------------------ shots returned without a swing
function M:saves()
	local sh = self.sh
	if self.state ~= "rally" or sh.netted then return false end
	if self.titans and TitanRules.save(self) then return true end
	if self.pw.any and Powers.save(self) then return true end
	if self.abAny and Abil.save(self) then return true end
	local v = sh.st
	local low = v.py < 0.45 and v.vy < 0
	local edge = abs(v.px) > C.ARENA_X - 0.6 or abs(v.pz) > C.ARENA_Z - 0.6 or v.py > C.CEILING - 0.5
	if not low and not edge then return false end
	local inCourt = low and abs(v.px) <= C.HALF_L and abs(v.pz) <= C.HALF_W
	for _, q in self.actors do
		if q.team == sh.lastTeam or v.px * q.side <= 0 then continue end
		if q.wall then return self:save(q, "wall", 0.3, true) end
		if not inCourt then continue end
		local dist = sqrt((q.sim.x - v.px) ^ 2 + (q.sim.z - v.pz) ^ 2)
		local k = if q.skill == "wheel" and q.buffs.awaken and q.wheelN >= 8 then 1 else q.saveK
		if k > 0 and q.saveRoll ~= sh.hitId then
			q.saveRoll = sh.hitId
			if self.rng:NextNumber() < k then return self:save(q, "wheel", 0.3, true) end
		end
		if q.buffs.stonefree then
			q.buffs.stonefree = nil
			self:refresh(q)
			return self:save(q, "web", 0.2)
		end
		if q.skill == "hollow" and q.buffs.awaken and self.playT - (q.hollowAt or -9) > 1 then
			q.hollowAt = self.playT
			return self:save(q, "hollow", 0.2)
		end
		local S = q.stand and Tech.STANDS[q.stand]
		if not S then continue end
		if table.find(S.kit, "guard") and self.lastKind == "smash" and q.guardCd <= 0 and dist <= (S.guardR or Tech.ST.GUARD_R) then
			q.guardCd = S.guardCd or Tech.ST.GUARD_CD
			return self:save(q, "guard", if S.guardSoft then 0 else 0.3)
		end
		if S.zone and q.zoneCd <= 0 and (S.zone == "flame" or (S.zone == "web" and abs(v.px) > C.HALF_L - 3) or (S.zone == "barrier" and abs(v.px) < 2.5)) then
			q.zoneCd = Tech.ZONE_CD[S.zone]
			return self:save(q, "zone", 0.2)
		end
		if q.duoT > 0 and dist > q.d.reach and (not S.duoMax or dist <= S.duoMax) and dist <= (S.duoSpeed or Tech.ST.DUO_SPEED) * max(0.3, sh.t) then
			q.duoT = max(0, q.duoT - 1)
			local ab = S.duoAb
			if ab == "disc" then self:debuffFoes(q, "confiscated", 2) elseif ab == "bomb" then self:debuffFoes(q, "quaked", 0.4)
			elseif ab == "life" or ab == "string" then self:debuffFoes(q, "quaked", 0.6) end
			return self:save(q, "duo", if ab == "rapier" then 0.4 else 0.2)
		end
	end
	return false
end
function M:save(q, why, power, move)
	local v = self.sh.st
	local x, y, z = q.side * clamp(v.px * q.side, 0.3, C.ARENA_X - 1), clamp(v.py, 0.5, C.CEILING - 1), clamp(v.pz, -C.ARENA_Z + 1, C.ARENA_Z - 1)
	if move then
		Sim.place(q.sim, q.side * clamp((v.px + q.side * 0.5) * q.side, 0.6, C.ARENA_X - 1), z, true)
		q.sim.sw, q.sim.swT, q.sim.hit = 2, 0, true
	end
	local was, arm = q.sim.power, q.arm
	q.sim.power, q.arm = power, {} -- saves never spend an armed technique
	local h = Shot.compute(self, q, x, y, z, if q.brain then q.brain.aimX else q.aimX, if q.brain then q.brain.aimZ else q.aimZ, false, 0.3)
	q.sim.power, q.arm = was, arm
	h.pf, h.sk = false, if why == "wall" or why == "wheel" then nil else why
	self:launch(q, h)
	return true
end

-- ------------------------------------------------------------------ techniques
function M:tickBuffs(a, dt)
	local changed = false
	for _, k in { "skillCd", "rushCd", "duoCd", "guardCd", "zoneCd", "rushT", "duoT" } do a[k] = max(0, a[k] - dt) end
	for k, left in a.buffs do
		if k == "awaken" and self.state ~= "rally" then continue end -- the awakening clock only runs during rallies
		local now = left - dt
		if k == "negative" and left > 1.7 and now <= 1.7 then changed = true end
		if now > 0 then a.buffs[k] = now; continue end
		a.buffs[k] = nil
		changed = true
		if k == "meteor" then a.arm.meteor = nil end
		if k == "awaken" and a.skill == "wheel" then a.wheelN, a.noAwaken = 0, true end
	end
	if a.buffs.awaken then -- while awakened the technique never runs out
		local S = Tech.BY_ID[a.skill]
		if S.dur > 0 then
			if not a.buffs[S.id] then changed = true end
			a.buffs[S.id] = max(a.buffs[S.id] or 0, 0.5)
		end
		if S.arm and not a.arm[S.id] then a.arm[S.id] = true; changed = true end
		if S.dur == 0 and not S.arm then a.skillCd = min(a.skillCd, Tech.INSTANT_CD) end
	end
	if changed then self:refresh(a) end
end
function M:gainAwk(p, x)
	if not Tech.AWAKEN[p.skill] or p.noAwaken or p.buffs.awaken or p.buffs.confiscated then return end
	local was = p.awk
	p.awk = min(1, p.awk + x * (if p.boss then 0.65 else 1))
	if was < 1 and p.awk >= 1 then self:pop("AWAKENING READY", "#fff2b0", p) end
end
function M:debuffFoes(p, id, dur)
	for _, q in self.actors do
		if q.team ~= p.team and not (q.buffs.armored or q.buffs.berserk) then
			q.buffs[id] = max(q.buffs[id] or 0, dur or Tech.DEBUFF[id].dur)
			self:refresh(q)
		end
	end
end
function M:useSkill(p, f)
	local stolen = p.stolen
	local S = Tech.BY_ID[stolen or p.skill]
	if not S or (p.skillCd > 0 and not stolen) then return end
	if p.ab and Abil.reroute(self, p) then return end
	if p.buffs.burnout then self:pop("Burnt out!", "#8a8a92", p); return end
	if p.buffs.confiscated then self:pop("Locked!", "#e8c35a", p); return end
	if self:wheelTurns(p) >= 3 then self:pop("The Wheelbearer adapted to it!", "#f2d27a", p); return end
	local k = Tech.strength(p.boss ~= nil, S.boss)
	local stand = p.stand and Tech.STANDS[p.stand]
	if stolen then p.stolen = nil
	else p.skillCd = S.cd / k * ((p.mul and p.mul.cd) or 1) * (if p.omni then 0.65 else 1) * (if stand and stand.tech == S.id then Tech.ST.TECH_CD else 1) end
	p.stats.skills += 1
	self:gainAwk(p, 0.05)
	local s, b = p.sim, p.buffs
	local dx, dz = f.mx, f.mz
	if dx * dx + dz * dz < 0.01 then dx, dz = s.fx, s.fz end
	local l = max(1e-3, sqrt(dx * dx + dz * dz))
	dx /= l; dz /= l
	local function inside(x, z) return p.side * clamp(x * p.side, 0.5, C.HALF_L + 2), clamp(z, -C.HALF_W - 1.5, C.HALF_W + 1.5) end
	if S.id == "wind" then s.dashCd = 0
	elseif S.id == "odm" then
		local tx, tz = s.x + dx * 6, s.z + dz * 6
		if self.sh.flying and not self.sh.down and self.sh.lastTeam ~= p.team then
			local L = Phys.simulate(self.sh.st, 6)
			if L.x * p.side > 0 then tx, tz = L.x + p.side * 0.6, L.z end
		end
		tx, tz = inside(tx, tz)
		p.odm = { x0 = s.x, z0 = s.z, x1 = tx, z1 = tz, t = 0 }
	elseif S.id == "blink" then s.x, s.z = inside(s.x + dx * 3.5, s.z + dz * 3.5)
	elseif S.id == "armored" or S.id == "anti" then
		for _, q in self.actors do
			if q == p or (S.id == "anti" and q.team == p.team) then
				for id in q.buffs do if Tech.DEBUFF[id] then q.buffs[id] = nil end end
			elseif S.id == "anti" then
				for id in q.buffs do if not Tech.DEBUFF[id] then q.buffs[id] = nil end end
				q.arm = {}
			end
			self:refresh(q)
		end
	elseif S.id == "colossal" then
		for _, q in self.actors do
			if q.team ~= p.team and not q.buffs.armored then q.sim.x = q.side * clamp(q.sim.x * q.side + 3, 0.6, C.ARENA_X - 1) end
		end
	elseif S.id == "overclock" then
		self:debuffFoes(p, "warped", S.dur)
		if self.sh.flying and not self.sh.down and self.sh.lastTeam ~= p.team then self.sh.ts = 0.55; self:redirect(self.sh.st, "slow") end
	elseif S.id == "requiem" then b.requiem = 8
	elseif S.id == "crazyd" then b.crazyd = 30 end
	if S.dur > 0 then b[S.id] = S.dur * k end
	if S.arm then p.arm[S.id] = true end
	local db = Tech.DEBUFF_BY[S.id]
	if db then self:debuffFoes(p, db, (if S.id == "whitesnake" then 4 else Tech.DEBUFF[db].dur) * k) end
	self:refresh(p)
	self:emit("skill", { p.id, S.id })
	if p.omni and not b.awaken then p.skill = p.omni[self.rng:NextInteger(1, #p.omni)] end
end
function M:awaken(p, f)
	local A = Tech.AWAKEN[p.skill]
	if not A or p.awk < 1 or p.buffs.awaken or p.buffs.confiscated or p.buffs.burnout or p.noAwaken or self.clash then return end
	local id, cd = p.skill, p.skillCd
	p.awk, p.skillCd, p.wheelN = 0, 0, 0
	p.buffs.awaken = A.dur
	if not p.behind then self:useSkill(p, f) end -- the Founding Titan's awakening only brings more titans
	p.skillCd = cd
	if A.debuff and not p.behind then self:debuffFoes(p, A.debuff, A.dur) end
	if id == "overclock" then self:debuffFoes(p, "warped", A.dur) end
	self:refresh(p)
	self:emit("awaken", { p.id, id })
	Abil.start(self, p)
	Domain.awakened(self, p)
end
-- Mahoraga's wheel turns on every shot while he is awakened and takes something from his foes each time
function M:wheelTurns(p)
	local n = -1
	for _, q in self.actors do if q.skill == "wheel" and q.team ~= p.team and q.buffs.awaken then n = max(n, q.wheelN) end end
	return n
end
local TURNS = { "your swerve", "your smash", "your technique", "your pace", "your angles", "your reach", "your rhythm", "EVERYTHING" }
function M:turnWheels()
	for _, q in self.actors do
		if q.skill == "wheel" and q.buffs.awaken and q.wheelN < 8 then
			q.wheelN += 1
			self:pop("ADAPTED · " .. TURNS[q.wheelN], "#f2d27a")
		end
	end
end
function M:standRush(a)
	local S = a.stand and Tech.STANDS[a.stand]
	if not S or a.rushCd > 0 or not table.find(S.kit, "rush") then return end
	a.rushT, a.rushCd = S.rushT or Tech.ST.RUSH_T, Tech.ST.RUSH_CD
	self:emit("stand", { a.id, a.stand, "rush", a.rushT })
end
function M:standDuo(a)
	local S = a.stand and Tech.STANDS[a.stand]
	if not S or a.duoCd > 0 or not table.find(S.kit, "duo") then return end
	a.duoT, a.duoCd = S.duoT or Tech.ST.DUO_T, Tech.ST.DUO_CD
	self:emit("stand", { a.id, a.stand, "duo", a.duoT })
end

-- ------------------------------------------------------------------ Endless: the bot drifts toward an even match (src/endless.js)
function M:endlessSee(h, st)
	local S = self.endless.seen
	local L = Phys.simulate(st, 6)
	S.shots += 1
	if h.kind == "smash" then S.smash += 1 end
	if abs(L.x) < 2.5 then S.drop += 1 elseif abs(L.x) > C.HALF_L - 2.2 then S.deep += 1 end
	if L.z > 0 then S.left += 1 end
end
function M:endlessPoint(team)
	local E, me = self.endless, self.humans[1]
	if not me then return end
	local won = team == me.team
	local lead = self.score[me.team] - self.score[3 - me.team]
	local gap = max(0, if won then lead else -lead)
	local S = E.seen
	local n = max(1, S.shots)
	for _, q in self.actors do
		if not q.brain or q.team == me.team then continue end
		local lv = clamp(q.brain.level + (if won then 1 else -1) * (0.05 + 0.025 * gap), 0.2, 1)
		local stepK = if gap >= 2 then 0.04 + 0.01 * gap elseif lv >= 1 or lv <= 0.2 then 0.03 else 0.01
		E.k, E.level = clamp(E.k + (if won then stepK else -stepK), 0.8, 1.9), lv
		q.brain:setLevel(lv)
		local T = table.clone(q.brain.tier)
		T.smashMiss = 0
		if S.shots >= 6 then
			if S.smash / n > 0.25 then T.smashD = { 0.4, min(0.9, 0.4 + S.smash / n) } end
			if S.drop / n > 0.2 then T.net = min(1, T.net + S.drop / n); T.netMiss = max(0.02, T.netMiss * 0.5) end
			q.brain.homeX = if S.deep / n > 0.3 then 0.9 elseif S.drop / n > 0.3 then -0.9 else 0
			q.brain.homeZ = (S.left / n - 0.5) * 2.4
		end
		q.brain.tier = T
		local k = E.k
		q.mul = { move = min(k, 1.7), reach = min(k, 1.6), shot = min(k, 1.45), dashCd = 1 / min(k, 1.7), recover = max(0.35, 0.8 / (k * k)) }
		if k > 1 then q.brain.react /= k end
		q.saveK = if lead >= 4 then min(0.85, 0.15 * (lead - 3)) else 0
		self:refresh(q)
		if not won then continue end
		E.adapts += 1
		local what = { { S.smash / n, "your smashes" }, { S.drop / n, "your net drops" }, { S.deep / n, "your clears" }, { abs(S.left / n - 0.5) * 2, "your angles" } }
		table.sort(what, function(a, b) return a[1] > b[1] end)
		self:pop("ADAPTED · " .. (if S.shots < 6 then "your pace" else what[1][2]), "#f2d27a")
		if not q.buffs.awaken then
			E.n += 1
			if E.n >= 8 then E.n, q.noAwaken, q.awk = 0, false, 1; self:pop("THE WHEEL IS READY", "#f2d27a") end
		end
	end
end
return M
