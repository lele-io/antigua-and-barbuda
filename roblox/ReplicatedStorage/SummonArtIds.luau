-- Summon cutscene shapes (docs/prompts/FIX_SUMMON_LOOK.md item 2), drawn by C:/RobloxProject/tools/vfx/summon_art.py and uploaded
-- 2026-12-19 (Studio upload_image). White on transparent with the dark ink edge baked in: ImageColor3 tints the white, the ink stays dark.
-- ring_s / ring_m / ring_l = the same ring with a thick / mid / thin band (the code picks the one that draws ~16 px at 1080p).
return {
	ring_s = "rbxassetid://81713092932546", -- band 56 / 512
	ring_m = "rbxassetid://83780219795166", -- band 30 / 512
	ring_l = "rbxassetid://115645310927620", -- band 16 / 512
	swirl = "rbxassetid://93917678208386", -- three tapered crescent strokes (behind the dice)
	star = "rbxassetid://138092214006067", -- 16-spike starburst
	rays = "rbxassetid://131028870201714", -- soft light wedges (no ink)
	vignette = "rbxassetid://111402006472239", -- black edges, clear centre
	orbswirl = "rbxassetid://93656540482395", -- the spiral inside the orb
	glow = "rbxassetid://120590732378088", -- soft round glow
}
