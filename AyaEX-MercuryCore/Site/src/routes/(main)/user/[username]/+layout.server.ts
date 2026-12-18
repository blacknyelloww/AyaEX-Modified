import { redirect } from "@sveltejs/kit"
import { db } from "$lib/server/surreal"

// Usernames are unique ignoring case (lib/server/register.ts), so a link to
// /user/mollomm1 goes to /user/Mollomm1 instead of a 404. Pages below this
// one (friends, followers...) are redirected the same way.
export async function load({ params, url }) {
	const [[exact]] = await db.query<string[][]>(
		"SELECT VALUE username FROM user WHERE username = $username LIMIT 1",
		params
	)
	if (exact) return

	const [[username]] = await db.query<string[][]>(
		"SELECT VALUE username FROM user WHERE string::lowercase(username) = string::lowercase($username) LIMIT 1",
		params
	)
	if (!username) return // the page says it's not found

	const parts = url.pathname.split("/") // ["", "user", name, ...rest]
	parts[2] = encodeURIComponent(username)
	redirect(301, parts.join("/") + url.search)
}
