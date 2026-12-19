--!strict
-- Keyboard keys a player can change (src/keybinds.js). Saved by name in settings.keys; the server checks every change.
local M = {}
M.LIST = { -- { action, text, default key, group }: two groups of racket powers may share a key, because only one racket is in your hand
	{ "up", "Move forward", "W" }, { "down", "Move back", "S" }, { "left", "Move left", "A" }, { "right", "Move right", "D" },
	{ "swing", "Swing (hold for power)", "MouseLeftButton" }, { "jump", "Jump", "Space" }, { "dash", "Dash", "LeftShift" }, { "skill", "Use technique", "Q" }, { "awaken", "Awakening (when the bar is full)", "G" },
	{ "rush", "Phantom: Flurry", "Z" }, { "duo", "Phantom: call your partner", "X" }, { "power1", "Gravity Slingshot / Thorned Kiss", "E" }, { "power2", "Time Dilation Field / Full Bloom", "F" }, { "throne", "Schwarzschild Throne", "H" },
	{ "pause", "Menu", "P" }, { "view", "Lobby: menu view / walk around", "Tab", "lobby" }, { "ghostUp", "Ghost camera: up", "Space", "ghost" }, { "ghostDown", "Ghost camera: down", "LeftShift", "ghost" }, { "ghostFast", "Ghost camera: fast", "F", "ghost" },
}
M.DEFAULT = {} :: { [string]: string }
local GROUP = {} :: { [string]: string }
for _, q in M.LIST do M.DEFAULT[q[1]] = q[3]; GROUP[q[1]] = q[4] or "" end
local OK = { Space = true, LeftShift = true, RightShift = true, Tab = true, CapsLock = true, Return = true, Backquote = true, MouseLeftButton = true, MouseRightButton = true, MouseMiddleButton = true,
	Up = true, Down = true, Left = true, Right = true, Comma = true, Period = true, Semicolon = true, Quote = true, LeftBracket = true, RightBracket = true, BackSlash = true, Minus = true, Equals = true, RightAlt = true,
	Zero = true, One = true, Two = true, Three = true, Four = true, Five = true, Six = true, Seven = true, Eight = true, Nine = true } :: { [string]: boolean }
for i = 65, 90 do OK[string.char(i)] = true end -- A to Z. Ctrl, the Windows key, Escape and the chat key stay free
function M.ok(key: any): boolean return type(key) == "string" and OK[key] == true end
function M.of(saved: { [string]: string }?, action: string): string return (saved and saved[action]) or M.DEFAULT[action] end
-- Binds `action` to `key`; whatever used that key in the same group takes the old one, so nothing is left without a key
function M.set(saved: { [string]: string }, action: string, key: string)
	local old = M.of(saved, action)
	for a, g in GROUP do if a ~= action and g == GROUP[action] and M.of(saved, a) == key then saved[a] = old end end
	saved[action] = key
end
return M
