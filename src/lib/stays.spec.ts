import { describe, expect, it } from 'vitest';
import { daysBetween, formatStay, isDay } from './stays';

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
