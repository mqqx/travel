import type { FeatureCollection, Position } from 'geojson';

type Ring = Position[];

interface Shape {
	id: string;
	/** West, south, east, north */
	box: [number, number, number, number];
	/** Outer ring first, then its holes */
	polygons: Ring[][];
}

/**
 * How far off a coast a point may be and still count for that country, in degrees (~20 km).
 * The shapes are 1:50m, so a beach, a harbour or a ferry often falls just outside them.
 */
const COAST = 0.2;

/** Finds the country a point lies in, from the same shapes the map draws. */
export class CountryIndex {
	private readonly shapes: Shape[];

	constructor(collection: FeatureCollection) {
		this.shapes = collection.features.flatMap((feature) => {
			const id = feature.properties?.id;
			const geometry = feature.geometry;
			const polygons =
				geometry?.type === 'Polygon'
					? [geometry.coordinates]
					: geometry?.type === 'MultiPolygon'
						? geometry.coordinates
						: [];
			if (typeof id !== 'string' || polygons.length === 0) return [];
			const outer = polygons.flatMap(([ring]) => ring);
			const xs = outer.map((p) => p[0]);
			const ys = outer.map((p) => p[1]);
			return [
				{
					id,
					box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
					polygons
				} satisfies Shape
			];
		});
	}

	/** The country's id, the nearest one within reach of the coast, or undefined at sea. */
	at(lat: number, lon: number): string | undefined {
		const near = this.shapes.filter(
			({ box }) =>
				lon >= box[0] - COAST &&
				lon <= box[2] + COAST &&
				lat >= box[1] - COAST &&
				lat <= box[3] + COAST
		);
		for (const shape of near) {
			if (shape.polygons.some((polygon) => inPolygon(lon, lat, polygon))) return shape.id;
		}
		let best: string | undefined;
		let bestDistance = COAST;
		for (const shape of near) {
			for (const [outer] of shape.polygons) {
				const distance = toRing(lon, lat, outer);
				if (distance < bestDistance) [best, bestDistance] = [shape.id, distance];
			}
		}
		return best;
	}
}

function inPolygon(x: number, y: number, [outer, ...holes]: Ring[]): boolean {
	return inRing(x, y, outer) && !holes.some((hole) => inRing(x, y, hole));
}

/** Even-odd ray casting */
function inRing(x: number, y: number, ring: Ring): boolean {
	let inside = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [xi, yi] = ring[i];
		const [xj, yj] = ring[j];
		if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
	}
	return inside;
}

/** Distance to a ring's edge in degrees of latitude, longitude shrunk to its true length there */
function toRing(x: number, y: number, ring: Ring): number {
	const scale = Math.cos((y * Math.PI) / 180);
	let best = Infinity;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const ax = (ring[j][0] - x) * scale;
		const ay = ring[j][1] - y;
		const bx = (ring[i][0] - x) * scale;
		const by = ring[i][1] - y;
		const dx = bx - ax;
		const dy = by - ay;
		const length = dx * dx + dy * dy;
		const t = length === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / length));
		best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
	}
	return best;
}
