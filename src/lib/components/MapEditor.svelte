<script lang="ts">
	import CountryGroups from '#lib/components/CountryGroups.svelte';
	import JourneyPlayer from '#lib/components/JourneyPlayer.svelte';
	import JourneyShare from '#lib/components/JourneyShare.svelte';
	import Legend from '#lib/components/Legend.svelte';
	import LivedDates from '#lib/components/LivedDates.svelte';
	import Panel from '#lib/components/Panel.svelte';
	import StayList from '#lib/components/StayList.svelte';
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
	import { messages, type Locale } from '#lib/i18n.ts';
	import { stops, type ShareLinks } from '#lib/journey.ts';
	import {
		formatResidence,
		inResidenceOrder,
		type Residence,
		type Places,
		type Residences,
		type Stay
	} from '#lib/stays.ts';
	import type { MapStyle } from '#lib/styles.ts';
	import type { Snippet } from 'svelte';

	interface Props {
		/** The map the marks are saved to: the signed-in person's own or one they manage */
		mapId: number;
		/** The marks when the page loaded; changed here from then on */
		initial: Visits;
		initialStays: Stay[];
		initialResidences: Residences;
		/** Where in each country the person was most, from an import */
		initialPlaces: Places;
		/** The links sharing the journey */
		initialShares: ShareLinks;
		locale: Locale;
		mapStyle: MapStyle;
		/** The import page for this map */
		importHref: string;
		/** Above the summary, always visible */
		intro?: Snippet;
		/** Below the country lists */
		children?: Snippet;
	}

	let {
		mapId,
		importHref,
		initial,
		initialStays,
		initialResidences,
		initialPlaces,
		initialShares,
		locale,
		mapStyle,
		intro,
		children
	}: Props = $props();

	// svelte-ignore state_referenced_locally
	let visits = $state<Visits>({ ...initial });
	// svelte-ignore state_referenced_locally
	let stays = $state<Stay[]>([...initialStays]);
	// svelte-ignore state_referenced_locally
	let residences = $state<Residences>({ ...initialResidences });
	// svelte-ignore state_referenced_locally
	let places = $state<Places>({ ...initialPlaces });
	/** While the journey plays, the countries it has reached */
	let reached = $state<Visits | null>(null);
	let selected = $state<string | null>(null);
	let collapsed = $state(false);
	let problem = $state<string | null>(null);
	let search = $state('');
	let worldMap: WorldMap;
	let player: JourneyPlayer;

	const t = $derived(messages[locale]);
	const countries = $derived(sortedCountries(locale));
	const summary = $derived(summarize(visits));
	const chosen = $derived(selected ? country(selected) : undefined);
	const ids = (status: Status) => Object.keys(visits).filter((id) => visits[id] === status);
	const route = $derived(stops(stays, residences, new Date().toISOString().slice(0, 10), places));
	const livedNotes = $derived(
		Object.fromEntries(
			Object.entries(residences).map(([id, r]) => [id, formatResidence(r, locale)])
		)
	);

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

	/** Saves a stay; the answer brings the marks too, since a stay marks its country visited. */
	async function addStay(id: string, from: string, to: string): Promise<boolean> {
		problem = null;
		try {
			const response = await fetch('/api/stays', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ map: mapId, stays: [{ country: id, from, to }] })
			});
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			({ stays, visits, places } = (await response.json()) as {
				stays: Stay[];
				visits: Visits;
				places: Places;
			});
			return true;
		} catch {
			problem = t.saveFailed;
			return false;
		}
	}

	async function deleteStay(id: number) {
		problem = null;
		const response = await fetch(`/api/stays/${id}`, { method: 'DELETE' }).catch(() => null);
		if (response?.ok) stays = stays.filter((s) => s.id !== id);
		else problem = t.saveFailed;
	}

	/** Saves when someone lived in a country; null forgets the dates. */
	async function saveResidence(id: string, residence: Residence | null): Promise<boolean> {
		problem = null;
		try {
			const response = await fetch(`/api/visits/${id}/lived`, {
				method: 'PUT',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ residence, map: mapId })
			});
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			if (residence) residences[id] = residence;
			else delete residences[id];
			return true;
		} catch {
			problem = t.saveFailed;
			return false;
		}
	}

	/** Shows the change at once and takes it back if the server refuses it. */
	async function mark(id: string, status: Status | null) {
		const before = visits[id] ?? null;
		const dates = residences[id];
		if (status) visits[id] = status;
		else delete visits[id];
		// The server forgets the lived dates once a country stops being lived
		if (status !== before) delete residences[id];
		problem = null;
		try {
			const response = await fetch(`/api/visits/${id}`, {
				method: 'PUT',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ status, map: mapId })
			});
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
		} catch {
			if (before) visits[id] = before;
			else delete visits[id];
			if (dates) residences[id] = dates;
			problem = t.saveFailed;
		}
	}
</script>

<WorldMap
	bind:this={worldMap}
	marks={reached ?? visits}
	keys={STATUSES}
	{selected}
	{locale}
	{mapStyle}
	onselect={(id) => {
		selected = id;
		if (id) collapsed = false;
	}}
	onmove={() => (collapsed = true)}
/>

<JourneyPlayer
	bind:this={player}
	bind:reached
	{route}
	geography={() => worldMap.geography()}
	marks={visits}
	{locale}
	onstart={() => {
		selected = null;
		collapsed = true;
	}}
/>

<Panel bind:collapsed {locale}>
	{#snippet head()}
		{@render intro?.()}
		<p class="summary">
			<strong>{summary.been}</strong>
			{t.countries(summary.been)} ·
			<strong>{summary.continents}</strong>
			{t.continents(summary.continents)}
		</p>
	{/snippet}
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
				<option value={c.name[locale]}></option>
			{/each}
		</datalist>
	</form>

	{#if chosen}
		<section class="chosen">
			<div class="title">
				<h2>{chosen.name[locale]}</h2>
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
			{#if visits[chosen.id] === 'lived'}
				<LivedDates
					residence={residences[chosen.id]}
					{locale}
					onsave={(r) => saveResidence(chosen.id, r)}
				/>
			{/if}
			<StayList
				stays={stays.filter((s) => s.country === chosen.id)}
				{locale}
				onadd={(from, to) => addStay(chosen.id, from, to)}
				ondelete={deleteStay}
			/>
		</section>
	{:else}
		<p class="muted hint">{t.hint}</p>
	{/if}

	{#if problem}
		<p class="error">{problem}</p>
	{/if}

	<CountryGroups
		groups={STATUSES.map((status) =>
			status === 'lived' && Object.keys(residences).length > 0
				? {
						key: status,
						label: t.status[status],
						ids: inResidenceOrder(ids(status), residences),
						open: true,
						notes: livedNotes
					}
				: { key: status, label: t.status[status], ids: ids(status), open: status !== 'wish' }
		)}
		{locale}
		{selected}
		onshow={show}
	/>

	{#if route.length > 1}
		<button class="secondary play" onclick={() => player.play()}>{t.journeyPlay}</button>
		<JourneyShare {mapId} initial={initialShares} {locale} />
	{/if}

	<p class="import">
		<a href={importHref}>{t.importLink}</a>
	</p>

	{@render children?.()}
</Panel>

<style>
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
	.play {
		margin-top: 0.9rem;
	}
	.import {
		margin: 0.9rem 0 0;
		font-size: 0.9rem;
	}
	.error {
		margin: 0.75rem 0 0;
	}
</style>
