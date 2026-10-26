<script lang="ts">
	import favicon from '#lib/assets/favicon.svg';
	import { dev } from '$app/env';
	import { afterNavigate, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { messages, otherLocale } from '#lib/i18n.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const t = $derived(messages[data.locale]);

	// The menu names the map on screen: yours, or one of the people you manage
	const current = $derived(
		data.managed.find((m) => page.url.pathname === `/maps/${m.mapId}`)?.name ?? data.name
	);
	let menu = $state<HTMLDetailsElement>();
	afterNavigate(() => menu?.removeAttribute('open'));

	const THEMES = ['system', 'light', 'dark'] as const;

	// The server stamps the remembered choice onto <html>, so the first paint is already right
	// svelte-ignore state_referenced_locally
	let theme = $state<(typeof THEMES)[number]>(data.theme);

	function cycleTheme() {
		theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
		document.documentElement.dataset.theme = theme;
		document.cookie = `theme=${theme}; path=/; max-age=31536000; samesite=lax`;
	}

	async function switchLanguage() {
		const locale = otherLocale(data.locale);
		document.documentElement.lang = locale;
		document.cookie = `locale=${locale}; path=/; max-age=31536000; samesite=lax`;
		// The server reads the cookie, so loading again brings every text in the new language
		await invalidateAll();
	}
</script>

<svelte:window
	onclick={(e) => {
		if (menu?.open && !menu.contains(e.target as Node)) menu.open = false;
	}}
/>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>{t.brand}</title>
</svelte:head>

<header>
	<a class="brand" href="/">{t.brand}</a>
	<div class="account">
		<button
			class="theme"
			onclick={switchLanguage}
			title={t.switchLanguage}
			lang={otherLocale(data.locale)}
		>
			{t.otherLanguage}
		</button>
		<button class="theme" onclick={cycleTheme} title={t.switchTheme} aria-live="polite">
			{t.theme[theme]}
		</button>
		{#if data.name}
			<details class="menu" bind:this={menu}>
				<summary class="name" title={t.switchMap}>{current}</summary>
				<nav>
					<a href="/" aria-current={page.url.pathname === '/' ? 'page' : undefined}
						>{t.myMap} · {data.name}</a
					>
					{#each data.managed as person (person.mapId)}
						<a
							href="/maps/{person.mapId}"
							aria-current={page.url.pathname === `/maps/${person.mapId}` ? 'page' : undefined}
							>{person.name}</a
						>
					{/each}
					<hr />
					<a href="/people/new">{t.addPerson}</a>
					<a href="/name" title={t.changeName}>{t.yourName}</a>
				</nav>
			</details>
		{/if}
		<!-- Your own sign-in; nobody else ever sees it -->
		<span class="user" class:named={data.name}>{data.user}</span>
		{#if !dev}
			<!-- Ends the Cloudflare Access session; a full reload, since the path is Cloudflare's, not the app's -->
			<a class="logout" href="/cdn-cgi/access/logout" data-sveltekit-reload>{t.logout}</a>
		{/if}
	</div>
</header>

<main>
	{@render children()}
</main>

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
	.theme {
		background: transparent;
		color: var(--muted);
		border: 1px solid var(--line);
		padding: 0.2rem 0.6rem;
		font-size: 0.85rem;
	}
	.menu {
		position: relative;
	}
	.name {
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--accent);
		cursor: pointer;
		list-style: none;
		white-space: nowrap;
	}
	.name::-webkit-details-marker {
		display: none;
	}
	.name::after {
		content: ' ▾';
		font-weight: 400;
	}
	.menu nav {
		position: absolute;
		right: 0;
		top: calc(100% + 0.5rem);
		z-index: 10;
		display: grid;
		min-width: 13rem;
		padding: 0.35rem;
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: 8px;
		box-shadow: 0 4px 18px rgb(0 0 0 / 0.12);
	}
	.menu nav a {
		padding: 0.4rem 0.6rem;
		border-radius: 5px;
		font-size: 0.9rem;
		text-decoration: none;
		color: var(--text);
		overflow-wrap: anywhere;
	}
	.menu nav a:hover {
		background: var(--accent-soft);
	}
	.menu nav a[aria-current='page'] {
		font-weight: 600;
		color: var(--accent);
	}
	.menu hr {
		width: 100%;
		margin: 0.3rem 0;
		border: none;
		border-top: 1px solid var(--line);
	}
	.user {
		color: var(--muted);
		font-size: 0.85rem;
	}
	/* A phone has room for the name, not for the email too */
	@media (max-width: 640px) {
		.user.named {
			display: none;
		}
	}
	.logout {
		color: var(--muted);
		font-size: 0.85rem;
		border: 1px solid var(--line);
		border-radius: 6px;
		padding: 0.2rem 0.6rem;
		text-decoration: none;
	}
	main {
		flex: 1;
		min-height: 0;
		position: relative;
	}
</style>
