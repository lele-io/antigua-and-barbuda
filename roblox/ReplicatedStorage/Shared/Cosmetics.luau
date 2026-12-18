--!strict
-- Shuttle trails and name titles from the Rally Pass (src/cosmetics.js, src/jojo/data.js). Ids are save keys: never rename.
export type Cos = { name: string, color: string, text: string? }
local M = {}
M.TRAILS = {
	nightcity = { name = "Neon City", color = "#fcee0a", text = "Your shots leave a yellow neon streak." },
	monowire = { name = "Live Wire Arc", color = "#ffa11f", text = "Your shots leave an orange-gold wire glow." },
	sandy = { name = "Overclock Ghost", color = "#3dff8a", text = "Your shots leave a green afterimage trail." },
	braindance = { name = "Hot Pink Replay", color = "#ff2d6e", text = "Your shots leave a hot pink recording trail." },
	trauma = { name = "First Aid", color = "#7fd8ff", text = "Your shots leave a clinical blue-white streak. Platinum coverage." },
	psycho = { name = "Meltdown", color = "#ff1f3d", text = "Your shots leave a red glitching streak." },
	moon = { name = "To the Moon", color = "#e8ecff", text = "Your shots leave a pale moonlight trail." },
	jj_emerald = { name = "Emerald Shards", color = "#3dff8a" }, jj_hamon = { name = "Sunlight Ripple", color = "#ffd23d" }, jj_ladybug = { name = "Ladybug", color = "#ff3d5a" },
	jj_kq = { name = "Short Fuse Spark", color = "#ff8ad8" }, jj_diamond = { name = "Rose Diamond", color = "#ff9de6" }, jj_gogo = { name = "Rumble", color = "#9a5cff" },
} :: { [string]: Cos }
M.TITLES = {
	edgerunner = { name = "Neon Runner", color = "#fcee0a" }, netrunner = { name = "Code Runner", color = "#00f0ff" }, legend = { name = "Neon Legend", color = "#ff2d6e" },
	choom = { name = "Top Tier", color = "#3dff8a" }, psycho = { name = "Meltdown", color = "#ff1f3d" }, gonk = { name = "Lucky Survivor", color = "#ffb35a" }, moon = { name = "Moonwalker", color = "#e8ecff" },
	jj_yare = { name = "Good Grief", color = "#7a5cff" }, jj_ora = { name = "Hundred Hands", color = "#5a8aff" }, jj_muda = { name = "Tick Tock", color = "#ffd23d" }, jj_nigerun = { name = "Run Away!", color = "#ff9a3d" },
	jj_arrive = { name = "See Ya", color = "#5aa8ff" }, jj_nextline = { name = "Called It", color = "#3dff8a" }, jj_dream = { name = "Big Dreamer", color = "#ffd23d" }, jj_gogo = { name = "Menacing Aura", color = "#c77dff" },
} :: { [string]: Cos }
return M
