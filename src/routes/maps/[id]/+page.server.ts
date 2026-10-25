import { db } from '#lib/server/app.ts';
import { mapOf, visits } from '#lib/server/maps.ts';
import { viewableMap } from '#lib/server/people.ts';
import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

/** Someone else's map, read-only, next to the viewer's own for the comparison. */
export const load: PageServerLoad = ({ locals, params }) => {
	const mine = mapOf(db(), locals.user);
	const id = Number(params.id);
	if (id === mine.id) redirect(303, '/');
	const theirs = Number.isSafeInteger(id) ? viewableMap(db(), locals.user, id) : undefined;
	if (!theirs) error(404, locals.locale === 'de' ? 'Karte nicht gefunden' : 'Map not found');
	return { person: theirs.name, theirs: visits(db(), id), mine: visits(db(), mine.id) };
};
