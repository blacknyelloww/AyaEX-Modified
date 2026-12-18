<script lang="ts">
	import Head from "$components/Head.svelte"
	import MarkHero from "$components/MarkHero.svelte"
	import OneScreen from "$components/OneScreen.svelte"

	const { data } = $props()

	let headline = $derived(`${data.siteName}: Revival Edition™`)
</script>

<Head
	name={data.siteName}
	title={headline}
	exact
	description="{data.siteName}: {data.longTagline || headline}" />

<!-- only the mark and the title (Log in and Register are in the navbar) -->
<OneScreen {data}>
	<MarkHero>
		<h1 class="headline">
			{data.siteName}:<br />
			Revival Edition<span class="tm">™</span>
		</h1>
	</MarkHero>
</OneScreen>

<style>
	.headline {
		font-size: clamp(2.75rem, 7vw, 5rem);
		font-weight: 600;
		line-height: 1.04;
		letter-spacing: -0.035em;
	}

	.tm {
		margin-left: 0.04em;
		font-size: 0.4em;
		vertical-align: 1.15em;
		letter-spacing: 0;
	}
</style>
