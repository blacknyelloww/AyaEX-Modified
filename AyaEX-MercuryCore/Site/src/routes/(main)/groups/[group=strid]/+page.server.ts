import { fail } from "@sveltejs/kit"
import { authorise } from "$lib/server/auth"
import exclude from "$lib/server/exclude"
import { db, Record } from "$lib/server/surreal"
import type { RequestEvent } from "./$types.d"
import { getGroup } from "./getGroup.server"
import joinQuery from "./join.surql"
import leaveQuery from "./leave.surql"
import previewQuery from "./preview.surql"

type Member = BasicUser & { owner: boolean }

export async function load({ locals, params }) {
	exclude("Groups")
	const { user } = await authorise(locals)
	const group = await getGroup(user, params.group)
	const [members] = await db.query<Member[][]>(previewQuery, {
		group: Record("group", params.group),
	})
	return { ...group, members }
}

async function getData({ locals, params }: RequestEvent) {
	exclude("Groups")
	const { user } = await authorise(locals)
	const group = await getGroup(user, params.group)
	return {
		group,
		params: {
			user: Record("user", user.id),
			group: Record("group", params.group),
		},
	}
}

// managing the group (name, icon, joining, invites, members) is on its
// settings page
export const actions: import("./$types").Actions = {}
actions.join = async e => {
	const { group, params } = await getData(e)
	if (group.in) return
	if (group.joinMode === "closed")
		return fail(400, { msg: "This group isn't accepting new members" })
	if (group.joinMode === "invite" && !group.invited)
		return fail(400, { msg: "This group is invite only" })
	await db.query(joinQuery, params)
}
actions.leave = async e => {
	const { group, params } = await getData(e)
	if (group.owned)
		return fail(400, { msg: "The owner can't leave their group" })
	await db.query(leaveQuery, params)
}
actions.decline = async e => {
	const { params } = await getData(e)
	await db.query("DELETE $group->groupInvite WHERE out = $user", params)
}
