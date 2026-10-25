import { db } from '#lib/server/app.ts';
import { nameOf } from '#lib/server/people.ts';
import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals, url }) => {
	// Others only ever see a name, so everyone picks one before anything else
	const name = nameOf(db(), locals.user);
	if (!name && url.pathname !== '/name') redirect(303, '/name');
	return { user: locals.user, name, theme: locals.theme, locale: locals.locale };
};
