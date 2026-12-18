<script lang="ts">
	// If an error happens in any +page or +layout file, this page will be rendered instead.

	import { page } from "$app/state"
	import Head from "$components/Head.svelte"
	import MarkHero from "$components/MarkHero.svelte"
	import OneScreen from "$components/OneScreen.svelte"

	const {
		data
	}: {
		data: import("./$types").LayoutData
	} = $props()

	const status = page.status
	// messages that only repeat the status, e.g. "Not Found"
	const generic = /^(not found|internal error|forbidden|unauthorized|bad request)$/i
	function title() {
		if (status === 401 || status === 403) return "You can't see this"
		if (status === 404) return "Page not found"
		if (status < 500) return "Something's not right"
		return "Something went wrong"
	}
</script>

<Head name={data.siteName} title="Error {status}" />

<OneScreen {data}>
	<main class="flex flex-1 flex-col">
		<MarkHero>
			<div class="max-w-160 pb-4">
				<a href="https://http.cat/images/{status}.jpg" target="_blank" rel="noreferrer" class="eyebrow">
					Error {status}
				</a>
				<h1>{title()}</h1>
				{#if page.error?.message && !generic.test(page.error.message)}
					<p class="grey-text pt-3 pb-0">{page.error.message}</p>
				{/if}
				<div class="flex flex-wrap gap-3 pt-6">
					<a href={data.user ? "/home" : "/"} class="btn btn-primary">Go to home</a>
					<button type="button" class="btn btn-tertiary" onclick={() => history.back()}>Go back</button>
				</div>
			</div>
		</MarkHero>
	</main>
</OneScreen>

<style>
	h1 {
		padding-top: 0.5rem;
		font-size: clamp(2.25rem, 6vw, 4rem);
	}
</style>
