<script lang="ts">
	import { page } from "$app/state"
	import Head from "$components/Head.svelte"
	import Pagination from "$components/Pagination.svelte"
	import User from "$components/User.svelte"

	const { data } = $props()

	const notificationNotes: { [_: string]: string } = {
		AssetApproved: "Asset approval",
		FriendRequest: "Friend request",
		GroupInvite: "Group invite",
		Follower: "New follower",
		ForumPostReply: "Reply to your post",
		ForumReplyReply: "Reply to your reply",
		AssetComment: "Comment on your asset",
		AssetCommentReply: "Reply to your comment",
		ForumMention: "Mention",
		ForumPost: "New forum post",
		ItemPurchase: "Item purchased",
		Message: "New message",
		NewFriend: "New friend"
	}
</script>

<Head name={data.siteName} title="Notifications" />

<div class="ctnr max-w-220">
	<div class="page-head">
		<div>
			<div class="eyebrow">You</div>
			<h1>Notifications</h1>
			{#if data.count > 0}
				<p>{data.count} new</p>
			{/if}
		</div>
	</div>

	{#if data.notifications.length > 0}
		<div class="panel overflow-clip">
			{#each data.notifications as notification (notification.id)}
				<div class={["notification", { unread: !notification.read }]}>
					<User user={notification.sender} size="2.75rem" bg="accent" class="self-start" />
					<div class="min-w-0 flex-1">
						<div class="flex flex-wrap items-baseline justify-between gap-x-3">
							<b class="text-sm">
								{notificationNotes[notification.type]}
							</b>
							<time class="eyebrow">
								{notification.created.toLocaleString()}
							</time>
						</div>
						{#if notification.link}
							<a href={notification.link} class="light-text block pt-1 break-words">
								{notification.note}
							</a>
						{:else}
							<span class="block pt-1 break-words">{notification.note}</span>
						{/if}
					</div>
				</div>
			{/each}
		</div>
		{#key page.url}
			<Pagination totalPages={data.pages} />
		{/key}
	{:else}
		<div class="empty">
			<b>No notifications yet</b>
		</div>
	{/if}
</div>

<style>
	.notification {
		display: flex;
		gap: 1rem;
		padding: 1rem 1.25rem;
		& + .notification {
			border-top: 1px solid var(--accent2);
		}
		&.unread {
			background: var(--primary-soft);
		}
	}
</style>
