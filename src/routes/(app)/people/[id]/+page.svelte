<script lang="ts">
	import { enhance } from '$app/forms';
	import { messages } from '#lib/i18n.ts';
	import { NAME_MAX } from '#lib/names.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const t = $derived(messages[data.locale]);
	const managers = $derived(new Set(form?.managers ?? data.managers));
</script>

<div class="page">
	<form class="card" method="POST" use:enhance>
		<h1>{data.person?.name ?? t.personNewTitle}</h1>
		<p class="muted">{t.personIntro}</p>
		<label>
			{t.nameLabel}
			<!-- svelte-ignore a11y_autofocus -->
			<input
				name="name"
				value={form?.name ?? data.person?.name ?? ''}
				maxlength={NAME_MAX}
				required
				autofocus={!data.person}
				autocomplete="off"
			/>
		</label>
		{#if form?.problem}
			<p class="error">{form.problem === 'taken' ? t.nameTaken : t.nameInvalid(NAME_MAX)}</p>
		{/if}
		<fieldset>
			<legend>{t.managersLabel}</legend>
			{#each data.logins as login (login.mapId)}
				<label class="check">
					<input
						type="checkbox"
						name="manager"
						value={login.mapId}
						checked={managers.has(login.mapId)}
					/>
					{login.name}
				</label>
			{:else}
				<p class="muted">{t.noLogins}</p>
			{/each}
			{#if data.logins.length > 0}
				<p class="muted hint">{t.managersHint}</p>
			{/if}
		</fieldset>
		<div class="actions">
			<button>{t.nameSave}</button>
			<a class="button secondary" href={data.person ? `/maps/${data.person.mapId}` : '/'}>
				{t.nameCancel}
			</a>
		</div>
	</form>
</div>

<style>
	.page {
		height: 100%;
		overflow: auto;
		padding: 2rem var(--gutter);
	}
	form {
		max-width: 32rem;
		margin: 0 auto;
	}
	h1 {
		overflow-wrap: anywhere;
	}
	label {
		display: grid;
		gap: 0.3rem;
		margin-top: 1rem;
	}
	fieldset {
		margin: 1.25rem 0 0;
		padding: 0;
		border: none;
	}
	legend {
		padding: 0;
		margin-bottom: 0.4rem;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-top: 0.3rem;
	}
	fieldset p {
		margin: 0.3rem 0 0;
		font-size: 0.9rem;
	}
	.hint {
		font-size: 0.85rem;
	}
	.error {
		margin: 0.75rem 0 0;
	}
	.actions {
		display: flex;
		gap: 0.5rem;
		margin-top: 1.25rem;
	}
</style>
