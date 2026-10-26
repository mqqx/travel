import { randomUUID } from 'node:crypto';
import { NAME_MAX } from '../names';
import type { MapStyle } from '../styles';
import type { Db } from './db';
import { mapOf } from './maps';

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

export interface Me {
	name: string;
	mapStyle: MapStyle;
}

/** Name and map style of whoever signed in, once they picked a name. */
export function me(db: Db, email: string): Me | undefined {
	return db.prepare('SELECT name, map_style AS mapStyle FROM person WHERE email = ?').get(email) as
		Me | undefined;
}

export const nameOf = (db: Db, email: string): string | undefined => me(db, email)?.name;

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

/** Changes how someone's map looks; only for people who picked a name. */
export function setMapStyle(db: Db, email: string, style: MapStyle) {
	db.prepare('UPDATE person SET map_style = ? WHERE email = ?').run(style, email);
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

/**
 * People who never sign in themselves, like a child. Their person row is keyed by a made-up
 * id instead of an email; moving the map to a login of their own later is an UPDATE of that
 * key. Every manager is a login, and each of them may edit the map and change who else may.
 */
const MANAGED = 'managed:';

const isLogin = (key: string) => !key.startsWith(MANAGED);

/** Adds a person the given login manages, with an empty map; returns the map id. */
export function addManaged(db: Db, manager: string, rawName: string): number {
	const key = MANAGED + randomUUID();
	db.exec('BEGIN');
	try {
		setName(db, key, rawName);
		db.prepare('INSERT INTO manager (person, manager) VALUES (?, ?)').run(key, manager);
		const { id } = mapOf(db, key);
		db.exec('COMMIT');
		return id;
	} catch (e) {
		db.exec('ROLLBACK');
		throw e;
	}
}

/** The people the login manages, by name. */
export function managedBy(db: Db, manager: string): Person[] {
	const rows = db
		.prepare(
			`${NAMED_MAPS} JOIN manager g ON g.person = p.email WHERE g.manager = ? ORDER BY p.name_key`
		)
		.all(manager) as unknown as Row[];
	return rows.map(({ mapId, name }) => ({ mapId, name }));
}

export interface Editable extends Person {
	/** Someone else's map the editor manages, rather than their own */
	managed: boolean;
}

/** A map the login may change: their own, or one of a person they manage. */
export function editableMap(db: Db, editor: string, mapId: number): Editable | undefined {
	const own = db.prepare('SELECT id FROM map WHERE id = ? AND owner = ?').get(mapId, editor);
	if (own) return { mapId, name: nameOf(db, editor) ?? '', managed: false };
	const row = db
		.prepare(`${NAMED_MAPS} JOIN manager g ON g.person = p.email WHERE m.id = ? AND g.manager = ?`)
		.get(mapId, editor) as Row | undefined;
	return row && { mapId: row.mapId, name: row.name, managed: true };
}

/** Everyone else who signs in and picked a name: the people who could help manage a map. */
export function logins(db: Db, viewer: string): Person[] {
	const rows = db.prepare(`${NAMED_MAPS} ORDER BY p.name_key`).all() as unknown as Row[];
	return rows
		.filter((r) => isLogin(r.owner) && r.owner !== viewer)
		.map(({ mapId, name }) => ({ mapId, name }));
}

/** The map ids of the logins managing the person behind a map. */
export function managersOf(db: Db, mapId: number): number[] {
	const rows = db
		.prepare(
			`SELECT n.mapId FROM map m JOIN manager g ON g.person = m.owner
			 JOIN (${NAMED_MAPS}) n ON n.owner = g.manager WHERE m.id = ? ORDER BY n.mapId`
		)
		.all(mapId) as { mapId: number }[];
	return rows.map((r) => r.mapId);
}

export class NotManaged extends Error {}

/**
 * Renames a managed person and sets who else may edit their map, picked by map id so no email
 * ever reaches the page. The editor always stays a manager; picks that are no login are ignored.
 */
export function updateManaged(
	db: Db,
	editor: string,
	mapId: number,
	rawName: string,
	managerMaps: number[]
) {
	const map = editableMap(db, editor, mapId);
	if (!map?.managed) throw new NotManaged(String(mapId));
	const { owner } = db.prepare('SELECT owner FROM map WHERE id = ?').get(mapId) as {
		owner: string;
	};
	const chosen = new Set(managerMaps);
	const managers = new Set([
		editor,
		...(db.prepare(NAMED_MAPS).all() as unknown as Row[])
			.filter((r) => chosen.has(r.mapId) && isLogin(r.owner))
			.map((r) => r.owner)
	]);
	db.exec('BEGIN');
	try {
		setName(db, owner, rawName);
		db.prepare('DELETE FROM manager WHERE person = ?').run(owner);
		const add = db.prepare('INSERT INTO manager (person, manager) VALUES (?, ?)');
		for (const manager of managers) add.run(owner, manager);
		db.exec('COMMIT');
	} catch (e) {
		db.exec('ROLLBACK');
		throw e;
	}
}
