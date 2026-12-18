<script lang="ts">
	// The mark as large as it fits on the right, and the page's words at the
	// bottom left (the landing and error pages, in a OneScreen)

	import type { Snippet } from "svelte"
	import Mark from "$components/Mark.svelte"

	const { children }: { children: Snippet } = $props()
</script>

<section class="hero">
	<div class="ctnr inner">
		<div class="mark">
			<Mark />
		</div>
		<div class="words">
			{@render children()}
		</div>
	</div>
</section>

<style>
	.hero {
		display: flex;
		flex: 1;
		@media (min-width: 640px) {
			min-height: 24rem;
		}
	}

	.inner {
		position: relative;
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		width: 100%;
		padding-block: 2.5rem;
	}

	/* phones: above the words, in the space they leave */
	.mark {
		position: relative;
		flex: 1;
		min-height: 13rem;
		margin-bottom: 2rem;
		& :global(img) {
			position: absolute;
			inset: 0;
		}
	}

	/* wider: behind the words, down the right side */
	@media (min-width: 640px) {
		.mark {
			position: absolute;
			inset: 2.5rem 2rem 2.5rem 30%;
			margin: 0;
		}
		.words {
			position: relative;
		}
	}

	.words {
		animation: enter 0.5s var(--ease) both;
	}
	.mark {
		animation: appear 0.6s var(--ease) both;
	}

	@keyframes enter {
		from {
			opacity: 0;
			translate: 0 0.5rem;
		}
	}
	@keyframes appear {
		from {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.words,
		.mark {
			animation: none;
		}
	}
</style>
