import { allowedEditorIds, requireEditServer } from "$lib/server/teamCreate"

// A place's edit server asks this every few seconds: is Team Create still on,
// who may be connected, and how many times editors asked for a save. Three
// lines, easy for its Lua to read (see $lib/server/edit.lua):
//
//	on | off
//	engine UserIds, comma separated
//	the save request count
//
// The server removes anyone who isn't listed, saves when the count changes,
// and saves and closes once Team Create is off.
export async function GET({ params, request, url }) {
	const place = await requireEditServer(request, url, params.id)
	const ids = place.enabled ? await allowedEditorIds(place) : []
	return new Response(
		`${place.enabled ? "on" : "off"}\n${ids.join(",")}\n${place.save}\n`,
		{ headers: { "Cache-Control": "no-store" } }
	)
}
