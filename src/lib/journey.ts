import { cityAt, mainCity, type Cities, type City } from './cities';
import { distanceKm, greatCircle, type Point } from './geo';
import type { Place, Places as KnownPlaces, Residences, Stay } from './stays';

/** Arriving somewhere on a day. */
export interface Stop {
	country: string;
	/** YYYY-MM-DD; left out of a journey shared without dates */
	day?: string;
	/** Roughly where, when known */
	place?: Place;
	/** The city it lands in and is named after, once `inCities` found it */
	city?: City;
}

export type Mode = 'car' | 'plane';

/** A link that shows a map's journey to anyone holding it. */
export interface ShareLink {
	token: string;
	/** When it stops working (UTC, 'YYYY-MM-DD HH:MM:SS'); null: once its owner stops sharing */
	expires: string | null;
}

/** A map's links, with and without the dates; null where it has none that still works. */
export interface ShareLinks {
	withDates: ShareLink | null;
	withoutDates: ShareLink | null;
}

/** How long a new link works, in days; null until its owner stops sharing. */
export const SHARE_DAYS = [1, 7, 30, null] as const;
export type ShareDays = (typeof SHARE_DAYS)[number];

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
/** Within a country, further than this is a flight */
const DOMESTIC_DRIVE_KM = 500;
/** Two places in a country this close are one: they are only known to about 10 km */
const SAME_PLACE_KM = 30;
/** How far a hop bows out, as a share of its length; more for each time it was taken before */
const BEND: Record<Mode, number> = { car: 0.12, plane: 0.16 };

interface Span {
	country: string;
	from: string;
	to: string;
	place?: Place;
}

const near = (a: Place, b: Place) => distanceKm([a.lon, a.lat], [b.lon, b.lat]) < SAME_PLACE_KM;

const nextDay = (day: string) =>
	new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/**
 * Where someone went, in order, from their stays and the places they lived. A
 * stay inside a longer one is a trip from there: after it, the journey goes back, unless the
 * next trip starts the day after. Nothing still ahead counts. Each stop is where the stay
 * was, if an import knew, else where in the country someone was most (`places`). Two stays in
 * a row in one country are two stops only if both places are known and apart.
 */
export function stops(
	stays: (Pick<Stay, 'country' | 'from' | 'to'> & { place?: Place | null })[],
	residences: Residences,
	today: string,
	places: KnownPlaces = {}
): Stop[] {
	const spans: Span[] = [
		...stays.map(({ country, from, to, place }) => ({
			country,
			from,
			to,
			place: place ?? places[country]
		})),
		...Object.entries(residences).map(([country, r]) => ({
			country,
			from: r.from,
			to: r.until ?? today,
			place: places[country]
		}))
	]
		.filter((s) => s.from <= today)
		// The longer of two starting the same day encloses the other
		.sort((a, b) => a.from.localeCompare(b.from) || b.to.localeCompare(a.to));

	const result: Stop[] = [];
	const go = ({ country, place }: Span, day: string) => {
		const last = result.at(-1);
		if (last?.country === country) {
			if (!last.place && place) last.place = place;
			if (!last.place || !place || near(last.place, place)) return;
		}
		result.push(place ? { country, day, place } : { country, day });
	};
	const open: Span[] = [];
	/** Closes the spans over by `day`, going back to the one around them if there is time */
	const unwind = (day: string) => {
		while (open.length > 0 && open.at(-1)!.to < day) {
			const ended = open.pop()!;
			while (open.length > 0 && open.at(-1)!.to <= ended.to) open.pop();
			const back = nextDay(ended.to);
			if (open.length > 0 && back < day) go(open.at(-1)!, back);
		}
	};
	for (const span of spans) {
		unwind(span.from);
		open.push(span);
		go(span, span.from);
	}
	unwind('9999-12-31');
	return result;
}

/**
 * The same stops, each in the city it was in, or the country's main city where the place isn't
 * known. Two in a row in one city become one.
 */
export function inCities(route: Stop[], cities: Cities): Stop[] {
	const result: Stop[] = [];
	for (const stop of route) {
		const city = stop.place
			? cityAt(cities, stop.country, stop.place)
			: mainCity(cities, stop.country);
		const last = result.at(-1);
		const stayed =
			city &&
			last?.country === stop.country &&
			last.city?.at[0] === city.at[0] &&
			last.city.at[1] === city.at[1];
		if (!stayed) result.push(city ? { ...stop, city } : stop);
	}
	return result;
}

/**
 * How to get from each stop to the next: by car next door or not far, else flying. Each hop bows out to
 * its right, a little more each time the same one is taken again, so trips there and back
 * and the same trip twice don't draw over each other.
 */
export function legs(route: Stop[], places: Places): Leg[] {
	const result: Leg[] = [];
	const taken = new Map<string, number>();
	const pointOf = (stop: Stop): Point | undefined =>
		stop.city?.at ??
		(stop.place ? [stop.place.lon, stop.place.lat] : places.centres.get(stop.country));
	for (let i = 1; i < route.length; i++) {
		const [from, to] = [route[i - 1], route[i]];
		const a = pointOf(from);
		const b = pointOf(to);
		if (!a || !b) continue;
		const km = distanceKm(a, b);
		const drive =
			from.country === to.country
				? km <= DOMESTIC_DRIVE_KM
				: km <= DRIVE_KM && places.neighbours.get(from.country)?.has(to.country);
		const mode: Mode = drive ? 'car' : 'plane';
		const key = `${a}>${b}`;
		const before = taken.get(key) ?? 0;
		taken.set(key, before + 1);
		const bend = BEND[mode] * (1 + 0.6 * Math.min(before, 3));
		result.push({ from, to, mode, km, path: greatCircle(a, b, mode === 'car' ? 24 : 64, bend) });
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
