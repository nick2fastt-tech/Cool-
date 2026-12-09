--[[
	TRACK & FIELD  —  single-script world builder (Roblox / Luau)

	HOW TO USE
	  1. Open Roblox Studio, create a new place (any template).
	  2. In the Explorer, right-click ServerScriptService > Insert Object > Script.
	  3. Paste this whole file into the Script.
	  4. Press Play. You spawn on a bright red 400 m outdoor track surrounded by grass.

	The track follows the standard IAAF layout:
	  - two 84.39 m straights, inner curve radius 36.5 m
	  - 8 lanes, 1.22 m each, measured so lane 1 is ~400 m
	Scale: 1 metre = 2.8 studs (a Roblox character is ~5 studs tall ≈ 1.8 m).
]]

---------------------------------------------------------------------
-- SETTINGS
---------------------------------------------------------------------
local S          = 2.8               -- studs per metre
local STRAIGHT   = 84.39 * S         -- length of each straight
local R_IN       = 36.5 * S          -- inner edge radius of the curves
local LANES      = 8
local LANE_W     = 1.22 * S
local R_OUT      = R_IN + LANES * LANE_W
local TRACK_W    = R_OUT - R_IN
local R_MID      = (R_IN + R_OUT) / 2
local SEGMENTS   = 120               -- pieces per curve (smoothness)

local GROUND_Y   = 0                 -- ground part centre (top at 0.5)
local TRACK_TOP  = 0.7
local TRACK_THK  = 0.4
local LINE_THK   = 0.05
local LINE_W     = 0.05 * S * 2      -- painted lane line width
local GROUND_SZ  = 1400

-- Bright, saturated palette
local COL_TRACK   = Color3.fromRGB(230, 45, 35)    -- tartan red
local COL_LINE    = Color3.fromRGB(255, 255, 255)
local COL_GRASS_A = Color3.fromRGB(70, 210, 60)
local COL_GRASS_B = Color3.fromRGB(95, 235, 80)
local COL_KERB    = Color3.fromRGB(255, 255, 255)

---------------------------------------------------------------------
-- CLEAN UP + CONTAINER
---------------------------------------------------------------------
local old = workspace:FindFirstChild("Baseplate")
if old then old:Destroy() end
local oldSpawn = workspace:FindFirstChildOfClass("SpawnLocation")
if oldSpawn then oldSpawn:Destroy() end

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

---------------------------------------------------------------------
-- GRASS (mowed stripes)
---------------------------------------------------------------------
local STRIPE = 50
local stripes = math.floor(GROUND_SZ / STRIPE)
for i = 0, stripes - 1 do
	local x = -GROUND_SZ / 2 + STRIPE / 2 + i * STRIPE
	part({
		Name = "Grass",
		Size = Vector3.new(STRIPE, 1, GROUND_SZ),
		CFrame = CFrame.new(x, GROUND_Y, 0),
		Color = (i % 2 == 0) and COL_GRASS_A or COL_GRASS_B,
		Material = Enum.Material.Grass,
		CastShadow = false,
		Parent = folder("Grass"),
	})
end

---------------------------------------------------------------------
-- GEOMETRY HELPERS
---------------------------------------------------------------------
-- Curve centres: right curve at +X, left curve at -X.
local RIGHT_C = Vector3.new( STRAIGHT / 2, 0, 0)
local LEFT_C  = Vector3.new(-STRAIGHT / 2, 0, 0)

-- A flat piece on an arc: local X = tangent, local Z = radial.
local function arcCFrame(center, radius, theta, y)
	local pos = center + Vector3.new(math.cos(theta) * radius, y, math.sin(theta) * radius)
	return CFrame.new(pos) * CFrame.Angles(0, math.pi / 2 - theta, 0)
end

-- Runs fn(center, theta) for every segment of both curves.
local function eachCurveSegment(fn)
	local d = math.pi / SEGMENTS
	for i = 0, SEGMENTS - 1 do
		-- right curve: -90° .. 90°
		fn(RIGHT_C, -math.pi / 2 + d * (i + 0.5), d)
		-- left curve: 90° .. 270°
		fn(LEFT_C, math.pi / 2 + d * (i + 0.5), d)
	end
end

---------------------------------------------------------------------
-- RED TRACK SURFACE
---------------------------------------------------------------------
local trackY = TRACK_TOP - TRACK_THK / 2

-- straights (home straight at +Z, back straight at -Z)
for _, side in ipairs({ 1, -1 }) do
	part({
		Name = "Straight",
		Size = Vector3.new(STRAIGHT, TRACK_THK, TRACK_W),
		CFrame = CFrame.new(0, trackY, side * R_MID),
		Color = COL_TRACK,
		Material = Enum.Material.Pebble,
		Parent = folder("Track"),
	})
end

-- curves
eachCurveSegment(function(center, theta, d)
	local len = 2 * R_OUT * math.sin(d / 2) + 0.15
	part({
		Name = "Curve",
		Size = Vector3.new(len, TRACK_THK, TRACK_W),
		CFrame = arcCFrame(center, R_MID, theta, trackY),
		Color = COL_TRACK,
		Material = Enum.Material.Pebble,
		Parent = folder("Track"),
	})
end)

---------------------------------------------------------------------
-- LANE LINES (9 boundaries: inner edge, 7 dividers, outer edge)
---------------------------------------------------------------------
local lineY = TRACK_TOP + LINE_THK / 2

for k = 0, LANES do
	local r = R_IN + k * LANE_W
	local w = (k == 0 or k == LANES) and LINE_W * 1.6 or LINE_W

	for _, side in ipairs({ 1, -1 }) do
		part({
			Name = "Line",
			Size = Vector3.new(STRAIGHT, LINE_THK, w),
			CFrame = CFrame.new(0, lineY, side * r),
			Color = COL_LINE,
			CanCollide = false,
			CastShadow = false,
			Parent = folder("Lines"),
		})
	end

	eachCurveSegment(function(center, theta, d)
		part({
			Name = "Line",
			Size = Vector3.new(2 * r * math.sin(d / 2) + 0.05, LINE_THK, w),
			CFrame = arcCFrame(center, r, theta, lineY),
			Color = COL_LINE,
			CanCollide = false,
			CastShadow = false,
			Parent = folder("Lines"),
		})
	end)
end

---------------------------------------------------------------------
-- INNER KERB (raised white rail around the infield)
---------------------------------------------------------------------
local KERB_W, KERB_H = 0.05 * S * 2, 0.8
local kerbR = R_IN - KERB_W / 2
for _, side in ipairs({ 1, -1 }) do
	part({
		Name = "Kerb",
		Size = Vector3.new(STRAIGHT, KERB_H, KERB_W),
		CFrame = CFrame.new(0, TRACK_TOP + KERB_H / 2 - 0.2, side * kerbR),
		Color = COL_KERB,
		Parent = folder("Kerb"),
	})
end
eachCurveSegment(function(center, theta, d)
	part({
		Name = "Kerb",
		Size = Vector3.new(2 * kerbR * math.sin(d / 2) + 0.1, KERB_H, KERB_W),
		CFrame = arcCFrame(center, kerbR, theta, TRACK_TOP + KERB_H / 2 - 0.2),
		Color = COL_KERB,
		Parent = folder("Kerb"),
	})
end)

---------------------------------------------------------------------
-- FINISH LINE + LANE NUMBERS (end of the home straight)
---------------------------------------------------------------------
local FINISH_X = STRAIGHT / 2
part({
	Name = "FinishLine",
	Size = Vector3.new(0.05 * S * 4, LINE_THK * 1.2, TRACK_W),
	CFrame = CFrame.new(FINISH_X, lineY + 0.01, R_MID),
	Color = COL_LINE,
	CanCollide = false,
	CastShadow = false,
	Parent = folder("Markings"),
})

for lane = 1, LANES do
	local z = R_IN + (lane - 0.5) * LANE_W
	local holder = part({
		Name = "Lane" .. lane,
		Size = Vector3.new(LANE_W * 0.9, 0.05, LANE_W * 0.9),
		CFrame = CFrame.new(FINISH_X - LANE_W * 1.2, lineY, z),
		Color = COL_TRACK,
		CanCollide = false,
		CastShadow = false,
		Parent = folder("Markings"),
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
	label.Rotation = 90 -- reads correctly when running toward the finish
	label.Parent = gui
end

---------------------------------------------------------------------
-- SPAWN (start of the home straight, lane 4)
---------------------------------------------------------------------
local spawn = Instance.new("SpawnLocation")
spawn.Anchored = true
spawn.Size = Vector3.new(6, 0.2, 6)
spawn.CFrame = CFrame.new(-STRAIGHT / 2 + 10, TRACK_TOP + 0.1, R_IN + 3.5 * LANE_W)
	* CFrame.Angles(0, -math.pi / 2, 0) -- face down the straight (+X)
spawn.Transparency = 1
spawn.CanCollide = false
spawn.Neutral = true
spawn.Duration = 0
local decal = spawn:FindFirstChildOfClass("Decal")
if decal then decal:Destroy() end
spawn.Parent = world

---------------------------------------------------------------------
-- BRIGHT, SUNNY LIGHTING
---------------------------------------------------------------------
local Lighting = game:GetService("Lighting")
for _, c in ipairs(Lighting:GetChildren()) do
	if c:IsA("PostEffect") or c:IsA("Atmosphere") or c:IsA("Sky") then
		c:Destroy()
	end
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

local sky = Instance.new("Sky")
sky.SunAngularSize = 14
sky.Parent = Lighting

local atmo = Instance.new("Atmosphere")
atmo.Density = 0.25
atmo.Offset = 0.1
atmo.Color = Color3.fromRGB(200, 230, 255)
atmo.Decay = Color3.fromRGB(110, 170, 255)
atmo.Glare = 0.2
atmo.Haze = 0.6
atmo.Parent = Lighting

local cc = Instance.new("ColorCorrectionEffect")
cc.Saturation = 0.35
cc.Contrast = 0.12
cc.Brightness = 0.04
cc.Parent = Lighting

local bloom = Instance.new("BloomEffect")
bloom.Intensity = 0.4
bloom.Size = 24
bloom.Threshold = 1.6
bloom.Parent = Lighting

print(string.format(
	"[TrackAndField] Built 400 m track: lane 1 ≈ %.1f m",
	(2 * STRAIGHT + 2 * math.pi * (R_IN + 0.3 * S)) / S
))
