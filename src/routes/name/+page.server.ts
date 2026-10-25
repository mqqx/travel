import { db } from '#lib/server/app.ts';
import { InvalidName, NameTaken, setName } from '#lib/server/people.ts';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions } from './$types';

export const actions: Actions = {
	default: async ({ locals, request }) => {
		const name = String((await request.formData()).get('name') ?? '');
		try {
			setName(db(), locals.user, name);
		} catch (e) {
			if (e instanceof InvalidName) return fail(400, { name, problem: 'invalid' as const });
			if (e instanceof NameTaken) return fail(409, { name, problem: 'taken' as const });
			throw e;
		}
		redirect(303, '/');
	}
};
