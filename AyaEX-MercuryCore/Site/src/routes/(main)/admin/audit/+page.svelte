<script lang="ts">
	import { page } from "$app/state"
	import Breadcrumbs from "$components/Breadcrumbs.svelte"
	import Head from "$components/Head.svelte"
	import Pagination from "$components/Pagination.svelte"
	import User from "$components/User.svelte"

	const { data } = $props()

	const badges: { [_: string]: string } = {
		Account: "",
		Administration: "badge-primary",
		Economy: "badge-success",
		Moderation: "badge-danger"
	}

	const day = (d: Date) =>
		d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })
	const time = (d: Date) => d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })

	const filtered = $derived(!!(data.filters.kind || data.filters.staff || data.filters.q))
</script>

<Head name={data.siteName} title="Audit logs - Admin" />

<div class="ctnr">
	<div class="page-head">
		<div>
			<Breadcrumbs path={[["Admin", "/admin"]]} final="Audit logs" />
			<h1>Audit logs</h1>
		</div>
	</div>

	<form method="get" class="filters">
		<label>
			<span>Kind</span>
			<select name="kind" value={data.filters.kind}>
				<option value="">All</option>
				{#each data.kinds as kind}
					<option value={kind}>{kind}</option>
				{/each}
			</select>
		</label>
		<label>
			<span>Staff</span>
			<select name="staff" value={data.filters.staff}>
				<option value="">Anyone</option>
				{#each data.staff as username}
					<option value={username}>{username}</option>
				{/each}
			</select>
		</label>
		<label class="grow">
			<span>Contains</span>
			<input type="search" name="q" value={data.filters.q} placeholder="Words in the entry" />
		</label>
		<div class="flex gap-2">
			<button class="btn btn-secondary">Filter</button>
			{#if filtered}
				<a href="/admin/audit" class="btn btn-tertiary">Clear</a>
			{/if}
		</div>
	</form>

	{#if data.logs.length}
		<section class="panel overflow-x-auto">
			<table class="w-full">
				<thead>
					<tr>
						<th scope="col">Time</th>
						<th scope="col">Kind</th>
						<th scope="col">Staff</th>
						<th scope="col">What happened</th>
					</tr>
				</thead>
				<tbody>
					{#each data.logs as log, i}
						{#if i === 0 || day(log.created) !== day(data.logs[i - 1].created)}
							<tr class="day">
								<th colspan="4" scope="colgroup">{day(log.created)}</th>
							</tr>
						{/if}
						<tr>
							<td class="when tnum" title={log.created.toLocaleString()}>{time(log.created)}</td>
							<td><span class={["badge", badges[log.action]]}>{log.action}</span></td>
							<td>
								{#if log.user?.username}
									<User user={log.user} full thin />
								{:else}
									<span class="grey-text">Deleted account</span>
								{/if}
							</td>
							<td class="note">{log.note}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</section>
		{#key page.url}
			<Pagination totalPages={data.pages} />
		{/key}
	{:else}
		<div class="empty">
			<b>{filtered ? "Nothing matches these filters" : "Nothing logged yet"}</b>
		</div>
	{/if}
</div>

<style>
	.filters {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 0.75rem;
		margin-bottom: 1.5rem;
		& label {
			display: flex;
			flex-direction: column;
			gap: 0.375rem;
			min-width: 10rem;
			& span {
				font-size: 0.8125rem;
				color: var(--grey-text);
			}
		}
		& .grow {
			flex: 1;
			min-width: 14rem;
		}
	}

	table {
		& td,
		& th {
			padding: 0.625rem 1rem;
			vertical-align: top;
		}
	}
	.day th {
		padding-top: 1rem;
		font-size: 0.8125rem;
		font-weight: 600;
		color: var(--light-text);
		text-align: left;
		background: var(--darker);
	}
	.when {
		width: 5rem;
		white-space: nowrap;
		color: var(--grey-text);
	}
	.note {
		width: 100%;
		overflow-wrap: anywhere;
	}

	/* phones: each entry is time, kind and staff on one line, then the text */
	@media (max-width: 639.9px) {
		thead {
			display: none;
		}
		table,
		tbody,
		.day,
		.day th {
			display: block;
		}
		tbody tr:not(.day) {
			display: grid;
			grid-template-columns: auto auto minmax(0, 1fr);
			align-items: center;
			gap: 0.375rem 0.75rem;
			padding: 0.75rem 1rem;
			& td {
				padding: 0;
			}
		}
		.when {
			width: auto;
		}
		.note {
			grid-column: 1 / -1;
		}
	}
</style>
