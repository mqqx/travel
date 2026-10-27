<script lang="ts">
	import favicon from '#lib/assets/favicon.svg';
	import { messages } from '#lib/i18n.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const t = $derived(messages[data.locale]);
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>{t.brand}</title>
</svelte:head>

{@render children()}

<style>
	:global(:root) {
		--bg: #f6f5f1;
		--surface: #ffffff;
		--text: #1d1d1b;
		--muted: #6b6a65;
		--line: #e3e1da;
		--accent: #1f5c4a;
		--accent-soft: #e3efe9;
		--visited: #2e8b62;
		/* Violet, never blue: blue reads as water on the colourful and satellite maps */
		--lived: #6a3fb0;
		--wish: #d9930d;
		/* The comparison: been by both, only by you, only by them, a wish of both */
		--both: #2e8b62;
		--mine: #6a3fb0;
		--theirs: #b5487a;
		--together: #d9930d;
		--warn-bg: #fdf3d8;
		--warn: #7a5a00;
		--gutter: clamp(1rem, 3vw, 2.5rem);
		color-scheme: light;
	}
	/* Dark when the system asks for it, unless switched to light; or when switched to dark */
	@media (prefers-color-scheme: dark) {
		:global(:root:not([data-theme='light'])) {
			--bg: #151614;
			--surface: #1e1f1c;
			--text: #ecebe6;
			--muted: #9b9a93;
			--line: #33342f;
			--accent: #7cc4a6;
			--accent-soft: #23362e;
			--visited: #4fbf8a;
			--lived: #b195f0;
			--wish: #f0b43c;
			--both: #4fbf8a;
			--mine: #b195f0;
			--theirs: #e07aa8;
			--together: #f0b43c;
			--warn-bg: #3a3215;
			--warn: #f0d27a;
			color-scheme: dark;
		}
	}
	:global(:root[data-theme='dark']) {
		--bg: #151614;
		--surface: #1e1f1c;
		--text: #ecebe6;
		--muted: #9b9a93;
		--line: #33342f;
		--accent: #7cc4a6;
		--accent-soft: #23362e;
		--visited: #4fbf8a;
		--lived: #b195f0;
		--wish: #f0b43c;
		--both: #4fbf8a;
		--mine: #b195f0;
		--theirs: #e07aa8;
		--together: #f0b43c;
		--warn-bg: #3a3215;
		--warn: #f0d27a;
		color-scheme: dark;
	}
	:global(*) {
		box-sizing: border-box;
	}
	:global(body) {
		margin: 0;
		height: 100dvh;
		display: flex;
		flex-direction: column;
		background: var(--bg);
		color: var(--text);
		font:
			15px/1.45 system-ui,
			-apple-system,
			'Segoe UI',
			sans-serif;
		font-variant-numeric: tabular-nums;
	}
	/* The journey on a phone: as tall as the screen without the browser's bars, so scrolling
	   folds them away (JourneyPlayer) */
	@media (max-width: 640px) {
		:global(html.journey-open body) {
			height: 100lvh;
		}
	}
	:global(a) {
		color: var(--accent);
	}
	:global(h1) {
		font-size: 1.5rem;
		margin: 0 0 1rem;
	}
	:global(h2) {
		font-size: 1.1rem;
		margin: 1.75rem 0 0.6rem;
	}
	:global(input, select, textarea, button) {
		font: inherit;
		color: inherit;
	}
	:global(input, select, textarea) {
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: 6px;
		padding: 0.35rem 0.5rem;
		min-width: 0;
	}
	:global(button, .button) {
		background: var(--accent);
		color: var(--surface);
		border: none;
		border-radius: 6px;
		padding: 0.4rem 0.85rem;
		cursor: pointer;
		text-decoration: none;
		display: inline-block;
	}
	:global(button.secondary, .button.secondary) {
		background: transparent;
		color: var(--accent);
		border: 1px solid var(--line);
	}
	:global(.card) {
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: 10px;
		padding: 1rem;
	}
	:global(.muted) {
		color: var(--muted);
	}
	:global(.error) {
		background: var(--warn-bg);
		color: var(--warn);
		border-radius: 6px;
		padding: 0.5rem 0.75rem;
	}
	:global(main) {
		flex: 1;
		min-height: 0;
		position: relative;
	}
</style>
