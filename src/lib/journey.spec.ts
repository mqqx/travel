import { describe, expect, it } from 'vitest';
import { greatCircle } from './geo';
import { along, legs, pathUpTo, stops, type Places } from './journey';

const TODAY = '2026-10-26';

describe('stops', () => {
	it('shouldVisitCountriesInOrder_whenStaysFollowEachOther', () => {
		const route = stops(
			[
				{ country: 'ITA', from: '2019-08-01', to: '2019-08-10' },
				{ country: 'FRA', from: '2019-07-20', to: '2019-07-31' }
			],
			{},
			TODAY
		);
		expect(route).toEqual([
			{ country: 'FRA', day: '2019-07-20' },
			{ country: 'ITA', day: '2019-08-01' }
		]);
	});

	it('shouldGoBackHome_whenATripLiesInsideWhereSomeoneLived', () => {
		const route = stops(
			[
				{ country: 'ITA', from: '2019-08-01', to: '2019-08-10' },
				{ country: 'FRA', from: '2019-08-11', to: '2019-08-14' },
				{ country: 'JPN', from: '2020-04-01', to: '2020-04-14' }
			],
			{ DEU: { from: '2015-09-01', until: null } },
			TODAY
		);
		// No hop home between Italy and France: the next trip starts the day after
		expect(route.map((s) => `${s.country} ${s.day}`)).toEqual([
			'DEU 2015-09-01',
			'ITA 2019-08-01',
			'FRA 2019-08-11',
			'DEU 2019-08-15',
			'JPN 2020-04-01',
			'DEU 2020-04-15'
		]);
	});

	it('shouldMoveOn_whenSomeoneLivedInOneCountryAfterAnother', () => {
		const route = stops(
			[{ country: 'DEU', from: '2012-03-01', to: '2012-03-05' }],
			{
				DEU: { from: '1990-05-01', until: '2010-08-31' },
				ESP: { from: '2010-09-01', until: null }
			},
			TODAY
		);
		expect(route.map((s) => s.country)).toEqual(['DEU', 'ESP', 'DEU', 'ESP']);
	});

	it('shouldLeaveOutWhatIsAhead_whenAStayIsPlanned', () => {
		const route = stops(
			[
				{ country: 'FRA', from: '2019-07-20', to: '2019-07-31' },
				{ country: 'JPN', from: '2027-04-01', to: '2027-04-14' }
			],
			{},
			TODAY
		);
		expect(route.map((s) => s.country)).toEqual(['FRA']);
	});

	it('shouldUseTheCountrysPlace_whenAStayHasNoneOfItsOwn', () => {
		const route = stops(
			[
				{ country: 'ITA', from: '2019-08-01', to: '2019-08-10', place: { lat: 41.9, lon: 12.5 } },
				{ country: 'FRA', from: '2019-08-11', to: '2019-08-14' }
			],
			{ DEU: { from: '2015-09-01', until: null } },
			TODAY,
			{ DEU: { lat: 48.1, lon: 11.6 }, ITA: { lat: 45.5, lon: 9.2 } }
		);
		expect(route.map((s) => s.place)).toEqual([
			{ lat: 48.1, lon: 11.6 },
			{ lat: 41.9, lon: 12.5 },
			undefined,
			{ lat: 48.1, lon: 11.6 }
		]);
	});

	it('shouldStayPut_whenTwoStaysAreInTheSameCountry', () => {
		const route = stops(
			[
				{ country: 'FRA', from: '2019-07-20', to: '2019-07-31' },
				{ country: 'FRA', from: '2020-07-20', to: '2020-07-31' }
			],
			{},
			TODAY
		);
		expect(route).toEqual([{ country: 'FRA', day: '2019-07-20' }]);
	});
});

describe('legs', () => {
	const places: Places = {
		centres: new Map([
			['DEU', [10.4, 51.1]],
			['FRA', [2.5, 46.6]],
			['BRA', [-53, -10]],
			['JPN', [138, 36]]
		]),
		neighbours: new Map([
			['DEU', new Set(['FRA'])],
			['FRA', new Set(['DEU', 'BRA'])],
			['BRA', new Set(['FRA'])]
		])
	};
	const at = (country: string) => ({ country, day: '2019-01-01' });

	it('shouldDrive_whenTheCountriesShareABorder', () => {
		expect(legs([at('DEU'), at('FRA'), at('JPN')], places).map((l) => l.mode)).toEqual([
			'car',
			'plane'
		]);
	});

	it('shouldLandWhereSomeoneWas_whenThePlaceIsKnown', () => {
		const [leg] = legs([at('DEU'), { ...at('FRA'), place: { lat: 43.3, lon: 5.4 } }], places);
		expect(leg.path[0]).toEqual([10.4, 51.1]);
		expect(leg.path.at(-1)![0]).toBeCloseTo(5.4);
		expect(leg.path.at(-1)![1]).toBeCloseTo(43.3);
	});

	it('shouldBendFurther_whenTheSameHopIsTakenAgain', () => {
		const [out, back, again] = legs([at('DEU'), at('JPN'), at('DEU'), at('JPN')], places);
		const middle = (leg: { path: [number, number][] }) => leg.path[32];
		const straight = greatCircle([10.4, 51.1], [138, 36], 64)[32];
		const off = (p: [number, number]) => Math.hypot(p[0] - straight[0], p[1] - straight[1]);
		expect(off(middle(again))).toBeGreaterThan(off(middle(out)));
		// There and back bow out on different sides
		expect(Math.sign(middle(out)[1] - straight[1])).not.toBe(
			Math.sign(middle(back)[1] - straight[1])
		);
	});

	it('shouldFly_whenTheBorderIsOverseas', () => {
		expect(legs([at('FRA'), at('BRA')], places)[0].mode).toBe('plane');
	});
});

describe('along', () => {
	it('shouldInterpolateBetweenPoints_whenPartWay', () => {
		const path: [number, number][] = [
			[0, 0],
			[10, 0],
			[10, 10]
		];
		expect(along(path, 0)).toEqual([0, 0]);
		expect(along(path, 0.25)).toEqual([5, 0]);
		expect(along(path, 1)).toEqual([10, 10]);
		expect(pathUpTo(path, 0.75)).toEqual([
			[0, 0],
			[10, 0],
			[10, 5]
		]);
	});
});
