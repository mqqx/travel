import { db } from '#lib/server/app.ts';
import { editableMap } from '#lib/server/people.ts';
import { deleteStay, mapOfStay } from '#lib/server/stays.ts';
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** Deletes a stay from a map the signed-in person owns or manages; the country stays marked. */
export const DELETE: RequestHandler = ({ locals, params }) => {
	const id = Number(params.id);
	const mapId = Number.isSafeInteger(id) ? mapOfStay(db(), id) : undefined;
	if (mapId === undefined || !editableMap(db(), locals.user, mapId)) error(404, 'No such stay');
	deleteStay(db(), id);
	return new Response(null, { status: 204 });
};
