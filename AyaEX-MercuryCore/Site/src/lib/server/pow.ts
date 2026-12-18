// Proof of work for public registration and applications to join
// (lib/pow.ts has the hashing). Before either is sent, the browser fetches a
// challenge from /api/pow and finds a nonce for it, which takes a few seconds
// at most for a person but adds up for a bot sending thousands.
//
// The difficulty adapts: it starts at minBits and gets one bit (twice the
// work) harder for every attemptsPerBit attempts in the last windowHours, up
// to maxBits. Only attempts that passed the proof of work count, so asking
// for challenges, or sending wrong answers, can't make it harder for others.
// Set in Admin > Invites and kept in stuff:pow.
//
// Challenges are signed with a key made when the Site starts, and each one
// works once: the salts of used ones are remembered until they expire. A
// restart makes every outstanding challenge invalid, and the browser just
// gets a new one.

import {
	createHash,
	createHmac,
	randomBytes,
	timingSafeEqual,
} from "node:crypto"
import { error } from "@sveltejs/kit"
import { type } from "arktype"
import {
	nonceTest,
	type PowAction,
	type PowChallenge,
	powActions,
	zeroBits,
} from "$lib/pow"
import { db, Record } from "$lib/server/surreal"

const actionSchema = type({
	enabled: "boolean",
	/** zero bits needed when nobody has tried lately */
	minBits: "8 <= number.integer <= 30",
	/** the most it gets, however many try */
	maxBits: "8 <= number.integer <= 30",
	/** attempts in the window that add one bit */
	attemptsPerBit: "1 <= number.integer <= 100000",
})

export const powSettingsSchema = type({
	windowHours: "1 <= number.integer <= 168",
	register: actionSchema,
	apply: actionSchema,
})
export type PowSettings = typeof powSettingsSchema.infer

export const defaultPowSettings: PowSettings = Object.freeze({
	windowHours: 6,
	register: { enabled: true, minBits: 18, maxBits: 24, attemptsPerBit: 10 },
	apply: { enabled: true, minBits: 18, maxBits: 24, attemptsPerBit: 5 },
})

export async function powSettings(): Promise<PowSettings> {
	const [stored] = await db.query<(Partial<PowSettings> | null)[]>(
		"SELECT * OMIT id FROM ONLY stuff:pow"
	)
	const checked = powSettingsSchema({
		...defaultPowSettings,
		...stored,
		register: { ...defaultPowSettings.register, ...stored?.register },
		apply: { ...defaultPowSettings.apply, ...stored?.apply },
	})
	return checked instanceof type.errors ? defaultPowSettings : checked
}

const describe = (s: PowSettings[PowAction]) =>
	s.enabled
		? `${s.minBits}-${s.maxBits} bits, +1 per ${s.attemptsPerBit}`
		: "off"

export async function savePowSettings(settings: PowSettings, admin: string) {
	await db.query(
		`UPSERT stuff:pow CONTENT $settings;
		fn::auditLog("Administration", $note, $admin);`,
		{
			settings,
			admin: Record("user", admin),
			note: `Change the proof of work: registration ${describe(settings.register)}, applications ${describe(settings.apply)}, over ${settings.windowHours} hours`,
		}
	)
	counts.clear()
}

// Attempts in the window, counted at most every 15 seconds per action, so a
// stream of challenge requests doesn't become a stream of queries
const counts = new Map<
	PowAction,
	{ count: number; at: number; hours: number }
>()
const countFor = 15e3
let pruned = 0

async function attempts(action: PowAction, hours: number) {
	const cached = counts.get(action)
	if (cached && cached.hours === hours && Date.now() - cached.at < countFor)
		return cached.count
	const [count] = await db.query<number[]>(
		"count(SELECT 1 FROM powAttempt WHERE action = $action AND time > $since)",
		{ action, since: new Date(Date.now() - hours * 3600e3) }
	)
	counts.set(action, { count, at: Date.now(), hours })
	return count
}

async function countAttempt(action: PowAction) {
	await db.query("CREATE powAttempt CONTENT { action: $action }", { action })
	const cached = counts.get(action)
	if (cached) cached.count++
	// a week is the longest window there is
	if (Date.now() - pruned > 3600e3) {
		pruned = Date.now()
		await db.query(
			"DELETE powAttempt WHERE time < time::now() - 8d RETURN NONE"
		)
	}
}

export const bitsFor = (s: PowSettings[PowAction], attempts: number) =>
	Math.min(
		Math.max(s.minBits, s.maxBits),
		s.minBits + Math.floor(attempts / s.attemptsPerBit)
	)

export type PowStatus = {
	[A in PowAction]: { enabled: boolean; attempts: number; bits: number }
}

/** Each action's attempts in the window and the difficulty they make */
export async function powStatus(settings?: PowSettings): Promise<PowStatus> {
	const s = settings || (await powSettings())
	const status = {} as PowStatus
	for (const action of powActions) {
		const count = await attempts(action, s.windowHours)
		status[action] = {
			enabled: s[action].enabled,
			attempts: count,
			bits: bitsFor(s[action], count),
		}
	}
	return status
}

const key = randomBytes(32)
const lifetime = 30 * 60e3 // long enough to write down a recovery phrase
const used = new Map<string, number>() // salt -> when its challenge expires

const sign = (payload: string) =>
	createHmac("sha256", key).update(payload).digest("base64url")

/** A challenge for the browser to solve before it sends `action` */
export async function powChallenge(action: PowAction): Promise<PowChallenge> {
	const settings = await powSettings()
	if (!settings[action].enabled) return { off: true }
	const bits = bitsFor(
		settings[action],
		await attempts(action, settings.windowHours)
	)
	const salt = randomBytes(16).toString("hex")
	const expires = Date.now() + lifetime
	const payload = `${action}.${bits}.${salt}.${expires}`
	return { token: `${payload}.${sign(payload)}`, salt, bits, ttl: lifetime }
}

function refused(): never {
	error(
		428,
		"The check that keeps bots out didn't finish or has expired. Try again."
	)
}

/**
 * Checks the proof of work sent with `action`, and counts the attempt.
 * Throws a 428 if it's needed and missing, wrong, expired or used before.
 */
export async function checkPow(
	action: PowAction,
	token: unknown,
	nonce: unknown
) {
	const settings = await powSettings()
	if (!settings[action].enabled) return await countAttempt(action)

	if (typeof token !== "string" || typeof nonce !== "string") refused()
	if (!nonceTest.test(nonce) || token.length > 200) refused()
	const parts = token.split(".")
	if (parts.length !== 5) refused()
	const [tokenAction, bitsText, salt, expiresText, mac] = parts
	const expected = Buffer.from(sign(parts.slice(0, 4).join(".")))
	const given = Buffer.from(mac)
	if (given.length !== expected.length || !timingSafeEqual(given, expected))
		refused()
	const bits = Number(bitsText)
	const expires = Number(expiresText)
	if (tokenAction !== action || !(expires > Date.now())) refused()

	const hash = createHash("sha256").update(`${salt}:${nonce}`).digest()
	if (zeroBits(hash.readUInt32BE(0)) < bits) refused()

	const now = Date.now()
	for (const [s, until] of used) if (until < now) used.delete(s)
	if (used.has(salt)) refused()
	used.set(salt, expires)
	await countAttempt(action)
}
