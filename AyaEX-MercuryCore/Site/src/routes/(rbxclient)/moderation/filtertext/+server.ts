import { error, json } from "@sveltejs/kit"
import { requireServerKey } from "$lib/server/assetAuth"
import { filterChat } from "$lib/server/chatFilter"

// The chat filter for gameservers: Roblox's moderation/filtertext. The host
// script turns it on for player chat (Players:SetChatFilterUrl), and games'
// Chat:FilterString...Async calls come here as well. The request is a form
// with the text (and filters=white&filters=black, the policies for younger
// and older players); both get the same filter (lib/server/chatFilter).
// Caddy marks the request as octet-stream, as a gameserver's form POST has no
// Origin and SvelteKit would refuse it as a cross-site form.
export async function POST({ request }) {
	requireServerKey(request)
	const body = await request.text()
	if (body.length > 16384) error(413, "Text too long")

	const filtered = filterChat(new URLSearchParams(body).get("text") ?? "")
	return json({ success: true, data: { white: filtered, black: filtered } })
}
