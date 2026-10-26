import { country } from '../countries';
import { isDay, type NewStay, type Stay } from '../stays';
import type { Db } from './db';

export class InvalidStay extends Error {}

export function staysOf(db: Db, mapId: number): Stay[] {
	return db
		.prepare(
			`SELECT id, country, from_day AS "from", to_day AS "to" FROM stay
			 WHERE map_id = ? ORDER BY from_day DESC, id DESC`
		)
		.all(mapId) as unknown as Stay[];
}

/**
 * Adds stays to a map, all or none; a stay already there is skipped. A country someone has
 * been to is marked visited, unless it already is (or lived); a stay still ahead marks nothing.
 */
export function addStays(db: Db, mapId: number, stays: NewStay[], today: string) {
	for (const stay of stays) {
		if (!country(stay.country) || !isDay(stay.from) || !isDay(stay.to) || stay.to < stay.from)
			throw new InvalidStay(JSON.stringify(stay));
	}
	const insert = db.prepare(
		`INSERT INTO stay (map_id, country, from_day, to_day) VALUES (?, ?, ?, ?)
		 ON CONFLICT DO NOTHING`
	);
	const visited = db.prepare(
		`INSERT INTO visit (map_id, country, status) VALUES (?, ?, 'visited')
		 ON CONFLICT (map_id, country) DO UPDATE SET status = 'visited', updated_at = datetime('now')
		 WHERE status = 'wish'`
	);
	db.exec('BEGIN');
	try {
		for (const stay of stays) {
			insert.run(mapId, stay.country, stay.from, stay.to);
			if (stay.from <= today) visited.run(mapId, stay.country);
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
