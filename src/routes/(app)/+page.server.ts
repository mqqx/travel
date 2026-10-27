import { db } from '#lib/server/app.ts';
import { mapOf, residences, visits } from '#lib/server/maps.ts';
import { people } from '#lib/server/people.ts';
import { shareLinks } from '#lib/server/shares.ts';
import { placesOf, staysOf } from '#lib/server/stays.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	const map = mapOf(db(), locals.user);
	return {
		map,
		visits: visits(db(), map.id),
		stays: staysOf(db(), map.id),
		residences: residences(db(), map.id),
		places: placesOf(db(), map.id),
		shares: shareLinks(db(), map.id),
		people: people(db(), locals.user)
	};
};
