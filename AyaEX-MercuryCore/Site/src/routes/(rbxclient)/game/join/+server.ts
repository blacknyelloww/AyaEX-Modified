import { error } from "@sveltejs/kit"
import { membershipType } from "$lib/permissionLevels"
import { playerRig } from "$lib/rigTypes"
import config from "$lib/server/config"
import { renderOrigin, siteOrigin } from "$lib/server/origin"
import idToPort, { proxyOffset } from "$lib/server/idToPort"
import { toRawId } from "$lib/server/recordId"
import { SignScript } from "$lib/server/sign"
import { db, findWhere, Record } from "$lib/server/surreal"
import joinQuery from "./join.surql"

type ServerAddress = {
	serverAddress: string
	serverPort: number
}

type Session = {
	place: {
		id: number
		rigType?: string
		ownerUser: {
			username: string
		}
		dedicated: boolean
	} & ServerAddress
	user: {
		permissionLevel: number
		username: string
		avatarRig?: string
	}
}

const serverDedicated = (dedicated: boolean) =>
	config.Gameservers.Hosting === "Both"
		? dedicated
		: config.Gameservers.Hosting === "Dedicated"

function serverInfo(place: Session["place"]): ServerAddress {
	if (!serverDedicated(place.dedicated)) return place

	const url = new URL(config.Orbiter.PublicURL, siteOrigin())
	return {
		serverAddress: url.hostname, // no scheme, the address doesn't usually have a path anyway
		serverPort: idToPort(place.id) + proxyOffset, // select the proxy port rather than the port of the server itself
	}
}

export async function GET({ url }) {
	const clientTicket = url.searchParams.get("ticket")
	const privateServer = url.searchParams.get("privateServer") as string

	if (!clientTicket) {
		const scriptFile = Bun.file("../data/server/loadscripts/join.lua")
		const script = (await scriptFile.text())
			.replaceAll("_PLACE_ID", "0")
			.replaceAll("_SERVER_ADDRESS", `"localhost"`)
			.replaceAll("_SERVER_PORT", "53640")
			.replaceAll("_USER_ID", "0")
			.replaceAll("_USERNAME", `"Player1"`)
			.replaceAll("_MEMBERSHIP_TYPE",  membershipType(0))
			.replaceAll("_CHAR_APPEARANCE", `""`)
			.replaceAll("_PING_URL", `""`)

		return new Response(await SignScript(script))
	}

	const foundPrivatePlace = await findWhere(
		"place",
		"privateTicket = $privateServer",
		{ privateServer }
	)
	if (privateServer && !foundPrivatePlace)
		error(400, "Invalid Private Server")

	const playing = Record("playing", clientTicket)
	// also invalidates the session
	const [gameSession] = await db.query<Session[]>(joinQuery, { playing })
	if (!gameSession) error(400, "Invalid Game Session")

	const { place, user } = gameSession
	const { serverAddress, serverPort } = serverInfo(place)

	// const creatorUsername = place.ownerUser?.username;
	const origin = siteOrigin()
	const rig = playerRig(place.rigType, user.avatarRig)
	const charApp = `${renderOrigin()}/asset/characterfetch/${encodeURIComponent(user.username)}?ayaRig=${rig}`
	const pingUrl = `${origin}/game/clientpresence?ticket=${clientTicket}`
	const scriptFile = Bun.file("../data/server/loadscripts/join.lua")
	const script = (await scriptFile.text())
		.replaceAll("_PLACE_ID", toRawId(place.id))
		.replaceAll("_SERVER_ADDRESS", `"${serverAddress}"`)
		.replaceAll("_SERVER_PORT", serverPort.toString())
		// .replaceAll("_CREATOR_ID", creatorUsername)
		.replaceAll("_USER_ID", Math.floor(Math.random() * 1e9).toString()) // todo: tho not rly used 4 much atm
		.replaceAll("_USERNAME", `"${user.username}"`)
		.replaceAll("_MEMBERSHIP_TYPE",  membershipType(user.permissionLevel))
		.replaceAll("_CHAR_APPEARANCE", `"${charApp}"`)
		.replaceAll("_PING_URL", `"${pingUrl}"`)

	return new Response(await SignScript(script))
}
