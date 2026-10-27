import { randomBytes } from 'node:crypto';
import type { Visits } from '../countries';
import { stops, type ShareDays, type ShareLink, type ShareLinks, type Stop } from '../journey';
import type { MapStyle } from '../styles';
import type { Db } from './db';
import { residences, visits } from './maps';
import { placesOf, staysOf } from './stays';

/**
 * Links that show a map's journey to anyone who has one, without signing in. A map has at most
 * one with the dates and one without; the token is the only secret, so it is long and random.
 * A link works until it expires or its owner stops sharing, which deletes it for good: sharing
 * again makes a new link.
 */

const LIVE = "(expires_at IS NULL OR expires_at > datetime('now'))";

/** A map's links that still work. */
export function shareLinks(db: Db, mapId: number): ShareLinks {
	const rows = db
		.prepare(`SELECT token, dates, expires_at AS expires FROM share WHERE map_id = ? AND ${LIVE}`)
		.all(mapId) as unknown as (ShareLink & { dates: number })[];
	const link = (dates: number): ShareLink | null => {
		const row = rows.find((r) => r.dates === dates);
		return row ? { token: row.token, expires: row.expires } : null;
	};
	return { withDates: link(1), withoutDates: link(0) };
}

export class InvalidDays extends Error {}

/**
 * The map's link with or without the dates, working for some days (null: until stopped). A
 * link that still works is kept as it is; an expired one makes way for a new one.
 */
export function share(db: Db, mapId: number, dates: boolean, days: ShareDays): ShareLink {
	if (days !== null && (!Number.isSafeInteger(days) || days < 1 || days > 365))
		throw new InvalidDays(String(days));
	db.prepare(`DELETE FROM share WHERE map_id = ? AND dates = ? AND NOT ${LIVE}`).run(
		mapId,
		dates ? 1 : 0
	);
	db.prepare(
		`INSERT INTO share (token, map_id, dates, expires_at)
		 VALUES (?, ?, ?, CASE WHEN ? IS NULL THEN NULL ELSE datetime('now', '+' || ? || ' days') END)
		 ON CONFLICT (map_id, dates) DO NOTHING`
	).run(randomBytes(24).toString('base64url'), mapId, dates ? 1 : 0, days, days);
	const links = shareLinks(db, mapId);
	return (dates ? links.withDates : links.withoutDates)!;
}

/** Stops sharing: the link stops working. */
export function unshare(db: Db, mapId: number, dates: boolean) {
	db.prepare('DELETE FROM share WHERE map_id = ? AND dates = ?').run(mapId, dates ? 1 : 0);
}

/** What a link shows: the journey and the countries on it, never the rest of the map. */
export interface SharedJourney {
	name: string;
	mapStyle: MapStyle;
	dates: boolean;
	/** Without the days when shared without dates */
	route: Stop[];
	/** The countries on the way, lived or visited */
	marks: Visits;
}

/** The journey behind a link that still works. */
export function sharedJourney(db: Db, token: string, today: string): SharedJourney | undefined {
	const row = db
		.prepare(
			`SELECT s.map_id AS mapId, s.dates, p.name, p.map_style AS mapStyle
			 FROM share s JOIN map m ON m.id = s.map_id JOIN person p ON p.email = m.owner
			 WHERE s.token = ? AND ${LIVE}`
		)
		.get(token) as { mapId: number; dates: number; name: string; mapStyle: MapStyle } | undefined;
	if (!row) return undefined;
	const dates = row.dates === 1;
	const route = stops(
		staysOf(db, row.mapId),
		residences(db, row.mapId),
		today,
		placesOf(db, row.mapId)
	).map((stop) => (dates ? stop : { country: stop.country, place: stop.place }));
	const all = visits(db, row.mapId);
	const marks: Visits = Object.fromEntries(
		route.map((s) => [s.country, all[s.country] === 'lived' ? 'lived' : 'visited'])
	);
	return { name: row.name, mapStyle: row.mapStyle, dates, route, marks };
}
