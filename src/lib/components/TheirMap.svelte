<script lang="ts">
	import CountryGroups from '#lib/components/CountryGroups.svelte';
	import JourneyPlayer from '#lib/components/JourneyPlayer.svelte';
	import Legend from '#lib/components/Legend.svelte';
	import LivedDates from '#lib/components/LivedDates.svelte';
	import Panel from '#lib/components/Panel.svelte';
	import StayList from '#lib/components/StayList.svelte';
	import WorldMap from '#lib/components/WorldMap.svelte';
	import {
		compare,
		country,
		OVERLAPS,
		STATUSES,
		summarize,
		type Overlap,
		type Status,
		type Visits
	} from '#lib/countries.ts';
	import { messages, type Locale } from '#lib/i18n.ts';
	import { stops } from '#lib/journey.ts';
	import {
		formatResidence,
		inResidenceOrder,
		type Places,
		type Residences,
		type Stay
	} from '#lib/stays.ts';
	import type { MapStyle } from '#lib/styles.ts';

	interface Props {
		person: string;
		theirs: Visits;
		theirStays: Stay[];
		theirResidences: Residences;
		theirPlaces: Places;
		mine: Visits;
		locale: Locale;
		mapStyle: MapStyle;
		/** Opens on the comparison rather than their map */
		comparing?: boolean;
		/** Where the viewer edits this map, when they manage it */
		editHref?: string;
	}

	/** Someone else's map, read-only, next to the viewer's own for the comparison. */
	let {
		person,
		theirs,
		theirStays,
		theirResidences,
		theirPlaces,
		mine,
		locale,
		mapStyle,
		comparing = false,
		editHref
	}: Props = $props();

	// svelte-ignore state_referenced_locally
	let view = $state<'map' | 'compare'>(comparing ? 'compare' : 'map');
	let selected = $state<string | null>(null);
	let collapsed = $state(false);
	let worldMap: WorldMap;
	let player: JourneyPlayer;
	/** While their journey plays, the countries it has reached */
	let reached = $state<Visits | null>(null);

	const t = $derived(messages[locale]);
	const summary = $derived(summarize(theirs));
	const comparison = $derived(compare(mine, theirs));
	const overlap = $derived(t.overlap(person));
	const chosen = $derived(selected ? country(selected) : undefined);

	const route = $derived(
		stops(theirStays, theirResidences, new Date().toISOString().slice(0, 10), theirPlaces)
	);
	const livedNotes = $derived(
		Object.fromEntries(
			Object.entries(theirResidences).map(([id, r]) => [id, formatResidence(r, locale)])
		)
	);

	const byStatus = (status: Status) => Object.keys(theirs).filter((id) => theirs[id] === status);
	const byOverlap = (key: Overlap) =>
		Object.keys(comparison.marks).filter((id) => comparison.marks[id] === key);

	function show(id: string) {
		selected = id;
		worldMap.flyTo(id);
	}
</script>

<WorldMap
	bind:this={worldMap}
	marks={reached ?? (view === 'map' ? theirs : comparison.marks)}
	keys={reached || view === 'map' ? STATUSES : OVERLAPS}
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
	marks={theirs}
	{locale}
	onstart={() => {
		selected = null;
		collapsed = true;
	}}
/>

<Panel bind:collapsed {locale}>
	{#snippet head()}
		<a class="back" href="/">{t.back}</a>
		<h1>{person}</h1>
		{#if editHref}
			<a class="edit" href={editHref}>{t.editMap}</a>
		{/if}
		<p class="summary">
			<strong>{summary.been}</strong>
			{t.countries(summary.been)} ·
			<strong>{summary.continents}</strong>
			{t.continents(summary.continents)}
		</p>
	{/snippet}

	<div class="views" role="group" aria-label={t.viewGroup}>
		{#each ['map', 'compare'] as const as option (option)}
			<button class="secondary" aria-pressed={view === option} onclick={() => (view = option)}
				>{t.view[option]}</button
			>
		{/each}
	</div>

	{#if view === 'map'}
		<Legend
			items={STATUSES.map((status) => ({
				key: status,
				label: t.status[status],
				count: summary.byStatus[status]
			}))}
		/>
	{:else}
		<Legend
			items={OVERLAPS.map((key) => ({ key, label: overlap[key], count: byOverlap(key).length }))}
		/>
	{/if}

	{#if chosen}
		<section class="chosen">
			<div class="title">
				<h2>{chosen.name[locale]}</h2>
				<button class="close secondary" onclick={() => (selected = null)} aria-label={t.close}
					>×</button
				>
			</div>
			<dl>
				<dt>{person}</dt>
				<dd>{theirs[chosen.id] ? t.status[theirs[chosen.id]] : t.notMarked}</dd>
				<dt>{t.you}</dt>
				<dd>{mine[chosen.id] ? t.status[mine[chosen.id]] : t.notMarked}</dd>
			</dl>
			<LivedDates residence={theirResidences[chosen.id]} {locale} />
			<StayList stays={theirStays.filter((s) => s.country === chosen.id)} {locale} />
		</section>
	{:else}
		<p class="muted hint">{t.theirHint}</p>
	{/if}

	{#if view === 'map'}
		<CountryGroups
			groups={STATUSES.map((status) =>
				status === 'lived' && Object.keys(theirResidences).length > 0
					? {
							key: status,
							label: t.status[status],
							ids: inResidenceOrder(byStatus(status), theirResidences),
							open: true,
							notes: livedNotes
						}
					: { key: status, label: t.status[status], ids: byStatus(status), open: status !== 'wish' }
			)}
			{locale}
			{selected}
			onshow={show}
		/>
	{:else}
		<CountryGroups
			groups={[
				{ key: 'both', label: overlap.both, ids: byOverlap('both'), open: true },
				{ key: 'mine', label: overlap.mine, ids: byOverlap('mine'), open: false },
				{ key: 'theirs', label: overlap.theirs, ids: byOverlap('theirs'), open: false },
				{
					key: 'ask',
					label: t.askThem(person),
					ids: comparison.askThem,
					open: true
				},
				{ key: 'together', label: overlap.together, ids: byOverlap('together'), open: true }
			]}
			{locale}
			{selected}
			onshow={show}
		/>
	{/if}

	{#if route.length > 1}
		<button class="secondary play" onclick={() => player.play()}>{t.journeyPlay}</button>
	{/if}
</Panel>

<style>
	.edit {
		display: inline-block;
		margin-bottom: 0.4rem;
		font-size: 0.9rem;
	}
	.back {
		font-size: 0.85rem;
		text-decoration: none;
	}
	h1 {
		margin: 0.3rem 0 0.2rem;
		font-size: 1.25rem;
		overflow-wrap: anywhere;
	}
	.summary {
		margin: 0 0 0.6rem;
	}
	.views {
		display: flex;
		gap: 0.4rem;
		margin-bottom: 0.75rem;
	}
	.views button[aria-pressed='true'] {
		background: var(--accent);
		color: var(--surface);
		border-color: transparent;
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
	.play {
		margin-top: 0.9rem;
	}
	dl {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0.2rem 0.75rem;
		margin: 0.5rem 0 0;
		font-size: 0.9rem;
	}
	dt {
		color: var(--muted);
		overflow-wrap: anywhere;
	}
	dd {
		margin: 0;
	}
</style>
