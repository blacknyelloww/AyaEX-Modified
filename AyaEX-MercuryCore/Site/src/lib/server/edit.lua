-- Team Create edit server: a native Aya.Server that holds one place in edit
-- mode while its editors build it together from Studio. Served by
-- /game/{id}/editserve and sent to Aya.Server as an RCC OpenJobEx job by the
-- Orbiter and RCC proxy (job kind "edit": never in a game's process).
-- The Site substitutes _SITE_ORIGIN, _MAP_LOCATION, _STATE_URL, _SAVE_URL,
-- _PLACE_ID, _CREATOR_ID and _EDIT_TICKET_KEY; the Orbiter substitutes
-- _SERVER_PORT (a free port it picked) and _HOSTPING_URL.
--
-- Nothing here trusts the editors: who may be connected is the Site's say
-- (_STATE_URL, asked every few seconds), and so is when to save or close.
print "[Edit]: Starting Team Create edit server..."

local NetworkServer = game:GetService "NetworkServer"
local Players = game:GetService "Players"
local RunService = game:GetService "RunService"
local ScriptContext = game:GetService "ScriptContext"
local InsertService = game:GetService "InsertService"
local ContentProvider = game:GetService "ContentProvider"

local url = _SITE_ORIGIN
local mapLoc = _MAP_LOCATION
local stateUrl = _STATE_URL
local saveUrl = _SAVE_URL
local placeId = _PLACE_ID
local creatorId = _CREATOR_ID -- the place owner's UserId
local port = _SERVER_PORT
local hostPingUrl = "_HOSTPING_URL"

local CHECK_SECONDS = 5 -- how often the Site is asked who may edit
local SAVE_SECONDS = 120 -- changes are saved at least this often
local EMPTY_SECONDS = 300 -- with nobody connected, the server closes

local function hostPing(status)
	if hostPingUrl == "" or hostPingUrl:sub(1, 1) == "_" then
		return
	end
	pcall(function()
		game:HttpPost(hostPingUrl, status, false, "text/json")
	end)
end

pcall(function() settings().Network.UseInstancePacketCache = true end)
pcall(function() settings().Diagnostics.LuaRamLimit = 0 end)

-- The place's scripts never run here: it is only edited. (Its run state can't
-- change either once this is a cloud edit server.)
ScriptContext.ScriptsDisabled = true

pcall(function() game:SetPlaceID(placeId, false) end)
pcall(function() game:SetCreatorID(creatorId, Enum.CreatorType.User) end)
pcall(function() ContentProvider:SetBaseUrl(url .. "/") end)
pcall(function() game:GetService("ScriptInformationProvider"):SetAssetUrl(url .. "/asset/") end)
pcall(function() InsertService:SetAssetUrl(url .. "/asset?id=%d") end)
pcall(function() InsertService:SetAssetVersionUrl(url .. "/asset?assetversionid=%d") end)

-- Editors join with a ticket from the Site's Team Create join route, which the
-- engine checks before anything of theirs is read, so only the users the Site
-- allows get in, as themselves. Not in a pcall: an engine without these must
-- not host a place for editing.
NetworkServer:SetPlayerTicketKey(_EDIT_TICKET_KEY)
-- No filtering, scripts replicate as source, editors get no characters
NetworkServer:ConfigureAsCloudEditServer()

print("[Edit]: Loading " .. mapLoc)
game:Load(mapLoc)
print "[Edit]: Place loaded"

NetworkServer:Start(port)
print("[Edit]: Network server started on port " .. port)

pcall(function() game:SetServerSaveUrl(saveUrl) end)

-- Has the place changed since it was last saved? Editors' Player objects and
-- connections come and go without changing it, and before the first editor
-- joins nothing can have (loading the place sets things for a while).
local dirty = false
local watching = false
local function changed(instance)
	if dirty or not watching then
		return
	end
	local ok, ours = pcall(function()
		return instance == Players
			or instance == NetworkServer
			or instance:IsDescendantOf(Players)
			or instance:IsDescendantOf(NetworkServer)
	end)
	if ok and not ours then
		dirty = true
	end
end
game.DescendantAdded:connect(changed)
game.DescendantRemoving:connect(changed)
game.ItemChanged:connect(changed)

local lastSave = os.time()
local function save(why)
	print("[Edit]: Saving (" .. why .. ")")
	-- changes made while the save is being sent are for the next one
	dirty = false
	local ok, err = pcall(function() game:ServerSave() end)
	lastSave = os.time()
	if not ok then
		dirty = true
		print("[Edit]: Couldn't save: " .. tostring(err))
	end
	return ok
end

-- An external close (the Orbiter, or the service stopping) still saves
game.OnClose = function()
	if dirty then
		save "closing"
	end
end

local function playerIds()
	local ids = {}
	for _, player in ipairs(Players:GetPlayers()) do
		ids[#ids + 1] = tostring(player.userId)
	end
	return table.concat(ids, ",")
end

local closing = false
local function close(why)
	if closing then
		return
	end
	closing = true
	print("[Edit]: Closing (" .. why .. ")")
	if dirty then
		save(why)
	end
	hostPing "Closed"
end

-- The Site's answer: is Team Create still on, who may edit, and the count of
-- "save now" requests (three lines)
local saveRequests
local function check()
	local ok, body = ypcall(function()
		return game:HttpGetAsync(stateUrl .. "&players=" .. playerIds())
	end)
	if not ok or type(body) ~= "string" then
		print("[Edit]: Couldn't ask the site who may edit: " .. tostring(body))
		return
	end
	local state, ids, requests = body:match "^(%a+)\n([%d,]*)\n(%d+)"
	if not state then
		print "[Edit]: The site's answer made no sense"
		return
	end

	local allowed = {}
	for id in ids:gmatch "%d+" do
		allowed[tonumber(id)] = true
	end
	for _, player in ipairs(Players:GetPlayers()) do
		if state ~= "on" or not allowed[player.userId] then
			print("[Edit]: Player " .. player.userId .. " may not edit, kicking")
			pcall(function()
				player:Kick(state == "on" and "You can't edit this game any more." or "Team Create was turned off for this game.")
			end)
		end
	end

	if state ~= "on" then
		close "Team Create was turned off"
		return
	end

	requests = tonumber(requests)
	if saveRequests and requests ~= saveRequests then
		save "asked to"
	end
	saveRequests = requests
end

local checkNow = false
Players.PlayerAdded:connect(function(player)
	print("[Edit]: Player " .. player.userId .. " added")
	watching = true
	checkNow = true
end)
Players.PlayerRemoving:connect(function(player)
	print("[Edit]: Player " .. player.userId .. " leaving")
	-- the last editor out saves the place
	if #Players:GetPlayers() <= 1 and dirty and not closing then
		save "last editor left"
	end
end)

hostPing "Ready"

-- The clock: the heartbeat runs without RunService:Run() (which a cloud edit
-- server ignores anyway)
local lastCheck, lastPing, emptySince = 0, os.time(), os.time()
local checking = false
RunService.Heartbeat:connect(function()
	if closing then
		return
	end
	local now = os.time()

	if now - lastPing >= 10 then
		lastPing = now
		hostPing "Heartbeat"
	end

	if checking then
		-- a check that never came back mustn't stop the next ones
		if now - lastCheck > 60 then
			checking = false
		end
		return
	end

	if #Players:GetPlayers() > 0 then
		emptySince = now
	elseif now - emptySince > EMPTY_SECONDS then
		close "nobody is editing"
		return
	end

	if dirty and now - lastSave >= SAVE_SECONDS then
		save "changes"
	end

	if checkNow or now - lastCheck >= CHECK_SECONDS then
		checkNow = false
		lastCheck = now
		-- check yields while the site answers
		checking = true
		local ok, err = ypcall(check)
		checking = false
		if not ok then
			print("[Edit]: Check failed: " .. tostring(err))
		end
	end
end)
