-- Aya.Server host script, served by /game/{id}/serve and sent to Aya.Server as
-- an RCC OpenJobEx job by the Orbiter and RCC proxy.
-- The Site substitutes _BASE_URL, _SITE_ORIGIN, _MAP_LOCATION, _SERVER_PORT,
-- _SERVER_PRESENCE_URL, _CREATOR_ID and _PLAYER_TICKET_KEY; the Orbiter
-- substitutes _HOSTPING_URL.
print "[Host]: Starting Aya gameserver..."

local NetworkServer = game:GetService "NetworkServer"
local Players = game:GetService "Players"
local RunService = game:GetService "RunService"
local ScriptContext = game:GetService "ScriptContext"
local InsertService = game:GetService "InsertService"
local ContentProvider = game:GetService "ContentProvider"

local url = _SITE_ORIGIN
local mapLoc = _MAP_LOCATION
local port = _SERVER_PORT
local presenceUrl = _SERVER_PRESENCE_URL
local hostPingUrl = "_HOSTPING_URL"
local siteOrigin = _SITE_ORIGIN -- https; the badge award POST can't follow an http -> https redirect
local creatorId = _CREATOR_ID -- the place owner's UserId

-- report the connected players with the presence ping, which marks them as
-- playing on the website
local function reportPresence(leaving)
	if presenceUrl == "" then
		return
	end
	local names = {}
	for _, player in ipairs(Players:GetPlayers()) do
		if player ~= leaving then
			names[#names + 1] = player.Name
		end
	end
	pcall(function()
		game:HttpGet(presenceUrl .. "&players=" .. table.concat(names, ","), false)
	end)
end

local function hostPing(status)
	if hostPingUrl == "" or hostPingUrl:sub(1, 1) == "_" then
		return
	end
	pcall(function()
		game:HttpPost(hostPingUrl, status, false, "text/json")
	end)
end

pcall(function() settings().Network.UseInstancePacketCache = true end)
pcall(function() settings().Network.UsePhysicsPacketCache = true end)
pcall(function() settings()["Task Scheduler"].PriorityMethod = Enum.PriorityMethod.AccumulatedError end)
settings().Network.PhysicsSend = Enum.PhysicsSendMethod.TopNErrors
settings().Network.ExperimentalPhysicsEnabled = true
settings().Network.WaitingForCharacterLogRate = 100
pcall(function() settings().Diagnostics.LuaRamLimit = 0 end)

ScriptContext.ScriptsDisabled = true

local placeId = tonumber(mapLoc:match "id=(%d+)") or 0
pcall(function() game:SetPlaceID(placeId, false) end)
-- game.CreatorId in scripts (and on clients, from the join script)
pcall(function() game:SetCreatorID(creatorId, Enum.CreatorType.User) end)
pcall(function() game:GetService("ChangeHistoryService"):SetEnabled(false) end)

pcall(function() ContentProvider:SetBaseUrl(url .. "/") end)
pcall(function() game:GetService("ScriptInformationProvider"):SetAssetUrl(url .. "/asset/") end)
-- in-game abuse reports, with the chat the reporter could see (Site route
-- game/abusereport)
pcall(function() Players:SetAbuseReportUrl(siteOrigin .. "/game/abusereport") end)
-- the chat filter (Site route moderation/filtertext): slurs and sexual words
-- become #s. Only for an Aya.Server that posts to this URL (it has
-- GetChatFilterUrl); older ones built a broken one and dropped every message.
pcall(function()
	if Players.GetChatFilterUrl then
		Players:SetChatFilterUrl(siteOrigin .. "/moderation/filtertext")
	end
end)
pcall(function() game:GetService("BadgeService"):SetPlaceId(placeId) end)
-- badges and game passes (Site routes game/badge/* and game/gamepass/haspass)
pcall(function()
	local BadgeService = game:GetService "BadgeService"
	BadgeService:SetAwardBadgeUrl(siteOrigin .. "/game/badge/award?userId=%d&badgeId=%d&placeId=%d")
	BadgeService:SetHasBadgeUrl(siteOrigin .. "/game/badge/has?userId=%d&badgeId=%d")
	BadgeService:SetIsBadgeDisabledUrl(siteOrigin .. "/game/badge/disabled?badgeId=%d&placeId=%d")
	BadgeService:SetIsBadgeLegalUrl(siteOrigin .. "/game/badge/legal?badgeId=%d&placeId=%d")
end)
pcall(function()
	game:GetService("GamePassService"):SetPlayerHasPassUrl(siteOrigin .. "/game/gamepass/haspass?UserID=%d&PassID=%d")
end)
-- friends (Site routes game/social/*): in-game friend requests, accepts and
-- unfriends are saved on the website, and players see their website friends
-- (and pending requests) when they join
pcall(function()
	local FriendService = game:GetService "FriendService"
	FriendService:SetCreateFriendRequestUrl(siteOrigin .. "/game/social/friends/request?userId=%d&otherUserId=%d")
	FriendService:SetMakeFriendUrl(siteOrigin .. "/game/social/friends/make?userId=%d&otherUserId=%d")
	FriendService:SetBreakFriendUrl(siteOrigin .. "/game/social/friends/break?userId=%d&otherUserId=%d")
	FriendService:SetDeleteFriendRequestUrl(siteOrigin .. "/game/social/friends/deleterequest?userId=%d&otherUserId=%d")
	FriendService:SetGetFriendsUrl(siteOrigin .. "/game/social/friends/status?userId=%d")
	FriendService:SetEnabled(true)
end)
pcall(function()
	local SocialService = game:GetService "SocialService"
	local social = siteOrigin .. "/Game/LuaWebService/HandleSocialRequest.ashx?method="
	SocialService:SetFriendUrl(social .. "IsFriendsWith&playerid=%d&userid=%d")
	SocialService:SetBestFriendUrl(social .. "IsBestFriendsWith&playerid=%d&userid=%d")
	SocialService:SetGroupUrl(social .. "IsInGroup&playerid=%d&groupid=%d")
	SocialService:SetGroupRankUrl(social .. "GetGroupRank&playerid=%d&groupid=%d")
	SocialService:SetGroupRoleUrl(social .. "GetGroupRole&playerid=%d&groupid=%d")
end)
pcall(function() InsertService:SetBaseSetsUrl(url .. "/Game/Tools/InsertAsset.ashx?nsets=10&type=base") end)
pcall(function() InsertService:SetUserSetsUrl(url .. "/Game/Tools/InsertAsset.ashx?nsets=20&type=user&userid=%d") end)
pcall(function() InsertService:SetCollectionUrl(url .. "/Game/Tools/InsertAsset.ashx?sid=%d") end)
pcall(function() InsertService:SetAssetUrl(url .. "/asset?id=%d") end)
pcall(function() InsertService:SetAssetVersionUrl(url .. "/asset?assetversionid=%d") end)

-- Only players sent by the Site may stay. The Aya join configuration puts a
-- one-time ticket in the CharacterAppearance URL; the Site checks that it was
-- issued to this account for this place and spends it (/game/verifyticket).
local function hasJoinTicket(player)
	local ticket = player.CharacterAppearance:match "[?&]ticket=(%x+)"
	if not ticket then
		return false
	end
	-- HttpGetAsync yields until the reply arrives (HttpGet with synchronous=false
	-- returns nothing), and a plain pcall cannot be yielded across: use ypcall
	local ok, result = ypcall(function()
		return game:HttpGetAsync(
			siteOrigin .. "/game/verifyticket?ticket=" .. ticket .. "&userId=" .. player.userId .. "&placeId=" .. placeId
		)
	end)
	return ok and result == "true"
end

Players.PlayerAdded:connect(function(player)
	if not hasJoinTicket(player) then
		print("[Host]: Player " .. player.userId .. " has no valid join ticket, kicking")
		player:Kick "This game can only be joined from the website."
		return
	end
	-- The ticket proved who this is, so the owner gets the server side of the
	-- developer console (output, stats, command line). This server can't
	-- authenticate players itself (--insecure), so it trusts no one else.
	if creatorId ~= 0 and player.userId == creatorId then
		pcall(function() game:GetService("LogService"):AllowConsoleAccess(player) end)
	end
	print("Player " .. player.userId .. " added")
	hostPing("PlayerAdded\n" .. tostring(player.userId))
	reportPresence()
end)
Players.PlayerRemoving:connect(function(player)
	print("Player " .. player.userId .. " leaving")
	hostPing("PlayersLeft\n" .. tostring(player.userId))
	reportPresence(player)
end)

-- Players must join with a ticket from the Site's join route, which the engine
-- checks before they join Players, so nobody can claim another user's UserId.
-- Not in a pcall: an engine without it must not host Mercury games.
NetworkServer:SetPlayerTicketKey(_PLAYER_TICKET_KEY)

-- Aya starts the network server before loading the place (content/host.lua)
NetworkServer:Start(port)
print("[Host]: Network server started on port " .. port)

if mapLoc ~= "" then
	print("[Host]: Loading " .. mapLoc)
	game:Load(mapLoc)
	print "[Host]: Place loaded"
end

ScriptContext:SetTimeout(10)
ScriptContext.ScriptsDisabled = false

hostPing "Ready"

-- Liveness for the Orbiter (~every 10s at 60Hz), and shut down after five
-- minutes without players
local heartbeats = 0
local emptySince = os.time()
reportPresence()
RunService.Heartbeat:connect(function()
	heartbeats = heartbeats + 1
	-- presence about every 5s; the website forgets players after 35s
	if heartbeats % 300 == 0 then
		reportPresence()
	end
	if heartbeats % 600 ~= 0 then
		return
	end
	hostPing "Heartbeat"
	if #Players:GetPlayers() > 0 then
		emptySince = os.time()
	elseif os.time() - emptySince > 300 then
		print "[Host]: No players for five minutes, closing"
		hostPing "Closed"
	end
end)

RunService:Run()
