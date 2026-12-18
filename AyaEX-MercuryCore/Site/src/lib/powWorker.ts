// A Web Worker for the proof of work (powClient.svelte.ts): tries the nonces
// of one solver index until one works, telling the page how many it tried.

import { search } from "./pow"

const chunk = 1 << 16
const last = 1e12 // the counter's 12 digits

self.onmessage = (
	e: MessageEvent<{ salt: string; bits: number; index: number }>
) => {
	const { salt, bits, index } = e.data
	for (let from = 0; from < last; from += chunk) {
		const nonce = search(salt, bits, index, from, chunk)
		if (nonce !== undefined) return self.postMessage({ nonce })
		self.postMessage({ tried: chunk })
	}
	self.postMessage({ exhausted: true })
}
