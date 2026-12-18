import { createReadStream, createWriteStream } from "node:fs"
import { unlink } from "node:fs/promises"
import { Transform } from "node:stream"
import { pipeline } from "node:stream/promises"
import { createGunzip } from "node:zlib"
import { error } from "@sveltejs/kit"
import { placeUploadLimit, streamToTempFile } from "$lib/server/body"
import {
	isPlaceFileAtPath,
	maxPlaceFileSize,
	writePlaceFileFromTemp,
} from "$lib/server/places"
import { requireEditServer } from "$lib/server/teamCreate"

/** Unpacks a gzip file into another, giving up past `limit` bytes. */
async function gunzipFile(from: string, to: string, limit: number) {
	let size = 0
	const counter = new Transform({
		transform(chunk: Buffer, _, done) {
			size += chunk.byteLength
			if (size > limit) done(new Error("too large"))
			else done(null, chunk)
		},
	})
	await pipeline(
		createReadStream(from),
		createGunzip(),
		counter,
		createWriteStream(to)
	)
	return size
}

// A place's Team Create edit server saves the place: the file as the body,
// gzipped (game:ServerSave() in $lib/server/edit.lua). While Team Create is
// on, this is the only thing that writes the place's file.
export async function POST({ params, request, url }) {
	const place = await requireEditServer(request, url, params.id)
	const id = place.id
	const gzipped = request.headers.get("content-encoding") === "gzip"

	// counted while it is written, whatever Content-Length says
	const upload = await streamToTempFile(
		request,
		placeUploadLimit,
		"../data/places",
		`edit-${id}`
	)
	let path = upload.path
	try {
		if (gzipped) {
			const unpacked = `${upload.path}.raw`
			try {
				await gunzipFile(upload.path, unpacked, maxPlaceFileSize)
			} catch {
				await unlink(unpacked).catch(() => {})
				error(400, "That isn't a place file, or it is too large")
			}
			await unlink(upload.path).catch(() => {})
			path = unpacked
		}
		if (!(await isPlaceFileAtPath(path)))
			error(400, "That isn't a place file")
		await writePlaceFileFromTemp(id, path)
	} catch (e) {
		await unlink(path).catch(() => {})
		await unlink(upload.path).catch(() => {})
		throw e
	}

	console.log("Place", id, "saved by its edit server")
	return new Response("OK", { headers: { "Cache-Control": "no-store" } })
}
