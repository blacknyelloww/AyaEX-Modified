<script lang="ts">
	// The home page: a greeting, then the shoutbox (and news) beside your
	// friends and rows of games, laid out like Roblox-era revival home pages.

	import Head from "$components/Head.svelte"
	import Place from "$components/Place.svelte"
	import Shoutbox from "$components/Shoutbox.svelte"
	import fade from "$lib/fade"
	import { encode } from "$lib/urlName"

	const { data } = $props()

	let { user } = $derived(data)

	// people in game first, then online, then everyone else
	const statusOrder = { Playing: 0, Online: 1, Offline: 2 }
	const presence = { Playing: "In game", Online: "Online", Offline: "" }
	let friends = $derived(
		data.friends.toSorted(
			(a, b) => statusOrder[a.status] - statusOrder[b.status]
		)
	)

	// friends on one line, as many as fit (the rest are behind "See all"):
	// 6.5rem tiles, 0.75rem apart, inside 0.25rem of padding
	let friendsWidth = $state(0)
	let fitting = $derived(
		friendsWidth
			? Math.max(1, Math.floor((friendsWidth - 8 + 12) / (104 + 12)))
			: 12
	)

	let played = $derived(data.rows.find(row => row.key === "played"))
	let popular = $derived(data.rows.find(row => row.key === "popular"))

	// the shoutbox's connection, shown by its heading
	let feedStatus: "connecting" | "live" | "offline" = $state("connecting")
	const statusLabel = {
		connecting: "Connecting",
		live: "Live",
		offline: "Offline"
	}

	// UTC, so the server and the browser agree on the day
	const newsDate = (d: Date) =>
		d.toLocaleDateString("en-US", {
			month: "long",
			day: "numeric",
			year: "numeric",
			timeZone: "UTC"
		})
</script>

<Head name={data.siteName} title="Home" />

<div class="ctnr">
	<header class="hello">
		<a href="/user/{user.username}" class="me" aria-label="Your profile">
			<img src="/api/avatar/{user.username}" alt="" />
		</a>
		<h1>{data.greet}</h1>
	</header>

	<div class="cols">
		<div class="col">
			<section aria-labelledby="feed-title">
				<div class="head">
					<h2 id="feed-title">Shoutbox</h2>
					{#if data.shoutbox.channels.length > 0}
						<span
							class={["live", feedStatus]}
							title={feedStatus === "live" ? "Messages appear as they're sent" : ""}>
							<span class="dot"></span>
							{statusLabel[feedStatus]}
						</span>
					{/if}
				</div>
				{#if data.shoutbox.channels.length > 0}
					{#key data.shoutbox.channel}
						<Shoutbox
							{user}
							initial={data.shoutbox}
							titled={false}
							onstatus={status => (feedStatus = status)} />
					{/key}
				{:else}
					<div class="panel box none">No channels yet</div>
				{/if}
			</section>

			{#if data.news.length > 0}
				<section aria-labelledby="news-title">
					<div class="head">
						<h2 id="news-title">News</h2>
						<a href="/news" class="btn btn-sm btn-primary">See all</a>
					</div>
					<div class="panel overflow-clip">
						{#each data.news as post, num (post.id)}
							<a
								in:fade|global={{ num, total: data.news.length }}
								href="/news/{post.id}/{encode(post.title)}"
								class="post light-text">
								<span class="title">{post.title}</span>
								<span class="date">{newsDate(post.published)}</span>
							</a>
						{/each}
					</div>
				</section>
			{/if}
		</div>

		<div class="col side">
			<section aria-labelledby="friends-title">
				<div class="head">
					<h2 id="friends-title">Friends ({friends.length})</h2>
					<a
						href="/user/{user.username}/friends"
						class="btn btn-sm btn-primary">
						See all
					</a>
				</div>
				<div class="panel box">
					{#if friends.length > 0}
						<div class="friends" bind:clientWidth={friendsWidth}>
							{#each friends.slice(0, fitting) as friend, num (friend.username)}
								<a
									in:fade|global={{ num, total: friends.length }}
									href="/user/{friend.username}"
									class="friend light-text">
									<span class="face">
										<img
											src="/api/avatar/{friend.username}"
											alt=""
											loading="lazy" />
										{#if presence[friend.status]}
											<span
												class={["status", friend.status]}
												title={presence[friend.status]}
												aria-label={presence[friend.status]}>
											</span>
										{/if}
									</span>
									<span class="name">{friend.username}</span>
								</a>
							{/each}
						</div>
					{:else}
						<p class="none">No friends yet</p>
					{/if}
				</div>
			</section>

			<section aria-labelledby="played-title">
				<div class="head">
					<h2 id="played-title">Last played</h2>
					<a href="/games?sort=played" class="btn btn-sm btn-primary">
						See all
					</a>
				</div>
				{#if played}
					<div class="games">
						{#each played.places as place, num (place.id)}
							<div class="card">
								<Place {place} {num} total={played.places.length} />
							</div>
						{/each}
					</div>
				{:else}
					<div class="panel box empty-row">
						<p class="none">Your recently played games will show up here.</p>
						<a href="/games" class="browse">
							Browse games
							<fa fa-arrow-right></fa>
						</a>
					</div>
				{/if}
			</section>

			{#if popular}
				<section aria-labelledby="popular-title">
					<div class="head">
						<h2 id="popular-title">Popular</h2>
						<a href="/games?sort=popular" class="btn btn-sm btn-primary">
							See all
						</a>
					</div>
					<div class="games">
						{#each popular.places as place, num (place.id)}
							<div class="card">
								<Place {place} {num} total={popular.places.length} />
							</div>
						{/each}
					</div>
				</section>
			{/if}
		</div>
	</div>
</div>

<style>
	.hello {
		display: flex;
		align-items: center;
		gap: 1.75rem;
		margin-bottom: 3rem;
		& h1 {
			min-width: 0;
			font-size: 2.75rem;
			font-weight: 600;
			line-height: 1.15;
			overflow-wrap: anywhere;
		}
		@media (max-width: 639.9px) {
			gap: 1rem;
			margin-bottom: 2rem;
			& h1 {
				font-size: 1.75rem;
			}
		}
	}

	/* your round headshot inside a dotted ring */
	.me {
		display: block;
		flex-shrink: 0;
		aspect-ratio: 1;
		padding: 0.3125rem;
		border: 2px dotted var(--accent3);
		border-radius: 999px;
		transition: border-color 0.15s;
		& img {
			width: 100%;
			height: 100%;
			object-fit: cover;
			background: var(--accent);
			border-radius: 999px;
		}
	}

	.me {
		width: 11rem;
		&:hover {
			border-color: var(--primary);
		}
		@media (max-width: 639.9px) {
			width: 5.5rem;
			padding: 0.1875rem;
		}
	}

	/* the shoutbox (and news) beside friends and games */
	.cols {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 2.5rem;
		align-items: start;
		@media (min-width: 1024px) {
			grid-template-columns: minmax(0, 5fr) minmax(0, 8fr);
			column-gap: 2rem;
		}
	}

	.col {
		display: flex;
		flex-direction: column;
		gap: 2.5rem;
		min-width: 0;
	}

	/* on narrow screens friends and games come first, the long shoutbox after */
	.side {
		@media (max-width: 1023.9px) {
			order: -1;
		}
	}

	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		min-height: 2.25rem;
		margin-bottom: 1rem;
		& h2 {
			font-size: 1.75rem;
			font-weight: 500;
			line-height: 1.2;
		}
		& .btn {
			flex-shrink: 0;
		}
	}

	.live {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		font-size: 0.875rem;
		color: var(--grey-text);
		& .dot {
			width: 0.4375rem;
			height: 0.4375rem;
			background: var(--warning);
		}
		&.live .dot {
			background: var(--success);
			box-shadow: 0 0 0 3px var(--success-line);
		}
		&.offline .dot {
			background: var(--danger);
		}
	}

	.box {
		padding: 1.25rem 1.5rem;
	}

	.none {
		margin: 0;
		padding: 0;
		font-size: 0.9375rem;
		color: var(--grey-text);
	}

	/* message left, link right (.panel stacks its children otherwise) */
	.empty-row {
		display: flex;
		flex-direction: row;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem 1.5rem;
		padding-block: 1.75rem;
		/* (the site's paragraphs have a bottom padding) */
		& > * {
			margin: 0;
			padding: 0;
			line-height: 1.5;
		}
	}

	.browse {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		font-size: 0.9375rem;
		font-weight: 500;
		color: var(--primary-text, var(--primary));
		&:hover {
			text-decoration: underline;
		}
		& fa {
			font-size: 0.75rem;
		}
	}

	/* friends on one line, no scrolling: the page renders as many as fit
	   (fitting); until it has measured, further rows are 0 high and hidden.
	   The columns share the row's width, so a full row has no gap at its end */
	.friends {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
		grid-template-rows: auto;
		grid-auto-rows: 0;
		column-gap: 0.75rem;
		row-gap: 0;
		overflow: hidden;
		/* room for focus rings */
		padding: 0.25rem;
		margin: -0.25rem;
	}

	.friend {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
		text-align: center;
		&:hover img {
			opacity: 0.85;
		}
		&:hover .name {
			color: var(--grey-text);
		}
	}

	.face {
		position: relative;
		width: 5.5rem;
		aspect-ratio: 1;
		& img {
			width: 100%;
			height: 100%;
			object-fit: cover;
			background: var(--accent);
			border-radius: 999px;
			transition: opacity 0.15s;
		}
	}

	/* in game or online: a small dot on the bottom right */
	.status {
		position: absolute;
		right: 0.25rem;
		bottom: 0.25rem;
		width: 0.875rem;
		height: 0.875rem;
		border: 2px solid var(--background);
		border-radius: 999px;
		box-sizing: content-box;
		&.Online {
			background: #38bdf8;
		}
		&.Playing {
			background: var(--success);
		}
	}

	.name {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 0.9375rem;
		font-weight: 500;
		transition: color 0.15s;
	}

	.games {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
		gap: 1rem;
		/* two to a row on phones (one 10rem column doesn't leave room for two
		   on a 360px screen, and a single column makes huge cards) */
		@media (max-width: 639.9px) {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 0.75rem;
		}
	}

	.card {
		overflow: clip;
		border: 1px solid var(--accent2);
		border-radius: var(--rounding-lg);
		transition:
			border-color 0.15s,
			translate 0.15s;
		&:hover {
			border-color: var(--accent3);
		}
		& :global(.name) {
			font-size: 0.9375rem;
		}
		& :global(.stats) {
			font-size: 0.8125rem;
		}
		& :global(a) {
			outline-offset: -2px;
		}
	}

	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		.card:hover {
			translate: 0 -2px;
		}
	}

	.post {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		padding: 0.875rem 1.25rem;
		outline-offset: -2px;
		transition: background-color 0.15s;
		&:hover {
			background: var(--accent);
		}
		& + .post {
			border-top: 1px solid var(--accent2);
		}
		& .title {
			display: -webkit-box;
			-webkit-line-clamp: 2;
			-webkit-box-orient: vertical;
			overflow: hidden;
			font-size: 0.9375rem;
			font-weight: 500;
			line-height: 1.35;
		}
		& .date {
			font-size: 0.8125rem;
			color: var(--grey-text);
		}
	}
</style>
