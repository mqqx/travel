import { beforeEach, describe, expect, it } from 'vitest';
import { openDb, type Db } from './db';
import { mapOf, setVisit, UnknownCountry, visits } from './maps';

let db: Db;

beforeEach(() => {
	db = openDb(':memory:');
});

describe('mapOf', () => {
	it('shouldCreateOneMap_whenTheOwnerSignsInForTheFirstTime', () => {
		const first = mapOf(db, 'tom@example.com');
		expect(mapOf(db, 'tom@example.com')).toEqual(first);
		expect(mapOf(db, 'tina@example.com').id).not.toBe(first.id);
	});
});

describe('setVisit', () => {
	it('shouldKeepEachOwnersCountriesApart_whenTwoMapsExist', () => {
		const tom = mapOf(db, 'tom@example.com').id;
		const tina = mapOf(db, 'tina@example.com').id;
		setVisit(db, tom, 'DEU', 'lived');
		setVisit(db, tina, 'FRA', 'visited');
		expect(visits(db, tom)).toEqual({ DEU: 'lived' });
		expect(visits(db, tina)).toEqual({ FRA: 'visited' });
	});

	it('shouldReplaceTheStatus_whenTheCountryIsMarkedAgain', () => {
		const map = mapOf(db, 'tom@example.com').id;
		setVisit(db, map, 'JPN', 'wish');
		setVisit(db, map, 'JPN', 'visited');
		expect(visits(db, map)).toEqual({ JPN: 'visited' });
	});

	it('shouldRemoveTheCountry_whenTheStatusIsNull', () => {
		const map = mapOf(db, 'tom@example.com').id;
		setVisit(db, map, 'DEU', 'visited');
		setVisit(db, map, 'DEU', null);
		expect(visits(db, map)).toEqual({});
	});

	it('shouldRefuse_whenTheCountryIsUnknown', () => {
		const map = mapOf(db, 'tom@example.com').id;
		expect(() => setVisit(db, map, 'XXX', 'visited')).toThrow(UnknownCountry);
	});
});
