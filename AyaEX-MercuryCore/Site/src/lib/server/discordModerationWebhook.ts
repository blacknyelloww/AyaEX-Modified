import { env } from "$env/dynamic/private"
import config from "./config"
import {
	type ApplicationEvent,
	type AssetEvent,
	applicationEmbed,
	assetEmbed,
	type CommentEvent,
	commentEmbed,
	type Embed,
	type ModerationEvent,
	moderationEmbed,
	type ReportEvent,
	registrationEmbed,
	reportEmbed,
	type ShoutEvent,
	type Site,
	shoutEmbed,
} from "./discordEmbeds"
import { siteOrigin } from "./origin"

// The staff Discord webhook. Its URL is a secret: set it as
// DISCORD_MODERATION_WEBHOOK in Site/.env (Logging.DiscordModerationWebhook in
// mercury.core.ts is a fallback). New comments and shoutbox messages go to
// DISCORD_ACTIVITY_WEBHOOK when it's set, so a busy shoutbox can have a
// channel of its own; otherwise they go to the staff webhook too.
// The messages themselves are made in ./discordEmbeds.ts.

const staffWebhook = () =>
	env.DISCORD_MODERATION_WEBHOOK || config.Logging.DiscordModerationWebhook
const activityWebhook = () => env.DISCORD_ACTIVITY_WEBHOOK || staffWebhook()

const site = (): Site => ({
	origin: siteOrigin(),
	name: config.Name,
	currencySymbol: config.CurrencySymbol,
})

/** Posts one embed to the webhook. Never throws: the webhook is only a log. */
async function post(
	webhookUrl: string | undefined,
	what: string,
	embed: Embed
) {
	if (
		!webhookUrl ||
		webhookUrl.includes("123456789012345678/abcdefghijklmnopqrstuvwxyz")
	)
		return

	try {
		const response = await fetch(webhookUrl, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				allowed_mentions: { parse: [] }, // show Discord users, don't ping them
				embeds: [{ ...embed, timestamp: new Date().toISOString() }],
			}),
		})

		if (!response.ok)
			console.error(
				`Failed to send ${what} Discord webhook: ${response.status} ${response.statusText}`
			)
	} catch (error) {
		console.error(`Failed to send ${what} Discord webhook:`, error)
	}
}

export type ModerationDiscordWebhookPayload = {
	username: string
	action: string
	reason?: string
	moderatorUsername?: string
	until?: Date
	webhookUrl?: string
}

export const sendModerationDiscordWebhook = ({
	username,
	action,
	reason,
	moderatorUsername = "System",
	until,
	webhookUrl = staffWebhook(),
}: ModerationDiscordWebhookPayload) =>
	post(
		webhookUrl,
		"moderation",
		moderationEmbed(site(), {
			username,
			action: action as ModerationEvent["action"],
			reason,
			moderator: moderatorUsername,
			until,
		})
	)

export type RegistrationDiscordWebhookPayload = {
	username: string
	regKey?: string // id, without the prefix
	discordId?: string
	discordName?: string
	initialAccount?: boolean
	webhookUrl?: string
}

/** A new account, and how it got in */
export const sendRegistrationDiscordWebhook = ({
	username,
	regKey,
	discordId,
	discordName,
	initialAccount = false,
	webhookUrl = staffWebhook(),
}: RegistrationDiscordWebhookPayload) =>
	post(
		webhookUrl,
		"registration",
		registrationEmbed(site(), {
			username,
			key: initialAccount
				? "First account (administrator)"
				: regKey
					? `Invite \`${config.Registration.Keys.Prefix}${regKey}\``
					: "Open registration",
			discord: discordId
				? { id: discordId, name: discordName }
				: undefined,
		})
	)

/** A new application to join (lib/server/invites.ts), with a link to review it */
export const sendApplicationDiscordWebhook = ({
	webhookUrl = staffWebhook(),
	...event
}: ApplicationEvent & { webhookUrl?: string }) =>
	post(webhookUrl, "application", applicationEmbed(site(), event))

/**
 * An uploaded asset waiting in Admin > Asset approval. Its images aren't
 * attached: they're private until it's approved.
 */
export const sendAssetDiscordWebhook = ({
	webhookUrl = staffWebhook(),
	...event
}: AssetEvent & { slug?: string; webhookUrl?: string }) =>
	post(webhookUrl, "asset", assetEmbed(site(), event))

/**
 * A new abuse report, from the website or a game (Admin > Abuse reports). Not
 * awaited by callers: reporting doesn't wait for Discord.
 */
export const sendReportDiscordWebhook = (event: ReportEvent) =>
	post(staffWebhook(), "report", reportEmbed(site(), event))

/** A new comment, forum post or reply. Not awaited by callers: posting doesn't wait for Discord. */
export const sendCommentDiscordWebhook = (event: CommentEvent) =>
	post(activityWebhook(), "comment", commentEmbed(site(), event))

/** A new shoutbox message or reply. Not awaited by callers either. */
export const sendShoutDiscordWebhook = (event: ShoutEvent) =>
	post(activityWebhook(), "shoutbox", shoutEmbed(site(), event))
