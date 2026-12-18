// The staff Discord webhook's messages (sent by discordModerationWebhook.ts),
// all in one layout: the author line is who did it (linked to their profile),
// the title says what happened and links to where to look, the description
// is what they wrote, and the fields hold the details. Everything people
// wrote goes through discordText, so Discord shows it exactly as written.

import discordText from "../discordText"

export type Embed = {
	color: number
	author?: { name: string; url?: string }
	title: string
	url?: string
	description?: string
	fields: { name: string; value: string; inline?: boolean }[]
	footer: { text: string }
}

export type Site = { origin: string; name: string; currencySymbol: string }

const colours = {
	Warning: 0xf59e0b,
	Ban: 0xef4444,
	Termination: 0x991b1b,
	Unban: 0x22c55e,
	registration: 0x10b981,
	application: 0x3b82f6,
	asset: 0x06b6d4,
	comment: 0x94a3b8,
	shout: 0xc4511a,
	report: 0xe11d48,
}

const profile = (site: Site, username: string) =>
	`${site.origin}/user/${encodeURIComponent(username)}`

/** A username as a link to the profile, safe in Markdown */
export const userLink = (site: Site, username: string) =>
	`[${discordText(username, 64)}](${profile(site, username)})`

const author = (site: Site, username: string) => ({
	name: username.slice(0, 256),
	url: profile(site, username),
})

const footer = (site: Site) => ({ text: site.name.slice(0, 256) })

/** What someone wrote, for the description (Discord allows 4096) */
const written = (text: string) => discordText(text, 2000)

/** A Discord timestamp that each reader sees in their own time zone */
const when = (date: Date) => `<t:${Math.floor(date.getTime() / 1000)}:f>`

export type ModerationEvent = {
	username: string
	action: "Warning" | "Ban" | "Termination" | "Unban"
	reason?: string
	moderator: string
	until?: Date
}

export const moderationEmbed = (
	site: Site,
	{ username, action, reason, moderator, until }: ModerationEvent
): Embed => ({
	color: colours[action] ?? colours.Warning,
	author: author(site, moderator),
	title: action === "Unban" ? "Unban" : `${action} given`,
	url: profile(site, username),
	description: reason?.trim() ? written(reason) : undefined,
	fields: [
		{ name: "User", value: userLink(site, username), inline: true },
		...(until && action === "Ban"
			? [{ name: "Until", value: when(until), inline: true }]
			: []),
	],
	footer: footer(site),
})

export type RegistrationEvent = {
	username: string
	key: string // how they got in, already formatted
	discord?: { id: string; name?: string }
}

export const registrationEmbed = (
	site: Site,
	{ username, key, discord }: RegistrationEvent
): Embed => ({
	color: colours.registration,
	author: author(site, username),
	title: "New account",
	url: profile(site, username),
	fields: [
		{ name: "Joined with", value: key, inline: true },
		...(discord
			? [
					{
						name: "Discord",
						value: `<@${discord.id}>${discord.name ? ` (${discordText(discord.name, 100)})` : ""}`,
						inline: true,
					},
				]
			: []),
	],
	footer: footer(site),
})

export type ApplicationEvent = {
	username: string
	about: string
	contact: string
	pending: number
}

export const applicationEmbed = (
	site: Site,
	{ username, about, contact, pending }: ApplicationEvent
): Embed => ({
	color: colours.application,
	author: { name: username.slice(0, 256) }, // not an account yet
	title: "New application",
	url: `${site.origin}/admin/invites?tab=Applications`,
	description: written(about),
	fields: [
		{
			name: "Contact",
			value: contact ? discordText(contact, 300) : "Not given",
			inline: true,
		},
		{ name: "Waiting", value: `${pending}`, inline: true },
	],
	footer: footer(site),
})

export type AssetEvent = {
	id: number
	name: string
	type: string
	price: number
	description?: string
	creator: string
}

export const assetEmbed = (
	site: Site,
	{ id, name, type, price, description, creator }: AssetEvent
): Embed => ({
	color: colours.asset,
	author: author(site, creator),
	title: "Asset to approve",
	url: `${site.origin}/admin/asset`,
	description: description?.trim() ? written(description) : undefined,
	fields: [
		{
			name: "Name",
			value: `[${discordText(name, 200)}](${site.origin}/catalog/${id})`,
			inline: true,
		},
		{ name: "Type", value: type, inline: true },
		{
			name: "Price",
			value: price ? `${site.currencySymbol}${price}` : "Free",
			inline: true,
		},
	],
	footer: footer(site),
})

export type CommentEvent = {
	id: string // the new comment
	username: string
	content: string
	/** Where it was posted */
	on:
		| { kind: "asset"; id: number; name: string }
		| { kind: "forum"; category: string }
		| { kind: "reply"; parent: string; parentAuthor?: string }
}

export function commentEmbed(
	site: Site,
	{ id, username, content, on }: CommentEvent
): Embed {
	const where =
		on.kind === "asset"
			? {
					title: "New comment",
					field: {
						name: "On",
						value: `[${discordText(on.name, 200)}](${site.origin}/catalog/${on.id})`,
					},
				}
			: on.kind === "forum"
				? {
						title: "New forum post",
						field: {
							name: "Category",
							value: discordText(on.category, 200),
						},
					}
				: {
						title: "New reply",
						field: {
							name: "Replying to",
							value: `[${on.parentAuthor ? `${discordText(on.parentAuthor, 64)}'s comment` : "a comment"}](${site.origin}/comment/${on.parent})`,
						},
					}
	return {
		color: colours.comment,
		author: author(site, username),
		title: where.title,
		url: `${site.origin}/comment/${id}`,
		description: written(content),
		fields: [{ ...where.field, inline: true }],
		footer: footer(site),
	}
}

export type ReportEvent = {
	reporter: string
	reportee: string
	category: string
	note?: string
	/** The reported page, as the reporter gave it */
	url: string
	/** In-game reports: the chat the reporter could see, oldest first */
	chat?: string[]
}

/**
 * The reported page as a link if it's a page on this site, else as text.
 * The reporter chooses it, so the check is the one Admin > Abuse reports
 * makes (routes/(main)/admin/reports/Report.svelte).
 */
function reportedPage(site: Site, url: string) {
	if (!/^\/(?![/\\])/.test(url) || /\p{Cc}/u.test(url))
		return discordText(url, 300)
	const href = new URL(url, site.origin).href.replace(
		/[()]/g,
		c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
	)
	return `[${discordText(url, 200)}](${href})`
}

/** The newest chat lines that fit in one field (1024 characters) */
function lastLines(lines: string[]) {
	const shown: string[] = []
	let length = 0
	for (const line of lines.toReversed()) {
		const text = discordText(line, 300)
		if (length + text.length + 1 > 1024) break
		shown.unshift(text)
		length += text.length + 1
	}
	return shown.join("\n")
}

export const reportEmbed = (
	site: Site,
	{ reporter, reportee, category, note, url, chat }: ReportEvent
): Embed => ({
	color: colours.report,
	author: author(site, reporter),
	title: chat ? "Abuse report from a game" : "Abuse report",
	url: `${site.origin}/admin/reports`,
	description: note?.trim() ? written(note) : undefined,
	fields: [
		{ name: "Reported", value: userLink(site, reportee), inline: true },
		{ name: "Category", value: discordText(category, 200), inline: true },
		{ name: "Where", value: reportedPage(site, url), inline: true },
		...(chat?.length
			? [{ name: "Chat the reporter could see", value: lastLines(chat) }]
			: []),
	],
	footer: footer(site),
})

export type ShoutEvent = {
	username: string
	body: string
	channel: { id: string; name: string }
	replyTo?: { author: string; body: string }
}

export const shoutEmbed = (
	site: Site,
	{ username, body, channel, replyTo }: ShoutEvent
): Embed => ({
	color: colours.shout,
	author: author(site, username),
	title: replyTo ? "Shoutbox reply" : "Shoutbox message",
	url: `${site.origin}/home?channel=${encodeURIComponent(channel.id)}`,
	description: written(body),
	fields: [
		{
			name: "Channel",
			value: `#${discordText(channel.name, 100)}`,
			inline: true,
		},
		...(replyTo
			? [
					{
						name: "Replying to",
						value: `${userLink(site, replyTo.author)}: ${discordText(replyTo.body, 300)}`,
					},
				]
			: []),
	],
	footer: footer(site),
})
