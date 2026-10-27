import { db } from '#lib/server/app.ts';
import { setMapStyle } from '#lib/server/people.ts';
import { isMapStyle } from '#lib/styles.ts';
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** Remembers how the signed-in person's map looks: `{ "style": "plain" | "colorful" | "satellite" }`. */
export const PUT: RequestHandler = async ({ locals, request }) => {
	if (request.headers.get('content-type') !== 'application/json') error(415, 'JSON expected');
	const { style } = (await request.json()) as { style?: unknown };
	if (!isMapStyle(style)) error(400, 'Unknown style');
	setMapStyle(db(), locals.user, style);
	return new Response(null, { status: 204 });
};
