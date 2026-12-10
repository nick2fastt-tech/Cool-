--[[ =========================================================
	TOWER ZOMBIE DEFENSE  |  Demo V1.00  |  CLIENT SCRIPT
	Where: StarterPlayer > StarterPlayerScripts -> insert a "LocalScript" -> paste this.
	(Menu, Shop, HUD, placing / upgrading / selling towers. Works on phone + PC.)
========================================================= ]]

local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local UIS = game:GetService("UserInputService")
local RunService = game:GetService("RunService")

local player = Players.LocalPlayer
local camera = workspace.CurrentCamera
local R = RS:WaitForChild("TZD")
local CFG = R:WaitForChild("GetConfig"):InvokeServer()
local towersFolder = workspace:WaitForChild("TZD_Towers")
local enemiesFolder = workspace:WaitForChild("TZD_Enemies")

local C3, U2, V2 = Color3.fromRGB, UDim2.new, Vector2.new
local MID = V2(0.5, 0.5)

local function new(class, props, parent)
	local o = Instance.new(class)
	for k, v in pairs(props) do o[k] = v end
	o.Parent = parent
	return o
end
local function round(o, r) new("UICorner", {CornerRadius = UDim.new(0, r or 12)}, o) end
local function text(parent, str, props)
	local l = new("TextLabel", {BackgroundTransparency = 1, Text = str, Font = Enum.Font.GothamBold,
		TextScaled = true, TextColor3 = C3(30,30,30), Size = U2(1,0,0.1,0)}, parent)
	for k, v in pairs(props or {}) do l[k] = v end
	return l
end
local function btn(parent, str, color, props)
	local b = new("TextButton", {Text = str, BackgroundColor3 = color, TextColor3 = C3(255,255,255),
		Font = Enum.Font.GothamBlack, TextScaled = true, AutoButtonColor = true, BorderSizePixel = 0}, parent)
	for k, v in pairs(props or {}) do b[k] = v end
	round(b, 14)
	new("UIPadding", {PaddingTop = UDim.new(0.15,0), PaddingBottom = UDim.new(0.15,0),
		PaddingLeft = UDim.new(0.05,0), PaddingRight = UDim.new(0.05,0)}, b)
	return b
end

local gui = new("ScreenGui", {Name = "TZD_UI", ResetOnSpawn = false, IgnoreGuiInset = true,
	ZIndexBehavior = Enum.ZIndexBehavior.Sibling}, player:WaitForChild("PlayerGui"))

------------------------------------------------------------
-- MAIN MENU (white background)
------------------------------------------------------------
local menu = new("Frame", {Size = U2(1,0,1,0), BackgroundColor3 = C3(255,255,255), BorderSizePixel = 0}, gui)
text(menu, "TOWER ZOMBIE DEFENSE", {Size = U2(0.85,0,0.14,0), Position = U2(0.5,0,0.16,0), AnchorPoint = MID,
	Font = Enum.Font.GothamBlack, TextColor3 = C3(40,90,40)})
text(menu, "DEMO V1.00", {Size = U2(0.3,0,0.05,0), Position = U2(0.5,0,0.27,0), AnchorPoint = MID, TextColor3 = C3(120,120,120)})
local creditsLbl = text(menu, "Credits: ...", {Size = U2(0.4,0,0.06,0), Position = U2(0.5,0,0.36,0), AnchorPoint = MID, TextColor3 = C3(200,150,0)})
local playBtn = btn(menu, "PLAY", C3(60,170,70), {Size = U2(0.32,0,0.13,0), Position = U2(0.5,0,0.53,0), AnchorPoint = MID})
local shopBtn = btn(menu, "SHOP", C3(50,120,210), {Size = U2(0.32,0,0.13,0), Position = U2(0.5,0,0.69,0), AnchorPoint = MID})
local menuMsg = text(menu, "", {Size = U2(0.7,0,0.05,0), Position = U2(0.5,0,0.84,0), AnchorPoint = MID, TextColor3 = C3(200,50,50)})

-- SHOP
local shop = new("Frame", {Size = U2(1,0,1,0), BackgroundColor3 = C3(255,255,255), BorderSizePixel = 0, Visible = false, ZIndex = 5}, menu)
text(shop, "SHOP", {Size = U2(0.4,0,0.1,0), Position = U2(0.5,0,0.08,0), AnchorPoint = MID, Font = Enum.Font.GothamBlack})
local shopCredits = text(shop, "Credits: ...", {Size = U2(0.4,0,0.05,0), Position = U2(0.5,0,0.16,0), AnchorPoint = MID, TextColor3 = C3(200,150,0)})
local shopMsg = text(shop, "", {Size = U2(0.7,0,0.045,0), Position = U2(0.5,0,0.79,0), AnchorPoint = MID, TextColor3 = C3(200,50,50)})
local cards = new("Frame", {Size = U2(0.9,0,0.55,0), Position = U2(0.5,0,0.48,0), AnchorPoint = MID, BackgroundTransparency = 1}, shop)
new("UIListLayout", {FillDirection = Enum.FillDirection.Horizontal, HorizontalAlignment = Enum.HorizontalAlignment.Center,
	Padding = UDim.new(0.04,0), SortOrder = Enum.SortOrder.LayoutOrder}, cards)
local shopButtons = {}
for i, name in ipairs(CFG.TowerOrder) do
	local t = CFG.Towers[name]
	local l1, mx = t.Levels[1], t.Levels[#t.Levels]
	local card = new("Frame", {Size = U2(0.38,0,1,0), BackgroundColor3 = C3(235,235,235), LayoutOrder = i}, cards)
	round(card, 16)
	text(card, name, {Size = U2(0.9,0,0.16,0), Position = U2(0.05,0,0.03,0), Font = Enum.Font.GothamBlack})
	text(card, "Place cost: $" .. t.Price, {Size = U2(0.9,0,0.09,0), Position = U2(0.05,0,0.2,0), TextColor3 = C3(40,140,40)})
	text(card, t.Desc, {Size = U2(0.9,0,0.2,0), Position = U2(0.05,0,0.31,0), Font = Enum.Font.Gotham, TextWrapped = true})
	text(card, ("Lvl 1: %s dmg | %ss | %s range\nMax: %s dmg | %ss | %s range"):format(l1.Damage, l1.FireRate, l1.Range, mx.Damage, mx.FireRate, mx.Range),
		{Size = U2(0.9,0,0.16,0), Position = U2(0.05,0,0.53,0), Font = Enum.Font.Gotham, TextColor3 = C3(80,80,80)})
	local b = btn(card, "BUY", C3(60,170,70), {Size = U2(0.85,0,0.2,0), Position = U2(0.5,0,0.86,0), AnchorPoint = MID})
	shopButtons[name] = b
	b.Activated:Connect(function()
		local _, msg = R.BuyTower:InvokeServer(name)
		shopMsg.Text = msg or ""
	end)
end
local backBtn = btn(shop, "BACK", C3(120,120,120), {Size = U2(0.22,0,0.09,0), Position = U2(0.5,0,0.9,0), AnchorPoint = MID})
shopBtn.Activated:Connect(function() shop.Visible = true; shopMsg.Text = "" end)
backBtn.Activated:Connect(function() shop.Visible = false end)

------------------------------------------------------------
-- IN-GAME HUD
------------------------------------------------------------
local hud = new("Frame", {Size = U2(1,0,1,0), BackgroundTransparency = 1, Visible = false}, gui)
local top = new("Frame", {Size = U2(0.56,0,0.08,0), Position = U2(0.5,0,0.015,0), AnchorPoint = V2(0.5,0),
	BackgroundColor3 = C3(20,20,20), BackgroundTransparency = 0.3}, hud)
round(top, 12)
local waveLbl = text(top, "Wave 0/15", {Size = U2(0.25,0,0.8,0), Position = U2(0.02,0,0.1,0), TextColor3 = C3(255,255,255)})
local cashLbl = text(top, "$0", {Size = U2(0.22,0,0.8,0), Position = U2(0.28,0,0.1,0), TextColor3 = C3(110,240,110)})
local hpBack = new("Frame", {Size = U2(0.46,0,0.6,0), Position = U2(0.52,0,0.2,0), BackgroundColor3 = C3(60,20,20), BorderSizePixel = 0}, top)
round(hpBack, 8)
local hpFill = new("Frame", {Size = U2(1,0,1,0), BackgroundColor3 = C3(200,50,50), BorderSizePixel = 0}, hpBack)
round(hpFill, 8)
local hpText = text(hpBack, "Barn: 100", {Size = U2(1,0,1,0), TextColor3 = C3(255,255,255), ZIndex = 2})
local statusLbl = text(hud, "", {Size = U2(0.6,0,0.045,0), Position = U2(0.5,0,0.12,0), AnchorPoint = V2(0.5,0), TextColor3 = C3(255,255,255)})
new("UIStroke", {Thickness = 2}, statusLbl)
local notifyLbl = text(hud, "", {Size = U2(0.6,0,0.045,0), Position = U2(0.5,0,0.175,0), AnchorPoint = V2(0.5,0), TextColor3 = C3(255,220,80)})
new("UIStroke", {Thickness = 2}, notifyLbl)
local hotbar = new("Frame", {Size = U2(0.36,0,0.13,0), Position = U2(0.5,0,0.97,0), AnchorPoint = V2(0.5,1), BackgroundTransparency = 1}, hud)
new("UIListLayout", {FillDirection = Enum.FillDirection.Horizontal, HorizontalAlignment = Enum.HorizontalAlignment.Center,
	Padding = UDim.new(0.04,0), SortOrder = Enum.SortOrder.LayoutOrder}, hotbar)
local cancelBtn = btn(hud, "CANCEL", C3(200,60,60), {Size = U2(0.16,0,0.07,0), Position = U2(0.5,0,0.8,0), AnchorPoint = MID, Visible = false})

-- tower panel
local panel = new("Frame", {Size = U2(0.25,0,0.52,0), Position = U2(0.99,0,0.45,0), AnchorPoint = V2(1,0.5),
	BackgroundColor3 = C3(25,25,25), BackgroundTransparency = 0.15, Visible = false}, hud)
round(panel, 14)
local titleLbl = text(panel, "", {Size = U2(0.75,0,0.11,0), Position = U2(0.05,0,0.03,0), TextColor3 = C3(255,255,255),
	Font = Enum.Font.GothamBlack, TextXAlignment = Enum.TextXAlignment.Left})
local closeBtn = btn(panel, "X", C3(150,50,50), {Size = U2(0.14,0,0.1,0), Position = U2(0.82,0,0.03,0)})
local levelLbl = text(panel, "", {Size = U2(0.9,0,0.07,0), Position = U2(0.05,0,0.15,0), TextColor3 = C3(255,210,80), TextXAlignment = Enum.TextXAlignment.Left})
local statsLbl = text(panel, "", {Size = U2(0.9,0,0.3,0), Position = U2(0.05,0,0.24,0), TextColor3 = C3(230,230,230),
	Font = Enum.Font.Gotham, TextXAlignment = Enum.TextXAlignment.Left, TextYAlignment = Enum.TextYAlignment.Top})
local abilityLbl = text(panel, "", {Size = U2(0.9,0,0.07,0), Position = U2(0.05,0,0.56,0), TextColor3 = C3(120,240,120), TextXAlignment = Enum.TextXAlignment.Left})
local upgradeBtn = btn(panel, "UPGRADE", C3(60,170,70), {Size = U2(0.9,0,0.15,0), Position = U2(0.05,0,0.65,0)})
local sellBtn = btn(panel, "SELL", C3(200,120,40), {Size = U2(0.9,0,0.12,0), Position = U2(0.05,0,0.83,0)})

------------------------------------------------------------
-- LOGIC
------------------------------------------------------------
local function owns(n) return player:GetAttribute("Own_" .. n) == true end

local function notify(msg)
	notifyLbl.Text, menuMsg.Text = msg, msg
	task.delay(3, function()
		if notifyLbl.Text == msg then notifyLbl.Text = "" end
		if menuMsg.Text == msg then menuMsg.Text = "" end
	end)
end
R:WaitForChild("Notify").OnClientEvent:Connect(notify)

local function refreshShop()
	local c = player:GetAttribute("Credits")
	creditsLbl.Text = "Credits: " .. tostring(c or "...")
	shopCredits.Text = creditsLbl.Text
	for n, b in pairs(shopButtons) do
		if owns(n) then
			b.Text, b.BackgroundColor3 = "OWNED", C3(130,130,130)
		else
			b.Text, b.BackgroundColor3 = "BUY - " .. CFG.Towers[n].Price .. " credits", C3(60,170,70)
		end
	end
end

local function refreshHUD()
	waveLbl.Text = "Wave " .. (R:GetAttribute("Wave") or 0) .. "/" .. CFG.MaxWave
	cashLbl.Text = "$" .. (player:GetAttribute("Cash") or 0)
	local hp, max = R:GetAttribute("BaseHealth") or 100, R:GetAttribute("MaxBaseHealth") or 100
	hpFill.Size = U2(math.clamp(hp / max, 0, 1), 0, 1, 0)
	hpText.Text = "Barn: " .. hp
	statusLbl.Text = R:GetAttribute("Status") or ""
end

local function disc(radius, color, transp)
	return new("Part", {Shape = Enum.PartType.Cylinder, Size = Vector3.new(0.2, radius * 2, radius * 2), Anchored = true,
		CanCollide = false, CanQuery = false, CanTouch = false, Material = Enum.Material.Neon, Color = color,
		Transparency = transp, CastShadow = false})
end

local placing, ghost, selectedId, rangePart
local lastPointer = V2(0, 0)

local function closePanel()
	selectedId = nil
	panel.Visible = false
	if rangePart then rangePart:Destroy(); rangePart = nil end
end
local function stopPlacing()
	placing = nil
	if ghost then ghost:Destroy(); ghost = nil end
	cancelBtn.Visible = false
end
local function startPlacing(n)
	stopPlacing()
	closePanel()
	placing = n
	ghost = Instance.new("Model")
	ghost.Name = "TZD_Ghost"
	local ring = disc(CFG.Towers[n].Levels[1].Range * CFG.RangeScale, C3(80,200,255), 0.75)
	ring.Name = "Ring"
	ring.Parent = ghost
	local pad = disc(1.8, C3(255,255,255), 0.3)
	pad.Size = Vector3.new(0.5, 3.6, 3.6)
	pad.Name = "Pad"
	pad.Parent = ghost
	ghost.Parent = workspace
	cancelBtn.Visible = true
	notify((UIS.TouchEnabled and "Tap" or "Click") .. " the grass to place your " .. n)
end

local function rebuildHotbar()
	for _, c in ipairs(hotbar:GetChildren()) do
		if c:IsA("TextButton") then c:Destroy() end
	end
	for i, n in ipairs(CFG.TowerOrder) do
		if owns(n) then
			local b = btn(hotbar, n .. "\n$" .. CFG.Towers[n].Price, C3(45,45,50), {Size = U2(0.46,0,1,0), LayoutOrder = i})
			b.Activated:Connect(function()
				if placing == n then stopPlacing() else startPlacing(n) end
			end)
		end
	end
end

local function updatePanel()
	if not selectedId then return end
	local m = towersFolder:FindFirstChild(selectedId)
	if not m then closePanel() return end
	local tName, lvl = m:GetAttribute("Type"), m:GetAttribute("Level")
	local t = CFG.Towers[tName]
	if not t or not lvl then return end
	local cur, nxt = t.Levels[lvl], t.Levels[lvl + 1]
	local mine = m:GetAttribute("Owner") == player.UserId
	titleLbl.Text = tName
	levelLbl.Text = "Level " .. lvl .. "/" .. #t.Levels .. (mine and "" or "  (" .. tostring(m:GetAttribute("OwnerName")) .. ")")
	local s = ("Damage: %s\nFire rate: %ss\nRange: %s"):format(cur.Damage, cur.FireRate, cur.Range)
	if nxt then
		s ..= ("\nNEXT: %s dmg, %ss, %s range"):format(nxt.Damage, nxt.FireRate, nxt.Range)
		if nxt.Dual and not cur.Dual then s ..= "\n+ Second Desert Eagle!" end
		if nxt.Ability and not cur.Ability then s ..= "\n+ All black + Money Bags!" end
	end
	statsLbl.Text = s
	abilityLbl.Visible = cur.Ability == true
	if cur.Ability then
		local left = math.ceil((m:GetAttribute("AbilityReady") or 0) - workspace:GetServerTimeNow())
		abilityLbl.Text = left > 0 and ("Money Bags: " .. left .. "s") or "Money Bags: READY"
	end
	upgradeBtn.Visible, sellBtn.Visible = mine, mine
	upgradeBtn.Text = nxt and ("UPGRADE  $" .. nxt.Cost) or "MAX LEVEL"
	sellBtn.Text = "SELL  $" .. math.floor((m:GetAttribute("Spent") or 0) * CFG.SellRefund)
	local r = cur.Range * CFG.RangeScale
	if not rangePart then
		rangePart = disc(r, C3(80,200,255), 0.75)
		rangePart.Parent = workspace
	end
	rangePart.Size = Vector3.new(0.2, r * 2, r * 2)
	rangePart.CFrame = CFrame.new(m:GetPivot().Position + Vector3.new(0, 0.12, 0)) * CFrame.Angles(0, 0, math.pi / 2)
end

local function selectTower(id)
	stopPlacing()
	closePanel()
	selectedId = id
	panel.Visible = true
	updatePanel()
end

local function rayAt(pos)
	local ray = camera:ScreenPointToRay(pos.X, pos.Y)
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	local ex = {enemiesFolder}
	if player.Character then table.insert(ex, player.Character) end
	if ghost then table.insert(ex, ghost) end
	if rangePart then table.insert(ex, rangePart) end
	params.FilterDescendantsInstances = ex
	return workspace:Raycast(ray.Origin, ray.Direction * 1000, params)
end

local function setMode()
	local inMatch = player:GetAttribute("InMatch") == true
	menu.Visible = not inMatch
	hud.Visible = inMatch
	shop.Visible = false
	if not inMatch then stopPlacing(); closePanel() end
end

-- buttons
playBtn.Activated:Connect(function()
	local any = false
	for _, n in ipairs(CFG.TowerOrder) do if owns(n) then any = true end end
	if not any then return notify("Buy a tower in the Shop first!") end
	R.Play:FireServer()
end)
cancelBtn.Activated:Connect(stopPlacing)
closeBtn.Activated:Connect(closePanel)
upgradeBtn.Activated:Connect(function()
	if not selectedId then return end
	local ok, msg = R.UpgradeTower:InvokeServer(selectedId)
	if not ok then notify(msg) end
	task.wait(0.15)
	updatePanel()
end)
sellBtn.Activated:Connect(function()
	if not selectedId then return end
	local ok, msg = R.SellTower:InvokeServer(selectedId)
	if ok then closePanel() else notify(msg) end
end)

-- tap / click in the world
UIS.InputChanged:Connect(function(input)
	if input.UserInputType == Enum.UserInputType.MouseMovement or input.UserInputType == Enum.UserInputType.Touch then
		lastPointer = V2(input.Position.X, input.Position.Y)
	end
end)
UIS.InputBegan:Connect(function(input, gp)
	if gp or not player:GetAttribute("InMatch") then return end
	if input.UserInputType ~= Enum.UserInputType.MouseButton1 and input.UserInputType ~= Enum.UserInputType.Touch then return end
	lastPointer = V2(input.Position.X, input.Position.Y)
	local hit = rayAt(lastPointer)
	if placing then
		if hit then
			local ok, msg = R.PlaceTower:InvokeServer(placing, hit.Position)
			if ok then stopPlacing() else notify(msg) end
		end
	elseif hit and hit.Instance.Parent and hit.Instance.Parent.Parent == towersFolder then
		selectTower(hit.Instance.Parent.Name)
	end
end)

-- placement preview
RunService.RenderStepped:Connect(function()
	if placing and ghost then
		local hit = rayAt(lastPointer)
		if hit then
			local ok = hit.Instance == workspace.Terrain and hit.Material == Enum.Material.Grass
			for _, p in ipairs(ghost:GetChildren()) do
				p.CFrame = CFrame.new(hit.Position + Vector3.new(0, p.Name == "Pad" and 0.25 or 0.12, 0)) * CFrame.Angles(0, 0, math.pi / 2)
			end
			ghost.Ring.Color = ok and C3(80,200,255) or C3(255,60,60)
		end
	end
end)

R.AttributeChanged:Connect(refreshHUD)
player.AttributeChanged:Connect(function(attr)
	refreshHUD()
	refreshShop()
	if attr:sub(1, 4) == "Own_" then rebuildHotbar() end
	if attr == "InMatch" then setMode() end
end)

refreshShop()
refreshHUD()
rebuildHotbar()
setMode()
task.spawn(function()
	while true do
		task.wait(0.2)
		pcall(updatePanel)
	end
end)
