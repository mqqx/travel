/**
 * Calm music for the journey, made in the browser with Web Audio: a slow pad through four
 * chords and now and then a soft chime, both in a long reverb. Nothing is downloaded, so
 * there is no file and no licence, and it never plays the same twice.
 */

// MIDI notes: Fmaj9, Am7, Cmaj7, G6, each with its root low
const CHORDS = [
	[41, 53, 57, 60, 64, 67],
	[45, 57, 60, 64, 67],
	[48, 55, 59, 64, 67],
	[43, 55, 59, 62, 64]
];
// C major pentatonic, an octave or two up: fits every chord above
const CHIMES = [72, 74, 76, 79, 81, 84];
const CHORD_S = 8;
const VOLUME = 0.9;

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/**
 * iOS treats Web Audio as background sound and mutes it in silent mode, however loud the
 * phone is set; saying it is playback, as a music player would, lets it through (Safari 16.4+).
 */
function audioSession(type: 'playback' | 'auto') {
	const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
	if (session) session.type = type;
}

export class Ambient {
	#context: AudioContext | undefined;
	#master: GainNode | undefined;
	#pad: AudioNode | undefined;
	#reverb: AudioNode | undefined;
	#timers = new Set<ReturnType<typeof setTimeout>>();
	#chord = 0;
	#running = false;

	/** Fades in; call from a click, since browsers only allow sound after one. */
	start() {
		if (this.#running) return;
		audioSession('playback');
		const context = (this.#context ??= this.#build());
		void context.resume();
		this.#fade(VOLUME, 3);
		this.#running = true;
		this.#playChord();
		this.#queueChime();
	}

	/** Fades out over some seconds and then falls silent. */
	stop(seconds = 1.5) {
		if (!this.#running) return;
		this.#running = false;
		for (const timer of this.#timers) clearTimeout(timer);
		this.#timers.clear();
		this.#fade(0, seconds);
		// Back to background sound once faded, so other apps' audio isn't held up
		setTimeout(() => {
			if (!this.#running) audioSession('auto');
		}, seconds * 1000);
	}

	#build(): AudioContext {
		const context = new AudioContext();
		const master = context.createGain();
		master.gain.value = 0;
		master.connect(context.destination);

		// A reverb from a burst of noise that dies away over five seconds
		const reverb = context.createConvolver();
		const length = context.sampleRate * 5;
		const impulse = context.createBuffer(2, length, context.sampleRate);
		for (let channel = 0; channel < 2; channel++) {
			const data = impulse.getChannelData(channel);
			for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
		}
		reverb.buffer = impulse;
		const wet = context.createGain();
		wet.gain.value = 0.7;
		reverb.connect(wet).connect(master);

		// The pad is soft: everything above the low notes' overtones filtered away
		const pad = context.createBiquadFilter();
		pad.type = 'lowpass';
		pad.frequency.value = 900;
		pad.connect(master);
		pad.connect(reverb);

		this.#master = master;
		this.#pad = pad;
		this.#reverb = reverb;
		return context;
	}

	#fade(to: number, seconds: number) {
		const context = this.#context;
		const gain = this.#master?.gain;
		if (!context || !gain) return;
		const now = context.currentTime;
		gain.cancelScheduledValues(now);
		gain.setValueAtTime(gain.value, now);
		gain.linearRampToValueAtTime(to, now + seconds);
	}

	/** One chord, swelling in and dying away while the next one comes. */
	#playChord() {
		if (!this.#running) return;
		const context = this.#context!;
		const now = context.currentTime;
		const notes = CHORDS[this.#chord++ % CHORDS.length];
		for (const [i, note] of notes.entries()) {
			const envelope = context.createGain();
			const level = i === 0 ? 0.05 : 0.03;
			envelope.gain.setValueAtTime(0, now);
			envelope.gain.linearRampToValueAtTime(level, now + 3);
			envelope.gain.setValueAtTime(level, now + CHORD_S - 1);
			envelope.gain.linearRampToValueAtTime(0, now + CHORD_S + 4);
			envelope.connect(this.#pad!);
			// Two slightly detuned voices per note make it breathe
			for (const [type, cents] of [
				['sine', -6],
				['triangle', 6]
			] as const) {
				const voice = context.createOscillator();
				voice.type = type;
				voice.frequency.value = hz(note);
				voice.detune.value = cents;
				voice.connect(envelope);
				voice.start(now);
				voice.stop(now + CHORD_S + 4.1);
			}
		}
		this.#later(() => this.#playChord(), CHORD_S * 1000);
	}

	/** A soft chime every few seconds, mostly heard through the reverb. */
	#queueChime() {
		const wait = 1500 + Math.random() * 3500;
		this.#later(() => {
			if (!this.#running) return;
			const context = this.#context!;
			const now = context.currentTime;
			const chime = context.createOscillator();
			chime.frequency.value = hz(CHIMES[Math.floor(Math.random() * CHIMES.length)]);
			const envelope = context.createGain();
			envelope.gain.setValueAtTime(0, now);
			envelope.gain.linearRampToValueAtTime(0.025, now + 0.02);
			envelope.gain.exponentialRampToValueAtTime(0.0001, now + 3);
			chime.connect(envelope);
			envelope.connect(this.#reverb!);
			envelope.connect(this.#master!);
			chime.start(now);
			chime.stop(now + 3.1);
			this.#queueChime();
		}, wait);
	}

	#later(run: () => void, ms: number) {
		const timer = setTimeout(() => {
			this.#timers.delete(timer);
			run();
		}, ms);
		this.#timers.add(timer);
	}
}
