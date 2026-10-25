import type { Continent, Status } from './countries';

export const LOCALES = ['en', 'de'] as const;
export type Locale = (typeof LOCALES)[number];

export const isLocale = (value: unknown): value is Locale =>
	(LOCALES as readonly unknown[]).includes(value);

/**
 * The language a request is answered in: the one picked with the switch (a cookie), else
 * German when the browser's first language is German, else English.
 */
export function pickLocale(saved: string | undefined, acceptLanguage: string | null): Locale {
	if (isLocale(saved)) return saved;
	const first = acceptLanguage?.split(',')[0]?.trim().toLowerCase() ?? '';
	return first === 'de' || first.startsWith('de-') ? 'de' : 'en';
}

const en = {
	brand: 'Travels',
	theme: { system: '◐ System', light: '☀ Light', dark: '☾ Dark' },
	switchTheme: 'Switch appearance',
	/** The switch names the language it switches to, in that language */
	otherLanguage: 'Deutsch',
	switchLanguage: 'Auf Deutsch umschalten',
	logout: 'Sign out',
	countries: (n: number): string => (n === 1 ? 'country' : 'countries'),
	continents: (n: number): string => (n === 1 ? 'continent' : 'continents'),
	status: { visited: 'Visited', lived: 'Lived', wish: 'Wish list' } satisfies Record<
		Status,
		string
	>,
	continent: {
		africa: 'Africa',
		antarctica: 'Antarctica',
		asia: 'Asia',
		europe: 'Europe',
		'north-america': 'North America',
		oceania: 'Oceania',
		'south-america': 'South America'
	} satisfies Record<Continent, string>,
	search: 'Find a country …',
	hint: 'Tap a country on the map to mark it.',
	close: 'Close',
	statusGroup: 'Status',
	saveFailed: 'Could not be saved. Please try again.'
};

export type Messages = typeof en;

const de: Messages = {
	brand: 'Reisen',
	theme: { system: '◐ System', light: '☀ Hell', dark: '☾ Dunkel' },
	switchTheme: 'Darstellung wechseln',
	otherLanguage: 'English',
	switchLanguage: 'Switch to English',
	logout: 'Abmelden',
	countries: (n) => (n === 1 ? 'Land' : 'Länder'),
	continents: (n) => (n === 1 ? 'Kontinent' : 'Kontinente'),
	status: { visited: 'Besucht', lived: 'Gelebt', wish: 'Wunschziel' },
	continent: {
		africa: 'Afrika',
		antarctica: 'Antarktis',
		asia: 'Asien',
		europe: 'Europa',
		'north-america': 'Nordamerika',
		oceania: 'Ozeanien',
		'south-america': 'Südamerika'
	},
	search: 'Land suchen …',
	hint: 'Ein Land auf der Karte antippen, um es zu markieren.',
	close: 'Schließen',
	statusGroup: 'Status',
	saveFailed: 'Konnte nicht gespeichert werden. Bitte noch einmal versuchen.'
};

export const messages: Record<Locale, Messages> = { en, de };

export const otherLocale = (locale: Locale): Locale => (locale === 'de' ? 'en' : 'de');
