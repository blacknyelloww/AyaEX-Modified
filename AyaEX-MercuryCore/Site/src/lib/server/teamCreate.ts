// Team Create: a place's owner and the editors they add build it together,
// live, in Studio.
//
// While it is on, the place lives on its edit server, a native Aya.Server the
// Orbiter starts for it (kind "edit", beside the place's game). Editors
// connect to it from Studio, and it saves the place's file here. This module
// is what decides who may: the edit server asks every few seconds
// (/game/{id}/editstate) and removes anyone who isn't allowed any more.

import { createHmac, timingSafeEqual } from "node:crypto"
import { error } from "@sveltejs/kit"
import { env } from "$env/dynamic/private"
import { requireServerKey } from "$lib/server/assetAuth"
import { engineUserId } from "$lib/server/engineUser"
import { siteOrigin } from "$lib/server/origin"
import { db, Record } from "$lib/server/surreal"

/** Editors a place can have, besides its owner. */
export const maxEditors = 20
/** Edit servers that can run at once: each is an Aya.Server of its own. */
export const maxEditServers = 8

export type TeamCreateRole = "owner" | "moderator" | "editor"

type Person = { id: string; username: string }

export type TeamCreatePlace = {
	id: number
	name: string
	enabled: boolean
	/** bumped by "save now" requests */
	save: number
	serverTicket: string
	updated: string
	owner?: Person
	editors: Person[]
}

/** A place's Team Create settings and people; undefined for no such place. */
export async function teamCreatePlace(id: number) {
	const [[place]] = await db.query<(TeamCreatePlace | undefined)[][]>(
		`SELECT
			record::id(id) AS id,
			name,
			teamCreate ?? false AS enabled,
			teamCreateSave ?? 0 AS save,
			serverTicket,
			updated,
			(SELECT record::id(id) AS id, username
				FROM $parent<-ownsPlace<-user)[0] AS owner,
			(SELECT record::id(id) AS id, username
				FROM $parent<-editsPlace<-user) AS editors
		FROM $place WHERE !deleted`,
		{ place: Record("place", id) }
	)
	return place
}

/** What a user is to a place's Team Create, if anything. */
export function teamCreateRole(
	user: User,
	place: TeamCreatePlace
): TeamCreateRole | undefined {
	if (place.owner?.id === user.id) return "owner"
	// moderators can change any place (canManagePlace), so they can edit it too
	if (user.permissionLevel >= 4) return "moderator"
	if (place.editors.some(editor => editor.id === user.id)) return "editor"
}

/** Owners and moderators turn Team Create on and off and choose the editors. */
export const managesTeamCreate = (role?: TeamCreateRole) =>
	role === "owner" || role === "moderator"

/**
 * The place and what the user is to it, for Studio's Team Create routes.
 * 404s places that don't exist and users the place has nothing to do with.
 */
export async function requireTeamCreate(user: User, id: string | number) {
	const place = await teamCreatePlace(+id)
	if (!place) error(404, "This game doesn't exist")
	const role = teamCreateRole(user, place)
	if (!role) error(403, "You can't edit this game")
	return { place, role }
}

/** Can this user open the place in Studio through its Team Create session? */
export async function editsWithTeamCreate(user: User, id: number) {
	const place = await teamCreatePlace(id)
	return !!place?.enabled && !!teamCreateRole(user, place)
}

/** Refuses to replace a place's file while its edit server is what saves it. */
export async function refuseWhileTeamCreate(id: number) {
	const [[enabled]] = await db.query<boolean[][]>(
		"SELECT VALUE teamCreate ?? false FROM $place",
		{ place: Record("place", id) }
	)
	if (enabled)
		error(
			409,
			"This game is in Team Create, which saves it by itself. Turn Team Create off to upload a file."
		)
}

const hmac = (label: string, placeId: number, serverTicket: string) => {
	if (!env.GAMESERVER_KEY) error(500, "GAMESERVER_KEY is not set")
	return createHmac("sha256", env.GAMESERVER_KEY)
		.update(`${label}\n${placeId}\n${serverTicket}`)
		.digest("hex")
}

/**
 * The key an edit server checks its editors' join tickets with
 * ($lib/server/playerTicket.ts). Its own, so a ticket to play the place's game
 * never opens the place for editing.
 */
export const editTicketKey = (placeId: number, serverTicket: string) =>
	hmac("edit-ticket", placeId, serverTicket)

/** What a place's edit server shows the Site, besides the server key. */
export const editServerToken = (placeId: number, serverTicket: string) =>
	hmac("edit-server", placeId, serverTicket)

/**
 * A request from the place's own edit server: every gameserver has the server
 * key, so it also needs the place's token (from its script, editserve).
 */
export async function requireEditServer(
	request: Request,
	url: URL,
	id: string | number
) {
	requireServerKey(request)
	const place = await teamCreatePlace(+id)
	if (!place) error(404, "Place not found")
	const given = Buffer.from(url.searchParams.get("token") || "")
	const token = Buffer.from(editServerToken(place.id, place.serverTicket))
	if (given.length !== token.length || !timingSafeEqual(given, token))
		error(403, "Only the place's edit server can do this")
	return place
}

/** Where Studio reaches a place's edit server: a WebSocket through the Orbiter. */
export function editServerAddress(placeId: number) {
	const url = new URL(`/editserver/${placeId}`, siteOrigin())
	url.protocol = url.protocol === "https:" ? "wss:" : "ws:"
	const port = +url.port || (url.protocol === "wss:" ? 443 : 80)
	return { address: url.href, port }
}

/** Who Studio's Team Create dock lists: the owner, then the editors. */
export const teamCreatePeople = (place: TeamCreatePlace) => ({
	owner: place.owner && {
		userId: engineUserId(place.owner.username),
		username: place.owner.username,
	},
	editors: place.editors
		.map(editor => ({
			userId: engineUserId(editor.username),
			username: editor.username,
		}))
		.sort((a, b) => a.username.localeCompare(b.username)),
})

/**
 * The engine UserIds an edit server lets stay: the owner, the editors and the
 * moderators (who may edit any place).
 */
export async function allowedEditorIds(place: TeamCreatePlace) {
	const [moderators] = await db.query<string[][]>(
		"SELECT VALUE username FROM user WHERE permissionLevel >= 4"
	)
	const names = new Set(moderators)
	if (place.owner) names.add(place.owner.username)
	for (const editor of place.editors) names.add(editor.username)
	return [...names].map(engineUserId)
}
