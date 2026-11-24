<script lang="ts">
	import TopBar from '#lib/components/TopBar.svelte';
	import { dev } from '$app/env';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { messages } from '#lib/i18n.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const t = $derived(messages[data.locale]);

	// The menu names the map on screen: yours, or one of the people you manage
	const current = $derived(
		data.managed.find((m) => page.url.pathname === `/maps/${m.mapId}`)?.name ?? data.name
	);
	// Which release runs, as the menu's last line
	const VERSION = [`Version ${__APP_VERSION__}`, __APP_REVISION__].filter(Boolean).join(' · ');
	let menu = $state<HTMLDetailsElement>();
	afterNavigate(() => menu?.removeAttribute('open'));
</script>

<svelte:window
	onclick={(e) => {
		if (menu?.open && !menu.contains(e.target as Node)) menu.open = false;
	}}
/>

<TopBar locale={data.locale} theme={data.theme} home="/">
	{#if data.name}
		<details class="menu" bind:this={menu}>
			<summary class="name" title={t.switchMap}>{current}</summary>
			<nav>
				<a href="/" aria-current={page.url.pathname === '/' ? 'page' : undefined}>
					{t.myMap} · {data.name}
				</a>
				{#each data.managed as person (person.mapId)}
					<a
						href="/maps/{person.mapId}"
						aria-current={page.url.pathname === `/maps/${person.mapId}` ? 'page' : undefined}
					>
						{person.name}
					</a>
				{/each}
				<hr />
				<a href="/people/new">{t.addPerson}</a>
				<a href="/name" title={t.changeName}>{t.yourName}</a>
				<hr />
				<span class="version">{VERSION}</span>
			</nav>
		</details>
	{/if}
	<!-- Your own sign-in; nobody else ever sees it -->
	<span class="user" class:named={data.name}>{data.user}</span>
	{#if !dev}
		<!-- Ends the Cloudflare Access session; a full reload, since the path is Cloudflare's, not the app's -->
		<a class="logout" href="/cdn-cgi/access/logout" data-sveltekit-reload>{t.logout}</a>
	{/if}
</TopBar>

<main>
	{@render children()}
</main>

<style>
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
	.version {
		padding: 0.25rem 0.6rem 0.15rem;
		font-size: 0.75rem;
		color: var(--muted);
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
</style>
