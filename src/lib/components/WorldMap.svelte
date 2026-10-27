<script lang="ts">
	import 'maplibre-gl/dist/maplibre-gl.css';
	// MapLibre finds its worker next to its own module, which Vite moves when it bundles it
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
	import StyleChoice from '#lib/components/StyleChoice.svelte';
	import { centre, largestBox, neighbours, type Box, type Padding, type Point } from '#lib/geo.ts';
	import { messages, type Locale } from '#lib/i18n.ts';
	import type { Places } from '#lib/journey.ts';
	import type { MapStyle } from '#lib/styles.ts';
	import type { FeatureCollection } from 'geojson';
	import type {
		GeoJSONSourceSpecification,
		IControl,
		Map as MapLibre,
		ProjectionSpecification,
		RasterSourceSpecification,
		SkySpecification,
		StyleSpecification
	} from 'maplibre-gl';
	import { onMount } from 'svelte';

	interface Props {
		/** A key per coloured country, e.g. its status */
		marks: Record<string, string>;
		/** The keys marks use; each is coloured by the CSS variable of its name (`--visited`) */
		keys: readonly string[];
		selected: string | null;
		locale: Locale;
		/** The look the person picked; switching it here saves it for them */
		mapStyle: MapStyle;
		/** False where nobody signed in: switching the look then only lasts until the page closes */
		saveStyle?: boolean;
		onselect: (id: string | null) => void;
		/** The person starts moving the map (not the camera flying to a country) */
		onmove?: () => void;
	}

	let {
		marks,
		keys,
		selected,
		locale,
		mapStyle,
		saveStyle = true,
		onselect,
		onmove
	}: Props = $props();

	const t = $derived(messages[locale]);

	// Free vector tiles, no key: https://openfreemap.org
	const STYLE = {
		light: 'https://tiles.openfreemap.org/styles/positron',
		dark: 'https://tiles.openfreemap.org/styles/dark',
		colorful: 'https://tiles.openfreemap.org/styles/liberty'
	};
	// A cloud-free photo of the Earth, free for non-commercial use with this credit:
	// https://cloudless.eox.at/documentation/license
	const SATELLITE: RasterSourceSpecification = {
		type: 'raster',
		tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg'],
		tileSize: 256,
		maxzoom: 15,
		attribution:
			'<a href="https://cloudless.eox.at" target="_blank">EOxCloudless</a> by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)'
	};
	// The glow of the atmosphere around the globe, gone once zoomed in to a flat map
	const SKY: SkySpecification = {
		'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0]
	};
	const SOURCE = 'countries';

	// svelte-ignore state_referenced_locally
	let style = $state<MapStyle>(mapStyle);
	let picking = $state(false);
	let picker: { top: number; right: number } = $state({ top: 0, right: 0 });

	let container: HTMLDivElement;
	let map: MapLibre | undefined = $state();
	let shapes: GeoJSONSourceSpecification['data'] | undefined;
	// Where to fly to per country
	const bounds = new Map<string, Box>();
	// Where the journey lands per country; worked out on its first play
	let places: Places | undefined;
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

	/** The photo underneath, with borders and place names of the colourful style on top. */
	const satellite = (next: StyleSpecification): StyleSpecification => ({
		...next,
		sources: { ...next.sources, satellite: SATELLITE },
		layers: [
			{ id: 'satellite', type: 'raster', source: 'satellite' },
			...next.layers.filter((l) => /^(boundary|label_|water_name)/.test(l.id))
		]
	});

	function addCountries() {
		if (!map || !shapes) return;
		// On the photo a country gets a lighter wash, so the landscape shows through; on both
		// detailed looks an outline keeps a marked country's border from drowning in its colour
		const photo = style === 'satellite';
		const outlined = style !== 'plain';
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
						photo ? ['case', hover, 0.75, 0.5] : ['case', hover, 0.85, 0.6],
						['case', hover, 0.12, 0]
					]
				} as never
			},
			labels
		);
		if (outlined) {
			map.addLayer(
				{
					id: 'country-outline',
					type: 'line',
					source: SOURCE,
					paint: {
						'line-color': fillColor(),
						'line-width': photo ? 2 : 1.5,
						'line-opacity': ['case', ['!=', status, ''], 1, 0]
					} as never
				},
				labels
			);
		}
		map.addLayer(
			{
				id: 'country-selected',
				type: 'line',
				source: SOURCE,
				paint: {
					'line-color': dark() || photo ? '#ffffff' : '#1d1d1b',
					'line-width': 2,
					'line-opacity': ['case', ['boolean', ['feature-state', 'selected'], false], 1, 0]
				} as never
			},
			labels
		);
		styleVersion++;
	}

	function applyStyle() {
		if (!map) return;
		// A new style drops the projection, sources and layers; keep the projection the person chose
		const projection: ProjectionSpecification = map.getProjection() ?? { type: 'globe' };
		map.once('style.load', () => {
			map?.setProjection(projection);
			map?.setSky(SKY);
			addCountries();
		});
		if (style === 'satellite') {
			map.setStyle(STYLE.colorful, { diff: false, transformStyle: (_, next) => satellite(next) });
		} else {
			const url = style === 'colorful' ? STYLE.colorful : dark() ? STYLE.dark : STYLE.light;
			map.setStyle(url, { diff: false });
		}
	}

	function pickStyle(next: MapStyle) {
		style = next;
		applyStyle();
		if (!saveStyle) return;
		// Only a preference: if saving fails, the next visit simply shows the old look
		void fetch('/api/style', {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ style: next })
		}).catch(() => {});
	}

	/** The map button that opens the style choice, below the globe button. */
	class StyleControl implements IControl {
		#box = document.createElement('div');

		onAdd() {
			this.#box.className = 'maplibregl-ctrl maplibregl-ctrl-group';
			const button = document.createElement('button');
			button.type = 'button';
			button.className = 'style-button';
			button.title = button.ariaLabel = t.mapStyle;
			// A stack of layers
			button.innerHTML =
				'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 8l10 5 10-5-10-5Z"/><path d="m2 13 10 5 10-5"/></svg>';
			button.addEventListener('click', (e) => {
				e.stopPropagation();
				const r = button.getBoundingClientRect();
				const c = container.getBoundingClientRect();
				picker = { top: r.top - c.top, right: c.right - r.left + 8 };
				picking = !picking;
			});
			this.#box.append(button);
			return this.#box;
		}

		onRemove() {
			this.#box.remove();
		}
	}

	/** Keeps what the camera shows clear of the panel: on the left on a wide screen, at the bottom on a phone. */
	function padding(): Padding {
		return container.clientWidth > 640
			? { top: 60, right: 60, bottom: 60, left: 380 }
			: { top: 40, right: 30, bottom: container.clientHeight * 0.5, left: 30 };
	}

	/** Moves the camera to a country. */
	export function flyTo(id: string) {
		const box = bounds.get(id);
		if (!map || !box) return;
		map.fitBounds(box, { padding: padding(), maxZoom: 5.5 });
	}

	/** The map and where the countries are, for playing a journey; undefined until loaded. */
	export function geography(): { map: MapLibre; places: Places; padding: Padding } | undefined {
		if (!map || !shapes) return undefined;
		if (!places) {
			const collection = shapes as FeatureCollection;
			const centres = new Map<string, Point>();
			for (const feature of collection.features) {
				const point = centre(feature.geometry);
				if (point) centres.set(String(feature.properties?.id), point);
			}
			places = { centres, neighbours: neighbours(collection) };
		}
		return { map, places, padding: padding() };
	}

	onMount(() => {
		let disposed = false;
		const media = matchMedia('(prefers-color-scheme: dark)');
		const theme = new MutationObserver(applyStyle);

		(async () => {
			// maplibre touches window on import, so it can only load in the browser
			const [{ Map, AttributionControl, NavigationControl, GlobeControl, setWorkerUrl }, response] =
				await Promise.all([import('maplibre-gl'), fetch('/countries.geojson')]);
			const collection = (await response.json()) as FeatureCollection;
			if (disposed) return;
			shapes = collection;
			for (const feature of collection.features) {
				bounds.set(String(feature.properties?.id), largestBox(feature.geometry));
			}

			setWorkerUrl(workerUrl);
			// Empty until applyStyle loads the person's style; the controls need one from the start
			map = new Map({
				container,
				style: { version: 8, sources: {}, layers: [] },
				center: [10, 35],
				zoom: 1.9,
				attributionControl: false
			});
			map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
			map.addControl(new GlobeControl(), 'top-right');
			map.addControl(new StyleControl(), 'top-right');
			map.addControl(new AttributionControl({ compact: true }));
			// The credits start folded behind their ⓘ; a tap opens them
			map.once('idle', () =>
				container
					.querySelector('.maplibregl-ctrl-attrib')
					?.classList.remove('maplibregl-compact-show')
			);
			applyStyle();

			map.on('movestart', (e) => {
				if (e.originalEvent) onmove?.();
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

			media.addEventListener('change', applyStyle);
			theme.observe(document.documentElement, { attributeFilter: ['data-theme'] });
		})();

		return () => {
			disposed = true;
			media.removeEventListener('change', applyStyle);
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
		if (map?.getLayer('country-outline'))
			map.setPaintProperty('country-outline', 'line-color', fillColor() as never);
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

<svelte:window
	onclick={(e) => {
		if (picking && !(e.target as Element).closest('.picker')) picking = false;
	}}
	onkeydown={(e) => {
		if (e.key === 'Escape') picking = false;
	}}
/>

<div class="map" class:space={style === 'satellite'} bind:this={container}></div>

{#if picking}
	<div class="picker card" style:top="{picker.top}px" style:right="{picker.right}px">
		<StyleChoice value={style} {locale} onchange={pickStyle} />
	</div>
{/if}

<style>
	.map {
		position: absolute;
		inset: 0;
	}
	/* Around the photo globe: space instead of the page background */
	.map.space {
		background: radial-gradient(circle at 50% 50%, #16233d 0%, #070b16 70%);
	}
	.picker {
		position: absolute;
		z-index: 3;
		width: min(20rem, calc(100% - 5rem));
		padding: 0.75rem;
		box-shadow: 0 4px 18px rgb(0 0 0 / 0.18);
	}
	.map :global(.style-button) {
		display: grid;
		place-items: center;
		color: #333;
	}
</style>
