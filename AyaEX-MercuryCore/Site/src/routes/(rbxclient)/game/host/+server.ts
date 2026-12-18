import { error } from "@sveltejs/kit"
import config from "$lib/server/config"
import { siteOrigin } from "$lib/server/origin"
import { SignScript } from "$lib/server/sign"
import { db } from "$lib/server/surreal"
import placeQuery from "./place.surql"

export async function GET({ url }) {
	if (config.Gameservers.Hosting === "Dedicated")
		error(400, "Dedicated servers are not supported")

	const ticket = url.searchParams.get("ticket")
	if (!ticket) error(400, "Invalid Request")

	const [[place]] = await db.query<{ serverPort: number }[][]>(placeQuery, {
		ticket,
	})
	if (!place) error(400, "Invalid Server ticket")

	const port = place.serverPort
	// const serverId = placeData.id.toString()
	const origin = siteOrigin()
	const serverPresenceUrl = `${origin}/game/serverpresence?ticket=${ticket}`

	let mapLocation = url.searchParams.get("autopilot")
	if (mapLocation) {
		mapLocation = Buffer.from(mapLocation, "base64").toString()
		// it goes into a Lua string in a signed script, so only plain map
		// file names (no quotes, backslashes or newlines) are allowed
		if (
			!/^[\w\-. /]{1,100}\.rbxl$/.test(mapLocation) ||
			mapLocation.includes("..")
		)
			mapLocation = null
		else mapLocation = `rbxasset://maps/${mapLocation}`
	}

	const scriptFile = Bun.file("../data/server/loadscripts/host.lua")
	const script = (await scriptFile.text())
		.replaceAll("_SITE_ORIGIN", `"${origin}"`)
		.replaceAll("_MAP_LOCATION", `"${mapLocation || ""}"`)
		.replaceAll("_SERVER_PORT", port.toString())
		.replaceAll("_SERVER_PRESENCE_URL", `"${serverPresenceUrl}"`)

	return new Response(await SignScript(script))
}
