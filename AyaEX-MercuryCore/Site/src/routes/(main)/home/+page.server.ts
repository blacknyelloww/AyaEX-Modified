import { authorise } from "$lib/server/auth"
import { messages, pageSize, readableChannels } from "$lib/server/shoutbox"
import { cursor } from "$lib/server/shoutbox/live"
import { db, Record } from "$lib/server/surreal"
import { type Category, categories, listQuery } from "../games/categories"
import homeQuery from "./home.surql"
import newsQuery from "./news.surql"

type Place = {
	id: number
	name: string
	playerCount: number
	serverPing: number
	likeCount: number
	dislikeCount: number
}

type News = {
	id: string
	title: string
	published: Date
}

// lazy eval 💞
const greets: readonly ((u: string) => string)[] = Object.freeze([
	u => `Hi, ${u}!`,
	u => `Hello, ${u}!`,
])

// the rows of games beside the shoutbox; each is the start of a /games list
const rowKeys: readonly Category[] = ["played", "popular"]
const rowLength = 4

export async function load({ locals, url }) {
	const { user } = await authorise(locals)
	// (main)/+layout.server.ts will handle most redirects for logged-out users, but sometimes errors for this page.
	const qp = { user: Record("user", user.id) }

	// taken before loading messages, so the live stream can't miss any sent meanwhile
	const live = cursor()
	const channels = await readableChannels(user.permissionLevel)
	const wanted = url.searchParams.get("channel")
	const channel = channels.find(c => c.id === wanted) || channels[0]

	const [[friends], lists, shouts, [news]] = await Promise.all([
		db.query<[BasicUser[]]>(homeQuery, qp),
		db.query<Place[][]>(rowKeys.map(listQuery).join(""), {
			...qp,
			limit: rowLength,
			start: 0,
		}),
		channel ? messages(channel.id, user) : [],
		db.query<[News[]]>(newsQuery),
	])

	return {
		greet: greets[Math.floor(Math.random() * greets.length)](user.username),
		friends,
		// empty rows are left out
		rows: rowKeys
			.map((key, i) => ({
				key,
				title: categories[key].title,
				places: lists[i],
			}))
			.filter(row => row.places.length > 0),
		news,
		shoutbox: {
			channels,
			channel: channel?.id || "",
			messages: shouts,
			cursor: live,
			pageSize,
		},
	}
}
