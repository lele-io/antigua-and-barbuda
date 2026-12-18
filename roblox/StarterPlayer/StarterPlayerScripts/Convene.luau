--!strict
-- Special summon cutscenes for Event Horizon and Cupidium (web src/convene*.js). Not built yet.
-- Placeholder: shows a short card so the summon flow can still be tested.
local Players = game:GetService("Players")
local Convene = {}

function Convene.play(id: string): ()
	local gui = Instance.new("ScreenGui")
	gui.Name = "ConvenePlaceholder"
	gui.IgnoreGuiInset = true
	gui.DisplayOrder = 50
	local t = Instance.new("TextLabel")
	t.Size = UDim2.fromScale(1, 1)
	t.BackgroundColor3 = Color3.fromRGB(34, 28, 78)
	t.BackgroundTransparency = 0.2
	t.TextColor3 = Color3.fromRGB(255, 243, 214)
	t.TextScaled = true
	t.Font = Enum.Font.GothamBold
	t.Text = id .. " cutscene: not built yet"
	local c = Instance.new("UITextSizeConstraint")
	c.MaxTextSize = 48
	c.Parent = t
	t.Parent = gui
	gui.Parent = Players.LocalPlayer:WaitForChild("PlayerGui")
	task.wait(1.5)
	gui:Destroy()
end

return Convene
