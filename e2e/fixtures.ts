import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PORT, TOKEN_FILE } from './env.ts';

/** Collects what the Content-Security-Policy blocks on every page of a context. */
function watchCsp(context: BrowserContext): string[] {
	const violations: string[] = [];
	context.on('console', (message) => {
		if (message.text().includes('Content Security Policy')) violations.push(message.text());
	});
	return violations;
}

/**
 * `page` is signed in through the stand-in for Cloudflare Access; `guest` is a browser without
 * a sign-in, as a shared link's visitor has. Either test fails when the policy blocked anything,
 * so a dependency that starts loading a script or a host from elsewhere shows up here.
 */
export const test = base.extend<{ guest: Page }>({
	context: async ({ context }, use) => {
		await context.addCookies([
			{
				name: 'CF_Authorization',
				value: readFileSync(TOKEN_FILE, 'utf8'),
				url: `http://localhost:${PORT}`
			}
		]);
		const violations = watchCsp(context);
		await use(context);
		expect(violations).toEqual([]);
	},
	guest: async ({ browser }, use) => {
		const context = await browser.newContext();
		const violations = watchCsp(context);
		await use(await context.newPage());
		await context.close();
		expect(violations).toEqual([]);
	}
});

export { expect };
