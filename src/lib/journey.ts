import { distanceKm, greatCircle, type Point } from './geo';
import type { Residences, Stay } from './stays';

/** Arriving in a country on a day. */
export interface Stop {
	country: string;
	/** YYYY-MM-DD */
	day: string;
}

export type Mode = 'car' | 'plane';

export interface Leg {
	from: Stop;
	to: Stop;
	mode: Mode;
	/** The way taken, evenly spaced */
	path: Point[];
	km: number;
}

/** Where the journey lands per country, and which countries share a border. */
export interface Places {
	centres: Map<string, Point>;
	neighbours: Map<string, Set<string>>;
}

/** Further than this, even next door is a flight: Moscow to Pyongyang, Paris to Cayenne */
const DRIVE_KM = 1500;

interface Span {
	country: string;
	from: string;
	to: string;
}

const nextDay = (day: string) =>
	new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/**
 * The countries someone went to, in order, from their stays and the places they lived. A
 * stay inside a longer one is a trip from there: after it, the journey goes back, unless the
 * next trip starts the day after. Nothing still ahead counts.
 */
export function stops(
	stays: Pick<Stay, 'country' | 'from' | 'to'>[],
	residences: Residences,
	today: string
): Stop[] {
	const spans: Span[] = [
		...stays.map(({ country, from, to }) => ({ country, from, to })),
		...Object.entries(residences).map(([country, r]) => ({
			country,
			from: r.from,
			to: r.until ?? today
		}))
	]
		.filter((s) => s.from <= today)
		// The longer of two starting the same day encloses the other
		.sort((a, b) => a.from.localeCompare(b.from) || b.to.localeCompare(a.to));

	const result: Stop[] = [];
	const go = (country: string, day: string) => {
		if (result.at(-1)?.country !== country) result.push({ country, day });
	};
	const open: Span[] = [];
	/** Closes the spans over by `day`, going back to the one around them if there is time */
	const unwind = (day: string) => {
		while (open.length > 0 && open.at(-1)!.to < day) {
			const ended = open.pop()!;
			while (open.length > 0 && open.at(-1)!.to <= ended.to) open.pop();
			const back = nextDay(ended.to);
			if (open.length > 0 && back < day) go(open.at(-1)!.country, back);
		}
	};
	for (const span of spans) {
		unwind(span.from);
		open.push(span);
		go(span.country, span.from);
	}
	unwind('9999-12-31');
	return result;
}

/** How to get from each stop to the next: by car next door, else flying. */
export function legs(route: Stop[], places: Places): Leg[] {
	const result: Leg[] = [];
	for (let i = 1; i < route.length; i++) {
		const [from, to] = [route[i - 1], route[i]];
		const a = places.centres.get(from.country);
		const b = places.centres.get(to.country);
		if (!a || !b) continue;
		const km = distanceKm(a, b);
		const mode: Mode =
			km <= DRIVE_KM && places.neighbours.get(from.country)?.has(to.country) ? 'car' : 'plane';
		result.push({ from, to, mode, km, path: greatCircle(a, b, mode === 'car' ? 16 : 64) });
	}
	return result;
}

/** The point a fraction of the way along a path. */
export function along(path: Point[], fraction: number): Point {
	const at = Math.min(Math.max(fraction, 0), 1) * (path.length - 1);
	const i = Math.min(Math.floor(at), path.length - 2);
	if (i < 0) return path[0];
	const f = at - i;
	return [
		path[i][0] + (path[i + 1][0] - path[i][0]) * f,
		path[i][1] + (path[i + 1][1] - path[i][1]) * f
	];
}

/** The path up to a fraction of the way, to draw the trail behind the plane or car. */
export function pathUpTo(path: Point[], fraction: number): Point[] {
	const at = Math.min(Math.max(fraction, 0), 1) * (path.length - 1);
	return [...path.slice(0, Math.floor(at) + 1), along(path, fraction)];
}
