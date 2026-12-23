import { cityRows, type Cities } from './cities';
import type { Point } from './geo';
import type { FeatureCollection } from 'geojson';
import type { Map as MapLibre } from 'maplibre-gl';

/**
 * What surrounds the globe and lights it: stars that turn with it, the glow of the atmosphere,
 * the round shading of a ball, and the night side as it is right now, with its cities lit.
 */

const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (rad: number) => (rad * 180) / Math.PI;

/** Where on Earth the sun stands straight overhead (to about half a degree). */
export function sunOver(when: Date): Point {
	const days = when.getTime() / 86_400_000 - 10_957.5; // since noon on 1 January 2000
	const anomaly = rad(357.529 + 0.98560028 * days);
	const mean = 280.459 + 0.98564736 * days;
	const longitude = rad(mean + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly));
	const tilt = rad(23.439);
	const ascension = deg(Math.atan2(Math.cos(tilt) * Math.sin(longitude), Math.cos(longitude)));
	const sidereal = 280.46062 + 360.98564737 * days;
	const lon = ((((ascension - sidereal + 180) % 360) + 360) % 360) - 180;
	return [lon, deg(Math.asin(Math.sin(tilt) * Math.sin(longitude)))];
}

/** How high the sun stands somewhere, in degrees; below 0 it has set. */
export function sunAltitude(sun: Point, at: Point): number {
	const sine =
		Math.sin(rad(sun[1])) * Math.sin(rad(at[1])) +
		Math.cos(rad(sun[1])) * Math.cos(rad(at[1])) * Math.cos(rad(at[0] - sun[0]));
	return deg(Math.asin(Math.min(1, Math.max(-1, sine))));
}

/** 0 by day, 1 once the sun is well below the horizon, in between at dusk. */
const darkness = (altitude: number) => {
	const x = Math.min(Math.max((4 - altitude) / 18, 0), 1);
	return x * x * (3 - 2 * x);
};

interface View {
	zoom: number;
	latitude: number;
	/** Degrees the map is tilted by */
	pitch: number;
	/** The map's height in pixels */
	height: number;
	/** The camera's vertical field of view, in degrees */
	fov: number;
}

/**
 * What the globe fills on the screen, in pixels: a circle, or an ellipse once tilted. `radius` is
 * half its height, `across` half its width, and `offset` how far its middle lies below the point
 * the map is centred on.
 */
export function silhouette({ zoom, latitude, pitch, height, fov }: View) {
	// MapLibre draws the globe larger towards the poles, to match the flat map's scale there
	const globe = (512 * 2 ** zoom) / (2 * Math.PI) / Math.cos(rad(latitude));
	const toSurface = height / 2 / Math.tan(rad(fov) / 2);
	const depth = toSurface + globe * Math.cos(rad(pitch));
	const drop = globe * Math.sin(rad(pitch));
	const middle = Math.atan2(drop, depth);
	const spread = Math.asin(Math.min(globe / Math.hypot(depth, drop), 0.999));
	const limit = rad(85);
	const top = toSurface * Math.tan(Math.max(middle - spread, -limit));
	const bottom = toSurface * Math.tan(Math.min(middle + spread, limit));
	// Tilted so far that the camera is level with the globe, its sides leave the screen anyway
	const across = (toSurface * globe) / Math.sqrt(Math.max(depth ** 2 - globe ** 2, 1));
	return { offset: (top + bottom) / 2, radius: (bottom - top) / 2, across };
}

const NIGHT = [3, 7, 24];
const NIGHT_OPACITY = 0.65;
export const NIGHT_COLOR = `rgb(${NIGHT.join(',')})`;

/** Where the picture of the night hands over to the shapes over the poles, which it can't reach */
const POLAR = 84;
/** Half a pixel of that picture up there, in degrees, so no light line shows between the two */
const HALF_PIXEL = 0.04;

/** The night side as a picture of the whole world in the map's projection. */
export function nightPicture(sun: Point): HTMLCanvasElement {
	const size = 512;
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = size;
	const context = canvas.getContext('2d')!;
	const image = context.createImageData(size, size);
	for (let y = 0; y < size; y++) {
		const lat = deg(Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / size))));
		for (let x = 0; x < size; x++) {
			const at: Point = [((x + 0.5) / size) * 360 - 180, lat];
			const dark = Math.abs(lat) > POLAR + HALF_PIXEL ? 0 : darkness(sunAltitude(sun, at));
			image.data.set([...NIGHT, Math.round(dark * NIGHT_OPACITY * 255)], (y * size + x) * 4);
		}
	}
	context.putImageData(image, 0, 0);
	return canvas;
}

/** The corners `nightPicture` covers, clockwise from the north-west. */
export const WORLD_CORNERS: [Point, Point, Point, Point] = [
	[-180, 85.0511],
	[180, 85.0511],
	[180, -85.0511],
	[-180, -85.0511]
];

/** The night over the poles: beyond 85° only a shape that starts before it is drawn. */
export const polarNight = (sun: Point): FeatureCollection => ({
	type: 'FeatureCollection',
	features: [1, -1].map((side) => ({
		type: 'Feature',
		properties: { opacity: NIGHT_OPACITY * darkness(sunAltitude(sun, [0, side * 88])) },
		geometry: {
			type: 'Polygon',
			coordinates: [
				[
					[-180, side * POLAR],
					[180, side * POLAR],
					[180, side * 90],
					[-180, side * 90],
					[-180, side * POLAR]
				]
			]
		}
	}))
});

/** The cities where it is dark now: `glow` is how dark, `size` how big the city is. */
export const litCities = (cities: Cities, sun: Point): FeatureCollection => ({
	type: 'FeatureCollection',
	features: cityRows(cities).flatMap(({ at, people }) => {
		const glow = darkness(sunAltitude(sun, at));
		if (glow < 0.15) return [];
		return [
			{
				type: 'Feature' as const,
				properties: { glow, size: Math.min(Math.sqrt(people / 1_000_000), 3) },
				geometry: { type: 'Point' as const, coordinates: at }
			}
		];
	})
});

interface Star {
	at: [number, number, number];
	size: number;
	color: string;
}

const STAR_COLORS = ['255,255,255', '255,255,255', '190,210,255', '255,226,190'];

function makeStars(): Star[] {
	const star = (z: number, spread: number): Star => {
		const angle = Math.random() * 2 * Math.PI;
		const flat = Math.sqrt(1 - z * z);
		// The band of the Milky Way lies tilted against the Earth's axis
		const [x, y] = [flat * Math.cos(angle), flat * Math.sin(angle)];
		const tilt = rad(60);
		const bright = Math.random() ** spread;
		return {
			at: [x, y * Math.cos(tilt) - z * Math.sin(tilt), y * Math.sin(tilt) + z * Math.cos(tilt)],
			size: 0.5 + bright * 1.5,
			color: `rgba(${STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)]},${(0.25 + 0.75 * bright).toFixed(2)})`
		};
	};
	return [
		...Array.from({ length: 4500 }, () => star(Math.random() * 2 - 1, 4)),
		...Array.from({ length: 9000 }, () =>
			star(((Math.random() + Math.random() + Math.random()) / 1.5 - 1) * 0.28, 8)
		)
	];
}

/** Zoomed in this far, the globe has filled the screen and MapLibre flattens it */
const FADE: [from: number, to: number] = [3.8, 5.2];

/** Puts space around a map's globe for as long as the map lives. */
export function surroundWithSpace(map: MapLibre) {
	const stars = makeStars();
	const layer = (name: string, tag: 'canvas' | 'div') => {
		const element = document.createElement(tag);
		element.className = `space-${name}`;
		return element;
	};
	const sky = layer('stars', 'canvas') as HTMLCanvasElement;
	const halo = layer('halo', 'div');
	const shade = layer('shade', 'div');
	const canvas = map.getCanvas();
	canvas.before(sky, halo);
	canvas.after(shade);
	const context = sky.getContext('2d')!;

	function drawStars() {
		const { clientWidth: width, clientHeight: height } = map.getContainer();
		const scale = Math.min(devicePixelRatio, 2);
		if (sky.width !== Math.round(width * scale) || sky.height !== Math.round(height * scale)) {
			sky.width = Math.round(width * scale);
			sky.height = Math.round(height * scale);
		}
		context.setTransform(scale, 0, 0, scale, 0, 0);
		context.clearRect(0, 0, width, height);
		const center = map.getCenter();
		const [lon, lat] = [rad(center.lng), rad(center.lat)];
		const east = [-Math.sin(lon), Math.cos(lon), 0];
		const north = [-Math.sin(lat) * Math.cos(lon), -Math.sin(lat) * Math.sin(lon), Math.cos(lat)];
		const inward = [-Math.cos(lat) * Math.cos(lon), -Math.cos(lat) * Math.sin(lon), -Math.sin(lat)];
		const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
		const reach = Math.max(width, height) * 0.8;
		for (const { at, size, color } of stars) {
			const depth = dot(at, inward);
			if (depth < 0.2) continue;
			const x = width / 2 + (reach * dot(at, east)) / depth;
			const y = height / 2 - (reach * dot(at, north)) / depth;
			if (x < 0 || y < 0 || x > width || y > height) continue;
			context.fillStyle = color;
			context.beginPath();
			context.arc(x, y, size / 2 + 0.2, 0, 2 * Math.PI);
			context.fill();
		}
	}

	function update() {
		const zoom = map.getZoom();
		const flat = map.getProjection()?.type === 'mercator';
		const visible = flat ? 0 : Math.min(Math.max((FADE[1] - zoom) / (FADE[1] - FADE[0]), 0), 1);
		halo.style.opacity = shade.style.opacity = String(visible);
		if (visible > 0) {
			const center = map.getCenter();
			const at = map.project(center);
			const { offset, radius, across } = silhouette({
				zoom,
				latitude: center.lat,
				pitch: map.getPitch(),
				height: map.getContainer().clientHeight,
				fov: map.getVerticalFieldOfView()
			});
			for (const element of [halo, shade]) {
				element.style.width = `${2 * across}px`;
				element.style.height = `${2 * radius}px`;
				element.style.transform = `translate(${at.x - across}px, ${at.y + offset - radius}px)`;
			}
		}
		if (visible > 0 || flat) drawStars();
	}

	map.on('move', update);
	map.on('resize', update);
	map.on('projectiontransition', update);
	update();
}
