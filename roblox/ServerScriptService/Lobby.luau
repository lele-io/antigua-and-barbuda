--!nonstrict
-- Walkable lobby, server side (brief section 16): avatars in the lobby, menu view / walk view state, the Shuttle Lifts queue,
-- parking an avatar while its player is in a match, and falls. The server decides who stands on a lift and when it starts.
local Players = game:GetService("Players")
local Shared = game:GetService("ReplicatedStorage").Shared
local C = require(Shared.Config)
local Map = require(Shared.LobbyMap)
local Net = require(Shared.Net)
local PlayerData = require(script.Parent.PlayerData)
local Modes = require(script.Parent.Modes)
local Rigs = require(script.Parent.Rigs)
local Rackets = require(Shared.Rackets)
local S = C.STUDS

local M = { actions = {} }
-- set by Main: launch(cfg, players) starts a match; inMatch(p) says if p plays or watches one
M.launch = function(_cfg, _players) end
M.inMatch = function(_p) return false end

local state = {} -- [Player] = { view = "menu" | "walk", lift = id?, ignore = id?, back = CFrame (studs)?, parked = bool }
local lifts = {} -- [id] = { occ = { Player }, t0 = clock?, sent = string }
for _, q in Map.LIFTS do lifts[q.id] = { occ = {}, t0 = nil, sent = "" } end

local function root(p)
	local ch = p.Character
	return ch and ch:FindFirstChild("HumanoidRootPart"), ch and ch:FindFirstChildOfClass("Humanoid")
end
local function studs(cf: CFrame) return cf.Rotation + cf.Position * S end

-- In the menu view the avatar stands still and nobody can push it: anchored. Parked (in a match) = anchored and hidden by clients.
local function applyHold(p)
	local st, hrp = state[p], root(p)
	if not st or not hrp then return end
	local hold = st.parked or (st.view == "menu" and st.lift == nil)
	local _, hum = root(p)
	if hold and not st.parked and hum and hum.FloorMaterial == Enum.Material.Air and not hrp.Anchored then
		-- anchoring in mid-air (right after a spawn) froze the Humanoid in Freefall: the menu avatar played the fall loop for good.
		-- Let it land first (max 3 s), then hold it.
		hrp.Anchored = false
		local t0 = os.clock()
		task.spawn(function()
			while hum.Parent and hum.FloorMaterial == Enum.Material.Air and os.clock() - t0 < 3 do task.wait(0.1) end
			if state[p] and root(p) == hrp then
				local s2 = state[p]
				hrp.Anchored = s2.parked or (s2.view == "menu" and s2.lift == nil)
			end
		end)
	else
		hrp.Anchored = hold
	end
	p:SetAttribute("InMenu", st.view == "menu" and not st.parked)
	p:SetAttribute("InMatch", st.parked == true)
	-- shift lock only while walking the lobby (owner 2026-12-19: "no shift lock"); in a match Shift is dash and the match owns the mouse
	p.DevEnableMouseLock = st.view == "walk" and not st.parked
end

-- ------------------------------------------------------------------ racket in hand + floating name card (summon Phase A: the pull shows off here)
local HEAVY = Font.new("rbxasset://fonts/families/GothamSSm.json", Enum.FontWeight.Heavy)
local FIN_NAME = { shiny = "SHINY", rainbow = "RAINBOW" }
local function label(parent, txt, size, y, h, color)
	local t = Instance.new("TextLabel")
	t.BackgroundTransparency, t.Size, t.Position, t.Text, t.TextScaled, t.FontFace = 1, UDim2.fromScale(1, h), UDim2.fromScale(0, y), txt, true, HEAVY
	t.TextColor3 = color
	local st = Instance.new("UIStroke"); st.Thickness, st.Color = size, Color3.fromRGB(18, 10, 20); st.Parent = t
	t.Parent = parent
	return t
end
local showTok = {} -- [Player] = number: a newer dress cancels the old show-off timer
function M.dress(p, showId: string?, showFin: string?)
	local ch = p.Character
	local hand = ch and ch:FindFirstChild("RightHand")
	local head = ch and ch:FindFirstChild("Head")
	local d = PlayerData.get(p)
	if not hand or not head or not d then return end
	local id = showId or d.racket
	local r = Rackets.BY_ID[id] or Rackets.BY_ID.practice
	local fin = if showId then showFin else d.fin and d.fin[id]
	local old = ch:FindFirstChild("RR_Racket")
	if old then old:Destroy() end
	local rk = Rigs.racket(r.id)
	rk.Name = "RR_Racket"
	local grip = hand:FindFirstChild("RightGripAttachment")
	rk:PivotTo(hand.CFrame * (if grip then grip.CFrame else CFrame.new(0, -0.15, 0)) * CFrame.Angles(math.rad(-90), 0, 0) * CFrame.new(0, 0.3, 0))
	local w = Instance.new("WeldConstraint")
	w.Part0, w.Part1, w.Parent = hand, rk.PrimaryPart, rk
	if fin or showId then
		local sp = Instance.new("Sparkles")
		sp.SparkleColor = if fin == "rainbow" then Color3.fromHSV(math.random(), 0.6, 1) else Color3.fromHex(Rackets.RARITY[r.rarity].color)
		sp.Enabled = showId ~= nil or fin ~= nil
		sp.Parent = rk.PrimaryPart
	end
	rk.Parent = ch
	-- card
	local card = ch:FindFirstChild("RR_Card")
	if card then card:Destroy() end
	card = Instance.new("BillboardGui")
	card.Name, card.Size, card.StudsOffset, card.MaxDistance, card.Adornee, card.LightInfluence = "RR_Card", UDim2.fromScale(6, 1.3), Vector3.new(0, 2.2, 0), 90, head, 0
	label(card, p.DisplayName, 1.5, 0, 0.5, Color3.new(1, 1, 1))
	local line = label(card, (if showId then "NEW! " else "") .. r.name .. (if fin then "  " .. FIN_NAME[fin] else ""), 1.5, 0.52, 0.42, Color3.fromHex(Rackets.RARITY[r.rarity].color))
	if fin == "rainbow" then
		line.TextColor3 = Color3.new(1, 1, 1)
		local g = Instance.new("UIGradient")
		g.Color = ColorSequence.new({ ColorSequenceKeypoint.new(0, Color3.fromHex("#ff4d6d")), ColorSequenceKeypoint.new(0.25, Color3.fromHex("#ffd23f")), ColorSequenceKeypoint.new(0.5, Color3.fromHex("#4dff88")), ColorSequenceKeypoint.new(0.75, Color3.fromHex("#4dc3ff")), ColorSequenceKeypoint.new(1, Color3.fromHex("#c77dff")) })
		g.Parent = line
	end
	card.Parent = ch
	showTok[p] = (showTok[p] or 0) + 1
	if showId then
		local tok = showTok[p]
		task.delay(C.SUMMON.t.showOff, function() if showTok[p] == tok and p.Parent then M.dress(p) end end)
	end
end
local lastPull = {} -- [Player] = { id, fin } best racket of the last summon, shown when the cutscene ends
function M.notePull(p, out)
	if type(out) ~= "table" or type(out.rackets) ~= "table" then return end
	local best, bt = nil, -1
	for _, q in out.rackets do
		local t = Rackets.RARITY[Rackets.BY_ID[q.id].rarity].tier * 3 + (if q.fin == "rainbow" then 2 elseif q.fin == "shiny" then 1 else 0)
		if t > bt then best, bt = q, t end
	end
	if best then lastPull[p] = { best.id, best.fin } end
end
function M.actions.showOff(p)
	local q = lastPull[p]
	lastPull[p] = nil
	if q then M.dress(p, q[1], q[2]) end
	return {}
end

-- ------------------------------------------------------------------ avatars
local function spawn(p)
	if not p.Parent or state[p] == nil then return end
	local ok, err = pcall(p.LoadCharacterAsync, p)
	if not ok then warn("[Lobby] could not load the avatar of", p.Name, err); return end
	local st = state[p]
	local ch = p.Character
	if not ch then return end
	ch:PivotTo(studs(st.back or Map.SPAWN))
	st.back = nil
	local hum = ch:FindFirstChildOfClass("Humanoid")
	if hum then
		hum.Died:Connect(function()
			task.delay(3, function() if state[p] and p.Character == ch and not state[p].parked then spawn(p) end end)
		end)
	end
	applyHold(p)
	task.spawn(function() -- the save may still be loading
		for _ = 1, 40 do
			if PlayerData.get(p) then M.dress(p); return end
			task.wait(0.5)
		end
	end)
end
local function onReady(p)
	state[p] = { view = "menu" }
	-- spawn once the player's device has loaded (mobile pre-roll ads: Presence turns Connected after them)
	if p.Presence ~= Enum.PlayerPresence.Connected then p:GetPropertyChangedSignal("Presence"):Wait() end
	spawn(p)
end
Players.PlayerAdded:Connect(onReady)
for _, p in Players:GetPlayers() do task.spawn(onReady, p) end
Players.PlayerRemoving:Connect(function(p)
	lastPull[p], showTok[p] = nil, nil
	for _, L in lifts do
		local i = table.find(L.occ, p)
		if i then table.remove(L.occ, i) end
	end
	state[p] = nil
end)

-- ------------------------------------------------------------------ what a client may ask
function M.actions.view(p, _d, v)
	local st = state[p]
	if not st or (v ~= "menu" and v ~= "walk") then return "Unknown view" end
	if v == "menu" and st.lift then return "Step off the lift first, or press Leave" end
	st.view = v
	applyHold(p)
	return {}
end
function M.actions.liftLeave(p)
	local st = state[p]
	if not st or not st.lift then return {} end
	local L, q = lifts[st.lift], Map.LIFT_BY[st.lift]
	local i = table.find(L.occ, p)
	if i then table.remove(L.occ, i) end
	st.ignore, st.lift = st.lift, nil
	local hrp = root(p)
	if hrp then -- step the avatar off the pad, outward
		local to, look = Map.offPad(q)
		p.Character:PivotTo(CFrame.lookAt(to * S, look * S))
	end
	return {}
end
-- back from a match: the avatar comes back next to the lift it left from
function M.actions.lobbyBack(p)
	local st = state[p]
	if not st then return {} end
	if st.parked then
		st.parked = false
		local hrp = root(p)
		if not hrp or not p.Character then spawn(p); return {} end
		if st.back then p.Character:PivotTo(studs(st.back)); st.back = nil end
		applyHold(p)
	end
	return {}
end

-- every match start (lift, Play page, party, queue): the avatar waits where it stood, hidden, and comes back there
function M.park(p)
	local st = state[p]
	if not st or st.parked then return end
	local hrp = root(p)
	if hrp and not st.back then st.back = hrp.CFrame.Rotation + hrp.Position / S end
	st.parked, st.lift = true, nil
	applyHold(p)
end

-- ------------------------------------------------------------------ lifts
local function liftOf(pos: Vector3) -- pos in metres
	for _, q in Map.LIFTS do
		local at = Map.liftAt(q)
		local d = (pos - at) * Vector3.new(1, 0, 1)
		if d.Magnitude <= (q.r or Map.LIFT_R) and math.abs(pos.Y - at.Y) < 4 then return q end
	end
	return nil
end
local function goToMatch(q, occ) -- the one place a lift turns into a match (later: teleport to a match server)
	local list = table.clone(occ)
	local first = list[1]
	local d = PlayerData.get(first)
	if not d then return end
	local cfg
	if q.kind == "bot" and #list == 1 then
		cfg = Modes.build(first, d, { kind = "bot", level = q.level, size = q.size })
	else
		local entries = {}
		for _, p in list do
			local pd = PlayerData.get(p)
			if pd then table.insert(entries, { p = p, d = pd }) end
		end
		cfg = Modes.party(entries, "teams", q.size)
	end
	if type(cfg) ~= "table" then
		for _, p in list do Net.Event:FireClient(p, "toast", { tostring(cfg), "#ff8070" }) end
		return
	end
	cfg.req = cfg.req or { kind = "bot", level = q.level, size = q.size }
	for _, p in list do
		local st = state[p]
		if st then
			st.parked, st.lift = true, nil
			local to, look = Map.offPad(q)
			st.back = CFrame.lookAt(to, look)
			applyHold(p)
		end
		Net.Event:FireClient(p, "liftGo", { id = q.id })
	end
	task.wait(1.2) -- the shuttle shoots into the sky first: that is the trip to the match
	local still = {}
	for _, p in list do if p.Parent then table.insert(still, p) end end
	if #still > 0 then M.launch(cfg, still) end
end

local function tick()
	-- who stands where
	local now = os.clock()
	local on = {} -- [Player] = lift id
	for p, st in state do
		local hrp, hum = root(p)
		if not hrp or not hum or hum.Health <= 0 or st.parked or M.inMatch(p) then continue end
		local pos = hrp.Position / S
		if pos.Y < Map.FALL_Y then -- fell off: back on the plaza
			p.Character:PivotTo(studs(Map.PLAZA_BACK))
			continue
		end
		local q = liftOf(pos)
		if q and st.ignore == q.id then q = nil end
		if not q and st.ignore then
			local g = Map.LIFT_BY[st.ignore]
			if (liftOf(pos) or {}).id ~= g.id then st.ignore = nil end
		end
		if q and q.live and st.view == "walk" then on[p] = q.id end
	end
	for _, q in Map.LIFTS do
		local L = lifts[q.id]
		for i = #L.occ, 1, -1 do -- stepped off, left, or went somewhere else
			local p = L.occ[i]
			if on[p] ~= q.id then
				table.remove(L.occ, i)
				if state[p] then state[p].lift = nil end
			end
		end
		local new = {}
		for p, id in on do if id == q.id and not table.find(L.occ, p) then table.insert(new, p) end end
		table.sort(new, function(a, b) return a.UserId < b.UserId end) -- two at once: a fixed order
		for _, p in new do
			if #L.occ < q.seats then
				table.insert(L.occ, p)
				state[p].lift = q.id
			elseif state[p].ignore ~= q.id then
				state[p].ignore = q.id
				Net.Event:FireClient(p, "toast", { "This lift is full", "#ff8070" })
			end
		end
		-- countdown: 15 s from the first player on; once full, at most 5 s more
		if #L.occ == 0 then L.t0 = nil
		elseif not L.t0 then L.t0 = now; L.ends = now + Map.LIFT_WAIT end
		if L.t0 and #L.occ >= q.seats then L.ends = math.min(L.ends, now + Map.LIFT_FULL_WAIT) end
		local left = if L.t0 then math.max(0, L.ends - now) else nil
		if left and left <= 0 then
			local occ = L.occ
			L.occ, L.t0 = {}, nil
			for _, p in occ do if state[p] then state[p].lift = nil end end
			task.spawn(goToMatch, q, occ)
			left = nil
		end
		local names = {}
		for _, p in L.occ do table.insert(names, { id = p.UserId, name = p.DisplayName }) end
		local msg = { id = q.id, names = names, left = if left then math.ceil(left) else nil, seats = q.seats }
		local key = q.id .. #names .. tostring(msg.left)
		for _, n in names do key ..= n.id end
		if key ~= L.sent then
			L.sent = key
			Net.Event:FireAllClients("lift", msg)
		end
	end
end
task.spawn(function()
	while true do
		task.wait(0.2)
		local ok, err = pcall(tick)
		if not ok then warn("[Lobby] lift tick:", err) end
	end
end)

-- a client that just joined asks for every lift once
function M.actions.lifts()
	local out = {}
	for _, q in Map.LIFTS do
		local L = lifts[q.id]
		local names = {}
		for _, p in L.occ do table.insert(names, { id = p.UserId, name = p.DisplayName }) end
		table.insert(out, { id = q.id, names = names, seats = q.seats })
	end
	return { lifts = out }
end
return M
