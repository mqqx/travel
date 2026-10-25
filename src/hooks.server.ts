import { dev } from '$app/env';
import { CF_ACCESS_AUD, CF_ACCESS_TEAM_DOMAIN, DEV_USER } from '$app/env/private';
import { cloudflareAccessVerifier } from '#lib/server/auth.ts';
import { error } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';

const verify =
	CF_ACCESS_TEAM_DOMAIN && CF_ACCESS_AUD
		? cloudflareAccessVerifier(CF_ACCESS_TEAM_DOMAIN, CF_ACCESS_AUD)
		: null;

export const init: ServerInit = () => {
	if (!verify && !dev) {
		// Fail closed: without Access configured there is nobody the app could let in
		console.error(
			'CF_ACCESS_TEAM_DOMAIN and CF_ACCESS_AUD are not set; every request will be refused'
		);
	}
};

export const handle: Handle = async ({ event, resolve }) => {
	if (event.url.pathname === '/healthz') return new Response('ok');

	if (verify) {
		const token =
			event.request.headers.get('cf-access-jwt-assertion') ?? event.cookies.get('CF_Authorization');
		const email = await verify(token);
		if (!email) error(403, 'Nicht über Cloudflare Access angemeldet');
		event.locals.user = email;
	} else if (dev && DEV_USER) {
		event.locals.user = DEV_USER;
	} else {
		error(403, 'Anmeldung ist nicht eingerichtet');
	}

	const theme = event.cookies.get('theme');
	event.locals.theme = theme === 'light' || theme === 'dark' ? theme : 'system';

	return resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%travel.theme%', event.locals.theme)
	});
};
