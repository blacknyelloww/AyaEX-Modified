import { type } from "arktype"
import { authorise } from "$lib/server/auth"
import formError from "$lib/server/formError"
import ratelimit from "$lib/server/ratelimit"
import { Banner, db, Record } from "$lib/server/surreal"
import {
	arktype,
	errMessage,
	message,
	superValidate,
} from "$lib/server/validate"
import type { RequestEvent } from "./$types.d"
import activeCountQuery from "./activeCount.surql"
import bannersQuery from "./banners.surql"

const schema = type({
	bannerText: "(string <= 100) | undefined",
	bannerColour: "string | undefined",
	bannerTextLight: "boolean | undefined",
	bannerPublic: "boolean | undefined",
	bannerBody: "string | undefined",
})

type BannerType = {
	// bruce, it's been five years
	id: string
	active: boolean
	bgColour: string
	body: string
	creator: BasicUser
	public?: boolean
	textLight: boolean
}

export async function load({ locals }) {
	await authorise(locals, 5)

	const [banners] = await db.query<BannerType[][]>(bannersQuery)
	return { banners, form: await superValidate(arktype(schema)) }
}

// up to 3 active banners for each audience (signed in, logged out)
async function bannerActiveCount(isPublic: boolean) {
	const [banners] = await db.query<number[]>(activeCountQuery, {
		public: isPublic,
	})
	return banners
}

async function getData({ locals, request }: RequestEvent) {
	const { user } = await authorise(locals, 5)
	const form = await superValidate(request, arktype(schema))

	return { user, form, error: !form.valid && formError(form) }
}

const showHide = (action: string) => async (e: RequestEvent) => {
	const { form, error } = await getData(e)
	if (error) return error

	const id = e.url.searchParams.get("id")
	if (!id) return errMessage(form, "Missing fields")

	const active = action === "show"
	if (active) {
		const [isPublic] = await db.query<boolean[]>(
			"(SELECT VALUE public ?? false FROM ONLY $banner)",
			{ banner: Record("banner", id) }
		)
		if ((await bannerActiveCount(!!isPublic)) >= 3)
			return errMessage(form, "Too many active banners")
	}

	await db.update(Record("banner", id)).merge({ active })
}

export const actions: import("./$types").Actions = {}
actions.create = async e => {
	const { user, form, error } = await getData(e)
	if (error) return error

	const { bannerText, bannerColour, bannerTextLight, bannerPublic } =
		form.data
	if (!bannerText || !bannerColour) return errMessage(form, "Missing fields")
	if ((await bannerActiveCount(!!bannerPublic)) >= 3)
		return errMessage(form, "Too many active banners")

	const limit = ratelimit(form, "createBanner", user.id, 30)
	if (limit) return limit

	await db.insert(Banner, {
		deleted: false,
		body: bannerText,
		bgColour: bannerColour,
		textLight: !!bannerTextLight,
		public: !!bannerPublic,
		creator: Record("user", user.id),
	})

	return message(form, "Banner created successfully!")
}
actions.delete = async e => {
	const { form, error } = await getData(e)
	if (error) return error

	const id = e.url.searchParams.get("id")
	if (!id) return errMessage(form, "Missing fields")

	await db.update(Record("banner", id)).merge({ deleted: true })
}
actions.updateBody = async e => {
	const { form, error } = await getData(e)
	if (error) return error

	const id = e.url.searchParams.get("id")
	const { bannerBody } = form.data
	if (!bannerBody || !id) return errMessage(form, "Missing fields")

	await db.update(Record("banner", id)).merge({ body: bannerBody })
}
actions.updateTextLight = async e => {
	const { form, error } = await getData(e)
	if (error) return error

	const id = e.url.searchParams.get("id")
	const { bannerTextLight } = form.data
	if (!id) return errMessage(form, "Missing fields")

	await db
		.update(Record("banner", id))
		.merge({ textLight: !!bannerTextLight })
}
actions.show = showHide("show")
actions.hide = showHide("hide")
