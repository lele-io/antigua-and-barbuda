--!strict
-- Generated from the web game's source. Edit the web data and regenerate, or edit here by hand.
return {
	checkin = { { yen = 300 }, { spins = 1 }, { yen = 500 }, { scrolls = 1 }, { dspins = 2 }, { yen = 800 }, { lucky = 1 } },
	trials = {
		{ id = "t1", name = "Opening Statement", text = "1v1 against a Normal bot, first to 7. A warm-up.", cfg = { size = 1, level = 0.3, points = 7 } },
		{
			id = "t2",
			name = "Smash Gauntlet",
			text = "1v1 against an Expert bot, first to 7. It smashes almost everything.",
			cfg = { size = 1, level = 0.85, points = 7 },
		},
		{
			id = "t3",
			name = "Outnumbered",
			text = "You alone against two Expert bots (+5% stats), first to 7.",
			cfg = { size = 2, level = 0.85, points = 7, solo = true, k = 1.05 },
		},
		{
			id = "t4",
			name = "Iron Curtain",
			text = "Ironclad with a Nightmare brain (+10% stats), first to 9. Every shot is a smash.",
			cfg = { size = 1, boss = "ironclad", level = 1, points = 9, k = 1.1 },
		},
		{
			id = "t5",
			name = "Sticky Situation",
			text = "Jester Rook with a Nightmare brain (+15% stats), first to 9. Watch the gum.",
			cfg = { size = 1, boss = "hisoka", level = 1, points = 9, k = 1.15 },
		},
		{
			id = "t6",
			name = "Trial by Verdict",
			text = "The Magistrate with a Nightmare brain (+20% stats), first to 11. Use your technique before he locks it.",
			cfg = { size = 1, boss = "higuruma", level = 1, points = 11, k = 1.2 },
		},
		{
			id = "t7",
			name = "Nightmare Sprint",
			text = "1v1 against a Nightmare bot (+25% stats), first to 11.",
			cfg = { size = 1, level = 1, points = 11, k = 1.25 },
		},
		{
			id = "t8",
			name = "Crown of Blades",
			text = "Razakh with a Nightmare brain (+35% stats), first to 11. Good luck.",
			cfg = { size = 1, boss = "sukuna", level = 1, points = 11, k = 1.35 },
		},
	},
	shop = {
		{ id = "yen", r = { yen = 500 }, cost = 20, stock = 5 },
		{ id = "spin", r = { spins = 1 }, cost = 30, stock = 5 },
		{ id = "dspin", r = { dspins = 1 }, cost = 25, stock = 3 },
		{ id = "scroll", r = { scrolls = 1 }, cost = 60, stock = 2 },
		{ id = "lucky", r = { lucky = 1 }, cost = 100, stock = 1 },
	},
	milestones = { { 4, { yen = 800 } }, { 10, { scrolls = 2 } }, { 16, { lucky = 2 } }, { 24, { lucky = 3, scrolls = 3 } } },
}
