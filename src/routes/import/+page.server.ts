import { db } from '#lib/server/app.ts';
import { mapOf, visits } from '#lib/server/maps.ts';
import { editableMap } from '#lib/server/people.ts';
import { staysOf } from '#lib/server/stays.ts';
import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

/**
 * Fills a map from photos or a Google Maps Timeline export. The files are read in the browser;
 * the server only ever gets the stays picked on the review list, through `POST /api/stays`.
 * `?map=<id>` imports into a map the signed-in person manages instead of their own.
 */
export const load: PageServerLoad = ({ locals, url }) => {
	const own = mapOf(db(), locals.user).id;
	const asked = url.searchParams.get('map');
	const id = asked === null ? own : Number(asked);
	const map = Number.isSafeInteger(id) ? editableMap(db(), locals.user, id) : undefined;
	if (!map) error(404, locals.locale === 'de' ? 'Karte nicht gefunden' : 'Map not found');
	return {
		mapId: map.mapId,
		person: map.managed ? map.name : null,
		visits: visits(db(), map.mapId),
		stays: staysOf(db(), map.mapId)
	};
};
