<script lang="ts">
	import CountryGroups from '#lib/components/CountryGroups.svelte';
	import Legend from '#lib/components/Legend.svelte';
	import WorldMap from '#lib/components/WorldMap.svelte';
	import {
		compare,
		country,
		OVERLAPS,
		STATUSES,
		summarize,
		type Overlap,
		type Status
	} from '#lib/countries.ts';
	import { messages } from '#lib/i18n.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let view = $state<'map' | 'compare'>('map');
	let selected = $state<string | null>(null);
	let worldMap: WorldMap;

	const t = $derived(messages[data.locale]);
	const summary = $derived(summarize(data.theirs));
	const comparison = $derived(compare(data.mine, data.theirs));
	const overlap = $derived(t.overlap(data.person));
	const chosen = $derived(selected ? country(selected) : undefined);

	const byStatus = (status: Status) =>
		Object.keys(data.theirs).filter((id) => data.theirs[id] === status);
	const byOverlap = (key: Overlap) =>
		Object.keys(comparison.marks).filter((id) => comparison.marks[id] === key);

	function show(id: string) {
		selected = id;
		worldMap.flyTo(id);
	}
</script>

<WorldMap
	bind:this={worldMap}
	marks={view === 'map' ? data.theirs : comparison.marks}
	keys={view === 'map' ? STATUSES : OVERLAPS}
	{selected}
	locale={data.locale}
	mapStyle={data.mapStyle}
	onselect={(id) => (selected = id)}
/>

<aside class="card">
	<a class="back" href="/">{t.back}</a>
	<h1>{data.person}</h1>
	<p class="summary">
		<strong>{summary.been}</strong>
		{t.countries(summary.been)} ·
		<strong>{summary.continents}</strong>
		{t.continents(summary.continents)}
	</p>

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
				<h2>{chosen.name[data.locale]}</h2>
				<button class="close secondary" onclick={() => (selected = null)} aria-label={t.close}
					>×</button
				>
			</div>
			<dl>
				<dt>{data.person}</dt>
				<dd>{data.theirs[chosen.id] ? t.status[data.theirs[chosen.id]] : t.notMarked}</dd>
				<dt>{t.you}</dt>
				<dd>{data.mine[chosen.id] ? t.status[data.mine[chosen.id]] : t.notMarked}</dd>
			</dl>
		</section>
	{:else}
		<p class="muted hint">{t.theirHint}</p>
	{/if}

	{#if view === 'map'}
		<CountryGroups
			groups={STATUSES.map((status) => ({
				key: status,
				label: t.status[status],
				ids: byStatus(status),
				open: status !== 'wish'
			}))}
			locale={data.locale}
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
					label: t.askThem(data.person),
					ids: comparison.askThem,
					open: true
				},
				{ key: 'together', label: overlap.together, ids: byOverlap('together'), open: true }
			]}
			locale={data.locale}
			{selected}
			onshow={show}
		/>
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
	@media (max-width: 640px) {
		aside {
			top: auto;
			bottom: 2.25rem;
			max-height: 45%;
		}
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
