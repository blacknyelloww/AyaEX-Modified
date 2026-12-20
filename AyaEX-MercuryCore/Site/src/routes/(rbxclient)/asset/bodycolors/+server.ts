import { error } from "@sveltejs/kit"
import { requireAssetAccess } from "$lib/server/assetAuth"
import bodyColoursResponse from "./bodyColours"

export async function GET({ url, locals, request }) {
	requireAssetAccess(locals, request)
	const username = url.searchParams.get("username")?.trim()
	if (!username) error(400, "Missing required query param: username")
	return bodyColoursResponse(username)
}
