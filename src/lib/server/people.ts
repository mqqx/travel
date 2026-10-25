import { NAME_MAX } from '../names';
import type { Db } from './db';

/**
 * The names people show each other. Emails never leave the server: everything another
 * person sees is keyed by map id and carries the name only.
 */

export class InvalidName extends Error {}
export class NameTaken extends Error {}

/** Spaces trimmed and collapsed; refuses an empty or overlong name. */
export function cleanName(raw: string): string {
	const name = raw.trim().replace(/\s+/g, ' ');
	if (!name || [...name].length > NAME_MAX) throw new InvalidName(name);
	return name;
}

/** Two names that only differ in case or Unicode form are the same name. */
export const nameKey = (name: string) => name.normalize('NFKC').toLocaleLowerCase();

export function nameOf(db: Db, email: string): string | undefined {
	const row = db.prepare('SELECT name FROM person WHERE email = ?').get(email) as
		{ name: string } | undefined;
	return row?.name;
}

/** Sets or changes the name of whoever signed in; returns the name as stored. */
export function setName(db: Db, email: string, raw: string): string {
	const name = cleanName(raw);
	const key = nameKey(name);
	const holder = db.prepare('SELECT email FROM person WHERE name_key = ?').get(key) as
		{ email: string } | undefined;
	if (holder && holder.email !== email) throw new NameTaken(name);
	db.prepare(
		`INSERT INTO person (email, name, name_key) VALUES (?, ?, ?)
		 ON CONFLICT (email) DO UPDATE SET name = excluded.name, name_key = excluded.name_key,
		   updated_at = datetime('now')`
	).run(email, name, key);
	return name;
}

/**
 * Whether one signed-in person may see another's map. For now everyone who can sign in sees
 * everyone who picked a name; sharing with chosen friends only would change this rule alone.
 */
function canView(viewer: string, owner: string): boolean {
	return viewer !== owner;
}

export interface Person {
	mapId: number;
	name: string;
}

interface Row extends Person {
	owner: string;
}

const NAMED_MAPS = `
	SELECT m.id AS mapId, p.name, p.email AS owner
	FROM person p JOIN map m ON m.id = (SELECT min(id) FROM map WHERE owner = p.email)`;

/** The other people whose maps the viewer may open, by name. */
export function people(db: Db, viewer: string): Person[] {
	const rows = db.prepare(`${NAMED_MAPS} ORDER BY p.name_key`).all() as unknown as Row[];
	return rows.filter((r) => canView(viewer, r.owner)).map(({ mapId, name }) => ({ mapId, name }));
}

/** Someone else's map, if the viewer may see it. */
export function viewableMap(db: Db, viewer: string, mapId: number): Person | undefined {
	const row = db.prepare(`${NAMED_MAPS} WHERE m.id = ?`).get(mapId) as Row | undefined;
	if (!row || !canView(viewer, row.owner)) return undefined;
	return { mapId: row.mapId, name: row.name };
}
