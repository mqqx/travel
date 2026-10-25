<script lang="ts">
	import { country, type Country } from '#lib/countries.ts';
	import type { Locale } from '#lib/i18n.ts';

	interface Props {
		groups: { key: string; label: string; ids: string[]; open: boolean }[];
		locale: Locale;
		selected: string | null;
		onshow: (id: string) => void;
	}

	let { groups, locale, selected, onshow }: Props = $props();

	const named = (ids: string[]) =>
		ids
			.map(country)
			.filter((c): c is Country => c !== undefined)
			.toSorted((a, b) => a.name[locale].localeCompare(b.name[locale], locale));
</script>

{#each groups.filter((g) => g.ids.length > 0) as group (group.key)}
	<details open={group.open}>
		<summary>{group.label} ({group.ids.length})</summary>
		<ul class="list">
			{#each named(group.ids) as c (c.id)}
				<li>
					<button class="link" aria-current={c.id === selected} onclick={() => onshow(c.id)}
						>{c.name[locale]}</button
					>
				</li>
			{/each}
		</ul>
	</details>
{/each}

<style>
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
