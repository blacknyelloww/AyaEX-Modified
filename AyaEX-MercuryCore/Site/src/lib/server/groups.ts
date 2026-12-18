import { createHash } from "node:crypto"
import { mkdir } from "node:fs/promises"
import sharp from "sharp"
import { db, Record } from "$lib/server/surreal"

// Groups in game: each group has a numeric ID for the engine (IsInGroup,
// GetRankInGroup, GetRoleInGroup), either set on the group (engineId, e.g.
// the Administrators group's) or hashed from its record ID.

export type JoinMode = "open" | "invite" | "closed"
export const joinModes: { [_ in JoinMode]: string } = {
	open: "Anyone can join",
	invite: "Invite only",
	closed: "Closed: nobody new can join",
}

/** The engine's group ID for a group without a set engineId */
export const hashedGroupId = (id: string) =>
	(createHash("sha1").update(`group:${id}`).digest().readUInt32BE(0) %
		999_999_999) +
	1

type EngineGroup = { id: string; name: string; engineId?: number }

let byEngineId = new Map<number, EngineGroup>()
let refreshed = 0

async function refresh() {
	const [groups] = await db.query<[EngineGroup[]]>(
		"SELECT record::id(id) AS id, name, engineId FROM group"
	)
	byEngineId = new Map(
		groups.map(g => [g.engineId ?? hashedGroupId(g.id), g])
	)
	refreshed = Date.now()
}

/** Finds a group by its engine ID (new groups are picked up within 5s) */
export async function groupFromEngineId(engineId: number) {
	if (!Number.isSafeInteger(engineId) || engineId < 1) return
	if (Date.now() - refreshed > 5000) await refresh()
	return byEngineId.get(engineId)
}

/** Roblox-style rank: 255 for the owner, 1 for members, 0 otherwise */
export async function groupRank(user: string, group: string) {
	const [rank] = await db.query<[number]>(
		`RETURN IF $user IN $group<-ownsGroup<-user THEN 255
			ELSE IF $user IN $group<-member<-user THEN 1
			ELSE 0 END`,
		{ user: Record("user", user), group: Record("group", group) }
	)
	return rank
}

export const roleName = (rank: number) =>
	rank === 255 ? "Owner" : rank > 0 ? "Member" : "Guest"

// Names: 3 to 40 characters, unique ignoring case
export const groupNameLength = { min: 3, max: 40 }
// "create" would collide with the group creation page's URL
const reservedNames = Object.freeze(["create", "changed", "wisely"])

/** A group name as it's stored: trimmed, with single spaces */
export const tidyGroupName = (name: string) => name.trim().replace(/\s+/g, " ")

/** Why a group can't be called `name`, if it can't (`except`: the group being renamed) */
export async function groupNameProblem(name: string, except?: string) {
	if (name.length < groupNameLength.min || name.length > groupNameLength.max)
		return `Group names are ${groupNameLength.min} to ${groupNameLength.max} characters`
	const lowercaseName = name.toLowerCase()
	if (reservedNames.includes(lowercaseName))
		return "This group name is not available"
	const [[taken]] = await db.query<boolean[][]>(
		`SELECT VALUE true FROM group
		WHERE string::lowercase(name) = $lowercaseName AND id != $except LIMIT 1`,
		{ lowercaseName, except: except ? Record("group", except) : null }
	)
	if (taken) return "A group with this name already exists"
}

/** Where a group's icon is kept */
export const groupIconFile = (id: string) => `../data/groupicons/${id}.avif`

/** Icon uploads up to 5MB, of any image type sharp reads */
export const groupIconMaxSize = 5e6

/**
 * Converts an uploaded picture into a group's icon: a 420px square, cropped
 * from the middle, as AVIF. Throws when the file isn't an image.
 */
export async function saveGroupIcon(id: string, file: File) {
	const image = await sharp(await file.arrayBuffer())
		.rotate() // follow a photo's orientation
		.resize(420, 420, { fit: "cover" })
		.avif({ effort: 4 })
		.toBuffer()
	await mkdir("../data/groupicons", { recursive: true })
	await Bun.write(groupIconFile(id), image)
}
