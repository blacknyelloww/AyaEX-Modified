export function robloxDownloadUrl(location: string, base: string) {
	const url = new URL(location, base)
	const host = url.hostname.toLowerCase()
	if (
		url.protocol !== "https:" ||
		url.port ||
		url.username ||
		url.password ||
		!(
			host === "roblox.com" ||
			host.endsWith(".roblox.com") ||
			host === "rbxcdn.com" ||
			host.endsWith(".rbxcdn.com")
		)
	)
		throw new Error("Roblox returned an unexpected download location")
	return url
}

export async function fetchRobloxAssetDelivery(
	f: typeof globalThis.fetch,
	id: number,
	cookie?: string
) {
	const headers = new Headers({ "User-Agent": "Roblox/WinInet" })
	if (cookie) headers.set("Cookie", `.ROBLOSECURITY=${cookie}`)

	let response = await f(
		`https://assetdelivery.roblox.com/v1/asset/?id=${id}`,
		{
			headers,
			redirect: "manual",
			signal: AbortSignal.timeout(20_000),
		}
	)
	const location = response.headers.get("location")
	if (response.status >= 300 && response.status < 400 && location)
		response = await f(
			robloxDownloadUrl(location, "https://assetdelivery.roblox.com/"),
			{ signal: AbortSignal.timeout(20_000) }
		)
	return response
}
