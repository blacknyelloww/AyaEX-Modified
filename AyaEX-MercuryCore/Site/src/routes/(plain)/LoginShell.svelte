<script lang="ts">
	// The signed-out form pages: the form on the left of the page, over a
	// faint piece of the mark (another one on each page)

	import type { Snippet } from "svelte"
	import { page } from "$app/state"
	import Mark from "$components/Mark.svelte"
	import Markdown from "$components/Markdown.svelte"
	import OneScreen from "$components/OneScreen.svelte"
	import { parse } from "$lib/markdown"

	const {
		mark = "login",
		children
	}: {
		mark?: keyof typeof pieces
		children?: Snippet
	} = $props()

	let data = $derived(
		page.data as import("../$types").LayoutData &
			import("./$types").LayoutData
	)
	// Admin > Notices, newest first
	let notices = $derived(data.notices ?? [])

	// UTC, so the server and the browser agree on the day
	const newsDate = (d: Date) =>
		d.toLocaleDateString("en-US", {
			month: "long",
			day: "numeric",
			year: "numeric",
			timeZone: "UTC"
		})
</script>

<OneScreen {data}>
	<div class="body">
		<div class={["mark", mark]}>
			<Mark />
		</div>

		<div class={["ctnr columns", mark, { "with-news": notices.length > 0 }]}>
			<section class="form">
				{@render children?.()}
			</section>

			{#if notices.length > 0}
				<aside class="panel news" aria-labelledby="news-title">
					<h2 id="news-title" class="panel-head">Latest news</h2>
					{#each notices as notice (notice.id)}
						<article class="notice">
							<h3>{notice.title}</h3>
							<time datetime={new Date(notice.created).toISOString()}>
								{newsDate(new Date(notice.created))}
							</time>
							{#if notice.body}
								<div class="text">
									<Markdown blocks={parse(notice.body)} />
								</div>
							{/if}
						</article>
					{/each}
				</aside>
			{/if}
		</div>
	</div>
</OneScreen>

<style>
	.body {
		position: relative;
		display: flex;
		flex: 1;
		flex-direction: column;
		isolation: isolate;
		overflow: clip;
		/* the space left around the form, a little more of it below */
		&::before {
			content: "";
			flex: 2 1 2rem;
			max-height: 9rem;
		}
		&::after {
			content: "";
			flex: 3 1 2.5rem;
		}
	}

	/* placed from the middle of the page, so it keeps its place beside the form */
	.mark {
		position: absolute;
		z-index: -1;
		top: var(--y);
		left: calc(50% + var(--x));
		width: var(--size);
		height: var(--size);
		pointer-events: none;
		&.login {
			--x: -7.5rem;
			--y: -27rem;
			--size: 94rem;
		}
		&.register {
			--x: -24.5rem;
			--y: -7.25rem;
			--size: 94rem;
			/* its pieces are on the right, so it moves in on narrow screens */
			@media (max-width: 1023px) {
				--x: -34rem;
			}
			@media (max-width: 639px) {
				--x: -38rem;
				--y: 5rem;
				--size: 60rem;
			}
		}
		&.phrase {
			--x: 2.5rem;
			--y: -26rem;
			--size: 87.5rem;
		}
		&.recover {
			--x: -1.25rem;
			--y: -47.25rem;
			--size: 106rem;
		}
		&.apply {
			--x: -5rem;
			--y: -34rem;
			--size: 106rem;
		}
	}

	.columns {
		width: 100%;
	}

	.with-news {
		@media (min-width: 1024px) {
			display: grid;
			grid-template-columns: minmax(0, 1fr) 22rem;
			align-items: start;
			gap: 3rem;
		}
	}

	.form {
		max-width: 25rem;
		.phrase > & {
			max-width: 35rem;
		}
		& :global(form button.btn-primary) {
			width: 100%;
			margin-top: 0.5rem;
		}
		/* half-transparent, the mark would show through it */
		& :global(.btn-primary:disabled) {
			opacity: 1;
			color: color-mix(in srgb, #fff 50%, var(--background));
			background: color-mix(in srgb, var(--primary) 50%, var(--background));
			border-color: transparent;
		}
		/* a title may be wider than the form */
		& :global(h1) {
			width: max-content;
			max-width: calc(100vw - 2.5rem);
			font-size: 2.25rem;
			@media (min-width: 640px) {
				font-size: 2.75rem;
			}
		}
		& :global(h1 + p) {
			padding-top: 0.75rem;
			color: var(--grey-text);
		}
		& :global(h1 + form) {
			padding-top: 2.5rem;
		}
	}

	.news {
		margin-top: 3rem;
		overflow: clip;
		@media (min-width: 1024px) {
			margin-top: 0.375rem;
		}
		& h2 {
			font-size: 0.9375rem;
			font-weight: 600;
		}
	}

	.notice {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		padding: 0.875rem 1rem;
		& + .notice {
			border-top: 1px solid var(--accent2);
		}
		& h3 {
			font-size: 0.9375rem;
			font-weight: 600;
			line-height: 1.35;
		}
		& time {
			font-size: 0.8125rem;
			color: var(--grey-text);
		}
		& .text {
			padding-top: 0.25rem;
			font-size: 0.875rem;
			color: var(--light-text);
			/* the Markdown's own text size (on its .markdown wrapper) is for news
			   posts */
			& :global(:is(.markdown, p, li, blockquote)) {
				font-size: inherit;
				line-height: 1.5;
			}
			& :global(p) {
				padding-bottom: 0.5rem;
			}
			& :global(p:last-child) {
				padding-bottom: 0;
			}
		}
	}
</style>
