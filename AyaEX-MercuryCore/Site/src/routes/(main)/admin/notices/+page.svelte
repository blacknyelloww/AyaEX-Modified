<script lang="ts">
	import { enhance } from "$app/forms"
	import { page } from "$app/state"
	import Breadcrumbs from "$components/Breadcrumbs.svelte"
	import Form from "$components/forms/Form.svelte"
	import Input from "$components/forms/Input.svelte"
	import Textarea from "$components/forms/Textarea.svelte"
	import Head from "$components/Head.svelte"
	import SidebarShell from "$components/SidebarShell.svelte"
	import Tab from "$components/Tab.svelte"
	import TabData from "$components/TabData"
	import User from "$components/User.svelte"
	import { excerpt } from "$lib/markdown"
	import { superForm } from "$lib/validate"

	const { data } = $props()

	let tabData = $state(
		TabData(data.url, ["Create notice", "Notices"], ["fa-plus", "fa-list"])
	)

	let formData = $derived(superForm(data.form))
	export const snapshot = formData
	const { message } = formData

	const date = (d: Date) =>
		d.toLocaleDateString("en-US", {
			month: "short",
			day: "numeric",
			year: "numeric",
			timeZone: "UTC"
		})
</script>

<Head name={data.siteName} title="Notices - Admin" />

<div class="ctnr">
	<div class="page-head">
		<div>
			<Breadcrumbs path={[["Admin", "/admin"]]} final="Notices" />
			<h1>Notices</h1>
		</div>
	</div>
</div>

<SidebarShell bind:tabData>
	<Tab bind:tabData>
		<p class="grey-text text-sm pb-4">
			Shown to logged-out visitors in "Latest news" beside the sign-in forms,
			newest first.
		</p>
		<Form {formData} submit="<fa fa-plus></fa> Create" action="?/create">
			<Input
				{formData}
				name="title"
				label="Title"
				placeholder="Up to 80 characters" />
			<Textarea
				{formData}
				name="body"
				label="Text (Markdown, optional)"
				rows={5}
				placeholder="Up to 600 characters" />
		</Form>
	</Tab>

	<Tab bind:tabData>
		{#if data.notices.length > 0}
			<table class="w-full light-text">
				<thead>
					<tr>
						<th scope="col">Options</th>
						<th scope="col">Shown</th>
						<th scope="col">Notice</th>
						<th scope="col">Date</th>
						<th scope="col">Creator</th>
					</tr>
				</thead>
				<tbody>
					{#each data.notices as notice (notice.id)}
						<tr>
							<td>
								<form
									use:enhance
									method="post"
									action="?/{notice.active ? 'hide' : 'show'}&id={notice.id}">
									<button
										class="btn py-0 no-underline {notice.active
											? 'text-yellow-500'
											: 'text-emerald-500'}">
										<fa class={notice.active ? "fa-eye-slash" : "fa-eye"}></fa>
										{notice.active ? "Hide" : "Show"}
									</button>
								</form>
								<form
									use:enhance
									method="post"
									action="?/delete&id={notice.id}">
									<button class="btn py-0 no-underline text-red-500">
										<fa fa-trash class="pr-1"></fa>
										Delete
									</button>
								</form>
							</td>
							<td>{notice.active ? "Yes" : "No"}</td>
							<td class="notice">
								<b>{notice.title}</b>
								{#if notice.body}
									<span class="grey-text">{excerpt(notice.body, 120)}</span>
								{/if}
							</td>
							<td class="whitespace-nowrap">{date(notice.created)}</td>
							<td>
								<User user={notice.creator} full thin bg="accent" />
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		{:else}
			<div class="empty">
				<b>No notices yet</b>
			</div>
		{/if}
		<p
			class={{
				"text-emerald-600": page.status === 200,
				"text-red-500": page.status >= 400
			}}>
			{$message || ""}
		</p>
	</Tab>
</SidebarShell>

<style>
	td {
		padding-block: 0.75rem;
		vertical-align: top;
	}

	.notice {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		max-width: 28rem;
	}
</style>
