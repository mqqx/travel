import { db } from '#lib/server/app.ts';
import { managedBy, me } from '#lib/server/people.ts';
import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals, url }) => {
	// Others only ever see a name, so everyone picks one before anything else
	const person = me(db(), locals.user);
	if (!person && url.pathname !== '/name') redirect(303, '/name');
	return {
		user: locals.user,
		name: person?.name,
		managed: person ? managedBy(db(), locals.user) : [],
		mapStyle: person?.mapStyle ?? 'colorful',
		theme: locals.theme,
		locale: locals.locale
	};
};
