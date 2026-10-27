import { beforeEach, describe, expect, it } from 'vitest';
import { openDb, type Db } from './db';
import { mapOf, setResidence, setVisit } from './maps';
import { addManaged, setName } from './people';
import { InvalidDays, share, sharedJourney, shareLinks, unshare } from './shares';
import { addStays } from './stays';

let db: Db;
let map: number;
const TODAY = '2026-10-26';

beforeEach(() => {
	db = openDb(':memory:');
	setName(db, 'tom@example.com', 'Tom Tester');
	map = mapOf(db, 'tom@example.com').id;
	setVisit(db, map, 'DEU', 'lived');
	setResidence(db, map, 'DEU', { from: '2010-01-01', until: null });
	setVisit(db, map, 'BRA', 'wish');
	addStays(
		db,
		map,
		[
			{ country: 'FRA', from: '2019-04-03', to: '2019-04-10', place: { lat: 48.9, lon: 2.3 } },
			{ country: 'ITA', from: '2030-01-01', to: '2030-01-05' }
		],
		TODAY
	);
});

/** Moves a link's expiry, as if days had passed. */
const expire = (token: string, when: string) =>
	db.prepare('UPDATE share SET expires_at = ? WHERE token = ?').run(when, token);

describe('share', () => {
	it('shouldKeepTheSameLink_whenSharedAgainWhileItWorks', () => {
		const first = share(db, map, true, 7);
		expect(first.token).toMatch(/^[\w-]{32}$/);
		expect(share(db, map, true, 30)).toEqual(first);
		expect(share(db, map, false, null).token).not.toBe(first.token);
	});

	it('shouldExpireAfterTheDays_whenGivenDays', () => {
		const { expires } = share(db, map, true, 7);
		const days = (Date.parse(`${expires!.replace(' ', 'T')}Z`) - Date.now()) / 86_400_000;
		expect(days).toBeCloseTo(7, 1);
		expect(share(db, map, false, null).expires).toBeNull();
	});

	it('shouldMakeANewLink_whenTheOldOneExpired', () => {
		const old = share(db, map, true, 1);
		expire(old.token, '2020-01-01 00:00:00');
		expect(shareLinks(db, map).withDates).toBeNull();
		expect(share(db, map, true, 1).token).not.toBe(old.token);
	});

	it('shouldRefuse_whenTheDaysAreOutOfRange', () => {
		expect(() => share(db, map, true, 0 as 1)).toThrow(InvalidDays);
		expect(() => share(db, map, true, 1.5 as 1)).toThrow(InvalidDays);
		expect(() => share(db, map, true, 366 as 1)).toThrow(InvalidDays);
	});
});

describe('sharedJourney', () => {
	it('shouldShowTheJourneyWithItsDays_whenSharedWithDates', () => {
		const { token } = share(db, map, true, null);
		expect(sharedJourney(db, token, TODAY)).toEqual({
			name: 'Tom Tester',
			mapStyle: 'colorful',
			dates: true,
			route: [
				{ country: 'DEU', day: '2010-01-01' },
				{ country: 'FRA', day: '2019-04-03', place: { lat: 48.9, lon: 2.3 } },
				{ country: 'DEU', day: '2019-04-11' }
			],
			marks: { DEU: 'lived', FRA: 'visited' }
		});
	});

	it('shouldLeaveOutEveryDay_whenSharedWithoutDates', () => {
		const { token } = share(db, map, false, null);
		const journey = sharedJourney(db, token, TODAY)!;
		expect(journey.dates).toBe(false);
		expect(JSON.stringify(journey)).not.toMatch(/\d{4}-\d{2}-\d{2}/);
		expect(journey.route.map((s) => s.country)).toEqual(['DEU', 'FRA', 'DEU']);
	});

	it('shouldShowNoWishesNorTripsAhead_whenShared', () => {
		const { token } = share(db, map, true, null);
		const journey = sharedJourney(db, token, TODAY)!;
		expect(Object.keys(journey.marks)).not.toContain('BRA');
		expect(Object.keys(journey.marks)).not.toContain('ITA');
	});

	it('shouldShowNothing_whenUnsharedExpiredOrUnknown', () => {
		const withDates = share(db, map, true, null);
		const without = share(db, map, false, 7);
		unshare(db, map, true);
		expire(without.token, '2020-01-01 00:00:00');
		expect(sharedJourney(db, withDates.token, TODAY)).toBeUndefined();
		expect(sharedJourney(db, without.token, TODAY)).toBeUndefined();
		expect(sharedJourney(db, 'nope', TODAY)).toBeUndefined();
	});

	it('shouldShowTheirName_whenAManagedPersonsJourneyIsShared', () => {
		const child = addManaged(db, 'tom@example.com', 'Tina Tester');
		const { token } = share(db, child, true, null);
		expect(sharedJourney(db, token, TODAY)?.name).toBe('Tina Tester');
	});
});
