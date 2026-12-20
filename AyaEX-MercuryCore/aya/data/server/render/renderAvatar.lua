-- Aya render script (plain Lua 5.1). The Site substitutes _BASE_URL, _PING_URL,
-- _RENDER_TYPE, _ASSET_ID, _AVATAR_RIG and the _BODY_* colors.
local baseUrl = _BASE_URL
local pingUrl = _PING_URL
local renderType = _RENDER_TYPE
local assetId = _ASSET_ID
-- the user's avatar type, R6 or R15 (Site lib/rigTypes.ts)
local avatarRig = _AVATAR_RIG
local bodyColours = {
	Head = _BODY_HEAD,
	LeftArm = _BODY_LEFT_ARM,
	LeftLeg = _BODY_LEFT_LEG,
	RightArm = _BODY_RIGHT_ARM,
	RightLeg = _BODY_RIGHT_LEG,
	Torso = _BODY_TORSO,
}

local ContentProvider = game:GetService("ContentProvider")
local InsertService = game:GetService("InsertService")
local ThumbnailGenerator = game:GetService("ThumbnailGenerator")

local function post(body)
	-- the proxy relays this to the Site's /api/render/update route
	game:HttpPost(pingUrl, body, true, "text/json")
end

local function upload(result)
	for attempt = 1, 3 do
		local ok, err = pcall(post, result)
		if ok then
			print("[" .. game.JobId .. "] Render uploaded")
			return
		end
		print("[" .. game.JobId .. "] Render upload failed (" .. tostring(err) .. "), attempt " .. attempt)
	end
end

local function applyBodyColours(character)
	-- Apply saved colors after the remote appearance load to avoid relying on its BodyColors asset.
	local colours = character:FindFirstChildOfClass("BodyColors")
	if not colours then
		colours = Instance.new("BodyColors")
		colours.Name = "Body Colors"
	end
	colours.HeadColor = BrickColor.new(bodyColours.Head)
	colours.LeftArmColor = BrickColor.new(bodyColours.LeftArm)
	colours.LeftLegColor = BrickColor.new(bodyColours.LeftLeg)
	colours.RightArmColor = BrickColor.new(bodyColours.RightArm)
	colours.RightLegColor = BrickColor.new(bodyColours.RightLeg)
	colours.TorsoColor = BrickColor.new(bodyColours.Torso)
	colours.Parent = character
end

local ok, err = pcall(function()
	ContentProvider:SetBaseUrl("http://" .. baseUrl .. "/")
	InsertService:SetAssetUrl("http://" .. baseUrl .. "/asset?id=%d")
	InsertService:SetAssetVersionUrl("http://" .. baseUrl .. "/asset?assetversionid=%d")
end)
if not ok then
	error("[" .. game.JobId .. "] Failed to set asset URLs: " .. tostring(err))
end

pcall(function() game:GetService("ScriptContext").ScriptsDisabled = true end)
pcall(post, "Rendering")

print("[" .. game.JobId .. "] Starting " .. tostring(renderType) .. " render for " .. tostring(assetId))

local function setupAvatar(appearancePath)
	local player = game:GetService("Players"):CreateLocalPlayer(0)
	-- Aya picks the rig from the ayaRig parameter
	local rig = avatarRig and "?ayaRig=" .. avatarRig or ""
	player.CharacterAppearance = "http://" .. baseUrl .. appearancePath .. assetId .. rig
	local appearanceLoaded = false
	local appearanceConnection = player.CharacterAppearanceLoaded:connect(function()
		appearanceLoaded = true
	end)
	player:LoadCharacter(false)

	local appearanceDeadline = tick() + 15
	while not appearanceLoaded and tick() < appearanceDeadline do
		wait(0.1)
	end
	appearanceConnection:disconnect()
	if not appearanceLoaded then
		error("Timed out waiting for character appearance")
	end

	local character = player.Character
	if not character then
		return nil, nil
	end
	applyBodyColours(character)

	-- raise the right arm if the character holds gear
	local backpack = player:FindFirstChild("Backpack")
	local gear = backpack and backpack:GetChildren()[1]
	if not gear then
		return character, nil
	end
	gear.Parent = character
	local torso = character:FindFirstChild("Torso")
	local shoulder = torso and torso:FindFirstChild("Right Shoulder")
	if shoulder then
		shoulder.CurrentAngle = math.rad(90)
	end
	return character, shoulder
end
local character, shoulder = setupAvatar("/asset/characterfetch/")
if not character then
	error("[" .. game.JobId .. "] Failed to set up avatar " .. tostring(assetId))
end

local body = ThumbnailGenerator:Click("PNG", 840, 840, true)
print("[" .. game.JobId .. "] Rendered bodyshot")

if shoulder then
	shoulder.CurrentAngle = 0
end

local head = character:FindFirstChild("Head")
local headshot = ""
if head then
	local look = head.CFrame
	local position = look + CFrame.Angles(math.rad(180), math.pi, 0).lookVector.unit * 2.75
	local camera = Instance.new("Camera")
	camera.Name = "ThumbnailCamera"
	camera.CameraType = Enum.CameraType.Scriptable
	camera.CoordinateFrame = CFrame.new(position.p, look.p)
	camera.FieldOfView = 52.5
	camera.Parent = character
	workspace.CurrentCamera = camera
	headshot = ThumbnailGenerator:Click("PNG", 300, 300, true)
	print("[" .. game.JobId .. "] Rendered headshot")
end

if headshot ~= "" then
	upload("Completed\n" .. body .. "\n" .. headshot)
else
	upload("Completed\n" .. body)
end
