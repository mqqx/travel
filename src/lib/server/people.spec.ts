import { beforeEach, describe, expect, it } from 'vitest';
import { openDb, type Db } from './db';
import { mapOf } from './maps';
import {
	addManaged,
	editableMap,
	InvalidName,
	logins,
	managedBy,
	managersOf,
	me,
	NameTaken,
	nameOf,
	NotManaged,
	people,
	setMapStyle,
	setName,
	updateManaged,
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

describe('managed people', () => {
	let tom: number;
	let tina: number;

	beforeEach(() => {
		tom = mapOf(db, 'tom@example.com').id;
		tina = mapOf(db, 'tina@example.com').id;
		setName(db, 'tom@example.com', 'Tom');
		setName(db, 'tina@example.com', 'Tina');
	});

	it('shouldGiveTheManagerAnEditableMap_whenAPersonIsAdded', () => {
		const leo = addManaged(db, 'tom@example.com', 'Leo');
		expect(managedBy(db, 'tom@example.com')).toEqual([{ mapId: leo, name: 'Leo' }]);
		expect(editableMap(db, 'tom@example.com', leo)).toEqual({
			mapId: leo,
			name: 'Leo',
			managed: true
		});
		expect(editableMap(db, 'tom@example.com', tom)).toEqual({
			mapId: tom,
			name: 'Tom',
			managed: false
		});
	});

	it('shouldOnlyLetOthersView_whenTheyAreNoManager', () => {
		const leo = addManaged(db, 'tom@example.com', 'Leo');
		expect(editableMap(db, 'tina@example.com', leo)).toBeUndefined();
		expect(editableMap(db, 'tina@example.com', tom)).toBeUndefined();
		expect(viewableMap(db, 'tina@example.com', leo)).toEqual({ mapId: leo, name: 'Leo' });
	});

	it('shouldLetASecondManagerEdit_whenTheyAreAdded', () => {
		const leo = addManaged(db, 'tom@example.com', 'Leo');
		updateManaged(db, 'tom@example.com', leo, 'Leo', [tina]);
		expect(editableMap(db, 'tina@example.com', leo)?.managed).toBe(true);
		expect(managersOf(db, leo)).toEqual([tom, tina]);
	});

	it('shouldKeepTheEditorAndIgnoreManagedPicks_whenManagersAreSet', () => {
		const leo = addManaged(db, 'tom@example.com', 'Leo');
		const mia = addManaged(db, 'tom@example.com', 'Mia');
		updateManaged(db, 'tom@example.com', leo, 'Leonard', [mia, 999]);
		expect(managersOf(db, leo)).toEqual([tom]);
		expect(managedBy(db, 'tom@example.com')).toEqual([
			{ mapId: leo, name: 'Leonard' },
			{ mapId: mia, name: 'Mia' }
		]);
	});

	it('shouldRefuse_whenSomeoneWhoIsNoManagerChangesIt', () => {
		const leo = addManaged(db, 'tom@example.com', 'Leo');
		expect(() => updateManaged(db, 'tina@example.com', leo, 'Leo', [])).toThrow(NotManaged);
		expect(() => updateManaged(db, 'tom@example.com', tom, 'Tom', [])).toThrow(NotManaged);
	});

	it('shouldAddNobody_whenTheNameIsTaken', () => {
		expect(() => addManaged(db, 'tom@example.com', 'tina')).toThrow(NameTaken);
		expect(managedBy(db, 'tom@example.com')).toEqual([]);
	});

	it('shouldOfferOnlyOtherLogins_whenPickingManagers', () => {
		addManaged(db, 'tom@example.com', 'Leo');
		expect(logins(db, 'tom@example.com')).toEqual([{ mapId: tina, name: 'Tina' }]);
		expect(JSON.stringify(managedBy(db, 'tom@example.com'))).not.toContain('managed:');
	});
});
