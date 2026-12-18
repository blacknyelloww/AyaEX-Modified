<script lang="ts">
	import { onMount } from "svelte"
	import { enhance } from "$app/forms"
	import { page } from "$app/state"
	import Head from "$components/Head.svelte"
	import { Pow } from "$lib/powClient.svelte"
	import LoginShell from "../LoginShell.svelte"

	const { data, form } = $props()

	let busy = $state(false)
	let copied = $state(false)

	// the proof of work that keeps bots out, solved in the background while
	// the form is filled in
	const pow = new Pow("apply")
	let checking = $state(false)
	let powError = $state("")
	onMount(() => {
		if (data.open) pow.start()
		return () => pow.stop()
	})

	let statusLink = $derived(
		form?.code ? `${page.url.origin}/apply/status#${form.code}` : ""
	)

	async function copy() {
		try {
			await navigator.clipboard.writeText(statusLink)
			copied = true
		} catch {}
	}
</script>

<Head
	name={data.siteName}
	title="Apply to join"
	description="Apply to join {data.siteName}." />

<LoginShell mark="apply">
	{#if form?.code}
		<h1>Application sent</h1>
		<p class="pb-4">
			Save this link: it's the only way to check your application, and
			it gives you your invite if you're accepted.
		</p>
		<div class="link mono">{statusLink}</div>
		<div class="flex gap-2 pt-3">
			<button type="button" class="btn btn-tertiary btn-sm" onclick={copy}>
				<fa fa-copy></fa>
				{copied ? "Copied" : "Copy link"}
			</button>
			<a href={statusLink} class="btn btn-primary btn-sm">Check it now</a>
		</div>
	{:else if !data.open}
		<h1>Applications are closed</h1>
		<p class="pt-2">
			{data.siteName} isn't taking applications right now. If someone
			gives you an invite, you can
			<a href="/register">register</a>
			with it.
		</p>
	{:else}
		<h1>Apply to join</h1>
		<form
			method="post"
			class="pt-6"
			use:enhance={async ({ formData, cancel }) => {
				busy = true
				powError = ""
				checking = pow.status !== "ready" && pow.status !== "off"
				try {
					const proof = await pow.proof()
					if (proof) {
						formData.set("powToken", proof.token)
						formData.set("powNonce", proof.nonce)
					}
				} catch (e) {
					powError = (e as Error).message
					busy = checking = false
					cancel()
					return
				}
				checking = false
				return async ({ result, update }) => {
					await update({ reset: false })
					busy = false
					// each proof works once
					if (result.type !== "success") pow.start()
				}
			}}>
			<label class="block pb-5">
				<span class="block pb-2">Username you'd like</span>
				<input
					name="username"
					value={form?.username || ""}
					autocomplete="username"
					placeholder="3-21 characters"
					required
					minlength="3"
					maxlength="21" />
			</label>
			<label class="block pb-5">
				<span class="block pb-2">{data.question}</span>
				<textarea name="about" rows="5" required minlength="20" maxlength="1000">{form?.about || ""}</textarea>
			</label>
			<label class="block pb-5">
				<span class="block pb-2">How can staff reach you? <span class="grey-text">(optional)</span></span>
				<input
					name="contact"
					value={form?.contact || ""}
					maxlength="200"
					placeholder="e.g. your Discord username" />
			</label>
			{#if powError || form?.error}
				<p class="text-sm text-red-400 pb-3">{powError || form?.error}</p>
			{/if}
			<button class="btn btn-primary w-full" disabled={busy}>
				{#if checking}
					Making sure you're not a bot... {Math.floor(pow.progress * 100)}%
				{:else}
					{busy ? "Sending..." : "Send application"}
				{/if}
			</button>
			<p class="text-sm pt-4">
				<a href="/register">Have an invite?</a>
			</p>
		</form>
	{/if}
</LoginShell>

<style>
	.link {
		padding: 0.625rem 0.75rem;
		font-size: 0.8125rem;
		word-break: break-all;
		background: var(--darker);
		border: 1px solid var(--accent2);
		user-select: all;
	}
</style>
