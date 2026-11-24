<script lang="ts">
	import { messages, type Locale } from '#lib/i18n.ts';
	import { formatStay, type Stay } from '#lib/stays.ts';

	interface Props {
		/** One country's stays, most recent first */
		stays: Stay[];
		locale: Locale;
		/** Given on a map the viewer may change: offers adding and deleting */
		onadd?: (from: string, to: string) => Promise<boolean>;
		ondelete?: (id: number) => void;
	}

	let { stays, locale, onadd, ondelete }: Props = $props();

	const t = $derived(messages[locale]);
	let adding = $state(false);
	let from = $state('');
	let to = $state('');

	async function add(e: SubmitEvent) {
		e.preventDefault();
		if (!onadd || !from) return;
		if (await onadd(from, to && to >= from ? to : from)) {
			adding = false;
			from = to = '';
		}
	}
</script>

{#if stays.length > 0 || onadd}
	<div class="stays">
		<h3>{t.staysTitle}</h3>
		{#if stays.length > 0}
			<ul>
				{#each stays as stay (stay.id)}
					<li>
						{formatStay(stay, locale)}
						{#if ondelete}
							<button
								class="remove secondary"
								aria-label={t.stayDelete(formatStay(stay, locale))}
								onclick={() => ondelete(stay.id)}
							>
								×
							</button>
						{/if}
					</li>
				{/each}
			</ul>
		{:else}
			<p class="muted">{t.staysNone}</p>
		{/if}
		{#if onadd}
			{#if adding}
				<form onsubmit={add}>
					<label>{t.stayFrom} <input type="date" bind:value={from} required /></label>
					<label>{t.stayTo} <input type="date" bind:value={to} min={from} /></label>
					<div class="actions">
						<button>{t.stayAdd}</button>
						<button type="button" class="secondary" onclick={() => (adding = false)}>
							{t.nameCancel}
						</button>
					</div>
				</form>
			{:else}
				<button class="secondary more" onclick={() => (adding = true)}>{t.stayNew}</button>
			{/if}
		{/if}
	</div>
{/if}

<style>
	.stays {
		margin-top: 0.75rem;
	}
	h3 {
		margin: 0 0 0.3rem;
		font-size: 0.9rem;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 0.9rem;
	}
	li {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
		padding: 0.1rem 0;
	}
	.remove {
		padding: 0 0.45rem;
		line-height: 1.4;
	}
	p {
		margin: 0;
		font-size: 0.85rem;
	}
	form {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.4rem;
		margin-top: 0.4rem;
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
		gap: 0.4rem;
	}
	.more {
		margin-top: 0.4rem;
		font-size: 0.85rem;
		padding: 0.2rem 0.6rem;
	}
</style>
