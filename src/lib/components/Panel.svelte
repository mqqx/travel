<script lang="ts">
	import { messages, type Locale } from '#lib/i18n.ts';
	import type { Snippet } from 'svelte';

	interface Props {
		/** Folded down to its head; only on a phone, where the panel covers half the map */
		collapsed: boolean;
		locale: Locale;
		/** Stays visible when folded */
		head: Snippet;
		children: Snippet;
	}

	let { collapsed = $bindable(), locale, head, children }: Props = $props();

	const t = $derived(messages[locale]);
</script>

<aside class="card" class:collapsed>
	<button
		class="handle"
		aria-expanded={!collapsed}
		aria-label={collapsed ? t.showPanel : t.hidePanel}
		onclick={() => (collapsed = !collapsed)}
	>
		<span class="grip"></span>
	</button>
	{@render head()}
	<div class="body">{@render children()}</div>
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
	.handle {
		display: none;
	}
	/* On a phone the panel sits at the bottom and leaves the globe the upper half; it stays
	   above the map's credits, which OpenStreetMap's licence wants visible */
	@media (max-width: 640px) {
		/* The journey's player takes its place while it is open */
		:global(html.journey-open) aside {
			display: none;
		}
		aside {
			top: auto;
			bottom: 2.25rem;
			max-height: 45%;
			padding-top: 0;
		}
		.handle {
			display: grid;
			place-items: center;
			width: 100%;
			padding: 0.5rem 0 0.6rem;
			background: none;
			border-radius: 0;
		}
		.grip {
			width: 2.5rem;
			height: 0.3rem;
			border-radius: 1rem;
			background: var(--line);
		}
		.collapsed .body {
			display: none;
		}
		.collapsed :global(.summary) {
			margin-bottom: 0;
		}
	}
</style>
