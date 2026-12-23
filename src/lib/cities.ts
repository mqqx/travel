import { distanceKm, type Point } from './geo';
import type { Locale } from './i18n';
import type { Place } from './stays';

/** English name, German name or 0 where it is the same, latitude, longitude, people */
type Row = [string, string | 0, number, number, number];

/** Per country, the main city first, then by size. Built by `npm run cities`. */
export type Cities = Record<string, Row[]>;

export interface City {
	name: Record<Locale, string>;
	at: Point;
}

/** Further than this from any city, a place is named by its country alone */
const REACH_KM = 75;

const cityOf = ([en, de, lat, lon]: Row): City => ({
	name: { en, de: de || en },
	at: [lon, lat]
});

/** Where most people going to a country go, for a stay whose place isn't known. */
export const mainCity = (cities: Cities, country: string): City | undefined => {
	const main = cities[country]?.[0];
	return main && cityOf(main);
};

/** The city a place belongs to: a near one, and rather a big one than the village next to it. */
export function cityAt(cities: Cities, country: string, place: Place): City | undefined {
	let best: Row | undefined;
	let bestScore = Infinity;
	for (const row of cities[country] ?? []) {
		const km = distanceKm([place.lon, place.lat], [row[3], row[2]]);
		const score = km / Math.max(row[4], 1) ** 0.2;
		if (km <= REACH_KM && score < bestScore) [best, bestScore] = [row, score];
	}
	return best && cityOf(best);
}

/** Every city with its size, for the lights on the night side. */
export const cityRows = (cities: Cities): { at: Point; people: number }[] =>
	Object.values(cities).flatMap((rows) =>
		rows.map(([, , lat, lon, people]) => ({ at: [lon, lat] as Point, people }))
	);

let loading: Promise<Cities> | undefined;

/** Half a megabyte, so only fetched once a map is open; without it, stops keep their country. */
export const loadCities = (): Promise<Cities> =>
	(loading ??= import('./cities.json').then(
		(module) => module.default as unknown as Cities,
		() => {
			loading = undefined;
			return {};
		}
	));
