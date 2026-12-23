/**
 * The genres the journey's music comes in (`src/lib/music.ts` plays them). Each is a recipe,
 * not a recording: chords, a tempo, and parts written step by step for the instruments in
 * `src/lib/instruments.ts`. Notes are MIDI numbers, 60 being middle C.
 */
import type { Sound } from './instruments';

export interface Chord {
	/** The root the bass plays from */
	bass: number;
	notes: number[];
}

/**
 * One instrument's part. A bar is one character per step: `.` is silence, `-` holds the note
 * before, and the rest depends on what it plays:
 * - the chord (or a drum): `x` all of it, `o` all of it softly, `0`-`9` one of its notes
 * - the bass: how many semitones above the root, `0`-`c`
 * - the tune: a note of the genre's scale, `0`-`f`, or `?` for any
 */
export interface Part {
	sound: Sound;
	plays?: 'chord' | 'bass' | 'tune';
	level: number;
	/** Its bars in turn */
	bars: readonly string[];
	/** Semitones up or down */
	shift?: number;
	/** The bar it comes in at, so a piece builds up */
	enters?: number;
	/** How likely each note is played, for parts that should never repeat */
	chance?: number;
	/** How much of it goes into the echo */
	echo?: number;
	/** -1 left to 1 right */
	pan?: number;
}

export interface Genre {
	id: GenreId;
	bpm: number;
	/** Beats in a bar, and steps in a beat */
	beats: number;
	stepsPerBeat: number;
	/** How late every other step comes, as a share of a step */
	swing: number;
	chords: Chord[];
	barsPerChord: number;
	/** The notes tunes are made of */
	scale: number[];
	parts: Part[];
	/** How long the reverb rings, and how much of it is heard */
	reverb: { seconds: number; wet: number };
	/** An echo every so many steps, and how much comes back each time */
	echo?: { steps: number; feedback: number };
	/** The crackle of an old record */
	crackle?: number;
	/** Evens out how loud the genres are against each other */
	gain: number;
}

export const GENRE_IDS = [
	'ambient',
	'lofi',
	'synthwave',
	'house',
	'bossa',
	'jazz',
	'reggae',
	'drum-and-bass',
	'chiptune',
	'orchestral'
] as const;
export type GenreId = (typeof GENRE_IDS)[number];

export const GENRES: Genre[] = [
	{
		// No beat at all: slow swells and bells far away
		id: 'ambient',
		bpm: 60,
		beats: 4,
		stepsPerBeat: 2,
		swing: 0,
		barsPerChord: 2,
		chords: [
			{ bass: 41, notes: [53, 57, 60, 64, 67] },
			{ bass: 45, notes: [57, 60, 64, 67] },
			{ bass: 36, notes: [55, 59, 64, 67] },
			{ bass: 43, notes: [55, 59, 62, 64] }
		],
		scale: [72, 74, 76, 79, 81, 84],
		parts: [
			{ sound: 'pad', level: 0.05, bars: ['x-------', '--------'] },
			{ sound: 'sub', plays: 'bass', level: 0.09, bars: ['0-------', '--------'] },
			{ sound: 'bell', plays: 'tune', level: 0.05, bars: ['?..?.??.'], chance: 0.4, echo: 0.4 }
		],
		reverb: { seconds: 6, wet: 0.8 },
		echo: { steps: 3, feedback: 0.45 },
		gain: 1
	},
	{
		// Dusty drums behind the beat, electric piano, a crackling record
		id: 'lofi',
		bpm: 76,
		beats: 4,
		stepsPerBeat: 4,
		swing: 0.3,
		barsPerChord: 1,
		chords: [
			{ bass: 38, notes: [53, 57, 60, 64] },
			{ bass: 43, notes: [53, 57, 59, 64] },
			{ bass: 36, notes: [52, 55, 59, 62] },
			{ bass: 33, notes: [55, 60, 61, 64] }
		],
		scale: [69, 71, 72, 74, 76, 79],
		parts: [
			{ sound: 'keys', level: 0.1, bars: ['x-----..x---....', 'x---..o-....x-..'] },
			{ sound: 'bass', plays: 'bass', level: 0.2, bars: ['0-----..0-..7-..', '0---..0-....7-c-'] },
			{ sound: 'kick', level: 0.5, bars: ['x.....x...x.....', 'x......x..x.....'], enters: 1 },
			{ sound: 'snare', level: 0.2, bars: ['....x.......x...', '....x.......x..o'], enters: 1 },
			{ sound: 'hat', level: 0.07, bars: ['x.o.x.o.x.o.x.oo'], enters: 2, pan: 0.2 },
			{
				sound: 'keys',
				plays: 'tune',
				level: 0.08,
				bars: ['................', '..4-3-2.0---....', '................', '....2-3-1-----..'],
				enters: 4,
				echo: 0.4,
				pan: -0.2
			}
		],
		reverb: { seconds: 1.6, wet: 0.2 },
		echo: { steps: 3, feedback: 0.35 },
		crackle: 0.05,
		gain: 1.17
	},
	{
		// Neon and chrome: a driving saw bass, gated snare, a lead over the top
		id: 'synthwave',
		bpm: 104,
		beats: 4,
		stepsPerBeat: 4,
		swing: 0,
		barsPerChord: 2,
		chords: [
			{ bass: 33, notes: [57, 60, 64, 69] },
			{ bass: 29, notes: [57, 60, 65, 69] },
			{ bass: 36, notes: [55, 60, 64, 67] },
			{ bass: 31, notes: [55, 59, 62, 67] }
		],
		scale: [69, 71, 72, 74, 76, 77, 79, 81],
		parts: [
			{
				sound: 'sawBass',
				plays: 'bass',
				level: 0.16,
				bars: ['0.0.0.0.0.0.0.c.', '0.0.0.0.0.0.c.0.']
			},
			{ sound: 'strings', level: 0.03, bars: ['x---------------', '----------------'] },
			{ sound: 'kick', level: 0.55, bars: ['x...x...x...x...'], enters: 2 },
			{ sound: 'gatedSnare', level: 0.3, bars: ['....x.......x...'], enters: 2 },
			{ sound: 'hat', level: 0.07, bars: ['..x...x...x...x.'], enters: 2 },
			{ sound: 'pluck', level: 0.06, shift: 12, bars: ['0123210301232103'], echo: 0.5, pan: 0.3 },
			{
				sound: 'lead',
				plays: 'tune',
				level: 0.075,
				bars: [
					'4-----3-2---0---',
					'2-------........',
					'5-----4-2---0---',
					'3-------........',
					'4-----6-7---6---',
					'4-------2---3---',
					'3-----4-3---1---',
					'1-----------....'
				],
				enters: 8,
				echo: 0.4
			}
		],
		reverb: { seconds: 2.5, wet: 0.3 },
		echo: { steps: 3, feedback: 0.4 },
		gain: 1.17
	},
	{
		// A beach club at sunset: four to the floor, marimba, a bass that breathes
		id: 'house',
		bpm: 118,
		beats: 4,
		stepsPerBeat: 4,
		swing: 0.08,
		barsPerChord: 1,
		chords: [
			{ bass: 41, notes: [57, 60, 65, 69] },
			{ bass: 43, notes: [59, 62, 67, 71] },
			{ bass: 45, notes: [60, 64, 69, 72] },
			{ bass: 36, notes: [60, 64, 67, 72] }
		],
		scale: [72, 74, 76, 79, 81, 84],
		parts: [
			{ sound: 'marimba', level: 0.13, bars: ['x..x..x...x..x..', 'x..x..x...x.x...'] },
			{ sound: 'kick', level: 0.6, bars: ['x...x...x...x...'], enters: 2 },
			{ sound: 'sub', plays: 'bass', level: 0.26, bars: ['..0-..0-..0-..c-'], enters: 2 },
			{ sound: 'clap', level: 0.2, bars: ['....x.......x...'], enters: 4 },
			{ sound: 'openHat', level: 0.08, bars: ['..x...x...x...x.'], enters: 4 },
			{ sound: 'shaker', level: 0.05, bars: ['xoxxxoxxxoxxxoxx'], enters: 4, pan: -0.3 },
			{
				sound: 'marimba',
				plays: 'tune',
				level: 0.12,
				bars: ['2..3..4...3.2...', '1..2..3.......1.', '2..3..4...5.4...', '3..2..0.........'],
				enters: 8,
				echo: 0.5
			}
		],
		reverb: { seconds: 2, wet: 0.25 },
		echo: { steps: 3, feedback: 0.4 },
		gain: 0.83
	},
	{
		// Nylon guitar and a flute over the clave, half asleep in Rio; a bar is two of its own
		id: 'bossa',
		bpm: 68,
		beats: 4,
		stepsPerBeat: 4,
		swing: 0,
		barsPerChord: 1,
		chords: [
			{ bass: 38, notes: [53, 57, 60, 64] },
			{ bass: 43, notes: [53, 57, 59, 64] },
			{ bass: 36, notes: [52, 55, 59, 62] },
			{ bass: 45, notes: [55, 58, 61, 64] }
		],
		scale: [69, 71, 72, 74, 76, 77, 79, 81],
		parts: [
			{ sound: 'guitar', level: 0.2, bars: ['x..x..x...x..x..', 'x..x...x..x..x..'] },
			{ sound: 'bass', plays: 'bass', level: 0.2, bars: ['0-----7-7-----0-'] },
			{ sound: 'shaker', level: 0.04, bars: ['xoxoxoxoxoxoxoxo'], enters: 1, pan: 0.3 },
			{ sound: 'rim', level: 0.12, bars: ['x..x..x...x..x..'], enters: 2, pan: -0.3 },
			{
				sound: 'flute',
				plays: 'tune',
				level: 0.09,
				bars: [
					'4-----3-2-3-5---',
					'4---------......',
					'..4-3-1-2---1---',
					'0-----------....',
					'5---4-3-5-7-----',
					'6---4---1-------',
					'2-4-6-----4-2---',
					'0-----------....'
				],
				enters: 4,
				echo: 0.15
			}
		],
		reverb: { seconds: 1.8, wet: 0.25 },
		echo: { steps: 4, feedback: 0.2 },
		gain: 1
	},
	{
		// A trio in a small club: walking bass, a swinging ride, someone improvising
		id: 'jazz',
		bpm: 138,
		beats: 4,
		stepsPerBeat: 3,
		swing: 0,
		barsPerChord: 1,
		chords: [
			{ bass: 38, notes: [53, 57, 60, 64] },
			{ bass: 31, notes: [53, 57, 59, 64] },
			{ bass: 36, notes: [52, 57, 59, 62] },
			{ bass: 33, notes: [55, 58, 61, 66] }
		],
		scale: [69, 71, 72, 74, 76, 77, 79, 81, 83, 84],
		parts: [
			{
				sound: 'uprightBass',
				plays: 'bass',
				level: 0.34,
				bars: ['0--3--7--6--', '0--2--4--6--', '0--4--7--9--', '0--4--7--6--']
			},
			{ sound: 'ride', level: 0.07, bars: ['x..x.xx..x.x'], pan: 0.3 },
			{ sound: 'hat', level: 0.06, bars: ['...x.....x..'], pan: -0.2 },
			{
				sound: 'piano',
				level: 0.09,
				bars: ['x-...o......', '.....x---...', 'x--.....o-..', '..o-.....x-.'],
				enters: 1
			},
			{ sound: 'snare', level: 0.05, bars: ['........o...', '.....o.....o'], enters: 4 },
			{
				sound: 'piano',
				plays: 'tune',
				level: 0.12,
				bars: ['?.??.??.....', '...?.??.??.?', '?--...?.??.?', '?.??-----...'],
				chance: 0.8,
				enters: 4
			}
		],
		reverb: { seconds: 1.2, wet: 0.18 },
		gain: 2.1
	},
	{
		// One drop: the beat falls on three, the organ on the offbeat, all of it into the echo
		id: 'reggae',
		bpm: 72,
		beats: 4,
		stepsPerBeat: 4,
		swing: 0.15,
		barsPerChord: 2,
		chords: [
			{ bass: 33, notes: [57, 60, 64] },
			{ bass: 38, notes: [57, 62, 65] },
			{ bass: 33, notes: [57, 60, 64] },
			{ bass: 31, notes: [55, 59, 62] }
		],
		scale: [69, 72, 74, 76, 79, 81],
		parts: [
			{ sound: 'organ', level: 0.08, bars: ['..x...x...x...x.'], echo: 0.15, pan: -0.2 },
			{ sound: 'sub', plays: 'bass', level: 0.34, bars: ['0-..0-7-....c-7-', '0---....0-7-a-7-'] },
			{ sound: 'kick', level: 0.5, bars: ['........x.......'], enters: 1 },
			{
				sound: 'rim',
				level: 0.22,
				bars: ['........x.......', '........x.....x.'],
				enters: 1,
				echo: 0.5
			},
			{ sound: 'hat', level: 0.06, bars: ['x.x.x.x.x.x.x.xo'], enters: 1, pan: 0.2 },
			{
				sound: 'melodica',
				plays: 'tune',
				level: 0.06,
				bars: ['3---2-1-0---....', '................', '2---3-2-1---....', '................'],
				enters: 4,
				echo: 0.7
			}
		],
		reverb: { seconds: 2, wet: 0.2 },
		echo: { steps: 3, feedback: 0.55 },
		gain: 0.63
	},
	{
		// Fast broken drums under slow, wide chords
		id: 'drum-and-bass',
		bpm: 172,
		beats: 4,
		stepsPerBeat: 4,
		swing: 0,
		barsPerChord: 4,
		chords: [
			{ bass: 29, notes: [56, 60, 63, 67] },
			{ bass: 37, notes: [56, 60, 63, 68] },
			{ bass: 32, notes: [55, 60, 63, 67] },
			{ bass: 27, notes: [55, 58, 62, 65] }
		],
		scale: [72, 75, 77, 79, 80, 84],
		parts: [
			{
				sound: 'strings',
				level: 0.035,
				bars: ['x---------------', '----------------', '----------------', '----------------']
			},
			{
				sound: 'bell',
				plays: 'tune',
				level: 0.05,
				bars: ['?.....?...?.....'],
				chance: 0.6,
				echo: 0.6
			},
			{ sound: 'kick', level: 0.6, bars: ['x.........x.....', 'x.x.......x.....'], enters: 4 },
			{ sound: 'snare', level: 0.32, bars: ['....x..o.o..x...', '....x..o.o..x..o'], enters: 4 },
			{ sound: 'hat', level: 0.07, bars: ['x.xox.x.x.xox.x.'], enters: 4, pan: 0.2 },
			{
				sound: 'reese',
				plays: 'bass',
				level: 0.17,
				bars: ['0-------..0-----', '----..7-----....'],
				enters: 8
			}
		],
		reverb: { seconds: 3, wet: 0.35 },
		echo: { steps: 6, feedback: 0.45 },
		gain: 1.17
	},
	{
		// A handheld console: square waves, a hopping bass, a tune to whistle
		id: 'chiptune',
		bpm: 144,
		beats: 4,
		stepsPerBeat: 4,
		swing: 0,
		barsPerChord: 1,
		chords: [
			{ bass: 48, notes: [60, 64, 67, 72] },
			{ bass: 43, notes: [59, 62, 67, 71] },
			{ bass: 45, notes: [60, 64, 69, 72] },
			{ bass: 41, notes: [60, 65, 69, 72] }
		],
		scale: [72, 74, 76, 77, 79, 81, 83, 84, 86, 88],
		parts: [
			{ sound: 'square', level: 0.025, bars: ['0123012301230123'], pan: -0.4 },
			{ sound: 'triangleBass', plays: 'bass', level: 0.2, bars: ['0.0.c.0.0.0.c.7.'] },
			{
				sound: 'square',
				plays: 'tune',
				level: 0.055,
				bars: [
					'4-..2.4.7---4-..',
					'6-..4.1.4-------',
					'5-..2.5.7---5-..',
					'5-4-3-2-3-------',
					'4-..2.4.7---9-..',
					'8-..6.4.6-------',
					'7-6-5-4-5---2-..',
					'3-2-1-3-2-------'
				],
				enters: 2,
				echo: 0.25,
				pan: 0.1
			},
			{ sound: 'chipDrum', level: 0.1, bars: ['..o.x.o...o.x.oo'], enters: 2 },
			{ sound: 'kick', level: 0.35, bars: ['x.....x.x.......'], enters: 2 }
		],
		reverb: { seconds: 0.6, wet: 0.08 },
		echo: { steps: 3, feedback: 0.3 },
		gain: 1
	},
	{
		// The end of a great film, in three: running strings, horns, timpani
		id: 'orchestral',
		bpm: 96,
		beats: 3,
		stepsPerBeat: 4,
		swing: 0,
		barsPerChord: 2,
		chords: [
			{ bass: 38, notes: [57, 62, 65, 69] },
			{ bass: 34, notes: [58, 62, 65, 70] },
			{ bass: 41, notes: [57, 60, 65, 69] },
			{ bass: 36, notes: [55, 60, 64, 67] }
		],
		scale: [57, 58, 60, 62, 64, 65, 67, 69, 70, 72, 74],
		parts: [
			{ sound: 'spiccato', level: 0.1, bars: ['0.1.2.3.2.1.'], pan: -0.3 },
			{ sound: 'strings', level: 0.035, bars: ['x-----------', '------------'], enters: 2 },
			{
				sound: 'strings',
				plays: 'bass',
				level: 0.09,
				bars: ['0-----------', '------------'],
				enters: 2,
				pan: 0.3
			},
			{
				sound: 'timpani',
				plays: 'bass',
				level: 0.4,
				bars: ['0...........', '0.......0.0.'],
				enters: 4
			},
			{
				sound: 'horn',
				plays: 'tune',
				level: 0.13,
				bars: [
					'3-------5---',
					'7-----------',
					'8-----7-5---',
					'3-----------',
					'5-------7---',
					'9-------7---',
					'6-----5-4---',
					'2-------4---'
				],
				enters: 4
			},
			{ sound: 'spiccato', level: 0.07, shift: 12, bars: ['x.o.o.x.o.o.'], enters: 12, pan: 0.3 }
		],
		reverb: { seconds: 3.5, wet: 0.45 },
		gain: 1.05
	}
];

/** One moment an instrument plays: when in the bar, for how long, and how hard. */
export interface Hit {
	at: number;
	seconds: number;
	notes: number[];
	strength: number;
}

const SOFT = 0.45;

export const stepSeconds = (genre: Genre): number => 60 / genre.bpm / genre.stepsPerBeat;
export const barSeconds = (genre: Genre): number =>
	stepSeconds(genre) * genre.beats * genre.stepsPerBeat;

/** What a part plays in a bar. */
export function hits(genre: Genre, part: Part, bar: number, random = Math.random): Hit[] {
	if (bar < (part.enters ?? 0)) return [];
	const step = stepSeconds(genre);
	const chord = genre.chords[Math.floor(bar / genre.barsPerChord) % genre.chords.length];
	const patternAt = (n: number) => part.bars[n % part.bars.length];
	const pattern = patternAt(bar);

	const notesOf = (symbol: string): number[] => {
		if (part.plays === 'bass') return [chord.bass + parseInt(symbol, 16)];
		if (part.plays === 'tune') {
			const index =
				symbol === '?' ? Math.floor(random() * genre.scale.length) : parseInt(symbol, 16);
			return [genre.scale[index]];
		}
		return symbol === 'x' || symbol === 'o' ? chord.notes : [chord.notes[Number(symbol)]];
	};

	/** How many steps a note lasts, running on over the bars that only hold it */
	const lengthFrom = (start: number): number => {
		let steps = 1;
		let [n, i] = [bar, start + 1];
		for (; steps < pattern.length * part.bars.length; steps++, i++) {
			if (i === pattern.length) [n, i] = [n + 1, 0];
			if (patternAt(n)[i] !== '-') break;
		}
		return steps;
	};

	return [...pattern].flatMap((symbol, i) => {
		if (symbol === '.' || symbol === '-') return [];
		if (part.chance !== undefined && random() >= part.chance) return [];
		return [
			{
				at: (i + (i % 2 ? genre.swing : 0)) * step,
				seconds: lengthFrom(i) * step,
				notes: notesOf(symbol).map((note) => note + (part.shift ?? 0)),
				strength: symbol === 'o' ? SOFT : 1
			}
		];
	});
}

/** Any genre but the one playing, so a shuffle always changes something. */
export function pickGenre(current?: GenreId, random = Math.random): Genre {
	const choices = GENRES.filter((g) => g.id !== current);
	return choices[Math.floor(random() * choices.length)];
}
