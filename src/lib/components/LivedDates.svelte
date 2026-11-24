<script lang="ts">
	import { messages, type Locale } from '#lib/i18n.ts';
	import { formatResidence, type Residence } from '#lib/stays.ts';

	interface Props {
		/** When someone lived in the country, if they said */
		residence?: Residence;
		locale: Locale;
		/** Given on a map the viewer may change; null forgets the dates */
		onsave?: (residence: Residence | null) => Promise<boolean>;
	}

	let { residence, locale, onsave }: Props = $props();

	const t = $derived(messages[locale]);
	let editing = $state(false);
	let from = $state('');
	let until = $state('');

	function edit() {
		from = residence?.from ?? '';
		until = residence?.until ?? '';
		editing = true;
	}

	async function save(e: SubmitEvent) {
		e.preventDefault();
		if (!onsave || !from) return;
		if (await onsave({ from, until: until && until >= from ? until : null })) editing = false;
	}

	async function clear() {
		if (onsave && (await onsave(null))) editing = false;
	}
</script>

{#if residence || onsave}
	<div class="lived">
		<h3>{t.livedTitle}</h3>
		{#if editing}
			<form onsubmit={save}>
				<label>{t.stayFrom} <input type="date" bind:value={from} required /></label>
				<label>{t.livedUntil} <input type="date" bind:value={until} min={from} /></label>
				<div class="actions">
					<button>{t.nameSave}</button>
					<button type="button" class="secondary" onclick={() => (editing = false)}>
						{t.nameCancel}
					</button>
					{#if residence}
						<button type="button" class="secondary" onclick={clear}>{t.livedClear}</button>
					{/if}
				</div>
			</form>
		{:else if residence}
			<p>
				{formatResidence(residence, locale)}
				{#if onsave}
					<button class="secondary small" onclick={edit}>{t.livedEdit}</button>
				{/if}
			</p>
		{:else}
			<p class="muted">{t.livedNone}</p>
			<button class="secondary small more" onclick={edit}>{t.livedSet}</button>
		{/if}
	</div>
{/if}

<style>
	.lived {
		margin-top: 0.75rem;
	}
	h3 {
		margin: 0 0 0.3rem;
		font-size: 0.9rem;
	}
	p {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
		margin: 0;
		font-size: 0.9rem;
	}
	p.muted {
		font-size: 0.85rem;
	}
	form {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.4rem;
	}
	label {
		display: grid;
		gap: 0.15rem;
		font-size: 0.8rem;
		color: var(--muted);
	}
	.actions {
		grid-column: 1 / -1;
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.small {
		font-size: 0.85rem;
		padding: 0.2rem 0.6rem;
	}
	.more {
		margin-top: 0.4rem;
	}
</style>
