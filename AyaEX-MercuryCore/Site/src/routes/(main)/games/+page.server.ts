import { authorise } from "$lib/server/auth"
import pageQuery from "$lib/server/pageQuery"
import { db, Record } from "$lib/server/surreal"
import {
	categories,
	categoryKeys,
	isCategory,
	listQuery,
	pagesQuery,
} from "./categories"

type Place = {
	id: number
	name: string
	playerCount: number
	serverPing: number
	likeCount: number
	dislikeCount: number
}

// the overview shows the start of each list: a row of tiles on wide screens
const rowLength = 6
const pageLength = 50

const tabs = categoryKeys.map(key => ({ key, title: categories[key].title }))

export async function load({ locals, url }) {
	// not only in the (main) layout: SvelteKit skips its load for __data.json
	// requests that don't ask for it
	const { user } = await authorise(locals)
	const qp = { user: Record("user", user.id) }
	const sort = url.searchParams.get("sort")

	// one list, a page at a time
	if (isCategory(sort)) {
		const { page, checkPages } = pageQuery(url)
		const [places, pages] = await db.query<[Place[], number]>(
			listQuery(sort) + pagesQuery(sort),
			{
				...qp,
				limit: pageLength,
				start: (page - 1) * pageLength,
			}
		)
		checkPages(pages)

		return { tabs, sort, places, pages, rows: [] }
	}

	const lists = await db.query<Place[][]>(
		categoryKeys.map(listQuery).join(""),
		{
			...qp,
			limit: rowLength,
			start: 0,
		}
	)
	const rows = categoryKeys.map((key, i) => ({
		key,
		title: categories[key].title,
		places: lists[i],
	}))

	return { tabs, sort: null, places: [], pages: 0, rows }
}
