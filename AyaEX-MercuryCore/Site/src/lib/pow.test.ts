import { describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { search, sha256Hex, zeroBits } from "./pow"

const reference = (s: string) => createHash("sha256").update(s).digest("hex")
const first32 = (s: string) =>
	createHash("sha256").update(s).digest().readUInt32BE(0)

describe("sha256", () => {
	test("matches node:crypto for every length that fits one block", () => {
		for (let n = 0; n <= 55; n++) {
			const message = "0123456789abcdef:".repeat(4).slice(0, n)
			expect(sha256Hex(message)).toBe(reference(message))
		}
	})
	test("known value", () => {
		expect(sha256Hex("abc")).toBe(
			"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
		)
	})
	test("refuses messages longer than one block", () => {
		expect(() => sha256Hex("x".repeat(56))).toThrow()
	})
})

describe("search", () => {
	const salt = "5f0c3a9e1b7d4c2a8e6f0b1d3c5a7e9f"

	test("finds a nonce with enough zero bits", () => {
		for (const bits of [1, 8, 14]) {
			const nonce = search(salt, bits, 3, 0, 1 << 22)
			expect(nonce).toMatch(/^3\d{12}$/)
			expect(
				zeroBits(first32(`${salt}:${nonce}`))
			).toBeGreaterThanOrEqual(bits)
		}
	})
	test("solvers never try the same nonces", () => {
		const a = search(salt, 12, 0, 0, 1 << 20)
		const b = search(salt, 12, 1, 0, 1 << 20)
		expect(a?.[0]).toBe("0")
		expect(b?.[0]).toBe("1")
	})
	test("carries the counter and continues from `from`", () => {
		// nothing in a range of 1 unless that one nonce works; the next call
		// picks up where it stopped
		const found = search(salt, 10, 0, 0, 1 << 20)
		const at = Number(found?.slice(1))
		expect(search(salt, 10, 0, at, 1)).toBe(found)
		expect(search(salt, 10, 0, 999, 2)).toBeUndefined() // 999 -> 1000
	})
	test("speed", () => {
		const count = 1_000_000
		const start = performance.now()
		search(salt, 32, 0, 0, count)
		const seconds = (performance.now() - start) / 1000
		console.log(
			`${(count / seconds / 1e6).toFixed(2)} million hashes a second`
		)
	})
})
