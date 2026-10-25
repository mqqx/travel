import { db } from '#lib/server/app.ts';
import { mapOf, visits } from '#lib/server/maps.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	const map = mapOf(db(), locals.user);
	return { map, visits: visits(db(), map.id) };
};
