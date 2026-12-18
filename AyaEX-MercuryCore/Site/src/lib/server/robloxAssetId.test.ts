import { describe, expect, test } from "bun:test"
import { parseRobloxAssetId } from "./robloxAssetId"

describe("parseRobloxAssetId", () => {
	test("accepts Roblox catalog, library, creator-store and asset-id links", () => {
		expect(
			parseRobloxAssetId("https://www.roblox.com/catalog/12345/hat")
		).toBe(12345)
		expect(parseRobloxAssetId("roblox.com/library/12345/hat")).toBe(12345)
		expect(
			parseRobloxAssetId(
				"https://create.roblox.com/store/asset/12345/hat"
			)
		).toBe(12345)
		expect(
			parseRobloxAssetId("https://www.roblox.com/asset/?id=12345")
		).toBe(12345)
		expect(parseRobloxAssetId("rbxassetid://12345")).toBe(12345)
		expect(parseRobloxAssetId("12345")).toBe(12345)
	})

	test("rejects untrusted hosts, paths and malformed IDs", () => {
		expect(
			parseRobloxAssetId("https://roblox.com.evil.example/catalog/123")
		).toBe(undefined)
		expect(parseRobloxAssetId("https://example.com/catalog/123")).toBe(
			undefined
		)
		expect(parseRobloxAssetId("http://www.roblox.com/catalog/123")).toBe(
			undefined
		)
		expect(parseRobloxAssetId("https://www.roblox.com/users/123")).toBe(
			undefined
		)
		expect(parseRobloxAssetId("https://www.roblox.com/catalog/0/hat")).toBe(
			undefined
		)
		expect(
			parseRobloxAssetId("https://www.roblox.com:8443/catalog/123")
		).toBe(undefined)
	})
})
