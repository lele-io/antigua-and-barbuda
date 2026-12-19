--!nonstrict
-- The player's own avatar doing a badminton jump smash in the summon cutscene (docs/prompts/FIX_PHASE_A.md, Smash Summon step 3).
-- A copy of the character is made, every part anchored, and each frame the parts are placed by forward kinematics from our own
-- keyframes (POSES below). No Animation asset and no physics, so nothing has to be uploaded and it plays the same on every client.
-- Works on R15 (AnimationConstraint or Motor6D joints) and R6 (Motor6D, the R15 pose is folded onto its six joints).
-- Pose rotations are in the PARENT part's axes (x = the avatar's right, y = up, -z = forward), degrees, applied X then Y then Z.
local M = {}
local V = Vector3.new
local rad = math.rad

-- Key poses of a real jump smash (refs: docs/refs/jump_smash; movement only). t = seconds at full speed.
-- root = { up (studs), yaw (deg, + turns the chest left) }. Joints not listed are at rest.
M.POSES = {
	-- ready / load: racket already cocked up behind the head, the free arm points up at the birdie (refs: the prep frames)
	{ t = 0.00, name = "ready", root = { 0, -70 }, j = {
		Waist = { 0, 0, 0 }, Neck = { 18, 0, 0 },
		RightShoulder = { 95, 0, 75 }, RightElbow = { 105, 0, 0 }, RightWrist = { 10, 0, 0 },
		LeftShoulder = { 150, 0, -10 }, LeftElbow = { 5, 0, 0 },
		LeftHip = { 14, 0, -4 }, LeftKnee = { -22, 0, 0 }, LeftAnkle = { 6, 0, 0 },
		RightHip = { 14, 0, 4 }, RightKnee = { -22, 0, 0 }, RightAnkle = { 6, 0, 0 },
	} },
	{ t = 0.25, name = "load", root = { -0.8, -70 }, j = {
		Waist = { -14, 0, 0 }, Neck = { 22, 0, 0 },
		RightShoulder = { 90, 0, 80 }, RightElbow = { 115, 0, 0 }, RightWrist = { 15, 0, 0 },
		LeftShoulder = { 140, 0, -12 }, LeftElbow = { 10, 0, 0 },
		LeftHip = { 58, 0, -6 }, LeftKnee = { -95, 0, 0 }, LeftAnkle = { 32, 0, 0 },
		RightHip = { 58, 0, 6 }, RightKnee = { -95, 0, 0 }, RightAnkle = { 32, 0, 0 },
	} },
	{ t = 0.45, name = "takeoff", root = { 0.4, -62 }, j = {
		Waist = { 6, 0, 0 }, Neck = { 24, 0, 0 },
		RightShoulder = { 115, 0, 40 }, RightElbow = { 100, 0, 0 },
		LeftShoulder = { 165, 0, -6 }, LeftElbow = { 8, 0, 0 },
		LeftHip = { 6, 0, 0 }, LeftKnee = { -12, 0, 0 }, LeftAnkle = { -25, 0, 0 },
		RightHip = { 6, 0, 0 }, RightKnee = { -12, 0, 0 }, RightAnkle = { -25, 0, 0 },
	} },
	{ t = 0.62, name = "tuck", root = { 3.0, -55 }, j = {
		Waist = { 18, 0, 0 }, Neck = { 22, 0, 0 },
		RightShoulder = { 150, 0, 35 }, RightElbow = { 125, 0, 0 },
		LeftShoulder = { 160, 0, -15 }, LeftElbow = { 8, 0, 0 },
		LeftHip = { 50, 0, -4 }, LeftKnee = { -70, 0, 0 }, LeftAnkle = { -10, 0, 0 },
		RightHip = { -10, 0, 4 }, RightKnee = { -95, 0, 0 }, RightAnkle = { -10, 0, 0 },
	} },
	-- the bow: heels kick up behind, back arched, racket dropped behind the back. Held longest in the slow motion.
	{ t = 0.80, name = "bow", root = { 4.2, -45 }, j = {
		Waist = { 32, 0, 0 }, Neck = { 22, 0, 0 },
		RightShoulder = { 150, 0, 55 }, RightElbow = { 150, 0, 0 }, RightWrist = { 35, 0, 0 },
		LeftShoulder = { 130, 0, -25 }, LeftElbow = { 10, 0, 0 },
		LeftHip = { 25, 0, -4 }, LeftKnee = { -60, 0, 0 }, LeftAnkle = { -20, 0, 0 },
		RightHip = { -25, 0, 4 }, RightKnee = { -125, 0, 0 }, RightAnkle = { -20, 0, 0 },
	} },
	-- the bow held (slow motion lingers here), then the drop: the elbow leads up, the racket still trails behind (the whip)
	{ t = 0.86, name = "bowhold", root = { 4.3, -40 }, j = {
		Waist = { 30, 0, 0 }, Neck = { 22, 0, 0 },
		RightShoulder = { 152, 0, 50 }, RightElbow = { 148, 0, 0 }, RightWrist = { 40, 0, 0 },
		LeftShoulder = { 128, 0, -25 }, LeftElbow = { 10, 0, 0 },
		LeftHip = { 25, 0, -4 }, LeftKnee = { -60, 0, 0 }, LeftAnkle = { -20, 0, 0 },
		RightHip = { -25, 0, 4 }, RightKnee = { -125, 0, 0 }, RightAnkle = { -20, 0, 0 },
	} },
	{ t = 0.89, name = "drop", root = { 4.35, -25 }, j = {
		Waist = { 12, 0, 0 }, Neck = { 18, 0, 0 },
		RightShoulder = { 165, 0, 30 }, RightElbow = { 125, 0, 0 }, RightWrist = { 55, 0, 0 },
		LeftShoulder = { 100, 0, -30 }, LeftElbow = { 40, 0, 0 },
		LeftHip = { 25, 0, -4 }, LeftKnee = { -55, 0, 0 }, LeftAnkle = { -15, 0, 0 },
		RightHip = { -10, 0, 4 }, RightKnee = { -100, 0, 0 }, RightAnkle = { -15, 0, 0 },
	} },
	-- contact: the bow snaps forward, arm straight overhead in front of the head, wrist snapped
	{ t = 0.95, name = "hit", root = { 4.4, -5 }, j = {
		Waist = { -24, 0, 0 }, Neck = { 12, 0, 0 },
		RightShoulder = { 160, 0, 12 }, RightElbow = { 4, 0, 0 }, RightWrist = { -35, 0, 0 },
		LeftShoulder = { 70, 0, -35 }, LeftElbow = { 70, 0, 0 },
		LeftHip = { 22, 0, -4 }, LeftKnee = { -55, 0, 0 }, LeftAnkle = { -10, 0, 0 },
		RightHip = { 30, 0, 4 }, RightKnee = { -45, 0, 0 }, RightAnkle = { -10, 0, 0 },
	} },
	-- follow-through: racket whips down across the body to the other hip, legs scissor (racket leg forward)
	{ t = 1.12, name = "follow", root = { 3.4, 25 }, j = {
		Waist = { -28, 0, 0 }, Neck = { 0, 0, 0 },
		RightShoulder = { 55, 0, -38 }, RightElbow = { 35, 0, 0 }, RightWrist = { -20, 0, 0 },
		LeftShoulder = { 20, 0, -30 }, LeftElbow = { 60, 0, 0 },
		LeftHip = { -32, 0, -4 }, LeftKnee = { -62, 0, 0 }, LeftAnkle = { -5, 0, 0 },
		RightHip = { 52, 0, 4 }, RightKnee = { -28, 0, 0 }, RightAnkle = { 5, 0, 0 },
	} },
	-- land on the racket leg, knees bent
	{ t = 1.45, name = "land", root = { -0.5, 20 }, j = {
		Waist = { -16, 0, 0 }, Neck = { 6, 0, 0 },
		RightShoulder = { 30, 0, -20 }, RightElbow = { 30, 0, 0 },
		LeftShoulder = { 18, 0, -22 }, LeftElbow = { 40, 0, 0 },
		LeftHip = { -12, 0, -4 }, LeftKnee = { -70, 0, 0 }, LeftAnkle = { 20, 0, 0 },
		RightHip = { 45, 0, 4 }, RightKnee = { -62, 0, 0 }, RightAnkle = { 22, 0, 0 },
	} },
}
M.HIT_T = 0.95
M.GRIP_IN = 0.15 -- how far into the fist the grip sits (share of the hand height)
M.FACE_TURN = 0 -- turns the racket face about the handle (degrees)
M.END_T = 1.45

-- R6 has six joints: fold the R15 pose onto them
local R6 = {
	["Neck"] = { "Neck" }, ["RootJoint"] = { "Waist" },
	["Right Shoulder"] = { "RightShoulder" }, ["Left Shoulder"] = { "LeftShoulder" },
	["Right Hip"] = { "RightHip" }, ["Left Hip"] = { "LeftHip" },
}

local function smooth(a) return a * a * (3 - 2 * a) end
-- pose at time t: root { up, yaw }, joints { name = {x, y, z} }
function M.sample(t: number)
	local P = M.POSES
	if t <= P[1].t then return P[1].root, P[1].j end
	if t >= P[#P].t then return P[#P].root, P[#P].j end
	local i = 1
	while P[i + 1].t < t do i += 1 end
	local a, b = P[i], P[i + 1]
	local k = smooth((t - a.t) / (b.t - a.t))
	local j = {}
	local names = {}
	for n in a.j do names[n] = true end
	for n in b.j do names[n] = true end
	for n in names do
		local x, y = a.j[n] or { 0, 0, 0 }, b.j[n] or { 0, 0, 0 }
		j[n] = { x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k, x[3] + (y[3] - x[3]) * k }
	end
	-- the jump arc: plain cosine easing between root keys reads as a hop, so height uses its own smooth curve
	local up = a.root[1] + (b.root[1] - a.root[1]) * k
	local yaw = a.root[2] + (b.root[2] - a.root[2]) * k
	return { up, yaw }, j
end

-- ------------------------------------------------------------------ the puppet
-- new(character, parent): a posable copy. Returns nil if the character has no HumanoidRootPart.
function M.new(char: Model, parent: Instance)
	local was = char.Archivable
	char.Archivable = true
	local m = char:Clone()
	char.Archivable = was
	if not m then return nil end
	local root = m:FindFirstChild("HumanoidRootPart")
	if not root then m:Destroy(); return nil end
	m.Name = "SmashPuppet"
	for _, o in m:GetDescendants() do
		if o:IsA("Script") or o:IsA("LocalScript") or o:IsA("BillboardGui") or o:IsA("Sound") or o:IsA("ForceField") then o:Destroy() end
	end
	local hum = m:FindFirstChildOfClass("Humanoid")
	if hum then
		hum.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
		hum.EvaluateStateMachine = false
		hum.PlatformStand = true
	end
	local rest = {} -- part -> CFrame at clone time
	for _, p in m:GetDescendants() do if p:IsA("BasePart") then rest[p] = p.CFrame end end
	-- joints, parent -> child
	local joints = {}
	local isR6 = hum and hum.RigType == Enum.HumanoidRigType.R6
	for _, j in m:GetDescendants() do
		if j:IsA("AnimationConstraint") and j.Attachment0 and j.Attachment1 then
			local p0, p1 = j.Attachment0.Parent, j.Attachment1.Parent
			if p0:IsA("BasePart") and p1:IsA("BasePart") then
				table.insert(joints, { name = j.Name, p0 = p0, p1 = p1, a0 = j.Attachment0.CFrame, a1 = j.Attachment1.CFrame })
			end
		elseif j:IsA("Motor6D") and j.Part0 and j.Part1 and j.Part1.Parent == m then
			table.insert(joints, { name = j.Name, p0 = j.Part0, p1 = j.Part1, a0 = j.C0, a1 = j.C1 })
		end
	end
	-- order from the root outward
	local order, placed = {}, { [root] = true }
	local guard = 0
	while #order < #joints and guard < 50 do
		guard += 1
		for _, j in joints do
			if not j.done and placed[j.p0] then j.done = true; placed[j.p1] = true; table.insert(order, j) end
		end
	end
	-- everything else (accessories, the racket, clothing parts) rides on the body part it is welded to, or the nearest one
	local body = {}
	for p in placed do body[p] = true end
	local riders = {}
	local weldTo = {}
	for _, w in m:GetDescendants() do
		local a, b
		if w:IsA("WeldConstraint") or w:IsA("Weld") or w:IsA("ManualWeld") then a, b = w.Part0, w.Part1
		elseif w:IsA("RigidConstraint") and w.Attachment0 and w.Attachment1 then a, b = w.Attachment0.Parent, w.Attachment1.Parent end
		if a and b and a:IsA("BasePart") and b:IsA("BasePart") then
			if body[a] and not body[b] then weldTo[b] = a elseif body[b] and not body[a] then weldTo[a] = b end
		end
	end
	for p in rest do
		if not body[p] then
			local host = weldTo[p]
			if not host then
				local best = math.huge
				for q in body do
					local d = (q.Position - p.Position).Magnitude
					if d < best then best, host = d, q end
				end
			end
			if host then table.insert(riders, { part = p, host = host, off = rest[host]:ToObjectSpace(rest[p]) }) end
		end
	end
	-- the racket: re-seated in the right hand so it continues the forearm past the fingers (the lobby weld holds it for
	-- standing around, which put its head back along the forearm in the overhead poses: no contact with the birdie)
	local rk, hand = m:FindFirstChild("RR_Racket"), m:FindFirstChild("RightHand")
	if rk and hand and rest[hand] then
		local grip, sum, n, rims = nil, Vector3.zero, 0, {}
		for _, q in rk:GetDescendants() do
			if q:IsA("BasePart") then
				if q.Name == "Grip" then grip = q
				elseif q.Name == "Rim" then sum += rest[q].Position; n += 1; table.insert(rims, rest[q].Position) end
			end
		end
		if grip and n >= 3 then
			local g0, c = rest[grip].Position, sum / n
			local axis = (c - g0).Unit
			-- face normal: the rim's widest spread across the axis gives the in-plane direction
			local far, fd = rims[1], -1
			for _, r in rims do
				local v = (r - c) - axis * (r - c):Dot(axis)
				if v.Magnitude > fd then far, fd = r, v.Magnitude end
			end
			local across = ((far - c) - axis * (far - c):Dot(axis)).Unit
			local normal = across:Cross(axis).Unit
			local R = CFrame.fromMatrix(g0, axis:Cross(normal), axis, normal)
			local D = CFrame.fromMatrix(V(0, -hand.Size.Y * M.GRIP_IN, 0), V(-1, 0, 0), V(0, -1, 0), V(0, 0, 1)) * CFrame.Angles(0, rad(M.FACE_TURN), 0)
			for _, q in riders do
				if q.part:IsDescendantOf(rk) then q.host = hand; q.off = D * R:Inverse() * rest[q.part] end
			end
		end
	end
	for _, o in m:GetDescendants() do
		if o:IsA("JointInstance") or o:IsA("WeldConstraint") or o:IsA("Constraint") then o:Destroy() end
	end
	for p in rest do p.Anchored = true; p.CanCollide = false; p.CanQuery = false; p.CanTouch = false end
	m.PrimaryPart = root
	m.Parent = parent

	local P = { model = m, root = root, isR6 = isR6, rootRest = rest[root] }
	-- floor offset: how far the root sits above the feet at rest
	local lowest = math.huge
	for p in body do lowest = math.min(lowest, rest[p].Position.Y - p.Size.Y / 2) end
	P.hipUp = rest[root].Position.Y - lowest
	local list, cfs = {}, {}
	-- pose(base, t): base = CFrame of the avatar's feet spot, facing its LookVector. extra = optional { joint = {x,y,z} } added on top.
	function P.pose(base: CFrame, t: number, extra)
		local r, j = M.sample(t)
		local cf = { [root] = base * CFrame.new(0, P.hipUp + r[1], 0) * CFrame.Angles(0, rad(r[2]), 0) }
		for _, q in order do
			local e
			if isR6 then
				local src = R6[q.name]
				e = src and j[src[1]]
			else
				e = j[q.name]
			end
			local add = extra and extra[q.name]
			local T = CFrame.identity
			if e or add then
				local x, y, z = (e and e[1] or 0) + (add and add[1] or 0), (e and e[2] or 0) + (add and add[2] or 0), (e and e[3] or 0) + (add and add[3] or 0)
				local Rp = CFrame.Angles(rad(x), 0, 0) * CFrame.Angles(0, rad(y), 0) * CFrame.Angles(0, 0, rad(z))
				local a0r = q.a0.Rotation
				T = a0r:Inverse() * Rp * a0r
			end
			local c0 = cf[q.p0]
			if c0 then cf[q.p1] = c0 * q.a0 * T * q.a1:Inverse() end
		end
		table.clear(list); table.clear(cfs)
		for p, c in cf do table.insert(list, p); table.insert(cfs, c) end
		for _, q in riders do
			local h = cf[q.host]
			if h then table.insert(list, q.part); table.insert(cfs, h * q.off) end
		end
		workspace:BulkMoveTo(list, cfs, Enum.BulkMoveMode.FireCFrameChanged)
		P.cf = cf
	end
	function P.part(name: string): BasePart? return m:FindFirstChild(name) end
	function P.destroy() m:Destroy() end
	return P
end

return M
