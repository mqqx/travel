import { describe, expect, it } from 'vitest';
import { MOOD_IDS, MOODS, pickMood } from './moods';

describe('MOODS', () => {
	it('shouldHaveOneRecipePerMood_whenListed', () => {
		expect(MOODS.map((m) => m.id)).toEqual([...MOOD_IDS]);
	});

	it('shouldStayInAComfortableRange_whenPlayed', () => {
		for (const mood of MOODS) {
			const notes = [
				...mood.chords.flat(),
				...(mood.chimes?.notes ?? []),
				...(mood.drone?.notes ?? []),
				...(mood.pulse ? [mood.pulse.note] : [])
			];
			// From a low A to a high A: nothing rumbles or shrieks
			for (const note of notes) expect(note, mood.id).toBeGreaterThanOrEqual(33);
			for (const note of notes) expect(note, mood.id).toBeLessThanOrEqual(93);
			expect(mood.pad || mood.drone || mood.arpeggio, mood.id).toBeTruthy();
		}
	});
});

describe('pickMood', () => {
	it('shouldNeverPickTheMoodPlaying_whenShuffled', () => {
		for (const random of [0, 0.5, 0.999]) {
			expect(pickMood('drift', () => random).id).not.toBe('drift');
		}
		expect(
			new Set([0, 0.2, 0.4, 0.6, 0.8, 0.99].map((r) => pickMood(undefined, () => r).id)).size
		).toBe(6);
	});
});
