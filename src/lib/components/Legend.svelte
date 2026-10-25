<script lang="ts">
	interface Props {
		/** Each key is coloured by the CSS variable of its name, as on the map */
		items: { key: string; label: string; count: number }[];
	}

	let { items }: Props = $props();
</script>

<ul class="legend">
	{#each items as item (item.key)}
		<li><span class="dot" style:background="var(--{item.key})"></span>{item.label} {item.count}</li>
	{/each}
</ul>

<style>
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
</style>
