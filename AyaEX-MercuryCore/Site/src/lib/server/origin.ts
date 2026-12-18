import { env } from "$env/dynamic/private"
import config from "$lib/server/config"

/**
 * The public origin of the Site, including its scheme, e.g. http://localhost:8010 or https://mercs.dev
 */
export const siteOrigin = () =>
	(env.ORIGIN || `https://${config.Domain}`).replace(/\/+$/, "")

export const renderOrigin = () =>
	(env.RCC_RENDER_ORIGIN || siteOrigin()).replace(/\/+$/, "")

export const isSiteOrigin = (request: Request) => {
	const origin = request.headers.get("origin")
	if (!origin || origin === siteOrigin()) return true

	const host = request.headers.get("host")?.toLowerCase()
	const forwardedHost = request.headers
		.get("x-forwarded-host")
		?.split(",")[0]
		.trim()
		.toLowerCase()
	const forwardedProto = request.headers
		.get("x-forwarded-proto")
		?.split(",")[0]
		.trim()
		.toLowerCase()
	const configured = new URL(siteOrigin())

	return (
		(host === "localhost" || host?.startsWith("localhost:")) &&
		forwardedHost === configured.host.toLowerCase() &&
		forwardedProto === configured.protocol.slice(0, -1) &&
		origin.toLowerCase() === `${forwardedProto}://${host}`
	)
}
