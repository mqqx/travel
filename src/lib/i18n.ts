import type { Continent, Overlap, Status } from './countries';
import type { GenreId } from './genres';
import type { Mode } from './journey';
import type { MapStyle } from './styles';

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
	saveFailed: 'Could not be saved. Please try again.',
	changeName: 'Change the name others see',
	nameTitle: 'What should others see you as?',
	nameIntro:
		'Everyone who can sign in here sees your map under this name. Your email stays hidden.',
	nameLabel: 'Name',
	nameSave: 'Save',
	nameCancel: 'Cancel',
	nameInvalid: (max: number): string => `Please enter a name of up to ${max} characters.`,
	nameTaken: 'Someone already has this name. Please pick another one.',
	people: 'Other maps',
	back: '← My map',
	view: { map: 'Map', compare: 'Compare' },
	viewGroup: 'View',
	you: 'You',
	notMarked: 'not marked',
	overlap: (name: string): Record<Overlap, string> => ({
		both: 'Both been',
		mine: 'Only you',
		theirs: `Only ${name}`,
		together: 'Shared wish'
	}),
	askThem: (name: string): string => `Your wish, ${name} has been`,
	theirHint: 'Tap a country to see what you both marked.',
	showPanel: 'Show the panel',
	hidePanel: 'Fold the panel away',
	mapStyle: 'Map style',
	mapStyleHint: 'How should the map look? You can switch any time with the button on the map.',
	mapStyles: { plain: 'Plain', colorful: 'Colorful', satellite: 'Satellite' } satisfies Record<
		MapStyle,
		string
	>,
	switchMap: 'Switch map',
	myMap: 'My map',
	yourName: 'Your name and map style',
	addPerson: 'Add a person …',
	editingFor: (name: string): string => `You're editing ${name}'s map`,
	personSettings: 'Name and who may edit',
	compareWith: 'Compare with you',
	editMap: '✎ Edit this map',
	staysTitle: 'When',
	staysNone: 'No dates yet.',
	stayFrom: 'From',
	stayTo: 'To (optional)',
	stayAdd: 'Add',
	stayNew: '+ Add dates',
	stayDelete: (stay: string): string => `Delete ${stay}`,
	livedTitle: 'Lived there',
	livedNone: 'Since when? Dates put your homes in order and on the journey.',
	livedSince: (day: string): string => `since ${day}`,
	livedUntil: 'Until (empty: still there)',
	livedSet: '+ Add when',
	livedEdit: 'Change',
	livedClear: 'Remove dates',
	journeyPlay: '▶ Play the journey',
	journeyTitle: 'Journey',
	journeyBy: { car: 'by car', plane: 'by plane' } satisfies Record<Mode, string>,
	journeyPause: 'Pause',
	journeyResume: 'Play',
	journeyAgain: 'Play again',
	journeySpeed: 'Speed',
	journeyMusic: 'Music',
	journeyProgress: 'Where in the journey',
	journeyGenre: (genre: string): string => `Music: ${genre}. Play another`,
	genres: {
		ambient: 'Ambient',
		lofi: 'Lo-fi',
		synthwave: 'Synthwave',
		house: 'Tropical House',
		bossa: 'Bossa Nova',
		jazz: 'Jazz',
		reggae: 'Reggae',
		'drum-and-bass': 'Drum & Bass',
		chiptune: 'Chiptune',
		orchestral: 'Orchestral'
	} satisfies Record<GenreId, string>,
	shareTitle: 'Share the journey',
	shareIntro:
		'Anyone with a link can watch the journey without signing in, until it expires: the cities in order, roughly where you were (to about 10 km). Your other countries and wishes stay private.',
	shareWithDates: 'With dates',
	shareWithoutDates: 'Without dates',
	shareCreate: 'Create link',
	shareLink: (dates: boolean): string =>
		dates ? 'Link to the journey with dates' : 'Link to the journey without dates',
	shareFor: 'Works for',
	shareDays: (days: number | null): string =>
		days === null ? 'until I stop it' : days === 1 ? '1 day' : `${days} days`,
	shareUntil: (when: string): string => `Works until ${when}.`,
	shareKept: 'Works until you stop sharing.',
	shareCopy: 'Copy',
	shareCopied: 'Copied',
	shareStop: 'Stop sharing',
	sharedTitle: (name: string): string => `${name}'s journey`,
	sharedHint: 'Cities in the order they were reached.',
	sharedGone: 'This link no longer works.',
	importLink: 'Fill in from photos or Google Maps …',
	backTo: (name: string): string => `← ${name}'s map`,
	importTitle: 'Fill in your map',
	importTitleFor: (name: string): string => `Fill in ${name}'s map`,
	importIntro:
		'Countries and dates are worked out right here on your device. Your photos and files are never uploaded: only the stays you tick below are saved, with roughly where you were (to about 10 km), so the journey lands in the right place.',
	importPhotos: 'From photos',
	importPhotosHint:
		'Pick photos or a whole folder. Photos with a location show where and when you were; others are skipped.',
	importPickPhotos: 'Choose photos',
	importPickFolder: 'Choose a folder',
	importTimeline: 'From Google Maps Timeline',
	importTimelineHint: 'The export of your Timeline, a .json file. Older Takeout files work too.',
	importTimelineHow: 'How do I get it?',
	importTimelineSteps: [
		'Android: Settings → Location → Location services → Timeline → Export Timeline data.',
		'iPhone: Google Maps → your profile → Your Timeline → ⋯ → Location and privacy settings → Export Timeline data.',
		'From Google Takeout: Records.json or the monthly files from "Semantic Location History".'
	],
	importPickFile: 'Choose the file',
	importReading: (done: number, total: number): string => `Reading ${done} of ${total} …`,
	importWorking: 'Working it out …',
	importReview: 'What was found',
	importFound: (stays: number, countries: number): string =>
		`${stays} ${stays === 1 ? 'stay' : 'stays'} in ${countries} ${countries === 1 ? 'country' : 'countries'}. Untick what doesn't belong, like a layover.`,
	importAtSea: (n: number): string =>
		`${n} ${n === 1 ? 'place was' : 'places were'} at sea and left out.`,
	importNoLocation: (n: number): string =>
		`${n} ${n === 1 ? 'photo has' : 'photos have'} no location.`,
	importUnreadable: (n: number): string => `${n} ${n === 1 ? 'file' : 'files'} couldn't be read.`,
	importNothing: 'No places with a location were found.',
	importUnknownFile: "This doesn't look like a Google Maps Timeline export.",
	importFailed: "The files couldn't be read.",
	importHome: 'Looks like home, so its stays are left unticked.',
	importKnown: 'already on the map',
	importPhotoCount: (n: number): string => `${n} ${n === 1 ? 'photo' : 'photos'}`,
	importPointCount: (n: number): string => `${n} ${n === 1 ? 'place' : 'places'}`,
	importSave: (n: number): string => `Save ${n} ${n === 1 ? 'stay' : 'stays'}`,
	personNewTitle: 'Add a person',
	personIntro:
		"For someone who doesn't sign in themselves, like a child. You keep their map, and everyone sees it under this name.",
	managersLabel: 'Who else may edit',
	managersHint: 'Everyone else who has signed in and picked a name.',
	noLogins: 'Nobody else has signed in yet. You can add them here later.'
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
	saveFailed: 'Konnte nicht gespeichert werden. Bitte noch einmal versuchen.',
	changeName: 'Den Namen ändern, den andere sehen',
	nameTitle: 'Unter welchem Namen sollen andere dich sehen?',
	nameIntro:
		'Jeder, der sich hier anmelden kann, sieht deine Karte unter diesem Namen. Deine E-Mail bleibt verborgen.',
	nameLabel: 'Name',
	nameSave: 'Speichern',
	nameCancel: 'Abbrechen',
	nameInvalid: (max) => `Bitte einen Namen mit höchstens ${max} Zeichen eingeben.`,
	nameTaken: 'Diesen Namen hat schon jemand. Bitte einen anderen wählen.',
	people: 'Andere Karten',
	back: '← Meine Karte',
	view: { map: 'Karte', compare: 'Vergleich' },
	viewGroup: 'Ansicht',
	you: 'Du',
	notMarked: 'nicht markiert',
	overlap: (name) => ({
		both: 'Beide waren dort',
		mine: 'Nur du',
		theirs: `Nur ${name}`,
		together: 'Gemeinsamer Wunsch'
	}),
	askThem: (name) => `Dein Wunsch, ${name} war dort`,
	theirHint: 'Ein Land antippen, um zu sehen, was ihr beide markiert habt.',
	showPanel: 'Bereich aufklappen',
	hidePanel: 'Bereich einklappen',
	mapStyle: 'Kartenstil',
	mapStyleHint:
		'Wie soll die Karte aussehen? Umschalten geht jederzeit über den Knopf auf der Karte.',
	mapStyles: { plain: 'Schlicht', colorful: 'Bunt', satellite: 'Satellit' },
	switchMap: 'Karte wechseln',
	myMap: 'Meine Karte',
	yourName: 'Dein Name und Kartenstil',
	addPerson: 'Person hinzufügen …',
	editingFor: (name) => `Du bearbeitest die Karte von ${name}`,
	personSettings: 'Name und wer bearbeiten darf',
	compareWith: 'Mit dir vergleichen',
	editMap: '✎ Diese Karte bearbeiten',
	staysTitle: 'Wann',
	staysNone: 'Noch keine Daten.',
	stayFrom: 'Von',
	stayTo: 'Bis (optional)',
	stayAdd: 'Hinzufügen',
	stayNew: '+ Daten hinzufügen',
	stayDelete: (stay) => `${stay} löschen`,
	livedTitle: 'Dort gelebt',
	livedNone: 'Seit wann? Mit Daten stehen deine Wohnorte in Reihenfolge und auf der Reise.',
	livedSince: (day) => `seit ${day}`,
	livedUntil: 'Bis (leer: noch dort)',
	livedSet: '+ Zeitraum angeben',
	livedEdit: 'Ändern',
	livedClear: 'Daten entfernen',
	journeyPlay: '▶ Reise abspielen',
	journeyTitle: 'Reise',
	journeyBy: { car: 'mit dem Auto', plane: 'mit dem Flugzeug' },
	journeyPause: 'Pause',
	journeyResume: 'Abspielen',
	journeyAgain: 'Noch einmal',
	journeySpeed: 'Tempo',
	journeyMusic: 'Musik',
	journeyProgress: 'Stelle in der Reise',
	journeyGenre: (genre) => `Musik: ${genre}. Etwas anderes spielen`,
	genres: {
		ambient: 'Ambient',
		lofi: 'Lo-fi',
		synthwave: 'Synthwave',
		house: 'Tropical House',
		bossa: 'Bossa Nova',
		jazz: 'Jazz',
		reggae: 'Reggae',
		'drum-and-bass': 'Drum & Bass',
		chiptune: 'Chiptune',
		orchestral: 'Orchester'
	},
	shareTitle: 'Reise teilen',
	shareIntro:
		'Jeder mit einem Link kann die Reise ansehen, ohne sich anzumelden, bis er abläuft: die Städte der Reihe nach, ungefähr dort, wo du warst (auf etwa 10 km). Deine übrigen Länder und Wünsche bleiben privat.',
	shareWithDates: 'Mit Daten',
	shareWithoutDates: 'Ohne Daten',
	shareCreate: 'Link erstellen',
	shareLink: (dates) => (dates ? 'Link zur Reise mit Daten' : 'Link zur Reise ohne Daten'),
	shareFor: 'Gültig für',
	shareDays: (days) =>
		days === null ? 'bis ich es beende' : days === 1 ? '1 Tag' : `${days} Tage`,
	shareUntil: (when) => `Gültig bis ${when}.`,
	shareKept: 'Gültig, bis du nicht mehr teilst.',
	shareCopy: 'Kopieren',
	shareCopied: 'Kopiert',
	shareStop: 'Nicht mehr teilen',
	sharedTitle: (name) => `Reise von ${name}`,
	sharedHint: 'Die Städte in der Reihenfolge, in der sie erreicht wurden.',
	sharedGone: 'Dieser Link funktioniert nicht mehr.',
	importLink: 'Aus Fotos oder Google Maps übernehmen …',
	backTo: (name) => `← Karte von ${name}`,
	importTitle: 'Deine Karte füllen',
	importTitleFor: (name) => `Die Karte von ${name} füllen`,
	importIntro:
		'Länder und Daten werden hier auf deinem Gerät ermittelt. Deine Fotos und Dateien werden nie hochgeladen: gespeichert werden nur die Aufenthalte, die du unten anhakst, mit dem ungefähren Ort (auf etwa 10 km), damit die Reise an der richtigen Stelle landet.',
	importPhotos: 'Aus Fotos',
	importPhotosHint:
		'Fotos oder einen ganzen Ordner auswählen. Fotos mit Ort zeigen, wo und wann du warst; die anderen werden übersprungen.',
	importPickPhotos: 'Fotos auswählen',
	importPickFolder: 'Ordner auswählen',
	importTimeline: 'Aus der Google-Maps-Zeitachse',
	importTimelineHint:
		'Der Export deiner Zeitachse, eine .json-Datei. Ältere Takeout-Dateien gehen auch.',
	importTimelineHow: 'Wie komme ich daran?',
	importTimelineSteps: [
		'Android: Einstellungen → Standort → Standortdienste → Zeitachse → Zeitachsendaten exportieren.',
		'iPhone: Google Maps → dein Profil → Meine Zeitachse → ⋯ → Standort- und Datenschutzeinstellungen → Zeitachsendaten exportieren.',
		'Aus Google Takeout: Records.json oder die Monatsdateien aus „Semantic Location History“.'
	],
	importPickFile: 'Datei auswählen',
	importReading: (done, total) => `${done} von ${total} gelesen …`,
	importWorking: 'Wird ermittelt …',
	importReview: 'Was gefunden wurde',
	importFound: (stays, countries) =>
		`${stays} ${stays === 1 ? 'Aufenthalt' : 'Aufenthalte'} in ${countries} ${countries === 1 ? 'Land' : 'Ländern'}. Nimm den Haken weg, wo etwas nicht passt, etwa bei einem Umstieg.`,
	importAtSea: (n) =>
		`${n} ${n === 1 ? 'Ort lag' : 'Orte lagen'} auf See und ${n === 1 ? 'fehlt' : 'fehlen'}.`,
	importNoLocation: (n) => `${n} ${n === 1 ? 'Foto hat' : 'Fotos haben'} keinen Ort.`,
	importUnreadable: (n) =>
		`${n} ${n === 1 ? 'Datei konnte' : 'Dateien konnten'} nicht gelesen werden.`,
	importNothing: 'Es wurden keine Orte gefunden.',
	importUnknownFile: 'Das sieht nicht nach einem Export der Google-Maps-Zeitachse aus.',
	importFailed: 'Die Dateien konnten nicht gelesen werden.',
	importHome: 'Sieht nach Zuhause aus, darum sind diese Aufenthalte nicht angehakt.',
	importKnown: 'schon auf der Karte',
	importPhotoCount: (n) => `${n} ${n === 1 ? 'Foto' : 'Fotos'}`,
	importPointCount: (n) => `${n} ${n === 1 ? 'Ort' : 'Orte'}`,
	importSave: (n) => `${n} ${n === 1 ? 'Aufenthalt' : 'Aufenthalte'} speichern`,
	personNewTitle: 'Person hinzufügen',
	personIntro:
		'Für jemanden, der sich nicht selbst anmeldet, etwa ein Kind. Du führst die Karte, und alle sehen sie unter diesem Namen.',
	managersLabel: 'Wer darf noch bearbeiten',
	managersHint: 'Alle anderen, die sich angemeldet und einen Namen gewählt haben.',
	noLogins: 'Noch hat sich niemand sonst angemeldet. Du kannst sie später hier hinzufügen.'
};

export const messages: Record<Locale, Messages> = { en, de };

export const otherLocale = (locale: Locale): Locale => (locale === 'de' ? 'en' : 'de');
