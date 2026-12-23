import { describe, expect, it } from 'vitest';
import { GENRE_IDS, GENRES, hits, pickGenre, type Genre } from './genres';

const DRUMS = ['kick', 'snare', 'clap', 'rim', 'hat', 'openHat', 'shaker', 'ride', 'timpani'];

describe('GENRES', () => {
	it('shouldHaveOneRecipePerGenre_whenListed', () => {
		expect(GENRES.map((g) => g.id)).toEqual([...GENRE_IDS]);
	});

	it.each(GENRES.map((g) => [g.id, g] as const))(
		'shouldFillEveryBar_whenPlayed: %s',
		(_, genre) => {
			for (const part of genre.parts) {
				for (const bar of part.bars) {
					expect(bar, part.sound).toHaveLength(genre.beats * genre.stepsPerBeat);
					expect(bar, part.sound).toMatch(/^[-.xo?0-9a-f]+$/);
				}
			}
		}
	);

	it.each(GENRES.map((g) => [g.id, g] as const))(
		'shouldStayInAComfortableRange_whenPlayed: %s',
		(_, genre) => {
			const bars = genre.chords.length * genre.barsPerChord * 8;
			const notes = genre.parts
				.filter((part) => !DRUMS.includes(part.sound))
				.flatMap((part) => Array.from({ length: bars }, (_, bar) => hits(genre, part, bar)))
				.flat()
				.flatMap((hit) => hit.notes);
			expect(notes.length).toBeGreaterThan(0);
			for (const note of notes) {
				expect(note).toBeGreaterThanOrEqual(26);
				expect(note).toBeLessThanOrEqual(96);
			}
		}
	);

	it('shouldSoundDifferent_whenComparedWithEachOther', () => {
		const instruments = (genre: Genre) =>
			genre.parts
				.map((part) => part.sound)
				.sort()
				.join();
		expect(new Set(GENRES.map(instruments)).size).toBe(GENRES.length);
		expect(new Set(GENRES.map((g) => g.bpm)).size).toBe(GENRES.length);
	});
});

describe('hits', () => {
	const genre: Genre = {
		...GENRES[0],
		bpm: 60,
		beats: 4,
		stepsPerBeat: 2,
		swing: 0,
		barsPerChord: 1,
		chords: [
			{ bass: 40, notes: [60, 64, 67] },
			{ bass: 45, notes: [57, 60, 64] }
		],
		scale: [72, 74, 76]
	};

	it('shouldHoldTheChord_whenItIsDrawnOut', () => {
		const part = { sound: 'keys', level: 1, bars: ['x---.o..'] } as const;
		expect(hits(genre, part, 1)).toEqual([
			{ at: 0, seconds: 2, notes: [57, 60, 64], strength: 1 },
			{ at: 2.5, seconds: 0.5, notes: [57, 60, 64], strength: 0.45 }
		]);
	});

	it('shouldFollowTheRoot_whenItIsTheBass', () => {
		const part = { sound: 'bass', plays: 'bass', level: 1, bars: ['0...7..c'] } as const;
		expect(hits(genre, part, 0).map((h) => h.notes)).toEqual([[40], [47], [52]]);
	});

	it('shouldPlayTheScale_whenItIsTheTune', () => {
		const part = { sound: 'flute', plays: 'tune', level: 1, bars: ['0.2.?...'] } as const;
		expect(hits(genre, part, 0, () => 0.5).map((h) => h.notes)).toEqual([[72], [76], [74]]);
	});

	it('shouldPlayOffbeatsLate_whenItSwings', () => {
		const part = { sound: 'hat', level: 1, bars: ['xx......'] } as const;
		expect(hits({ ...genre, swing: 0.2 }, part, 0).map((h) => h.at)).toEqual([0, 0.6]);
	});

	it('shouldWaitForItsBar_whenItEntersLater', () => {
		const part = { sound: 'hat', level: 1, bars: ['x.......'], enters: 2 } as const;
		expect([0, 1, 2].map((bar) => hits(genre, part, bar).length)).toEqual([0, 0, 1]);
	});
});

describe('pickGenre', () => {
	it('shouldNeverPickTheGenrePlaying_whenShuffled', () => {
		for (const random of [0, 0.5, 0.999]) {
			expect(pickGenre('ambient', () => random).id).not.toBe('ambient');
		}
		expect(
			new Set([0, 0.2, 0.4, 0.6, 0.8, 0.99].map((r) => pickGenre(undefined, () => r).id)).size
		).toBe(6);
	});
});
