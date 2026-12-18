import { describe, expect, test } from "bun:test"
import { fetchRobloxAssetDelivery } from "./robloxAssetDelivery"

describe("fetchRobloxAssetDelivery", () => {
	test("downloads public assets through Roblox's signed CDN redirect", async () => {
		const calls: { url: string; init?: RequestInit }[] = []
		const f: typeof fetch = async (input, init) => {
			calls.push({ url: String(input), init })
			return calls.length === 1
				? new Response(null, {
						status: 302,
						headers: {
							location: "https://fts.rbxcdn.com/asset/123",
						},
					})
				: new Response("asset")
		}

		const response = await fetchRobloxAssetDelivery(f, 123)

		expect(response.status).toBe(200)
		expect(calls.map(call => call.url)).toEqual([
			"https://assetdelivery.roblox.com/v1/asset/?id=123",
			"https://fts.rbxcdn.com/asset/123",
		])
		expect(new Headers(calls[0].init?.headers).has("Cookie")).toBe(false)
		expect(new Headers(calls[1].init?.headers).has("Cookie")).toBe(false)
	})

	test("does not forward the Roblox cookie to the CDN", async () => {
		const calls: { url: string; init?: RequestInit }[] = []
		const f: typeof fetch = async (input, init) => {
			calls.push({ url: String(input), init })
			return calls.length === 1
				? new Response(null, {
						status: 302,
						headers: {
							location: "https://fts.rbxcdn.com/asset/123",
						},
					})
				: new Response("asset")
		}

		await fetchRobloxAssetDelivery(f, 123, "cookie-value")

		expect(new Headers(calls[0].init?.headers).get("Cookie")).toBe(
			".ROBLOSECURITY=cookie-value"
		)
		expect(new Headers(calls[1].init?.headers).has("Cookie")).toBe(false)
	})

	test("rejects redirects outside Roblox delivery hosts", async () => {
		const f: typeof fetch = async () =>
			new Response(null, {
				status: 302,
				headers: { location: "https://example.com/asset" },
			})

		await expect(fetchRobloxAssetDelivery(f, 123)).rejects.toThrow(
			"Roblox returned an unexpected download location"
		)
	})
})
