import { beforeEach, describe, expect, it } from 'vitest';
import { openDb, type Db } from './db';
import { mapOf, setVisit, visits } from './maps';
import { addStays, deleteStay, InvalidStay, mapOfStay, placesOf, staysOf } from './stays';

let db: Db;
let map: number;
const TODAY = '2026-10-26';

beforeEach(() => {
	db = openDb(':memory:');
	map = mapOf(db, 'tom@example.com').id;
});

describe('addStays', () => {
	it('shouldStoreTheStaysAndMarkTheCountryVisited_whenAdded', () => {
		addStays(db, map, [{ country: 'JPN', from: '2019-04-03', to: '2019-04-17' }], TODAY);
		expect(staysOf(db, map)).toEqual([
			{ id: expect.any(Number), country: 'JPN', from: '2019-04-03', to: '2019-04-17', place: null }
		]);
		expect(visits(db, map)).toEqual({ JPN: 'visited' });
	});

	it('shouldKeepLivedAndTurnAWishIntoVisited_whenAStayIsAdded', () => {
		setVisit(db, map, 'DEU', 'lived');
		setVisit(db, map, 'FRA', 'wish');
		addStays(
			db,
			map,
			[
				{ country: 'DEU', from: '2020-01-01', to: '2020-01-02' },
				{ country: 'FRA', from: '2020-02-01', to: '2020-02-02' }
			],
			TODAY
		);
		expect(visits(db, map)).toEqual({ DEU: 'lived', FRA: 'visited' });
	});

	it('shouldMarkNothing_whenTheStayIsStillAhead', () => {
		addStays(db, map, [{ country: 'PRT', from: '2027-05-01', to: '2027-05-09' }], TODAY);
		expect(staysOf(db, map)).toHaveLength(1);
		expect(visits(db, map)).toEqual({});
	});

	it('shouldSkipAStay_whenItIsAlreadyThere', () => {
		const stay = { country: 'JPN', from: '2019-04-03', to: '2019-04-17' };
		addStays(db, map, [stay], TODAY);
		addStays(db, map, [stay], TODAY);
		expect(staysOf(db, map)).toHaveLength(1);
	});

	it('shouldAddNothing_whenOneStayIsInvalid', () => {
		const good = { country: 'JPN', from: '2019-04-03', to: '2019-04-17' };
		for (const bad of [
			{ country: 'XXX', from: '2019-04-03', to: '2019-04-17' },
			{ country: 'JPN', from: '2019-02-30', to: '2019-03-01' },
			{ country: 'JPN', from: '2019-04-17', to: '2019-04-03' }
		]) {
			expect(() => addStays(db, map, [good, bad], TODAY)).toThrow(InvalidStay);
		}
		expect(staysOf(db, map)).toEqual([]);
	});
});

describe('deleteStay', () => {
	it('shouldRemoveTheStayAndKeepTheMark_whenDeleted', () => {
		addStays(db, map, [{ country: 'JPN', from: '2019-04-03', to: '2019-04-17' }], TODAY);
		const [stay] = staysOf(db, map);
		expect(mapOfStay(db, stay.id)).toBe(map);
		deleteStay(db, stay.id);
		expect(staysOf(db, map)).toEqual([]);
		expect(visits(db, map)).toEqual({ JPN: 'visited' });
	});
});

describe('places', () => {
	it('shouldKeepRoughPlaces_whenAnImportKnowsThem', () => {
		setVisit(db, map, 'DEU', 'lived');
		addStays(
			db,
			map,
			[
				{
					country: 'JPN',
					from: '2019-04-03',
					to: '2019-04-17',
					place: { lat: 35.6895, lon: 139.6917 }
				}
			],
			TODAY,
			{
				DEU: { lat: 52.5208, lon: 13.4094 },
				JPN: { lat: 35.6895, lon: 139.6917 },
				FRA: { lat: 48.85, lon: 2.35 }
			}
		);
		expect(staysOf(db, map)[0].place).toEqual({ lat: 35.7, lon: 139.7 });
		// France isn't marked, so there is no country to keep its place on
		expect(placesOf(db, map)).toEqual({
			DEU: { lat: 52.5, lon: 13.4 },
			JPN: { lat: 35.7, lon: 139.7 }
		});
	});

	it('shouldRefuse_whenAPlaceIsOffTheGlobe', () => {
		const stay = { country: 'JPN', from: '2019-04-03', to: '2019-04-17' };
		expect(() => addStays(db, map, [{ ...stay, place: { lat: 95, lon: 0 } }], TODAY)).toThrow(
			InvalidStay
		);
		expect(() => addStays(db, map, [stay], TODAY, { JPN: { lat: 0, lon: 200 } })).toThrow(
			InvalidStay
		);
	});
});
