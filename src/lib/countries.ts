import list from './countries.json';

export type Continent =
	'africa' | 'antarctica' | 'asia' | 'europe' | 'north-america' | 'oceania' | 'south-america';

export interface Country {
	/** Natural Earth's ADM0_A3, e.g. DEU */
	id: string;
	/** German name */
	name: string;
	continent: Continent;
}

/** Every country the map knows, sorted by German name. Built by `npm run countries`. */
export const COUNTRIES = list as Country[];

const BY_ID = new Map(COUNTRIES.map((c) => [c.id, c]));

export const country = (id: string): Country | undefined => BY_ID.get(id);

export const STATUSES = ['visited', 'lived', 'wish'] as const;
export type Status = (typeof STATUSES)[number];

export const isStatus = (value: unknown): value is Status =>
	(STATUSES as readonly unknown[]).includes(value);

export const STATUS_LABEL: Record<Status, string> = {
	visited: 'Besucht',
	lived: 'Gelebt',
	wish: 'Wunschziel'
};

export const CONTINENT_LABEL: Record<Continent, string> = {
	africa: 'Afrika',
	antarctica: 'Antarktis',
	asia: 'Asien',
	europe: 'Europa',
	'north-america': 'Nordamerika',
	oceania: 'Ozeanien',
	'south-america': 'Südamerika'
};

/** A map's countries by code; countries without a status are left out. */
export type Visits = Record<string, Status>;

export interface Summary {
	/** Countries been to: visited or lived in, never a wish */
	been: number;
	byStatus: Record<Status, number>;
	/** Continents with at least one country been to */
	continents: number;
}

export function summarize(visits: Visits): Summary {
	const byStatus: Record<Status, number> = { visited: 0, lived: 0, wish: 0 };
	const continents = new Set<Continent>();
	for (const [id, status] of Object.entries(visits)) {
		const known = country(id);
		if (!known) continue;
		byStatus[status]++;
		if (status !== 'wish') continents.add(known.continent);
	}
	return { been: byStatus.visited + byStatus.lived, byStatus, continents: continents.size };
}
