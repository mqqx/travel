<script lang="ts">
	import { page } from '$app/state';
	import { messages, type Locale } from '#lib/i18n.ts';
	import { SHARE_DAYS, type ShareDays, type ShareLink, type ShareLinks } from '#lib/journey.ts';

	interface Props {
		mapId: number;
		initial: ShareLinks;
		locale: Locale;
	}

	/** Links that show the journey to anyone, with or without the dates, until shared no more. */
	let { mapId, initial, locale }: Props = $props();

	const t = $derived(messages[locale]);

	// svelte-ignore state_referenced_locally
	let links = $state<ShareLinks>({ ...initial });
	let busy = $state(false);
	let copied = $state<boolean | null>(null);
	let problem = $state<string | null>(null);
	/** How long a new link works */
	let days = $state<ShareDays>(7);

	const KINDS = [
		{ dates: true, key: 'withDates' },
		{ dates: false, key: 'withoutDates' }
	] as const;

	const urlOf = (token: string) => `${page.url.origin}/share/${token}`;

	/** When a link stops working, in the viewer's time; the server keeps it in UTC. */
	const formatExpiry = (expires: string) =>
		new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
			new Date(`${expires.replace(' ', 'T')}Z`)
		);

	async function change(dates: boolean, method: 'PUT' | 'DELETE') {
		problem = null;
		busy = true;
		try {
			const response = await fetch('/api/shares', {
				method,
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ map: mapId, dates, days })
			});
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			links[dates ? 'withDates' : 'withoutDates'] =
				method === 'PUT' ? ((await response.json()) as ShareLink) : null;
		} catch {
			problem = t.saveFailed;
		} finally {
			busy = false;
		}
	}

	async function copy(dates: boolean, token: string) {
		try {
			await navigator.clipboard.writeText(urlOf(token));
			copied = dates;
			setTimeout(() => (copied = null), 1500);
		} catch {
			// No clipboard (an old browser, or not allowed): the link can still be selected
		}
	}
</script>

<details class="share">
	<summary>{t.shareTitle}</summary>
	<p class="muted intro">{t.shareIntro}</p>
	{#each KINDS as { dates, key } (key)}
		{@const link = links[key]}
		<div class="kind">
			<span class="label">{dates ? t.shareWithDates : t.shareWithoutDates}</span>
			{#if link}
				<input
					readonly
					value={urlOf(link.token)}
					aria-label={t.shareLink(dates)}
					onfocus={(e) => e.currentTarget.select()}
				/>
				<span class="muted expiry">
					{link.expires ? t.shareUntil(formatExpiry(link.expires)) : t.shareKept}
				</span>
				<div class="actions">
					<button class="secondary" onclick={() => copy(dates, link.token)}>
						{copied === dates ? t.shareCopied : t.shareCopy}
					</button>
					<button class="secondary" disabled={busy} onclick={() => change(dates, 'DELETE')}>
						{t.shareStop}
					</button>
				</div>
			{:else}
				<div class="actions">
					<button class="secondary" disabled={busy} onclick={() => change(dates, 'PUT')}>
						{t.shareCreate}
					</button>
				</div>
			{/if}
		</div>
	{/each}
	{#if !links.withDates || !links.withoutDates}
		<label class="days">
			{t.shareFor}
			<select bind:value={days}>
				{#each SHARE_DAYS as option (option)}
					<option value={option}>{t.shareDays(option)}</option>
				{/each}
			</select>
		</label>
	{/if}
	{#if problem}
		<p class="error" role="alert">{problem}</p>
	{/if}
</details>

<style>
	.share {
		margin-top: 0.6rem;
		font-size: 0.9rem;
	}
	summary {
		cursor: pointer;
		color: var(--accent);
	}
	.intro {
		margin: 0.4rem 0 0.2rem;
		font-size: 0.85rem;
	}
	.kind {
		display: grid;
		gap: 0.3rem;
		margin-top: 0.6rem;
	}
	.label {
		font-weight: 600;
	}
	.kind input {
		width: 100%;
		font-size: 0.8rem;
	}
	.actions {
		display: flex;
		gap: 0.4rem;
	}
	.actions button {
		padding: 0.2rem 0.6rem;
		font-size: 0.85rem;
	}
	.expiry {
		font-size: 0.8rem;
	}
	.days {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		margin-top: 0.6rem;
	}
	.error {
		margin: 0.6rem 0 0;
	}
</style>
