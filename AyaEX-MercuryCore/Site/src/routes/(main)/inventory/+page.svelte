<script lang="ts">
	import { page } from "$app/state"
	import Asset from "$components/Asset.svelte"
	import Head from "$components/Head.svelte"
	import Pagination from "$components/Pagination.svelte"
	import SidebarShell from "$components/SidebarShell.svelte"
	import TabData from "$components/TabData"
	import tabInUrl from "$lib/tabInUrl.svelte"

	const { data } = $props()

	// the server loads one page of the tab in the URL (tabs.ts)
	let tabData = $state(TabData(data.url, data.tabs))
	tabInUrl(tabData)

	let assets = $derived(data.assets)
</script>

<Head name={data.siteName} title="Inventory" />

<div class="ctnr">
	<div class="page-head">
		<div>
			<div class="eyebrow">You</div>
			<h1>Inventory</h1>
		</div>
		<a href="/catalog" class="btn btn-tertiary">
			<fa fa-book-open-cover></fa>
			Shop the catalog
		</a>
	</div>
</div>

<SidebarShell bind:tabData>
	{#if assets.length > 0}
		<div
			class="tiles grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
			{#each assets as asset, num (asset.id)}
				<Asset
					{asset}
					{num}
					total={assets.length}
					symbol={data.currencySymbol} />
			{/each}
		</div>
		{#key page.url}
			<Pagination totalPages={data.pages} />
		{/key}
	{:else}
		<div class="empty">
			<b>You don't have any {tabData.currentTab} yet</b>
		</div>
	{/if}
</SidebarShell>
