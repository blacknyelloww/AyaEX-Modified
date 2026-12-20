import { describe, expect, test } from "bun:test"
import { passwordError, passwordMaxLength, passwordMinLength } from "./password"

describe("passwordError", () => {
	test("accepts passwords at the supported boundaries", () => {
		expect(passwordError("p".repeat(passwordMinLength))).toBeUndefined()
		expect(passwordError("p".repeat(passwordMaxLength))).toBeUndefined()
	})

	test("rejects passwords that are too short, too long, or not strings", () => {
		expect(passwordError("p".repeat(passwordMinLength - 1))).toContain(
			"at least"
		)
		expect(passwordError("p".repeat(passwordMaxLength + 1))).toContain(
			"no more than"
		)
		expect(passwordError(undefined)).toContain("at least")
	})
})
