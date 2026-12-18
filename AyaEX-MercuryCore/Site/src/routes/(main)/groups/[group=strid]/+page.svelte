<script lang="ts">
	import { enhance } from "$app/forms"
	import Breadcrumbs from "$components/Breadcrumbs.svelte"
	import GroupIcon from "$components/GroupIcon.svelte"
	import Head from "$components/Head.svelte"
	import User from "$components/User.svelte"
	import UserCard from "$components/UserCard.svelte"

	const { data, form } = $props()

	const modeLabels = { open: "Open", invite: "Invite only", closed: "Closed" } as const
</script>

<Head name={data.siteName} title={data.name} />

<div class="ctnr max-w-260">
	<div class="pb-4">
		<Breadcrumbs path={[["Groups", "/groups"]]} final={data.name} />
	</div>

	<header class="flex <sm:flex-col gap-x-6 gap-y-4 sm:items-center">
		<div class="mark">
			<GroupIcon group={data} lazy={false} />
		</div>
		<div class="min-w-0 flex-1">
			<div class="flex flex-wrap items-center gap-x-3 gap-y-2">
				<h1 class="text-3xl break-words">{data.name}</h1>
				<span
					class={[
						"badge",
						{
							"badge-success": data.joinMode === "open",
							"badge-warning": data.joinMode === "invite",
							"badge-danger": data.joinMode === "closed"
						}
					]}>
					{modeLabels[data.joinMode]}
				</span>
			</div>
			<div class="flex flex-wrap items-center gap-x-5 gap-y-2 pt-3 grey-text">
				<span class="flex items-center gap-2">
					Owned by
					<User user={data.owner} full thin bg="accent" size="1.5rem" />
				</span>
				<a href="/groups/{data.id}/members" class="grey-text">
					<b class="light-text tnum">{data.memberCount.toLocaleString()}</b>
					member{data.memberCount === 1 ? "" : "s"}
				</a>
				{#if data.created}
					<span>Created {new Date(data.created).toLocaleDateString()}</span>
				{/if}
			</div>
		</div>
		<div class="flex flex-wrap items-center gap-2">
			{#if data.in}
				{#if !data.owned}
					<form use:enhance method="post" action="?/leave">
						<button class="btn btn-red-secondary">Leave group</button>
					</form>
				{/if}
			{:else if data.invited}
				<form use:enhance method="post" action="?/join">
					<button class="btn btn-primary">Accept invite</button>
				</form>
				<form use:enhance method="post" action="?/decline">
					<button class="btn btn-tertiary">Decline</button>
				</form>
			{:else if data.joinMode === "open"}
				<form use:enhance method="post" action="?/join">
					<button class="btn btn-primary">Join group</button>
				</form>
			{:else}
				<button class="btn btn-tertiary" disabled>
					{data.joinMode === "invite" ? "Invite only" : "Not accepting members"}
				</button>
			{/if}
			{#if data.canManage}
				<a href="/groups/{data.id}/settings" class="btn btn-tertiary">
					<fa fa-sliders></fa>
					Settings
				</a>
			{/if}
		</div>
	</header>
	{#if data.invited && !data.in}
		<p class="grey-text pt-4">You're invited to join this group.</p>
	{/if}
	{#if form?.msg}
		<p class="alert mt-4 p-3!" role="status">{form.msg}</p>
	{/if}

	<section class="pt-10">
		<div class="flex items-baseline justify-between gap-4">
			<h2 class="section">
				Members
				<span class="dim-text">{data.memberCount.toLocaleString()}</span>
			</h2>
			<!-- phones show 6 members, wider screens 9 -->
			{#if data.memberCount > 6}
				<a href="/groups/{data.id}/members" class="text-sm">
					See all
					<fa fa-arrow-right class="pl-1"></fa>
				</a>
			{/if}
		</div>
		<div class="members tiles grid sm:grid-cols-2 lg:grid-cols-3">
			{#each data.members as user, num (user.username)}
				<UserCard {user} {num} total={data.members.length} />
			{/each}
		</div>
	</section>
</div>

<style>
	/* the same section headings as a profile */
	.section {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
		padding-bottom: 0.75rem;
		font-size: 1.125rem;
		& span {
			font-size: 0.875rem;
			font-weight: 400;
		}
	}

	@media (max-width: 639.9px) {
		.members > :nth-child(n + 7) {
			display: none;
		}
	}

	.mark {
		width: 7rem;
		height: 7rem;
		flex-shrink: 0;
		overflow: hidden;
		background: var(--darker);
		border: 1px solid var(--accent2);
		border-radius: var(--rounding-lg);
	}
</style>
