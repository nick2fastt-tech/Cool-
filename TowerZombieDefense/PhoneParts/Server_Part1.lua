-- PART 1 of 4 (SERVER). Paste this FIRST into the Script.
--[[ =========================================================
	TOWER ZOMBIE DEFENSE  |  Demo V1.00  |  SERVER SCRIPT
	Where: ServerScriptService -> insert a "Script" -> paste this.
	Also needs the CLIENT LocalScript in StarterPlayer > StarterPlayerScripts.
========================================================= ]]

local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local DataStoreService = game:GetService("DataStoreService")
local Lighting = game:GetService("Lighting")
local Debris = game:GetService("Debris")

local V3, CF, C3 = Vector3.new, CFrame.new, Color3.fromRGB
local ANG, rad, PI = CFrame.Angles, math.rad, math.pi

------------------------------------------------------------
-- CONFIG  (change any number here)
------------------------------------------------------------
local CONFIG = {
	StartCredits = 500,   -- shop credits for new players
	StartCash = 600,      -- $ you get when a match starts
	BaseHealth = 100,
	RangeScale = 2.5,     -- 1 range = 2.5 studs
	MaxTowersPerPlayer = 15,
	Intermission = 20,
	WaveBreak = 6,
	SellRefund = 0.5,
	CreditsPerWave = 15,
	CreditsForWin = 250,
	TowerOrder = {"Sniper", "Robber"},
	Towers = {
		Sniper = {
			Price = 150, -- credits to unlock in shop AND $ to place
			Desc = "Black stickman with a Glock. Cheap and quick.",
			Levels = {
				{Damage = 1, FireRate = 0.75, Range = 8},
				{Damage = 3, FireRate = 0.5, Range = 11, Cost = 100},
				{FireRate = 0.45, Range = 12, Cost = 225},
				{Damage = 4, FireRate = 0.35, Cost = 450},
			},
		},
		Robber = {
			Price = 400,
			Desc = "Desert Eagle. Lvl 4: two Deagles. Lvl 5: all black + Money Bags!",
			Levels = {
				{Damage = 3, FireRate = 1.2, Range = 6.5},
				{Damage = 5, FireRate = 1, Range = 14, Cost = 300},
				{Damage = 7, FireRate = 0.85, Cost = 550},
				{Damage = 10, FireRate = 0.4, Range = 19, Cost = 1100, Dual = true},
				{Damage = 12, FireRate = 0.35, Cost = 2000, AllBlack = true, Ability = true},
			},
		},
	},
	MoneyBags = {Count = 3, Damage = 50, Cooldown = 60},
	-- Extras = {attachTo, size, offset, color, shape, material}
	Zombies = {
		Crawler = {Health = 5, Speed = 6, Damage = 1, Bounty = 2, Scale = 0.9, Crawl = true,
			Skin = C3(120,135,95), Shirt = C3(85,75,65), Pants = C3(55,55,65)},
		Walker = {Health = 12, Speed = 5, Damage = 2, Bounty = 3, Scale = 1,
			Skin = C3(110,140,90), Shirt = C3(125,98,70), Pants = C3(70,75,85),
			Extras = {{"Torso", V3(0.9,0.7,0.05), CF(0.4,0.3,-0.53), C3(110,20,20)}}},
		Runner = {Health = 9, Speed = 9, Damage = 2, Bounty = 4, Scale = 0.95,
			Skin = C3(125,145,100), Shirt = C3(160,40,40), Pants = C3(50,60,110)},
		Bloater = {Health = 40, Speed = 3.5, Damage = 5, Bounty = 8, Scale = 1.15, Fat = 1.5,
			Skin = C3(150,165,95), Shirt = C3(150,165,95), Pants = C3(80,70,60),
			Extras = {
				{"Torso", V3(2.2,2.2,2.2), CF(0,-0.2,-0.5), C3(155,170,100), "Ball"},
				{"Torso", V3(0.4,0.4,0.4), CF(0.6,0.3,-1.55), C3(170,255,80), "Ball", "Neon"},
				{"Torso", V3(0.3,0.3,0.3), CF(-0.5,-0.5,-1.5), C3(170,255,80), "Ball", "Neon"},
			}},
		Toxic = {Health = 60, Speed = 5, Damage = 6, Bounty = 10, Scale = 1, Glow = C3(90,255,90),
			Skin = C3(110,140,90), Shirt = C3(220,190,40), Pants = C3(210,180,35), Arms = C3(220,190,40),
			Extras = {
				{"Head", V3(1.05,0.75,0.35), CF(0,-0.1,-0.6), C3(25,25,25)},
				{"Head", V3(0.35,0.35,0.35), CF(0,-0.25,-0.85), C3(60,60,60), "Ball", "Metal"},
				{"Torso", V3(0.9,1.6,0.9), CF(0,0.1,0.95), C3(90,255,90), "Block", "Neon"},
			}},
		Armored = {Health = 120, Speed = 4, Damage = 8, Bounty = 15, Scale = 1.05,
			Skin = C3(105,130,90), Shirt = C3(30,40,70), Pants = C3(30,35,50),
			Extras = {
				{"Head", V3(1.45,0.55,1.45), CF(0,0.45,0), C3(55,60,65), "Block", "Metal"},
				{"Head", V3(1.25,0.3,0.1), CF(0,0.05,-0.68), C3(20,20,25), "Block", "Glass"},
				{"Torso", V3(2.2,1.7,1.2), CF(0,0.1,0), C3(35,45,60), "Block", "Fabric"},
			}},
		Butcher = {Health = 650, Speed = 3, Damage = 30, Bounty = 100, Scale = 1.9, Fat = 1.2,
			MiniBoss = true, Title = "BUTCHER (Mini-Boss)",
			Skin = C3(130,145,105), Shirt = C3(200,200,190), Pants = C3(40,40,45),
			Extras = {
				{"Torso", V3(2.1,2.3,0.08), CF(0,-0.45,-0.66), C3(225,220,205)},
				{"Torso", V3(0.8,0.6,0.1), CF(-0.3,-0.2,-0.7), C3(120,15,15)},
				{"Torso", V3(0.5,0.9,0.1), CF(0.5,-0.9,-0.7), C3(120,15,15)},
				{"RArm", V3(0.25,0.25,0.7), CF(0,-1,0.35), C3(70,45,25), "Block", "Wood"},
				{"RArm", V3(0.1,1,1.1), CF(0,-1.2,1.15), C3(150,150,155), "Block", "Metal"},
			}},
		Groundkeeper = {Health = 3500, Speed = 2, Damage = 100, Bounty = 500, Scale = 2.7, Fat = 1.3,
			Boss = true, Title = "THE GROUNDKEEPER",
			Skin = C3(115,125,90), Shirt = C3(120,90,60), Pants = C3(45,60,80), Eyes = C3(255,90,40),
			Extras = {
				{"Torso", V3(0.3,2.05,1.35), CF(-0.6,0,0), C3(45,60,80)},
				{"Torso", V3(0.3,2.05,1.35), CF(0.6,0,0), C3(45,60,80)},
				{"Torso", V3(1,0.8,0.06), CF(-0.5,0.4,-0.68), C3(95,75,50), "Block", "Ground"},
				{"Torso", V3(0.8,0.6,0.06), CF(0.6,-0.6,-0.68), C3(95,75,50), "Block", "Ground"},
				{"LLeg", V3(1.06,0.9,1.06), CF(0,-0.5,0), C3(95,75,50), "Block", "Ground"},
				{"RLeg", V3(1.06,0.7,1.06), CF(0,-0.6,0), C3(95,75,50), "Block", "Ground"},
				{"Head", V3(1.6,0.15,1.6), CF(0,0.55,0), C3(150,130,80), "Block", "Fabric"},
				{"Head", V3(1.1,0.45,1.1), CF(0,0.8,0), C3(150,130,80), "Block", "Fabric"},
				{"RArm", V3(0.25,0.25,3.2), CF(0,-1,1.4), C3(110,80,50), "Block", "Wood"},
				{"RArm", V3(1.1,0.1,1.2), CF(0,-1,3.4), C3(120,120,125), "Block", "Metal"},
			}},
	},
	Waves = {
		{Walker = 6, Crawler = 2},                                           -- 1
		{Walker = 5, Crawler = 3},                                           -- 2
		{Walker = 5, Runner = 2, Crawler = 2},                               -- 3
		{Walker = 4, Runner = 3, Bloater = 2},                               -- 4
		{Walker = 4, Runner = 3, Bloater = 3},                               -- 5
		{Walker = 3, Runner = 2, Bloater = 2, Butcher = 1},                  -- 6
		{Runner = 3, Bloater = 3, Toxic = 2, Butcher = 1},                   -- 7
		{Walker = 4, Runner = 3, Toxic = 3, Butcher = 1},                    -- 8
		{Runner = 4, Bloater = 3, Toxic = 2, Armored = 2, Butcher = 1},      -- 9
		{Walker = 4, Runner = 4, Toxic = 3, Armored = 2, Butcher = 1},       -- 10
		{Runner = 5, Bloater = 3, Toxic = 3, Armored = 3, Butcher = 1},      -- 11
		{Walker = 4, Runner = 5, Toxic = 4, Armored = 3, Butcher = 1},       -- 12
		{Runner = 5, Bloater = 4, Toxic = 3, Armored = 3},                   -- 13
		{Crawler = 4, Runner = 6, Toxic = 5, Armored = 5},                   -- 14
		{Crawler = 6, Runner = 7, Toxic = 6, Armored = 6, Groundkeeper = 1}, -- 15 BOSS
	},
}

-- levels copy stats from the level before if not written
for _, t in pairs(CONFIG.Towers) do
	local prev = {}
	for _, lv in ipairs(t.Levels) do
		for k, v in pairs(prev) do
			if lv[k] == nil and k ~= "Cost" then lv[k] = v end
		end
		prev = lv
	end
end
for name, d in pairs(CONFIG.Zombies) do d.Name = name end

------------------------------------------------------------
-- WORLD SETUP
------------------------------------------------------------
local MAP_HALF = 80
local PATH = {
	V3(-78,0,-60), V3(40,0,-60), V3(40,0,-20), V3(-40,0,-20), V3(-40,0,20),
	V3(40,0,20), V3(40,0,60), V3(70,0,60), V3(70,0,68),
}
local SPAWN_CF = CF(-60, 4, 0)

local function folder(name, parent)
	local old = parent:FindFirstChild(name)
	if old then old:Destroy() end
	local f = Instance.new("Folder")
	f.Name = name
	f.Parent = parent
	return f
end
local mapFolder = folder("TZD_Map", workspace)
local enemiesFolder = folder("TZD_Enemies", workspace)
local towersFolder = folder("TZD_Towers", workspace)
local fxFolder = folder("TZD_FX", workspace)
local remotes = folder("TZD", RS)
local function remote(class, name)
	local r = Instance.new(class)
	r.Name = name
	r.Parent = remotes
	return r
end
local R_GetConfig = remote("RemoteFunction", "GetConfig")
local R_Buy = remote("RemoteFunction", "BuyTower")
local R_Place = remote("RemoteFunction", "PlaceTower")
local R_Upgrade = remote("RemoteFunction", "UpgradeTower")
local R_Sell = remote("RemoteFunction", "SellTower")
local R_Play = remote("RemoteEvent", "Play")
local R_Notify = remote("RemoteEvent", "Notify")

local function newPart(props)
	local p = Instance.new("Part")
	p.Anchored, p.CanCollide, p.CanTouch, p.CanQuery = true, false, false, false
	p.TopSurface, p.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
	p.Material = Enum.Material.SmoothPlastic
	local parent = props.Parent
	props.Parent = nil
	if props.Shape then p.Shape = props.Shape; props.Shape = nil end
	for k, v in pairs(props) do p[k] = v end
	p.Parent = parent
	return p
end
local function mapPart(props)
	if props.CanCollide == nil then props.CanCollide = true end
	props.CanQuery = true
	props.Parent = mapFolder
	return newPart(props)
end

-- path segments
local segs, pathLen = {}, 0
for i = 1, #PATH - 1 do
	local a, b = PATH[i], PATH[i + 1]
	local len = (b - a).Magnitude
	table.insert(segs, {a = a, b = b, len = len, dir = (b - a).Unit, start = pathLen})
	pathLen += len
end
local function pathAt(d)
	for _, sg in ipairs(segs) do
		if d <= sg.start + sg.len then
			return sg.a + sg.dir * (d - sg.start), sg.dir
		end
	end
	local last = segs[#segs]
	return last.b, last.dir
end
local function distToPath(p)
	local best = math.huge
	p = V3(p.X, 0, p.Z)
	for _, sg in ipairs(segs) do
		local t = math.clamp((p - sg.a):Dot(sg.dir), 0, sg.len)
		best = math.min(best, (p - (sg.a + sg.dir * t)).Magnitude)
	end
	return best
end

local function setupLighting()
	Lighting.ClockTime = 16
	Lighting.Brightness = 2.5
	Lighting.GlobalShadows = true
	Lighting.Ambient = C3(70,70,80)
	Lighting.OutdoorAmbient = C3(130,130,140)
	Lighting.EnvironmentDiffuseScale = 1
	Lighting.EnvironmentSpecularScale = 1
	for _, c in ipairs(Lighting:GetChildren()) do
		if c:IsA("Atmosphere") or c:IsA("PostEffect") then c:Destroy() end
	end
	local atm = Instance.new("Atmosphere")
	atm.Density, atm.Offset, atm.Haze, atm.Glare = 0.32, 0.2, 1.6, 0.3
	atm.Color, atm.Decay = C3(199,206,214), C3(106,112,125)
	atm.Parent = Lighting
	local bloom = Instance.new("BloomEffect")
	bloom.Intensity, bloom.Size, bloom.Threshold = 0.6, 30, 1.6
	bloom.Parent = Lighting
	local rays = Instance.new("SunRaysEffect")
	rays.Intensity, rays.Spread = 0.08, 0.6
	rays.Parent = Lighting
	local cc = Instance.new("ColorCorrectionEffect")
	cc.Contrast, cc.Saturation, cc.TintColor = 0.08, 0.08, C3(255,250,240)
	cc.Parent = Lighting
	if not Lighting:FindFirstChildOfClass("Sky") then Instance.new("Sky").Parent = Lighting end
end

local function buildMap()
	for _, o in ipairs(workspace:GetChildren()) do
		if o.Name == "Baseplate" or o:IsA("SpawnLocation") then o:Destroy() end
	end
	local T = workspace.Terrain
	T:Clear()
	T:FillBlock(CF(0, -6, 0), V3(420, 12, 420), Enum.Material.Grass)
	for _, sg in ipairs(segs) do
		local mid = (sg.a + sg.b) / 2
		local size = math.abs(sg.dir.X) > 0.5 and V3(sg.len + 8, 12, 8) or V3(8, 12, sg.len + 8)
		T:FillBlock(CF(mid.X, -6, mid.Z), size, Enum.Material.Ground)
	end
	T:SetMaterialColor(Enum.Material.Grass, C3(84,124,48))
	T:SetMaterialColor(Enum.Material.Ground, C3(102,84,60))
	pcall(function() T.Decoration = true end)

	-- wooden fence
	local wood = C3(110,78,48)
	local F = MAP_HALF + 2
	for k = 0, 20 do
		local i = -F + k * (F * 2 / 20)
		for _, p in ipairs({V3(i,0,-F), V3(i,0,F), V3(-F,0,i), V3(F,0,i)}) do
			mapPart({Size = V3(0.8,5,0.8), CFrame = CF(p + V3(0,2.5,0)), Color = wood, Material = Enum.Material.Wood})
		end
	end
	for _, y in ipairs({1.6, 3.6}) do
		mapPart({Size = V3(F*2,0.4,0.3), CFrame = CF(0,y,-F), Color = wood, Material = Enum.Material.WoodPlanks})
		mapPart({Size = V3(F*2,0.4,0.3), CFrame = CF(0,y,F), Color = wood, Material = Enum.Material.WoodPlanks})
		mapPart({Size = V3(0.3,0.4,F*2), CFrame = CF(-F,y,0), Color = wood, Material = Enum.Material.WoodPlanks})
		mapPart({Size = V3(0.3,0.4,F*2), CFrame = CF(F,y,0), Color = wood, Material = Enum.Material.WoodPlanks})
	end

	-- graveyard where zombies spawn
	local rng = Random.new(11)
	for _, row in ipairs({{-74, -70}, {-50, -48}}) do
		for x = -77, -63, 4 do
			local z = rng:NextNumber(row[1], row[2])
			local tilt = ANG(rad(rng:NextNumber(-10,10)), 0, rad(rng:NextNumber(-8,8)))
			mapPart({Size = V3(2,2.6,0.5), CFrame = CF(x,1.1,z) * tilt, Color = C3(120,120,125), Material = Enum.Material.Slate})
			mapPart({Shape = Enum.PartType.Cylinder, Size = V3(0.5,2,2), CFrame = CF(x,2.4,z) * tilt * ANG(0,PI/2,0), Color = C3(120,120,125), Material = Enum.Material.Slate})
			mapPart({Size = V3(2.2,0.3,4), CFrame = CF(x,0.1,z + (row[1] < -60 and 2.4 or -2.4)), Color = C3(80,62,45), Material = Enum.Material.Ground})
		end
	end
	for _, z in ipairs({-65, -55}) do
		mapPart({Size = V3(1.6,7,1.6), CFrame = CF(-79,3.5,z), Color = C3(90,90,95), Material = Enum.Material.Cobblestone})
	end

	-- red barn (your base)
	local red, trim = C3(140,35,30), C3(235,235,230)
	local function wall(size, pos) mapPart({Size = size, CFrame = CF(pos), Color = red, Material = Enum.Material.WoodPlanks}) end
	wall(V3(14,9,0.6), V3(70,4.5,78))
	wall(V3(0.6,9,12), V3(63,4.5,72))
	wall(V3(0.6,9,12), V3(77,4.5,72))
	wall(V3(4,9,0.6), V3(65,4.5,66))
	wall(V3(4,9,0.6), V3(75,4.5,66))
	wall(V3(6,2.5,0.6), V3(70,7.75,66))
	mapPart({Size = V3(14,0.3,12), CFrame = CF(70,0.15,72), Color = C3(70,55,40), Material = Enum.Material.WoodPlanks})
	for _, x in ipairs({67, 73}) do
		mapPart({Size = V3(0.4,6.5,0.7), CFrame = CF(x,3.25,65.9), Color = trim, Material = Enum.Material.Wood})
	end
	mapPart({Size = V3(6.4,0.4,0.7), CFrame = CF(70,6.5,65.9), Color = trim, Material = Enum.Material.Wood})
	for _, side in ipairs({-1, 1}) do
		mapPart({Size = V3(8.8,0.5,13.5), CFrame = CF(70 + side*3.5, 11.4, 72) * ANG(0,0,rad(-35*side)), Color = C3(70,70,75), Material = Enum.Material.CorrugatedSteel})
	end
	for _, p in ipairs({V3(58,0.9,70), V3(58,0.9,74), V3(58,2.7,72)}) do
		mapPart({Size = V3(3,1.8,4), CFrame = CF(p), Color = C3(210,180,90), Material = Enum.Material.Fabric})
	end

	-- trees outside the fence
	local trng = Random.new(7)
	for _ = 1, 45 do
		local a = trng:NextNumber(0, PI * 2)
		local d = trng:NextNumber(95, 170)
		local x, z = math.cos(a) * d, math.sin(a) * d
		local h = trng:NextNumber(10, 18)
		mapPart({Shape = Enum.PartType.Cylinder, Size = V3(h,1.6,1.6), CFrame = CF(x,h/2,z) * ANG(0,0,PI/2), Color = C3(90,64,40), Material = Enum.Material.Wood})
		for _ = 1, 3 do
			local sz = trng:NextNumber(7, 11)
			mapPart({Shape = Enum.PartType.Ball, Size = V3(sz,sz,sz), CanCollide = false,
				CFrame = CF(x + trng:NextNumber(-2.5,2.5), h + trng:NextNumber(-1,3), z + trng:NextNumber(-2.5,2.5)),
				Color = C3(50 + trng:NextInteger(0,20), 95 + trng:NextInteger(0,25), 38), Material = Enum.Material.Grass})
		end
	end
end

