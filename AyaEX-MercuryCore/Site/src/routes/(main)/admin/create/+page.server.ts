import fs from "node:fs"
import { rename, unlink } from "node:fs/promises"
import { env } from "$env/dynamic/private"
import { OPEN_CLOUD_KEY } from "$env/static/private"
import { redirect } from "@sveltejs/kit"
import { type } from "arktype"
import types, { typeToNumber } from "$lib/assetTypes"
import { authorise } from "$lib/server/auth"
import {
	assetUploadLimit,
	fileHead,
	streamResponseToTempFile,
} from "$lib/server/body"
import formError from "$lib/server/formError"
import {
	fetchRobloxAssetDelivery,
	robloxDownloadUrl,
} from "$lib/server/robloxAssetDelivery"
import { parseRobloxAssetId } from "$lib/server/robloxAssetId"
import requestRender from "$lib/server/requestRender"
import { db, Record } from "$lib/server/surreal"
import { arktype, superValidate } from "$lib/server/validate"
import { isXML } from "$lib/server/xml.js"
import createQuery from "./create.surql"

const schema = type({
	type: type
		.enumerated(...Object.values(types))
		.pipe.try(t => {
			const num = typeToNumber[t]
			if (!num) throw new Error("Invalid asset type")
			return num
		})
		.configure({
			problem: "must be a valid asset type",
		}),
	name: "string <= 50",
	description: "(string <= 1000) | undefined",
	price: "0 <= number.integer <= 999",
	asset: "(File | undefined)?",
	robloxAsset: "(string | undefined)?",
	redistributionConfirmed: "(boolean | undefined)?",
})

async function fetchRobloxAsset(f: typeof globalThis.fetch, id: number) {
	const publicResponse = await fetchRobloxAssetDelivery(f, id)
	if (publicResponse.ok) return publicResponse

	let cookieResponse: Response | undefined
	if (env.ROBLOSECURITY) {
		cookieResponse = await fetchRobloxAssetDelivery(
			f,
			id,
			env.ROBLOSECURITY
		)
		if (cookieResponse.ok || !OPEN_CLOUD_KEY) return cookieResponse
	}

	if (!OPEN_CLOUD_KEY) throw new Error("No Roblox asset access is configured")
	const openCloudResponse = await f(
		`https://apis.roblox.com/asset-delivery-api/v1/assetId/${id}`,
		{
			headers: { "X-API-Key": OPEN_CLOUD_KEY },
			signal: AbortSignal.timeout(10_000),
		}
	)
	if (!openCloudResponse.ok) return cookieResponse ?? openCloudResponse

	const delivery: unknown = await openCloudResponse.json()
	if (
		typeof delivery !== "object" ||
		delivery === null ||
		!("location" in delivery) ||
		typeof delivery.location !== "string"
	)
		throw new Error("Roblox Open Cloud returned no asset location")

	return await f(
		robloxDownloadUrl(
			delivery.location,
			"https://apis.roblox.com/asset-delivery-api/"
		),
		{ signal: AbortSignal.timeout(20_000) }
	)
}

export async function load({ locals }) {
	await authorise(locals, 3)

	return {
		form: await superValidate(arktype(schema)),
	}
}

export const actions: import("./$types").Actions = {}
actions.default = async ({ fetch: f, locals, request }) => {
	const { user } = await authorise(locals, 3)
	const form = await superValidate(request, arktype(schema))
	if (!form.valid) return formError(form)

	const { data } = form
	const { asset, description, name, price, type: assetType } = data
	let assetName = name.trim()
	const file = asset && asset.size > 0 ? asset : undefined
	const robloxAsset = data.robloxAsset?.trim()
	const sourceAssetId = robloxAsset
		? parseRobloxAssetId(robloxAsset)
		: undefined
	form.data.asset = undefined

	if (robloxAsset && !sourceAssetId)
		return formError(
			form,
			["robloxAsset"],
			["Enter a valid Roblox asset link or ID"]
		)
	if (file && robloxAsset)
		return formError(
			form,
			["asset"],
			["Upload a file or import a Roblox link, not both"]
		)
	if (!file && !robloxAsset)
		return formError(
			form,
			["asset"],
			["Upload a file or enter a Roblox hat link"]
		)
	if (robloxAsset && assetType !== 8)
		return formError(
			form,
			["type"],
			["Roblox link import is only available for hats"]
		)
	if (robloxAsset && !data.redistributionConfirmed)
		return formError(
			form,
			["redistributionConfirmed"],
			["Confirm that you have permission to redistribute this hat"]
		)
	if (!sourceAssetId && assetName.length < 3)
		return formError(
			form,
			["name"],
			["Asset name must be at least 3 characters"]
		)

	let importedPath: string | undefined
	if (sourceAssetId) {
		let detailsResponse: Response
		try {
			detailsResponse = await f(
				`https://economy.roblox.com/v2/assets/${sourceAssetId}/details`,
				{ signal: AbortSignal.timeout(10_000) }
			)
		} catch (e) {
			console.error("Roblox hat details request failed", e)
			return formError(
				form,
				["robloxAsset"],
				["Could not verify this Roblox asset. Try again later."]
			)
		}
		if (!detailsResponse.ok)
			return formError(
				form,
				["robloxAsset"],
				[
					`Roblox asset verification failed (HTTP ${detailsResponse.status})`,
				]
			)

		let details: unknown
		try {
			details = await detailsResponse.json()
		} catch (e) {
			console.error("Roblox returned invalid hat details", e)
			return formError(
				form,
				["robloxAsset"],
				["Roblox returned invalid asset details"]
			)
		}
		if (
			typeof details !== "object" ||
			details === null ||
			!("AssetTypeId" in details) ||
			details.AssetTypeId !== 8
		)
			return formError(
				form,
				["robloxAsset"],
				["That Roblox asset is not a hat"]
			)
		if (!assetName) {
			assetName =
				"Name" in details && typeof details.Name === "string"
					? details.Name.trim()
					: ""
		}
		if (assetName.length < 3 || assetName.length > 50)
			return formError(
				form,
				["name"],
				["Enter a name between 3 and 50 characters"]
			)

		let response: Response
		try {
			response = await fetchRobloxAsset(f, sourceAssetId)
		} catch (e) {
			console.error("Roblox asset delivery request failed", e)
			return formError(
				form,
				["robloxAsset"],
				[
					e instanceof Error &&
					e.message === "No Roblox asset access is configured"
						? "Roblox did not allow a public download. Configure an authorized Roblox cookie or Open Cloud asset permission."
						: "Could not download this Roblox hat. Check asset access and try again.",
				]
			)
		}
		if (!response.ok)
			return formError(
				form,
				["robloxAsset"],
				[
					response.status === 401
						? "Roblox denied the download (401). Check the configured Roblox cookie or Open Cloud asset permissions."
						: `Roblox hat download failed (HTTP ${response.status})`,
				]
			)

		try {
			const downloaded = await streamResponseToTempFile(
				response,
				assetUploadLimit,
				"../data/assets",
				`roblox-hat-${sourceAssetId}`
			)
			importedPath = downloaded.path
			const header = new TextDecoder().decode(
				await fileHead(importedPath, 7)
			)
			if (downloaded.size < 8 || header !== "<roblox") {
				await unlink(importedPath)
				importedPath = undefined
				return formError(
					form,
					["robloxAsset"],
					["Roblox did not return a valid hat model file"]
				)
			}
		} catch (e) {
			console.error("Roblox hat download could not be saved", e)
			if (importedPath) {
				await unlink(importedPath).catch(cleanupError =>
					console.error(
						"Failed to clean up temporary Roblox hat file",
						cleanupError
					)
				)
				importedPath = undefined
			}
			return formError(
				form,
				["robloxAsset"],
				[
					"Hat must be smaller than 20MB and available to the configured Roblox account",
				]
			)
		}
	}

	const buf = file ? await file.arrayBuffer() : undefined
	// to prevent faces being uploaded as images
	if (assetType === 18 && buf && !isXML(buf))
		return formError(form, ["asset"], ["Face assets must be in XML format"])

	if (!fs.existsSync("../data/assets")) fs.mkdirSync("../data/assets")
	if (!fs.existsSync("../data/thumbnails")) fs.mkdirSync("../data/thumbnails")

	try {
		const [, id] = await db.query<string[]>(createQuery, {
			description,
			name: assetName,
			price,
			assetType,
			user: Record("user", user.id),
		})

		if (importedPath) {
			await rename(importedPath, `../data/assets/${id}`)
			importedPath = undefined
		} else if (buf) {
			await Bun.write(`../data/assets/${id}`, buf)
		}
		await db.run("fn::auditLog", [
			"Administration",
			`Create asset ${id} "${assetName}"${
				sourceAssetId
					? ` from Roblox asset ${sourceAssetId} (redistribution confirmed)`
					: ""
			}`,
			Record("user", user.id),
		])

		let thumbnailFailed = false
		if (assetType === 8)
			try {
				await requestRender(f, "Model", id, id, true)
			} catch (e) {
				console.error(`Failed to render thumbnail for asset ${id}`, e)
				thumbnailFailed = true
			}

		redirect(
			302,
			`/catalog/${id}${thumbnailFailed ? "?thumbnail=failed" : ""}`
		)
	} finally {
		if (importedPath)
			await unlink(importedPath).catch(e =>
				console.error("Failed to clean up temporary Roblox hat file", e)
			)
	}
}
