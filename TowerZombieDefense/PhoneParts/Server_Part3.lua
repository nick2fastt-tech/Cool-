-- PART 3 of 4 (SERVER). Paste UNDER Part 2, same Script.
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

