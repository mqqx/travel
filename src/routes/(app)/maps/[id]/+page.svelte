<script lang="ts">
	import MapEditor from '#lib/components/MapEditor.svelte';
	import TheirMap from '#lib/components/TheirMap.svelte';
	import { messages } from '#lib/i18n.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const t = $derived(messages[data.locale]);
</script>

<!-- Keyed, so switching to another map, or between editing and comparing, starts afresh -->
{#key `${data.mapId}-${data.editable}`}
	{#if data.editable}
		<MapEditor
			mapId={data.mapId}
			importHref="/import?map={data.mapId}"
			initial={data.visits}
			initialStays={data.stays}
			initialResidences={data.residences}
			initialPlaces={data.places}
			initialShares={data.shares}
			locale={data.locale}
			mapStyle={data.mapStyle}
		>
			{#snippet intro()}
				<a class="back" href="/">{t.back}</a>
				<p class="editing">
					{t.editingFor(data.person)} ·
					<a href="/maps/{data.mapId}?compare">{t.compareWith}</a> ·
					<a href="/people/{data.mapId}">{t.personSettings}</a>
				</p>
			{/snippet}
		</MapEditor>
	{:else}
		<TheirMap
			person={data.person}
			theirs={data.theirs}
			theirStays={data.theirStays}
			theirResidences={data.theirResidences}
			theirPlaces={data.theirPlaces}
			mine={data.mine}
			locale={data.locale}
			mapStyle={data.mapStyle}
			comparing={data.comparing}
			editHref={data.managed ? `/maps/${data.mapId}` : undefined}
		/>
	{/if}
{/key}

<style>
	.back {
		font-size: 0.85rem;
		text-decoration: none;
	}
	.editing {
		margin: 0.35rem 0 0.5rem;
		padding: 0.4rem 0.6rem;
		border-radius: 6px;
		background: var(--accent-soft);
		font-size: 0.9rem;
	}
</style>
