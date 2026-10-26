import { describe, expect, it } from 'vitest';
import {
	daysBetween,
	formatResidence,
	formatStay,
	inResidenceOrder,
	isDay,
	isResidence
} from './stays';

describe('isDay', () => {
	it('shouldAcceptOnlyRealDays_whenChecked', () => {
		expect(isDay('2024-02-29')).toBe(true);
		expect(isDay('2023-02-29')).toBe(false);
		expect(isDay('2024-1-05')).toBe(false);
		expect(isDay(20240105)).toBe(false);
	});
});

describe('formatStay', () => {
	// Intl puts thin and narrow no-break spaces around the dash
	const plain = (stay: { from: string; to: string }, locale: 'en' | 'de') =>
		formatStay(stay, locale).replace(/\s/g, ' ');

	it('shouldShowOneDayOrARange_whenFormatted', () => {
		expect(plain({ from: '2019-04-03', to: '2019-04-03' }, 'en')).toBe('Apr 3, 2019');
		expect(plain({ from: '2019-04-03', to: '2019-04-17' }, 'en')).toBe('Apr 3 – 17, 2019');
		expect(plain({ from: '2019-04-03', to: '2019-04-17' }, 'de')).toBe('3.–17. Apr. 2019');
	});
});

describe('daysBetween', () => {
	it('shouldCountCalendarDays_whenAcrossAMonth', () => {
		expect(daysBetween('2024-02-27', '2024-03-02')).toBe(4);
	});
});

describe('isResidence', () => {
	it('shouldAcceptAStartAndAnOptionalEnd_whenChecked', () => {
		expect(isResidence({ from: '2015-09-01', until: null })).toBe(true);
		expect(isResidence({ from: '2015-09-01', until: '2019-06-30' })).toBe(true);
		expect(isResidence({ from: '2015-09-01', until: '2014-01-01' })).toBe(false);
		expect(isResidence({ from: null, until: '2014-01-01' })).toBe(false);
		expect(isResidence(null)).toBe(false);
	});
});

describe('formatResidence', () => {
	it('shouldSaySince_whenSomeoneStillLivesThere', () => {
		expect(formatResidence({ from: '2015-09-01', until: null }, 'en')).toBe('since Sep 1, 2015');
		expect(formatResidence({ from: '2015-09-01', until: null }, 'de')).toBe('seit 1. Sept. 2015');
	});
});

describe('inResidenceOrder', () => {
	it('shouldListHomesByWhenTheyStarted_whenSomeHaveDates', () => {
		expect(
			inResidenceOrder(['AUT', 'ESP', 'DEU'], {
				ESP: { from: '2015-09-01', until: null },
				DEU: { from: '1990-05-01', until: '2015-08-31' }
			})
		).toEqual(['DEU', 'ESP', 'AUT']);
	});
});
