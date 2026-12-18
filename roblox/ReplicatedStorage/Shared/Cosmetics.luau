--!strict
-- Shuttle trails and name titles from the Rally Pass (src/cosmetics.js, src/jojo/data.js). Ids are save keys: never rename.
export type Cos = { name: string, color: string, text: string? }
local M = {}
M.TRAILS = {
	nightcity = { name = "Night City Neon", color = "#fcee0a", text = "Your shots leave a yellow neon streak." },
	monowire = { name = "Monowire Arc", color = "#ffa11f", text = "Your shots leave an orange-gold wire glow." },
	sandy = { name = "Sandevistan Ghost", color = "#3dff8a", text = "Your shots leave a green afterimage trail." },
	braindance = { name = "Braindance", color = "#ff2d6e", text = "Your shots leave a hot pink recording trail." },
	trauma = { name = "Trauma Team", color = "#7fd8ff", text = "Your shots leave a clinical blue-white streak. Platinum coverage." },
	psycho = { name = "Cyberpsycho", color = "#ff1f3d", text = "Your shots leave a red glitching streak." },
	moon = { name = "To the Moon", color = "#e8ecff", text = "Your shots leave a pale moonlight trail." },
	jj_emerald = { name = "Emerald Splash", color = "#3dff8a" }, jj_hamon = { name = "Hamon Ripple", color = "#ffd23d" }, jj_ladybug = { name = "Ladybug", color = "#ff3d5a" },
	jj_kq = { name = "Killer Queen Spark", color = "#ff8ad8" }, jj_diamond = { name = "Crazy Diamond", color = "#ff9de6" }, jj_gogo = { name = "ゴゴゴ", color = "#9a5cff" },
} :: { [string]: Cos }
M.TITLES = {
	edgerunner = { name = "Edgerunner", color = "#fcee0a" }, netrunner = { name = "Netrunner", color = "#00f0ff" }, legend = { name = "Night City Legend", color = "#ff2d6e" },
	choom = { name = "Preem Choom", color = "#3dff8a" }, psycho = { name = "Cyberpsycho", color = "#ff1f3d" }, gonk = { name = "Gonk Survivor", color = "#ffb35a" }, moon = { name = "See You on the Moon", color = "#e8ecff" },
	jj_yare = { name = "Yare Yare Daze", color = "#7a5cff" }, jj_ora = { name = "ORA ORA ORA", color = "#5a8aff" }, jj_muda = { name = "MUDA MUDA MUDA", color = "#ffd23d" }, jj_nigerun = { name = "Nigerundayo!", color = "#ff9a3d" },
	jj_arrive = { name = "Arrivederci", color = "#5aa8ff" }, jj_nextline = { name = "Your next line is…", color = "#3dff8a" }, jj_dream = { name = "I have a dream", color = "#ffd23d" }, jj_gogo = { name = "ゴゴゴゴ", color = "#c77dff" },
} :: { [string]: Cos }
return M
