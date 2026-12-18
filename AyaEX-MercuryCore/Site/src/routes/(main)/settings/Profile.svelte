<script lang="ts">
	import Form from "$components/forms/Form.svelte"
	import Select from "$components/forms/Select.svelte"
	import Textarea from "$components/forms/Textarea.svelte"
	import { superForm } from "$lib/validate"

	const { data }: { data: import("./$types").PageData } = $props()

	let { user } = $derived(data)
	let formData = $derived(superForm(data.profileForm))
	let { form } = $derived(formData)

	$effect(() => {
		if (user.description) $form.description = user.description.text || ""
	})
</script>

<Form {formData} action="?/profile" submit="<fa fa-save></fa> Save changes">
	<Select
		{formData}
		options={Object.values(data.themes)}
		selected={data.themes[user.theme.toString()]}
		name="theme"
		label="Theme" />

	<Textarea
		{formData}
		name="description"
		label="Description"
		placeholder="Maximum 1000 characters"
		help="Shown on your profile. Don't put personal information here."
		rows={3} />
</Form>
