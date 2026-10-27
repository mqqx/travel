import type { Geometry } from 'geojson';
import { describe, expect, it } from 'vitest';
import { bearing, centre, distanceKm, greatCircle, largestBox, neighbours } from './geo';

const square = (x: number, y: number, size: number) => [
	[
		[x, y],
		[x + size, y],
		[x + size, y + size],
		[x, y + size],
		[x, y]
	]
];

describe('largestBox', () => {
	it('shouldBoxThePolygon_whenTheCountryIsOnePolygon', () => {
		expect(largestBox({ type: 'Polygon', coordinates: square(5, 45, 10) })).toEqual([
			5, 45, 15, 55
		]);
	});

	it('shouldBoxOnlyTheLargestPart_whenTheCountryHasOverseasParts', () => {
		const geometry: Geometry = {
			type: 'MultiPolygon',
			coordinates: [square(-54, 3, 2), square(-5, 42, 13), square(170, -20, 1)]
		};
		expect(largestBox(geometry)).toEqual([-5, 42, 8, 55]);
	});

	it('shouldFallBackToTheWorld_whenThereIsNoPolygon', () => {
		expect(largestBox({ type: 'Point', coordinates: [0, 0] })).toEqual([-180, -85, 180, 85]);
	});
});

describe('centre', () => {
	it('shouldPlaceTheLargestPart_whenTheCountryHasOverseasParts', () => {
		const geometry: Geometry = {
			type: 'MultiPolygon',
			coordinates: [square(-54, 3, 2), square(-5, 42, 10)]
		};
		expect(centre(geometry)).toEqual([0, 47]);
	});
});

describe('neighbours', () => {
	it('shouldPairCountries_whenTheirShapesShareABorder', () => {
		const feature = (id: string, x: number) => ({
			type: 'Feature' as const,
			properties: { id },
			geometry: { type: 'Polygon' as const, coordinates: square(x, 0, 1) }
		});
		const found = neighbours({
			type: 'FeatureCollection',
			features: [feature('AAA', 0), feature('BBB', 1), feature('CCC', 5)]
		});
		expect(found.get('AAA')).toEqual(new Set(['BBB']));
		expect(found.get('BBB')).toEqual(new Set(['AAA']));
		expect(found.has('CCC')).toBe(false);
	});
});

describe('distanceKm', () => {
	it('shouldMeasureOverTheGlobe_whenGivenTwoPoints', () => {
		// Berlin to Paris, about 880 km
		expect(distanceKm([13.4, 52.52], [2.35, 48.86])).toBeCloseTo(878, -1);
	});
});

describe('bearing', () => {
	it('shouldPointTheWayTheTargetLies_whenGivenTwoPoints', () => {
		expect(bearing([0, 0], [0, 10])).toBeCloseTo(0);
		expect(bearing([0, 0], [10, 0])).toBeCloseTo(90);
		expect(bearing([0, 10], [0, 0])).toBeCloseTo(180);
	});
});

describe('greatCircle', () => {
	it('shouldStartAndEndAtThePoints_whenFlying', () => {
		const path = greatCircle([13.4, 52.52], [-74, 40.7], 32);
		expect(path).toHaveLength(33);
		expect(path[0][0]).toBeCloseTo(13.4);
		expect(path[32][0]).toBeCloseTo(-74);
		expect(path[32][1]).toBeCloseTo(40.7);
		// Over the North Atlantic, north of both ends
		expect(Math.max(...path.map((p) => p[1]))).toBeGreaterThan(52.52);
	});

	it('shouldRunOnPastTheDateLine_whenCrossingThePacific', () => {
		const path = greatCircle([139.7, 35.7], [-122.4, 37.8], 32);
		expect(path.at(-1)![0]).toBeCloseTo(237.6);
		for (let i = 1; i < path.length; i++)
			expect(Math.abs(path[i][0] - path[i - 1][0])).toBeLessThan(180);
	});
});

describe('greatCircle with a bend', () => {
	it('shouldBowOutToTheRight_whenBent', () => {
		// Going east along the equator, right is south
		const east = greatCircle([0, 0], [20, 0], 16, 0.2);
		expect(east[8][1]).toBeLessThan(-3);
		expect(east[0]).toEqual([0, 0]);
		expect(east[16][0]).toBeCloseTo(20);
		expect(east[16][1]).toBeCloseTo(0);
		// The way back bows out the other side
		expect(greatCircle([20, 0], [0, 0], 16, 0.2)[8][1]).toBeGreaterThan(3);
	});
});
