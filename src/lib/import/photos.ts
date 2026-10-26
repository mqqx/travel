import exifr from 'exifr';
import type { GeoPoint, Progress } from './points';

/**
 * Reads where and when photos were taken from their EXIF data, in the browser: the files never
 * leave the device. Only the start of each file is read (EXIF sits in the first few kilobytes;
 * for HEIC exifr follows the container's item table to the EXIF block), so thousands of
 * photos of several MB each stay cheap.
 */
export interface PhotoResult {
	points: GeoPoint[];
	/** Images without a GPS position, or without any time to place it by */
	withoutLocation: number;
	/** Image files whose metadata could not be read at all (broken, or not what the name says) */
	unreadable: number;
}

/** How many files are read at once */
const CONCURRENCY = 8;
/** The first read per file; later reads (HEIC's EXIF item, a JPEG's later segment) are exact ranges */
const FIRST_CHUNK = 64 * 1024;
const NEXT_CHUNK = 64 * 1024;
const CHUNK_LIMIT = 10;

/** Formats exifr can read; anything else in a picked folder (videos, GIFs, sidecars) is ignored */
const IMAGE_TYPES = new Set([
	'image/jpeg',
	'image/pjpeg',
	'image/heic',
	'image/heif',
	'image/heic-sequence',
	'image/heif-sequence',
	'image/avif',
	'image/png',
	'image/tiff'
]);
const IMAGE_EXTENSIONS = new Set([
	'jpg',
	'jpeg',
	'jpe',
	'heic',
	'heif',
	'hif',
	'avif',
	'png',
	'tif',
	'tiff'
]);

const OPTIONS: Parameters<typeof exifr.parse>[1] = {
	// Chunked reading is exifr's default for Blobs
	firstChunkSize: FIRST_CHUNK,
	chunkSize: NEXT_CHUNK,
	chunkLimit: CHUNK_LIMIT,
	// exifr works out from these which blocks to parse (EXIF, GPS) and skips the rest
	pick: [
		'DateTimeOriginal',
		'CreateDate',
		'GPSLatitudeRef',
		'GPSLatitude',
		'GPSLongitudeRef',
		'GPSLongitude',
		'GPSDateStamp',
		'GPSTimeStamp'
	],
	ifd1: false,
	interop: false,
	makerNote: false,
	userComment: false,
	xmp: false,
	icc: false,
	iptc: false,
	jfif: false,
	ihdr: false,
	// Raw values: exifr would turn the zone-less DateTimeOriginal into a Date in the
	// importing browser's time zone, which is not the time zone the photo was taken in.
	reviveValues: false,
	translateValues: false,
	mergeOutput: true
};

installBlobReader();

export async function readPhotos(files: File[], onProgress?: Progress): Promise<PhotoResult> {
	const images = files.filter(isImage);
	const result: PhotoResult = { points: [], withoutLocation: 0, unreadable: 0 };
	let next = 0;
	let done = 0;

	async function worker() {
		while (next < images.length) {
			const file = images[next++];
			const read = await readPhoto(file);
			if (read === 'unreadable') result.unreadable++;
			else if (read === 'withoutLocation') result.withoutLocation++;
			else result.points.push(read);
			onProgress?.(++done, images.length);
		}
	}

	await Promise.all(Array.from({ length: Math.min(CONCURRENCY, images.length) }, worker));
	result.points.sort((a, b) => a.at - b.at);
	return result;
}

function isImage(file: File): boolean {
	const type = file.type.toLowerCase();
	if (IMAGE_TYPES.has(type)) return true;
	if (type && !type.startsWith('image/') && type !== 'application/octet-stream') return false;
	const dot = file.name.lastIndexOf('.');
	return dot >= 0 && IMAGE_EXTENSIONS.has(file.name.slice(dot + 1).toLowerCase());
}

type Tags = Record<string, unknown>;

async function readPhoto(file: File): Promise<GeoPoint | 'withoutLocation' | 'unreadable'> {
	let tags: Tags | undefined;
	try {
		tags = await exifr.parse(file, OPTIONS);
	} catch {
		return 'unreadable';
	}
	if (!tags) return 'withoutLocation';
	const lat = coordinate(tags.GPSLatitude, tags.GPSLatitudeRef, 'S', 90);
	const lon = coordinate(tags.GPSLongitude, tags.GPSLongitudeRef, 'W', 180);
	if (lat === undefined || lon === undefined || (lat === 0 && lon === 0)) return 'withoutLocation';
	const when = localTime(tags.DateTimeOriginal) ?? localTime(tags.CreateDate) ?? gpsTime(tags);
	if (!when) return 'withoutLocation';
	return { lat, lon, ...when };
}

/** Degrees from EXIF's [degrees, minutes, seconds] (or a plain number), negative for S and W */
function coordinate(value: unknown, ref: unknown, negative: string, max: number) {
	let degrees: number;
	if (Array.isArray(value) && value.length > 0 && value.every((n) => typeof n === 'number')) {
		const [d, m = 0, s = 0] = value as number[];
		degrees = d + m / 60 + s / 3600;
	} else if (typeof value === 'number') {
		degrees = value;
	} else {
		return undefined;
	}
	if (typeof ref === 'string' && ref.trim().toUpperCase() === negative) degrees = -degrees;
	if (!Number.isFinite(degrees) || Math.abs(degrees) > max) return undefined;
	return degrees;
}

/**
 * EXIF's "YYYY:MM:DD HH:MM:SS" is the camera's wall time, without a zone: its date is the day
 * there, and the time read as if UTC is good enough for ordering.
 */
function localTime(value: unknown): Pick<GeoPoint, 'at' | 'day'> | undefined {
	if (typeof value !== 'string') return undefined;
	const match = /^(\d{4})[:-](\d{2})[:-](\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(
		value.trim()
	);
	if (!match) return undefined;
	const [, y, mo, d, h = '0', mi = '0', s = '0'] = match;
	return at(+y, +mo, +d, +h, +mi, +s);
}

/** GPSDateStamp (and GPSTimeStamp) are UTC; the day can be off by one near midnight */
function gpsTime(tags: Tags): Pick<GeoPoint, 'at' | 'day'> | undefined {
	if (typeof tags.GPSDateStamp !== 'string') return undefined;
	const match = /^(\d{4})[:-](\d{2})[:-](\d{2})/.exec(tags.GPSDateStamp.trim());
	if (!match) return undefined;
	const [h = 0, mi = 0, s = 0] = Array.isArray(tags.GPSTimeStamp)
		? (tags.GPSTimeStamp as unknown[]).map((n) => (typeof n === 'number' ? n : 0))
		: [];
	return at(+match[1], +match[2], +match[3], h, mi, s);
}

function at(y: number, mo: number, d: number, h: number, mi: number, s: number) {
	// Cameras without a set clock write "0000:00:00 00:00:00"
	if (y < 1900 || mo < 1 || mo > 12 || d < 1 || d > 31) return undefined;
	const time = Date.UTC(y, mo - 1, d, h, mi, Math.floor(s));
	const date = new Date(time);
	if (date.getUTCMonth() !== mo - 1) return undefined;
	return { at: time, day: date.toISOString().slice(0, 10) };
}

/**
 * exifr reads a Blob's chunks with FileReader, which Node lacks; `Blob.slice().arrayBuffer()`
 * does the same in both and still reads only the requested range.
 */
function installBlobReader() {
	const Base = exifr.fileReaders.get('blob') as
		| (new (...args: never[]) => {
				input: Blob;
				chunked: boolean;
				set(chunk: ArrayBuffer, offset: number, extend: boolean): unknown;
				_swapArrayBuffer(buffer: ArrayBuffer): void;
		  })
		| undefined;
	if (!Base || (Base as { sliced?: boolean }).sliced) return;
	class SlicedBlobReader extends Base {
		static sliced = true;
		async readWhole() {
			this.chunked = false;
			this._swapArrayBuffer(await this.input.arrayBuffer());
		}
		async _readChunk(offset: number, length?: number) {
			const end = length ? offset + length : undefined;
			const chunk = await this.input.slice(offset, end).arrayBuffer();
			return this.set(chunk, offset, true);
		}
	}
	exifr.fileReaders.set('blob', SlicedBlobReader);
}
