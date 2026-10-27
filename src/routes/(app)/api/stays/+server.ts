import { db } from '#lib/server/app.ts';
import { mapOf, visits } from '#lib/server/maps.ts';
import { editableMap } from '#lib/server/people.ts';
import { addStays, InvalidStay, placesOf, staysOf } from '#lib/server/stays.ts';
import type { NewStay, Places } from '#lib/stays.ts';
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** One import can bring years of trips, but not without end */
const MAX_STAYS = 5000;

/**
 * Adds stays to a map: `{ "stays": [{ "country", "from", "to", "place"? }], "places"?: { country:
 * place }, "map"?: id }`, the map being the signed-in person's own unless they name one they
 * manage. Answers with the map's stays, marks and places as they are now, since adding a stay
 * can mark its country visited.
 */
export const POST: RequestHandler = async ({ locals, request }) => {
	if (request.headers.get('content-type') !== 'application/json') error(415, 'JSON expected');
	const body = (await request.json()) as { stays?: unknown; places?: unknown; map?: unknown };
	if (!Array.isArray(body.stays) || body.stays.length > MAX_STAYS) error(400, 'Stays expected');
	const places = body.places ?? {};
	if (typeof places !== 'object' || places === null || Array.isArray(places))
		error(400, 'Places expected');

	let mapId = mapOf(db(), locals.user).id;
	if (body.map !== undefined) {
		if (!Number.isSafeInteger(body.map) || !editableMap(db(), locals.user, body.map as number))
			error(403, 'Not your map');
		mapId = body.map as number;
	}
	const stays = (body.stays as Partial<NewStay>[]).map(({ country, from, to, place }) => ({
		country,
		from,
		to,
		place: place && { lat: place.lat, lon: place.lon }
	})) as NewStay[];
	try {
		addStays(db(), mapId, stays, new Date().toISOString().slice(0, 10), places as Places);
	} catch (e) {
		if (e instanceof InvalidStay) error(400, 'Invalid stay');
		throw e;
	}
	return json({
		stays: staysOf(db(), mapId),
		visits: visits(db(), mapId),
		places: placesOf(db(), mapId)
	});
};
