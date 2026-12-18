<script lang="ts">
	const {
		data
	}: {
		data: import("../routes/$types").LayoutData
	} = $props()

	let clicked = $state(false)
</script>

<footer>
	<div class="ctnr">
		<div class="max-w-72 py-8">
			<a href="/" class="brand">
				<img src="/logo_r.svg" alt="" width="20" height="20" loading="lazy" class="size-5" />
				{data.siteName}
			</a>
			{#if data.longTagline || data.tagline}
				<p class="grey-text text-sm pt-3">
					{data.longTagline || data.tagline}
				</p>
			{/if}
		</div>
		<div class="fine">
			<div>
				<span>
					&copy; {new Date().getFullYear()}
					{data.siteName}{data.tagline ? ` · ${data.tagline}` : ""}
					<span class="version">{data.version}</span>
				</span>
				<p class="disclaimer">
					{data.siteName} isn't endorsed by Roblox Corporation or the
					Mercury 3 developers.
				</p>
			</div>
			<button
				onmousedown={() => {
					clicked = !clicked
				}}
				id="heart"
				class={{ clicked }}>
				<span class="s1">made with</span>
				<fa fa-heart></fa>
				<span class="s2">in 🏴󠁧󠁢󠁳󠁣󠁴󠁿</span>
			</button>
		</div>
	</div>
</footer>

<noscript>
	<div id="nojs">
		Javascript is disabled. You may have a diminished experience while using {data.siteName}.
	</div>
</noscript>

<style>
	footer {
		flex-shrink: 0;
		margin-top: 4rem;
		border-top: 1px solid var(--accent2);
	}

	.brand {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.875rem;
		font-weight: 600;
		color: var(--light-text);
	}

	.fine {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem 2rem;
		padding: 1.25rem 0 1.5rem;
		font-size: 0.8125rem;
		color: var(--grey-text);
	}

	.disclaimer {
		padding: 0.25rem 0 0;
		font-size: 0.75rem;
	}

	.version {
		margin-left: 0.25rem;
		font-variant-numeric: tabular-nums;
		font-size: 0.75rem;
	}

	#heart {
		display: inline-flex;
		align-items: center;
		padding: 0;
		font: inherit;
		color: var(--grey-text);
		background: none;
		border: 0;
		cursor: pointer;

		& fa {
			transition: 0.2s;
		}

		& span {
			transition: all 0.3s;
			display: inline-block;
			overflow: hidden;
			white-space: nowrap;
			width: 0;
		}

		&:hover .s1 {
			width: 5rem;
			padding: 0 0.3rem;
		}
		&:hover .s2 {
			width: 2.5rem;
			padding: 0 0.3rem;
		}

		&:not(.clicked) fa:hover {
			color: var(--light-text);
		}
	}

	@keyframes heart {
		0% {
			transform: scale(1);
		}
		15% {
			transform: scale(0.9);
			rotate: -10deg;
		}
		25% {
			transform: scale(1);
			rotate: 5deg;
		}
		40% {
			transform: scale(1.2);
		}
		100% {
			transform: scale(1);
			rotate: 0;
		}
	}

	.clicked fa {
		animation: heart 2s;
	}
	.clicked {
		& fa,
		& span {
			color: var(--primary-text) !important;
		}
	}

	#nojs {
		position: fixed;
		bottom: 0;
		width: 100%;
		padding: 0.5rem;
		font-size: 0.875rem;
		text-align: center;
		background: rgb(0 0 0 / 0.75);
	}
</style>
