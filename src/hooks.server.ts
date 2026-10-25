import { dev } from '$app/env';
import { CF_ACCESS_AUD, CF_ACCESS_TEAM_DOMAIN, DEV_USER } from '$app/env/private';
import { pickLocale } from '#lib/i18n.ts';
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

	const locale = pickLocale(
		event.cookies.get('locale'),
		event.request.headers.get('accept-language')
	);
	event.locals.locale = locale;
	const de = locale === 'de';

	if (verify) {
		const token =
			event.request.headers.get('cf-access-jwt-assertion') ?? event.cookies.get('CF_Authorization');
		const email = await verify(token);
		if (!email)
			error(
				403,
				de ? 'Nicht über Cloudflare Access angemeldet' : 'Not signed in through Cloudflare Access'
			);
		event.locals.user = email;
	} else if (dev && DEV_USER) {
		event.locals.user = DEV_USER;
	} else {
		error(403, de ? 'Anmeldung ist nicht eingerichtet' : 'Sign-in is not set up');
	}

	const theme = event.cookies.get('theme');
	event.locals.theme = theme === 'light' || theme === 'dark' ? theme : 'system';

	return resolve(event, {
		transformPageChunk: ({ html }) =>
			html.replace('%travel.theme%', event.locals.theme).replace('%travel.lang%', locale)
	});
};
