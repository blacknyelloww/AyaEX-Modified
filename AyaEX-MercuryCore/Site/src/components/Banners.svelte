<script lang="ts">
	// The site's banners (Admin > Banners): under the navbar, and at the top of
	// the sign-in pages, which have none. The root layout gives signed-in users
	// the site's banners and logged-out visitors the public ones.

	import { slide } from "svelte/transition"

	const {
		banners
	}: {
		banners: { id: string; bgColour: string; body: string; textLight: boolean }[]
	} = $props()
</script>

{#each banners as banner (banner.id)}
	<div
		transition:slide
		class="banner"
		role="alert"
		style="background: {banner.bgColour}">
		<p class={banner.textLight ? "text-white" : "text-black"}>
			{banner.body}
		</p>
	</div>
{/each}

<style>
	.banner {
		padding: 0.4rem 1rem;
		text-align: center;
		font-size: 0.875rem;
		& p {
			padding: 0;
		}
	}
</style>
