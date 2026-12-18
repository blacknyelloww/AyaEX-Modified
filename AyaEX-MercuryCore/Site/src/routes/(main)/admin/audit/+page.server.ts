import { authorise } from "$lib/server/auth"
import pageQuery from "$lib/server/pageQuery"
import { db } from "$lib/server/surreal"
import logsQuery from "./logs.surql"

const kinds = ["Account", "Administration", "Economy", "Moderation"] as const

type Log = {
	action: (typeof kinds)[number]
	created: Date
	note: string
	user: BasicUser
}

export async function load({ locals, url }) {
	await authorise(locals, 5)
	const { page, checkPages } = pageQuery(url)

	// the filters, from the query string (empty means any)
	const kind = url.searchParams.get("kind") || ""
	const filters = {
		kind: kinds.includes(kind as Log["action"]) ? kind : "",
		staff: url.searchParams.get("staff")?.trim() || "",
		q: url.searchParams.get("q")?.trim().slice(0, 100) || "",
	}

	const [, logs, pages, staff] = await db.query<
		[null, Log[], number, string[]]
	>(logsQuery, {
		page,
		action: filters.kind || undefined,
		username: filters.staff || undefined,
		q: filters.q || undefined,
	})
	checkPages(pages)

	return { logs, pages, filters, kinds, staff }
}
