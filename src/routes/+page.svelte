<script lang="ts">
	import WorldMap from '#lib/components/WorldMap.svelte';
	import {
		CONTINENT_LABEL,
		COUNTRIES,
		country,
		STATUS_LABEL,
		STATUSES,
		summarize,
		type Status,
		type Visits
	} from '#lib/countries.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	let visits = $state<Visits>({ ...data.visits });
	let selected = $state<string | null>(null);
	let problem = $state<string | null>(null);
	let search = $state('');
	let worldMap: WorldMap;

	const summary = $derived(summarize(visits));
	const chosen = $derived(selected ? country(selected) : undefined);
	const marked = $derived(
		STATUSES.map((status) => ({
			status,
			countries: COUNTRIES.filter((c) => visits[c.id] === status)
		})).filter((group) => group.countries.length > 0)
	);

	function show(id: string) {
		selected = id;
		worldMap.flyTo(id);
	}

	function find() {
		const match = COUNTRIES.find((c) => c.name.toLowerCase() === search.trim().toLowerCase());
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
			problem = 'Konnte nicht gespeichert werden. Bitte noch einmal versuchen.';
		}
	}
</script>

<WorldMap bind:this={worldMap} {visits} {selected} onselect={(id) => (selected = id)} />

<aside class="card">
	<p class="summary">
		<strong>{summary.been}</strong>
		{summary.been === 1 ? 'Land' : 'Länder'} ·
		<strong>{summary.continents}</strong>
		{summary.continents === 1 ? 'Kontinent' : 'Kontinente'}
	</p>
	<ul class="legend">
		{#each STATUSES as status (status)}
			<li><span class="dot {status}"></span>{STATUS_LABEL[status]} {summary.byStatus[status]}</li>
		{/each}
	</ul>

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
			placeholder="Land suchen …"
			aria-label="Land suchen"
			bind:value={search}
			onchange={find}
		/>
		<datalist id="country-names">
			{#each COUNTRIES as c (c.id)}
				<option value={c.name}></option>
			{/each}
		</datalist>
	</form>

	{#if chosen}
		<section class="chosen">
			<div class="title">
				<h2>{chosen.name}</h2>
				<button class="close secondary" onclick={() => (selected = null)} aria-label="Schließen"
					>×</button
				>
			</div>
			<p class="muted">{CONTINENT_LABEL[chosen.continent]}</p>
			<div class="statuses" role="group" aria-label="Status">
				{#each STATUSES as status (status)}
					<button
						class="status {status}"
						aria-pressed={visits[chosen.id] === status}
						onclick={() => mark(chosen.id, visits[chosen.id] === status ? null : status)}
					>
						{STATUS_LABEL[status]}
					</button>
				{/each}
			</div>
		</section>
	{:else}
		<p class="muted hint">Ein Land auf der Karte antippen, um es zu markieren.</p>
	{/if}

	{#if problem}
		<p class="error">{problem}</p>
	{/if}

	{#each marked as group (group.status)}
		<details open={group.status !== 'wish'}>
			<summary>{STATUS_LABEL[group.status]} ({group.countries.length})</summary>
			<ul class="list">
				{#each group.countries as c (c.id)}
					<li>
						<button class="link" aria-current={c.id === selected} onclick={() => show(c.id)}
							>{c.name}</button
						>
					</li>
				{/each}
			</ul>
		</details>
	{/each}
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
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.9rem;
		margin: 0 0 0.75rem;
		padding: 0;
		list-style: none;
		color: var(--muted);
		font-size: 0.85rem;
	}
	.dot {
		display: inline-block;
		width: 0.7rem;
		height: 0.7rem;
		border-radius: 50%;
		margin-right: 0.3rem;
		vertical-align: -0.05rem;
	}
	.dot.visited {
		background: var(--visited);
	}
	.dot.lived {
		background: var(--lived);
	}
	.dot.wish {
		background: var(--wish);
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
	details {
		margin-top: 0.9rem;
	}
	summary {
		cursor: pointer;
		font-weight: 600;
	}
	.list {
		margin: 0.35rem 0 0;
		padding: 0;
		list-style: none;
		columns: 2;
		column-gap: 0.75rem;
	}
	.link {
		background: none;
		color: var(--accent);
		padding: 0.1rem 0;
		text-align: left;
	}
	.link[aria-current='true'] {
		font-weight: 600;
	}
</style>
