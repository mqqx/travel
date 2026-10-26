import { db } from '#lib/server/app.ts';
import { mapOf, visits } from '#lib/server/maps.ts';
import { editableMap } from '#lib/server/people.ts';
import { addStays, InvalidStay, staysOf } from '#lib/server/stays.ts';
import type { NewStay } from '#lib/stays.ts';
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** One import can bring years of trips, but not without end */
const MAX_STAYS = 5000;

/**
 * Adds stays to a map: `{ "stays": [{ "country", "from", "to" }], "map"?: id }`, the map being
 * the signed-in person's own unless they name one they manage. Answers with the map's stays
 * and marks as they are now, since adding a stay can mark its country visited.
 */
export const POST: RequestHandler = async ({ locals, request }) => {
	if (request.headers.get('content-type') !== 'application/json') error(415, 'JSON expected');
	const body = (await request.json()) as { stays?: unknown; map?: unknown };
	if (!Array.isArray(body.stays) || body.stays.length > MAX_STAYS) error(400, 'Stays expected');

	let mapId = mapOf(db(), locals.user).id;
	if (body.map !== undefined) {
		if (!Number.isSafeInteger(body.map) || !editableMap(db(), locals.user, body.map as number))
			error(403, 'Not your map');
		mapId = body.map as number;
	}
	const stays = (body.stays as Partial<NewStay>[]).map(({ country, from, to }) => ({
		country,
		from,
		to
	})) as NewStay[];
	try {
		addStays(db(), mapId, stays, new Date().toISOString().slice(0, 10));
	} catch (e) {
		if (e instanceof InvalidStay) error(400, 'Invalid stay');
		throw e;
	}
	return json({ stays: staysOf(db(), mapId), visits: visits(db(), mapId) });
};
