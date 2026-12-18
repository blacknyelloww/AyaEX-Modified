import fs from "node:fs/promises"
import { error, fail } from "@sveltejs/kit"
import { approvalQueueTypes } from "$lib/assetTypes"
import { assetRegex } from "$lib/paramTests"
import { authorise } from "$lib/server/auth"
import ratelimit from "$lib/server/ratelimit"
import requestRender from "$lib/server/requestRender"
import { db, Record } from "$lib/server/surreal"
import type { RequestEvent } from "./$types.d"
import assetsQuery from "./asset.surql"
import iaidQuery from "./iaid.surql"
import purgeQuery from "./purge.surql"
import visibilityQuery from "./visibility.surql"

type Asset = {
	name: string
	price: number
	id: number
	type: number
	creator: BasicUser
	imageAsset?: {
		id: number
		name: string
	}
}

export async function load({ locals }) {
	await authorise(locals, 3)

	const [assets] = await db.query<Asset[][]>(assetsQuery, {
		types: approvalQueueTypes,
	})
	return { assets }
}

async function getData({ locals, url }: RequestEvent) {
	const { user } = await authorise(locals, 3)
	const assetId = url.searchParams.get("id")

	if (!assetId) error(400, "Missing asset ID")
	if (!assetRegex.test(assetId)) error(400, `Invalid asset ID: ${assetId}`)
	const id = +assetId

	const params = Object.freeze({
		user: Record("user", user.id),
		asset: Record("asset", id),
	})
	const [[asset]] = await db.query<
		{ name: string; visibility: string; type: number }[][]
	>("SELECT name, visibility, type FROM $asset", params)
	if (!asset) error(404, "Asset not found")

	// Catalog managers (level 3) work the pending queue only: the same
	// assets the list shows. Anything else, such as a visible asset made by
	// staff, is for moderators and up (like the catalog's settings page)
	if (
		user.permissionLevel < 4 &&
		(asset.visibility !== "Pending" ||
			!approvalQueueTypes.includes(asset.type))
	)
		error(403, "This asset is not in the pending queue")

	return { user, id, params, assetName: asset.name }
}

// it goes like this, the bug, the fix
// the pull request, the git commit
// the coder's late-night screams
// of hallelujah
export const actions: import("./$types").Actions = {}
actions.approve = async e => {
	const { id, params, assetName } = await getData(e)
	await db.query(visibilityQuery, {
		...params,
		visibility: "Visible",
		note: `Approve asset ${assetName} (id ${id})`,
	})
}
actions.deny = async e => {
	const { id, params, assetName } = await getData(e)
	await db.query(visibilityQuery, {
		...params,
		visibility: "Moderated",
		note: `Moderate asset ${assetName} (id ${id})`,
	})
}
actions.rerender = async e => {
	const { user, id } = await getData(e)
	const limit = ratelimit(null, "rerender", user.id, 10)
	if (limit) return limit

	try {
		await requestRender(e.fetch, "Clothing", id)
	} catch (e) {
		console.error(e)
		fail(500, { msg: "Failed to request render" })
	}
}
actions.purge = async e => {
	// Nuclear option
	const { id, params, assetName } = await getData(e)
	const [[found]] = await db.query<{ iaid?: number }[][]>(iaidQuery, {
		asset: Record("asset", id),
	})
	// audio has no image asset or thumbnail
	const iaid = found?.iaid

	await Promise.all([
		db.query(purgeQuery, {
			...params,
			note: `Purge asset ${assetName} (id ${id})`,
			imageAsset: iaid ? Record("asset", iaid) : undefined,
		}),
		fs.rm(`../data/assets/${id}`, { force: true }),
		iaid && fs.rm(`../data/assets/${iaid}`, { force: true }),
		fs.rm(`../data/thumbnails/${id}`, { force: true }),
	])
}
