<script lang="ts">
	import { page } from "$app/state"
	import Group from "$components/Group.svelte"
	import Head from "$components/Head.svelte"
	import Pagination from "$components/Pagination.svelte"

	let { data } = $props()

	// your groups lead the first page only
	let yours = $derived(Number(page.url.searchParams.get("p") ?? 1) > 1 ? [] : data.yours)
</script>

<Head name={data.siteName} title="Groups" />

<div class="ctnr">
	<div class="page-head">
		<div>
			<div class="eyebrow">Community</div>
			<h1>Groups</h1>
		</div>
		{#if (data.user?.permissionLevel ?? 0) >= 5}
			<a href="/groups/create" class="btn btn-primary">
				<fa fa-plus></fa>
				Create a group
			</a>
		{/if}
	</div>

	{#if yours.length > 0}
		<section class="pb-10">
			<h2 class="section">
				Your groups
				<span class="dim-text">{yours.length}</span>
			</h2>
			<div class="tiles grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
				{#each yours as group, num (group.id)}
					<Group {group} {num} total={yours.length} />
				{/each}
			</div>
		</section>
	{/if}

	{#if data.groups.length > 0}
		<section>
			{#if yours.length > 0}
				<h2 class="section">All groups</h2>
			{/if}
			<div class="tiles grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
				{#each data.groups as group, num (group.id)}
					<Group {group} {num} total={data.groups.length} />
				{/each}
			</div>
		</section>
		{#key page.url}
			<Pagination totalPages={data.pages} />
		{/key}
	{:else}
		<div class="empty">
			<b>No groups yet</b>
		</div>
	{/if}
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
</style>
