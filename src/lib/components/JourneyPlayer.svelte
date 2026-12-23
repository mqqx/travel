<script lang="ts">
	import { KeepAwake } from '#lib/awake.ts';
	import type { Cities } from '#lib/cities.ts';
	import { country, flag, type Visits } from '#lib/countries.ts';
	import { bearing, type Padding, type Point } from '#lib/geo.ts';
	import { messages, type Locale } from '#lib/i18n.ts';
	import { pickGenre, type GenreId } from '#lib/genres.ts';
	import { Music } from '#lib/music.ts';
	import {
		along,
		inCities,
		legs,
		pathUpTo,
		type Leg,
		type Mode,
		type Places,
		type Stop
	} from '#lib/journey.ts';
	import { formatStay } from '#lib/stays.ts';
	import type { FeatureCollection } from 'geojson';
	import type { GeoJSONSource, Map as MapLibre, MapLibreEvent, Marker } from 'maplibre-gl';
	import { onDestroy } from 'svelte';

	interface Props {
		/** Where the journey goes, in order */
		route: Stop[];
		/** The map to play on, from `WorldMap.geography` */
		geography: () =>
			{ map: MapLibre; places: Places; cities: Promise<Cities>; padding: Padding } | undefined;
		/** Each country's mark, to colour it once the journey has got there */
		marks: Visits;
		locale: Locale;
		/** While playing, the marks of the countries reached so far; null otherwise */
		reached: Visits | null;
		/** Playing starts; the panel can make room */
		onstart?: () => void;
	}

	let { route, geography, marks, locale, reached = $bindable(), onstart }: Props = $props();

	const t = $derived(messages[locale]);

	const SOURCE = 'journey';
	const LAYERS = [
		'journey-glow',
		'journey-casing',
		'journey-car',
		'journey-plane',
		'journey-city-glow',
		'journey-city'
	];
	const SPEEDS = [1, 2, 4];
	const DWELL_MS = 900;
	const INTRO_MS = 1500;

	// Material Symbols (Apache 2.0): an airliner pointing up, a car seen from the front
	const ICONS: Record<Mode, string> = {
		plane:
			'<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg>',
		car: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/></svg>'
	};

	type Segment =
		| { kind: 'dwell'; leg: number; ms: number; zoom: number }
		| { kind: 'leg'; leg: number; ms: number; zoom: number; fromZoom: number };

	let open = $state(false);
	let paused = $state(false);
	let done = $state(false);
	let speed = $state(1);
	/** Music while it plays; turning it off is remembered on this device */
	let music = $state(true);
	const band = new Music();
	const awake = new KeepAwake();
	/** The genre the music is in: a new one each time the journey plays */
	let genreId = $state<GenreId>('ambient');
	const MUSIC_KEY = 'travel.journeyMusic';
	/** What the caption shows: the stop being reached and how far along the route it is */
	let current = $state<{ stop: Stop; mode: Mode | null; step: number; of: number } | null>(null);
	/** The play bar: where the clock is, how long it all takes, and when each stop is reached */
	let shown = $state(0);
	let total = $state(0);
	let arrivals = $state<number[]>([]);
	/** Held while the bar is dragged, so the clock doesn't run away under the finger */
	let scrubbing = false;
	/** The camera is still flying to the start, which the first frames must not cut short */
	let flyingIn = false;

	let map: MapLibre | undefined;
	let journey: Leg[] = [];
	let segments: Segment[] = [];
	let elapsed = 0;
	let rendered = -1;
	let last = 0;
	let frame = 0;
	let marker: Marker | undefined;
	let markerMode: Mode | null = null;
	let arrivedAt = -1;
	let padding: Padding = { top: 0, right: 0, bottom: 0, left: 0 };
	let firstZoom = 3;
	/** Counts plays and stops, so a play still loading notices it is no longer wanted */
	let attempts = 0;

	const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
	const wrap = ([lon, lat]: Point): Point => [((((lon + 180) % 360) + 360) % 360) - 180, lat];

	/** A zoom that shows a leg of this length around the plane or car in the middle. */
	function zoomFor(km: number): number {
		const container = map!.getContainer();
		const width = container.clientWidth - padding.left - padding.right;
		const height = container.clientHeight - padding.top - padding.bottom;
		const px = Math.max(Math.min(width, height), 120);
		const degrees = Math.max(km, 150) / 111;
		return Math.min(Math.max(Math.log2(((px / 2) * 360) / (512 * degrees)), 1.3), 6);
	}

	export async function play() {
		const geo = geography();
		if (!geo) return;
		stop();
		map = geo.map;
		// On a phone the top bar and panel make way while it plays, leaving the player at the top
		padding = phone() ? { top: 170, right: 30, bottom: 40, left: 30 } : geo.padding;
		// Before anything is awaited: browsers only let sound start right from a click
		music = readMusic();
		const genre = pickGenre(band.genre.id);
		genreId = genre.id;
		if (music) band.start(genre);
		fullscreen(true);

		const attempt = ++attempts;
		const [cities, { Marker }] = await Promise.all([geo.cities, import('maplibre-gl')]);
		// Closed, or played again, while the cities were loading
		if (attempt !== attempts) return;
		journey = legs(inCities(route, cities), geo.places);
		if (journey.length === 0) return stop();

		const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
		let zoom = (firstZoom = zoomFor(journey[0].km));
		segments = [{ kind: 'dwell', leg: -1, ms: INTRO_MS + DWELL_MS, zoom }];
		journey.forEach((leg, i) => {
			const next = zoomFor(leg.km);
			const ms = reduced ? 0 : leg.mode === 'car' ? 1400 : 1600 + Math.min(leg.km / 4, 2400);
			segments.push({ kind: 'leg', leg: i, ms, zoom: next, fromZoom: zoom });
			segments.push({ kind: 'dwell', leg: i, ms: DWELL_MS, zoom: next });
			zoom = next;
		});
		let clock = 0;
		const stopsAt: number[] = [];
		for (const segment of segments) {
			if (segment.kind === 'dwell') stopsAt.push(clock);
			clock += segment.ms;
		}
		arrivals = stopsAt;
		total = clock;

		const element = document.createElement('div');
		element.className = 'journey-vehicle';
		marker = new Marker({ element, rotationAlignment: 'map', pitchAlignment: 'map' });
		markerMode = null;

		map.on('movestart', interrupt);
		const start = journey[0].path[0];
		map.flyTo({ center: wrap(start), zoom: firstZoom, padding, duration: reduced ? 0 : INTRO_MS });

		elapsed = 0;
		rendered = arrivedAt = -1;
		paused = done = false;
		flyingIn = !reduced;
		open = true;
		onstart?.();
		last = performance.now();
		frame = requestAnimationFrame(tick);
	}

	/** Dragging the map pauses, so the person can look around. */
	function interrupt(e: MapLibreEvent) {
		if ((e as MapLibreEvent & { originalEvent?: Event }).originalEvent && !done && !paused) {
			paused = true;
			band.stop();
		}
	}

	function tick(now: number) {
		if (!paused && !done && !scrubbing) elapsed = Math.min(elapsed + (now - last) * speed, total);
		last = now;
		const missing = !map!.getSource(SOURCE);
		if (missing || elapsed !== rendered) render(missing);
		if (elapsed >= total && !done) {
			done = true;
			band.stop(4);
		}
		frame = requestAnimationFrame(tick);
	}

	function render(fresh: boolean) {
		if (!map) return;
		if (fresh) addLayers();
		rendered = shown = elapsed;
		if (elapsed >= INTRO_MS) flyingIn = false;

		// Find the segment the clock is in
		let start = 0;
		let index = segments.length - 1;
		for (let i = 0; i < segments.length; i++) {
			if (elapsed < start + segments[i].ms || i === segments.length - 1) {
				index = i;
				break;
			}
			start += segments[i].ms;
		}
		const segment = segments[index];
		const progress = segment.ms > 0 ? Math.min((elapsed - start) / segment.ms, 1) : 1;
		const flying = segment.kind === 'leg';
		const fraction = flying ? ease(progress) : 1;
		const legIndex = segment.leg;

		// The trail: every leg done, and the one under way up to the plane or car
		const features: FeatureCollection['features'] = [];
		const lastLeg = flying ? legIndex : legIndex + 1;
		for (let i = 0; i < Math.min(lastLeg, journey.length); i++) {
			features.push(lineOf(journey[i].path, journey[i].mode));
		}
		if (flying)
			features.push(lineOf(pathUpTo(journey[legIndex].path, fraction), journey[legIndex].mode));
		const reachedLegs = journey.slice(0, flying && progress < 1 ? legIndex : legIndex + 1);
		for (const point of [journey[0].path[0], ...reachedLegs.map((l) => l.path.at(-1)!)])
			features.push({
				type: 'Feature',
				properties: { city: true },
				geometry: { type: 'Point', coordinates: point }
			});
		(map.getSource(SOURCE) as GeoJSONSource).setData({ type: 'FeatureCollection', features });

		// Where the vehicle is, and which one
		const leg = legIndex >= 0 ? journey[legIndex] : undefined;
		const position = leg ? along(leg.path, fraction) : journey[0].path[0];
		const mode = leg?.mode ?? journey[0].mode;
		if (marker) {
			if (mode !== markerMode) {
				marker.getElement().innerHTML = ICONS[mode];
				marker.getElement().dataset.mode = mode;
				markerMode = mode;
			}
			marker.setLngLat(wrap(position));
			if (mode === 'plane' && leg) {
				const ahead = along(leg.path, Math.min(fraction + 0.02, 1));
				const behind = along(leg.path, Math.max(fraction - 0.02, 0));
				marker.setRotation(bearing(behind, ahead));
			} else marker.setRotation(0);
			if (!marker.getElement().isConnected) marker.addTo(map);
		}

		// The camera follows, once it has flown to the start
		if (flying) {
			const zoom =
				segment.fromZoom + (segment.zoom - segment.fromZoom) * ease(Math.min(progress / 0.35, 1));
			map.jumpTo({ center: wrap(position), zoom, padding });
		} else if (!flyingIn) map.jumpTo({ center: wrap(position), zoom: segment.zoom, padding });

		// The countries reached so far, coloured as on the map; only on arriving, not every frame
		const arrived = legIndex + (flying && progress < 1 ? 0 : 1);
		const stop = flying ? journey[legIndex].to : (leg?.to ?? journey[0].from);
		if (current?.stop !== stop || current.mode !== (flying ? mode : null))
			current = { stop, mode: flying ? mode : null, step: legIndex + 2, of: journey.length + 1 };
		if (arrived !== arrivedAt) {
			arrivedAt = arrived;
			const countries = [
				journey[0].from.country,
				...journey.slice(0, arrived).map((l) => l.to.country)
			];
			reached = Object.fromEntries(countries.map((id) => [id, marks[id] ?? 'visited']));
		}
	}

	const lineOf = (path: Point[], mode: Mode) => ({
		type: 'Feature' as const,
		properties: { mode },
		geometry: { type: 'LineString' as const, coordinates: path }
	});

	function addLayers() {
		if (!map) return;
		const css = getComputedStyle(document.documentElement);
		const accent = css.getPropertyValue('--accent').trim();
		const halo = css.getPropertyValue('--surface').trim();
		map.addSource(SOURCE, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
		const layout = { 'line-cap': 'round', 'line-join': 'round' } as const;
		map.addLayer({
			id: 'journey-glow',
			type: 'line',
			source: SOURCE,
			layout,
			paint: { 'line-color': accent, 'line-width': 16, 'line-blur': 14, 'line-opacity': 0.75 }
		});
		map.addLayer({
			id: 'journey-casing',
			type: 'line',
			source: SOURCE,
			layout,
			paint: { 'line-color': halo, 'line-width': 6, 'line-opacity': 0.7 }
		});
		map.addLayer({
			id: 'journey-car',
			type: 'line',
			source: SOURCE,
			filter: ['==', ['get', 'mode'], 'car'],
			layout,
			paint: { 'line-color': accent, 'line-width': 3 }
		});
		map.addLayer({
			id: 'journey-plane',
			type: 'line',
			source: SOURCE,
			filter: ['==', ['get', 'mode'], 'plane'],
			layout,
			paint: { 'line-color': accent, 'line-width': 2.5, 'line-dasharray': [1.5, 2] }
		});
		const cities = ['==', ['get', 'city'], true] as never;
		map.addLayer({
			id: 'journey-city-glow',
			type: 'circle',
			source: SOURCE,
			filter: cities,
			paint: { 'circle-color': accent, 'circle-radius': 14, 'circle-blur': 1 }
		});
		map.addLayer({
			id: 'journey-city',
			type: 'circle',
			source: SOURCE,
			filter: cities,
			paint: {
				'circle-color': halo,
				'circle-radius': 3.5,
				'circle-stroke-color': accent,
				'circle-stroke-width': 2
			}
		});
	}

	/** Takes the journey off the map and shows the marks again. */
	export function stop() {
		attempts++;
		// Also runs when the server renders the page, which has no animation frames
		if (frame) cancelAnimationFrame(frame);
		frame = 0;
		band.stop();
		awake.off();
		fullscreen(false);
		marker?.remove();
		marker = undefined;
		if (map) {
			map.off('movestart', interrupt);
			for (const layer of LAYERS) if (map.getLayer(layer)) map.removeLayer(layer);
			if (map.getSource(SOURCE)) map.removeSource(SOURCE);
		}
		open = false;
		current = null;
		reached = null;
	}

	function toggle() {
		if (done) {
			elapsed = 0;
			arrivedAt = -1;
			done = false;
			paused = false;
			map?.flyTo({
				center: wrap(journey[0].path[0]),
				zoom: firstZoom,
				padding,
				duration: INTRO_MS
			});
			if (music) band.start();
		} else {
			paused = !paused;
			if (paused) band.stop();
			else if (music) band.start();
		}
	}

	/** Jumps to a moment on the bar; a finished journey stays paused there. */
	function seek(ms: number) {
		elapsed = Math.min(Math.max(ms, 0), total);
		flyingIn = false;
		if (done && elapsed < total) {
			done = false;
			paused = true;
		}
	}

	/** The arrow keys go from stop to stop rather than a millisecond at a time. */
	function step(e: KeyboardEvent) {
		const next = arrivals.find((at) => at > elapsed + 1);
		// Just after arriving, back means the stop before, not this one again
		const previous = arrivals.findLast((at) => at < elapsed - 1500) ?? 0;
		const target =
			e.key === 'ArrowRight' || e.key === 'ArrowUp'
				? (next ?? total)
				: e.key === 'ArrowLeft' || e.key === 'ArrowDown'
					? previous
					: e.key === 'Home'
						? 0
						: e.key === 'End'
							? total
							: undefined;
		if (target === undefined) return;
		e.preventDefault();
		seek(target);
	}

	const phone = () => matchMedia('(max-width: 640px)').matches;

	/**
	 * A phone plays the journey full screen where the browser lets a page do that (Android); an
	 * iPhone doesn't, for anything but a video, so there only the app's own bars make way.
	 */
	function fullscreen(on: boolean) {
		if (typeof document === 'undefined') return;
		if (on && phone() && document.fullscreenEnabled && !document.fullscreenElement)
			document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
		else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
	}

	// While the player is open, the top bar and the panel make way on a phone (their own CSS)
	$effect(() => {
		document.documentElement.classList.toggle('journey-open', open);
		return () => document.documentElement.classList.remove('journey-open');
	});

	/** Crossfades into another genre. */
	function shuffle() {
		const genre = pickGenre(genreId);
		genreId = genre.id;
		band.switchTo(genre);
	}

	function readMusic(): boolean {
		try {
			return localStorage.getItem(MUSIC_KEY) !== 'off';
		} catch {
			return true;
		}
	}

	function toggleMusic() {
		music = !music;
		try {
			localStorage.setItem(MUSIC_KEY, music ? 'on' : 'off');
		} catch {
			// Only a preference: next time simply starts with music again
		}
		if (music && !paused && !done) band.start();
		else band.stop(0.5);
	}

	// The screen stays on while the journey plays, and may sleep once it pauses or ends
	$effect(() => {
		if (open && !paused && !done) awake.on();
		else awake.off();
	});

	onDestroy(stop);
</script>

<svelte:window
	onpointerup={() => (scrubbing = false)}
	onpointercancel={() => (scrubbing = false)}
/>

{#if open && current}
	{@const land = country(current.stop.country)?.name[locale] ?? current.stop.country}
	{@const city = current.stop.city?.name[locale]}
	{@const name = [city === land ? undefined : city, land].filter(Boolean).join(', ')}
	{@const day = current.stop.day}
	{@const when = day ? formatStay({ from: day, to: day }, locale) : ''}
	<div class="player card" role="group" aria-label={t.journeyTitle}>
		<p class="caption" aria-live="polite">
			<span class="step">{current.step}/{current.of}</span>
			<strong>{flag(current.stop.country)} {name}</strong>
			<span class="muted">
				{[current.mode && t.journeyBy[current.mode], when].filter(Boolean).join(' · ')}
			</span>
		</p>
		<div class="bar">
			{#if arrivals.length <= 80}
				{#each arrivals as at (at)}
					<!-- The thumb (about 16px) never leaves the track, so its middle runs 8px in from each end -->
					<span class="tick" style:left="calc(8px + (100% - 16px) * {at / total})"></span>
				{/each}
			{/if}
			<input
				type="range"
				min="0"
				max={total}
				step="any"
				value={shown}
				aria-label={t.journeyProgress}
				aria-valuetext={[name, when].filter(Boolean).join(', ')}
				oninput={(e) => seek(Number(e.currentTarget.value))}
				onpointerdown={() => (scrubbing = true)}
				onkeydown={step}
			/>
		</div>
		{#if music}
			<button class="genre" onclick={shuffle} aria-label={t.journeyGenre(t.genres[genreId])}>
				♪ {t.genres[genreId]} <span aria-hidden="true">⤮</span>
			</button>
		{/if}
		<div class="controls">
			<button
				class="secondary"
				onclick={toggle}
				aria-label={done ? t.journeyAgain : paused ? t.journeyResume : t.journeyPause}
			>
				{done ? '↺' : paused ? '▶' : '❚❚'}
			</button>
			<button
				class="secondary"
				onclick={() => (speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])}
				aria-label={t.journeySpeed}
			>
				{speed}×
			</button>
			<button
				class="secondary"
				onclick={toggleMusic}
				aria-label={t.journeyMusic}
				aria-pressed={music}
			>
				<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
					<path
						d={music
							? 'M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z'
							: 'M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z'}
					/>
				</svg>
			</button>
			<button class="secondary" onclick={stop} aria-label={t.close}>×</button>
		</div>
	</div>
{/if}

<style>
	.player {
		position: absolute;
		z-index: 2;
		left: calc(50% + 10rem);
		bottom: 2.5rem;
		transform: translateX(-50%);
		display: grid;
		grid-template-columns: 1fr auto;
		grid-template-areas: 'caption controls' 'bar bar' 'genre genre';
		align-items: center;
		gap: 0.3rem 0.75rem;
		width: min(32rem, calc(100% - 23rem));
		padding: 0.5rem 0.6rem 0.4rem 0.9rem;
		box-shadow: 0 4px 18px rgb(0 0 0 / 0.18);
	}
	.genre {
		grid-area: genre;
		justify-self: start;
		padding: 0;
		background: none;
		border: none;
		color: var(--muted);
		font-size: 0.8rem;
	}
	.genre:hover {
		color: var(--accent);
	}
	.bar {
		grid-area: bar;
		position: relative;
		display: flex;
		align-items: center;
	}
	.bar input {
		width: 100%;
		margin: 0;
		accent-color: var(--accent);
		cursor: pointer;
	}
	/* A stop on the way: a notch under the bar's track */
	.tick {
		position: absolute;
		top: 50%;
		width: 2px;
		height: 0.7rem;
		margin-left: -1px;
		transform: translateY(-50%);
		border-radius: 1px;
		background: var(--line);
		pointer-events: none;
	}
	.caption {
		grid-area: caption;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 0.5rem;
		margin: 0;
		min-width: 0;
	}
	.step {
		color: var(--muted);
		font-size: 0.8rem;
		font-variant-numeric: tabular-nums;
	}
	.caption .muted {
		font-size: 0.85rem;
	}
	.controls {
		grid-area: controls;
		display: flex;
		gap: 0.3rem;
		flex-shrink: 0;
	}
	.controls svg {
		display: block;
		margin: auto;
		fill: currentColor;
	}
	.controls button {
		min-width: 2.2rem;
		padding: 0.25rem 0.5rem;
		font-variant-numeric: tabular-nums;
	}
	/* On a phone the player sits at the top, left of the map buttons */
	@media (max-width: 640px) {
		.player {
			left: 0.75rem;
			right: 3.5rem;
			bottom: auto;
			top: 0.75rem;
			transform: none;
			width: auto;
		}
	}
	:global(.journey-vehicle) {
		display: grid;
		place-items: center;
		color: var(--accent);
		pointer-events: none;
	}
	:global(.journey-vehicle svg) {
		fill: currentColor;
		stroke: var(--surface);
		stroke-width: 1.2;
		paint-order: stroke;
		filter: drop-shadow(0 1px 2px rgb(0 0 0 / 0.35));
	}
</style>
