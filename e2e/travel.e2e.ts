import type { BrowserContext } from '@playwright/test';
import { MAP_STYLES } from '../src/lib/styles.ts';
import { expect, test } from './fixtures.ts';

// One database for the run (playwright.config.ts): the tests build on each other, in this order.
test.describe.configure({ mode: 'serial' });

const OPENFREEMAP = 'https://tiles.openfreemap.org/';
const EOX = 'https://tiles.maps.eox.at/';

/** Resolves once the map got a tile from that host: the policy let it ask, and it answered. */
const tileFrom = (context: BrowserContext, host: string) =>
	context.waitForEvent('response', {
		predicate: (response) => response.url().startsWith(host) && response.ok(),
		timeout: 20_000
	});

test('picks a name on the first visit', async ({ page }) => {
	await page.goto('/');
	await expect(page).toHaveURL(/\/name/);
	await page.getByRole('textbox').first().fill('Tom Tester');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByText('Tom Tester', { exact: true })).toBeVisible();
});

test('draws the map in every look', async ({ page, context }) => {
	for (const style of MAP_STYLES) {
		expect((await page.request.put('/api/style', { data: { style } })).ok()).toBe(true);
		const tiles = [tileFrom(context, OPENFREEMAP)];
		if (style === 'satellite') tiles.push(tileFrom(context, EOX));
		await page.goto('/');
		await Promise.all(tiles);
		await expect(page.locator('canvas.maplibregl-canvas')).toBeVisible();
	}
});

test('fills the map from a Timeline export', async ({ page }) => {
	await page.goto('/import');
	// Takeout's Records.json, three days in Lisbon
	const locations = ['2024-05-01', '2024-05-02', '2024-05-03'].map((day) => ({
		latitudeE7: 387223000,
		longitudeE7: -91393000,
		timestamp: `${day}T12:00:00Z`
	}));
	await page.locator('input[type=file][accept*=json]').setInputFiles({
		name: 'Records.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify({ locations }))
	});
	await expect(page.getByRole('heading', { name: 'What was found' })).toBeVisible();
	await expect(page.getByText('Portugal')).toBeVisible();
	await page.getByRole('button', { name: /^Save 1 stay/ }).click();
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByText('Portugal')).toBeVisible();
});

test('plays the journey with its music', async ({ page, context }) => {
	expect(
		(
			await page.request.post('/api/stays', {
				data: { stays: [{ country: 'JPN', from: '2025-03-01', to: '2025-03-14' }] }
			})
		).ok()
	).toBe(true);
	const tiles = tileFrom(context, OPENFREEMAP);
	await page.goto('/');
	await tiles;
	await page.getByRole('button', { name: 'Play the journey' }).click();
	// No place is known in Japan, so it lands in the main city
	await expect(page.locator('.caption')).toContainText('🇵🇹 Lisbon, Portugal');
	await expect(page.locator('.caption')).toContainText('🇯🇵 Tokyo, Japan', { timeout: 30_000 });
	await expect(page.locator('.step')).toHaveText('2/2');
});

test('opens the people pages', async ({ page }) => {
	for (const path of ['/people/new', '/name']) {
		const response = await page.goto(path);
		expect(response?.ok()).toBe(true);
	}
});

test('shows a shared journey to someone without a sign-in', async ({ page, guest }) => {
	await page.goto('/');
	await page.getByText('Share the journey').click();
	await page.getByRole('button', { name: 'Create link' }).first().click();
	const link = await page.getByLabel('Link to the journey with dates').inputValue();

	const tiles = tileFrom(guest.context(), OPENFREEMAP);
	await guest.goto(link);
	await tiles;
	await expect(guest.getByText("Tom Tester's journey")).toBeVisible();
	await guest.getByRole('button', { name: 'Play the journey' }).click();
	await expect(guest.locator('.caption')).toContainText('Tokyo', { timeout: 30_000 });
	await expect(guest.locator('.step')).toHaveText('2/2', { timeout: 30_000 });
});
