import { error, json } from "@sveltejs/kit"
import { engineIdTaken, engineUserId } from "$lib/server/engineUser"
import oneAtATime from "$lib/server/oneAtATime"
import {
	countEditServers,
	editServerStatus,
	startEditServer,
} from "$lib/server/orbiter"
import { playerTicket } from "$lib/server/playerTicket"
import ratelimit from "$lib/server/ratelimit"
import { studioUser } from "$lib/server/studioApi"
import {
	editServerAddress,
	editTicketKey,
	maxEditServers,
	requireTeamCreate,
} from "$lib/server/teamCreate"

const noStore = { "Cache-Control": "no-store" }

// Studio joins a place's Team Create session: this starts the place's edit
// server if it isn't running, and once it is, returns what Studio connects
// with. Studio asks again every second or so while it gets 202.
export async function POST({ fetch, locals, params, request }) {
	const user = studioUser(locals, request)
	const { place } = await requireTeamCreate(user, params.id)
	if (!place.enabled) error(409, "Team Create is off for this game")
	// an older account has this one's UserId, so the edit server would take
	// this user for them (registration refuses such names now)
	if (await engineIdTaken(user.username))
		error(403, "This account can't join Team Create; ask an administrator")

	// about one request a second while the server starts
	if (ratelimit(null, "teamCreateJoin", user.id, 10, 150))
		error(429, "Too many requests, try again in a few seconds")

	const status = await oneAtATime(`editServer:${place.id}`, async () => {
		const status = await editServerStatus(fetch, place.id)
		if (status !== 0) return status

		if (!(await Bun.file(`../data/places/${place.id}`).exists()))
			error(409, "This game has no place file yet")
		const running = await countEditServers(fetch)
		if (running === undefined) return
		if (running >= maxEditServers)
			error(
				503,
				"Too many games are being edited with Team Create right now, try again later"
			)
		if (ratelimit(null, "teamCreateStart", `${place.id}`, 20, 3))
			error(429, "The edit server was just started, try again shortly")

		const started = await startEditServer(fetch, place.id)
		if (!started.ok) {
			console.error("Edit server for", place.id, "failed:", started.msg)
			error(502, "Couldn't start the edit server, try again shortly")
		}
		console.log("Edit server started for place", place.id)
		return 1
	})
	if (status === undefined)
		error(502, "The edit servers can't be reached right now")
	if (status !== 2)
		return json({ status: "starting" }, { status: 202, headers: noStore })

	const server = editServerAddress(place.id)
	const userId = engineUserId(user.username)
	// editors have no character
	const characterAppearance = ""
	return json(
		{
			status: "ready",
			// the names Studio's CloudEdit join reads (StudioUtilities.cpp)
			settings: {
				MachineAddress: server.address,
				ServerPort: server.port,
				UserId: userId,
				UserName: user.username,
				CharacterAppearance: characterAppearance,
				GameId: "00000000-0000-0000-0000-000000000000",
				PlaceId: place.id,
				UniverseId: place.id,
				CreatorId: place.owner ? engineUserId(place.owner.username) : 0,
				// checked by the edit server before the editor joins
				// ($lib/server/playerTicket, with the edit server's own key)
				ClientTicket: playerTicket(
					editTicketKey(place.id, place.serverTicket),
					{ userId, name: user.username, characterAppearance }
				),
				SessionId: "",
			},
		},
		{ headers: noStore }
	)
}
