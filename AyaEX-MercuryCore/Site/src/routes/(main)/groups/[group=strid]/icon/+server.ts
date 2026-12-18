import { error } from "@sveltejs/kit"
import { authorise } from "$lib/server/auth"
import exclude from "$lib/server/exclude"
import { groupIconFile } from "$lib/server/groups"

// A group's uploaded icon (group settings). Its URL carries the upload time
// (?v=), so a new icon gets a new URL and the old one can be cached.
export async function GET({ locals, params }) {
	// endpoints never run the (main) layout's sign-in check
	await authorise(locals)
	exclude("Groups")

	const file = Bun.file(groupIconFile(params.group))
	if (!(await file.exists())) error(404, "Not Found")

	return new Response(file, {
		headers: {
			"Content-Type": "image/avif",
			"Cache-Control": "private, max-age=604800",
		},
	})
}
