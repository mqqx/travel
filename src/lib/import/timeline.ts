import type { GeoPoint } from './points';

/**
 * Reads where and when someone was from a Google Maps Timeline / Location History export.
 * Pure: the caller parses the JSON, this only walks it. Four shapes Google has produced:
 *
 * - `device`: the Android on-device export (2024+, `Timeline.json`), an object with
 *   `semanticSegments`, `rawSignals` and `userLocationProfile`; coordinates as `"48.8584°, 2.2945°"`.
 * - `ios`: the iOS Google Maps export, a top-level array of segments; coordinates as
 *   `"geo:48.858400,2.294500"`, path points timed in minutes from the segment's start.
 * - `records`: Takeout's `Records.json`, `{ locations: [...] }` with E7 coordinates, often millions.
 * - `semantic`: Takeout's monthly Semantic Location History files, `{ timelineObjects: [...] }`.
 *
 * Field names vary between export versions, so every reader accepts the plausible variants.
 */
export type TimelineFormat = 'device' | 'ios' | 'records' | 'semantic';

export interface TimelineResult {
	format: TimelineFormat;
	points: GeoPoint[];
}

/** The input is none of the known Timeline shapes. */
export class UnknownTimeline extends Error {
	constructor(message = 'Not a Google Timeline export') {
		super(message);
		this.name = 'UnknownTimeline';
	}
}

/** Points less precise than this say little about where someone was. */
const MAX_ACCURACY_METERS = 10_000;
/** A stay longer than this is broken data, not a stay; it is cut there rather than looped over. */
const MAX_SPAN_DAYS = 400;
const DAY_MS = 86_400_000;

type Json = Record<string, unknown>;

/** A moment and the UTC offset in minutes it was written in; null when it was UTC (Z or ms). */
interface Stamp {
	at: number;
	offset: number | null;
}

interface LatLon {
	lat: number;
	lon: number;
}

export function readTimeline(json: unknown): TimelineResult {
	const sink = new Sink();
	if (Array.isArray(json)) {
		if (!json.some(isSegment)) throw new UnknownTimeline();
		for (const segment of json) readSegment(segment, sink);
		return { format: 'ios', points: sink.points };
	}
	if (!isObject(json)) throw new UnknownTimeline();
	if (Array.isArray(json.semanticSegments) || Array.isArray(json.rawSignals)) {
		for (const segment of arrayOf(json.semanticSegments)) readSegment(segment, sink);
		for (const signal of arrayOf(json.rawSignals)) readRawSignal(signal, sink);
		return { format: 'device', points: sink.points };
	}
	if (Array.isArray(json.locations)) {
		for (const location of json.locations) readRecord(location, sink);
		return { format: 'records', points: sink.points };
	}
	if (Array.isArray(json.timelineObjects)) {
		for (const object of json.timelineObjects) readTimelineObject(object, sink);
		return { format: 'semantic', points: sink.points };
	}
	throw new UnknownTimeline();
}

/**
 * Collects points, keeping at most one per day and ~0.1° cell (about 11 km), the first one seen.
 * One hash lookup per point, so even a Records.json with millions of entries stays linear.
 */
class Sink {
	readonly points: GeoPoint[] = [];
	private readonly seen = new Set<string>();

	add(where: LatLon, at: number, day: string): void {
		const key = `${day}|${Math.round(where.lat * 10)}|${Math.round(where.lon * 10)}`;
		if (this.seen.has(key)) return;
		this.seen.add(key);
		this.points.push({ lat: where.lat, lon: where.lon, at, day });
	}

	/** One point at a moment, on the local day there. */
	at(where: LatLon | null, when: Stamp | null): void {
		if (!where || !when) return;
		this.add(where, when.at, localDay(when, where));
	}

	/** One point for every local day from `start` to `end`, both included, at one place. */
	span(where: LatLon | null, start: Stamp | null, end: Stamp | null): void {
		if (!where || !start) return;
		const first = localDay(start, where);
		this.add(where, start.at, first);
		if (!end || end.at <= start.at) return;
		const last = localDay(end, where);
		const offsetMs = offsetMinutes(start, where) * 60_000;
		let midnight = Date.parse(`${first}T00:00:00Z`);
		for (let i = 1; i <= MAX_SPAN_DAYS; i++) {
			midnight += DAY_MS;
			const day = isoDay(midnight);
			if (day > last) break;
			// Local midnight of that day, as a moment; never past the end of the stay
			this.add(where, Math.min(midnight - offsetMs, end.at), day);
		}
	}
}

/**
 * The local calendar day of a moment at a place. With an offset in the timestamp that offset
 * decides. A UTC timestamp (`Z` or epoch ms, as Records.json and Semantic History have) carries
 * no local time, so the offset is approximated from the longitude: round(lon / 15) hours, the
 * solar time zone. That is wrong by an hour or so near zone edges and in odd zones (China, India,
 * Spain), which only moves the day for points close to midnight.
 */
function localDay(when: Stamp, where: LatLon): string {
	return isoDay(when.at + offsetMinutes(when, where) * 60_000);
}

function offsetMinutes(when: Stamp, where: LatLon): number {
	return when.offset ?? Math.round(where.lon / 15) * 60;
}

function isoDay(ms: number): string {
	return new Date(ms).toISOString().slice(0, 10);
}

// --- device / iOS segments ------------------------------------------------------------------

function isSegment(value: unknown): boolean {
	return (
		isObject(value) &&
		('startTime' in value || 'visit' in value || 'activity' in value || 'timelinePath' in value)
	);
}

/**
 * A semantic segment of the on-device (Android) or iOS export: a visit, an activity, or a path.
 * Android writes `startTimeTimezoneUtcOffsetMinutes` next to the times; it wins over the
 * offset in the string when present.
 */
function readSegment(value: unknown, sink: Sink): void {
	if (!isObject(value)) return;
	const start = withOffset(readStamp(value.startTime), value.startTimeTimezoneUtcOffsetMinutes);
	const end = withOffset(readStamp(value.endTime), value.endTimeTimezoneUtcOffsetMinutes);

	if (isObject(value.visit)) {
		const candidate = value.visit.topCandidate ?? value.visit.top_candidate;
		const place = isObject(candidate)
			? (candidate.placeLocation ?? candidate.place_location)
			: null;
		sink.span(readLatLng(place), start, end);
	}
	if (isObject(value.activity)) {
		sink.at(readLatLng(value.activity.start), start);
		sink.at(readLatLng(value.activity.end), end ?? start);
	}
	for (const step of arrayOf(value.timelinePath)) {
		if (!isObject(step)) continue;
		const where = readLatLng(step.point ?? step.latLng);
		const time = readStamp(step.time ?? step.timestamp);
		if (time) {
			sink.at(where, time);
			continue;
		}
		// iOS: minutes after the segment's start, in the segment's offset
		const minutes = toNumber(step.durationMinutesOffsetFromStartTime);
		if (start && minutes !== null) {
			sink.at(where, { at: start.at + minutes * 60_000, offset: start.offset });
		}
	}
}

/** A raw position fix of the on-device export (`rawSignals[].position`). */
function readRawSignal(value: unknown, sink: Sink): void {
	if (!isObject(value) || !isObject(value.position)) return;
	const position = value.position;
	if (tooInaccurate(position.accuracyMeters ?? position.accuracy)) return;
	const where = readLatLng(position.LatLng ?? position.latLng ?? position.point);
	sink.at(where, readStamp(position.timestamp ?? position.time));
}

// --- Takeout -----------------------------------------------------------------------------------

/** One entry of Records.json. */
function readRecord(value: unknown, sink: Sink): void {
	if (!isObject(value)) return;
	if (tooInaccurate(value.accuracy ?? value.accuracyMeters)) return;
	sink.at(readE7(value), readStamp(value.timestamp ?? value.timestampMs));
}

/** One `placeVisit` or `activitySegment` of a Semantic Location History month. */
function readTimelineObject(value: unknown, sink: Sink): void {
	if (!isObject(value)) return;
	const visit = value.placeVisit;
	if (isObject(visit)) {
		const [start, end] = readDuration(visit.duration);
		// The place's coordinates, or the centre of the visit's raw points when they are missing
		const where = readE7(visit.location) ?? readE7(visit);
		sink.span(where, start, end);
	}
	const activity = value.activitySegment;
	if (isObject(activity)) {
		const [start, end] = readDuration(activity.duration);
		sink.at(readE7(activity.startLocation), start);
		sink.at(readE7(activity.endLocation), end ?? start);
		const raw = isObject(activity.simplifiedRawPath) ? activity.simplifiedRawPath.points : null;
		for (const point of arrayOf(raw)) {
			if (!isObject(point) || tooInaccurate(point.accuracyMeters ?? point.accuracy)) continue;
			sink.at(readE7(point), readStamp(point.timestamp ?? point.timestampMs));
		}
	}
}

function readDuration(value: unknown): [Stamp | null, Stamp | null] {
	if (!isObject(value)) return [null, null];
	return [
		readStamp(value.startTimestamp ?? value.startTimestampMs),
		readStamp(value.endTimestamp ?? value.endTimestampMs)
	];
}

// --- values ------------------------------------------------------------------------------------

const ISO =
	/^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i;

/**
 * A timestamp: an ISO string with an offset, with `Z`, without either (read as the local wall
 * clock), or epoch milliseconds as a number or a digit string (`timestampMs`).
 */
function readStamp(value: unknown): Stamp | null {
	if (typeof value === 'number') return Number.isFinite(value) ? { at: value, offset: null } : null;
	if (typeof value !== 'string') return null;
	const text = value.trim();
	if (/^\d{10,}$/.test(text)) return { at: Number(text), offset: null };
	const match = ISO.exec(text);
	if (!match) return null;
	const [, date, hours, minutes, seconds = '00', fraction = '', zone] = match;
	const wall = Date.parse(`${date}T${hours}:${minutes}:${seconds}${fraction.slice(0, 4)}Z`);
	if (Number.isNaN(wall)) return null;
	if (!zone) return { at: wall, offset: 0 };
	if (zone.toUpperCase() === 'Z') return { at: wall, offset: null };
	const sign = zone.startsWith('-') ? -1 : 1;
	const digits = zone.slice(1).replace(':', '');
	const offset = sign * (Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2)));
	return { at: wall - offset * 60_000, offset };
}

function withOffset(stamp: Stamp | null, minutes: unknown): Stamp | null {
	const offset = toNumber(minutes);
	return stamp && offset !== null ? { at: stamp.at, offset } : stamp;
}

const PAIR = /(-?\d+(?:\.\d+)?)\s*°?\s*,\s*(-?\d+(?:\.\d+)?)/;

/** `"48.8584°, 2.2945°"`, `"geo:48.858400,2.294500"`, or an object holding either or E7 values. */
function readLatLng(value: unknown): LatLon | null {
	if (typeof value === 'string') {
		const match = PAIR.exec(value);
		return match ? valid(Number(match[1]), Number(match[2])) : null;
	}
	if (!isObject(value)) return null;
	const text = value.latLng ?? value.LatLng ?? value.point ?? value.placeLocation;
	if (typeof text === 'string') return readLatLng(text);
	return (
		readE7(value) ??
		valid(
			toNumber(value.latitude ?? value.lat),
			toNumber(value.longitude ?? value.lng ?? value.lon)
		)
	);
}

/**
 * `latitudeE7`/`longitudeE7` (or `latE7`/`lngE7`, or `centerLatE7`/`centerLngE7`).
 * Some old exports wrote negative values as unsigned 32-bit integers; those are folded back.
 */
function readE7(value: unknown): LatLon | null {
	if (!isObject(value)) return null;
	const lat = toNumber(value.latitudeE7 ?? value.latE7 ?? value.centerLatE7);
	const lon = toNumber(value.longitudeE7 ?? value.lngE7 ?? value.lonE7 ?? value.centerLngE7);
	if (lat === null || lon === null) return null;
	return valid(unsigned(lat, 900_000_000) / 1e7, unsigned(lon, 1_800_000_000) / 1e7);
}

function unsigned(e7: number, limit: number): number {
	return e7 > limit ? e7 - 4_294_967_296 : e7;
}

/** A usable position: finite, on the globe, and not the 0,0 a failed fix reports. */
function valid(lat: number | null, lon: number | null): LatLon | null {
	if (lat === null || lon === null || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
	if (Math.abs(lat) > 90 || Math.abs(lon) > 180 || (lat === 0 && lon === 0)) return null;
	return { lat, lon };
}

function tooInaccurate(accuracy: unknown): boolean {
	const meters = toNumber(accuracy);
	return meters !== null && meters > MAX_ACCURACY_METERS;
}

function toNumber(value: unknown): number | null {
	if (typeof value === 'number') return Number.isFinite(value) ? value : null;
	if (typeof value === 'string' && value.trim() !== '') {
		const number = Number(value);
		return Number.isFinite(number) ? number : null;
	}
	return null;
}

function isObject(value: unknown): value is Json {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function arrayOf(value: unknown): unknown[] {
	return Array.isArray(value) ? value : [];
}
