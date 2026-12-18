// The proof of work in front of registration and applications
// (lib/server/pow.ts): the browser has to find a nonce for which
// SHA-256("<salt>:<nonce>") starts with a number of zero bits. Each extra bit
// doubles the work on average; checking an answer takes one hash.
//
// This file is shared by the browser (powClient.svelte.ts, powWorker.ts),
// the Site and the tests: a small SHA-256 for one-block messages, fast enough
// to try millions of nonces a second without allocating.

export const powActions = ["register", "apply"] as const
export type PowAction = (typeof powActions)[number]

/** What GET /api/pow gives the browser */
export type PowChallenge =
	| { off: true }
	| {
			off?: false
			token: string
			salt: string
			bits: number
			/** milliseconds until it expires */
			ttl: number
	  }

/** What the browser sends back with the registration or application */
export type PowProof = { token: string; nonce: string }

/** Nonces are decimal digits: the solver's index, then a 12-digit counter */
export const nonceTest = /^\d{1,20}$/
const counterDigits = 12

const K = new Uint32Array([
	0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
	0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
	0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
	0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
	0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
	0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
	0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
	0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
	0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
	0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
	0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])
const H = [
	0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
	0x1f83d9ab, 0x5be0cd19,
]
const W = new Uint32Array(64)

/** SHA-256's compression of one 64-byte block from the initial state, into `out` */
function compress(block: Uint8Array, out: Uint32Array) {
	for (let i = 0; i < 16; i++) {
		const j = i * 4
		W[i] =
			(block[j] << 24) |
			(block[j + 1] << 16) |
			(block[j + 2] << 8) |
			block[j + 3]
	}
	for (let i = 16; i < 64; i++) {
		const a = W[i - 15]
		const b = W[i - 2]
		const s0 =
			((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3)
		const s1 =
			((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10)
		W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0
	}
	let a = H[0]
	let b = H[1]
	let c = H[2]
	let d = H[3]
	let e = H[4]
	let f = H[5]
	let g = H[6]
	let h = H[7]
	for (let i = 0; i < 64; i++) {
		const S1 =
			((e >>> 6) | (e << 26)) ^
			((e >>> 11) | (e << 21)) ^
			((e >>> 25) | (e << 7))
		const ch = (e & f) ^ (~e & g)
		const t1 = (h + S1 + ch + K[i] + W[i]) | 0
		const S0 =
			((a >>> 2) | (a << 30)) ^
			((a >>> 13) | (a << 19)) ^
			((a >>> 22) | (a << 10))
		const maj = (a & b) ^ (a & c) ^ (b & c)
		const t2 = (S0 + maj) | 0
		h = g
		g = f
		f = e
		e = (d + t1) | 0
		d = c
		c = b
		b = a
		a = (t1 + t2) | 0
	}
	out[0] = H[0] + a
	out[1] = H[1] + b
	out[2] = H[2] + c
	out[3] = H[3] + d
	out[4] = H[4] + e
	out[5] = H[5] + f
	out[6] = H[6] + g
	out[7] = H[7] + h
}

/** A padded single SHA-256 block holding an ASCII message under 56 bytes */
function blockOf(message: string) {
	if (message.length > 55) throw new Error("Message too long for one block")
	const block = new Uint8Array(64)
	for (let i = 0; i < message.length; i++) block[i] = message.charCodeAt(i)
	block[message.length] = 0x80
	const bitLength = message.length * 8
	block[62] = bitLength >>> 8
	block[63] = bitLength & 0xff
	return block
}

/** SHA-256 of a short ASCII message, as hex (tests compare it with node:crypto) */
export function sha256Hex(message: string) {
	const out = new Uint32Array(8)
	compress(blockOf(message), out)
	return Array.from(out, w => w.toString(16).padStart(8, "0")).join("")
}

/** How many zero bits a hash, given its first 32 bits, starts with (at most 32) */
export const zeroBits = (first32: number) => Math.clz32(first32)

/**
 * Searches for a nonce. Solver `index` (0-9) tries the nonces
 * "<index><counter>" from `from` up to `from + count`, so solvers running at
 * the same time never try the same one.
 * @returns The nonce found, or undefined.
 */
export function search(
	salt: string,
	bits: number,
	index: number,
	from: number,
	count: number
): string | undefined {
	const prefix = `${salt}:${index}`
	const block = blockOf(prefix + "0".repeat(counterDigits))
	const out = new Uint32Array(8)
	// write the counter's digits, then count up in place like an odometer
	const start = prefix.length
	const end = start + counterDigits
	let n = from
	for (let i = end - 1; i >= start; i--) {
		block[i] = 48 + (n % 10)
		n = Math.floor(n / 10)
	}
	for (let tried = 0; tried < count; tried++) {
		compress(block, out)
		if (Math.clz32(out[0]) >= bits)
			return `${index}${String.fromCharCode(...block.subarray(start, end))}`
		let i = end - 1
		while (i >= start && block[i] === 57) block[i--] = 48
		if (i < start) return // the counter ran out
		block[i]++
	}
}
