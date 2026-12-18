// The lists of /games. Each is a filter and an order over the public games
// (fn::filterGames), with the same fields for every list; the strings are
// constants, nothing from the request goes in them.

export const categories = {
	featured: {
		title: "Featured",
		where: "featured != NONE",
		order: "featured DESC",
	},
	popular: {
		title: "Popular",
		where: "true",
		order: "playerCount DESC, serverPing DESC",
	},
	favourites: {
		title: "Favourites",
		where: "$user IN <-favourites<-user",
		order: "favourited DESC",
		// when the user favourited it, newest first (as a number: SurrealDB
		// 3.0.1 ignores ORDER BY on a datetime from a subquery)
		select: "time::unix((SELECT VALUE created FROM $parent<-favourites WHERE in = $user)[0]) AS favourited",
	},
	played: {
		title: "Last played",
		where: "$user IN <-played<-user",
		order: "lastPlayed DESC",
		// when the user was last in it (lib/server/init.surql, played), newest
		// first; a number, as for favourites
		select: "time::unix((SELECT VALUE last FROM $parent<-played WHERE in = $user)[0]) AS lastPlayed",
	},
	liked: {
		title: "Most liked",
		where: "count(<-likes) > 0",
		order: "likeCount DESC, dislikeCount ASC",
	},
	updated: {
		title: "Recently updated",
		where: "true",
		order: "updated DESC",
	},
	hated: {
		title: "Most hated",
		where: "count(<-dislikes) > 0",
		order: "dislikeCount DESC, likeCount ASC",
	},
} as const

export type Category = keyof typeof categories
export const categoryKeys = Object.keys(categories) as Category[]

export const isCategory = (key: string | null): key is Category =>
	!!key && Object.hasOwn(categories, key)

// what the Place tiles show, and every field the lists are ordered by (in
// strict mode an ORDER BY field must be selected)
const fields = `
	record::id(id) AS id,
	name,
	serverPing,
	updated,
	featured,
	count(
		SELECT 1 FROM $parent<-playing
		WHERE valid AND ping > time::now() - 35s
	) AS playerCount,
	count(<-likes) AS likeCount,
	count(<-dislikes) AS dislikeCount`

/** A page of one list: needs $user, $limit and $start */
export function listQuery(key: Category) {
	const category: { select?: string } = categories[key]
	return `
SELECT ${fields}${category.select ? `, ${category.select}` : ""}
FROM place
WHERE fn::filterGames($this) AND (${categories[key].where})
ORDER BY ${categories[key].order}
LIMIT $limit START $start;`
}

/** How many pages of $limit one list has */
export const pagesQuery = (key: Category) => `
fn::clampPages(
	count(SELECT 1 FROM place WHERE fn::filterGames($this) AND (${categories[key].where})),
	$limit
);`
