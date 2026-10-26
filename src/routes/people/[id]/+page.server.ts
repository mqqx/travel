import { db } from '#lib/server/app.ts';
import {
	addManaged,
	editableMap,
	InvalidName,
	logins,
	managersOf,
	NameTaken,
	updateManaged
} from '#lib/server/people.ts';
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

/** `/people/new` adds a person the signed-in login manages; `/people/<map id>` changes one. */
function managedMap(locals: App.Locals, param: string) {
	if (param === 'new') return null;
	const id = Number(param);
	const map = Number.isSafeInteger(id) ? editableMap(db(), locals.user, id) : undefined;
	if (!map?.managed)
		error(404, locals.locale === 'de' ? 'Person nicht gefunden' : 'Person not found');
	return map;
}

export const load: PageServerLoad = ({ locals, params }) => {
	const map = managedMap(locals, params.id);
	return {
		person: map && { mapId: map.mapId, name: map.name },
		managers: map ? managersOf(db(), map.mapId) : [],
		logins: logins(db(), locals.user)
	};
};

export const actions: Actions = {
	default: async ({ locals, params, request }) => {
		const map = managedMap(locals, params.id);
		const form = await request.formData();
		const name = String(form.get('name') ?? '');
		const managers = form.getAll('manager').map(Number);
		let mapId: number;
		try {
			mapId = map ? map.mapId : addManaged(db(), locals.user, name);
			updateManaged(db(), locals.user, mapId, name, managers);
		} catch (e) {
			if (e instanceof InvalidName)
				return fail(400, { name, managers, problem: 'invalid' as const });
			if (e instanceof NameTaken) return fail(409, { name, managers, problem: 'taken' as const });
			throw e;
		}
		redirect(303, `/maps/${mapId}`);
	}
};
