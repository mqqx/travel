<script lang="ts">
	import 'maplibre-gl/dist/maplibre-gl.css';
	// MapLibre finds its worker next to its own module, which Vite moves when it bundles it
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
	import { largestBox, type Box } from '#lib/geo.ts';
	import type { Locale } from '#lib/i18n.ts';
	import type { FeatureCollection } from 'geojson';
	import type {
		GeoJSONSourceSpecification,
		Map as MapLibre,
		ProjectionSpecification
	} from 'maplibre-gl';
	import { onMount } from 'svelte';

	interface Props {
		/** A key per coloured country, e.g. its status */
		marks: Record<string, string>;
		/** The keys marks use; each is coloured by the CSS variable of its name (`--visited`) */
		keys: readonly string[];
		selected: string | null;
		locale: Locale;
		onselect: (id: string | null) => void;
	}

	let { marks, keys, selected, locale, onselect }: Props = $props();

	// Free vector tiles, no key: https://openfreemap.org
	const STYLE = {
		light: 'https://tiles.openfreemap.org/styles/positron',
		dark: 'https://tiles.openfreemap.org/styles/dark'
	};
	const SOURCE = 'countries';

	let container: HTMLDivElement;
	let map: MapLibre | undefined = $state();
	let shapes: GeoJSONSourceSpecification['data'] | undefined;
	// Where to fly to per country
	const bounds = new Map<string, Box>();
	// Bumped on every style load, so the effects below re-apply what a new style forgot
	let styleVersion = $state(0);
	let hovered: string | null = null;

	const dark = () =>
		document.documentElement.dataset.theme === 'dark' ||
		(document.documentElement.dataset.theme !== 'light' &&
			matchMedia('(prefers-color-scheme: dark)').matches);

	const color = (name: string) =>
		getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();

	const status = ['coalesce', ['feature-state', 'status'], ''];

	const fillColor = () => [
		'match',
		status,
		...keys.flatMap((key) => [key, color(key)]),
		dark() ? '#ffffff' : '#000000'
	];

	/** Place names in the page's language where OpenStreetMap has one; roads and house numbers stay. */
	function localizeLabels() {
		if (!map) return;
		for (const layer of map.getStyle().layers) {
			if (layer.type !== 'symbol') continue;
			const field = map.getLayoutProperty(layer.id, 'text-field');
			if (field && JSON.stringify(field).includes('"name')) {
				map.setLayoutProperty(layer.id, 'text-field', [
					'coalesce',
					['get', `name:${locale}`],
					['get', 'name:latin'],
					['get', 'name']
				]);
			}
		}
	}

	function addCountries() {
		if (!map || !shapes) return;
		// Below the first label layer, so place names stay readable on top of the colours
		const labels = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
		const hover = ['boolean', ['feature-state', 'hover'], false];
		map.addSource(SOURCE, { type: 'geojson', data: shapes, promoteId: 'id' });
		map.addLayer(
			{
				id: 'country-fill',
				type: 'fill',
				source: SOURCE,
				paint: {
					'fill-color': fillColor(),
					'fill-opacity': [
						'case',
						['!=', status, ''],
						['case', hover, 0.85, 0.6],
						['case', hover, 0.12, 0]
					]
				} as never
			},
			labels
		);
		map.addLayer(
			{
				id: 'country-selected',
				type: 'line',
				source: SOURCE,
				paint: {
					'line-color': dark() ? '#ffffff' : '#1d1d1b',
					'line-width': 2,
					'line-opacity': ['case', ['boolean', ['feature-state', 'selected'], false], 1, 0]
				} as never
			},
			labels
		);
		styleVersion++;
	}

	function applyTheme() {
		if (!map) return;
		// A new style drops the projection, sources and layers; keep the projection the person chose
		const projection: ProjectionSpecification = map.getProjection() ?? { type: 'globe' };
		map.once('style.load', () => {
			map?.setProjection(projection);
			addCountries();
		});
		map.setStyle(dark() ? STYLE.dark : STYLE.light);
	}

	/** Moves the camera to a country. */
	export function flyTo(id: string) {
		const box = bounds.get(id);
		if (!map || !box) return;
		// Keep the country clear of the panel: on the left on a wide screen, at the bottom on a phone
		const wide = container.clientWidth > 640;
		const padding = wide
			? { top: 60, right: 60, bottom: 60, left: 380 }
			: { top: 40, right: 30, bottom: container.clientHeight * 0.5, left: 30 };
		map.fitBounds(box, { padding, maxZoom: 5.5 });
	}

	onMount(() => {
		let disposed = false;
		const media = matchMedia('(prefers-color-scheme: dark)');
		const theme = new MutationObserver(applyTheme);

		(async () => {
			// maplibre touches window on import, so it can only load in the browser
			const [{ Map, NavigationControl, GlobeControl, setWorkerUrl }, response] = await Promise.all([
				import('maplibre-gl'),
				fetch('/countries.geojson')
			]);
			const collection = (await response.json()) as FeatureCollection;
			if (disposed) return;
			shapes = collection;
			for (const feature of collection.features) {
				bounds.set(String(feature.properties?.id), largestBox(feature.geometry));
			}

			setWorkerUrl(workerUrl);
			map = new Map({
				container,
				style: dark() ? STYLE.dark : STYLE.light,
				center: [10, 35],
				zoom: 1.9,
				attributionControl: { compact: true }
			});
			map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
			map.addControl(new GlobeControl(), 'top-right');
			map.once('style.load', () => {
				map?.setProjection({ type: 'globe' });
				addCountries();
			});

			map.on('click', (e) => {
				const hit = map?.queryRenderedFeatures(e.point, { layers: ['country-fill'] })[0];
				onselect(hit ? String(hit.properties.id) : null);
			});
			map.on('mousemove', 'country-fill', (e) => {
				const id = e.features?.[0] ? String(e.features[0].properties.id) : null;
				if (id === hovered) return;
				setState(hovered, { hover: false });
				hovered = id;
				setState(hovered, { hover: true });
				map!.getCanvas().style.cursor = 'pointer';
			});
			map.on('mouseleave', 'country-fill', () => {
				setState(hovered, { hover: false });
				hovered = null;
				map!.getCanvas().style.cursor = '';
			});

			media.addEventListener('change', applyTheme);
			theme.observe(document.documentElement, { attributeFilter: ['data-theme'] });
		})();

		return () => {
			disposed = true;
			media.removeEventListener('change', applyTheme);
			theme.disconnect();
			map?.remove();
		};
	});

	function setState(id: string | null, state: Record<string, unknown>) {
		if (id && map?.getSource(SOURCE)) map.setFeatureState({ source: SOURCE, id }, state);
	}

	// Countries whose state this component set, so a removed status can be cleared again
	let painted = new Set<string>();

	$effect(() => {
		void styleVersion;
		if (!map?.getSource(SOURCE)) return;
		for (const id of painted) if (!(id in marks)) setState(id, { status: null });
		for (const [id, mark] of Object.entries(marks)) setState(id, { status: mark });
		painted = new Set(Object.keys(marks));
	});

	$effect(() => {
		void styleVersion;
		void keys;
		if (map?.getLayer('country-fill'))
			map.setPaintProperty('country-fill', 'fill-color', fillColor() as never);
	});

	$effect(() => {
		void styleVersion;
		void locale;
		// Only once a style has loaded, which the countries source marks
		if (map?.getSource(SOURCE)) localizeLabels();
	});

	let outlined: string | null = null;

	$effect(() => {
		void styleVersion;
		if (!map?.getSource(SOURCE)) return;
		setState(outlined, { selected: false });
		outlined = selected;
		setState(outlined, { selected: true });
	});
</script>

<div class="map" bind:this={container}></div>

<style>
	.map {
		position: absolute;
		inset: 0;
	}
</style>
