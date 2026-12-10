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

------------------------------------------------------------
-- ZOMBIES
------------------------------------------------------------
local enemies, towers = {}, {}
local baseHealth = CONFIG.BaseHealth
local match = {running = false, ending = false}

local function buildZombie(def)
	local s = def.Scale
	local model = Instance.new("Model")
	model.Name = def.Name
	local entries, limbs = {}, {}
	local function P(x, y, z, rx, ry, rz)
		return CF(x * s, y * s, z * s) * ANG(rx or 0, ry or 0, rz or 0)
	end
	local function add(name, size, color, pivot, post, amp, phase)
		local p = newPart({Name = name, Size = size * s, Color = color, Parent = model})
		local e = {part = p, pivot = pivot, post = post or CFrame.identity, amp = amp or 0, phase = phase or 0}
		table.insert(entries, e)
		limbs[name] = e
		return e
	end
	local fat = def.Fat or 1
	local arms = def.Arms or def.Skin
	if def.Crawl then
		add("Torso", V3(2,2,1), def.Shirt, P(0,0.75,0, -PI/2,0,0))
		add("Head", V3(2,1,1), def.Skin, P(0,1,-1.6, 0.4,0,0))
		add("LArm", V3(1,2,1), arms, P(-1.5,0.9,-0.9, PI/2,0,0), CF(0,-0.7*s,0), 0.6, 0)
		add("RArm", V3(1,2,1), arms, P(1.5,0.9,-0.9, PI/2,0,0), CF(0,-0.7*s,0), 0.6, PI)
		add("LLeg", V3(1,2,1), def.Pants, P(-0.5,0.5,1, -PI/2,0,0), CF(0,-1*s,0), 0.15, PI)
		add("RLeg", V3(1,2,1), def.Pants, P(0.5,0.5,1, -PI/2,0,0), CF(0,-1*s,0), 0.15, 0)
	else
		add("Torso", V3(2*fat,2,fat), def.Shirt, P(0,3,0, 0.12,0,0))
		add("Head", V3(2,1,1), def.Skin, P(0,4.5,-0.15, 0.25,0,0.15))
		add("LArm", V3(1,2,1), arms, P(-(fat+0.5),3.6,0, rad(80),0,0), CF(0,-0.6*s,0), 0.12, 0)
		add("RArm", V3(1,2,1), arms, P(fat+0.5,3.6,0, rad(80),0,0), CF(0,-0.6*s,0), 0.12, PI)
		add("LLeg", V3(1,2,1), def.Pants, P(-0.5*fat,2,0), CF(0,-1*s,0), 0.55, 0)
		add("RLeg", V3(1,2,1), def.Pants, P(0.5*fat,2,0), CF(0,-1*s,0), 0.55, PI)
	end
	local mesh = Instance.new("SpecialMesh")
	mesh.MeshType = Enum.MeshType.Head
	mesh.Scale = V3(1.25,1.25,1.25)
	mesh.Parent = limbs.Head.part
	local head = limbs.Head
	for _, x in ipairs({-0.25, 0.25}) do
		local p = newPart({Size = V3(0.18,0.12,0.05) * s, Color = def.Eyes or C3(255,230,80), Material = Enum.Material.Neon, Parent = model})
		table.insert(entries, {part = p, pivot = head.pivot, post = CF(x*s, 0.12*s, -0.6*s), amp = 0, phase = 0})
	end
	for _, ex in ipairs(def.Extras or {}) do
		local at = limbs[ex[1]]
		local off = ex[3]
		local p = newPart({Size = ex[2] * s, Color = ex[4], Parent = model,
			Shape = ex[5] and Enum.PartType[ex[5]] or Enum.PartType.Block,
			Material = ex[6] and Enum.Material[ex[6]] or Enum.Material.SmoothPlastic})
		table.insert(entries, {part = p, pivot = at.pivot, post = at.post * (CF(off.Position * s) * off.Rotation), amp = at.amp, phase = at.phase})
	end
	local torso = limbs.Torso.part
	if def.Glow then
		local l = Instance.new("PointLight")
		l.Color, l.Range, l.Brightness = def.Glow, 10 * s, 2
		l.Parent = torso
	end
	local blood = Instance.new("ParticleEmitter")
	blood.Rate = 0
	blood.Color = ColorSequence.new(C3(120,10,10))
	blood.Size = NumberSequence.new(0.25 * s, 0.05)
	blood.Lifetime = NumberRange.new(0.3, 0.5)
	blood.Speed = NumberRange.new(6, 10)
	blood.SpreadAngle = Vector2.new(60, 60)
	blood.Acceleration = V3(0, -40, 0)
	blood.Parent = torso
	-- health bar
	local big = def.Boss or def.MiniBoss
	local bb = Instance.new("BillboardGui")
	bb.Size = UDim2.new(big and 8 or 3, 0, big and 1.2 or 0.35, 0)
	bb.StudsOffsetWorldSpace = V3(0, 1.3 * s + (big and 1 or 0), 0)
	bb.AlwaysOnTop = true
	bb.MaxDistance = 250
	bb.LightInfluence = 0
	bb.Parent = head.part
	local bar = Instance.new("Frame")
	bar.BackgroundColor3 = C3(20,20,20)
	bar.BorderSizePixel = 0
	bar.Size = big and UDim2.new(1,0,0.4,0) or UDim2.new(1,0,1,0)
	bar.Position = big and UDim2.new(0,0,0.6,0) or UDim2.new()
	bar.Parent = bb
	local fill = Instance.new("Frame")
	fill.Size = UDim2.new(1,0,1,0)
	fill.BackgroundColor3 = C3(80,220,80)
	fill.BorderSizePixel = 0
	fill.Parent = bar
	if big then
		local t = Instance.new("TextLabel")
		t.Size = UDim2.new(1,0,0.6,0)
		t.BackgroundTransparency = 1
		t.Text = def.Title
		t.TextScaled = true
		t.Font = Enum.Font.GothamBlack
		t.TextColor3 = def.Boss and C3(255,70,50) or C3(255,170,50)
		t.TextStrokeTransparency = 0
		t.Parent = bb
	end
	return model, entries, fill, torso, blood
end

local function poseEnemy(e, parts, cfs)
	local pos, dir = pathAt(e.dist)
	pos += dir:Cross(Vector3.yAxis) * e.lane
	e.pos = pos
	local root = CFrame.lookAt(pos, pos + dir)
	for _, en in ipairs(e.entries) do
		local cf = root * en.pivot
		if en.amp ~= 0 then cf *= ANG(en.amp * math.sin(e.t + en.phase), 0, 0) end
		cf *= en.post
		if parts then
			table.insert(parts, en.part)
			table.insert(cfs, cf)
		else
			en.part.CFrame = cf
		end
	end
end

local function spawnEnemy(name)
	local def = CONFIG.Zombies[name]
	local model, entries, fill, torso, blood = buildZombie(def)
	local e = {def = def, model = model, entries = entries, fill = fill, torso = torso, blood = blood,
		hp = def.Health, maxHp = def.Health, dist = 0, t = math.random() * 6, alive = true,
		lane = (def.Boss or def.MiniBoss) and 0 or (math.random() - 0.5) * 3}
	poseEnemy(e)
	model.Parent = enemiesFolder
	table.insert(enemies, e)
	return e
end

local function giveCash(plr, amt)
	if plr and plr.Parent then
		plr:SetAttribute("Cash", (plr:GetAttribute("Cash") or 0) + amt)
	end
end

local function killEnemy(e, killer)
	e.alive = false
	giveCash(killer, e.def.Bounty)
	local bb = e.model:FindFirstChildWhichIsA("BillboardGui", true)
	if bb then bb:Destroy() end
	local torso = e.torso
	for _, en in ipairs(e.entries) do
		if en.part ~= torso then
			local w = Instance.new("WeldConstraint")
			w.Part0, w.Part1 = torso, en.part
			w.Parent = en.part
		end
	end
	for _, en in ipairs(e.entries) do
		en.part.Anchored = false
		en.part.CanCollide = true
	end
	local _, dir = pathAt(e.dist)
	torso.AssemblyLinearVelocity = -dir * 8 + V3(0, 6, 0)
	torso.AssemblyAngularVelocity = dir:Cross(Vector3.yAxis) * 4
	Debris:AddItem(e.model, 3)
end

local function damageEnemy(e, dmg, plr)
	if not e.alive then return end
	e.hp -= dmg
	e.blood:Emit(3)
	local f = math.clamp(e.hp / e.maxHp, 0, 1)
	e.fill.Size = UDim2.new(f, 0, 1, 0)
	e.fill.BackgroundColor3 = Color3.fromHSV(0.33 * f, 0.85, 0.9)
	if e.hp <= 0 then killEnemy(e, plr) end
end

local function flatDist(a, b)
	return V3(a.X - b.X, 0, a.Z - b.Z).Magnitude
end

------------------------------------------------------------
-- TOWERS
------------------------------------------------------------
local function buildTowerModel(tw)
	local keepCF = tw.model and tw.model:GetPivot()
	if tw.model then tw.model:Destroy() end
	if not keepCF then
		local nearest, best = PATH[1], math.huge
		for _, sg in ipairs(segs) do
			local t = math.clamp((tw.pos - sg.a):Dot(sg.dir), 0, sg.len)
			local p = sg.a + sg.dir * t
			if (p - tw.pos).Magnitude < best then best, nearest = (p - tw.pos).Magnitude, p end
		end
		keepCF = CFrame.lookAt(tw.pos, V3(nearest.X, tw.pos.Y, nearest.Z))
	end
	local lv = CONFIG.Towers[tw.type].Levels[tw.level]
	local m = Instance.new("Model")
	m.Name = tw.id
	local base = CF(tw.pos)
	local isRobber = tw.type == "Robber"
	local body = (lv.AllBlack or not isRobber) and C3(17,17,17) or C3(150,150,150)
	local function part(props) props.Parent = m; return newPart(props) end
	local function at(x, y, z) return base * CF(x, y, z) end
	local function limb(a, b, thick, color)
		local dir = b - a
		local up = math.abs(dir.Unit.Y) > 0.98 and Vector3.zAxis or Vector3.yAxis
		return part({Size = V3(thick, thick, dir.Magnitude), CFrame = base * CFrame.lookAt((a + b) / 2, b, up), Color = color})
	end
	part({Shape = Enum.PartType.Cylinder, Size = V3(0.5,3.6,3.6), CFrame = at(0,0.25,0) * ANG(0,0,PI/2), Color = C3(70,70,70), Material = Enum.Material.Concrete})
	limb(V3(-0.55,0.5,0.1), V3(-0.15,2.8,0), 0.3, body)
	limb(V3(0.55,0.5,-0.1), V3(0.15,2.8,0), 0.3, body)
	limb(V3(0,2.75,0), V3(0,4.9,0), 0.38, body)
	part({Shape = Enum.PartType.Ball, Size = V3(1.3,1.3,1.3), CFrame = at(0,5.55,0), Color = body})
	local rHand = V3(0.3,4.55,-1.75)
	local lHand = lv.Dual and V3(-0.55,4.55,-1.75) or V3(0.1,4.45,-1.55)
	limb(V3(0.15,4.7,0), rHand, 0.25, body)
	limb(V3(-0.15,4.7,0), lHand, 0.25, body)
	local muzzles = {}
	local function gun(hand, deagle)
		local slide = deagle and (lv.AllBlack and C3(25,25,25) or C3(170,170,175)) or C3(25,25,25)
		local L = deagle and 1.25 or 0.85
		local W = deagle and 0.28 or 0.22
		local H = deagle and 0.36 or 0.28
		part({Size = V3(W,H,L), CFrame = at(hand.X, hand.Y + 0.2, hand.Z - L/2 + 0.15), Color = slide, Material = Enum.Material.Metal})
		part({Size = V3(W*0.9,0.5,0.28), CFrame = at(hand.X, hand.Y - 0.05, hand.Z + 0.05) * ANG(rad(-15),0,0), Color = C3(20,20,20), Material = Enum.Material.Metal})
		local mz = part({Size = V3(0.1,0.1,0.1), Transparency = 1, CFrame = at(hand.X, hand.Y + 0.2, hand.Z - L + 0.1)})
		local light = Instance.new("PointLight")
		light.Color, light.Range, light.Brightness, light.Enabled = C3(255,180,80), 10, 5, false
		light.Parent = mz
		table.insert(muzzles, mz)
	end
	if isRobber then
		gun(rHand, true)
		if lv.Dual then gun(lHand, true) end
		local black = C3(17,17,17)
		part({Shape = Enum.PartType.Ball, Size = V3(1.36,1.36,1.36), CFrame = at(0,5.85,0), Color = black, Material = Enum.Material.Fabric})
		part({Shape = Enum.PartType.Cylinder, Size = V3(0.28,1.34,1.34), CFrame = at(0,5.5,0) * ANG(0,0,PI/2), Color = black, Material = Enum.Material.Fabric})
		for _, x in ipairs({-0.22, 0.22}) do
			part({Size = V3(0.2,0.1,0.05), CFrame = at(x,5.5,-0.68), Color = C3(240,240,240), Material = Enum.Material.Neon})
		end
		local bag = lv.AllBlack and black or C3(150,120,70)
		part({Shape = Enum.PartType.Ball, Size = V3(1.3,1.3,1.3), CFrame = at(0,4,0.7), Color = bag, Material = Enum.Material.Fabric})
		part({Shape = Enum.PartType.Ball, Size = V3(0.4,0.4,0.4), CFrame = at(0,4.7,0.7), Color = bag, Material = Enum.Material.Fabric})
	else
		gun(rHand, false)
	end
	newPart({Name = "Hitbox", Size = V3(3.2,6.6,3.2), CFrame = at(0,3.3,0), Transparency = 1, CanQuery = true, Parent = m})
	m.WorldPivot = base
	m:SetAttribute("TowerId", tw.id)
	m:SetAttribute("Type", tw.type)
	m:SetAttribute("Level", tw.level)
	m:SetAttribute("Owner", tw.owner.UserId)
	m:SetAttribute("OwnerName", tw.owner.Name)
	m:SetAttribute("Spent", tw.spent)
	m:SetAttribute("AbilityReady", tw.abilityReady)
	m.Parent = towersFolder
	m:PivotTo(keepCF)
	tw.model, tw.muzzles, tw.gun = m, muzzles, 1
end

local function findTarget(tw, lv)
	local r = lv.Range * CONFIG.RangeScale
	local best
	for _, e in ipairs(enemies) do
		if e.alive and flatDist(e.pos, tw.pos) <= r and (not best or e.dist > best.dist) then best = e end
	end
	return best
end

local function shoot(tw, lv, target)
	local tp = target.torso.Position
	if flatDist(tp, tw.pos) > 0.1 then
		tw.model:PivotTo(CFrame.lookAt(tw.pos, V3(tp.X, tw.pos.Y, tp.Z)))
	end
	tw.gun = (tw.gun % #tw.muzzles) + 1
	local muzzle = tw.muzzles[tw.gun]
	local from = muzzle.Position
	local tracer = newPart({Size = V3(0.07,0.07,(tp - from).Magnitude), CFrame = CFrame.lookAt((from + tp) / 2, tp),
		Color = C3(255,214,120), Material = Enum.Material.Neon, Transparency = 0.2, CastShadow = false, Parent = fxFolder})
	Debris:AddItem(tracer, 0.05)
	local flash = newPart({Shape = Enum.PartType.Ball, Size = V3(0.6,0.6,0.6), CFrame = CF(from),
		Color = C3(255,190,80), Material = Enum.Material.Neon, CastShadow = false, Parent = fxFolder})
	Debris:AddItem(flash, 0.04)
	local light = muzzle:FindFirstChildOfClass("PointLight")
	if light then
		light.Enabled = true
		task.delay(0.05, function() if light.Parent then light.Enabled = false end end)
	end
	damageEnemy(target, lv.Damage, tw.owner)
end

local function throwBags(tw, lv)
	local mb = CONFIG.MoneyBags
	local r = lv.Range * CONFIG.RangeScale
	local list = {}
	for _, e in ipairs(enemies) do
		if e.alive and flatDist(e.pos, tw.pos) <= r then table.insert(list, e) end
	end
	if #list == 0 then return end
	table.sort(list, function(a, b) return a.hp > b.hp end)
	tw.abilityReady = workspace:GetServerTimeNow() + mb.Cooldown
	tw.model:SetAttribute("AbilityReady", tw.abilityReady)
	for i = 1, mb.Count do
		local target = list[((i - 1) % #list) + 1]
		task.delay((i - 1) * 0.15, function()
			local bag = newPart({Shape = Enum.PartType.Ball, Size = V3(1.3,1.3,1.3), Color = C3(150,120,70), Material = Enum.Material.Fabric, Parent = fxFolder})
			local gui = Instance.new("BillboardGui")
			gui.Size = UDim2.new(1.5,0,1.5,0)
			gui.AlwaysOnTop = true
			gui.Parent = bag
			local tl = Instance.new("TextLabel")
			tl.Size = UDim2.fromScale(1,1)
			tl.BackgroundTransparency = 1
			tl.Text = "$"
			tl.TextScaled = true
			tl.Font = Enum.Font.GothamBlack
			tl.TextColor3 = C3(60,200,60)
			tl.Parent = gui
			local start = tw.pos + V3(0,6,0)
			local goal = start
			local t0, flight = 0, 0.7
			while t0 < flight do
				t0 += RunService.Heartbeat:Wait()
				local a = math.min(t0 / flight, 1)
				goal = target.pos + V3(0, 2 * target.def.Scale, 0)
				bag.CFrame = CF(start:Lerp(goal, a) + V3(0, math.sin(a * PI) * 8, 0))
			end
			bag:Destroy()
			if target.alive then damageEnemy(target, mb.Damage, tw.owner) end
			local poof = newPart({Shape = Enum.PartType.Ball, Size = V3(4,4,4), CFrame = CF(goal), Color = C3(80,200,80),
				Material = Enum.Material.Neon, Transparency = 0.5, CastShadow = false, Parent = fxFolder})
			Debris:AddItem(poof, 0.15)
		end)
	end
end

------------------------------------------------------------
-- MAIN LOOP (moves zombies, towers shoot)
------------------------------------------------------------
RunService.Heartbeat:Connect(function(dt)
	if #enemies > 0 then
		local parts, cfs = {}, {}
		local i = 1
		while i <= #enemies do
			local e = enemies[i]
			if not e.alive then
				table.remove(enemies, i)
			else
				e.dist += e.def.Speed * dt
				e.t += dt * e.def.Speed * 1.4 / e.def.Scale
				if e.dist >= pathLen then
					e.alive = false
					e.model:Destroy()
					baseHealth = math.max(0, baseHealth - e.def.Damage)
					remotes:SetAttribute("BaseHealth", baseHealth)
					table.remove(enemies, i)
				else
					poseEnemy(e, parts, cfs)
					i += 1
				end
			end
		end
		if #parts > 0 then
			workspace:BulkMoveTo(parts, cfs, Enum.BulkMoveMode.FireCFrameChanged)
		end
	end
	local now = workspace:GetServerTimeNow()
	for _, tw in pairs(towers) do
		tw.cd -= dt
		if tw.cd <= 0 then
			local lv = CONFIG.Towers[tw.type].Levels[tw.level]
			local target = findTarget(tw, lv)
			if target then
				tw.cd = lv.FireRate
				shoot(tw, lv, target)
				if lv.Ability and now >= tw.abilityReady then throwBags(tw, lv) end
			end
		end
	end
end)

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
