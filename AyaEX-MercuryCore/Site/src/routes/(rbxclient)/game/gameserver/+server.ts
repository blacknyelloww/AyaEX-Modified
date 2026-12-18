import { siteOrigin } from "$lib/server/origin"
import { SignScript } from "$lib/server/sign"

const port = 53640

export async function GET() {
	const scriptFile = Bun.file("../data/server/loadscripts/host.lua")
	const script = (await scriptFile.text())
		.replaceAll("_SITE_ORIGIN", `"${siteOrigin()}"`)
		.replaceAll("_MAP_LOCATION", `""`)
		.replaceAll("_SERVER_PORT", port.toString())
		.replaceAll("_SERVER_PRESENCE_URL", `""`)

	return new Response(await SignScript(script))
}
