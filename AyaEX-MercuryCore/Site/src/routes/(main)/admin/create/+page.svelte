<script lang="ts">
	import Form from "$components/forms/Form.svelte"
	import Input from "$components/forms/Input.svelte"
	import Select from "$components/forms/Select.svelte"
	import Textarea from "$components/forms/Textarea.svelte"
	import Breadcrumbs from "$components/Breadcrumbs.svelte"
	import Head from "$components/Head.svelte"
	import SidebarShell from "$components/SidebarShell.svelte"
	import Tab from "$components/Tab.svelte"
	import TabData from "$components/TabData"
	import types from "$lib/assetTypes"
	import { superForm } from "$lib/validate"

	const { data } = $props()

	let formDataManual = $derived(superForm(data.form))

	let tabData = $state(
		TabData(data.url, ["Asset creation"], ["fa-file-circle-plus"])
	)
</script>

<Head name={data.siteName} title="Asset creation - Admin" />

<div class="ctnr">
	<div class="page-head">
		<div>
			<Breadcrumbs path={[["Admin", "/admin"]]} final="Asset creation" />
			<h1>Asset creation</h1>
			<p class="pt-2">
				Upload a supported file or import a Roblox hat link. Only list items you
				created or have permission to redistribute.
			</p>
		</div>
	</div>
</div>

<SidebarShell bind:tabData>
	<Tab bind:tabData>
		<Form
			formData={formDataManual}
			nopad
			enctype="multipart/form-data"
			submit="Create">
			<Select
				formData={formDataManual}
				options={Object.values(types)}
				name="type"
				label="Asset type" />
			<Input
				formData={formDataManual}
				name="robloxAsset"
				label="Roblox hat link or asset ID"
				maxlength="2048"
				placeholder="https://www.roblox.com/catalog/123456789/hat"
				help="Optional. Hat assets only; use a Roblox catalog, library, creator-store link, or asset ID. The name is filled from Roblox if left blank." />
			<Input
				formData={formDataManual}
				type="checkbox"
				name="redistributionConfirmed"
				label="I have permission to redistribute this Roblox hat"
				help="Required when importing a link." />
			<Input
				formData={formDataManual}
				name="name"
				label="Asset name"
				help="Leave blank when importing a hat to use its Roblox name."
				placeholder="Make sure to make it accurate" />
			<Textarea
				formData={formDataManual}
				name="description"
				label="Asset description"
				placeholder="Up to 1000 characters" />
			<Input
				formData={formDataManual}
				name="price"
				label="Asset price"
				type="number" />
			<Input
				formData={formDataManual}
				type="file"
				name="asset"
				label="Asset"
				help="Upload instead of importing a link. Max size: 20MB. Supported files: .png, .jpg, .bmp, .rbxm, .xml." />
		</Form>
	</Tab>
</SidebarShell>
