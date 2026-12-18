<script lang="ts">
	// A group's icon: its uploaded picture, or a pattern made from its name.
	// It fills its container, which sets the size and shape.

	import Identicon from "$components/Identicon.svelte"

	const {
		group,
		lazy = true
	}: {
		group: { id: string; name: string; icon?: Date | string | null }
		lazy?: boolean
	} = $props()
</script>

{#if group.icon}
	<!-- the upload time in the URL, so a new icon replaces a cached one -->
	<img
		class="group-icon"
		src="/groups/{group.id}/icon?v={new Date(group.icon).getTime()}"
		alt=""
		loading={lazy ? "lazy" : "eager"}
		decoding="async" />
{:else}
	<span class="group-icon pattern">
		<Identicon name={group.name} />
	</span>
{/if}

<style>
	.group-icon {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.pattern {
		display: grid;
		place-items: center;
		padding: 18%;
		& :global(svg) {
			width: 100%;
			height: 100%;
		}
	}
</style>
