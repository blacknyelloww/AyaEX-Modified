// The group page and its settings page both load the group the same way.

import { error } from "@sveltejs/kit"
import type { JoinMode } from "$lib/server/groups"
import { db, Record } from "$lib/server/surreal"
import groupQuery from "./group.surql"

export type Group = {
	id: string
	name: string
	icon?: Date
	created?: Date
	joinMode: JoinMode
	engineId?: number
	owner: BasicUser
	owned: boolean
	memberCount: number
	in: boolean
	invited: boolean
}

/** The group with `id` as `user` sees it; 404 when there's none */
export async function getGroup(user: User, id: string) {
	const [[group]] = await db.query<Group[][]>(groupQuery, {
		user: Record("user", user.id),
		group: Record("group", id),
	})
	if (!group) error(404, "Not Found")
	// the owner and site administrators manage a group
	return { ...group, canManage: group.owned || user.permissionLevel >= 5 }
}
