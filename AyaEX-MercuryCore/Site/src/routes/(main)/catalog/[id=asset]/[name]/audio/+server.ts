// An audio asset's sound, for the player on its catalog page and in the
// approval queue. (Games get the same file from /asset.)

import { error } from "@sveltejs/kit"
import { type AudioFormat, audioMimeTypes } from "$lib/server/audioAsset"
import { authorise } from "$lib/server/auth"
import { fileHead } from "$lib/server/body"
import { db, Record } from "$lib/server/surreal"
import assetQuery from "./asset.surql"

type Asset = {
	visibility: string
	type: number
	creator?: string
}

export async function GET({ locals, params }) {
	const { user } = await authorise(locals)
	const id = +params.id
	const [[asset]] = await db.query<Asset[][]>(assetQuery, {
		asset: Record("asset", id),
	})
	if (asset?.type !== 3 || asset.visibility === "Moderated")
		error(404, "Not Found")
	// pending audio is for its creator and whoever reviews it
	if (
		asset.visibility !== "Visible" &&
		asset.creator !== user.id &&
		user.permissionLevel < 3
	)
		error(404, "Not Found")

	const path = `../data/assets/${id}`
	const file = Bun.file(path)
	if (!(await file.exists())) error(404, "Not Found")

	// checked when it was uploaded, so the first bytes tell the format
	const head = new TextDecoder().decode(await fileHead(path, 4))
	const format: AudioFormat =
		head === "OggS" ? "ogg" : head === "RIFF" ? "wav" : "mp3"

	return new Response(file, {
		headers: {
			"Content-Type": audioMimeTypes[format],
			"Cache-Control": "private, max-age=300",
			"X-Content-Type-Options": "nosniff",
		},
	})
}
