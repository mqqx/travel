<script lang="ts">
	import MapEditor from '#lib/components/MapEditor.svelte';
	import { messages } from '#lib/i18n.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const t = $derived(messages[data.locale]);
</script>

<MapEditor
	mapId={data.map.id}
	importHref="/import"
	initial={data.visits}
	initialStays={data.stays}
	initialResidences={data.residences}
	initialPlaces={data.places}
	initialShares={data.shares}
	locale={data.locale}
	mapStyle={data.mapStyle}
>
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
</MapEditor>

<style>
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
