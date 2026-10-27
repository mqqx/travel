<script lang="ts">
	import JourneyPlayer from '#lib/components/JourneyPlayer.svelte';
	import Panel from '#lib/components/Panel.svelte';
	import TopBar from '#lib/components/TopBar.svelte';
	import WorldMap from '#lib/components/WorldMap.svelte';
	import { STATUSES, summarize, type Visits } from '#lib/countries.ts';
	import { messages } from '#lib/i18n.ts';
	import { formatStay } from '#lib/stays.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const t = $derived(messages[data.locale]);
	const journey = $derived(data.journey);
	const summary = $derived(summarize(journey.marks));
	const first = $derived(journey.route[0]?.day);
	const last = $derived(journey.route.at(-1)?.day);

	let worldMap: WorldMap;
	let player: JourneyPlayer;
	let collapsed = $state(false);
	/** While the journey plays, the countries it has reached */
	let reached = $state<Visits | null>(null);
</script>

<svelte:head>
	<title>{t.sharedTitle(journey.name)} · {t.brand}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<TopBar locale={data.locale} theme={data.theme} />

<main>
	<WorldMap
		bind:this={worldMap}
		marks={reached ?? journey.marks}
		keys={STATUSES}
		selected={null}
		locale={data.locale}
		mapStyle={journey.mapStyle}
		saveStyle={false}
		onselect={() => {}}
		onmove={() => (collapsed = true)}
	/>

	<JourneyPlayer
		bind:this={player}
		bind:reached
		route={journey.route}
		geography={() => worldMap.geography()}
		marks={journey.marks}
		locale={data.locale}
		onstart={() => (collapsed = true)}
	/>

	<Panel bind:collapsed locale={data.locale}>
		{#snippet head()}
			<h1>{t.sharedTitle(journey.name)}</h1>
			<p class="summary">
				<strong>{summary.been}</strong>
				{t.countries(summary.been)} ·
				<strong>{summary.continents}</strong>
				{t.continents(summary.continents)}
			</p>
		{/snippet}

		{#if first && last}
			<p class="span">{formatStay({ from: first, to: last }, data.locale)}</p>
		{/if}
		<p class="muted hint">{t.sharedHint}</p>
		{#if journey.route.length > 1}
			<button class="play" onclick={() => player.play()}>{t.journeyPlay}</button>
		{/if}
	</Panel>
</main>

<style>
	h1 {
		margin: 0 0 0.2rem;
		font-size: 1.25rem;
		overflow-wrap: anywhere;
	}
	.summary {
		margin: 0 0 0.4rem;
	}
	.span {
		margin: 0 0 0.3rem;
	}
	.hint {
		margin: 0 0 0.75rem;
		font-size: 0.9rem;
	}
	.play {
		width: 100%;
	}
</style>
