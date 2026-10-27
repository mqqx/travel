import { db } from '#lib/server/app.ts';
import { InvalidName, NameTaken, setMapStyle, setName } from '#lib/server/people.ts';
import { isMapStyle } from '#lib/styles.ts';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions } from './$types';

export const actions: Actions = {
	default: async ({ locals, request }) => {
		const form = await request.formData();
		const name = String(form.get('name') ?? '');
		const style = String(form.get('style') ?? '');
		try {
			setName(db(), locals.user, name);
		} catch (e) {
			if (e instanceof InvalidName) return fail(400, { name, style, problem: 'invalid' as const });
			if (e instanceof NameTaken) return fail(409, { name, style, problem: 'taken' as const });
			throw e;
		}
		if (isMapStyle(style)) setMapStyle(db(), locals.user, style);
		redirect(303, '/');
	}
};
