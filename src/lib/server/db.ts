import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Schema history. Each entry runs once, in order, tracked by `PRAGMA user_version`;
 * never edit a migration that has shipped — append a new one.
 *
 * A map belongs to the email Cloudflare Access signed in. Everyone gets one map for
 * now; the table is there so sharing and further maps need no data migration.
 * Countries are Natural Earth's ADM0_A3 codes (`src/lib/countries.json`).
 */
const MIGRATIONS = [
	`
	CREATE TABLE map (
		id INTEGER PRIMARY KEY,
		owner TEXT NOT NULL,
		name TEXT NOT NULL,
		created_at TEXT NOT NULL DEFAULT (datetime('now'))
	);
	CREATE INDEX map_owner ON map(owner);

	CREATE TABLE visit (
		map_id INTEGER NOT NULL REFERENCES map(id) ON DELETE CASCADE,
		country TEXT NOT NULL,
		status TEXT NOT NULL CHECK (status IN ('visited', 'lived', 'wish')),
		updated_at TEXT NOT NULL DEFAULT (datetime('now')),
		PRIMARY KEY (map_id, country)
	);
	`,
	// The name others see instead of the email. Only named people are listed for others;
	// name_key (normalised, lower case) keeps two people from sharing one name.
	`
	CREATE TABLE person (
		email TEXT PRIMARY KEY,
		name TEXT NOT NULL,
		name_key TEXT NOT NULL UNIQUE,
		updated_at TEXT NOT NULL DEFAULT (datetime('now'))
	);
	`,
	// How each person's map looks (src/lib/styles.ts)
	`
	ALTER TABLE person ADD COLUMN map_style TEXT NOT NULL DEFAULT 'colorful'
		CHECK (map_style IN ('plain', 'colorful', 'satellite'));
	`,
	// People who never sign in themselves, like a child: their person row is keyed
	// 'managed:<uuid>' instead of an email, and these logins may edit their map
	`
	CREATE TABLE manager (
		person TEXT NOT NULL REFERENCES person(email) ON DELETE CASCADE,
		manager TEXT NOT NULL,
		PRIMARY KEY (person, manager)
	);
	CREATE INDEX manager_by ON manager(manager);
	`,
	// When someone was in a country, by calendar day (YYYY-MM-DD, both days included); a
	// country can have any number of stays, entered by hand or imported from photos
	`
	CREATE TABLE stay (
		id INTEGER PRIMARY KEY,
		map_id INTEGER NOT NULL REFERENCES map(id) ON DELETE CASCADE,
		country TEXT NOT NULL,
		from_day TEXT NOT NULL,
		to_day TEXT NOT NULL CHECK (to_day >= from_day),
		created_at TEXT NOT NULL DEFAULT (datetime('now')),
		UNIQUE (map_id, country, from_day, to_day)
	);
	`,
	// When someone lived in a country marked lived (YYYY-MM-DD); no lived_until while they
	// still live there. Cleared when the country stops being lived.
	`
	ALTER TABLE visit ADD COLUMN lived_from TEXT;
	ALTER TABLE visit ADD COLUMN lived_until TEXT;
	`,
	// Roughly where (a tenth of a degree, about 10 km), from an import: per stay where most of
	// its points were, per country where someone was most, for the journey to land there
	`
	ALTER TABLE stay ADD COLUMN lat REAL;
	ALTER TABLE stay ADD COLUMN lon REAL;
	ALTER TABLE visit ADD COLUMN lat REAL;
	ALTER TABLE visit ADD COLUMN lon REAL;
	`,
	// Links that show a map's journey to anyone holding them, without signing in: at most one
	// with the dates and one without per map, until it expires (UTC, 'YYYY-MM-DD HH:MM:SS';
	// null: never) or its owner stops sharing
	`
	CREATE TABLE share (
		token TEXT PRIMARY KEY,
		map_id INTEGER NOT NULL REFERENCES map(id) ON DELETE CASCADE,
		dates INTEGER NOT NULL CHECK (dates IN (0, 1)),
		expires_at TEXT,
		created_at TEXT NOT NULL DEFAULT (datetime('now')),
		UNIQUE (map_id, dates)
	);
	`
];

export type Db = DatabaseSync;

export function openDb(path: string): Db {
	const db = new DatabaseSync(path);
	db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
	migrate(db);
	return db;
}

function migrate(db: Db) {
	const { user_version } = db.prepare('PRAGMA user_version').get() as { user_version: number };
	for (let version = user_version; version < MIGRATIONS.length; version++) {
		db.exec('BEGIN');
		try {
			db.exec(MIGRATIONS[version]);
			db.exec(`PRAGMA user_version = ${version + 1}`);
			db.exec('COMMIT');
		} catch (e) {
			db.exec('ROLLBACK');
			throw e;
		}
	}
}

let instance: Db | undefined;

export function getDb(dataDir: string): Db {
	if (!instance) {
		mkdirSync(dataDir, { recursive: true });
		instance = openDb(join(dataDir, 'travel.db'));
	}
	return instance;
}
