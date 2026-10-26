import type { FeatureCollection } from 'geojson';
import { describe, expect, it } from 'vitest';
import { CountryIndex } from './locate';
import type { GeoPoint } from './points';
import { propose } from './propose';

// Two made-up square countries side by side: AAA west of 0°, BBB east of it
const square = (id: string, west: number) => ({
	type: 'Feature' as const,
	properties: { id },
	geometry: {
		type: 'Polygon' as const,
		coordinates: [
			[
				[west, 0],
				[west + 10, 0],
				[west + 10, 10],
				[west, 10],
				[west, 0]
			]
		]
	}
});
const index = new CountryIndex({
	type: 'FeatureCollection',
	features: [square('AAA', -10), square('BBB', 0)]
} satisfies FeatureCollection);

const at = (lon: number, day: string): GeoPoint => ({
	lat: 5,
	lon,
	day,
	at: Date.parse(`${day}T12:00:00Z`)
});

describe('propose', () => {
	it('shouldBridgeShortGapsAndSplitLongOnes_whenDaysArePerCountry', () => {
		const points = [
			at(-5, '2019-04-01'),
			at(-5, '2019-04-01'),
			at(-5, '2019-04-03'),
			at(-5, '2019-04-20'),
			at(5, '2019-04-02')
		];
		expect(propose(points, index, [], 2).stays).toEqual([
			{ country: 'AAA', from: '2019-04-20', to: '2019-04-20', points: 1, known: false },
			{ country: 'BBB', from: '2019-04-02', to: '2019-04-02', points: 1, known: false },
			{ country: 'AAA', from: '2019-04-01', to: '2019-04-03', points: 3, known: false }
		]);
	});

	it('shouldFlagAStay_whenTheMapAlreadyCoversIt', () => {
		const result = propose(
			[at(-5, '2019-04-02')],
			index,
			[{ id: 1, country: 'AAA', from: '2019-04-01', to: '2019-04-05' }],
			2
		);
		expect(result.stays[0].known).toBe(true);
	});

	it('shouldCountPointsAtSea_whenNoCountryIsNear', () => {
		expect(propose([at(50, '2019-04-02')], index, [], 2)).toEqual({ stays: [], unplaced: 1 });
	});

	it('shouldNameHome_whenOneCountryHoldsMostOfManyDays', () => {
		const homeDays = Array.from({ length: 90 }, (_, i) =>
			at(-5, new Date(Date.UTC(2020, 0, 1 + i * 2)).toISOString().slice(0, 10))
		);
		const trip = Array.from({ length: 10 }, (_, i) =>
			at(5, `2020-08-${String(i + 1).padStart(2, '0')}`)
		);
		expect(propose([...homeDays, ...trip], index, [], 2).home).toBe('AAA');
		expect(propose(trip, index, [], 2).home).toBeUndefined();
	});
});
