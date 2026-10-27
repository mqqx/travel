import type { FeatureCollection, Geometry, Position } from 'geojson';

/** West, south, east, north in degrees, as MapLibre's `fitBounds` takes it. */
export type Box = [number, number, number, number];

/** Room the camera keeps free at each edge, in pixels: where the panel covers the map. */
export type Padding = Record<'top' | 'right' | 'bottom' | 'left', number>;

/** Longitude, latitude in degrees */
export type Point = [number, number];

const WORLD: Box = [-180, -85, 180, 85];
const EARTH_KM = 6371;
const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (rad: number) => (rad * 180) / Math.PI;

const polygonsOf = (geometry: Geometry): Position[][][] =>
	geometry.type === 'Polygon'
		? [geometry.coordinates]
		: geometry.type === 'MultiPolygon'
			? geometry.coordinates
			: [];

/** The area inside a ring and its centre of mass, flat in degrees: enough to rank and place. */
function ringCentroid(ring: Position[]): { area: number; centre: Point } {
	let area = 0;
	let x = 0;
	let y = 0;
	for (let i = 0; i < ring.length - 1; i++) {
		const [x0, y0] = ring[i];
		const [x1, y1] = ring[i + 1];
		const cross = x0 * y1 - x1 * y0;
		area += cross;
		x += (x0 + x1) * cross;
		y += (y0 + y1) * cross;
	}
	if (area === 0) return { area: 0, centre: [ring[0][0], ring[0][1]] };
	return { area: Math.abs(area / 2), centre: [x / (3 * area), y / (3 * area)] };
}

/**
 * The box around a country's largest polygon, to fly to. Not the whole extent: Russia's,
 * the USA's or Fiji's crosses the antimeridian and would zoom out to the whole world, and
 * France's would include French Guiana.
 */
export function largestBox(geometry: Geometry): Box {
	const polygons = polygonsOf(geometry);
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

/** The middle of a country's largest polygon, where the journey lands; mainland France, not Guiana. */
export function centre(geometry: Geometry): Point | undefined {
	let best: { area: number; centre: Point } | undefined;
	for (const [ring] of polygonsOf(geometry)) {
		const candidate = ringCentroid(ring);
		if (!best || candidate.area > best.area) best = candidate;
	}
	return best?.centre;
}

/**
 * Countries sharing a border, found by the corners their shapes share: Natural Earth draws
 * a border once for both sides. Overseas parts count, so France borders Brazil.
 */
export function neighbours(collection: FeatureCollection): Map<string, Set<string>> {
	const byCorner = new Map<string, Set<string>>();
	for (const feature of collection.features) {
		const id = String(feature.properties?.id);
		for (const polygon of polygonsOf(feature.geometry)) {
			for (const ring of polygon) {
				for (const [x, y] of ring) {
					const key = `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
					const ids = byCorner.get(key) ?? new Set<string>();
					ids.add(id);
					byCorner.set(key, ids);
				}
			}
		}
	}
	const result = new Map<string, Set<string>>();
	for (const ids of byCorner.values()) {
		if (ids.size < 2) continue;
		for (const a of ids) {
			for (const b of ids) {
				if (a === b) continue;
				const set = result.get(a) ?? new Set<string>();
				set.add(b);
				result.set(a, set);
			}
		}
	}
	return result;
}

/** As the crow flies. */
export function distanceKm(a: Point, b: Point): number {
	const dLat = rad(b[1] - a[1]);
	const dLon = rad(b[0] - a[0]);
	const h =
		Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
	return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The compass direction from one point towards another, 0 being north. */
export function bearing(a: Point, b: Point): number {
	const dLon = rad(b[0] - a[0]);
	const y = Math.sin(dLon) * Math.cos(rad(b[1]));
	const x =
		Math.cos(rad(a[1])) * Math.sin(rad(b[1])) -
		Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(dLon);
	return (deg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * The shortest way over the globe in evenly spaced points, the way a plane flies. `bend`
 * bows it out to the right of the way it goes, by that share of its length in the middle,
 * so the way back takes another line. Longitudes run on past ±180 rather than jump, so a
 * flight over the Pacific doesn't cross the whole map.
 */
export function greatCircle(a: Point, b: Point, steps: number, bend = 0): Point[] {
	const toVector = ([lon, lat]: Point) => [
		Math.cos(rad(lat)) * Math.cos(rad(lon)),
		Math.cos(rad(lat)) * Math.sin(rad(lon)),
		Math.sin(rad(lat))
	];
	const va = toVector(a);
	const vb = toVector(b);
	const angle = Math.acos(Math.min(1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
	// Pointing left of the way from a to b; its opposite is right
	const normal = [
		va[1] * vb[2] - va[2] * vb[1],
		va[2] * vb[0] - va[0] * vb[2],
		va[0] * vb[1] - va[1] * vb[0]
	];
	const length = Math.hypot(...normal);
	const points: Point[] = [];
	for (let i = 0; i <= steps; i++) {
		const f = i / steps;
		let point: Point;
		if (angle < 1e-9) point = [a[0], a[1]];
		else {
			const wa = Math.sin((1 - f) * angle) / Math.sin(angle);
			const wb = Math.sin(f * angle) / Math.sin(angle);
			const out = length > 0 ? (bend * angle * Math.sin(Math.PI * f)) / length : 0;
			const [x, y, z] = [0, 1, 2].map((k) => wa * va[k] + wb * vb[k] - out * normal[k]);
			point = [deg(Math.atan2(y, x)), deg(Math.atan2(z, Math.hypot(x, y)))];
		}
		const previous = points.at(-1);
		if (previous) point[0] += Math.round((previous[0] - point[0]) / 360) * 360;
		points.push(point);
	}
	return points;
}
