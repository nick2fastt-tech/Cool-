-- PART 4 of 4 (SERVER). Paste UNDER Part 3, same Script. Done!
------------------------------------------------------------
-- MATCH FLOW
------------------------------------------------------------
local function notify(p, msg) R_Notify:FireClient(p, msg) end
local function setStatus(t) remotes:SetAttribute("Status", t) end
local function matchPlayers()
	local list = {}
	for _, p in ipairs(Players:GetPlayers()) do
		if p:GetAttribute("InMatch") then table.insert(list, p) end
	end
	return list
end
local function aliveCount()
	local n = 0
	for _, e in ipairs(enemies) do if e.alive then n += 1 end end
	return n
end

local store
pcall(function() store = DataStoreService:GetDataStore("TZD_Data_v1") end)
local function saveData(plr)
	if not store or not plr:GetAttribute("Loaded") then return end
	local data = {Credits = plr:GetAttribute("Credits"), Owned = {}}
	for _, n in ipairs(CONFIG.TowerOrder) do data.Owned[n] = plr:GetAttribute("Own_" .. n) end
	pcall(function() store:SetAsync("u" .. plr.UserId, data) end)
end

local function clearBoard()
	for _, e in ipairs(enemies) do
		e.alive = false
		if e.model then e.model:Destroy() end
	end
	table.clear(enemies)
	for id, tw in pairs(towers) do
		tw.model:Destroy()
		towers[id] = nil
	end
	fxFolder:ClearAllChildren()
end

local function endMatch(won, quick)
	match.ending = true
	if won then
		setStatus("VICTORY! The farm is safe!")
		for _, p in ipairs(matchPlayers()) do
			p:SetAttribute("Credits", (p:GetAttribute("Credits") or 0) + CONFIG.CreditsForWin)
			notify(p, "You won! +" .. CONFIG.CreditsForWin .. " credits")
		end
	elseif not quick then
		setStatus("GAME OVER - The zombies broke into the barn!")
	end
	if not quick then task.wait(7) end
	clearBoard()
	for _, p in ipairs(matchPlayers()) do
		p:SetAttribute("InMatch", false)
		p:SetAttribute("Cash", 0)
		task.spawn(saveData, p)
	end
	remotes:SetAttribute("Wave", 0)
	setStatus("")
	match.running, match.ending = false, false
end

local function buildWaveList(w)
	local list, bosses = {}, {}
	for name, n in pairs(CONFIG.Waves[w]) do
		local d = CONFIG.Zombies[name]
		for _ = 1, n do
			table.insert((d.Boss or d.MiniBoss) and bosses or list, name)
		end
	end
	for i = #list, 2, -1 do
		local j = math.random(i)
		list[i], list[j] = list[j], list[i]
	end
	for _, b in ipairs(bosses) do table.insert(list, b) end
	return list
end

local function runMatch()
	match.running = true
	baseHealth = CONFIG.BaseHealth
	remotes:SetAttribute("BaseHealth", baseHealth)
	remotes:SetAttribute("MaxBaseHealth", baseHealth)
	remotes:SetAttribute("Wave", 0)
	local function ok() return #matchPlayers() > 0 and baseHealth > 0 end
	for t = CONFIG.Intermission, 1, -1 do
		if not ok() then break end
		setStatus("Place your towers! Wave 1 starts in " .. t)
		task.wait(1)
	end
	local total = #CONFIG.Waves
	for w = 1, total do
		if not ok() then break end
		remotes:SetAttribute("Wave", w)
		local list = buildWaveList(w)
		local interval = w <= 5 and 1.5 or (w <= 12 and 1 or 0.8)
		for i, name in ipairs(list) do
			if not ok() then break end
			spawnEnemy(name)
			local d = CONFIG.Zombies[name]
			if d.Boss or d.MiniBoss then
				for _, p in ipairs(matchPlayers()) do
					notify(p, d.Boss and "THE GROUNDKEEPER HAS ARRIVED!" or "A Mini-Boss is coming: the BUTCHER!")
				end
			end
			setStatus(("Wave %d/%d  |  Zombies left: %d"):format(w, total, aliveCount() + #list - i))
			task.wait(interval)
		end
		while aliveCount() > 0 and ok() do
			setStatus(("Wave %d/%d  |  Zombies left: %d"):format(w, total, aliveCount()))
			task.wait(0.25)
		end
		if not ok() then break end
		local bonus = 100 + 25 * w
		for _, p in ipairs(matchPlayers()) do
			giveCash(p, bonus)
			p:SetAttribute("Credits", (p:GetAttribute("Credits") or 0) + CONFIG.CreditsPerWave)
			notify(p, ("Wave %d cleared! +$%d  +%d credits"):format(w, bonus, CONFIG.CreditsPerWave))
		end
		if w < total then
			for t = CONFIG.WaveBreak, 1, -1 do
				if not ok() then break end
				setStatus("Next wave in " .. t)
				task.wait(1)
			end
		end
	end
	if #matchPlayers() == 0 then
		endMatch(false, true)
	elseif baseHealth <= 0 then
		endMatch(false)
	else
		endMatch(true)
	end
end

------------------------------------------------------------
-- REMOTES
------------------------------------------------------------
R_GetConfig.OnServerInvoke = function()
	return {Towers = CONFIG.Towers, TowerOrder = CONFIG.TowerOrder, RangeScale = CONFIG.RangeScale,
		MaxWave = #CONFIG.Waves, SellRefund = CONFIG.SellRefund}
end

R_Buy.OnServerInvoke = function(plr, name)
	local t = CONFIG.Towers[name]
	if type(name) ~= "string" or not t then return false, "Unknown tower." end
	if plr:GetAttribute("Own_" .. name) then return false, "You already own " .. name .. "." end
	local c = plr:GetAttribute("Credits") or 0
	if c < t.Price then return false, "Not enough credits! Play matches to earn more." end
	plr:SetAttribute("Credits", c - t.Price)
	plr:SetAttribute("Own_" .. name, true)
	task.spawn(saveData, plr)
	return true, "You bought " .. name .. "!"
end

local function teleport(plr)
	local c = plr.Character
	if c then c:PivotTo(SPAWN_CF) end
end

R_Play.OnServerEvent:Connect(function(plr)
	if plr:GetAttribute("InMatch") then return end
	local any = false
	for _, n in ipairs(CONFIG.TowerOrder) do
		if plr:GetAttribute("Own_" .. n) then any = true end
	end
	if not any then return notify(plr, "Buy a tower in the Shop first!") end
	if match.ending then return notify(plr, "A match is ending. Try again in a few seconds.") end
	plr:SetAttribute("Cash", CONFIG.StartCash)
	plr:SetAttribute("InMatch", true)
	teleport(plr)
	if not match.running then task.spawn(runMatch) end
end)

local function rayParams()
	local p = RaycastParams.new()
	p.FilterType = Enum.RaycastFilterType.Exclude
	local list = {enemiesFolder, fxFolder}
	for _, pl in ipairs(Players:GetPlayers()) do
		if pl.Character then table.insert(list, pl.Character) end
	end
	p.FilterDescendantsInstances = list
	return p
end

local nextId = 0
R_Place.OnServerInvoke = function(plr, name, pos)
	if not match.running or match.ending or not plr:GetAttribute("InMatch") then return false, "You are not in a match." end
	local t = CONFIG.Towers[name]
	if type(name) ~= "string" or not t then return false, "Unknown tower." end
	if typeof(pos) ~= "Vector3" then return false, "Bad position." end
	if not plr:GetAttribute("Own_" .. name) then return false, "Buy it in the Shop first." end
	if (plr:GetAttribute("Cash") or 0) < t.Price then return false, "Not enough cash!" end
	if math.abs(pos.X) > MAP_HALF - 3 or math.abs(pos.Z) > MAP_HALF - 3 then return false, "Too close to the fence." end
	local hit = workspace:Raycast(V3(pos.X, 60, pos.Z), V3(0, -120, 0), rayParams())
	if not hit or hit.Instance ~= workspace.Terrain then return false, "Can't place there." end
	if hit.Material ~= Enum.Material.Grass or distToPath(hit.Position) < 6.5 then return false, "Too close to the path." end
	local count = 0
	for _, o in pairs(towers) do
		if o.owner == plr then count += 1 end
		if flatDist(o.pos, hit.Position) < 3.8 then return false, "Too close to another tower." end
	end
	if count >= CONFIG.MaxTowersPerPlayer then return false, "Tower limit reached." end
	plr:SetAttribute("Cash", plr:GetAttribute("Cash") - t.Price)
	nextId += 1
	local tw = {id = "T" .. nextId, owner = plr, type = name, level = 1, pos = hit.Position,
		cd = 0.3, abilityReady = 0, spent = t.Price}
	buildTowerModel(tw)
	towers[tw.id] = tw
	return true
end

R_Upgrade.OnServerInvoke = function(plr, id)
	local tw = towers[id]
	if not tw or tw.owner ~= plr then return false, "Not your tower." end
	local nextLv = CONFIG.Towers[tw.type].Levels[tw.level + 1]
	if not nextLv then return false, "Already max level!" end
	if (plr:GetAttribute("Cash") or 0) < nextLv.Cost then return false, "Not enough cash!" end
	plr:SetAttribute("Cash", plr:GetAttribute("Cash") - nextLv.Cost)
	tw.level += 1
	tw.spent += nextLv.Cost
	buildTowerModel(tw)
	return true
end

R_Sell.OnServerInvoke = function(plr, id)
	local tw = towers[id]
	if not tw or tw.owner ~= plr then return false, "Not your tower." end
	giveCash(plr, math.floor(tw.spent * CONFIG.SellRefund))
	tw.model:Destroy()
	towers[id] = nil
	return true
end

------------------------------------------------------------
-- PLAYERS + SAVING
------------------------------------------------------------
local function onPlayerAdded(plr)
	local data = {Credits = CONFIG.StartCredits, Owned = {}}
	if store then
		local ok, res = pcall(function() return store:GetAsync("u" .. plr.UserId) end)
		if ok and type(res) == "table" then
			data = res
			data.Owned = data.Owned or {}
		end
	end
	plr:SetAttribute("Credits", data.Credits or CONFIG.StartCredits)
	for _, n in ipairs(CONFIG.TowerOrder) do
		plr:SetAttribute("Own_" .. n, data.Owned[n] == true)
	end
	plr:SetAttribute("Cash", 0)
	plr:SetAttribute("InMatch", false)
	plr:SetAttribute("Loaded", true)
	plr.CharacterAdded:Connect(function()
		if plr:GetAttribute("InMatch") then
			task.wait(0.2)
			teleport(plr)
		end
	end)
end

Players.PlayerRemoving:Connect(function(plr)
	for id, tw in pairs(towers) do
		if tw.owner == plr then
			tw.model:Destroy()
			towers[id] = nil
		end
	end
	saveData(plr)
end)

game:BindToClose(function()
	for _, p in ipairs(Players:GetPlayers()) do saveData(p) end
end)

setupLighting()
buildMap()
remotes:SetAttribute("Wave", 0)
remotes:SetAttribute("BaseHealth", CONFIG.BaseHealth)
remotes:SetAttribute("MaxBaseHealth", CONFIG.BaseHealth)
remotes:SetAttribute("Status", "")
Players.PlayerAdded:Connect(onPlayerAdded)
for _, p in ipairs(Players:GetPlayers()) do task.spawn(onPlayerAdded, p) end
print("Tower Zombie Defense Demo V1.00 loaded!")
