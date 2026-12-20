import fs from "node:fs"
import config from "$lib/server/config"
import { renderOrigin } from "$lib/server/origin"
import { db, Record } from "$lib/server/surreal"
import createRenderQuery from "./createRender.surql"
import renderQuery from "./render.surql"

export type RenderType = "Clothing" | "Avatar" | "Model" | "Mesh"
export type Status = "Pending" | "Rendering" | "Completed" | "Error"

type Render = {
	status: Status
}

type BodyColours = {
	Head: number
	LeftArm: number
	LeftLeg: number
	RightArm: number
	RightLeg: number
	Torso: number
}

type AvatarSettings = {
	avatarRig?: string
	bodyColours: BodyColours
}

/**
 * Requests a render from RCCService
 * @param renderType The type of render to request, "Clothing", "Avatar", "Model", or "Mesh".
 * @param relativeId If "Avatar", the id of the user to render their avatar, otherwise the id of the asset to render.
 * @param relativeName If "Avatar", the name of the user to render their avatar.
 * @param wait Whether to wait for the render to be completed before resolving.
 */
export default async function (
	f: typeof globalThis.fetch,
	renderType: RenderType,
	relativeId: string | number,
	relativeName = relativeId,
	wait = false
) {
	// console.log(
	// 	`Requesting render of type ${renderType} for ${relativeId} (${relativeName})`
	// )

	const params = Object.freeze({ renderType, relativeId })
	const [, , render] = await db.query<Render[]>(renderQuery, params)
	if (render && render.status !== "Error") return

	// If the render doesn't exist or if the last one errored, create a new render
	const [, renderId] = await db.query<string[]>(createRenderQuery, params)

	// console.log(`Created new render with ID ${renderId}`)

	// Tap in rcc
	const path =
		renderType === "Avatar" ? "../data/avatars" : "../data/thumbnails"
	if (!fs.existsSync(path)) fs.mkdirSync(path)

	// Send the script to the RCCService proxy
	const scriptFile = Bun.file(`../data/server/render/render${renderType}.lua`)
	if (!(await scriptFile.exists()))
		throw new Error(`Script file for ${renderType} does not exist`)

	const pingUrl = `http://localhost:64990/ping/${renderId}` // the proxy will handle sending to /api/render/update

	// avatars render as the user's avatar type (lib/rigTypes.ts)
	let avatarRig = "R6"
	let bodyColours: BodyColours | undefined
	if (renderType === "Avatar") {
		const [[settings]] = await db.query<AvatarSettings[][]>(
			"SELECT avatarRig, bodyColours FROM $user",
			{ user: Record("user", relativeId.toString()) }
		)
		if (!settings)
			throw new Error(
				`User ${relativeId} not found while preparing avatar render`
			)
		if (!settings.bodyColours)
			throw new Error(
				`User ${relativeId} has no body colours to render`
			)
		if (settings.avatarRig === "R15") avatarRig = settings.avatarRig
		bodyColours = settings.bodyColours
	}

	let script = (await scriptFile.text())
		.replaceAll("_BASE_URL", `"${new URL(renderOrigin()).host}"`)
		.replaceAll("_RENDER_TYPE", `"${renderType}"`)
		.replaceAll("_ASSET_ID", `"${relativeName}"`) // TODO: make not string
		.replaceAll("_PING_URL", `"${pingUrl}"`)
		.replaceAll("_AVATAR_RIG", `"${avatarRig}"`)
	if (bodyColours) {
		script = script
			.replaceAll("_BODY_HEAD", bodyColours.Head.toString())
			.replaceAll("_BODY_LEFT_ARM", bodyColours.LeftArm.toString())
			.replaceAll("_BODY_LEFT_LEG", bodyColours.LeftLeg.toString())
			.replaceAll("_BODY_RIGHT_ARM", bodyColours.RightArm.toString())
			.replaceAll("_BODY_RIGHT_LEG", bodyColours.RightLeg.toString())
			.replaceAll("_BODY_TORSO", bodyColours.Torso.toString())
	}

	// If the file doesn't exist, wait for it to be created
	// if it does exist, wait for it to be modified
	let stopWaiting: (() => void) | undefined
	const waiter =
		wait &&
		new Promise<void>((resolve, reject) => {
			// console.log(`Waiting for render file at ${path}`)
			let watcher: fs.FSWatcher | undefined
			let settled = false
			const timer = setTimeout(
				() => finish(new Error(`Timed out waiting for ${renderType} render`)),
				25_000
			)
			const finish = (err?: Error) => {
				if (settled) return
				settled = true
				stopWaiting = undefined
				watcher?.close()
				clearTimeout(timer)
				if (err) reject(err)
				else resolve()
			}
			stopWaiting = () => finish()
			try {
				watcher = fs.watch(path, (_, filename) => {
					if (!filename?.startsWith(relativeId.toString())) {
						// console.log(`Ignoring change to ${filename}`)
						return
					}
					finish()
					// console.log("Watcher detected change!")
				})
				// console.log("Watcher started")
			} catch (e) {
				// console.log("Watcher failed!", e)
				finish(e instanceof Error ? e : new Error(String(e)))
			}
		})

	// console.log(
	// 	`Sending render request to RCCService for render ID ${renderId}`
	// )
	try {
		const response = await f(`${config.RCCServiceProxyURL}/${renderId}`, {
			method: "post",
			body: script,
		})
		if (!response.ok)
			throw new Error(
				`RCC render request failed (HTTP ${response.status})`
			)
		await waiter
	} catch (e) {
		stopWaiting?.()
		throw e
	}
}
