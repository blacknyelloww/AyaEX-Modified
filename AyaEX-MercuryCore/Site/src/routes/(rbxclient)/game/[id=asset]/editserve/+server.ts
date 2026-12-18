import { copyFile, mkdir } from "node:fs/promises"
import { error } from "@sveltejs/kit"
import { placeFileToken, requireOrbiterKey } from "$lib/server/assetAuth"
import editScript from "$lib/server/edit.lua?raw"
import { engineUserId } from "$lib/server/engineUser"
import { renderOrigin } from "$lib/server/origin"
import { SignScript } from "$lib/server/sign"
import {
	editServerToken,
	editTicketKey,
	teamCreatePlace,
} from "$lib/server/teamCreate"

// The script of a place's Team Create edit server ($lib/server/edit.lua), for
// the Orbiter, which starts it when the first editor joins. It carries the
// place's keys, so only the Orbiter may fetch it. _SERVER_PORT and
// _HOSTPING_URL are the Orbiter's to fill in.
export async function GET({ params, request }) {
	requireOrbiterKey(request)

	const id = +params.id
	const place = await teamCreatePlace(id)
	if (!place) error(404, "Place not found")
	if (!place.enabled) error(409, "Team Create is off for this place")

	const path = `../data/places/${id}`
	const file = Bun.file(path)
	if (!(await file.exists())) error(404, "The place has no file")

	// From here on the edit server is what saves this file. Keep what it was
	// before the session, should the session go wrong.
	await mkdir("../data/placebackups", { recursive: true })
	await copyFile(path, `../data/placebackups/${id}`)

	const origin = renderOrigin()
	const token = editServerToken(id, place.serverTicket)
	const script = editScript
		.replaceAll("_SITE_ORIGIN", `"${origin}"`)
		// versioned by the file's modification time: Aya.Server serves cached
		// responses first, so an unchanged URL would load an older save
		.replaceAll(
			"_MAP_LOCATION",
			`"${origin}/asset/?id=${id}&v=${file.lastModified}&token=${placeFileToken(id, place.serverTicket)}"`
		)
		.replaceAll(
			"_STATE_URL",
			`"${origin}/game/${id}/editstate?token=${token}"`
		)
		.replaceAll("_SAVE_URL", `"${origin}/game/${id}/editsave?token=${token}"`)
		.replaceAll("_PLACE_ID", id.toString())
		.replaceAll(
			"_CREATOR_ID",
			(place.owner ? engineUserId(place.owner.username) : 0).toString()
		)
		.replaceAll(
			"_EDIT_TICKET_KEY",
			`"${editTicketKey(id, place.serverTicket)}"`
		)

	return new Response(await SignScript(script))
}
