<script lang="ts">
	// A group's tile, used on the groups, search and profile pages.

	import GroupIcon from "$components/GroupIcon.svelte"
	import fade from "$lib/fade"

	const {
		group,
		num,
		total
	}: {
		group: {
			id: string
			name: string
			icon?: Date | string | null
			memberCount: number
		}
		num: number
		total: number
	} = $props()
</script>

<a in:fade={{ num, total }} class="group light-text" href="/groups/{group.id}">
	<div class="mark">
		<GroupIcon {group} />
	</div>
	<div class="info">
		<span class="name">{group.name}</span>
		<span class="members">
			{group.memberCount.toLocaleString()}
			member{group.memberCount === 1 ? "" : "s"}
		</span>
	</div>
</a>

<style>
	.group {
		display: flex;
		flex-direction: column;
		height: 100%;
		background: var(--background);
		transition: background-color 0.15s;
		&:hover {
			background: var(--accent);
		}
	}

	.mark {
		aspect-ratio: 1;
		overflow: hidden;
		background: var(--darker);
		border-bottom: 1px solid var(--accent2);
	}

	.info {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		padding: 0.625rem 0.75rem 0.75rem;
	}

	.name {
		font-size: 0.875rem;
		font-weight: 500;
		overflow-wrap: anywhere;
	}

	.members {
		font-variant-numeric: tabular-nums;
		font-size: 0.8125rem;
		color: var(--grey-text);
	}
</style>
