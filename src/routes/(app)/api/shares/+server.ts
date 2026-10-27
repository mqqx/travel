import type { ShareDays } from '#lib/journey.ts';
import { db } from '#lib/server/app.ts';
import { mapOf } from '#lib/server/maps.ts';
import { editableMap } from '#lib/server/people.ts';
import { InvalidDays, share, unshare } from '#lib/server/shares.ts';
import { error, json } from '@sveltejs/kit';
import type { RequestEvent, RequestHandler } from './$types';

/** The map a request may share: `map` if given and the person may edit it, else their own. */
async function target({
	locals,
	request
}: RequestEvent): Promise<{ mapId: number; dates: boolean; body: Record<string, unknown> }> {
	if (request.headers.get('content-type') !== 'application/json') error(415, 'JSON expected');
	const body = (await request.json()) as Record<string, unknown>;
	const { dates, map } = body;
	if (typeof dates !== 'boolean') error(400, 'Say whether the link shows the dates');

	let mapId = mapOf(db(), locals.user).id;
	if (map !== undefined) {
		if (!Number.isSafeInteger(map) || !editableMap(db(), locals.user, map as number))
			error(403, 'Not your map');
		mapId = map as number;
	}
	return { mapId, dates, body };
}

/**
 * Shares the journey: `{ "dates": boolean, "days": number | null, "map"?: id }`, the link working
 * that many days (null: until stopped); answers the link, `{ "token", "expires" }`.
 */
export const PUT: RequestHandler = async (event) => {
	const { mapId, dates, body } = await target(event);
	const days = body.days ?? null;
	if (days !== null && typeof days !== 'number') error(400, 'Invalid days');
	try {
		return json(share(db(), mapId, dates, days as ShareDays));
	} catch (e) {
		if (e instanceof InvalidDays) error(400, 'Invalid days');
		throw e;
	}
};

/** Stops sharing it: `{ "dates": boolean, "map"?: id }`; the link stops working. */
export const DELETE: RequestHandler = async (event) => {
	const { mapId, dates } = await target(event);
	unshare(db(), mapId, dates);
	return new Response(null, { status: 204 });
};
