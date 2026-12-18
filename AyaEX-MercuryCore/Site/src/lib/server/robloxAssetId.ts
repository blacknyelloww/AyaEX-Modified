const robloxHosts = new Set([
	"roblox.com",
	"www.roblox.com",
	"create.roblox.com",
])

export function parseRobloxAssetId(input: string) {
	const value = input.trim()
	if (!value || value.length > 2048) return

	let id: string | null | undefined
	if (/^\d{1,15}$/.test(value)) {
		id = value
	} else {
		const assetId = value.match(/^rbxassetid:\/\/(\d{1,15})$/i)
		if (assetId) {
			id = assetId[1]
		} else {
			let url: URL
			try {
				url = new URL(
					value.includes("://") ? value : `https://${value}`
				)
			} catch {
				return
			}

			if (
				url.protocol !== "https:" ||
				url.port ||
				url.username ||
				url.password ||
				!robloxHosts.has(url.hostname.toLowerCase())
			)
				return

			if (url.hostname === "create.roblox.com")
				id = url.pathname.match(
					/^\/store\/asset\/(\d{1,15})(?:\/|$)/i
				)?.[1]
			else {
				id =
					url.pathname.match(
						/^\/(?:catalog|library)\/(\d{1,15})(?:\/|$)/i
					)?.[1] ??
					(url.pathname === "/asset" || url.pathname === "/asset/"
						? url.searchParams.get("id")
						: undefined)
			}
		}
	}

	if (!id || !/^\d{1,15}$/.test(id)) return
	const numericId = Number(id)
	return Number.isSafeInteger(numericId) && numericId > 0
		? numericId
		: undefined
}
