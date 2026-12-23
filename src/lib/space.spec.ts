import { describe, expect, it } from 'vitest';
import { silhouette, sunAltitude, sunOver } from './space';

describe('sunOver', () => {
	it.each([
		['2026-03-20T12:07:00Z', 0, 0],
		['2026-06-21T12:02:00Z', 0, 23.4],
		['2026-12-21T18:00:00Z', -90, -23.4],
		['2026-09-23T00:00:00Z', 178, 0]
	])('shouldStandWhereItIsNoon_whenItIs %s', (when, lon, lat) => {
		const [sunLon, sunLat] = sunOver(new Date(when));
		expect(Math.abs(((sunLon - lon + 540) % 360) - 180)).toBeLessThan(1);
		expect(Math.abs(sunLat - lat)).toBeLessThan(0.6);
	});
});

describe('sunAltitude', () => {
	it.each([
		[[0, 0], 90],
		[[90, 0], 0],
		[[180, 0], -90],
		[[0, 60], 30]
	] as [[number, number], number][])('shouldDropWithDistance_whenSeenFrom %s', (from, altitude) => {
		expect(sunAltitude([0, 0], from)).toBeCloseTo(altitude);
	});
});

describe('silhouette', () => {
	const view = { zoom: 1, latitude: 0, pitch: 0, height: 800, fov: 36.87 };

	it('shouldBeCentred_whenLookedAtStraightOn', () => {
		const { offset, radius, across } = silhouette(view);
		expect(across).toBeCloseTo(radius);
		expect(offset).toBeCloseTo(0);
		// The globe is 163 px in radius; its edge lies further back, so it looks a little smaller
		expect(radius).toBeLessThan(163);
		expect(radius).toBeGreaterThan(130);
	});

	it('shouldDoubleRoughly_whenZoomedInByOne', () => {
		const ratio = silhouette({ ...view, zoom: 1 }).radius / silhouette({ ...view, zoom: 0 }).radius;
		expect(ratio).toBeGreaterThan(1.7);
		expect(ratio).toBeLessThan(2);
	});

	it('shouldStretchDownwards_whenTilted', () => {
		const { radius, across } = silhouette({ ...view, zoom: 3, pitch: 50 });
		expect(across).toBeLessThan(radius * 0.97);
		expect(across).toBeGreaterThan(radius * 0.5);
	});

	it('shouldSinkBelowTheMiddle_whenTilted', () => {
		expect(silhouette({ ...view, pitch: 40 }).offset).toBeGreaterThan(50);
	});
});
