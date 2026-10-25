import { DATA_DIR } from '$app/env/private';
import { getDb } from './db';

/** The app's database, opened and migrated on first use. */
export const db = () => getDb(DATA_DIR);
