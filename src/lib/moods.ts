/**
 * The moods the journey's music comes in (`src/lib/ambient.ts` plays them). Each is a recipe,
 * not a recording: chords, the sound of the voices, and what drifts in now and then. Notes are
 * MIDI numbers, 60 being middle C.
 */
export interface Mood {
	id: MoodId;
	/** The chords in turn, root first, and how long each one lasts */
	chords: number[][];
	chordSeconds: number;
	/** Held chords: the waves sounding together, detuned against each other to breathe */
	pad?: { waves: OscillatorType[]; detune: number; level: number; cutoff: number };
	/** Each chord played upwards, note by note, an octave shift away, like a slow harp */
	arpeggio?: { gap: number; octave: number; level: number; decay: number; wave: OscillatorType };
	/** Single notes at random moments, from a scale that fits every chord */
	chimes?: {
		notes: number[];
		every: [number, number];
		level: number;
		decay: number;
		wave: OscillatorType;
	};
	/** Notes held under everything, whatever the chord */
	drone?: { notes: number[]; level: number };
	/** A soft low beat, like a heart or a far engine */
	pulse?: { seconds: number; note: number; level: number };
	/** Filtered noise swelling slowly, like wind or waves */
	wind?: { level: number; cutoff: number; seconds: number };
	/** How long the reverb rings, and how much of it is heard */
	reverb: { seconds: number; wet: number };
	/** Evens out how loud the moods are against each other */
	gain: number;
}

export const MOOD_IDS = [
	'drift',
	'night-drive',
	'coastal',
	'snowfall',
	'desert-dusk',
	'northern-lights',
	'lantern',
	'harbour-morning'
] as const;
export type MoodId = (typeof MOOD_IDS)[number];

export const MOODS: Mood[] = [
	{
		// The first one: warm and open
		id: 'drift',
		chords: [
			[41, 53, 57, 60, 64, 67],
			[45, 57, 60, 64, 67],
			[48, 55, 59, 64, 67],
			[43, 55, 59, 62, 64]
		],
		chordSeconds: 8,
		pad: { waves: ['sine', 'triangle'], detune: 6, level: 0.03, cutoff: 900 },
		chimes: {
			notes: [72, 74, 76, 79, 81, 84],
			every: [1.5, 5],
			level: 0.025,
			decay: 3,
			wave: 'sine'
		},
		reverb: { seconds: 5, wet: 0.7 },
		gain: 1
	},
	{
		// Minor and dark, a low pulse like an engine at night
		id: 'night-drive',
		chords: [
			[45, 57, 60, 64, 67, 71],
			[41, 57, 60, 64, 65],
			[38, 53, 57, 60, 64],
			[40, 55, 59, 62, 64]
		],
		chordSeconds: 8,
		pad: { waves: ['sawtooth', 'sawtooth'], detune: 9, level: 0.012, cutoff: 650 },
		pulse: { seconds: 1.25, note: 33, level: 0.09 },
		chimes: { notes: [69, 72, 76, 79], every: [5, 10], level: 0.015, decay: 4, wave: 'triangle' },
		reverb: { seconds: 4, wet: 0.6 },
		gain: 2.66
	},
	{
		// Waves rolling in under a bright, slow major
		id: 'coastal',
		chords: [
			[38, 54, 57, 61, 64],
			[47, 54, 57, 62, 66],
			[43, 54, 57, 59, 62, 66],
			[45, 52, 57, 61, 66]
		],
		chordSeconds: 10,
		pad: { waves: ['sine', 'sine'], detune: 8, level: 0.035, cutoff: 1100 },
		wind: { level: 0.05, cutoff: 500, seconds: 9 },
		chimes: { notes: [74, 76, 78, 81, 83], every: [3, 8], level: 0.02, decay: 3.5, wave: 'sine' },
		reverb: { seconds: 5, wet: 0.6 },
		gain: 0.76
	},
	{
		// High, glassy notes falling often, in a very long reverb
		id: 'snowfall',
		chords: [
			[40, 52, 56, 59, 63, 66],
			[49, 56, 59, 64, 68],
			[45, 56, 61, 64, 68],
			[47, 54, 59, 61, 64]
		],
		chordSeconds: 9,
		pad: { waves: ['sine'], detune: 0, level: 0.03, cutoff: 800 },
		chimes: {
			notes: [80, 83, 85, 88, 90, 92],
			every: [0.6, 1.8],
			level: 0.016,
			decay: 2.5,
			wave: 'sine'
		},
		reverb: { seconds: 7, wet: 0.8 },
		gain: 1.27
	},
	{
		// One held note and plucks over it, open and dry like a warm evening
		id: 'desert-dusk',
		chords: [[38], [38], [38], [38]],
		chordSeconds: 8,
		drone: { notes: [38, 45, 50], level: 0.035 },
		chimes: {
			notes: [62, 65, 67, 69, 72, 74, 77],
			every: [0.7, 2.2],
			level: 0.04,
			decay: 1.6,
			wave: 'triangle'
		},
		reverb: { seconds: 3.5, wet: 0.5 },
		gain: 2.19
	},
	{
		// Very slow, wide and floating, never quite resolving
		id: 'northern-lights',
		chords: [
			[36, 48, 55, 59, 64, 66],
			[40, 52, 55, 59, 62, 66],
			[45, 57, 59, 60, 64],
			[43, 55, 59, 62, 66]
		],
		chordSeconds: 14,
		pad: { waves: ['sawtooth', 'triangle', 'sawtooth'], detune: 12, level: 0.011, cutoff: 750 },
		chimes: { notes: [78, 79, 83, 86, 88], every: [6, 12], level: 0.014, decay: 5, wave: 'sine' },
		reverb: { seconds: 7, wet: 0.75 },
		gain: 2.37
	},
	{
		// Soft keys rolling up each chord, a small warm room
		id: 'lantern',
		chords: [
			[46, 58, 62, 65, 69],
			[43, 58, 62, 65, 69],
			[39, 55, 58, 62, 67],
			[41, 57, 60, 62, 65]
		],
		chordSeconds: 7,
		pad: { waves: ['sine'], detune: 0, level: 0.018, cutoff: 600 },
		arpeggio: { gap: 0.22, octave: 12, level: 0.03, decay: 2.8, wave: 'sine' },
		reverb: { seconds: 3, wet: 0.45 },
		gain: 2.04
	},
	{
		// Bright and fresh, a breeze and a few bells
		id: 'harbour-morning',
		chords: [
			[43, 55, 59, 62, 66, 69],
			[40, 55, 59, 62, 66],
			[48, 55, 59, 64, 66],
			[50, 57, 59, 62, 64]
		],
		chordSeconds: 8,
		pad: { waves: ['triangle', 'triangle'], detune: 7, level: 0.025, cutoff: 1300 },
		wind: { level: 0.025, cutoff: 1400, seconds: 7 },
		chimes: {
			notes: [74, 76, 79, 81, 83, 86],
			every: [2, 5],
			level: 0.022,
			decay: 3,
			wave: 'sine'
		},
		reverb: { seconds: 4.5, wet: 0.6 },
		gain: 1.3
	}
];

export const mood = (id: MoodId): Mood => MOODS.find((m) => m.id === id)!;

/** Any mood but the one playing, so a shuffle always changes something. */
export function pickMood(current?: MoodId, random = Math.random): Mood {
	const choices = MOODS.filter((m) => m.id !== current);
	return choices[Math.floor(random() * choices.length)];
}
