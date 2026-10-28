/**
 * Runs the production build the way the host does, for the Playwright suite: behind a stand-in
 * for Cloudflare Access and a proxy that sets `x-forwarded-proto` like Traefik.
 *
 * The stand-in is a throwaway RSA key whose public half is served over https (the app only ever
 * asks `https://<team domain>/cdn-cgi/access/certs`, so the certificate is a self-signed one for
 * localhost, trusted by the app through NODE_EXTRA_CA_CERTS). A token for the test user is signed
 * with it and written to TOKEN_FILE for the tests to send as the CF_Authorization cookie. Every
 * start gets a fresh, empty data directory.
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer as createHttpServer, request } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { APP_PORT, AUDIENCE, JWKS_PORT, PORT, TOKEN_FILE, USER } from './env.ts';

const dir = mkdtempSync(join(tmpdir(), 'travel-e2e-'));
const issuer = `https://localhost:${JWKS_PORT}`;

execFileSync(
	'openssl',
	[
		'req',
		'-x509',
		'-newkey',
		'rsa:2048',
		'-nodes',
		'-days',
		'1',
		'-subj',
		'/CN=localhost',
		'-addext',
		'subjectAltName=DNS:localhost',
		'-keyout',
		join(dir, 'tls.key'),
		'-out',
		join(dir, 'tls.crt')
	],
	{ stdio: 'ignore' }
);

const { publicKey, privateKey } = await generateKeyPair('RS256');
const jwks = JSON.stringify({
	keys: [{ ...(await exportJWK(publicKey)), kid: 'e2e', alg: 'RS256' }]
});
createHttpsServer(
	{ key: readFileSync(join(dir, 'tls.key')), cert: readFileSync(join(dir, 'tls.crt')) },
	(_, res) => res.writeHead(200, { 'content-type': 'application/json' }).end(jwks)
).listen(JWKS_PORT);

writeFileSync(
	TOKEN_FILE,
	await new SignJWT({ email: USER })
		.setProtectedHeader({ alg: 'RS256', kid: 'e2e' })
		.setIssuer(issuer)
		.setAudience(AUDIENCE)
		.setIssuedAt()
		.setExpirationTime('6h')
		.sign(privateKey)
);

const app = spawn('node', ['build'], {
	stdio: 'inherit',
	env: {
		...process.env,
		NODE_ENV: 'production',
		NODE_EXTRA_CA_CERTS: join(dir, 'tls.crt'),
		CF_ACCESS_TEAM_DOMAIN: `localhost:${JWKS_PORT}`,
		CF_ACCESS_AUD: AUDIENCE,
		DATA_DIR: dir,
		PORT: String(APP_PORT),
		PROTOCOL_HEADER: 'x-forwarded-proto'
	}
});
app.on('exit', (code) => process.exit(code ?? 1));
process.on('SIGTERM', () => app.kill());

// Traefik's part: plain http here, so the app's own form posts count as same-origin
createHttpServer((req, res) => {
	const upstream = request(
		{
			port: APP_PORT,
			path: req.url,
			method: req.method,
			headers: { ...req.headers, 'x-forwarded-proto': 'http' }
		},
		(answer) => {
			res.writeHead(answer.statusCode ?? 502, answer.headers);
			answer.pipe(res);
		}
	);
	upstream.on('error', () => res.writeHead(502).end());
	req.pipe(upstream);
}).listen(PORT);
