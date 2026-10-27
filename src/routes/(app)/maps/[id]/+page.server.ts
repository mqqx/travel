import { db } from '#lib/server/app.ts';
import { mapOf, residences, visits } from '#lib/server/maps.ts';
import { editableMap, viewableMap } from '#lib/server/people.ts';
import { shareLinks } from '#lib/server/shares.ts';
import { placesOf, staysOf } from '#lib/server/stays.ts';
import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

/**
 * Another map: editable for the people its owner is managed by, else read-only next to the
 * viewer's own for the comparison. `?compare` shows a managed map that way too.
 */
export const load: PageServerLoad = ({ locals, params, url }) => {
	const mine = mapOf(db(), locals.user);
	const id = Number(params.id);
	if (id === mine.id) redirect(303, '/');
	if (!Number.isSafeInteger(id)) error(404, notFound(locals.locale));

	const managed = editableMap(db(), locals.user, id);
	const comparing = url.searchParams.has('compare');
	if (managed && !comparing) {
		return {
			editable: true as const,
			mapId: id,
			person: managed.name,
			visits: visits(db(), id),
			stays: staysOf(db(), id),
			residences: residences(db(), id),
			places: placesOf(db(), id),
			shares: shareLinks(db(), id)
		};
	}
	const theirs = viewableMap(db(), locals.user, id);
	if (!theirs) error(404, notFound(locals.locale));
	return {
		editable: false as const,
		managed: Boolean(managed),
		comparing,
		mapId: id,
		person: theirs.name,
		theirs: visits(db(), id),
		theirStays: staysOf(db(), id),
		theirResidences: residences(db(), id),
		theirPlaces: placesOf(db(), id),
		mine: visits(db(), mine.id)
	};
};

const notFound = (locale: string) => (locale === 'de' ? 'Karte nicht gefunden' : 'Map not found');
