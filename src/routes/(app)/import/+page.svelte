<script lang="ts">
	import { goto } from '$app/navigation';
	import { country } from '#lib/countries.ts';
	import { CountryIndex } from '#lib/import/locate.ts';
	import type { GeoPoint } from '#lib/import/points.ts';
	import { propose, type Proposal } from '#lib/import/propose.ts';
	import { messages } from '#lib/i18n.ts';
	import { formatStay, type Places } from '#lib/stays.ts';
	import type { FeatureCollection } from 'geojson';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const t = $derived(messages[data.locale]);
	const back = $derived(data.person ? `/maps/${data.mapId}` : '/');

	type Source = 'photos' | 'timeline';
	interface Row extends Proposal {
		chosen: boolean;
	}

	let reading = $state<{ done: number; total: number } | null>(null);
	let source = $state<Source | null>(null);
	let rows = $state<Row[]>([]);
	let notes = $state<string[]>([]);
	let home = $state<string | undefined>();
	let places: Places = {};
	let problem = $state<string | null>(null);
	let saving = $state(false);

	const countries = $derived.by(() => {
		const groups = new Map<string, Row[]>();
		for (const row of rows) groups.set(row.country, [...(groups.get(row.country) ?? []), row]);
		return [...groups].sort(([a], [b]) =>
			(country(a)?.name[data.locale] ?? a).localeCompare(
				country(b)?.name[data.locale] ?? b,
				data.locale
			)
		);
	});
	const chosen = $derived(rows.filter((r) => r.chosen && !r.known));

	let shapes: Promise<CountryIndex> | undefined;
	const index = () =>
		(shapes ??= fetch('/countries.geojson')
			.then((r) => r.json() as Promise<FeatureCollection>)
			.then((c) => new CountryIndex(c)));

	/** Photos skip days, a timeline has every day: how many empty days still make one stay */
	const GAP: Record<Source, number> = { photos: 3, timeline: 1 };

	async function load(kind: Source, read: () => Promise<{ points: GeoPoint[]; notes: string[] }>) {
		problem = null;
		rows = [];
		notes = [];
		source = kind;
		reading = { done: 0, total: 0 };
		try {
			const [{ points, notes: found }, countryIndex] = await Promise.all([read(), index()]);
			const result = propose(points, countryIndex, data.stays, GAP[kind]);
			home = result.home;
			places = result.places;
			rows = result.stays.map((s) => ({ ...s, chosen: !s.known && s.country !== home }));
			notes = [...found, ...(result.unplaced > 0 ? [t.importAtSea(result.unplaced)] : [])];
			if (rows.length === 0) problem = t.importNothing;
		} catch (e) {
			problem =
				e instanceof Error && e.name === 'UnknownTimeline' ? t.importUnknownFile : t.importFailed;
		} finally {
			reading = null;
		}
	}

	async function pickPhotos(e: Event) {
		const files = [...((e.currentTarget as HTMLInputElement).files ?? [])];
		if (files.length === 0) return;
		await load('photos', async () => {
			const { readPhotos } = await import('#lib/import/photos.ts');
			const result = await readPhotos(files, (done, total) => (reading = { done, total }));
			const found = [];
			if (result.withoutLocation > 0) found.push(t.importNoLocation(result.withoutLocation));
			if (result.unreadable > 0) found.push(t.importUnreadable(result.unreadable));
			return { points: result.points, notes: found };
		});
	}

	async function pickTimeline(e: Event) {
		const file = (e.currentTarget as HTMLInputElement).files?.[0];
		if (!file) return;
		await load('timeline', async () => {
			const { readTimeline } = await import('#lib/import/timeline.ts');
			const { points } = readTimeline(JSON.parse(await file.text()));
			return { points, notes: [] };
		});
	}

	function chooseCountry(id: string, value: boolean) {
		for (const row of rows) if (row.country === id && !row.known) row.chosen = value;
	}

	async function save() {
		saving = true;
		problem = null;
		try {
			const response = await fetch('/api/stays', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					map: data.mapId,
					stays: chosen.map(({ country, from, to, place }) => ({ country, from, to, place })),
					// Where in each country most points were: for the ticked ones, and for home,
					// whose stays start unticked but which the journey keeps coming back to
					places: Object.fromEntries(
						Object.entries(places).filter(
							([id]) => id === home || chosen.some((r) => r.country === id)
						)
					)
				})
			});
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			await goto(back, { invalidateAll: true });
		} catch {
			problem = t.saveFailed;
			saving = false;
		}
	}
</script>

<div class="page">
	<div class="content">
		<a class="back" href={back}>{data.person ? t.backTo(data.person) : t.back}</a>
		<h1>{data.person ? t.importTitleFor(data.person) : t.importTitle}</h1>
		<p class="muted">{t.importIntro}</p>

		<div class="sources">
			<section class="card">
				<h2>{t.importPhotos}</h2>
				<p class="muted">{t.importPhotosHint}</p>
				<div class="pick">
					<label class="button">
						{t.importPickPhotos}
						<input
							type="file"
							multiple
							accept="image/*,.heic,.heif"
							onchange={pickPhotos}
							disabled={reading !== null}
						/>
					</label>
					<label class="button secondary">
						{t.importPickFolder}
						<input type="file" webkitdirectory onchange={pickPhotos} disabled={reading !== null} />
					</label>
				</div>
			</section>
			<section class="card">
				<h2>{t.importTimeline}</h2>
				<p class="muted">{t.importTimelineHint}</p>
				<details>
					<summary>{t.importTimelineHow}</summary>
					<ul>
						{#each t.importTimelineSteps as step (step)}
							<li>{step}</li>
						{/each}
					</ul>
				</details>
				<div class="pick">
					<label class="button">
						{t.importPickFile}
						<input
							type="file"
							accept=".json,application/json"
							onchange={pickTimeline}
							disabled={reading !== null}
						/>
					</label>
				</div>
			</section>
		</div>

		{#if reading}
			<p class="status" aria-live="polite">
				{reading.total > 0 ? t.importReading(reading.done, reading.total) : t.importWorking}
			</p>
		{/if}
		{#if problem}
			<p class="error">{problem}</p>
		{/if}

		{#if rows.length > 0}
			<section class="review">
				<h2>{t.importReview}</h2>
				<p class="muted">
					{t.importFound(rows.length, countries.length)}
					{#each notes as note (note)}
						<br />{note}
					{/each}
				</p>
				{#each countries as [id, stays] (id)}
					{@const open = stays.filter((s) => !s.known)}
					<fieldset class="card">
						<legend>
							<label class="country">
								<input
									type="checkbox"
									checked={open.length > 0 && open.every((s) => s.chosen)}
									indeterminate={open.some((s) => s.chosen) && !open.every((s) => s.chosen)}
									disabled={open.length === 0}
									onchange={(e) => chooseCountry(id, e.currentTarget.checked)}
								/>
								{country(id)?.name[data.locale] ?? id}
								{#if data.visits[id]}
									<span class="badge {data.visits[id]}">{t.status[data.visits[id]]}</span>
								{/if}
							</label>
						</legend>
						{#if id === home}
							<p class="muted home">{t.importHome}</p>
						{/if}
						<ul>
							{#each stays as stay (stay.from + stay.to)}
								<li>
									<label class:known={stay.known}>
										<input type="checkbox" bind:checked={stay.chosen} disabled={stay.known} />
										{formatStay(stay, data.locale)}
										<span class="muted">
											{stay.known
												? t.importKnown
												: source === 'photos'
													? t.importPhotoCount(stay.points)
													: t.importPointCount(stay.points)}
										</span>
									</label>
								</li>
							{/each}
						</ul>
					</fieldset>
				{/each}
				<div class="actions">
					<button onclick={save} disabled={saving || chosen.length === 0}>
						{t.importSave(chosen.length)}
					</button>
					<a class="button secondary" href={back}>{t.nameCancel}</a>
				</div>
			</section>
		{/if}
	</div>
</div>

<style>
	.page {
		height: 100%;
		overflow: auto;
		padding: 1.5rem var(--gutter) 3rem;
	}
	.content {
		max-width: 44rem;
		margin: 0 auto;
	}
	.back {
		font-size: 0.85rem;
		text-decoration: none;
	}
	h1 {
		margin: 0.4rem 0 0.4rem;
	}
	h2 {
		margin: 0 0 0.4rem;
	}
	.sources {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr));
		gap: 0.75rem;
		margin-top: 1rem;
	}
	.sources p {
		margin: 0 0 0.6rem;
		font-size: 0.9rem;
	}
	details {
		font-size: 0.9rem;
		margin-bottom: 0.6rem;
	}
	details ul {
		margin: 0.4rem 0 0;
		padding-left: 1.2rem;
	}
	.pick {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	/* The file inputs hide behind their labels, which look like buttons */
	.pick input {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
	}
	.pick label {
		position: relative;
	}
	.pick label:focus-within {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	.status,
	.error {
		margin: 1rem 0 0;
	}
	.review {
		margin-top: 1.5rem;
	}
	fieldset {
		margin: 0.6rem 0 0;
		padding: 0.5rem 0.9rem 0.7rem;
	}
	legend {
		padding: 0 0.3rem;
		font-weight: 600;
	}
	.country,
	li label {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.45rem;
	}
	.badge {
		font-size: 0.75rem;
		font-weight: 400;
		color: var(--surface);
		border-radius: 1rem;
		padding: 0 0.5rem;
	}
	.badge.visited {
		background: var(--visited);
	}
	.badge.lived {
		background: var(--lived);
	}
	.badge.wish {
		background: var(--wish);
	}
	.home {
		margin: 0.2rem 0 0.3rem;
		font-size: 0.85rem;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 0.9rem;
	}
	li {
		padding: 0.1rem 0;
	}
	li .muted {
		font-size: 0.8rem;
	}
	.known {
		color: var(--muted);
	}
	.actions {
		position: sticky;
		bottom: 0;
		display: flex;
		gap: 0.5rem;
		margin-top: 1rem;
		padding: 0.75rem 0;
		background: var(--bg);
	}
</style>
