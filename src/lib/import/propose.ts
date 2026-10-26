import { daysBetween, type NewStay, type Stay } from '../stays';
import type { CountryIndex } from './locate';
import type { GeoPoint } from './points';

const HOME_DAYS = 60;

export interface Proposal extends NewStay {
	/** Photos or location points behind it, to judge how sure it is */
	points: number;
	/** Already on the map with these days or more */
	known: boolean;
}

export interface Proposals {
	stays: Proposal[];
	/** Points no country was found for: at sea, or far off a coast */
	unplaced: number;
	/**
	 * The country with most of the days, when that's at least two months and a third of all:
	 * most likely home, whose every weekend would otherwise come up as a stay
	 */
	home?: string;
}

/**
 * Turns located points into stays per country: the days someone was there, with gaps of up
 * to `gap` days bridged (photos skip days; a timeline has one every day). Each country is
 * looked at on its own, so a trip across a border and back stays one stay on either side.
 */
export function propose(
	points: GeoPoint[],
	index: CountryIndex,
	existing: Stay[],
	gap: number
): Proposals {
	const days = new Map<string, Map<string, number>>();
	let unplaced = 0;
	for (const point of points) {
		const country = index.at(point.lat, point.lon);
		if (!country) {
			unplaced++;
			continue;
		}
		const perDay = days.get(country) ?? new Map<string, number>();
		perDay.set(point.day, (perDay.get(point.day) ?? 0) + 1);
		days.set(country, perDay);
	}

	const stays: Proposal[] = [];
	let total = 0;
	let home: [string, number] | undefined;
	for (const [country, perDay] of days) {
		const sorted = [...perDay.keys()].sort();
		total += sorted.length;
		if (!home || sorted.length > home[1]) home = [country, sorted.length];
		let current: Proposal | undefined;
		for (const day of sorted) {
			if (current && daysBetween(current.to, day) <= gap + 1) {
				current.to = day;
				current.points += perDay.get(day)!;
				continue;
			}
			current = { country, from: day, to: day, points: perDay.get(day)!, known: false };
			stays.push(current);
		}
	}
	for (const stay of stays) {
		stay.known = existing.some(
			(e) => e.country === stay.country && e.from <= stay.from && e.to >= stay.to
		);
	}
	stays.sort((a, b) => b.from.localeCompare(a.from) || a.country.localeCompare(b.country));
	return {
		stays,
		unplaced,
		home: home && home[1] >= HOME_DAYS && home[1] * 3 >= total ? home[0] : undefined
	};
}
