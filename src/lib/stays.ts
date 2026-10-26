import type { Locale } from './i18n';

/** A time someone was in a country, by calendar day, both days included. */
export interface Stay {
	id: number;
	country: string;
	/** YYYY-MM-DD */
	from: string;
	to: string;
}

export type NewStay = Omit<Stay, 'id'>;

/** A real calendar day as YYYY-MM-DD; refuses 2024-02-30 and the like. */
export function isDay(value: unknown): value is string {
	if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
	const date = new Date(`${value}T00:00:00Z`);
	return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** "3 – 17 Apr 2019", or one day when a stay starts and ends on it. */
export function formatStay(stay: Pick<Stay, 'from' | 'to'>, locale: Locale): string {
	const format = new Intl.DateTimeFormat(locale, {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		timeZone: 'UTC'
	});
	const from = new Date(`${stay.from}T00:00:00Z`);
	if (stay.from === stay.to) return format.format(from);
	return format.formatRange(from, new Date(`${stay.to}T00:00:00Z`));
}

/** Days from one day to another; positive when `to` is later. */
export const daysBetween = (from: string, to: string): number =>
	Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** Most recent first, the way a country card lists them. */
export const byLatest = (a: Stay, b: Stay) => b.from.localeCompare(a.from) || b.id - a.id;
