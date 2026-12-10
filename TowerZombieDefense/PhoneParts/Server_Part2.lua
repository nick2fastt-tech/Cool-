-- PART 2 of 4 (SERVER). Paste UNDER Part 1, same Script.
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

