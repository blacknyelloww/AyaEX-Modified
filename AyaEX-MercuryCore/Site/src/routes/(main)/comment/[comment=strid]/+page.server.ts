import { error } from "@sveltejs/kit"
import { type } from "arktype"
import { authorise } from "$lib/server/auth"
import commentType from "$lib/server/commentType"
import createCommentQuery from "$lib/server/createComment.surql"
import { sendCommentDiscordWebhook } from "$lib/server/discordModerationWebhook"
import filter from "$lib/server/filter"
import formError from "$lib/server/formError"
import ratelimit from "$lib/server/ratelimit"
import { db, Record } from "$lib/server/surreal"
import { arktype, superValidate } from "$lib/server/validate"
import removeCommentQuery from "./removeComment.surql"

const schema = type({
	content: "1 <= string <= 1000",
	replyId: "string | undefined",
})

export async function load({ params }) {
	// old status posts and their replies are unlisted
	const [type] = await db.query<(string[] | undefined)[]>(
		"SELECT VALUE type FROM ONLY $comment",
		{ comment: Record("comment", params.comment) }
	)
	if (!type || type[0] === "status") error(404, "Comment not found")

	return {
		commentId: params.comment,
		form: await superValidate(arktype(schema)),
	}
}

export const actions: import("./$types").Actions = {}
actions.comment = async ({ locals, params, request }) => {
	const { user } = await authorise(locals)
	const form = await superValidate(request, arktype(schema))
	if (!form.valid) return formError(form)

	const unfiltered = form.data.content.trim()
	if (!unfiltered)
		return formError(form, ["content"], ["Reply cannot be empty"])

	const limit = ratelimit(form, "comment", user.id, 5)
	if (limit) return limit

	const id = params.comment
	const comment = Record("comment", id)
	const [getComment] = await db.query<
		{ creatorId: string; creatorName: string; type: string[] }[]
	>(
		`
			SELECT
				record::id(<-createdComment[0]<-user[0].id) AS creatorId,
				<-createdComment[0]<-user[0].username AS creatorName,
				type
			FROM ONLY $comment WHERE visibility = "Visible" AND type[0] != "status"`,
		{ comment }
	)
	if (!getComment) error(404, "Comment not found")

	const { creatorId, type } = getComment
	const content = filter(unfiltered)

	const [, newCommentId] = await db.query<string[]>(createCommentQuery, {
		comment,
		content,
		type: commentType(type, id),
		user: Record("user", user.id),
	})
	void sendCommentDiscordWebhook({
		id: newCommentId,
		username: user.username,
		content,
		on: { kind: "reply", parent: id, parentAuthor: getComment.creatorName },
	})

	if (user.id !== creatorId)
		await db.query(
			`fn::notify($sender, $receiver, "CommentReply", $note, $relativeId)`,
			{
				sender: Record("user", user.id),
				receiver: Record("user", creatorId),
				note: `${user.username} replied to your comment: ${content}`,
				relativeId: newCommentId,
			}
		)
}
actions.pin = async ({ locals, params, url }) => {
	const { user } = await authorise(locals, 4)

	const limit = ratelimit(null, "pin", user.id, 1)
	if (limit) return limit

	const pinned = url.searchParams.get("set") === "true"
	const [[ok]] = await db.query<1[][]>(
		`
			UPDATE $comment SET pinned = $pinned
				WHERE type[0] != "status" RETURN VALUE 1`,
		{ comment: Record("comment", params.comment), pinned }
	)
	if (!ok) error(404, "Comment not found")
	await db.run("fn::auditLog", [
		"Moderation",
		`${pinned ? "Pin" : "Unpin"} comment ${params.comment}`,
		Record("user", user.id),
	])
}
actions.delete = async ({ locals, params, url }) => {
	const moderate = url.searchParams.get("action") === "moderate"

	const { user } = await authorise(locals, moderate ? 4 : 1)

	const limit = ratelimit(null, "delete", user.id, 5)
	if (limit) return limit

	const [, , ok] = await db.query<1[][]>(removeCommentQuery, {
		comment: Record("comment", params.comment),
		user: Record("user", user.id),
		moderate,
	})
	if (!ok?.[0]) error(404, "Comment not found or already deleted")
}
