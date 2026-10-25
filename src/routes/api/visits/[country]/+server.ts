import { isStatus } from '#lib/countries.ts';
import { db } from '#lib/server/app.ts';
import { mapOf, setVisit, UnknownCountry } from '#lib/server/maps.ts';
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/**
 * Marks a country on the signed-in person's map: `{ "status": "visited" | "lived" | "wish" | null }`.
 * JSON only, so a cross-site form can never post here (a JSON body needs a CORS preflight).
 */
export const PUT: RequestHandler = async ({ locals, params, request }) => {
	if (request.headers.get('content-type') !== 'application/json') error(415, 'JSON erwartet');
	const { status } = (await request.json()) as { status?: unknown };
	if (status !== null && !isStatus(status)) error(400, 'Unbekannter Status');

	const map = mapOf(db(), locals.user);
	try {
		setVisit(db(), map.id, params.country, status);
	} catch (e) {
		if (e instanceof UnknownCountry) error(404, 'Unbekanntes Land');
		throw e;
	}
	return new Response(null, { status: 204 });
};
