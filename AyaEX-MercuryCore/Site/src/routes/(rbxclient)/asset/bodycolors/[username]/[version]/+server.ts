import { requireAssetAccess } from "$lib/server/assetAuth"
import bodyColoursResponse from "../../bodyColours"

export async function GET({ params, locals, request }) {
	requireAssetAccess(locals, request)
	return bodyColoursResponse(params.username)
}
