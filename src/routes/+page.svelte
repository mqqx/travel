<script lang="ts">
	import CountryGroups from '#lib/components/CountryGroups.svelte';
	import Legend from '#lib/components/Legend.svelte';
	import WorldMap from '#lib/components/WorldMap.svelte';
	import {
		country,
		findCountry,
		sortedCountries,
		STATUSES,
		summarize,
		type Status,
		type Visits
	} from '#lib/countries.ts';
	import { messages } from '#lib/i18n.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	let visits = $state<Visits>({ ...data.visits });
	let selected = $state<string | null>(null);
	let problem = $state<string | null>(null);
	let search = $state('');
	let worldMap: WorldMap;

	const t = $derived(messages[data.locale]);
	const countries = $derived(sortedCountries(data.locale));
	const summary = $derived(summarize(visits));
	const chosen = $derived(selected ? country(selected) : undefined);
	const ids = (status: Status) => Object.keys(visits).filter((id) => visits[id] === status);

	function show(id: string) {
		selected = id;
		worldMap.flyTo(id);
	}

	function find() {
		const match = findCountry(search);
		if (!match) return;
		show(match.id);
		search = '';
	}

	/** Shows the change at once and takes it back if the server refuses it. */
	async function mark(id: string, status: Status | null) {
		const before = visits[id] ?? null;
		if (status) visits[id] = status;
		else delete visits[id];
		problem = null;
		try {
			const response = await fetch(`/api/visits/${id}`, {
				method: 'PUT',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ status })
			});
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
		} catch {
			if (before) visits[id] = before;
			else delete visits[id];
			problem = t.saveFailed;
		}
	}
</script>

<WorldMap
	bind:this={worldMap}
	marks={visits}
	keys={STATUSES}
	{selected}
	locale={data.locale}
	mapStyle={data.mapStyle}
	onselect={(id) => (selected = id)}
/>

<aside class="card">
	<p class="summary">
		<strong>{summary.been}</strong>
		{t.countries(summary.been)} ·
		<strong>{summary.continents}</strong>
		{t.continents(summary.continents)}
	</p>
	<Legend
		items={STATUSES.map((status) => ({
			key: status,
			label: t.status[status],
			count: summary.byStatus[status]
		}))}
	/>

	<form
		class="search"
		onsubmit={(e) => {
			e.preventDefault();
			find();
		}}
	>
		<input
			type="search"
			list="country-names"
			placeholder={t.search}
			aria-label={t.search}
			bind:value={search}
			onchange={find}
		/>
		<datalist id="country-names">
			{#each countries as c (c.id)}
				<option value={c.name[data.locale]}></option>
			{/each}
		</datalist>
	</form>

	{#if chosen}
		<section class="chosen">
			<div class="title">
				<h2>{chosen.name[data.locale]}</h2>
				<button class="close secondary" onclick={() => (selected = null)} aria-label={t.close}
					>×</button
				>
			</div>
			<p class="muted">{t.continent[chosen.continent]}</p>
			<div class="statuses" role="group" aria-label={t.statusGroup}>
				{#each STATUSES as status (status)}
					<button
						class="status {status}"
						aria-pressed={visits[chosen.id] === status}
						onclick={() => mark(chosen.id, visits[chosen.id] === status ? null : status)}
					>
						{t.status[status]}
					</button>
				{/each}
			</div>
		</section>
	{:else}
		<p class="muted hint">{t.hint}</p>
	{/if}

	{#if problem}
		<p class="error">{problem}</p>
	{/if}

	<CountryGroups
		groups={STATUSES.map((status) => ({
			key: status,
			label: t.status[status],
			ids: ids(status),
			open: status !== 'wish'
		}))}
		locale={data.locale}
		{selected}
		onshow={show}
	/>

	{#if data.people.length > 0}
		<section class="people">
			<h3>{t.people}</h3>
			<ul>
				{#each data.people as person (person.mapId)}
					<li><a href="/maps/{person.mapId}">{person.name}</a></li>
				{/each}
			</ul>
		</section>
	{/if}
</aside>

<style>
	aside {
		position: absolute;
		top: 0.75rem;
		left: 0.75rem;
		width: min(20rem, calc(100% - 1.5rem));
		max-height: calc(100% - 1.5rem);
		overflow: auto;
		box-shadow: 0 4px 18px rgb(0 0 0 / 0.12);
	}
	/* On a phone the panel sits at the bottom and leaves the globe the upper half; it stays
	   above the map's credits, which OpenStreetMap's licence wants visible */
	@media (max-width: 640px) {
		aside {
			top: auto;
			bottom: 2.25rem;
			max-height: 45%;
		}
	}
	.summary {
		margin: 0 0 0.4rem;
		font-size: 1.1rem;
	}
	.search input {
		width: 100%;
	}
	.hint {
		margin: 0.75rem 0 0;
		font-size: 0.9rem;
	}
	.chosen {
		margin-top: 0.9rem;
		padding-top: 0.75rem;
		border-top: 1px solid var(--line);
	}
	.title {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
	}
	.title h2 {
		margin: 0;
	}
	.close {
		padding: 0 0.55rem;
		font-size: 1.1rem;
		line-height: 1.6;
	}
	.chosen .muted {
		margin: 0.15rem 0 0.6rem;
		font-size: 0.85rem;
	}
	.statuses {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.status {
		background: transparent;
		color: var(--text);
		border: 1px solid var(--line);
	}
	.status[aria-pressed='true'] {
		color: var(--surface);
		border-color: transparent;
	}
	.status.visited[aria-pressed='true'] {
		background: var(--visited);
	}
	.status.lived[aria-pressed='true'] {
		background: var(--lived);
	}
	.status.wish[aria-pressed='true'] {
		background: var(--wish);
	}
	.error {
		margin: 0.75rem 0 0;
	}
	.people {
		margin-top: 0.9rem;
		padding-top: 0.75rem;
		border-top: 1px solid var(--line);
	}
	.people h3 {
		margin: 0 0 0.35rem;
		font-size: 1rem;
	}
	.people ul {
		margin: 0;
		padding: 0;
		list-style: none;
		columns: 2;
		column-gap: 0.75rem;
	}
</style>
