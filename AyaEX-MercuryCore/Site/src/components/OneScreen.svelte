<script lang="ts">
	// The navbar (with any banners), the page's content filling the space left,
	// and the footer, like the signed-in pages but with the footer's line
	// straight under the content (signed-out and error pages)

	import type { Snippet } from "svelte"
	import Footer from "$components/Footer.svelte"
	import Navbar from "$components/Navbar.svelte"

	const {
		data,
		children
	}: {
		data: import("../routes/$types").LayoutData
		children?: Snippet
	} = $props()
</script>

<Navbar {data} />

<div class="content">
	{@render children?.()}
</div>

<Footer {data} />

<style>
	/* the body, and (plain)'s main, are columns as tall as the screen */
	.content {
		display: flex;
		flex: 1;
		flex-direction: column;
		& + :global(footer) {
			margin-top: 0;
		}
	}
</style>
