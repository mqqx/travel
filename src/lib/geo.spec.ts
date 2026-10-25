import type { Geometry } from 'geojson';
import { describe, expect, it } from 'vitest';
import { largestBox } from './geo';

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
