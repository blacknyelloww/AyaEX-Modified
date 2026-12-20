<script lang="ts">
	import Breadcrumbs from "$components/Breadcrumbs.svelte"
	import Head from "$components/Head.svelte"

	const { data } = $props()
</script>

<Head name={data.siteName} title="Sign-in - Admin" />

<div class="ctnr">
	<div class="page-head">
		<div>
			<Breadcrumbs path={[["Admin", "/admin"]]} final="Sign-in" />
			<h1>Sign-in</h1>
		</div>
	</div>

	<section class="panel max-w-150">
		<div class="panel-head"><span>Password sign-in</span></div>
		<p class="grey-text text-sm p-4">
			Users sign in with a username and password. To set or reset an
			account's password, use the Accounts page. Existing recovery-phrase
			accounts can still sign in with their phrase.
		</p>
		<div class="p-4 line-t">
			<a class="btn btn-primary" href="/admin/accounts">Manage accounts</a>
		</div>
	</section>
</div>
