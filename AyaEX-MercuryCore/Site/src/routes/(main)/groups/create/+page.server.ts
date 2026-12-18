import { redirect } from "@sveltejs/kit"
import { type } from "arktype"
import { authorise } from "$lib/server/auth"
import { createGroup, getGroupPrice } from "$lib/server/economy"
import exclude from "$lib/server/exclude"
import formError from "$lib/server/formError"
import { groupNameProblem, tidyGroupName } from "$lib/server/groups"
import oneAtATime from "$lib/server/oneAtATime"
import { db, Record } from "$lib/server/surreal"
import { arktype, superValidate } from "$lib/server/validate"
import createQuery from "./create.surql"

const schema = type({
	name: "3 <= string <= 40",
})

// only administrators can create groups
const canCreate = 5

export async function load({ locals }) {
	exclude("Groups")
	await authorise(locals, canCreate)
	const price = await getGroupPrice()
	return {
		form: await superValidate(arktype(schema)),
		price,
	}
}

export const actions: import("./$types").Actions = {}
actions.default = async ({ fetch: f, locals, request }) => {
	exclude("Groups")
	const { user } = await authorise(locals, canCreate)
	const form = await superValidate(request, arktype(schema))
	if (!form.valid) return formError(form)

	const name = tidyGroupName(form.data.name)
	// one name check and write at a time, so two groups can't take one name
	const result = await oneAtATime("groupName", async () => {
		const problem = await groupNameProblem(name)
		if (problem) return { problem }

		const created = await createGroup(f, user.id, name)
		if (!created.ok) return { other: created.msg }

		const [, , , id] = await db.query<[null, null, null, string]>(
			createQuery,
			{
				name,
				user: Record("user", user.id),
			}
		)
		return { id }
	})
	if (result.problem) return formError(form, ["name"], [result.problem])
	if (result.other) return formError(form, ["other"], [result.other])

	redirect(302, `/groups/${result.id}`)
}
