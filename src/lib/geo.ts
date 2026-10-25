import type { Geometry } from 'geojson';

/** West, south, east, north in degrees, as MapLibre's `fitBounds` takes it. */
export type Box = [number, number, number, number];

const WORLD: Box = [-180, -85, 180, 85];

/**
 * The box around a country's largest polygon, to fly to. Not the whole extent: Russia's,
 * the USA's or Fiji's crosses the antimeridian and would zoom out to the whole world, and
 * France's would include French Guiana.
 */
export function largestBox(geometry: Geometry): Box {
	const polygons =
		geometry.type === 'Polygon'
			? [geometry.coordinates]
			: geometry.type === 'MultiPolygon'
				? geometry.coordinates
				: [];
	let best = WORLD;
	let bestArea = -1;
	for (const [ring] of polygons) {
		const xs = ring.map((p) => p[0]);
		const ys = ring.map((p) => p[1]);
		const box: Box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
		const area = (box[2] - box[0]) * (box[3] - box[1]);
		if (area > bestArea) [best, bestArea] = [box, area];
	}
	return best;
}
