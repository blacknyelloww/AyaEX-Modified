// Solves the proof of work for registering or applying to join
// (lib/server/pow.ts) in the background while the form is being filled in:
// on Web Workers, leaving a core for the page, or on the page itself where
// workers can't run.

import {
	type PowAction,
	type PowChallenge,
	type PowProof,
	search,
} from "$lib/pow"
import PowWorker from "./powWorker.ts?worker"

type Solved = PowProof & { expires: number }

/** Proofs this close to expiring are solved again rather than sent */
const margin = 60e3

export class Pow {
	/** 0 to 1, an estimate: finding a nonce is luck, so it can stop at 99% for a bit */
	progress = $state(0)
	status: "idle" | "working" | "ready" | "off" | "failed" = $state("idle")
	error = $state("")

	#action: PowAction
	#job: Promise<Solved | null> | null = null
	#workers: Worker[] = []
	#cancel: (() => void) | null = null
	#run = 0 // which start() the work in progress belongs to

	constructor(action: PowAction) {
		this.#action = action
	}

	/** Starts on a new challenge, dropping any work in progress */
	start() {
		this.stop()
		const job = this.#solveNew(this.#run)
		job.catch(() => {}) // reported through status and error, and by proof()
		this.#job = job
	}

	/** Stops working, e.g. when the page is left */
	stop() {
		this.#run++
		this.#terminate()
		this.#cancel?.()
		this.#job = null
	}

	/**
	 * The proof to send with one registration or application, waiting for it
	 * if it isn't ready yet (null if the site doesn't ask for one). A proof
	 * works once: call start() again if the submission failed.
	 */
	async proof(): Promise<PowProof | null> {
		if (!this.#job || this.status === "failed") this.start()
		let solved = await this.#job
		if (solved && solved.expires - Date.now() < margin) {
			this.start()
			solved = await this.#job
		}
		this.#job = null
		return solved && { token: solved.token, nonce: solved.nonce }
	}

	/** How many hashes a second this device tries, measured for `ms` (Admin > Invites) */
	async measure(ms = 2000) {
		this.stop()
		const run = this.#run
		let tried = 0
		const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)), b =>
			b.toString(16).padStart(2, "0")
		).join("")
		const started = performance.now()
		// 32 bits: practically never found, so it runs until stopped
		this.#solve(salt, 32, run, n => (tried += n)).catch(() => {})
		await new Promise(resolve => setTimeout(resolve, ms))
		const seconds = (performance.now() - started) / 1000
		this.stop()
		this.status = "idle"
		this.progress = 0
		return tried / seconds
	}

	#terminate() {
		for (const worker of this.#workers) worker.terminate()
		this.#workers = []
	}

	async #solveNew(run: number): Promise<Solved | null> {
		this.status = "working"
		this.progress = 0
		this.error = ""
		try {
			const res = await fetch(`/api/pow?action=${this.#action}`, {
				cache: "no-store",
			})
			const challenge: PowChallenge & { message?: string } = await res
				.json()
				.catch(() => ({}))
			if (!res.ok)
				throw new Error(
					challenge.message ||
						"Couldn't start the check that keeps bots out"
				)
			if (challenge.off) {
				if (run === this.#run) this.status = "off"
				return null
			}
			// by this browser's clock, which needn't agree with the site's
			const expires = Date.now() + challenge.ttl
			const nonce = await this.#solve(challenge.salt, challenge.bits, run)
			if (run === this.#run) {
				this.status = "ready"
				this.progress = 1
			}
			return { token: challenge.token, nonce, expires }
		} catch (e) {
			if (run === this.#run) {
				this.status = "failed"
				this.error = (e as Error).message
			}
			throw e
		}
	}

	#solve(
		salt: string,
		bits: number,
		run: number,
		onTried?: (n: number) => void
	) {
		const expected = 2 ** bits
		let tried = 0
		const count = (n: number) => {
			tried += n
			onTried?.(n)
			if (run === this.#run)
				this.progress = Math.min(0.99, tried / expected)
		}

		return new Promise<string>((resolve, reject) => {
			let settled = false
			const done = (nonce: string) => {
				if (settled) return
				settled = true
				this.#terminate()
				resolve(nonce)
			}
			// stop() ends it, so nothing waits for workers that are gone
			this.#cancel = () => {
				if (settled) return
				settled = true
				reject(new Error("Stopped"))
			}
			// without workers (blocked, or not supported), the page does the work
			const fallback = () => {
				if (settled) return
				this.#terminate()
				this.#solveHere(salt, bits, run, count).then(done, e => {
					settled = true
					reject(e)
				})
			}
			try {
				const cores = navigator.hardwareConcurrency || 2
				const workers = Math.min(4, Math.max(1, cores - 1))
				for (let index = 0; index < workers; index++) {
					const worker = new PowWorker()
					worker.onmessage = ({ data }) => {
						if (data.nonce !== undefined) done(data.nonce)
						else if (data.tried) count(data.tried)
						else if (data.exhausted) fallback()
					}
					worker.onerror = e => {
						e.preventDefault()
						fallback()
					}
					worker.postMessage({ salt, bits, index })
					this.#workers.push(worker)
				}
			} catch {
				fallback()
			}
		})
	}

	/** Solving on the page, in slices short enough to keep it responsive */
	async #solveHere(
		salt: string,
		bits: number,
		run: number,
		count: (n: number) => void
	) {
		const slice = 1 << 14
		for (let from = 0; from < 1e12; from += slice) {
			if (run !== this.#run) throw new Error("Stopped")
			const nonce = search(salt, bits, 9, from, slice)
			if (nonce !== undefined) return nonce
			count(slice)
			await new Promise(resolve => setTimeout(resolve, 0))
		}
		throw new Error("Couldn't finish the check that keeps bots out")
	}
}
