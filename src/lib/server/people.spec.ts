import { beforeEach, describe, expect, it } from 'vitest';
import { openDb, type Db } from './db';
import { mapOf } from './maps';
import {
	InvalidName,
	me,
	NameTaken,
	nameOf,
	people,
	setMapStyle,
	setName,
	viewableMap
} from './people';

let db: Db;

beforeEach(() => {
	db = openDb(':memory:');
});

describe('setName', () => {
	it('shouldStoreTheCleanedName_whenSetTheFirstTime', () => {
		expect(setName(db, 'tom@example.com', '  Tom   Tester ')).toBe('Tom Tester');
		expect(nameOf(db, 'tom@example.com')).toBe('Tom Tester');
	});

	it('shouldReplaceTheName_whenChangedLater', () => {
		setName(db, 'tom@example.com', 'Tom');
		setName(db, 'tom@example.com', 'TOM');
		expect(nameOf(db, 'tom@example.com')).toBe('TOM');
	});

	it('shouldRefuse_whenSomeoneElseHasTheNameInAnyCase', () => {
		setName(db, 'tom@example.com', 'Jürgen');
		expect(() => setName(db, 'tina@example.com', 'JÜRGEN')).toThrow(NameTaken);
	});

	it('shouldRefuse_whenTheNameIsEmptyOrTooLong', () => {
		expect(() => setName(db, 'tom@example.com', '   ')).toThrow(InvalidName);
		expect(() => setName(db, 'tom@example.com', 'x'.repeat(31))).toThrow(InvalidName);
	});
});

describe('people', () => {
	it('shouldListOnlyOthersWithAName_whenSomeoneLooks', () => {
		const tina = mapOf(db, 'tina@example.com').id;
		mapOf(db, 'tom@example.com');
		mapOf(db, 'nameless@example.com');
		setName(db, 'tom@example.com', 'Tom');
		setName(db, 'tina@example.com', 'Tina');

		expect(people(db, 'tom@example.com')).toEqual([{ mapId: tina, name: 'Tina' }]);
		expect(JSON.stringify(people(db, 'tom@example.com'))).not.toContain('@');
	});
});

describe('viewableMap', () => {
	it('shouldOpenANamedMap_whenSomeoneElseAsks', () => {
		const tina = mapOf(db, 'tina@example.com').id;
		setName(db, 'tina@example.com', 'Tina');
		expect(viewableMap(db, 'tom@example.com', tina)).toEqual({ mapId: tina, name: 'Tina' });
	});

	it('shouldHideTheMap_whenItsOwnerHasNoNameYet', () => {
		const nameless = mapOf(db, 'nameless@example.com').id;
		expect(viewableMap(db, 'tom@example.com', nameless)).toBeUndefined();
		expect(viewableMap(db, 'tom@example.com', 999)).toBeUndefined();
	});
});

describe('setMapStyle', () => {
	it('shouldStartColorfulAndKeepTheChoice_whenTheStyleIsChanged', () => {
		setName(db, 'tom@example.com', 'Tom');
		expect(me(db, 'tom@example.com')?.mapStyle).toBe('colorful');
		setMapStyle(db, 'tom@example.com', 'satellite');
		setName(db, 'tom@example.com', 'Tommy');
		expect(me(db, 'tom@example.com')).toEqual({ name: 'Tommy', mapStyle: 'satellite' });
	});
});
