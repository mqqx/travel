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
	const theme = event.cookies.get('theme');
	event.locals.theme = theme === 'light' || theme === 'dark' ? theme : 'system';

	// A shared journey is for anyone holding its link; this route alone is open, and it reads
	// nothing about who signed in. Cloudflare Access lets /share through (see README).
	if (event.route.id === PUBLIC_ROUTE) {
		// Never cached: once its owner stops sharing, the link must stop working
		const response = await resolve(event, { transformPageChunk: page(event.locals) });
		response.headers.set('cache-control', 'private, no-store');
		response.headers.set('x-robots-tag', 'noindex');
		return secured(response);
	}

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

	return secured(await resolve(event, { transformPageChunk: page(event.locals) }));
};

const PUBLIC_ROUTE = '/share/[token]';

/**
 * The headers the CSP (vite.config.ts) leaves out. `same-origin` keeps the path out of the
 * map tile requests: on a shared journey the path is the link's secret.
 */
function secured(response: Response) {
	response.headers.set('x-content-type-options', 'nosniff');
	response.headers.set('referrer-policy', 'same-origin');
	return response;
}

/** Stamps the remembered look and the language onto <html>, so the first paint is right. */
const page =
	({ theme, locale }: App.Locals) =>
	({ html }: { html: string }) =>
		html.replace('%travel.theme%', theme).replace('%travel.lang%', locale);
