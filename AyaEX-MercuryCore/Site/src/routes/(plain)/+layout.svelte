<script lang="ts">
	import type { Snippet } from "svelte"

	const { children }: { children: Snippet } = $props()
</script>

<!-- Plain pages (login and register) add their own navbar and footer. -->

<main class="flex flex-1 flex-col">
	{@render children()}
</main>
