import { daysBetween, type NewStay, type Place, type Places, type Stay } from '../stays';
import type { CountryIndex } from './locate';
import type { GeoPoint } from './points';

const HOME_DAYS = 60;

export interface Proposal extends NewStay {
	/** Where most of its points were, to about 10 km */
	place: Place;
	/** Photos or location points behind it, to judge how sure it is */
	points: number;
	/** Already on the map with these days or more */
	known: boolean;
}

export interface Proposals {
	stays: Proposal[];
	/** Points no country was found for: at sea, or far off a coast */
	unplaced: number;
	/** Where in each country most points were, to about 10 km: home's town, a trip's base */
	places: Places;
	/**
	 * The country with most of the days, when that's at least two months and a third of all:
	 * most likely home, whose every weekend would otherwise come up as a stay
	 */
	home?: string;
}

/** Points by their tenth-of-a-degree square, about 10 km across */
type Cells = Map<string, number>;

const cellOf = (point: GeoPoint) => `${Math.round(point.lat * 10)},${Math.round(point.lon * 10)}`;

function add(into: Cells, from: Cells) {
	for (const [cell, n] of from) into.set(cell, (into.get(cell) ?? 0) + n);
}

/** The square most points fell in. */
function busiest(cells: Cells): Place {
	let best = '';
	let most = 0;
	for (const [cell, n] of cells) if (n > most) [best, most] = [cell, n];
	const [lat, lon] = best.split(',').map(Number);
	return { lat: lat / 10, lon: lon / 10 };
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
	// Per country, per day, the squares its points fell in
	const days = new Map<string, Map<string, Cells>>();
	let unplaced = 0;
	for (const point of points) {
		const country = index.at(point.lat, point.lon);
		if (!country) {
			unplaced++;
			continue;
		}
		const perDay = days.get(country) ?? new Map<string, Cells>();
		const cells = perDay.get(point.day) ?? new Map<string, number>();
		const cell = cellOf(point);
		cells.set(cell, (cells.get(cell) ?? 0) + 1);
		perDay.set(point.day, cells);
		days.set(country, perDay);
	}

	const stays: Proposal[] = [];
	const places: Places = {};
	let total = 0;
	let home: [string, number] | undefined;
	for (const [country, perDay] of days) {
		const sorted = [...perDay.keys()].sort();
		total += sorted.length;
		if (!home || sorted.length > home[1]) home = [country, sorted.length];
		const everywhere: Cells = new Map();
		let current: { stay: Proposal; cells: Cells } | undefined;
		const close = () => {
			if (current) current.stay.place = busiest(current.cells);
		};
		for (const day of sorted) {
			const cells = perDay.get(day)!;
			const count = [...cells.values()].reduce((sum, n) => sum + n, 0);
			add(everywhere, cells);
			if (current && daysBetween(current.stay.to, day) <= gap + 1) {
				current.stay.to = day;
				current.stay.points += count;
				add(current.cells, cells);
				continue;
			}
			close();
			const stay: Proposal = {
				country,
				from: day,
				to: day,
				place: { lat: 0, lon: 0 },
				points: count,
				known: false
			};
			current = { stay, cells: new Map(cells) };
			stays.push(stay);
		}
		close();
		places[country] = busiest(everywhere);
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
		places,
		home: home && home[1] >= HOME_DAYS && home[1] * 3 >= total ? home[0] : undefined
	};
}
