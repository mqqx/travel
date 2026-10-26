import { country, type Status, type Visits } from '../countries';
import type { Residence, Residences } from '../stays';
import type { Db } from './db';

export interface TravelMap {
	id: number;
	name: string;
}

/** The map of whoever signed in, created on their first visit. */
export function mapOf(db: Db, owner: string): TravelMap {
	const existing = db
		.prepare('SELECT id, name FROM map WHERE owner = ? ORDER BY id LIMIT 1')
		.get(owner) as TravelMap | undefined;
	if (existing) return existing;
	return db
		.prepare('INSERT INTO map (owner, name) VALUES (?, ?) RETURNING id, name')
		.get(owner, 'My travels') as unknown as TravelMap;
}

export function visits(db: Db, mapId: number): Visits {
	const rows = db.prepare('SELECT country, status FROM visit WHERE map_id = ?').all(mapId) as {
		country: string;
		status: Status;
	}[];
	return Object.fromEntries(rows.map((r) => [r.country, r.status]));
}

export class UnknownCountry extends Error {}

/** Sets a country's status on a map; null removes it. The lived dates go when it stops being lived. */
export function setVisit(db: Db, mapId: number, countryId: string, status: Status | null) {
	if (!country(countryId)) throw new UnknownCountry(countryId);
	if (status === null) {
		db.prepare('DELETE FROM visit WHERE map_id = ? AND country = ?').run(mapId, countryId);
		return;
	}
	db.prepare(
		`INSERT INTO visit (map_id, country, status) VALUES (?, ?, ?)
		 ON CONFLICT (map_id, country) DO UPDATE SET status = excluded.status, updated_at = datetime('now'),
		   lived_from = NULL, lived_until = NULL
		 WHERE status IS NOT excluded.status`
	).run(mapId, countryId, status);
}

export function residences(db: Db, mapId: number): Residences {
	const rows = db
		.prepare(
			`SELECT country, lived_from AS "from", lived_until AS until FROM visit
			 WHERE map_id = ? AND status = 'lived' AND lived_from IS NOT NULL`
		)
		.all(mapId) as unknown as ({ country: string } & Residence)[];
	return Object.fromEntries(rows.map(({ country, ...residence }) => [country, residence]));
}

export class NotLived extends Error {}

/** Sets when someone lived in a country marked lived; null forgets the dates. */
export function setResidence(
	db: Db,
	mapId: number,
	countryId: string,
	residence: Residence | null
) {
	const { changes } = db
		.prepare(
			`UPDATE visit SET lived_from = ?, lived_until = ?, updated_at = datetime('now')
			 WHERE map_id = ? AND country = ? AND status = 'lived'`
		)
		.run(residence?.from ?? null, residence?.until ?? null, mapId, countryId);
	if (changes === 0) throw new NotLived(countryId);
}
