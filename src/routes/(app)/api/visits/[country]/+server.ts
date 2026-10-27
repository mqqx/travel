import { isStatus } from '#lib/countries.ts';
import { db } from '#lib/server/app.ts';
import { mapOf, setVisit, UnknownCountry } from '#lib/server/maps.ts';
import { editableMap } from '#lib/server/people.ts';
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/**
 * Marks a country on a map: `{ "status": "visited" | "lived" | "wish" | null, "map"?: id }`.
 * Without `map` it is the signed-in person's own; with it, one they own or manage.
 * JSON only, so a cross-site form can never post here (a JSON body needs a CORS preflight).
 */
export const PUT: RequestHandler = async ({ locals, params, request }) => {
	if (request.headers.get('content-type') !== 'application/json') error(415, 'JSON expected');
	const { status, map } = (await request.json()) as { status?: unknown; map?: unknown };
	if (status !== null && !isStatus(status)) error(400, 'Unknown status');

	let mapId = mapOf(db(), locals.user).id;
	if (map !== undefined) {
		if (!Number.isSafeInteger(map) || !editableMap(db(), locals.user, map as number))
			error(403, 'Not your map');
		mapId = map as number;
	}
	try {
		setVisit(db(), mapId, params.country, status);
	} catch (e) {
		if (e instanceof UnknownCountry) error(404, 'Unknown country');
		throw e;
	}
	return new Response(null, { status: 204 });
};
