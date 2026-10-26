import { describe, expect, it } from 'vitest';
import { readTimeline, UnknownTimeline } from './timeline';

// Made-up samples at public landmarks: the Eiffel Tower, Tokyo station, the Golden Gate Bridge
const EIFFEL = { lat: 48.8584, lon: 2.2945 };
const TOKYO = { lat: 35.6812, lon: 139.7671 };
const GOLDEN_GATE = { lat: 37.8199, lon: -122.4783 };

const e7 = (p: { lat: number; lon: number }) => ({
	latitudeE7: Math.round(p.lat * 1e7),
	longitudeE7: Math.round(p.lon * 1e7)
});

const days = (result: { points: { day: string }[] }) => result.points.map((p) => p.day);

describe('readTimeline device export', () => {
	const device = {
		semanticSegments: [
			{
				startTime: '2024-05-01T15:00:00.000+02:00',
				endTime: '2024-05-01T17:30:00.000+02:00',
				startTimeTimezoneUtcOffsetMinutes: 120,
				endTimeTimezoneUtcOffsetMinutes: 120,
				visit: {
					hierarchyLevel: 0,
					probability: 0.9,
					topCandidate: {
						placeId: 'dummy-place',
						semanticType: 'UNKNOWN',
						probability: 0.8,
						placeLocation: { latLng: '48.8584°, 2.2945°' }
					}
				}
			},
			{
				startTime: '2024-05-02T00:30:00.000+09:00',
				endTime: '2024-05-02T02:00:00.000+09:00',
				timelinePath: [
					{ point: '35.6812°, 139.7671°', time: '2024-05-02T00:40:00.000+09:00' },
					{ point: '35.6900°, 139.7000°', time: '2024-05-02T01:10:00.000+09:00' }
				]
			}
		],
		rawSignals: [
			{
				position: {
					LatLng: '37.8199°, -122.4783°',
					accuracyMeters: 12,
					source: 'GPS',
					timestamp: '2024-05-03T23:30:00.000-07:00'
				}
			},
			{ wifiScan: { deliveryTime: '2024-05-03T23:31:00.000-07:00', devicesRecords: [] } }
		],
		userLocationProfile: { frequentPlaces: [] }
	};

	it('shouldReadVisitsPathsAndSignals_whenGivenAnOnDeviceExport', () => {
		const result = readTimeline(device);
		expect(result.format).toBe('device');
		expect(result.points).toEqual([
			{ ...EIFFEL, at: Date.parse('2024-05-01T13:00:00Z'), day: '2024-05-01' },
			{ ...TOKYO, at: Date.parse('2024-05-01T15:40:00Z'), day: '2024-05-02' },
			{ lat: 35.69, lon: 139.7, at: Date.parse('2024-05-01T16:10:00Z'), day: '2024-05-02' },
			{ ...GOLDEN_GATE, at: Date.parse('2024-05-04T06:30:00Z'), day: '2024-05-03' }
		]);
	});

	it('shouldTakeTheDayInTheTimestampsOffset_whenItDiffersFromTheUtcDay', () => {
		// 00:40 in Tokyo is still the previous day in UTC; 23:30 in California is the next
		const [, tokyo, , goldenGate] = readTimeline(device).points;
		expect(new Date(tokyo.at).toISOString().slice(0, 10)).toBe('2024-05-01');
		expect(tokyo.day).toBe('2024-05-02');
		expect(new Date(goldenGate.at).toISOString().slice(0, 10)).toBe('2024-05-04');
		expect(goldenGate.day).toBe('2024-05-03');
	});

	it('shouldYieldOnePointPerDay_whenAVisitSpansSeveralDays', () => {
		const result = readTimeline({
			semanticSegments: [
				{
					startTime: '2024-07-01T18:00:00.000+02:00',
					endTime: '2024-07-10T10:00:00.000+02:00',
					visit: { topCandidate: { placeLocation: { latLng: '48.8584°, 2.2945°' } } }
				}
			]
		});
		expect(days(result)).toEqual([
			'2024-07-01',
			'2024-07-02',
			'2024-07-03',
			'2024-07-04',
			'2024-07-05',
			'2024-07-06',
			'2024-07-07',
			'2024-07-08',
			'2024-07-09',
			'2024-07-10'
		]);
		// Each later day starts at local midnight there
		expect(result.points[1].at).toBe(Date.parse('2024-07-01T22:00:00Z'));
	});

	it('shouldSkipInaccurateAndNullIslandSignals_whenReadingRawSignals', () => {
		const result = readTimeline({
			rawSignals: [
				{
					position: {
						LatLng: '48.8584°, 2.2945°',
						accuracyMeters: 25_000,
						timestamp: '2024-05-01T12:00:00.000+02:00'
					}
				},
				{ position: { LatLng: '0°, 0°', timestamp: '2024-05-01T12:00:00.000+02:00' } }
			]
		});
		expect(result).toEqual({ format: 'device', points: [] });
	});
});

describe('readTimeline iOS export', () => {
	const ios = [
		{
			startTime: '2024-03-10T09:00:00.000+09:00',
			endTime: '2024-03-12T11:00:00.000+09:00',
			visit: {
				hierarchyLevel: '0',
				probability: '0.95',
				topCandidate: {
					probability: '0.9',
					semanticType: 'Unknown',
					placeID: 'dummy-place',
					placeLocation: 'geo:35.681200,139.767100'
				}
			}
		},
		{
			startTime: '2024-03-12T23:00:00.000+09:00',
			endTime: '2024-03-13T01:00:00.000+09:00',
			activity: {
				start: 'geo:35.681200,139.767100',
				end: 'geo:35.450000,139.630000',
				distanceMeters: '30000',
				topCandidate: { type: 'in passenger vehicle', probability: '0.8' }
			}
		},
		{
			startTime: '2024-03-12T23:00:00.000+09:00',
			endTime: '2024-03-13T01:00:00.000+09:00',
			timelinePath: [
				{ point: 'geo:35.600000,139.700000', durationMinutesOffsetFromStartTime: '90' }
			]
		}
	];

	it('shouldReadVisitsActivitiesAndPaths_whenGivenAnIosArray', () => {
		const result = readTimeline(ios);
		expect(result.format).toBe('ios');
		expect(days(result)).toEqual([
			'2024-03-10',
			'2024-03-11',
			'2024-03-12', // the activity's start in Tokyo that day folds into the visit's point
			'2024-03-13',
			'2024-03-13'
		]);
		expect(result.points[0]).toMatchObject(TOKYO);
		expect(result.points[3]).toMatchObject({ lat: 35.45, lon: 139.63 });
	});

	it('shouldTimePathPointsFromTheSegmentStart_whenOnlyAMinuteOffsetIsGiven', () => {
		const path = readTimeline(ios).points[4];
		expect(path).toEqual({
			lat: 35.6,
			lon: 139.7,
			at: Date.parse('2024-03-12T15:30:00Z'),
			day: '2024-03-13'
		});
	});
});

describe('readTimeline Records.json', () => {
	it('shouldReadLocations_whenGivenTakeoutRecords', () => {
		const result = readTimeline({
			locations: [
				{ ...e7(EIFFEL), accuracy: 20, timestamp: '2019-04-01T10:00:00.123Z' },
				{ ...e7(TOKYO), accuracy: 15, timestampMs: '1554112800000' }
			]
		});
		expect(result.format).toBe('records');
		expect(result.points).toEqual([
			{ ...EIFFEL, at: Date.parse('2019-04-01T10:00:00.123Z'), day: '2019-04-01' },
			{ ...TOKYO, at: 1554112800000, day: '2019-04-01' }
		]);
	});

	it('shouldApproximateTheLocalDayByLongitude_whenTimestampsAreUtc', () => {
		// 20:00 UTC is 05:00 next morning in Tokyo (lon 139.8 → +9 h) and 12:00 in San Francisco (-8 h)
		const result = readTimeline({
			locations: [
				{ ...e7(TOKYO), timestamp: '2019-04-01T20:00:00Z' },
				{ ...e7(GOLDEN_GATE), timestamp: '2019-04-02T06:00:00Z' }
			]
		});
		expect(days(result)).toEqual(['2019-04-02', '2019-04-01']);
	});

	it('shouldKeepOnePointPerDayAndCell_whenManyRecordsAreClose', () => {
		const base = Date.parse('2019-04-01T08:00:00Z');
		const locations = Array.from({ length: 5000 }, (_, i) => ({
			latitudeE7: 488584000 + (i % 100) * 1000, // wanders ~0.01°, one cell
			longitudeE7: 22945000,
			timestampMs: String(base + (i % 50) * 60_000)
		}));
		locations.push({ ...e7(TOKYO), timestampMs: String(base) });
		locations.push({ ...e7(EIFFEL), timestampMs: String(base + 86_400_000) });
		const result = readTimeline({ locations });
		expect(result.points.map((p) => [p.day, Math.round(p.lon)])).toEqual([
			['2019-04-01', 2],
			['2019-04-01', 140],
			['2019-04-02', 2]
		]);
	});

	it('shouldSkipInaccurateNullIslandAndBrokenEntries_whenReadingRecords', () => {
		const result = readTimeline({
			locations: [
				{ ...e7(EIFFEL), accuracy: 15_000, timestamp: '2019-04-01T10:00:00Z' },
				{ latitudeE7: 0, longitudeE7: 0, timestamp: '2019-04-01T10:00:00Z' },
				{ ...e7(EIFFEL), timestamp: 'yesterday' },
				{ timestamp: '2019-04-01T10:00:00Z' },
				null
			]
		});
		expect(result.points).toEqual([]);
	});

	it('shouldFoldUnsignedCoordinates_whenAnOldExportOverflowed', () => {
		const result = readTimeline({
			locations: [
				{
					latitudeE7: 378199000,
					longitudeE7: -1224783000 + 4_294_967_296,
					timestamp: '2019-04-01T20:00:00Z'
				}
			]
		});
		expect(result.points[0]).toMatchObject(GOLDEN_GATE);
	});
});

describe('readTimeline Semantic Location History', () => {
	it('shouldReadPlaceVisitsAndActivities_whenGivenAMonthFile', () => {
		const result = readTimeline({
			timelineObjects: [
				{
					activitySegment: {
						startLocation: e7(EIFFEL),
						endLocation: { latitudeE7: 488500000, longitudeE7: 23500000 },
						duration: {
							startTimestamp: '2019-04-01T07:00:00Z',
							endTimestamp: '2019-04-01T07:30:00Z'
						},
						activityType: 'WALKING'
					}
				},
				{
					placeVisit: {
						location: { ...e7(EIFFEL), name: 'Eiffel Tower', placeId: 'dummy-place' },
						duration: { startTimestampMs: '1554130800000', endTimestampMs: '1554141600000' }
					}
				}
			]
		});
		expect(result.format).toBe('semantic');
		expect(result.points).toEqual([
			{ ...EIFFEL, at: Date.parse('2019-04-01T07:00:00Z'), day: '2019-04-01' },
			{ lat: 48.85, lon: 2.35, at: Date.parse('2019-04-01T07:30:00Z'), day: '2019-04-01' }
		]);
	});

	it('shouldYieldOnePointPerDay_whenAPlaceVisitSpansSeveralDays', () => {
		const result = readTimeline({
			timelineObjects: [
				{
					placeVisit: {
						location: e7(TOKYO),
						duration: {
							startTimestamp: '2019-04-01T10:00:00Z', // 19:00 in Tokyo
							endTimestamp: '2019-04-03T16:00:00Z' // 01:00 on the 4th in Tokyo
						}
					}
				}
			]
		});
		expect(days(result)).toEqual(['2019-04-01', '2019-04-02', '2019-04-03', '2019-04-04']);
	});
});

describe('readTimeline unknown input', () => {
	it.each([
		['null', null],
		['a number', 42],
		['an empty array', []],
		['an array of strings', ['a', 'b']],
		['an unrelated object', { type: 'FeatureCollection', features: [] }]
	])('shouldThrowUnknownTimeline_whenGiven%s', (_, input) => {
		expect(() => readTimeline(input)).toThrow(UnknownTimeline);
	});
});
