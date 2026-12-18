<script lang="ts">
	import { deserialize, enhance } from "$app/forms"
	import { invalidateAll } from "$app/navigation"
	import Breadcrumbs from "$components/Breadcrumbs.svelte"
	import Head from "$components/Head.svelte"
	import ReportButton from "$components/ReportButton.svelte"
	import Tab from "$components/Tab.svelte"
	import TabData from "$components/TabData"
	import TabNav from "$components/TabNav.svelte"
	import User from "$components/User.svelte"
	import fade from "$lib/fade"
	import { likeEnhance } from "$lib/like"
	import customProtocol from "./customprotocol"
	import Thumbnails from "./Thumbnails.svelte"

	const { data } = $props()

	let { user } = $derived(data)

	let place = $state(data.place)
	let online = $derived(place.serverPing > Date.now() / 1000 - 35)
	let currentPath = $derived(`/place/${place.id}/${data.slug}`)

	const statistics = $derived([
		["Visits", place.visits.toLocaleString()],
		["Created", new Date(place.created).toLocaleDateString()],
		["Updated", new Date(place.updated).toLocaleDateString()],
		["Server limit", place.maxPlayers],
		["Now playing", place.players.length]
	])

	// Place Launcher

	type State =
		| "not installed"
		| "waiting"
		| "starting"
		| "ready"
		| "success"
		| "fail"
		| "noplacefile"
		| "ratelimited"

	let popover = $state<HTMLDivElement>()
	let closeStatus = $state<"" | "closing" | "closed" | "failed">("")
	let current = $state<State>("not installed")

	function privateFetchParams() {
		const body = new FormData()
		body.append("privateTicket", place.privateTicket)
		return { method: "post", body }
	}

	const launch = (joinscripturl: () => string) => {
		const url = joinscripturl()
		if (url.startsWith("/")) {
			// browser Player, not a launcher protocol
			current = "success"
			window.location.href = url
			return
		}
		customProtocol(
			joinscripturl(),
			() => {
				// this isn't a guarantee that the game has succeeded in launching, but it's a decent guess I guess??
				current = "success"
				setTimeout(() => popover?.hidePopover(), 16000)
			},
			() => {
				current = "not installed"
			}
		)
	}

	// we don't want to start a server if the user is just opening studio to edit the place
	const beginJoining =
		(joinscripturl: () => string, startServer = false) =>
		async () => {
			current = "waiting"

			if (!startServer) {
				launch(joinscripturl)
				return
			}

			try {
				const res = await fetch(`${currentPath}?/start`, privateFetchParams())
				const result = deserialize(await res.text())
				// the action errors before contacting the Orbiter, e.g. with 404
				// when no place file has been uploaded yet, or fails (429) when
				// this user has just started another server
				if (result.type === "error" || result.type === "failure") {
					current =
						result.status === 404
							? "noplacefile"
							: result.status === 429
								? "ratelimited"
								: "fail"
					return
				}
			} catch {
				current = "fail"
				return
			}

			const es = new EventSource(`${data.orbiterURL}/${place.id}`)
			es.onmessage = (e: MessageEvent<string>) => {
				const status = e.data
				console.log("EVENTSOURCE", status)
				if (status === "1") current = "starting"
				else if (status === "2") {
					current = "ready"
					launch(joinscripturl)
					es.close()
				} else if (status === "0") {
					current = "fail"
					es.close()
				}
			}
		}

	async function placeLauncher() {
		current = "waiting"

		// Get the joinscript URL
		const response = await fetch(
			`${currentPath}?/join`,
			privateFetchParams()
		)
		const joinScriptData = deserialize(await response.text()) as {
			status: number
			data: { ticket: string }
		}
		if (joinScriptData.status !== 200) return

		// The Aya Player runs in the browser: it fetches the join script itself,
		// authenticated by the session cookie (?/join above registered this
		// session), so no ticket goes in the URL
		const joinScriptUrl = `/game/join/aya?placeId=${place.id}`
		const separator = data.webPlayerURL.includes("?") ? "&" : "?"
		const playerUrl = `${data.webPlayerURL}${separator}joinScriptUrl=${encodeURIComponent(joinScriptUrl)}`
		beginJoining(() => playerUrl, true)()
	}

	const tabs = ["Description", "Servers", "Store", "Badges"]
	const isOwner = data.place.ownerUser?.username === user.username

	let tabData = $state(TabData(data.url, tabs))

	// Store tab: game passes bought here or in game
	let gamePasses = $state(data.gamePasses)
	let passMessage = $state<{ pass: number; text: string; ok: boolean }>()
	const purchaseText: { [_: string]: string } = {
		Bought: "Purchased! It works in your next game.",
		AlreadyOwned: "You already own this.",
		NotForSale: "This game pass isn't for sale.",
		PriceChanged: "The price changed. Please try again.",
		InsufficientFunds: "You don't have enough currency.",
	}
	const passIcon = (id: number) => `/catalog/${id}/item/icon`
</script>

<Head name={data.siteName} title={place.name} />

<div class="ctnr max-w-300">
	<div class="pb-4">
		<Breadcrumbs path={[["Games", "/games"]]} final={place.name} />
	</div>

	<div class="panel overflow-hidden lg:grid! grid-cols-[minmax(0,5fr)_minmax(19rem,2fr)]">
		<div class="bg-darker lg:line-r <lg:line-b">
			<Thumbnails
				thumbnails={data.thumbnails}
				id={place.id}
				slug={data.slug} />
		</div>

		<div class="flex flex-col">
			<div class="p-5 pb-6 flex flex-col gap-4 flex-1">
				<div class="flex items-center gap-2">
					<span class={["badge", online ? "badge-success" : ""]}>
						<span class={["dot", { on: online }]}></span>
						{online ? "Online" : "Offline"}
					</span>
					{#if place.featured}
						<span class="badge">Featured</span>
					{/if}
					<span class="ml-auto flex items-center">
						<form
							method="post"
							action="?/favourite"
							use:enhance={({ formData }) => {
								const favourite = formData.get("action") === "favourite"
								place.favourited = favourite
								place.favouriteCount += favourite ? 1 : -1
								return () => {}
							}}>
							<input
								type="hidden"
								name="privateTicket"
								value={place.privateTicket} />
							<button
								name="action"
								value={place.favourited ? "unfavourite" : "favourite"}
								aria-label={place.favourited ? "Unfavourite" : "Favourite"}
								aria-pressed={place.favourited}
								class={["btn btn-sm btn-quatenary tooltip px-2 favourite", { on: place.favourited }]}>
								<fa fa-heart></fa>
								<span>{place.favouriteCount}</span>
							</button>
						</form>
						{#if place.ownerUser?.username === user.username || user.permissionLevel >= 4}
							<a
								aria-label="Edit in Studio"
								href="/runtime?apptype=studio&placeId={place.id}"
								target="_blank"
								class="btn btn-sm btn-quatenary tooltip px-2">
								<fa fa-hammer></fa>
							</a>
							<a
								aria-label="Place settings"
								href="/place/{place.id}/{data.slug}/settings"
								class="btn btn-sm btn-quatenary tooltip px-2">
								<fa fa-sliders></fa>
							</a>
						{/if}
						<span class="dropdown">
							<fa fa-ellipsis-h class="dropdown-ellipsis"></fa>
							<div class="dropdown-content">
								<ul>
									{#if user.permissionLevel >= 5 && !place.privateServer}
										<li>
											<form
												method="post"
												action="?/feature"
												use:enhance={() => {
													place.featured = !place.featured
													return () => {}
												}}>
												<input
													type="hidden"
													name="feature"
													value={place.featured ? "false" : "true"} />
												<button class="btn">
													<fa fa-thumbtack></fa>
													{place.featured ? "Remove from Featured" : "Feature on Games"}
												</button>
											</form>
										</li>
									{/if}
									<ReportButton
										user={place.ownerUser?.username || ""}
										url="/place/{place.id}/{data.slug}" />
								</ul>
							</div>
						</span>
					</span>
				</div>

				<div>
					<h1 class="text-3xl break-words">{place.name}</h1>
					{#if place.ownerUser}
						<span class="flex items-center gap-2 pt-3 text-sm grey-text">
							by
							<User
								user={place.ownerUser}
								size="1.5rem"
								bg="accent"
								full
								thin />
						</span>
					{/if}
				</div>

				<div class="mt-auto flex flex-col gap-4">
					<button
						onclick={placeLauncher}
						class="btn btn-primary btn-lg w-full play"
						popovertarget="ready">
						<img src="/place/join.svg" alt="" class="h-3.5" />
						Play
					</button>

					<form
						use:enhance={likeEnhance(place, p => {
							place = p
						})}
						method="post"
						action="?/like">
						<input
							type="hidden"
							name="privateTicket"
							value={place.privateTicket} />
						<div class="flex items-center gap-3">
							<button
								name="action"
								value={place.likes ? "unlike" : "like"}
								aria-label={place.likes ? "Unlike" : "Like"}
								class={["vote", { liked: place.likes }]}>
								<fa fa-thumbs-up></fa>
								<span>{place.likeCount}</span>
							</button>
							<div class="ratio">
								<div
									class="bg-emerald-400"
									role="progressbar"
									aria-label="Likes"
									style="width: {(place.likeCount /
										(place.dislikeCount + place.likeCount || 1)) *
										100}%"
									aria-valuenow={place.likeCount}
									aria-valuemin={0}
									aria-valuemax={place.dislikeCount +
										place.likeCount}>
								</div>
								<div
									class="bg-red-400"
									role="progressbar"
									aria-label="Dislikes"
									style="width: {(place.dislikeCount /
										(place.dislikeCount + place.likeCount || 1)) *
										100}%"
									aria-valuenow={place.dislikeCount}
									aria-valuemin={0}
									aria-valuemax={place.dislikeCount +
										place.likeCount}>
								</div>
							</div>
							<button
								name="action"
								value={place.dislikes ? "undislike" : "dislike"}
								aria-label={place.dislikes ? "Undislike" : "Dislike"}
								class={["vote", { disliked: place.dislikes }]}>
								<span>{place.dislikeCount}</span>
								<fa fa-thumbs-down></fa>
							</button>
						</div>
					</form>
				</div>
			</div>
		</div>
	</div>

	<dl class="stats tiles grid grid-cols-2 md:grid-cols-5 mt-6 mb-8">
		{#each statistics as [title, stat]}
			<div>
				<dt class="eyebrow">{title}</dt>
				<dd>{stat}</dd>
			</div>
		{/each}
	</dl>

	<TabNav bind:tabData />

	<Tab bind:tabData>
		{#if place.description}
			<p class="whitespace-pre-line break-words max-w-200">{place.description}</p>
		{:else}
			<p class="grey-text">No description yet.</p>
		{/if}
	</Tab>

	<Tab bind:tabData>
		<div class="panel">
			<div class="panel-head">
				<span>
					Server
					<span class="dim-text">
						&middot; {place.players.length}/{place.maxPlayers} playing
					</span>
				</span>
				<span class={["badge", online ? "badge-success" : ""]}>
					<span class={["dot", { on: online }]}></span>
					{online ? "Online" : "Offline"}
				</span>
			</div>
			<div class="p-4 flex <md:flex-col gap-6">
				<div class="flex flex-col gap-2 md:w-48 shrink-0">
					<button
						onclick={placeLauncher}
						id="join"
						class="btn btn-sm btn-primary"
						popovertarget="ready">
						Join server
					</button>
					{#if isOwner || user.permissionLevel >= 4}
						<form
							use:enhance={() => {
								closeStatus = "closing"
								return async ({ result }) => {
									if (result.type === "success") {
										closeStatus = "closed"
										place.serverPing = 0
										place.players = []
									} else closeStatus = "failed"
								}
							}}
							method="post"
							action="?/close">
							<input
								type="hidden"
								name="privateTicket"
								value={place.privateTicket} />
							<button
								id="close"
								class="btn btn-sm btn-red-secondary w-full"
								disabled={closeStatus === "closing"}>
								{closeStatus === "closing" ? "Closing..." : "Close server"}
							</button>
							{#if closeStatus === "closed"}
								<small class="block pt-1 text-emerald-400">Server closed</small>
							{:else if closeStatus === "failed"}
								<small class="block pt-1 text-red-400">Failed to close the server</small>
							{/if}
						</form>
					{/if}
				</div>
				{#if place.players.length > 0}
					<div class="flex flex-wrap gap-4">
						{#each place.players as user}
							<User {user} size="4.5rem" bg="accent" bottom />
						{/each}
					</div>
				{:else}
					<p class="grey-text text-sm self-center">
						Nobody's playing right now.
					</p>
				{/if}
			</div>
		</div>
	</Tab>

	<Tab bind:tabData>
		{#if gamePasses.length}
			<div class="tiles grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
				{#each gamePasses as pass (pass.id)}
					<div class="p-4 flex flex-col gap-2">
						<img src={passIcon(pass.id)} alt="" class="w-full aspect-square bg-darker" />
						<b class="text-sm">{pass.name}</b>
						{#if pass.description}
							<small class="grey-text">{pass.description}</small>
						{/if}
						<div class="mt-auto pt-2">
							{#if pass.owned}
								<span class="badge badge-success">
									<fa fa-check></fa>
									Owned
								</span>
							{:else}
								<form
									method="post"
									action="?/buypass"
									use:enhance={() =>
										async ({ result }) => {
											const r = result.type === "success" || result.type === "failure"
												? (result.data as { status: string })
												: undefined
											const ok = r?.status === "Bought" || r?.status === "AlreadyOwned"
											if (ok) {
												pass.owned = true
												invalidateAll() // e.g. the balance in the top bar
											}
											passMessage = {
												pass: pass.id,
												ok,
												text: purchaseText[r?.status ?? ""] ?? "The purchase failed. Please try again later.",
											}
										}}>
									<input type="hidden" name="pass" value={pass.id} />
									<input type="hidden" name="price" value={pass.price} />
									<input type="hidden" name="privateTicket" value={place.privateTicket} />
									<button class="btn btn-sm btn-secondary w-full">
										{pass.price ? `Buy for ${data.currencySymbol}${pass.price}` : "Get for free"}
									</button>
								</form>
							{/if}
							{#if passMessage?.pass === pass.id}
								<small class={["block pt-2", passMessage.ok ? "text-emerald-400" : "text-red-400"]}>
									{passMessage.text}
								</small>
							{/if}
						</div>
					</div>
				{/each}
			</div>
		{:else}
			<div class="empty">
				<b>No game passes</b>
			</div>
		{/if}
	</Tab>

	<Tab bind:tabData>
		{#if data.badges.length}
			<div class="panel">
				{#each data.badges as badge (badge.id)}
					<div class="badge-row">
						<img src={passIcon(badge.id)} alt="" class="size-14 bg-darker shrink-0" />
						<div class="flex-1 min-w-0">
							<b class="text-sm">{badge.name}</b>
							{#if badge.description}
								<p class="grey-text text-sm p-0">{badge.description}</p>
							{/if}
							<small class="eyebrow">
								Awarded {badge.count} time{badge.count === 1 ? "" : "s"}
							</small>
						</div>
						{#if badge.owned}
							<span class="badge badge-success">
								<fa fa-circle-check></fa>
								Earned
							</span>
						{/if}
					</div>
				{/each}
			</div>
		{:else}
			<div class="empty">
				<b>No badges</b>
			</div>
		{/if}
	</Tab>

</div>

<div bind:this={popover} id="ready" popover="auto" class="launcher">
	<div class="flex flex-col items-center text-center gap-5">
		<div class="relative size-16">
			<img
				in:fade={{ duration: 500 }}
				src="/logo_r.svg"
				alt="{data.siteName} logo"
				class="size-16" />
			{#if current === "waiting" || current === "starting" || current === "ready"}
				<span class="spinner"></span>
			{/if}
		</div>
		<div class="eyebrow">
			{#if current === "success"}
				Have fun!
			{:else if current === "fail" || current === "noplacefile" || current === "ratelimited" || current === "not installed"}
				Something went wrong
			{:else}
				Joining
			{/if}
		</div>
		{#if current === "success"}
			<span class="text-xl font-600">
				"{place.name}" is ready to play.
			</span>
		{:else if current === "waiting"}
			<span class="text-xl font-600">
				Get ready to join "{place.name}" by {place.ownerUser?.username}!
			</span>
		{:else if current === "starting"}
			<span class="text-xl font-600">
				Starting the server for "{place.name}". This can take a minute.
			</span>
		{:else if current === "ready"}
			<span class="text-xl font-600">
				The server for "{place.name}" is ready. Opening the game…
			</span>
		{:else if current === "noplacefile"}
			<span class="text-xl font-600">
				"{place.name}" doesn't have a place file yet. Upload one in the
				place settings to start a server.
			</span>
		{:else if current === "ratelimited"}
			<span class="text-xl font-600">
				You started a server a moment ago. Try "{place.name}" again in a
				few seconds.
			</span>
		{:else if current === "fail"}
			<span class="text-xl font-600">
				Failed to start the server for "{place.name}". Please try again
				later.
			</span>
		{:else}
			<span class="text-xl font-600">
				Couldn't open the {data.siteName} Player. Please try again.
			</span>
		{/if}
	</div>
</div>

<style>
	.play {
		font-size: 1.0625rem;
		font-weight: 600;
		padding-top: 0.875rem;
		padding-bottom: 0.875rem;
	}

	.vote {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		padding: 0.25rem 0.375rem;
		font-variant-numeric: tabular-nums;
		font-size: 0.8125rem;
		color: var(--grey-text);
		background: none;
		border: 1px solid transparent;
		border-radius: var(--rounding);
		cursor: pointer;
		transition:
			color 0.15s,
			border-color 0.15s;
		&:hover {
			color: var(--light-text);
			border-color: var(--accent2);
		}
		&.liked {
			color: var(--success);
		}
		&.disliked {
			color: var(--danger);
		}
	}

	.favourite {
		/* .tooltip makes it inline-block, which put the count under the heart */
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		font-variant-numeric: tabular-nums;
		&.on {
			color: var(--danger);
		}
	}

	.ratio {
		display: flex;
		flex: 1;
		height: 3px;
		overflow: hidden;
		background: var(--accent2);
		border-radius: 999px;
		& div {
			transition: width 0.3s;
		}
	}

	.stats {
		margin-left: 0;
		& > div {
			padding: 0.875rem 1rem;
		}
		/* two columns under md: an odd last tile takes the whole row */
		@media (max-width: 767.9px) {
			& > div:last-child:nth-child(odd) {
				grid-column: span 2;
			}
		}
		& dd {
			margin: 0;
			padding-top: 0.375rem;
			font-weight: 500;
			font-variant-numeric: tabular-nums;
		}
	}

	.badge-row {
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 0.875rem 1rem;
		& + .badge-row {
			border-top: 1px solid var(--accent2);
		}
	}

	.launcher {
		width: min(28rem, calc(100vw - 2rem));
		padding: 2rem;
	}

	.spinner {
		position: absolute;
		inset: -0.5rem;
		border: 2px solid var(--accent2);
		border-top-color: var(--primary);
		border-radius: 50%;
		animation: spin 0.9s linear infinite;
	}

	@keyframes spin {
		to {
			rotate: 360deg;
		}
	}
</style>
