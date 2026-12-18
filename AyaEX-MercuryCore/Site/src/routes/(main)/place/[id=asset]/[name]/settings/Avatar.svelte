<script lang="ts">
	import Form from "$components/forms/Form.svelte"
	import Select from "$components/forms/Select.svelte"
	import { placeRigTypes } from "$lib/rigTypes"
	import { superForm } from "$lib/validate"

	const { data }: { data: import("./$types").PageData } = $props()

	let formData = $derived(superForm(data.avatarForm))
</script>

<Form
	{formData}
	submit=" <fa fa-save></fa> Save changes"
	action="?/avatar&tab=Avatar">
	<Select
		{formData}
		name="rigType"
		label="Avatar type"
		options={placeRigTypes}
		selected={data.rigType}
		help="Both uses each player's own choice. Applies to players who join after saving." />
</Form>
