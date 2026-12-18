<script lang="ts">
	import { enhance } from "$app/forms"
	import { page } from "$app/state"
	import Breadcrumbs from "$components/Breadcrumbs.svelte"
	import GroupIcon from "$components/GroupIcon.svelte"
	import Head from "$components/Head.svelte"
	import User from "$components/User.svelte"

	const { data, form } = $props()

	let inviteName = $state("")
	// keeps what was typed after saving, rather than resetting the field
	const keep = () => async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) =>
		update({ reset: false })

	// a picture that's too big is stopped here: past the upload limit the
	// server could only answer with an error page
	let iconTooBig = $state(false)
	const checkIcon: import("@sveltejs/kit").SubmitFunction = ({ formData, cancel }) => {
		const icon = formData.get("icon")
		iconTooBig = icon instanceof File && icon.size > data.iconMaxMB * 1e6
		if (iconTooBig) cancel()
	}
</script>

{#snippet note(area: string)}
	{#if area === "icon" && iconTooBig}
		<p class="text-sm pt-2 failed" role="status">Icons must be {data.iconMaxMB}MB or less</p>
	{:else if form?.area === area}
		<p class={["text-sm pt-2", page.status >= 400 ? "failed" : "grey-text"]} role="status">
			{form.msg}
		</p>
	{/if}
{/snippet}

<Head name={data.siteName} title="{data.name} settings" />

<div class="ctnr max-w-200">
	<div class="page-head">
		<div class="min-w-0">
			<Breadcrumbs
				path={[
					["Groups", "/groups"],
					[data.name, `/groups/${data.id}`]
				]}
				final="Settings" />
			<h1>Group settings</h1>
		</div>
		<a href="/groups/{data.id}" class="btn btn-tertiary">
			<fa fa-arrow-left></fa>
			Back to group
		</a>
	</div>

	<div class="flex flex-col gap-6">
		<section class="panel">
			<div class="panel-head">Name and icon</div>
			<div class="p-5 flex flex-col gap-6">
				<form use:enhance={keep} method="post" action="?/rename">
					<label for="name">Name</label>
					<div class="input-group max-w-120 mt-2">
						<input
							id="name"
							name="name"
							value={data.name}
							required
							minlength={data.groupNameLength.min}
							maxlength={data.groupNameLength.max} />
						<button class="btn btn-primary">Rename</button>
					</div>
					{@render note("name")}
				</form>

				<div>
					<span class="label">Icon</span>
					<div class="flex <sm:flex-col gap-5 sm:items-center pt-2">
						<div class="icon-preview">
							<GroupIcon group={data} lazy={false} />
						</div>
						<div class="flex flex-col gap-3 min-w-0">
							<form
								use:enhance={checkIcon}
								method="post"
								action="?/icon"
								enctype="multipart/form-data"
								class="flex flex-wrap items-center gap-3">
								<input
									type="file"
									name="icon"
									accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
									required
									aria-label="Icon picture" />
								<button class="btn btn-sm btn-primary">Upload</button>
							</form>
							<div class="flex flex-wrap items-center gap-3">
								<span class="grey-text text-sm">
									Square, up to {data.iconMaxMB}MB. Other shapes are cropped from the middle.
								</span>
								{#if data.icon}
									<form use:enhance method="post" action="?/removeIcon">
										<button class="btn btn-sm btn-red-tertiary">Remove icon</button>
									</form>
								{/if}
							</div>
						</div>
					</div>
					{@render note("icon")}
				</div>
			</div>
		</section>

		<section class="panel">
			<div class="panel-head">Who can join</div>
			<form use:enhance={keep} method="post" action="?/joining" class="p-5 flex flex-col gap-3">
				{#each Object.entries(data.joinModes) as [mode, label]}
					<label class="flex gap-3 items-center font-400 cursor-pointer">
						<input type="radio" name="joinMode" value={mode} checked={data.joinMode === mode} />
						{label}
					</label>
				{/each}
				<button class="btn btn-sm btn-primary self-start mt-1">Save</button>
				{@render note("joining")}
			</form>
		</section>

		<section class="panel">
			<div class="panel-head">Invites</div>
			<div class="p-5 flex flex-col gap-4">
				<form
					use:enhance={() =>
						async ({ update, result }) => {
							await update({ reset: false })
							if (result.type === "success") inviteName = ""
						}}
					method="post"
					action="?/invite">
					<div class="input-group max-w-120">
						<input
							name="username"
							bind:value={inviteName}
							placeholder="Username"
							required
							aria-label="Username to invite" />
						<button class="btn btn-primary">Invite</button>
					</div>
					{@render note("invites")}
				</form>
				{#if data.invites.length}
					<table class="w-full">
						<thead>
							<tr><th>Invited</th><th>By</th><th>When</th><th></th></tr>
						</thead>
						<tbody>
							{#each data.invites as invite (invite.username)}
								<tr>
									<td><User user={invite} full thin bg="accent" size="1.6rem" /></td>
									<td>{invite.inviter}</td>
									<td class="tnum grey-text text-xs">{new Date(invite.created).toLocaleString()}</td>
									<td class="text-right">
										<form use:enhance method="post" action="?/revoke">
											<input type="hidden" name="username" value={invite.username} />
											<button class="btn btn-sm btn-red-tertiary">Cancel invite</button>
										</form>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				{:else}
					<span class="grey-text text-sm">No pending invites</span>
				{/if}
			</div>
		</section>

		<section class="panel">
			<div class="panel-head">
				Members
				<span class="dim-text">{data.memberCount.toLocaleString()}</span>
			</div>
			<div class="px-5 pb-3">
				{@render note("members")}
				<table class="w-full">
					<tbody>
						{#each data.members as member (member.username)}
							<tr>
								<td><User user={member} full thin bg="accent" size="1.6rem" /></td>
								<td class="text-right">
									{#if member.username === data.owner.username}
										<span class="badge">Owner</span>
									{:else}
										<form use:enhance method="post" action="?/kick">
											<input type="hidden" name="username" value={member.username} />
											<button class="btn btn-sm btn-red-tertiary">Remove</button>
										</form>
									{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>

		<section class="panel">
			<div class="panel-head">In game</div>
			<div class="p-5 flex flex-wrap items-center gap-x-4 gap-y-2">
				<span class="label">Group ID</span>
				<code class="select-all">{data.engineGroupId}</code>
				<span class="grey-text text-sm">Scripts use it with IsInGroup and GetRankInGroup.</span>
			</div>
		</section>
	</div>
</div>

<style>
	.icon-preview {
		width: 6rem;
		height: 6rem;
		flex-shrink: 0;
		overflow: hidden;
		background: var(--darker);
		border: 1px solid var(--accent2);
		border-radius: var(--rounding-lg);
	}

	.label {
		font-size: 0.9375rem;
		font-weight: 500;
	}

	.failed {
		color: var(--danger);
	}

	td {
		vertical-align: middle;
	}
</style>
