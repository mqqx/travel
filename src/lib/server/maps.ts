import { country, type Status, type Visits } from '../countries';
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
		.get(owner, 'Meine Reisen') as unknown as TravelMap;
}

export function visits(db: Db, mapId: number): Visits {
	const rows = db.prepare('SELECT country, status FROM visit WHERE map_id = ?').all(mapId) as {
		country: string;
		status: Status;
	}[];
	return Object.fromEntries(rows.map((r) => [r.country, r.status]));
}

export class UnknownCountry extends Error {}

/** Sets a country's status on a map; null removes it. */
export function setVisit(db: Db, mapId: number, countryId: string, status: Status | null) {
	if (!country(countryId)) throw new UnknownCountry(countryId);
	if (status === null) {
		db.prepare('DELETE FROM visit WHERE map_id = ? AND country = ?').run(mapId, countryId);
		return;
	}
	db.prepare(
		`INSERT INTO visit (map_id, country, status) VALUES (?, ?, ?)
		 ON CONFLICT (map_id, country) DO UPDATE SET status = excluded.status, updated_at = datetime('now')
		 WHERE status IS NOT excluded.status`
	).run(mapId, countryId, status);
}
