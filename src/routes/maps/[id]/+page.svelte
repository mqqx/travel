<script lang="ts">
	import MapEditor from '#lib/components/MapEditor.svelte';
	import TheirMap from '#lib/components/TheirMap.svelte';
	import { messages } from '#lib/i18n.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const t = $derived(messages[data.locale]);
</script>

<!-- Keyed, so switching from one map to the next starts from that map's marks -->
{#key data.mapId}
	{#if data.editable}
		<MapEditor
			mapId={data.mapId}
			initial={data.visits}
			locale={data.locale}
			mapStyle={data.mapStyle}
		>
			{#snippet intro()}
				<a class="back" href="/">{t.back}</a>
				<p class="editing">
					{t.editingFor(data.person)} ·
					<a href="/people/{data.mapId}">{t.personSettings}</a>
				</p>
			{/snippet}
		</MapEditor>
	{:else}
		<TheirMap
			person={data.person}
			theirs={data.theirs}
			mine={data.mine}
			locale={data.locale}
			mapStyle={data.mapStyle}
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
