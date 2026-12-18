// A group's settings, for its owner and site administrators: name, icon,
// who can join, invites and members. Its POSTs go to the upload instance
// (requestLimits.ts), since an icon can be larger than a plain form.

import fs from "node:fs/promises"
import { error, fail } from "@sveltejs/kit"
import { authorise } from "$lib/server/auth"
import exclude from "$lib/server/exclude"
import {
	groupIconFile,
	groupIconMaxSize,
	groupNameLength,
	groupNameProblem,
	hashedGroupId,
	joinModes,
	saveGroupIcon,
	tidyGroupName,
} from "$lib/server/groups"
import oneAtATime from "$lib/server/oneAtATime"
import { db, Record } from "$lib/server/surreal"
import { getGroup } from "../getGroup.server"
import type { RequestEvent } from "./$types.d"
import manageQuery from "./manage.surql"

type Manage = {
	members: BasicUser[]
	invites: (BasicUser & { inviter: string; created: string })[]
}

const notManager = () => error(403, "Only the group's owner can do that")

export async function load({ locals, params }) {
	exclude("Groups")
	const { user } = await authorise(locals)
	const group = await getGroup(user, params.group)
	if (!group.canManage) notManager()

	const [[manage]] = await db.query<Manage[][]>(manageQuery, {
		group: Record("group", params.group),
	})
	return {
		...group,
		...manage,
		engineGroupId: group.engineId ?? hashedGroupId(group.id),
		joinModes,
		groupNameLength,
		iconMaxMB: groupIconMaxSize / 1e6,
	}
}

async function manager({ locals, params }: RequestEvent) {
	exclude("Groups")
	const { user } = await authorise(locals)
	const group = await getGroup(user, params.group)
	if (!group.canManage) notManager()
	return {
		user,
		group,
		params: {
			user: Record("user", user.id),
			group: Record("group", params.group),
		},
	}
}

async function findUsername(form: FormData) {
	const username = String(form.get("username") ?? "").trim()
	const [[found]] = await db.query<{ id: string; username: string }[][]>(
		"SELECT record::id(id) AS id, username FROM user WHERE string::lowercase(username) = string::lowercase($username)",
		{ username }
	)
	return found
}

export const actions: import("./$types").Actions = {}

actions.rename = async e => {
	const { group, params } = await manager(e)
	const name = tidyGroupName(
		String((await e.request.formData()).get("name") ?? "")
	)
	if (name === group.name) return { area: "name", msg: "Saved" }

	// one name check and write at a time, so two groups can't take one name
	const problem = await oneAtATime("groupName", async () => {
		const problem = await groupNameProblem(name, group.id)
		if (problem) return problem
		await db.query(
			`UPDATE $group SET name = $name;
			fn::auditLog("Administration", $note, $user);`,
			{
				...params,
				name,
				note: `Rename group "${group.name}" to "${name}"`,
			}
		)
	})
	if (problem) return fail(400, { area: "name", msg: problem })
	return { area: "name", msg: "Renamed" }
}

actions.icon = async e => {
	const { group, params } = await manager(e)
	const icon = (await e.request.formData()).get("icon")
	if (!(icon instanceof File) || icon.size === 0)
		return fail(400, { area: "icon", msg: "Choose a picture first" })
	if (icon.size > groupIconMaxSize)
		return fail(400, {
			area: "icon",
			msg: `Icons must be ${groupIconMaxSize / 1e6}MB or less`,
		})

	try {
		await saveGroupIcon(group.id, icon)
	} catch {
		return fail(400, {
			area: "icon",
			msg: "That file isn't a picture we can read",
		})
	}
	await db.query("UPDATE $group SET icon = time::now()", params)
	return { area: "icon", msg: "Icon updated" }
}

actions.removeIcon = async e => {
	const { group, params } = await manager(e)
	await db.query("UPDATE $group SET icon = NONE", params)
	await fs.rm(groupIconFile(group.id), { force: true })
	return { area: "icon", msg: "Icon removed" }
}

actions.joining = async e => {
	const { params } = await manager(e)
	const mode = String((await e.request.formData()).get("joinMode"))
	if (!(mode in joinModes))
		return fail(400, { area: "joining", msg: "Unknown join setting" })
	await db.query("UPDATE $group SET joinMode = $mode", { ...params, mode })
	return { area: "joining", msg: "Saved" }
}

actions.invite = async e => {
	const { user, group, params } = await manager(e)
	if (group.joinMode === "closed")
		return fail(400, {
			area: "invites",
			msg: "The group is closed; make it invite only to invite people",
		})
	const invitee = await findUsername(await e.request.formData())
	if (!invitee)
		return fail(400, { area: "invites", msg: "No user with that username" })

	const [already] = await db.query<[boolean, boolean][]>(
		"RETURN [$invitee IN $group<-member<-user, $invitee IN $group->groupInvite->user]",
		{ ...params, invitee: Record("user", invitee.id) }
	)
	if (already[0])
		return fail(400, {
			area: "invites",
			msg: `${invitee.username} is already a member`,
		})
	if (already[1])
		return fail(400, {
			area: "invites",
			msg: `${invitee.username} is already invited`,
		})

	await db.query(
		`RELATE $group->groupInvite->$invitee SET inviter = $user;
		fn::notify($user, $invitee, "GroupInvite", $note, $groupId);`,
		{
			...params,
			invitee: Record("user", invitee.id),
			groupId: group.id,
			note: `${user.username} invited you to join ${group.name}.`,
		}
	)
	return { area: "invites", msg: `Invited ${invitee.username}` }
}

actions.revoke = async e => {
	const { params } = await manager(e)
	const invitee = await findUsername(await e.request.formData())
	if (!invitee)
		return fail(400, { area: "invites", msg: "No user with that username" })
	await db.query(
		`DELETE $group->groupInvite WHERE out = $invitee;
		DELETE notification WHERE out = $invitee AND type = "GroupInvite" AND relativeId = $groupId AND !read;`,
		{
			...params,
			invitee: Record("user", invitee.id),
			groupId: e.params.group,
		}
	)
	return { area: "invites", msg: `Cancelled ${invitee.username}'s invite` }
}

actions.kick = async e => {
	const { params } = await manager(e)
	const member = await findUsername(await e.request.formData())
	if (!member)
		return fail(400, { area: "members", msg: "No user with that username" })
	const memberRecord = Record("user", member.id)
	const [isOwner] = await db.query<boolean[]>(
		"RETURN $member IN $group<-ownsGroup<-user",
		{
			...params,
			member: memberRecord,
		}
	)
	if (isOwner)
		return fail(400, { area: "members", msg: "The owner can't be removed" })
	await db.query("DELETE $member->member WHERE out = $group", {
		...params,
		member: memberRecord,
	})
	return { area: "members", msg: `Removed ${member.username}` }
}
