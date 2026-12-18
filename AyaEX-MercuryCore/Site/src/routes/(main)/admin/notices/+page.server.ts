import { type } from "arktype"
import { authorise } from "$lib/server/auth"
import formError from "$lib/server/formError"
import ratelimit from "$lib/server/ratelimit"
import { db, Record } from "$lib/server/surreal"
import {
	arktype,
	errMessage,
	message,
	superValidate,
} from "$lib/server/validate"
import type { RequestEvent } from "./$types.d"
import noticesQuery from "./notices.surql"

// Notices: short news shown to logged-out visitors in "Latest news" beside the
// sign-in forms ((plain)/LoginShell). The text is Markdown (lib/markdown).

const schema = type({
	title: "(string <= 80) | undefined",
	body: "(string <= 600) | undefined",
})

type Notice = {
	id: string
	title: string
	body: string
	active: boolean
	created: Date
	creator: BasicUser
}

export async function load({ locals }) {
	await authorise(locals, 5)

	const [notices] = await db.query<Notice[][]>(noticesQuery)
	return { notices, form: await superValidate(arktype(schema)) }
}

async function getData({ locals, request }: RequestEvent) {
	const { user } = await authorise(locals, 5)
	const form = await superValidate(request, arktype(schema))

	return { user, form, error: !form.valid && formError(form) }
}

const setActive = (active: boolean) => async (e: RequestEvent) => {
	const { form, error } = await getData(e)
	if (error) return error

	const id = e.url.searchParams.get("id")
	if (!id) return errMessage(form, "Missing fields")

	await db.query("UPDATE $notice SET active = $active", {
		notice: Record("notice", id),
		active,
	})
}

export const actions: import("./$types").Actions = {}
actions.create = async e => {
	const { user, form, error } = await getData(e)
	if (error) return error

	const title = form.data.title?.trim()
	const body = form.data.body?.trim() || ""
	if (!title) return errMessage(form, "A notice needs a title")

	// a few in a row is fine (admins only)
	const limit = ratelimit(form, "createNotice", user.id, 60, 5)
	if (limit) return limit

	await db.query(
		"CREATE notice CONTENT { title: $title, body: $body, creator: $user }",
		{ title, body, user: Record("user", user.id) }
	)

	return message(form, "Notice created")
}
actions.delete = async e => {
	const { form, error } = await getData(e)
	if (error) return error

	const id = e.url.searchParams.get("id")
	if (!id) return errMessage(form, "Missing fields")

	await db.query("DELETE $notice", { notice: Record("notice", id) })
}
actions.show = setActive(true)
actions.hide = setActive(false)
