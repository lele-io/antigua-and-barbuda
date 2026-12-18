--!strict
-- Remotes and packed messages. Inputs and snapshots go over unreliable remotes, everything else is reliable.
local RS = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local C = require(script.Parent.Config)
local PlayerSim = require(script.Parent.PlayerSim)
local M = {}

local function remote(class: string, name: string): any
	if RunService:IsServer() then
		local folder = RS:FindFirstChild("Remotes") or Instance.new("Folder")
		folder.Name = "Remotes"; folder.Parent = RS
		local r = Instance.new(class :: any)
		r.Name = name; r.Parent = folder
		return r
	end
	return RS:WaitForChild("Remotes"):WaitForChild(name)
end
M.Input = remote("UnreliableRemoteEvent", "Input") :: UnreliableRemoteEvent
M.Snapshot = remote("UnreliableRemoteEvent", "Snapshot") :: UnreliableRemoteEvent
M.Ghost = remote("UnreliableRemoteEvent", "Ghost") :: UnreliableRemoteEvent -- where spectators fly
M.Event = remote("RemoteEvent", "Event") :: RemoteEvent
M.Action = remote("RemoteFunction", "Action") :: RemoteFunction

-- input: 14 bytes each, newest last
export type Frame = { seq: number, mx: number, mz: number, jump: boolean, dash: boolean, swing: boolean, tap: boolean, rel: boolean, skill: boolean, awaken: boolean, rush: boolean, duo: boolean, power1: boolean, power2: boolean, throne: boolean,
	ax: number, az: number, fx: number, fz: number, hitId: number, ft: number }
local FLAGS = { "jump", "dash", "swing", "tap", "rel", "skill", "awaken", "rush", "duo", "power1", "power2", "throne" }
local SIZE = 14
function M.packInputs(list: { Frame }): buffer
	local b = buffer.create(5 + #list * SIZE)
	buffer.writeu32(b, 0, list[#list].seq)
	buffer.writeu8(b, 4, #list)
	for n, f in list do
		local o, bits = 5 + (n - 1) * SIZE, 0
		for i, k in FLAGS do if (f :: any)[k] then bits += 2 ^ (i - 1) end end
		buffer.writei8(b, o, math.round(math.clamp(f.mx, -1, 1) * 127)); buffer.writei8(b, o + 1, math.round(math.clamp(f.mz, -1, 1) * 127))
		buffer.writeu16(b, o + 2, bits)
		buffer.writei16(b, o + 4, math.round(f.ax * 100)); buffer.writei16(b, o + 6, math.round(f.az * 100))
		buffer.writei8(b, o + 8, math.round(f.fx * 127)); buffer.writei8(b, o + 9, math.round(f.fz * 127))
		buffer.writeu16(b, o + 10, f.hitId % 65536); buffer.writeu16(b, o + 12, math.min(65535, f.ft))
	end
	return b
end
-- Returns nil for anything malformed. Integers cannot carry NaN, so every field is a finite number in range.
function M.unpackInputs(b: any): { Frame }?
	if typeof(b) ~= "buffer" or buffer.len(b) < 5 + SIZE then return nil end
	local last, n = buffer.readu32(b, 0), buffer.readu8(b, 4)
	if n > C.INPUT_HISTORY or buffer.len(b) ~= 5 + n * SIZE then return nil end
	local out = {}
	for i = 1, n do
		local o = 5 + (i - 1) * SIZE
		local f: any = { seq = last - n + i, mx = buffer.readi8(b, o) / 127, mz = buffer.readi8(b, o + 1) / 127, ax = buffer.readi16(b, o + 4) / 100, az = buffer.readi16(b, o + 6) / 100,
			fx = buffer.readi8(b, o + 8) / 127, fz = buffer.readi8(b, o + 9) / 127, hitId = buffer.readu16(b, o + 10), ft = buffer.readu16(b, o + 12) }
		local bits = buffer.readu16(b, o + 2)
		for k, name in FLAGS do f[name] = bit32.btest(bits, 2 ^ (k - 1)) end
		out[i] = f
	end
	return out
end
-- What the server will read back: the client predicts with the same rounding
function M.quantize(f: Frame)
	f.mx, f.mz = math.round(math.clamp(f.mx, -1, 1) * 127) / 127, math.round(math.clamp(f.mz, -1, 1) * 127) / 127
	f.fx, f.fz = math.round(f.fx * 127) / 127, math.round(f.fz * 127) / 127
	f.ax, f.az = math.round(f.ax * 100) / 100, math.round(f.az * 100) / 100
end

local OWN = { "x", "y", "z", "vx", "vy", "vz", "dx", "dz", "dashT", "dashCd", "fx", "fz", "swT", "charge", "power", "tapBuf" }
local BOOLS = { "airDash", "ground", "hit", "tapOnly", "locked" }
local ACTOR = 14
local function i16(v: number): number return math.round(math.clamp(v, -327, 327) * 100) end
export type Pose = { x: number, y: number, z: number, vx: number, vz: number, fx: number, fz: number, sw: number, charge: number }
function M.packSnapshot(tick: number, sims: { PlayerSim.Sim }): buffer -- shared part, then 4 + 64 + 2 + 16 bytes of the receiver's own state
	local b = buffer.create(5 + #sims * ACTOR + 86)
	buffer.writeu32(b, 0, tick); buffer.writeu8(b, 4, #sims)
	for i, s in sims do
		local o = 5 + (i - 1) * ACTOR
		buffer.writei16(b, o, i16(s.x)); buffer.writei16(b, o + 2, i16(s.y)); buffer.writei16(b, o + 4, i16(s.z))
		buffer.writei16(b, o + 6, i16(s.vx + s.dx)); buffer.writei16(b, o + 8, i16(s.vz + s.dz))
		buffer.writei8(b, o + 10, math.round(s.fx * 127)); buffer.writei8(b, o + 11, math.round(s.fz * 127))
		buffer.writeu8(b, o + 12, s.sw); buffer.writeu8(b, o + 13, math.round((if s.sw == 1 then s.charge else s.power) * 255))
	end
	return b
end
function M.packOwn(b: buffer, ack: number, s: PlayerSim.Sim, skillCd: number, awk: number, rushCd: number, duoCd: number)
	local o = buffer.len(b) - 86
	buffer.writeu32(b, o, ack); o += 4
	for _, k in OWN do buffer.writef32(b, o, (s :: any)[k]); o += 4 end
	local bits = 0
	for i, k in BOOLS do if (s :: any)[k] then bits += 2 ^ (i - 1) end end
	buffer.writeu8(b, o, bits); buffer.writeu8(b, o + 1, s.sw)
	buffer.writef32(b, o + 2, skillCd); buffer.writef32(b, o + 6, awk); buffer.writef32(b, o + 10, rushCd); buffer.writef32(b, o + 14, duoCd)
end
function M.unpackSnapshot(b: buffer): (number, { Pose }, number, any, { number })
	local tick, n = buffer.readu32(b, 0), buffer.readu8(b, 4)
	local poses = {}
	for i = 1, n do
		local o = 5 + (i - 1) * ACTOR
		poses[i] = { x = buffer.readi16(b, o) / 100, y = buffer.readi16(b, o + 2) / 100, z = buffer.readi16(b, o + 4) / 100, vx = buffer.readi16(b, o + 6) / 100, vz = buffer.readi16(b, o + 8) / 100,
			fx = buffer.readi8(b, o + 10) / 127, fz = buffer.readi8(b, o + 11) / 127, sw = buffer.readu8(b, o + 12), charge = buffer.readu8(b, o + 13) / 255 }
	end
	local o = buffer.len(b) - 86
	local ack = buffer.readu32(b, o); o += 4
	local s: any = {}
	for _, k in OWN do s[k] = buffer.readf32(b, o); o += 4 end
	local bits = buffer.readu8(b, o)
	for i, k in BOOLS do s[k] = bit32.btest(bits, 2 ^ (i - 1)) end
	s.sw = buffer.readu8(b, o + 1)
	return tick, poses, ack, s, { buffer.readf32(b, o + 2), buffer.readf32(b, o + 6), buffer.readf32(b, o + 10), buffer.readf32(b, o + 14) }
end
return M
