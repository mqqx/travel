/**
 * Where someone was at some moment, read from a photo or a location export in the browser.
 * The files never leave the device: only the stays worked out from these points are sent.
 */
export interface GeoPoint {
	/** Degrees, WGS84 */
	lat: number;
	lon: number;
	/** Milliseconds since the epoch, only for ordering; a few hours off does no harm */
	at: number;
	/** The local calendar day there, YYYY-MM-DD: what a stay's dates are made of */
	day: string;
}

/** Calls back after each file or chunk, so a long import can show how far it got. */
export type Progress = (done: number, total: number) => void;
