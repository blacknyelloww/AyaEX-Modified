import { error } from "@sveltejs/kit"
import { assetRegex } from "$lib/paramTests"
import { requireAssetAccess } from "$lib/server/assetAuth"
import { renderOrigin } from "$lib/server/origin"

export async function GET({ url, locals, request }) {
	requireAssetAccess(locals, request)

	const id = url.searchParams.get("id")
	if (!id || !assetRegex.test(id)) error(400, "Missing id parameter")

	const origin = renderOrigin()
	const res = `${origin}/api/render/character;${origin}/asset?id=${id}`
	return new Response(res, {
		headers: {
			Pragma: "no-cache",
			"Cache-Control": "no-cache",
		},
	})
}
