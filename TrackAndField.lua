--[[
	TRACK & FIELD  (Roblox / Luau)  —  one script, pasted twice

	HOW TO USE
	  1. Open Roblox Studio, create a new place (any template).
	  2. ServerScriptService  > Insert Object > Script       > paste this whole file.
	  3. StarterPlayer > StarterPlayerScripts > Insert Object > LocalScript > paste this SAME file.
	  4. Press Play (or Test > Start with 2+ players to race each other).

	The same code runs as the server half (world, race director) in the Script
	and as the client half (loading screen, controls, animations, HUD) in the LocalScript.

	CONTROLS
	  PC:     spam Q / E  (or G / H). Each tap drives you for 0.15 s, so keep tapping.
	  Mobile: no buttons while racing. Tap the left side of the screen first,
	          then alternate left / right fast.
	  Top speed: 34.9 studs/s. Your character really runs its lane (Humanoid movement).
	  Animations work on standard and custom R15 rigs, and R6.

	RACES
	  First race starts 10 s after the server starts, then 20 s break between races.
	  Events alternate 100 m / 200 m. Everyone in the server races (up to 8 lanes).
]]

local Players           = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService        = game:GetService("RunService")

---------------------------------------------------------------------
-- SHARED SETTINGS / GEOMETRY  (used by both halves)
---------------------------------------------------------------------
local S          = 2.8               -- studs per metre
local STRAIGHT   = 84.39 * S         -- length of each straight
local R_IN       = 36.5 * S          -- inner edge radius of the curves
local LANES      = 8
local LANE_W     = 1.22 * S
local R_OUT      = R_IN + LANES * LANE_W
local TRACK_W    = R_OUT - R_IN
local R_MID      = (R_IN + R_OUT) / 2
local CHUTE      = 20 * S            -- 100 m start extension behind the home straight
local TRACK_TOP  = 0.7
local FINISH_X   = STRAIGHT / 2      -- finish line: end of home straight (+Z side)

local RIGHT_C = Vector3.new( STRAIGHT / 2, 0, 0)
local LEFT_C  = Vector3.new(-STRAIGHT / 2, 0, 0)

local SPLITS = {
	[100] = { 10, 30, 60, 100 },
	[200] = { 10, 30, 60, 100, 150, 200 },
}

-- Measurement line of a lane (0.30 m inside lane 1, 0.20 m inside the others)
local function measureRadius(lane)
	return R_IN + ((lane - 1) * 1.22 + (lane == 1 and 0.3 or 0.2)) * S
end
local function centreRadius(lane)
	return R_IN + (lane - 0.5) * LANE_W
end

-- Position (y = 0) and running direction for a runner in `lane`
-- at `s` metres from the finish line (negative = before the line).
local function pathPoint(event, lane, s)
	local rc, rm, ss = centreRadius(lane), measureRadius(lane), s * S
	if ss >= 0 then -- past the finish: into the top curve
		local th = math.pi / 2 - ss / rm
		return RIGHT_C + Vector3.new(math.cos(th) * rc, 0, math.sin(th) * rc),
			Vector3.new(math.sin(th), 0, -math.cos(th))
	elseif ss >= -STRAIGHT or event == 100 then -- home straight (and 100 m chute)
		return Vector3.new(FINISH_X + ss, 0, rc), Vector3.new(1, 0, 0)
	else -- 200 m: bottom curve before the home straight
		local th = math.pi / 2 + (-STRAIGHT - ss) / rm
		return LEFT_C + Vector3.new(math.cos(th) * rc, 0, math.sin(th) * rc),
			Vector3.new(math.sin(th), 0, -math.cos(th))
	end
end

-- A flat piece on an arc: local X = tangent, local Z = radial.
local function arcCFrame(center, radius, theta, y)
	local pos = center + Vector3.new(math.cos(theta) * radius, y, math.sin(theta) * radius)
	return CFrame.new(pos) * CFrame.Angles(0, math.pi / 2 - theta, 0)
end

local function formatTime(t, decimals)
	if t >= 60 then
		local m = math.floor(t / 60)
		return string.format("%d:%0" .. (3 + decimals) .. "." .. decimals .. "f", m, t - m * 60)
	end
	return string.format("%." .. decimals .. "f", t)
end

local IS_CLIENT = script:IsA("LocalScript")

---------------------------------------------------------------------
---------------------------------------------------------------------
--  SERVER
---------------------------------------------------------------------
---------------------------------------------------------------------
if not IS_CLIENT then
	local PhysicsService = game:GetService("PhysicsService")

	local SEGMENTS  = 120
	local TRACK_THK = 0.4
	local LINE_THK  = 0.05
	local LINE_W    = 0.05 * S * 2
	local GROUND_SZ = 1400

	local COL_TRACK   = Color3.fromRGB(230, 45, 35)
	local COL_LINE    = Color3.fromRGB(255, 255, 255)
	local COL_GRASS_A = Color3.fromRGB(70, 210, 60)
	local COL_GRASS_B = Color3.fromRGB(95, 235, 80)

	-----------------------------------------------------------------
	-- clean up + container
	-----------------------------------------------------------------
	local old = workspace:FindFirstChild("Baseplate")
	if old then old:Destroy() end
	for _, s in ipairs(workspace:GetChildren()) do
		if s:IsA("SpawnLocation") then s:Destroy() end
	end

	local world = Instance.new("Model")
	world.Name = "TrackAndField"
	world.Parent = workspace

	local folders = {}
	local function folder(name)
		if not folders[name] then
			local f = Instance.new("Folder")
			f.Name = name
			f.Parent = world
			folders[name] = f
		end
		return folders[name]
	end

	local function part(props)
		local p = Instance.new("Part")
		p.Anchored = true
		p.TopSurface = Enum.SurfaceType.Smooth
		p.BottomSurface = Enum.SurfaceType.Smooth
		p.Size = props.Size
		p.CFrame = props.CFrame
		p.Color = props.Color
		p.Material = props.Material or Enum.Material.SmoothPlastic
		p.CanCollide = props.CanCollide ~= false
		p.CastShadow = props.CastShadow ~= false
		p.Name = props.Name or "Part"
		p.Parent = props.Parent or world
		return p
	end

	local function eachCurveSegment(fn)
		local d = math.pi / SEGMENTS
		for i = 0, SEGMENTS - 1 do
			fn(RIGHT_C, -math.pi / 2 + d * (i + 0.5), d)
			fn(LEFT_C, math.pi / 2 + d * (i + 0.5), d)
		end
	end

	-----------------------------------------------------------------
	-- grass
	-----------------------------------------------------------------
	local STRIPE = 50
	for i = 0, math.floor(GROUND_SZ / STRIPE) - 1 do
		part({
			Name = "Grass",
			Size = Vector3.new(STRIPE, 1, GROUND_SZ),
			CFrame = CFrame.new(-GROUND_SZ / 2 + STRIPE / 2 + i * STRIPE, 0, 0),
			Color = (i % 2 == 0) and COL_GRASS_A or COL_GRASS_B,
			Material = Enum.Material.Grass,
			CastShadow = false,
			Parent = folder("Grass"),
		})
	end

	-----------------------------------------------------------------
	-- red track (straights, 100 m chute, curves)
	-----------------------------------------------------------------
	local trackY = TRACK_TOP - TRACK_THK / 2
	local function red(size, cf)
		part({ Name = "Track", Size = size, CFrame = cf, Color = COL_TRACK,
			Material = Enum.Material.Pebble, Parent = folder("Track") })
	end
	red(Vector3.new(STRAIGHT, TRACK_THK, TRACK_W), CFrame.new(0, trackY, R_MID))
	red(Vector3.new(STRAIGHT, TRACK_THK, TRACK_W), CFrame.new(0, trackY, -R_MID))
	red(Vector3.new(CHUTE, TRACK_THK, TRACK_W), CFrame.new(-STRAIGHT / 2 - CHUTE / 2, trackY - 0.01, R_MID))
	eachCurveSegment(function(center, theta, d)
		red(Vector3.new(2 * R_OUT * math.sin(d / 2) + 0.15, TRACK_THK, TRACK_W),
			arcCFrame(center, R_MID, theta, trackY))
	end)

	-----------------------------------------------------------------
	-- lane lines
	-----------------------------------------------------------------
	local lineY = TRACK_TOP + LINE_THK / 2
	local function line(size, cf, parentName)
		part({ Name = "Line", Size = size, CFrame = cf, Color = COL_LINE, CanCollide = false,
			CastShadow = false, Parent = folder(parentName or "Lines") })
	end
	for k = 0, LANES do
		local r = R_IN + k * LANE_W
		local w = (k == 0 or k == LANES) and LINE_W * 1.6 or LINE_W
		-- home straight + chute as one long line
		line(Vector3.new(STRAIGHT + CHUTE, LINE_THK, w), CFrame.new(-CHUTE / 2, lineY, r))
		line(Vector3.new(STRAIGHT, LINE_THK, w), CFrame.new(0, lineY, -r))
		eachCurveSegment(function(center, theta, d)
			line(Vector3.new(2 * r * math.sin(d / 2) + 0.05, LINE_THK, w), arcCFrame(center, r, theta, lineY))
		end)
	end

	-----------------------------------------------------------------
	-- inner kerb
	-----------------------------------------------------------------
	local KERB_W, KERB_H = 0.05 * S * 2, 0.8
	local kerbR = R_IN - KERB_W / 2
	local kerbY = TRACK_TOP + KERB_H / 2 - 0.2
	for _, side in ipairs({ 1, -1 }) do
		part({ Name = "Kerb", Size = Vector3.new(STRAIGHT, KERB_H, KERB_W),
			CFrame = CFrame.new(0, kerbY, side * kerbR), Color = COL_LINE, Parent = folder("Kerb") })
	end
	eachCurveSegment(function(center, theta, d)
		part({ Name = "Kerb", Size = Vector3.new(2 * kerbR * math.sin(d / 2) + 0.1, KERB_H, KERB_W),
			CFrame = arcCFrame(center, kerbR, theta, kerbY), Color = COL_LINE, Parent = folder("Kerb") })
	end)

	-----------------------------------------------------------------
	-- finish line, 100 m start line, staggered 200 m start lines, lane numbers
	-----------------------------------------------------------------
	line(Vector3.new(0.6, LINE_THK * 1.2, TRACK_W), CFrame.new(FINISH_X, lineY + 0.01, R_MID), "Markings")
	line(Vector3.new(0.45, LINE_THK * 1.2, TRACK_W), CFrame.new(FINISH_X - 100 * S, lineY + 0.01, R_MID), "Markings")
	for lane = 1, LANES do
		local th = math.pi / 2 + (200 - 84.39) * S / measureRadius(lane)
		line(Vector3.new(0.45, LINE_THK * 1.2, LANE_W), arcCFrame(LEFT_C, centreRadius(lane), th, lineY + 0.01), "Markings")
	end

	for lane = 1, LANES do
		local holder = part({
			Name = "Lane" .. lane,
			Size = Vector3.new(LANE_W * 0.9, 0.05, LANE_W * 0.9),
			CFrame = CFrame.new(FINISH_X - LANE_W * 1.2, lineY, centreRadius(lane)),
			Color = COL_TRACK, CanCollide = false, CastShadow = false, Parent = folder("Markings"),
		})
		holder.Transparency = 1
		local gui = Instance.new("SurfaceGui")
		gui.Face = Enum.NormalId.Top
		gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
		gui.PixelsPerStud = 50
		gui.Parent = holder
		local label = Instance.new("TextLabel")
		label.Size = UDim2.fromScale(1, 1)
		label.BackgroundTransparency = 1
		label.Text = tostring(lane)
		label.TextScaled = true
		label.Font = Enum.Font.GothamBlack
		label.TextColor3 = COL_LINE
		label.Rotation = 90
		label.Parent = gui
	end

	-----------------------------------------------------------------
	-- finish-line race clock (digital timing board)
	-----------------------------------------------------------------
	local clockModel = Instance.new("Model")
	clockModel.Name = "Clock"
	clockModel.Parent = world
	local clockPos = Vector3.new(FINISH_X + 4 * S, 9, R_OUT + 2.2 * S)
	local board = part({
		Name = "Board",
		Size = Vector3.new(16, 6, 1),
		CFrame = CFrame.lookAt(clockPos, clockPos + Vector3.new(-1, 0, 0)), -- faces the runners
		Color = Color3.fromRGB(15, 15, 20),
		Parent = clockModel,
	})
	for _, dz in ipairs({ -6, 6 }) do
		part({ Name = "Post", Size = Vector3.new(0.8, 9, 0.8),
			CFrame = CFrame.new(clockPos.X, 4.5, clockPos.Z + dz), Color = Color3.fromRGB(30, 30, 35), Parent = clockModel })
	end
	for _, face in ipairs({ Enum.NormalId.Front, Enum.NormalId.Back }) do
		local gui = Instance.new("SurfaceGui")
		gui.Name = "Display" .. face.Name
		gui.Face = face
		gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
		gui.PixelsPerStud = 40
		gui.LightInfluence = 0
		gui.Parent = board
		local stripe = Instance.new("Frame")
		stripe.Size = UDim2.new(1, 0, 0.12, 0)
		stripe.BackgroundColor3 = Color3.fromRGB(0, 90, 200)
		stripe.BorderSizePixel = 0
		stripe.Parent = gui
		local ev = Instance.new("TextLabel")
		ev.Name = "Event"
		ev.Size = UDim2.new(0.3, 0, 0.2, 0)
		ev.Position = UDim2.new(0.03, 0, 0.15, 0)
		ev.BackgroundTransparency = 1
		ev.TextScaled = true
		ev.Font = Enum.Font.GothamBold
		ev.TextColor3 = Color3.fromRGB(255, 255, 255)
		ev.TextXAlignment = Enum.TextXAlignment.Left
		ev.Text = ""
		ev.Parent = gui
		local t = Instance.new("TextLabel")
		t.Name = "Time"
		t.Size = UDim2.new(0.94, 0, 0.62, 0)
		t.Position = UDim2.new(0.03, 0, 0.34, 0)
		t.BackgroundTransparency = 1
		t.TextScaled = true
		t.Font = Enum.Font.Code
		t.TextColor3 = Color3.fromRGB(255, 220, 60)
		t.TextXAlignment = Enum.TextXAlignment.Right
		t.Text = "0.00"
		t.Parent = gui
	end

	-----------------------------------------------------------------
	-- spawn (infield)
	-----------------------------------------------------------------
	local spawn = Instance.new("SpawnLocation")
	spawn.Anchored = true
	spawn.Size = Vector3.new(8, 0.2, 8)
	spawn.CFrame = CFrame.new(0, 0.6, R_IN * 0.6)
	spawn.Transparency = 1
	spawn.CanCollide = false
	spawn.Neutral = true
	spawn.Duration = 0
	local decal = spawn:FindFirstChildOfClass("Decal")
	if decal then decal:Destroy() end
	spawn.Parent = world

	-----------------------------------------------------------------
	-- bright lighting
	-----------------------------------------------------------------
	local Lighting = game:GetService("Lighting")
	for _, c in ipairs(Lighting:GetChildren()) do
		if c:IsA("PostEffect") or c:IsA("Atmosphere") or c:IsA("Sky") then c:Destroy() end
	end
	Lighting.ClockTime = 13
	Lighting.GeographicLatitude = 35
	Lighting.Brightness = 3
	Lighting.Ambient = Color3.fromRGB(120, 120, 130)
	Lighting.OutdoorAmbient = Color3.fromRGB(170, 170, 180)
	Lighting.EnvironmentDiffuseScale = 1
	Lighting.EnvironmentSpecularScale = 0.5
	Lighting.GlobalShadows = true
	Lighting.ShadowSoftness = 0.3
	local sky = Instance.new("Sky"); sky.SunAngularSize = 14; sky.Parent = Lighting
	local atmo = Instance.new("Atmosphere")
	atmo.Density, atmo.Offset, atmo.Glare, atmo.Haze = 0.25, 0.1, 0.2, 0.6
	atmo.Color = Color3.fromRGB(200, 230, 255)
	atmo.Decay = Color3.fromRGB(110, 170, 255)
	atmo.Parent = Lighting
	local cc = Instance.new("ColorCorrectionEffect")
	cc.Saturation, cc.Contrast, cc.Brightness = 0.35, 0.12, 0.04
	cc.Parent = Lighting
	local bloom = Instance.new("BloomEffect")
	bloom.Intensity, bloom.Size, bloom.Threshold = 0.4, 24, 1.6
	bloom.Parent = Lighting

	-----------------------------------------------------------------
	-- runners don't collide with each other
	-----------------------------------------------------------------
	pcall(function()
		PhysicsService:RegisterCollisionGroup("Runners")
		PhysicsService:CollisionGroupSetCollidable("Runners", "Runners", false)
	end)
	local function tagPart(p)
		if p:IsA("BasePart") then p.CollisionGroup = "Runners" end
	end
	local function onCharacter(char)
		for _, d in ipairs(char:GetDescendants()) do tagPart(d) end
		char.DescendantAdded:Connect(tagPart)
	end
	local function onPlayer(p)
		p.CharacterAdded:Connect(onCharacter)
		if p.Character then onCharacter(p.Character) end
	end
	Players.PlayerAdded:Connect(onPlayer)
	for _, p in ipairs(Players:GetPlayers()) do onPlayer(p) end

	-----------------------------------------------------------------
	-- race director
	-----------------------------------------------------------------
	local remote = Instance.new("RemoteEvent")
	remote.Name = "RaceRemote"
	remote.Parent = ReplicatedStorage

	workspace:SetAttribute("RaceGo", 0)
	workspace:SetAttribute("RaceWinner", 0)
	workspace:SetAttribute("RaceEvent", 100)

	local current = nil -- { event, racers = {[player] = lane}, finished = {[player] = time} }

	remote.OnServerEvent:Connect(function(plr, kind, t)
		if kind ~= "finished" or type(t) ~= "number" or t ~= t or t <= 0 or t > 120 then return end
		if not current or not current.racers[plr] or current.finished[plr] then return end
		current.finished[plr] = t
		local char = plr.Character
		if char then
			char:SetAttribute("Pose", "finish")
			char:SetAttribute("FinishAt", workspace:GetServerTimeNow())
		end
		if workspace:GetAttribute("RaceWinner") == 0 then
			workspace:SetAttribute("RaceWinner", t)
		end
	end)

	local LANE_ORDER = { 4, 5, 3, 6, 2, 7, 1, 8 }

	local function setPoseAll(pose)
		for plr in pairs(current.racers) do
			local char = plr.Character
			if char and not current.finished[plr] then char:SetAttribute("Pose", pose) end
		end
	end

	task.spawn(function()
		local nextEvent = 100
		local pause = 10
		while true do
			task.wait(pause)
			pause = 20

			local list = {}
			for _, p in ipairs(Players:GetPlayers()) do
				local c = p.Character
				local h = c and c:FindFirstChildOfClass("Humanoid")
				if h and h.Health > 0 and c:FindFirstChild("HumanoidRootPart") and #list < LANES then
					table.insert(list, p)
				end
			end
			if #list == 0 then
				pause = 10
				repeat task.wait(1) until #Players:GetPlayers() > 0
				continue
			end

			local event = nextEvent
			nextEvent = (event == 100) and 200 or 100
			current = { event = event, racers = {}, finished = {} }
			workspace:SetAttribute("RaceGo", 0)
			workspace:SetAttribute("RaceWinner", 0)
			workspace:SetAttribute("RaceEvent", event)

			for i, p in ipairs(list) do
				local lane = LANE_ORDER[i]
				current.racers[p] = lane
				p.Character:SetAttribute("FinishAt", nil)
				p.Character:SetAttribute("Pose", "marks")
			end
			for _, p in ipairs(Players:GetPlayers()) do
				remote:FireClient(p, "marks", event, current.racers[p])
			end

			task.wait(3.5)
			setPoseAll("set")
			remote:FireAllClients("set")

			task.wait(1.4 + math.random() * 1.0)
			workspace:SetAttribute("RaceGo", workspace:GetServerTimeNow())
			setPoseAll("run")
			remote:FireAllClients("go")

			local timeout = (event == 100) and 25 or 45
			local t0 = os.clock()
			while os.clock() - t0 < timeout do
				local done = true
				for p in pairs(current.racers) do
					if p.Parent and p.Character and not current.finished[p] then done = false break end
				end
				if done then break end
				task.wait(0.25)
			end
			task.wait(4) -- time for finish celebrations

			for p in pairs(current.racers) do
				if p.Character then p.Character:SetAttribute("Pose", "free") end
			end
			remote:FireAllClients("end")
			current = nil
		end
	end)

	print("[TrackAndField] Server ready.")
	return
end

---------------------------------------------------------------------
---------------------------------------------------------------------
--  CLIENT
---------------------------------------------------------------------
---------------------------------------------------------------------
local UserInputService = game:GetService("UserInputService")
local TweenService     = game:GetService("TweenService")
local SoundService     = game:GetService("SoundService")

local player    = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")

---------------------------------------------------------------------
-- white loading screen (3 s)
---------------------------------------------------------------------
do
	local gui = Instance.new("ScreenGui")
	gui.Name = "Loading"
	gui.IgnoreGuiInset = true
	gui.ResetOnSpawn = false
	gui.DisplayOrder = 1000
	gui.Parent = playerGui

	local bg = Instance.new("Frame")
	bg.Size = UDim2.fromScale(1, 1)
	bg.BackgroundColor3 = Color3.new(1, 1, 1)
	bg.BorderSizePixel = 0
	bg.Parent = gui

	local barBack = Instance.new("Frame")
	barBack.AnchorPoint = Vector2.new(0.5, 0.5)
	barBack.Position = UDim2.fromScale(0.5, 0.6)
	barBack.Size = UDim2.new(0.3, 0, 0, 6)
	barBack.BackgroundColor3 = Color3.fromRGB(230, 230, 230)
	barBack.BorderSizePixel = 0
	barBack.Parent = bg

	local fill = Instance.new("Frame")
	fill.Size = UDim2.fromScale(0, 1)
	fill.BackgroundColor3 = Color3.fromRGB(230, 45, 35)
	fill.BorderSizePixel = 0
	fill.Parent = barBack

	task.spawn(function()
		TweenService:Create(fill, TweenInfo.new(3, Enum.EasingStyle.Linear), { Size = UDim2.fromScale(1, 1) }):Play()
		task.wait(3)
		local fade = TweenInfo.new(0.4)
		TweenService:Create(bg, fade, { BackgroundTransparency = 1 }):Play()
		TweenService:Create(barBack, fade, { BackgroundTransparency = 1 }):Play()
		TweenService:Create(fill, fade, { BackgroundTransparency = 1 }):Play()
		task.wait(0.45)
		gui:Destroy()
	end)
end

---------------------------------------------------------------------
-- HUD: reaction time + splits (white text only)
---------------------------------------------------------------------
local hud = Instance.new("ScreenGui")
hud.Name = "RaceHUD"
hud.ResetOnSpawn = false
hud.Parent = playerGui

local info = Instance.new("TextLabel")
info.BackgroundTransparency = 1
info.Position = UDim2.new(0, 24, 0.3, 0)
info.Size = UDim2.new(0, 320, 0, 300)
info.Font = Enum.Font.GothamBold
info.TextSize = 26
info.TextColor3 = Color3.new(1, 1, 1)
info.TextStrokeTransparency = 0.5
info.TextXAlignment = Enum.TextXAlignment.Left
info.TextYAlignment = Enum.TextYAlignment.Top
info.Text = ""
info.Parent = hud

local lines = {}
local function addLine(s)
	table.insert(lines, s)
	info.Text = table.concat(lines, "\n")
end
local function clearLines()
	lines = {}
	info.Text = ""
end

---------------------------------------------------------------------
-- starter voice (text-to-speech, with beep fallback)
---------------------------------------------------------------------
local voices = {}
pcall(function()
	local out = Instance.new("AudioDeviceOutput")
	out.Parent = SoundService
	for key, text in pairs({ marks = "On your marks", set = "Set", go = "Go!" }) do
		local tts = Instance.new("AudioTextToSpeech")
		tts.Text = text
		tts.VoiceId = "1"
		tts.Parent = SoundService
		local wire = Instance.new("Wire")
		wire.SourceInstance = tts
		wire.TargetInstance = out
		wire.Parent = tts
		voices[key] = tts
	end
end)
task.spawn(function()
	for _, tts in pairs(voices) do
		pcall(function() tts:LoadAsync() end)
	end
end)

local beep = Instance.new("Sound")
beep.SoundId = "rbxasset://sounds/electronicpingshort.wav"
beep.Volume = 1
beep.Parent = SoundService

local function say(key)
	local ok = false
	local tts = voices[key]
	if tts then
		ok = pcall(function()
			tts.TimePosition = 0
			tts:Play()
		end)
	end
	if not ok or key == "go" then
		beep.PlaybackSpeed = (key == "go") and 1 or 0.8
		beep:Play()
	end
end

---------------------------------------------------------------------
-- my race state + controls
-- You really run: the Humanoid walks along your lane at the speed your
-- tapping earns, up to 34.9 studs/s. Distance is read from where you are.
---------------------------------------------------------------------
local remote = ReplicatedStorage:WaitForChild("RaceRemote")

local TOP_SPEED  = 34.9   -- studs/s with perfect tapping (≈ 12.5 m/s)
local ACCEL      = 1.05   -- how fast you approach target speed
local TAP_DRIVE  = 0.15   -- each tap drives you for this long
local CADENCE_WINDOW = 0.5

local race = nil
local controls = nil
task.spawn(function()
	pcall(function()
		controls = require(player:WaitForChild("PlayerScripts"):WaitForChild("PlayerModule")):GetControls()
	end)
end)

-- Mobile on-screen buttons (thumbstick + jump) are hidden while racing:
-- during a race you only tap the screen.
local function setTouchButtons(visible)
	local touchGui = playerGui:FindFirstChild("TouchGui")
	if touchGui then touchGui.Enabled = visible end
end

local function setAnimate(char, enabled)
	local animate = char:FindFirstChild("Animate")
	if animate then animate.Disabled = not enabled end
	if not enabled then
		local hum = char:FindFirstChildOfClass("Humanoid")
		local animator = hum and hum:FindFirstChildOfClass("Animator")
		if animator then
			for _, track in ipairs(animator:GetPlayingAnimationTracks()) do track:Stop(0.1) end
		end
	end
end

-- Track position of a world point for this runner: metres from the finish line.
local function trackS(event, lane, pos)
	local rm = measureRadius(lane)
	if pos.X > FINISH_X then -- past the finish, top curve
		local th = math.atan2(pos.Z - RIGHT_C.Z, pos.X - RIGHT_C.X)
		return (math.pi / 2 - th) * rm / S
	elseif pos.X >= -STRAIGHT / 2 or event == 100 then
		return (pos.X - FINISH_X) / S
	else -- 200 m bottom curve
		local th = math.atan2(pos.Z - LEFT_C.Z, pos.X - LEFT_C.X)
		if th < 0 then th += 2 * math.pi end
		return (-STRAIGHT - (th - math.pi / 2) * rm) / S
	end
end

local function endRace()
	if not race then return end
	local r = race
	race = nil
	if controls then controls:Enable() end
	setTouchButtons(true)
	local char = r.char
	if char and char.Parent and r.hum.Parent then
		r.hum:Move(Vector3.zero)
		r.hum.WalkSpeed = r.oldWalk
		r.hum.JumpPower = r.oldJumpPower
		r.hum.JumpHeight = r.oldJumpHeight
		r.hum.AutoRotate = true
		setAnimate(char, true)
	end
end

local function startRace(event, lane)
	local char = player.Character
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	local hrp = char and char:FindFirstChild("HumanoidRootPart")
	if not (hum and hrp and hum.Health > 0) then return end

	local legs = (hum.RigType == Enum.HumanoidRigType.R15) and hum.HipHeight or 2
	race = {
		char = char, hum = hum, hrp = hrp,
		event = event, lane = lane,
		phase = "marks",
		d = 0, prevD = 0, prevT = 0, v = 0,   -- metres past the start line, studs/s
		started = false, finished = false,
		taps = {}, driveUntil = 0, lastSide = nil,
		splitIdx = 1,
		oldWalk = hum.WalkSpeed, oldJumpPower = hum.JumpPower, oldJumpHeight = hum.JumpHeight,
	}
	if controls then controls:Disable() end
	setTouchButtons(false)
	setAnimate(char, false)
	hum.WalkSpeed = 0
	hum.JumpPower = 0
	hum.JumpHeight = 0
	hum.AutoRotate = false
	hum:Move(Vector3.zero)

	-- step into the blocks-less start, just behind the line
	local pos, dir = pathPoint(event, lane, -event - 0.4)
	pos += Vector3.new(0, TRACK_TOP + hrp.Size.Y / 2 + legs, 0)
	char:PivotTo(CFrame.lookAt(pos, pos + dir))
	hrp.AssemblyLinearVelocity = Vector3.zero
	char:SetAttribute("Pose", "marks")
end

local function tap(side)
	if not race or race.phase ~= "go" or race.finished then return end -- can't run before GO
	if side then -- touch: left first, then alternate
		if race.lastSide == nil and side ~= "L" then return end
		if side == race.lastSide then return end
		race.lastSide = side
	end
	local now = os.clock()
	if not race.started then
		race.started = true
		race.hum.AutoRotate = true
		addLine(string.format("Reaction  %.3f", now - race.goAt))
	end
	race.driveUntil = now + TAP_DRIVE
	table.insert(race.taps, now)
end

local RUN_KEYS = {
	[Enum.KeyCode.Q] = true, [Enum.KeyCode.E] = true,
	[Enum.KeyCode.G] = true, [Enum.KeyCode.H] = true,
}
UserInputService.InputBegan:Connect(function(input, gameProcessed)
	if input.UserInputType == Enum.UserInputType.Touch then
		-- screen taps count anywhere (no buttons to hit while racing)
		local cam = workspace.CurrentCamera
		tap(input.Position.X < cam.ViewportSize.X / 2 and "L" or "R")
	elseif not gameProcessed and input.UserInputType == Enum.UserInputType.Keyboard and RUN_KEYS[input.KeyCode] then
		tap(nil)
	end
end)

remote.OnClientEvent:Connect(function(kind, event, lane)
	if kind == "marks" then
		endRace()
		clearLines()
		say("marks")
		if lane then startRace(event, lane) end
	elseif kind == "set" then
		say("set")
		if race then race.phase = "set" end
	elseif kind == "go" then
		say("go")
		if race then
			race.phase = "go"
			race.goAt = os.clock()
		end
	elseif kind == "end" then
		endRace()
	end
end)

player.CharacterAdded:Connect(function()
	race = nil
	if controls then controls:Enable() end
	setTouchButtons(true)
end)

local function updateRace(dt)
	if not race then return end
	local hrp, hum = race.hrp, race.hum
	if not hrp.Parent or hum.Health <= 0 then endRace() return end

	local now = os.clock()
	local s = trackS(race.event, race.lane, hrp.Position)
	local pathPos, dir = pathPoint(race.event, race.lane, s)

	if race.phase ~= "go" or not race.started then
		hum.WalkSpeed = 0
		hum:Move(Vector3.zero)
		return
	end

	-- speed from tapping
	while race.taps[1] and now - race.taps[1] > CADENCE_WINDOW do table.remove(race.taps, 1) end
	local cadence = #race.taps / CADENCE_WINDOW
	if not race.finished and now < race.driveUntil then
		local target = TOP_SPEED * math.clamp(cadence / 10, 0, 1) ^ 0.7
		local rate = (target > race.v) and ACCEL or 1.5
		race.v += (target - race.v) * math.min(1, rate * dt)
	else
		race.v = math.max(0, race.v - (race.finished and 10 or 17) * dt)
	end

	-- actually run: walk along the lane, steering back to the lane centre
	local toCentre = Vector3.new(pathPos.X - hrp.Position.X, 0, pathPos.Z - hrp.Position.Z)
	local moveDir = dir + toCentre * 0.25
	hum.WalkSpeed = race.v
	hum:Move(race.v > 0.3 and moveDir.Unit or Vector3.zero)

	-- distance, splits and finish from where you really are
	local elapsed = now - race.goAt
	race.prevD, race.d = race.d, s + race.event
	local splits = SPLITS[race.event]
	while splits[race.splitIdx] and race.d >= splits[race.splitIdx] do
		local mark = splits[race.splitIdx]
		local span = race.d - race.prevD
		local f = span > 1e-6 and math.clamp((mark - race.prevD) / span, 0, 1) or 1
		local t = race.prevT + (elapsed - race.prevT) * f
		addLine(string.format("%dm  %s", mark, formatTime(t, 2)))
		race.splitIdx += 1
		if mark == race.event and not race.finished then
			race.finished = true
			remote:FireServer("finished", t)
			race.char:SetAttribute("Pose", "finish")
			race.char:SetAttribute("FinishAt", workspace:GetServerTimeNow())
		end
	end
	race.prevT = elapsed
end

---------------------------------------------------------------------
-- finish-line clock (updated locally every frame)
---------------------------------------------------------------------
local clockLabels, eventLabels = {}, {}
task.spawn(function()
	local board = workspace:WaitForChild("TrackAndField"):WaitForChild("Clock"):WaitForChild("Board")
	for _, name in ipairs({ "DisplayFront", "DisplayBack" }) do
		local g = board:WaitForChild(name)
		table.insert(clockLabels, g:WaitForChild("Time"))
		table.insert(eventLabels, g:WaitForChild("Event"))
	end
end)

local function updateClock()
	local go = workspace:GetAttribute("RaceGo") or 0
	local win = workspace:GetAttribute("RaceWinner") or 0
	local text
	if win > 0 then
		text = formatTime(win, 2)
	elseif go > 0 then
		text = formatTime(math.max(0, workspace:GetServerTimeNow() - go), 1)
	else
		text = "0.00"
	end
	local ev = tostring(workspace:GetAttribute("RaceEvent") or 100) .. "m"
	for _, l in ipairs(clockLabels) do l.Text = text end
	for _, l in ipairs(eventLabels) do l.Text = ev end
end

---------------------------------------------------------------------
-- procedural animations for every character
-- (down start, set, sprint cycle, finish dip, celebration)
---------------------------------------------------------------------
local A = CFrame.Angles
local function P(x, y, z) return CFrame.new(x, y, z) end

-- Finds joints by Motor6D name anywhere in the character, so custom R15 rigs
-- (Rthro, scaled bodies, rigs with extra parts) and classic R6 both work.
local R15_JOINTS = {
	root = "Root", waist = "Waist", neck = "Neck",
	lSh = "LeftShoulder", lEl = "LeftElbow", rSh = "RightShoulder", rEl = "RightElbow",
	lHip = "LeftHip", lKnee = "LeftKnee", rHip = "RightHip", rKnee = "RightKnee",
}
local R6_JOINTS = {
	root = "RootJoint", neck = "Neck",
	lSh = "Left Shoulder", rSh = "Right Shoulder", lHip = "Left Hip", rHip = "Right Hip",
}

local function findJoints(char)
	local byName = {}
	for _, d in ipairs(char:GetDescendants()) do
		if d:IsA("Motor6D") and not byName[d.Name] then byName[d.Name] = d end
	end
	local isR15 = byName.Waist ~= nil or byName.LeftHip ~= nil
	local j = {}
	for key, name in pairs(isR15 and R15_JOINTS or R6_JOINTS) do j[key] = byName[name] end
	return j, not isR15
end

-- All poses are rotations in the parent part's space:
-- X+ swings a limb forward, a negative X on root/waist leans the body forward.
local function poseMarks(k) -- down start, left foot forward, right knee on the ground
	return {
		root = P(0, -1.7 * k, 0.3 * k) * A(-1.0, 0, 0),
		waist = A(-0.25, 0, 0),
		neck = A(0.9, 0, 0),
		lSh = A(1.25, 0, -0.08), rSh = A(1.25, 0, 0.08),
		lHip = A(2.3, 0, 0),  lKnee = A(-2.2, 0, 0),
		rHip = A(1.0, 0, 0),  rKnee = A(-1.5, 0, 0),
	}
end

local function poseSet(k) -- hips up
	return {
		root = P(0, -0.9 * k, 0.4 * k) * A(-1.35, 0, 0),
		waist = A(-0.1, 0, 0),
		neck = A(0.95, 0, 0),
		lSh = A(1.45, 0, -0.08), rSh = A(1.45, 0, 0.08),
		lHip = A(2.25, 0, 0), lKnee = A(-1.6, 0, 0),
		rHip = A(1.1, 0, 0),  rKnee = A(-0.9, 0, 0),
	}
end

local function poseRun(k, amp, ph, lean)
	local s, c = math.sin(ph), math.cos(ph)
	return {
		root = P(0, k * amp * (0.12 * math.abs(c) - 0.2), 0) * A(lean, 0.12 * amp * s, 0),
		waist = A(-0.08 * amp, -0.25 * amp * s, 0),
		neck = A(-lean * 0.7 + 0.08 * amp, 0.13 * amp * s, 0),
		lSh = A(-1.1 * amp * s, 0, -0.1 * amp), rSh = A(1.1 * amp * s, 0, 0.1 * amp),
		lEl = A(1.5 * amp, 0, 0), rEl = A(1.5 * amp, 0, 0),
		lHip = A(1.0 * amp * s, 0, 0), rHip = A(-1.0 * amp * s, 0, 0),
		lKnee = A(-(0.2 * amp + 1.5 * amp * math.max(0, c)), 0, 0),
		rKnee = A(-(0.2 * amp + 1.5 * amp * math.max(0, -c)), 0, 0),
	}
end

local function poseCelebrate(k, t)
	local wave = math.sin(t * 6) * 0.15
	return {
		root = A(0.05, 0, 0),
		neck = A(0.35, 0, 0),
		lSh = A(0, 0, -2.5 - wave), rSh = A(0, 0, 2.5 + wave),
		lEl = A(0.2, 0, 0), rEl = A(0.2, 0, 0),
	}
end

-- R6 animations (no knees or elbows, so straight-limb versions)
local function poseMarksR6(k)
	return {
		root = P(0, -1.3 * k, 0.3 * k) * A(-1.1, 0, 0),
		neck = A(0.9, 0, 0),
		lSh = A(1.1, 0, -0.08), rSh = A(1.1, 0, 0.08),
		lHip = A(2.3, 0, 0), rHip = A(0.2, 0, 0),
	}
end

local function poseSetR6(k)
	return {
		root = P(0, -0.7 * k, 0.3 * k) * A(-1.25, 0, 0),
		neck = A(0.95, 0, 0),
		lSh = A(1.25, 0, -0.08), rSh = A(1.25, 0, 0.08),
		lHip = A(1.95, 0, 0), rHip = A(0.75, 0, 0),
	}
end

local function poseRunR6(k, amp, ph, lean)
	local s, c = math.sin(ph), math.cos(ph)
	return {
		root = P(0, k * amp * (0.1 * math.abs(c) - 0.1), 0) * A(lean, 0.1 * amp * s, 0),
		neck = A(-lean * 0.7, 0, 0),
		lSh = A(-1.3 * amp * s, 0, -0.08 * amp), rSh = A(1.3 * amp * s, 0, 0.08 * amp),
		lHip = A(1.1 * amp * s, 0, 0), rHip = A(-1.1 * amp * s, 0, 0),
	}
end

local POSES = {
	R15 = { marks = poseMarks, set = poseSet, run = poseRun },
	R6  = { marks = poseMarksR6, set = poseSetR6, run = poseRunR6 },
}

local animState = setmetatable({}, { __mode = "k" })
local JOINT_NAMES = { "root", "waist", "neck", "lSh", "lEl", "rSh", "rEl", "lHip", "lKnee", "rHip", "rKnee" }

local function animateCharacter(char, dt)
	local hum = char:FindFirstChildOfClass("Humanoid")
	local hrp = char:FindFirstChild("HumanoidRootPart")
	if not (hum and hrp) then return end

	local st = animState[char]
	if not st then
		st = { cur = {}, phase = 0, speed = 0, active = false, moved = false }
		animState[char] = st
	end
	if not st.joints or not st.joints.root or not st.joints.root.Parent then
		st.joints, st.r6 = findJoints(char)
	end

	-- measured horizontal speed (m/s), works for every player
	local pos = hrp.Position
	if st.lastPos and dt > 0 then
		local inst = (Vector3.new(pos.X, 0, pos.Z) - Vector3.new(st.lastPos.X, 0, st.lastPos.Z)).Magnitude / dt / S
		if inst < 25 then st.speed += (inst - st.speed) * math.min(1, dt * 8) end
	end
	st.lastPos = pos

	local pose = char:GetAttribute("Pose")
	if not pose or pose == "free" then
		if st.active then
			st.active = false
			st.cur = {}
			for _, motor in pairs(st.joints) do motor.Transform = CFrame.new() end
		end
		return
	end
	st.active = true

	local k = (st.r6 and 2 or math.max(hum.HipHeight, 0.5)) / 2
	local poses = st.r6 and POSES.R6 or POSES.R15
	local v = st.speed
	st.phase += dt * 2 * math.pi * (0.9 + 0.14 * v)
	local amp = math.clamp(v / 7, 0, 1)

	local target
	if pose == "marks" then
		st.moved = false
		target = poses.marks(k)
	elseif pose == "set" then
		target = poses.set(k)
	elseif pose == "run" then
		if v > 0.5 then st.moved = true end
		if not st.moved then
			target = poses.set(k)
		else
			target = poses.run(k, amp, st.phase, -0.12 - 0.25 * amp)
		end
	else -- finish
		local since = workspace:GetServerTimeNow() - (char:GetAttribute("FinishAt") or 0)
		if since < 0.6 then -- dip at the line
			target = poses.run(k, amp, st.phase, -0.8)
			target.lSh = A(-0.9, 0, -0.1)
			target.rSh = A(-0.9, 0, 0.1)
		elseif v > 2 then
			target = poses.run(k, amp, st.phase, -0.1)
		else
			target = poseCelebrate(k, since)
		end
	end

	-- R6 has no waist: fold it into the root
	if not st.joints.waist and target.waist then
		target.root = (target.root or CFrame.new()) * target.waist
	end

	local alpha = 1 - math.exp(-dt * 14)
	for _, name in ipairs(JOINT_NAMES) do
		local motor = st.joints[name]
		if motor then
			local cur = (st.cur[name] or CFrame.new()):Lerp(target[name] or CFrame.new(), alpha)
			st.cur[name] = cur
			local r = motor.C0.Rotation
			motor.Transform = r:Inverse() * cur * r
		end
	end
end

---------------------------------------------------------------------
-- main loop (Stepped runs after the Animator, so our joint poses win)
---------------------------------------------------------------------
RunService.Stepped:Connect(function(_, dt)
	updateRace(dt)
	updateClock()
	for _, plr in ipairs(Players:GetPlayers()) do
		local char = plr.Character
		if char and char.Parent then animateCharacter(char, dt) end
	end
end)
