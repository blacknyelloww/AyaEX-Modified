import { redirect } from "@sveltejs/kit"
import { db } from "$lib/server/surreal"

type Notice = {
	id: string
	title: string
	body: string
	created: Date
}

// Redirect to homepage if user is logged in
export async function load({ locals }) {
	if (locals.session) redirect(302, "/home")

	// "Latest news" beside the sign-in forms (Admin > Notices)
	const [notices] = await db.query<Notice[][]>(
		`SELECT record::id(id) AS id, title, body, created
		FROM notice WHERE active ORDER BY created DESC LIMIT 5`
	)
	return { notices }
}
