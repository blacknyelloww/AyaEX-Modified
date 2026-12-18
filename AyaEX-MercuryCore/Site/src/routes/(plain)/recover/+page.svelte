<script lang="ts">
	import Form from "$components/forms/Form.svelte"
	import Input from "$components/forms/Input.svelte"
	import Head from "$components/Head.svelte"
	import { superForm } from "$lib/validate"
	import LoginShell from "../LoginShell.svelte"

	const { data } = $props()

	let formData = $derived(superForm(data.form))
	export const snapshot = formData

</script>

<Head
	name={data.siteName}
	title="Account recovery"
	description="Recover your {data.siteName} account." />


<LoginShell mark="recover">
	<h1>Recover your account</h1>
	<p>
		Don't yet have an account?
		<a href="/register">Register</a>
	</p>

	<Form {formData} class="pt-6" submit="Send recovery email">
		<Input
			{formData}
			column
			autocomplete="email"
			name="email"
			label="Email address"
			placeholder="{data.siteName}@{data.domain}" />
	</Form>
</LoginShell>
