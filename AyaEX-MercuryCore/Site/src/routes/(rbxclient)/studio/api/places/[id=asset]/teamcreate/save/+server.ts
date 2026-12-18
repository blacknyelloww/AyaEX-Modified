import { error, json } from "@sveltejs/kit"
import ratelimit from "$lib/server/ratelimit"
import { studioUser } from "$lib/server/studioApi"
import { db, Record } from "$lib/server/surreal"
import { requireTeamCreate } from "$lib/server/teamCreate"

// Publish in a Team Create session: asks the place's edit server to save now.
// It sees the request within a few seconds (editstate); the place's `updated`
// time changes when the file has been written.
export async function POST({ locals, params, request }) {
	const user = studioUser(locals, request)
	const { place } = await requireTeamCreate(user, params.id)
	if (!place.enabled) error(409, "Team Create is off for this game")
	if (ratelimit(null, "teamCreateSave", user.id, 10, 4))
		error(429, "Saving too often, try again in a few seconds")

	await db.query(
		"UPDATE $place SET teamCreateSave = (teamCreateSave ?? 0) + 1",
		{
			place: Record("place", place.id),
		}
	)
	return json(
		{ updated: place.updated },
		{ headers: { "Cache-Control": "no-store" } }
	)
}
