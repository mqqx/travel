import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cloudflareAccessVerifier } from './auth';

const TEAM = 'example.cloudflareaccess.com';
const AUD = 'dummy-audience';

let privateKey: CryptoKey;

beforeAll(async () => {
	const pair = await generateKeyPair('RS256');
	privateKey = pair.privateKey;
	const jwk = { ...(await exportJWK(pair.publicKey)), kid: 'test', alg: 'RS256' };
	vi.stubGlobal(
		'fetch',
		vi.fn(async (url: string | URL) => {
			expect(String(url)).toBe(`https://${TEAM}/cdn-cgi/access/certs`);
			return Response.json({ keys: [jwk] });
		})
	);
});

afterEach(() => vi.clearAllMocks());

function token(claims: { aud?: string; iss?: string; exp?: string } = {}) {
	return new SignJWT({ email: 'tom@example.com' })
		.setProtectedHeader({ alg: 'RS256', kid: 'test' })
		.setIssuer(claims.iss ?? `https://${TEAM}`)
		.setAudience(claims.aud ?? AUD)
		.setExpirationTime(claims.exp ?? '1h')
		.sign(privateKey);
}

describe('cloudflareAccessVerifier', () => {
	const verify = cloudflareAccessVerifier(TEAM, AUD);

	it('shouldReturnTheEmail_whenTheTokenIsValid', async () => {
		expect(await verify(await token())).toBe('tom@example.com');
	});

	it('shouldReject_whenTheTokenIsForAnotherApplication', async () => {
		expect(await verify(await token({ aud: 'another-app' }))).toBeNull();
	});

	it('shouldReject_whenTheTokenComesFromAnotherTeam', async () => {
		expect(await verify(await token({ iss: 'https://other.cloudflareaccess.com' }))).toBeNull();
	});

	it('shouldReject_whenTheTokenExpired', async () => {
		expect(await verify(await token({ exp: '-1m' }))).toBeNull();
	});

	it('shouldReject_whenThereIsNoToken', async () => {
		expect(await verify(null)).toBeNull();
		expect(await verify('not-a-jwt')).toBeNull();
	});
});
