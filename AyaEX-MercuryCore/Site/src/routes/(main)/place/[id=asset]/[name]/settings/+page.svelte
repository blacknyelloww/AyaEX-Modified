<script lang="ts">
	import Breadcrumbs from "$components/Breadcrumbs.svelte"
	import Head from "$components/Head.svelte"
	import SidebarShell from "$components/SidebarShell.svelte"
	import Tab from "$components/Tab.svelte"
	import TabData from "$components/TabData"
	import AvatarForm from "./Avatar.svelte"
	import DataForm from "./Data.svelte"
	import NetworkForm from "./Network.svelte"
	import PrivacyForm from "./Privacy.svelte"
	import PrivatelinkForm from "./Privatelink.svelte"
	import Store from "./Store.svelte"
	import ViewForm from "./View.svelte"

	const { data } = $props()

	let tabData = $state(
		TabData(
			data.url,
			["View", "Network", "Avatar", "Privacy", "Data", "Store"],
			["fa-eye", "fa-network-wired", "fa-user", "fa-eye-low-vision", "fa-database", "fa-coins"]
		)
	)
</script>

<Head name={data.siteName} title="{data.name} Settings" />

<!--
	Pretty chuffed with this way of organising forms, makes it way easier to have multiple forms on a page without them messing each other up.
 -->
<div class="ctnr">
	<div class="page-head">
		<div>
			<Breadcrumbs
				path={[
					["Games", "/games"],
					[data.name, `/place/${data.id}/${data.slug}`]
				]}
				final="Settings" />
			<h1>Configure {data.name}</h1>
		</div>
		<a href="/place/{data.id}/{data.slug}" class="btn btn-tertiary">
			<fa fa-arrow-left></fa>
			Back to place
		</a>
	</div>
</div>

<SidebarShell bind:tabData>
	<div class="max-w-200">
		<Tab bind:tabData>
			<section class="panel">
				<div class="panel-head">Server view</div>
				<div class="p-5">
					<ViewForm {data} />
				</div>
			</section>
		</Tab>

		<Tab bind:tabData>
			<section class="panel">
				<div class="panel-head">Network</div>
				<div class="p-5">
					<NetworkForm {data} />
				</div>
			</section>
		</Tab>

		<Tab bind:tabData>
			<section class="panel">
				<div class="panel-head">Avatar</div>
				<div class="p-5">
					{#key data.rigType}
						<AvatarForm {data} />
					{/key}
				</div>
			</section>
		</Tab>

		<Tab bind:tabData>
			<section class="panel">
				<div class="panel-head">Privacy</div>
				<div class="p-5">
					<p class="grey-text text-sm">
						Enable private server to make your game only accessible to
						those with the link.
					</p>
					<PrivatelinkForm {data} />
					{#key data.privateTicket}
						<PrivacyForm {data} />
					{/key}
				</div>
			</section>
		</Tab>

		<Tab bind:tabData>
			<section class="panel">
				<div class="panel-head">Data</div>
				<div class="p-5">
					<p class="grey-text text-sm">
						Configure place data saved to {data.siteName}.
					</p>
					<DataForm {data} />
				</div>
			</section>
		</Tab>

		<Tab bind:tabData>
			<section class="panel">
				<div class="panel-head">Store</div>
				<div class="p-5">
					<Store {data} />
				</div>
			</section>
		</Tab>
	</div>
</SidebarShell>
