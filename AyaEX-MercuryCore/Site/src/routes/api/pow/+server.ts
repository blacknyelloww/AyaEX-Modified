// A proof-of-work challenge (lib/server/pow.ts) for registering or applying
// to join: GET /api/pow?action=register or ?action=apply

import { error, json } from "@sveltejs/kit"
import { type PowAction, powActions } from "$lib/pow"
import { powChallenge } from "$lib/server/pow"
import { rateLimit } from "$lib/server/requestRateLimit"

export async function GET(event) {
	rateLimit(event, "powChallenge", {
		burst: 30,
		perSecond: 0.5,
		siteBurst: 600,
		sitePerSecond: 20,
	})
	const action = event.url.searchParams.get("action") as PowAction
	if (!powActions.includes(action)) error(400, "Unknown action")
	return json(await powChallenge(action), {
		headers: { "Cache-Control": "no-store" },
	})
}
