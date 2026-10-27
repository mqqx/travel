import { db } from '#lib/server/app.ts';
import { sharedJourney } from '#lib/server/shares.ts';
import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

/** A journey shared by link, for anyone holding it; open without signing in (`hooks.server.ts`). */
export const load: PageServerLoad = ({ locals, params }) => {
	const journey = sharedJourney(db(), params.token, new Date().toISOString().slice(0, 10));
	if (!journey) error(404, locals.locale === 'de' ? 'Link nicht gefunden' : 'Link not found');
	return { journey };
};
