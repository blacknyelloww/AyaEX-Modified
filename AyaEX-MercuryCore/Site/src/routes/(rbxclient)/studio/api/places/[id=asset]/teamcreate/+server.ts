import { error, json } from "@sveltejs/kit"
import { type } from "arktype"
import { editServerStatus } from "$lib/server/orbiter"
import ratelimit from "$lib/server/ratelimit"
import { studioUser } from "$lib/server/studioApi"
import { db, Record } from "$lib/server/surreal"
import {
	managesTeamCreate,
	maxEditors,
	requireTeamCreate,
	type TeamCreatePlace,
	type TeamCreateRole,
	teamCreatePeople,
} from "$lib/server/teamCreate"

const noStore = { headers: { "Cache-Control": "no-store" } }

/** What Studio's Team Create dock shows of a place. */
async function state(
	f: typeof globalThis.fetch,
	place: TeamCreatePlace,
	role: TeamCreateRole
) {
	return {
		id: place.id,
		name: place.name,
		enabled: place.enabled,
		role,
		canManage: managesTeamCreate(role),
		...teamCreatePeople(place),
		maxEditors,
		hasFile: await Bun.file(`../data/places/${place.id}`).exists(),
		// when the place's file was last saved
		updated: place.updated,
		// the edit server: 0 none, 1 starting, 2 running
		server: place.enabled
			? ((await editServerStatus(f, place.id)) ?? 0)
			: 0,
	}
}

// The place's Team Create state, for its owner, its editors and moderators.
// An editor gets it while Team Create is off too, to learn that it is.
export async function GET({ fetch, locals, params, request }) {
	const user = studioUser(locals, request)
	const { place, role } = await requireTeamCreate(user, params.id)
	return json(await state(fetch, place, role), noStore)
}

const schema = type({ enabled: "boolean" })

// Turns Team Create on or off. Off: the edit server sees it within seconds,
// saves the place and closes, which disconnects every editor.
export async function PUT({ fetch, locals, params, request }) {
	const user = studioUser(locals, request)
	const { place, role } = await requireTeamCreate(user, params.id)
	if (!managesTeamCreate(role))
		error(403, "Only the game's owner can turn Team Create on or off")
	const body = schema(await request.json().catch(() => null))
	if (body instanceof type.errors) error(400, body.summary)

	if (ratelimit(null, "teamCreateToggle", user.id, 10, 6))
		error(429, "Too many changes, try again in a few seconds")

	if (
		body.enabled &&
		!(await Bun.file(`../data/places/${place.id}`).exists())
	)
		error(409, "Publish the place first: Team Create starts from its file")

	if (body.enabled !== place.enabled) {
		await db.query("UPDATE $place SET teamCreate = $enabled", {
			place: Record("place", place.id),
			enabled: body.enabled,
		})
		console.log(
			`Team Create turned ${body.enabled ? "on" : "off"} for place`,
			place.id,
			"by",
			user.username
		)
	}
	return json(
		await state(fetch, { ...place, enabled: body.enabled }, role),
		noStore
	)
}
