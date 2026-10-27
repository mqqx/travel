import { messages, type Locale } from './i18n';

/** A time someone was in a country, by calendar day, both days included. */
export interface Stay {
	id: number;
	country: string;
	/** YYYY-MM-DD */
	from: string;
	to: string;
	/** Roughly where, when an import knew: where most of its points were */
	place: Place | null;
}

export type NewStay = Omit<Stay, 'id' | 'place'> & { place?: Place | null };

/**
 * Roughly where someone was, to a tenth of a degree (about 10 km): enough for the journey
 * to land in the right part of a country, not enough to point at a house.
 */
export interface Place {
	lat: number;
	lon: number;
}

/** A map's places by country: where in each country someone was most. */
export type Places = Record<string, Place>;

const tenth = (value: number) => Math.round(value * 10) / 10;

export const roundPlace = ({ lat, lon }: Place): Place => ({ lat: tenth(lat), lon: tenth(lon) });

export const isPlace = (value: unknown): value is Place => {
	const p = value as Partial<Place> | null;
	return (
		typeof p === 'object' &&
		p !== null &&
		typeof p.lat === 'number' &&
		typeof p.lon === 'number' &&
		Math.abs(p.lat) <= 90 &&
		Math.abs(p.lon) <= 180
	);
};

/** When someone lived in a country they marked lived; no `until` while they still live there. */
export interface Residence {
	/** YYYY-MM-DD */
	from: string;
	until: string | null;
}

/** A map's residences by country; lived countries without dates are left out. */
export type Residences = Record<string, Residence>;

export const isResidence = (value: unknown): value is Residence => {
	const r = value as Partial<Residence> | null;
	return (
		typeof r === 'object' &&
		r !== null &&
		isDay(r.from) &&
		(r.until === null || (isDay(r.until) && r.until >= r.from))
	);
};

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

/** "Sep 1, 2015 – Jun 30, 2019", or "since Sep 1, 2015" while someone still lives there. */
export const formatResidence = (residence: Residence, locale: Locale): string =>
	residence.until
		? formatStay({ from: residence.from, to: residence.until }, locale)
		: messages[locale].livedSince(formatStay({ from: residence.from, to: residence.from }, locale));

/** Lived countries in the order someone lived there; those without dates last, as they came. */
export const inResidenceOrder = (ids: string[], residences: Residences): string[] =>
	ids.toSorted(
		(a, b) =>
			(residences[a]?.from ?? '9999').localeCompare(residences[b]?.from ?? '9999') ||
			a.localeCompare(b)
	);
