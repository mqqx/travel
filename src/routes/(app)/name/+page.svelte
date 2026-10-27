<script lang="ts">
	import { enhance } from '$app/forms';
	import StyleChoice from '#lib/components/StyleChoice.svelte';
	import { messages } from '#lib/i18n.ts';
	import { NAME_MAX } from '#lib/names.ts';
	import { isMapStyle } from '#lib/styles.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const t = $derived(messages[data.locale]);

	// svelte-ignore state_referenced_locally
	let style = $state(isMapStyle(form?.style) ? form.style : data.mapStyle);
</script>

<div class="page">
	<form class="card" method="POST" use:enhance>
		<h1>{t.nameTitle}</h1>
		<p class="muted">{t.nameIntro}</p>
		<label>
			{t.nameLabel}
			<!-- svelte-ignore a11y_autofocus -->
			<input
				name="name"
				value={form?.name ?? data.name ?? ''}
				maxlength={NAME_MAX}
				required
				autofocus
				autocomplete="nickname"
			/>
		</label>
		{#if form?.problem}
			<p class="error">{form.problem === 'taken' ? t.nameTaken : t.nameInvalid(NAME_MAX)}</p>
		{/if}
		<div class="style">
			<StyleChoice bind:value={style} locale={data.locale} name="style" />
			<p class="muted">{t.mapStyleHint}</p>
		</div>
		<div class="actions">
			<button>{t.nameSave}</button>
			{#if data.name}
				<a class="button secondary" href="/">{t.nameCancel}</a>
			{/if}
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
	label {
		display: grid;
		gap: 0.3rem;
		margin-top: 1rem;
	}
	.style {
		margin-top: 1.25rem;
	}
	.style p {
		margin: 0.5rem 0 0;
		font-size: 0.85rem;
	}
	.error {
		margin: 0.75rem 0 0;
	}
	.actions {
		display: flex;
		gap: 0.5rem;
		margin-top: 1rem;
	}
</style>
