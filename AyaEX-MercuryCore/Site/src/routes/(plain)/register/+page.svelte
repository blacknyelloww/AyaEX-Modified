<script lang="ts">
	import { onMount } from "svelte"
	import { goto } from "$app/navigation"
	import { page } from "$app/state"
	import Head from "$components/Head.svelte"
	import { authApi } from "$lib/authClient"
	import {
		passwordError,
		passwordMaxLength,
		passwordMinLength,
	} from "$lib/password"
	import { Pow } from "$lib/powClient.svelte"
	import LoginShell from "../LoginShell.svelte"

	const { data } = $props()

	type Errors = {
		username?: string
		email?: string
		regkey?: string
		password?: string
		confirmation?: string
	}
	type DetailField = "username" | "email" | "regkey"

	// the proof of work that keeps bots out, solved in the background while
	// registration details and a password are entered
	const pow = new Pow("register")
	let checking = $state(false)

	// the forms below need JavaScript, so wait for it before allowing submits
	let ready = $state(false)
	onMount(() => {
		ready = true
		if (!data.users || data.mode !== "closed") pow.start()
		return () => pow.stop()
	})

	// an invite link (or an accepted application) fills these in
	const params = page.url.searchParams
	let details = $state({
		username: params.get("username") || "",
		email: "",
		regkey: params.get("invite") || ""
	})
	let errors: Errors = $state({})
	let step: "details" | "password" = $state("details")
	let password = $state("")
	let confirmation = $state("")
	let busy = $state(false)
	let error = $state("")

	async function check(e: SubmitEvent) {
		e.preventDefault()
		busy = true
		error = ""
		try {
			const result = await authApi<{ errors?: Errors }>(
				"checkRegistration",
				details
			)
			errors = result.errors || {}
			if (!result.errors) {
				password = ""
				confirmation = ""
				step = "password"
			}
		} catch (e) {
			error = (e as Error).message
		}
		busy = false
	}

	/** Sends the registration with its password and proof of work, and a new
	 * proof once if the site refused that one (it expired, or the site restarted) */
	async function send(
		password: string,
		retry = true
	): Promise<{ errors?: Errors }> {
		checking = pow.status !== "ready" && pow.status !== "off"
		const proof = await pow.proof().finally(() => (checking = false))
		try {
			return await authApi<{ errors?: Errors }>("register", {
				...details,
				password,
				powToken: proof?.token,
				powNonce: proof?.nonce
			})
		} catch (e) {
			if (!retry || (e as { status?: number }).status !== 428) throw e
			pow.start()
			return await send(password, false)
		}
	}

	async function create(e: SubmitEvent) {
		e.preventDefault()
		const passwordIssue = passwordError(password)
		const confirmationIssue =
			password === confirmation ? undefined : "Passwords do not match"
		errors = {
			...errors,
			password: passwordIssue,
			confirmation: confirmationIssue
		}
		if (passwordIssue || confirmationIssue) return

		busy = true
		error = ""
		try {
			const result = await send(password)
			if (result.errors) {
				// e.g. someone took the username meanwhile
				errors = result.errors
				if (errors.username || errors.email || errors.regkey) {
					step = "details"
					pow.start() // each proof works once
				}
			} else await goto("/home", { invalidateAll: true })
		} catch (e) {
			error = (e as Error).message
			pow.start()
		}
		busy = false
	}
</script>

<Head
	name={data.siteName}
	title="Register"
	description="Create a {data.siteName} account." />

{#snippet field(
	name: DetailField,
	label: string,
	placeholder: string,
	autocomplete: import("svelte/elements").FullAutoFill = "off",
	required = true
)}
	<label class="block pb-5">
		<span class="block pb-2">{label}</span>
		<input
			bind:value={details[name]}
			{placeholder}
			{autocomplete}
			class={{ "is-invalid": errors[name] }}
			{required} />
		{#if errors[name]}
			<small class="block text-red-400 pt-1">{errors[name]}</small>
		{/if}
	</label>
{/snippet}

<LoginShell mark="register">
	{#if step === "details"}
		{#if data.users}
			<h1>Register</h1>
		{:else}
			<h1>First account</h1>
			<p>It becomes the administrator.</p>
		{/if}

		{#if data.users && data.mode === "closed"}
			<p class="grey-text pt-3">Registration is closed.</p>
		{:else}
		<form class="pt-6" onsubmit={check}>
			{@render field("username", "Username", "3-21 characters", "username")}
			{#if data.users && data.emailsEnabled}
				{@render field("email", "Email address", `${data.siteName}@${data.domain}`, "email")}
			{/if}
			{#if data.users && data.mode === "invite"}
				{@render field("regkey", "Invite code", `${data.prefix}1nv1t3c0d3`)}
			{/if}
			{#if error}
				<p class="text-sm text-red-400 pb-3">{error}</p>
			{/if}
			<button class="btn btn-primary w-full" disabled={!ready || busy}>
				{busy ? "Checking..." : "Continue"}
			</button>
			{#if data.users && data.mode === "invite" && data.applications}
				<p class="text-sm pt-4">
					<a href="/apply">No invite?</a>
				</p>
			{/if}
		</form>
		{/if}
	{:else}
		<h1>Create a password</h1>
		<p class="grey-text pt-2">
			Use this password with your username to sign in. An administrator can
			reset it if you forget it.
		</p>
		<form class="pt-6" onsubmit={create}>
			<label class="block pb-5">
				<span class="block pb-2">Password</span>
				<input
					bind:value={password}
					type="password"
					autocomplete="new-password"
					minlength={passwordMinLength}
					maxlength={passwordMaxLength}
					required />
				{#if errors.password}
					<small class="block text-red-400 pt-1">{errors.password}</small>
				{/if}
			</label>
			<label class="block pb-5">
				<span class="block pb-2">Confirm password</span>
				<input
					bind:value={confirmation}
					type="password"
					autocomplete="new-password"
					minlength={passwordMinLength}
					maxlength={passwordMaxLength}
					required />
				{#if errors.confirmation}
					<small class="block text-red-400 pt-1">
						{errors.confirmation}
					</small>
				{/if}
			</label>
			{#if error}
				<p class="text-sm text-red-400 pb-3">{error}</p>
			{/if}
			<button class="btn btn-primary w-full" disabled={!ready || busy}>
				{busy ? "Creating account..." : "Create account"}
			</button>
		</form>
		{#if checking}
			<p class="text-sm grey-text pt-3">
				Making sure you're not a bot... {Math.floor(pow.progress * 100)}%
			</p>
		{/if}
		<button
			type="button"
			class="change"
			disabled={busy}
			onclick={() => {
				step = "details"
				password = ""
				confirmation = ""
				errors = {}
			}}>
			Change details
		</button>
	{/if}
</LoginShell>

<style>
	/* looks like the links under the other forms */
	.change {
		margin-top: 1rem;
		padding: 0;
		font: inherit;
		font-size: 0.875rem;
		color: var(--primary-text);
		background: none;
		border: 0;
		cursor: pointer;
		&:disabled {
			opacity: 0.5;
			cursor: not-allowed;
		}
	}
</style>
