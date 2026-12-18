import { error, json } from "@sveltejs/kit"
import { type } from "arktype"
import oneAtATime from "$lib/server/oneAtATime"
import ratelimit from "$lib/server/ratelimit"
import { studioUser } from "$lib/server/studioApi"
import { db, Record } from "$lib/server/surreal"
import {
	managesTeamCreate,
	maxEditors,
	requireTeamCreate,
	teamCreatePeople,
	teamCreatePlace,
} from "$lib/server/teamCreate"

const noStore = { headers: { "Cache-Control": "no-store" } }
const schema = type({ username: "1 <= string <= 50" })

async function request(event: {
	locals: App.Locals
	params: { id: string }
	request: Request
}) {
	const user = studioUser(event.locals, event.request)
	const { place, role } = await requireTeamCreate(user, event.params.id)
	if (!managesTeamCreate(role))
		error(403, "Only the game's owner chooses who edits it")
	const body = schema(await event.request.json().catch(() => null))
	if (body instanceof type.errors) error(400, body.summary)
	if (ratelimit(null, "teamCreateEditors", user.id, 10, 12))
		error(429, "Too many changes, try again in a few seconds")

	const [[found]] = await db.query<{ id: string; username: string }[][]>(
		`SELECT record::id(id) AS id, username FROM user
		WHERE string::lowercase(username) = string::lowercase($username)`,
		{ username: body.username.trim() }
	)
	return { user, place, found }
}

const people = async (id: number) => {
	const place = await teamCreatePlace(id)
	if (!place) error(404, "This game doesn't exist")
	return json(teamCreatePeople(place), noStore)
}

// Adds a user to the place's editors, by username
export async function POST(event) {
	const { user, place, found } = await request(event)
	if (!found) error(404, "There's no user with that name")
	if (found.id === place.owner?.id)
		error(409, `${found.username} owns this game`)

	await oneAtATime(`teamCreateEditors:${place.id}`, async () => {
		const current = await teamCreatePlace(place.id)
		if (!current) error(404, "This game doesn't exist")
		if (current.editors.some(editor => editor.id === found.id)) return
		if (current.editors.length >= maxEditors)
			error(409, `A game can have ${maxEditors} editors at most`)
		await db.query("RELATE $user->editsPlace->$place", {
			user: Record("user", found.id),
			place: Record("place", place.id),
		})
		console.log(
			"Team Create editor",
			found.username,
			"added to place",
			place.id,
			"by",
			user.username
		)
	})
	return people(place.id)
}

// Removes one. The edit server asks who may edit every few seconds, and
// disconnects them.
export async function DELETE(event) {
	const { user, place, found } = await request(event)
	if (found) {
		await db.query("DELETE $user->editsPlace WHERE out = $place", {
			user: Record("user", found.id),
			place: Record("place", place.id),
		})
		console.log(
			"Team Create editor",
			found.username,
			"removed from place",
			place.id,
			"by",
			user.username
		)
	}
	return people(place.id)
}
