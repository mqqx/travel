import { beforeEach, describe, expect, it } from 'vitest';
import { openDb, type Db } from './db';
import {
	mapOf,
	NotLived,
	residences,
	setResidence,
	setVisit,
	UnknownCountry,
	visits
} from './maps';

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

describe('setResidence', () => {
	it('shouldKeepTheDates_whenTheCountryIsLived', () => {
		const map = mapOf(db, 'tom@example.com').id;
		setVisit(db, map, 'DEU', 'lived');
		setVisit(db, map, 'ESP', 'lived');
		setResidence(db, map, 'DEU', { from: '1990-05-01', until: '2015-08-31' });
		setResidence(db, map, 'ESP', { from: '2015-09-01', until: null });
		expect(residences(db, map)).toEqual({
			DEU: { from: '1990-05-01', until: '2015-08-31' },
			ESP: { from: '2015-09-01', until: null }
		});
	});

	it('shouldForgetTheDates_whenTheCountryStopsBeingLived', () => {
		const map = mapOf(db, 'tom@example.com').id;
		setVisit(db, map, 'DEU', 'lived');
		setResidence(db, map, 'DEU', { from: '1990-05-01', until: null });
		setVisit(db, map, 'DEU', 'lived');
		expect(residences(db, map)).toEqual({ DEU: { from: '1990-05-01', until: null } });
		setVisit(db, map, 'DEU', 'visited');
		setVisit(db, map, 'DEU', 'lived');
		expect(residences(db, map)).toEqual({});
	});

	it('shouldRefuse_whenTheCountryIsNotLived', () => {
		const map = mapOf(db, 'tom@example.com').id;
		setVisit(db, map, 'FRA', 'visited');
		expect(() => setResidence(db, map, 'FRA', { from: '2001-01-01', until: null })).toThrow(
			NotLived
		);
	});
});
