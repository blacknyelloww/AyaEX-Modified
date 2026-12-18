<script lang="ts">
	import { page } from "$app/state"
	import Head from "$components/Head.svelte"
	import Pagination from "$components/Pagination.svelte"
	import Place from "$components/Place.svelte"

	const { data } = $props()

	let current = $derived(data.tabs.find(t => t.key === data.sort))
	let anyGames = $derived(data.rows.some(r => r.places.length > 0))
</script>

<Head name={data.siteName} title={current?.title || "Discover"} />

<div class="ctnr">
	<div class="page-head">
		<div>
			<div class="eyebrow">Play</div>
			<h1>Games</h1>
		</div>
		<a href="/games/create" class="btn btn-primary">
			<fa fa-plus></fa>
			Create a place
		</a>
	</div>

	<nav class="games-nav" aria-label="Game lists">
		<a href="/games" aria-current={data.sort ? undefined : "page"}>All</a>
		{#each data.tabs as tab (tab.key)}
			<a href="/games?sort={tab.key}" aria-current={tab.key === data.sort ? "page" : undefined}>
				{tab.title}
			</a>
		{/each}
	</nav>

	{#if data.sort}
		{#if data.places.length > 0}
			<div
				class="tiles grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
				{#each data.places as place, num (place.id)}
					<Place {place} {num} total={data.places.length} />
				{/each}
			</div>
			{#key page.url}
				<Pagination totalPages={data.pages} />
			{/key}
		{:else}
			<div class="empty">
				<b>
					{data.sort === "favourites"
						? "No favourites yet"
						: data.sort === "played"
							? "No games played yet"
							: "No games here yet"}
				</b>
			</div>
		{/if}
	{:else if anyGames}
		{#each data.rows as row (row.key)}
			{#if row.places.length > 0}
				<section class="row" aria-labelledby="row-{row.key}">
					<div class="row-head">
						<h2 id="row-{row.key}">{row.title}</h2>
						<a href="/games?sort={row.key}" class="see-all">
							See all
							<fa fa-arrow-right></fa>
						</a>
					</div>
					<div
						class="tiles row-tiles grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
						{#each row.places as place, num (place.id)}
							<Place {place} {num} total={row.places.length} />
						{/each}
					</div>
				</section>
			{/if}
		{/each}
	{:else}
		<div class="empty">
			<b>No games yet</b>
		</div>
	{/if}
</div>

<style>
	.games-nav {
		display: flex;
		margin-bottom: 1.5rem;
		overflow-x: auto;
		box-shadow: inset 0 -1px 0 var(--accent2);
		& a {
			position: relative;
			padding: 0.625rem 0.875rem;
			font-size: 0.875rem;
			white-space: nowrap;
			color: var(--grey-text);
			&:hover {
				color: var(--light-text);
			}
			&[aria-current="page"] {
				color: var(--light-text);
				&::after {
					content: "";
					position: absolute;
					left: 0;
					right: 0;
					bottom: 0;
					height: 2px;
					background: var(--primary);
				}
			}
		}
	}

	.row + .row {
		margin-top: 2rem;
	}

	.row-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 0.75rem;
		& h2 {
			margin: 0;
			font-size: 1.125rem;
		}
	}

	.see-all {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		font-size: 0.875rem;
		color: var(--grey-text);
		white-space: nowrap;
		&:hover {
			color: var(--light-text);
		}
	}

	/* the overview's lists are one row of tiles (two on phones): the tiles
	   that would start another row are left out */
	@media (max-width: 639px) {
		.row-tiles > :global(:nth-child(n + 5)) {
			display: none;
		}
	}
	@media (min-width: 768px) and (max-width: 1023px) {
		.row-tiles > :global(:nth-child(n + 5)) {
			display: none;
		}
	}
	@media (min-width: 1024px) and (max-width: 1279px) {
		.row-tiles > :global(:nth-child(n + 6)) {
			display: none;
		}
	}
</style>
