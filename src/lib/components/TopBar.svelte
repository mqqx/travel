<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { messages, otherLocale, type Locale } from '#lib/i18n.ts';
	import type { Snippet } from 'svelte';

	interface Props {
		locale: Locale;
		/** The look remembered in a cookie */
		theme: 'system' | 'light' | 'dark';
		/** Where the brand leads; plain text when there is nowhere to go */
		home?: string;
		/** The signed-in person's menu, on the right */
		children?: Snippet;
	}

	let { locale, theme: initial, home, children }: Props = $props();

	const t = $derived(messages[locale]);

	const THEMES = ['system', 'light', 'dark'] as const;

	// The server stamps the remembered choice onto <html>, so the first paint is already right
	// svelte-ignore state_referenced_locally
	let theme = $state<(typeof THEMES)[number]>(initial);

	function cycleTheme() {
		theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
		document.documentElement.dataset.theme = theme;
		document.cookie = `theme=${theme}; path=/; max-age=31536000; samesite=lax`;
	}

	async function switchLanguage() {
		const next = otherLocale(locale);
		document.documentElement.lang = next;
		document.cookie = `locale=${next}; path=/; max-age=31536000; samesite=lax`;
		// The server reads the cookie, so loading again brings every text in the new language
		await invalidateAll();
	}
</script>

<header>
	{#if home}
		<a class="brand" href={home}>{t.brand}</a>
	{:else}
		<span class="brand">{t.brand}</span>
	{/if}
	<div class="account">
		<button
			class="theme"
			onclick={switchLanguage}
			title={t.switchLanguage}
			lang={otherLocale(locale)}
		>
			{t.otherLanguage}
		</button>
		<button class="theme" onclick={cycleTheme} title={t.switchTheme} aria-live="polite">
			{t.theme[theme]}
		</button>
		{@render children?.()}
	</div>
</header>

<style>
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.5rem var(--gutter);
		background: var(--surface);
		border-bottom: 1px solid var(--line);
		flex-wrap: wrap;
	}
	.brand {
		text-decoration: none;
		color: var(--text);
		font-weight: 600;
	}
	.account {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}
	/* On a phone the journey gets the whole height while it plays */
	@media (max-width: 640px) {
		:global(html.journey-open) header {
			display: none;
		}
	}
	.theme {
		background: transparent;
		color: var(--muted);
		border: 1px solid var(--line);
		padding: 0.2rem 0.6rem;
		font-size: 0.85rem;
	}
</style>
