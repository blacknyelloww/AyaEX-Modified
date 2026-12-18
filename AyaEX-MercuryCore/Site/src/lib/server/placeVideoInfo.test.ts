import { describe, expect, test } from "bun:test"
import placeVideoInfo from "./placeVideoInfo"

describe("placeVideoInfo", () => {
	test("includes the place and creator names as safe CDATA text", () => {
		const info = placeVideoInfo("My ]]> Place", "Aya ]]> User")

		expect(info).toContain(
			"<media:title type=\"plain\"><![CDATA[My ]]]]><![CDATA[> Place]]></media:title>"
		)
		expect(info).toContain(
			"<media:description type=\"plain\"><![CDATA[Created by Aya ]]]]><![CDATA[> User]]></media:description>"
		)
	})
})
