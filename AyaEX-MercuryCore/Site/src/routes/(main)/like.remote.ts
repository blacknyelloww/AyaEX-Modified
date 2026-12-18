import { error } from "@sveltejs/kit"
import { type } from "arktype"
import { form, getRequestEvent } from "$app/server"
import { authorise } from "$lib/server/auth"
import like from "$lib/server/like"
import { db, Record } from "$lib/server/surreal"

const schema = type({
	id: "string",
	action: type.enumerated("like", "unlike", "dislike", "undislike"),
})

export const likeForm = form(schema, async ({ id, action }) => {
	const { locals } = getRequestEvent()
	const { user } = await authorise(locals)

	const comment = Record("comment", id)
	// old status posts and their replies are unlisted
	const [kind] = await db.query<(string[] | undefined)[]>(
		"SELECT VALUE type FROM ONLY $comment",
		{ comment }
	)
	if (!kind || kind[0] === "status") error(404, "Comment not found")

	await like(Record("user", user.id), comment, action)
})
