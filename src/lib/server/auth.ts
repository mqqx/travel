import { createRemoteJWKSet, jwtVerify } from 'jose';

/**
 * Cloudflare Access puts a signed JWT on every request it lets through. The app
 * checks it itself, so a request that reaches the origin some other way than
 * through Access gets nowhere.
 */
export function cloudflareAccessVerifier(teamDomain: string, audience: string) {
	const issuer = `https://${teamDomain}`;
	const keys = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));

	return async (token: string | null | undefined): Promise<string | null> => {
		if (!token) return null;
		try {
			const { payload } = await jwtVerify(token, keys, { issuer, audience });
			return typeof payload.email === 'string' ? payload.email : null;
		} catch {
			return null;
		}
	};
}
