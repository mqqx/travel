import { readFileSync } from 'node:fs';
import type { FeatureCollection } from 'geojson';
import { describe, expect, it } from 'vitest';
import { CountryIndex } from './locate';

// The shapes the map draws, so the import agrees with what is coloured
const index = new CountryIndex(
	JSON.parse(readFileSync('static/countries.geojson', 'utf8')) as FeatureCollection
);

describe('CountryIndex', () => {
	it('shouldFindTheCountry_whenThePointIsInland', () => {
		expect(index.at(48.8584, 2.2945)).toBe('FRA');
		expect(index.at(35.6812, 139.7671)).toBe('JPN');
		expect(index.at(-33.8568, 151.2153)).toBe('AUS');
	});

	it('shouldFindTheEnclave_whenThePointIsInAHole', () => {
		// Maseru lies in Lesotho, a hole in South Africa's shape
		expect(index.at(-29.31, 27.48)).toBe('LSO');
	});

	it('shouldTakeTheNearestCountry_whenThePointIsJustOffTheCoast', () => {
		// The bay of Nice, a few hundred metres out
		expect(index.at(43.69, 7.27)).toBe('FRA');
	});

	it('shouldFindNothing_whenThePointIsAtSea', () => {
		expect(index.at(30, -40)).toBeUndefined();
	});
});
