/** What the e2e server (serve.ts) and the tests agree on. */
export const PORT = 4173;
export const APP_PORT = 4174;
export const JWKS_PORT = 4175;
export const AUDIENCE = 'travel-e2e';
export const USER = 'tom@example.com';
/** Written by serve.ts on every start; gitignored. Not test-results/: Playwright empties that */
export const TOKEN_FILE = new URL('.access-token', import.meta.url).pathname;
