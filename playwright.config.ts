import { defineConfig, devices } from '@playwright/test';
import { PORT } from './e2e/env.ts';

/**
 * Browser tests against the production build (`npm run e2e` builds it first): the one layer the
 * Vitest suite can't reach, chiefly the Content-Security-Policy (docs/decisions.md D12), which
 * only a browser enforces. They load the real map tiles, so they need the internet.
 */
export default defineConfig({
	testDir: 'e2e',
	// Vitest owns src/**/*.spec.ts; keep the two runners from picking up each other's files
	testMatch: '**/*.e2e.ts',
	// One database for the whole run, filled as the tests go
	fullyParallel: false,
	workers: 1,
	reporter: [['list']],
	use: {
		// Playwright turns the sandbox off by default; keep it on so a Chromium bug stays in the browser
		chromiumSandbox: true,
		baseURL: `http://localhost:${PORT}`,
		locale: 'en-US',
		trace: 'retain-on-failure'
	},
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	webServer: {
		command: 'node e2e/serve.ts',
		url: `http://localhost:${PORT}/healthz`,
		// Never reuse: every start has a fresh database and a new signing key
		reuseExistingServer: false,
		stdout: 'pipe',
		stderr: 'pipe'
	}
});
