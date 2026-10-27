import { country } from '../countries';
import { isDay, isPlace, roundPlace, type NewStay, type Places, type Stay } from '../stays';
import type { Db } from './db';

export class InvalidStay extends Error {}

export function staysOf(db: Db, mapId: number): Stay[] {
	const rows = db
		.prepare(
			`SELECT id, country, from_day AS "from", to_day AS "to", lat, lon FROM stay
			 WHERE map_id = ? ORDER BY from_day DESC, id DESC`
		)
		.all(mapId) as unknown as (Omit<Stay, 'place'> & { lat: number | null; lon: number | null })[];
	return rows.map(({ lat, lon, ...stay }) => ({
		...stay,
		place: lat === null || lon === null ? null : { lat, lon }
	}));
}

/** Where in each marked country someone was most, as the last import found it. */
export function placesOf(db: Db, mapId: number): Places {
	const rows = db
		.prepare(
			'SELECT country, lat, lon FROM visit WHERE map_id = ? AND lat IS NOT NULL AND lon IS NOT NULL'
		)
		.all(mapId) as { country: string; lat: number; lon: number }[];
	return Object.fromEntries(rows.map(({ country, lat, lon }) => [country, { lat, lon }]));
}

/**
 * Adds stays to a map, all or none; a stay already there is skipped. A country someone has
 * been to is marked visited, unless it already is (or lived); a stay still ahead marks nothing.
 * `places` says where in each country someone was most; it lands on countries that are marked.
 * Places are rounded to a tenth of a degree, whatever the browser sent.
 */
export function addStays(
	db: Db,
	mapId: number,
	stays: NewStay[],
	today: string,
	places: Places = {}
) {
	for (const stay of stays) {
		if (
			!country(stay.country) ||
			!isDay(stay.from) ||
			!isDay(stay.to) ||
			stay.to < stay.from ||
			(stay.place != null && !isPlace(stay.place))
		)
			throw new InvalidStay(JSON.stringify(stay));
	}
	for (const [id, place] of Object.entries(places)) {
		if (!country(id) || !isPlace(place)) throw new InvalidStay(JSON.stringify({ id, place }));
	}
	const insert = db.prepare(
		`INSERT INTO stay (map_id, country, from_day, to_day, lat, lon) VALUES (?, ?, ?, ?, ?, ?)
		 ON CONFLICT DO NOTHING`
	);
	const locate = db.prepare('UPDATE visit SET lat = ?, lon = ? WHERE map_id = ? AND country = ?');
	const visited = db.prepare(
		`INSERT INTO visit (map_id, country, status) VALUES (?, ?, 'visited')
		 ON CONFLICT (map_id, country) DO UPDATE SET status = 'visited', updated_at = datetime('now')
		 WHERE status = 'wish'`
	);
	db.exec('BEGIN');
	try {
		for (const stay of stays) {
			const place = stay.place ? roundPlace(stay.place) : null;
			insert.run(mapId, stay.country, stay.from, stay.to, place?.lat ?? null, place?.lon ?? null);
			if (stay.from <= today) visited.run(mapId, stay.country);
		}
		for (const [id, place] of Object.entries(places)) {
			const { lat, lon } = roundPlace(place);
			locate.run(lat, lon, mapId, id);
		}
		db.exec('COMMIT');
	} catch (e) {
		db.exec('ROLLBACK');
		throw e;
	}
}

/** The map a stay belongs to, to check who may delete it. */
export function mapOfStay(db: Db, id: number): number | undefined {
	const row = db.prepare('SELECT map_id AS mapId FROM stay WHERE id = ?').get(id) as
		{ mapId: number } | undefined;
	return row?.mapId;
}

export function deleteStay(db: Db, id: number) {
	db.prepare('DELETE FROM stay WHERE id = ?').run(id);
}
