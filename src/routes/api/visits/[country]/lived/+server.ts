import { db } from '#lib/server/app.ts';
import { mapOf, NotLived, setResidence } from '#lib/server/maps.ts';
import { editableMap } from '#lib/server/people.ts';
import { isResidence } from '#lib/stays.ts';
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/**
 * Sets when someone lived in a country marked lived:
 * `{ "residence": { "from", "until" | null } | null, "map"?: id }`, null forgetting the dates.
 */
export const PUT: RequestHandler = async ({ locals, params, request }) => {
	if (request.headers.get('content-type') !== 'application/json') error(415, 'JSON expected');
	const { residence, map } = (await request.json()) as { residence?: unknown; map?: unknown };
	if (residence !== null && !isResidence(residence)) error(400, 'Invalid dates');

	let mapId = mapOf(db(), locals.user).id;
	if (map !== undefined) {
		if (!Number.isSafeInteger(map) || !editableMap(db(), locals.user, map as number))
			error(403, 'Not your map');
		mapId = map as number;
	}
	try {
		setResidence(
			db(),
			mapId,
			params.country,
			residence && { from: residence.from, until: residence.until }
		);
	} catch (e) {
		if (e instanceof NotLived) error(409, 'Not marked lived');
		throw e;
	}
	return new Response(null, { status: 204 });
};
