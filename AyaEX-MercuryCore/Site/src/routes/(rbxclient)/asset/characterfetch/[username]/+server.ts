import { error } from "@sveltejs/kit"
import { requireAssetAccess } from "$lib/server/assetAuth"
import { renderOrigin } from "$lib/server/origin"
import { db } from "$lib/server/surreal"
import userQuery from "./user.surql"

type User = {
	bodyColours: {
		Head: number
		Torso: number
		LeftArm: number
		RightArm: number
		LeftLeg: number
		RightLeg: number
	}
	wearing: number[]
}

export async function GET({ params, locals, request }) {
	requireAssetAccess(locals, request)

	const { username } = params
	const [[user]] = await db.query<User[][]>(userQuery, { username })
	if (!user) error(404, "User not found")

	// the versioned path stops long-lived Aya.Server processes (renders,
	// gameservers) reusing body colours cached from an earlier fetch
	const version = Date.now()
	let charApp = `${renderOrigin()}/asset/bodycolors/${encodeURIComponent(username)}/${version}?v=${version}`
	for (const asset of user.wearing)
		charApp += `;${renderOrigin()}/asset?id=${asset}`

	return new Response(charApp, {
		headers: {
			Pragma: "no-cache",
			"Cache-Control": "no-cache",
			"Content-Type": "text/plain",
		},
	})
}
