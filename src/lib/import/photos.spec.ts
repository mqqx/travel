import { afterEach, describe, expect, it, vi } from 'vitest';
import { readPhotos } from './photos';

// Tiny synthetic images: just enough container around a hand-built EXIF (TIFF) block for
// exifr to find it. No pixels, no real photos, only well-known public places.

type Value = { ascii: string } | { rationals: number[] } | { ifd: number };
type Ifd = [tag: number, value: Value][];

/** A little-endian TIFF block; `{ ifd: n }` points at the n-th IFD of the list */
function tiff(ifds: Ifd[]): Uint8Array {
	const dataSize = (v: Value) =>
		'ascii' in v ? v.ascii.length + 1 : 'rationals' in v ? v.rationals.length * 8 : 4;
	const sizes = ifds.map(
		(ifd) =>
			2 +
			ifd.length * 12 +
			4 +
			ifd.reduce((sum, [, v]) => sum + (dataSize(v) > 4 ? dataSize(v) : 0), 0)
	);
	const offsets = sizes.map((_, i) => 8 + sizes.slice(0, i).reduce((a, b) => a + b, 0));
	const bytes = new Uint8Array(8 + sizes.reduce((a, b) => a + b, 0));
	const view = new DataView(bytes.buffer);
	bytes.set([0x49, 0x49, 42, 0]);
	view.setUint32(4, 8, true);
	ifds.forEach((ifd, i) => {
		let pos = offsets[i];
		let data = pos + 2 + ifd.length * 12 + 4;
		view.setUint16(pos, ifd.length, true);
		pos += 2;
		for (const [tag, v] of [...ifd].sort((a, b) => a[0] - b[0])) {
			view.setUint16(pos, tag, true);
			if ('ifd' in v) {
				view.setUint16(pos + 2, 4, true);
				view.setUint32(pos + 4, 1, true);
				view.setUint32(pos + 8, offsets[v.ifd], true);
			} else {
				const target = dataSize(v) > 4 ? data : pos + 8;
				if (dataSize(v) > 4) {
					view.setUint32(pos + 8, data, true);
					data += dataSize(v);
				}
				if ('ascii' in v) {
					view.setUint16(pos + 2, 2, true);
					view.setUint32(pos + 4, v.ascii.length + 1, true);
					bytes.set(new TextEncoder().encode(v.ascii), target);
				} else {
					view.setUint16(pos + 2, 5, true);
					view.setUint32(pos + 4, v.rationals.length, true);
					v.rationals.forEach((n, k) => {
						view.setUint32(target + k * 8, Math.round(n * 10000), true);
						view.setUint32(target + k * 8 + 4, 10000, true);
					});
				}
			}
			pos += 12;
		}
		view.setUint32(pos, 0, true);
	});
	return bytes;
}

interface Exif {
	lat?: number;
	lon?: number;
	taken?: string;
	created?: string;
	gpsDate?: string;
	gpsTime?: number[];
}

/** Degrees as EXIF's unsigned [d, m, s] plus a reference letter */
function dms(degrees: number): number[] {
	const abs = Math.abs(degrees);
	const d = Math.floor(abs);
	const m = Math.floor((abs - d) * 60);
	return [d, m, (abs - d - m / 60) * 3600];
}

function exifBlock({ lat, lon, taken, created, gpsDate, gpsTime }: Exif): Uint8Array {
	const ifd0: Ifd = [];
	const ifds: Ifd[] = [ifd0];
	const exif: Ifd = [];
	if (taken) exif.push([0x9003, { ascii: taken }]);
	if (created) exif.push([0x9004, { ascii: created }]);
	if (exif.length) {
		ifd0.push([0x8769, { ifd: ifds.length }]);
		ifds.push(exif);
	}
	const gps: Ifd = [];
	if (lat !== undefined && lon !== undefined) {
		gps.push([0x0001, { ascii: lat < 0 ? 'S' : 'N' }], [0x0002, { rationals: dms(lat) }]);
		gps.push([0x0003, { ascii: lon < 0 ? 'W' : 'E' }], [0x0004, { rationals: dms(lon) }]);
	}
	if (gpsTime) gps.push([0x0007, { rationals: gpsTime }]);
	if (gpsDate) gps.push([0x001d, { ascii: gpsDate }]);
	if (gps.length) {
		ifd0.push([0x8825, { ifd: ifds.length }]);
		ifds.push(gps);
	}
	if (!ifd0.length) ifd0.push([0x0131, { ascii: 'test' }]);
	return tiff(ifds);
}

const EXIF_HEADER = [0x45, 0x78, 0x69, 0x66, 0, 0];

function jpeg(exif: Exif, padding = 0): File {
	const block = exifBlock(exif);
	const app1 = new Uint8Array(4 + EXIF_HEADER.length + block.length);
	app1.set([0xff, 0xe1, (app1.length - 2) >> 8, (app1.length - 2) & 0xff]);
	app1.set(EXIF_HEADER, 4);
	app1.set(block, 4 + EXIF_HEADER.length);
	const parts = [new Uint8Array([0xff, 0xd8]), app1];
	// Stands in for the image data of a big photo
	if (padding) parts.push(new Uint8Array([0xff, 0xda, 0, 2]), new Uint8Array(padding));
	parts.push(new Uint8Array([0xff, 0xd9]));
	return new File(parts, 'photo.jpg', { type: 'image/jpeg' });
}

function box(kind: string, ...content: Uint8Array[]): Uint8Array<ArrayBuffer> {
	const length = 8 + content.reduce((sum, c) => sum + c.length, 0);
	const bytes = new Uint8Array(length);
	new DataView(bytes.buffer).setUint32(0, length);
	bytes.set(new TextEncoder().encode(kind), 4);
	let pos = 8;
	for (const c of content) {
		bytes.set(c, pos);
		pos += c.length;
	}
	return bytes;
}

const ascii = (s: string) => new TextEncoder().encode(s);
function u32(...values: number[]): Uint8Array {
	const bytes = new Uint8Array(values.length * 4);
	values.forEach((v, i) => new DataView(bytes.buffer).setUint32(i * 4, v));
	return bytes;
}
function u16(...values: number[]): Uint8Array {
	const bytes = new Uint8Array(values.length * 2);
	values.forEach((v, i) => new DataView(bytes.buffer).setUint16(i * 2, v));
	return bytes;
}

/** A HEIC skeleton: ftyp, meta (hdlr, iinf with one Exif item, iloc), mdat holding the item */
function heic(exif: Exif, padding: number): File {
	const item = new Uint8Array([...u32(6), ...EXIF_HEADER, ...exifBlock(exif)]);
	const ftyp = box('ftyp', ascii('heic'), u32(0), ascii('mif1'), ascii('heic'));
	const hdlr = box('hdlr', u32(0, 0), ascii('pict'), u32(0, 0, 0), new Uint8Array(1));
	const infe = box('infe', u32(2 << 24), u16(1, 0), ascii('Exif'), new Uint8Array(1));
	const iinf = box('iinf', u32(0), u16(1), infe);
	const ilocFor = (offset: number) =>
		box('iloc', u32(0), new Uint8Array([0x44, 0]), u16(1, 1, 0, 1), u32(offset, item.length));
	const meta = (offset: number) => box('meta', u32(0), hdlr, iinf, ilocFor(offset));
	const itemOffset = ftyp.length + meta(0).length + 8 + padding;
	const mdat = box('mdat', new Uint8Array(padding), item);
	return new File([ftyp, meta(itemOffset), mdat], 'IMG_0001.HEIC', { type: 'image/heic' });
}

function png(exif: Exif): File {
	const chunk = (kind: string, data: Uint8Array) =>
		new Uint8Array([...u32(data.length), ...ascii(kind), ...data, ...u32(0)]);
	return new File(
		[
			new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
			chunk('IHDR', new Uint8Array([...u32(1, 1), 8, 6, 0, 0, 0])),
			chunk('eXIf', exifBlock(exif)),
			chunk('IEND', new Uint8Array())
		],
		'screenshot.png',
		{ type: 'image/png' }
	);
}

const EIFFEL_TOWER = { lat: 48.8584, lon: 2.2945 };
const TOKYO_STATION = { lat: 35.6812, lon: 139.7671 };
const SYDNEY_OPERA_HOUSE = { lat: -33.8568, lon: 151.2153 };
const STATUE_OF_LIBERTY = { lat: 40.6892, lon: -74.0445 };

afterEach(() => vi.restoreAllMocks());

describe('readPhotos', () => {
	it('shouldReadPlaceAndDay_whenAJpegHasGps', async () => {
		const result = await readPhotos([jpeg({ ...EIFFEL_TOWER, taken: '2024:07:14 23:30:00' })]);

		expect(result.withoutLocation).toBe(0);
		expect(result.unreadable).toBe(0);
		expect(result.points).toHaveLength(1);
		const [point] = result.points;
		expect(point.lat).toBeCloseTo(48.8584, 4);
		expect(point.lon).toBeCloseTo(2.2945, 4);
		expect(point.day).toBe('2024-07-14');
		expect(point.at).toBe(Date.UTC(2024, 6, 14, 23, 30, 0));
	});

	it('shouldReturnNegativeCoordinates_whenRefsAreSouthOrWest', async () => {
		const result = await readPhotos([
			jpeg({ ...SYDNEY_OPERA_HOUSE, taken: '2023:12:31 20:00:00' }),
			jpeg({ ...STATUE_OF_LIBERTY, taken: '2023:05:01 09:00:00' })
		]);

		const [liberty, sydney] = result.points;
		expect(sydney.lat).toBeCloseTo(-33.8568, 4);
		expect(sydney.lon).toBeCloseTo(151.2153, 4);
		expect(liberty.lat).toBeCloseTo(40.6892, 4);
		expect(liberty.lon).toBeCloseTo(-74.0445, 4);
	});

	it('shouldSortPointsByTime_whenFilesComeInAnyOrder', async () => {
		const result = await readPhotos([
			jpeg({ ...TOKYO_STATION, taken: '2025:03:02 08:00:00' }),
			jpeg({ ...EIFFEL_TOWER, taken: '2025:03:01 08:00:00' })
		]);

		expect(result.points.map((p) => p.day)).toEqual(['2025-03-01', '2025-03-02']);
	});

	it('shouldFallBackToCreateDate_whenDateTimeOriginalIsMissing', async () => {
		const result = await readPhotos([jpeg({ ...TOKYO_STATION, created: '2025:01:02 10:00:00' })]);

		expect(result.points[0].day).toBe('2025-01-02');
	});

	it('shouldUseGpsDateStamp_whenNoCameraTimeExists', async () => {
		const result = await readPhotos([
			jpeg({ ...TOKYO_STATION, gpsDate: '2025:04:05', gpsTime: [6, 30, 0] })
		]);

		expect(result.points[0].day).toBe('2025-04-05');
		expect(result.points[0].at).toBe(Date.UTC(2025, 3, 5, 6, 30, 0));
	});

	it('shouldPreferDateTimeOriginal_whenGpsDateStampIsAlsoThere', async () => {
		const result = await readPhotos([
			jpeg({ ...TOKYO_STATION, taken: '2025:04:06 00:30:00', gpsDate: '2025:04:05' })
		]);

		expect(result.points[0].day).toBe('2025-04-06');
	});

	it('shouldCountWithoutLocation_whenAJpegHasNoGps', async () => {
		const result = await readPhotos([jpeg({ taken: '2024:07:14 12:00:00' })]);

		expect(result).toEqual({ points: [], withoutLocation: 1, unreadable: 0 });
	});

	it('shouldCountWithoutLocation_whenAJpegHasNoExifAtAll', async () => {
		const bare = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], 'bare.jpg', {
			type: 'image/jpeg'
		});

		const result = await readPhotos([bare]);

		expect(result).toEqual({ points: [], withoutLocation: 1, unreadable: 0 });
	});

	it('shouldCountWithoutLocation_whenGpsHasNoTime', async () => {
		const result = await readPhotos([jpeg({ ...EIFFEL_TOWER })]);

		expect(result).toEqual({ points: [], withoutLocation: 1, unreadable: 0 });
	});

	it('shouldSkipPoint_whenGpsIsZeroZero', async () => {
		const result = await readPhotos([jpeg({ lat: 0, lon: 0, taken: '2024:07:14 12:00:00' })]);

		expect(result).toEqual({ points: [], withoutLocation: 1, unreadable: 0 });
	});

	it('shouldCountUnreadable_whenTheBytesAreGarbage', async () => {
		const garbage = new File([ascii('this is not a picture at all')], 'broken.jpg', {
			type: 'image/jpeg'
		});

		const result = await readPhotos([garbage]);

		expect(result).toEqual({ points: [], withoutLocation: 0, unreadable: 1 });
	});

	it('shouldIgnoreFile_whenItIsNoImage', async () => {
		const video = new File([new Uint8Array(64)], 'clip.mov', { type: 'video/quicktime' });
		const sidecar = new File([ascii('<x/>')], 'photo.xmp', { type: '' });
		const gif = new File([ascii('GIF89a')], 'party.gif', { type: 'image/gif' });
		const progress = vi.fn();

		const result = await readPhotos([video, sidecar, gif], progress);

		expect(result).toEqual({ points: [], withoutLocation: 0, unreadable: 0 });
		expect(progress).not.toHaveBeenCalled();
	});

	it('shouldRecognizeImage_whenTheTypeIsMissingButTheExtensionFits', async () => {
		const photo = jpeg({ ...EIFFEL_TOWER, taken: '2024:07:14 12:00:00' });
		const untyped = new File([photo], 'IMG_0002.JPG');

		const result = await readPhotos([untyped]);

		expect(result.points).toHaveLength(1);
	});

	it('shouldReadPlaceAndDay_whenAHeicHasGpsBeyondTheFirstChunk', async () => {
		const result = await readPhotos([
			heic({ ...TOKYO_STATION, taken: '2025:10:01 18:45:12' }, 300 * 1024)
		]);

		expect(result.unreadable).toBe(0);
		expect(result.points).toHaveLength(1);
		expect(result.points[0].lat).toBeCloseTo(35.6812, 4);
		expect(result.points[0].lon).toBeCloseTo(139.7671, 4);
		expect(result.points[0].day).toBe('2025-10-01');
	});

	it('shouldReadPlaceAndDay_whenAPngHasExif', async () => {
		const result = await readPhotos([png({ ...EIFFEL_TOWER, taken: '2024:08:01 10:00:00' })]);

		expect(result.points).toHaveLength(1);
		expect(result.points[0].day).toBe('2024-08-01');
	});

	it('shouldReadOnlyTheHeader_whenPhotosAreLarge', async () => {
		const big = [
			jpeg({ ...EIFFEL_TOWER, taken: '2024:07:14 12:00:00' }, 8 * 1024 * 1024),
			heic({ ...TOKYO_STATION, taken: '2025:10:01 18:45:12' }, 8 * 1024 * 1024)
		];
		const slice = vi.spyOn(Blob.prototype, 'slice');
		const whole = vi.spyOn(Blob.prototype, 'arrayBuffer');

		const result = await readPhotos(big);

		expect(result.points).toHaveLength(2);
		const sliced = slice.mock.results.reduce((sum, r) => sum + (r.value as Blob).size, 0);
		expect(sliced).toBeGreaterThan(0);
		expect(sliced).toBeLessThan(512 * 1024);
		for (const call of whole.mock.contexts) expect((call as Blob).size).toBeLessThan(256 * 1024);
	});

	it('shouldReportProgress_whenReadingManyFiles', async () => {
		const files = Array.from({ length: 20 }, (_, i) =>
			jpeg({ ...EIFFEL_TOWER, taken: `2024:07:${String(i + 1).padStart(2, '0')} 12:00:00` })
		);
		const progress = vi.fn();

		const result = await readPhotos(files, progress);

		expect(result.points).toHaveLength(20);
		expect(progress).toHaveBeenCalledTimes(20);
		expect(progress).toHaveBeenLastCalledWith(20, 20);
	});

	it('shouldReturnNothing_whenNoFilesAreGiven', async () => {
		expect(await readPhotos([])).toEqual({ points: [], withoutLocation: 0, unreadable: 0 });
	});
});
