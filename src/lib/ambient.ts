import { MOODS, type Mood } from './moods';

/**
 * Calm music for the journey, made in the browser with Web Audio from a mood's recipe
 * (`src/lib/moods.ts`). Nothing is downloaded, so there is no file and no licence, and it
 * never plays the same twice. A new mood crossfades over the old one.
 */

const VOLUME = 0.9;
const FADE_IN = 3;

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const between = ([low, high]: [number, number]) => low + Math.random() * (high - low);

/**
 * iOS treats Web Audio as background sound and mutes it in silent mode, however loud the
 * phone is set; saying it is playback, as a music player would, lets it through (Safari 16.4+).
 */
function audioSession(type: 'playback' | 'auto') {
	const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
	if (session) session.type = type;
}

/** A reverb from a burst of noise that dies away. */
function reverbOf(context: AudioContext, seconds: number): ConvolverNode {
	const reverb = context.createConvolver();
	const length = Math.round(context.sampleRate * seconds);
	const impulse = context.createBuffer(2, length, context.sampleRate);
	for (let channel = 0; channel < 2; channel++) {
		const data = impulse.getChannelData(channel);
		for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
	}
	reverb.buffer = impulse;
	return reverb;
}

/** One mood playing: its own sounds and reverb, faded in and out as a whole. */
class Session {
	#context: AudioContext;
	#mood: Mood;
	#bus: GainNode;
	#dry: GainNode;
	#reverb: ConvolverNode;
	#pad: BiquadFilterNode;
	#held: AudioScheduledSourceNode[] = [];
	#timers = new Set<ReturnType<typeof setTimeout>>();
	#chord = 0;
	#running = true;

	constructor(context: AudioContext, out: AudioNode, mood: Mood) {
		this.#context = context;
		this.#mood = mood;
		const now = context.currentTime;

		this.#bus = context.createGain();
		this.#bus.gain.setValueAtTime(0, now);
		this.#bus.gain.linearRampToValueAtTime(mood.gain, now + FADE_IN);
		this.#bus.connect(out);

		this.#reverb = reverbOf(context, mood.reverb.seconds);
		const wet = context.createGain();
		wet.gain.value = mood.reverb.wet;
		this.#reverb.connect(wet).connect(this.#bus);
		// Everything goes both ways: straight out and through the reverb
		this.#dry = context.createGain();
		this.#dry.connect(this.#bus);
		this.#dry.connect(this.#reverb);

		this.#pad = context.createBiquadFilter();
		this.#pad.type = 'lowpass';
		this.#pad.frequency.value = mood.pad?.cutoff ?? 900;
		this.#pad.connect(this.#dry);

		if (mood.drone) this.#startDrone(mood.drone);
		if (mood.wind) this.#startWind(mood.wind);
		this.#playChord();
		if (mood.chimes) this.#queueChime(mood.chimes);
		if (mood.pulse) this.#queuePulse(mood.pulse);
	}

	/** Fades out, then lets go of everything it made. */
	stop(seconds: number) {
		if (!this.#running) return;
		this.#running = false;
		for (const timer of this.#timers) clearTimeout(timer);
		this.#timers.clear();
		const now = this.#context.currentTime;
		const gain = this.#bus.gain;
		gain.cancelScheduledValues(now);
		gain.setValueAtTime(gain.value, now);
		gain.linearRampToValueAtTime(0, now + seconds);
		for (const source of this.#held) source.stop(now + seconds + 0.1);
		// The reverb's tail has died away by then too
		setTimeout(() => this.#bus.disconnect(), (seconds + 0.5) * 1000);
	}

	/** One chord, swelling in and dying away while the next one comes. */
	#playChord() {
		if (!this.#running) return;
		const { chords, chordSeconds, pad, arpeggio } = this.#mood;
		const notes = chords[this.#chord++ % chords.length];
		const now = this.#context.currentTime;
		if (pad) {
			for (const [i, note] of notes.entries()) {
				// The root a little louder, so the chord has a floor
				const level = i === 0 ? pad.level * 1.6 : pad.level;
				const envelope = this.#context.createGain();
				envelope.gain.setValueAtTime(0, now);
				envelope.gain.linearRampToValueAtTime(level, now + 3);
				envelope.gain.setValueAtTime(level, now + chordSeconds - 1);
				envelope.gain.linearRampToValueAtTime(0, now + chordSeconds + 4);
				envelope.connect(this.#pad);
				pad.waves.forEach((wave, v) => {
					const voice = this.#context.createOscillator();
					voice.type = wave;
					voice.frequency.value = hz(note);
					// Spread the voices evenly around the note
					voice.detune.value =
						pad.waves.length > 1 ? pad.detune * ((2 * v) / (pad.waves.length - 1) - 1) : 0;
					voice.connect(envelope);
					voice.start(now);
					voice.stop(now + chordSeconds + 4.1);
				});
			}
		}
		if (arpeggio) {
			notes.slice(1).forEach((note, i) => {
				this.#pluck(note + arpeggio.octave, arpeggio, now + 0.3 + i * arpeggio.gap);
			});
		}
		this.#later(() => this.#playChord(), chordSeconds * 1000);
	}

	/** A struck note dying away; a soft octave above makes it ring like a bell or a key. */
	#pluck(
		note: number,
		{ level, decay, wave }: { level: number; decay: number; wave: OscillatorType },
		at = this.#context.currentTime
	) {
		const envelope = this.#context.createGain();
		envelope.gain.setValueAtTime(0, at);
		envelope.gain.linearRampToValueAtTime(level, at + 0.015);
		envelope.gain.exponentialRampToValueAtTime(0.0001, at + decay);
		envelope.connect(this.#dry);
		for (const [ratio, share] of [
			[1, 1],
			[2, 0.2]
		]) {
			const voice = this.#context.createOscillator();
			voice.type = wave;
			voice.frequency.value = hz(note) * ratio;
			const mix = this.#context.createGain();
			mix.gain.value = share;
			voice.connect(mix).connect(envelope);
			voice.start(at);
			voice.stop(at + decay + 0.1);
		}
	}

	#queueChime(chimes: NonNullable<Mood['chimes']>) {
		this.#later(
			() => {
				this.#pluck(chimes.notes[Math.floor(Math.random() * chimes.notes.length)], chimes);
				this.#queueChime(chimes);
			},
			between(chimes.every) * 1000
		);
	}

	/** A low note that swells and sinks a little in pitch, like a soft drum. */
	#queuePulse(pulse: NonNullable<Mood['pulse']>) {
		this.#later(() => {
			const now = this.#context.currentTime;
			const voice = this.#context.createOscillator();
			voice.frequency.setValueAtTime(hz(pulse.note) * 1.5, now);
			voice.frequency.exponentialRampToValueAtTime(hz(pulse.note), now + 0.15);
			const envelope = this.#context.createGain();
			envelope.gain.setValueAtTime(0, now);
			envelope.gain.linearRampToValueAtTime(pulse.level, now + 0.04);
			envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
			voice.connect(envelope).connect(this.#bus);
			voice.start(now);
			voice.stop(now + 1);
			this.#queuePulse(pulse);
		}, pulse.seconds * 1000);
	}

	#startDrone(drone: NonNullable<Mood['drone']>) {
		const now = this.#context.currentTime;
		for (const [i, note] of drone.notes.entries()) {
			for (const cents of [-5, 5]) {
				const voice = this.#context.createOscillator();
				voice.type = 'triangle';
				voice.frequency.value = hz(note);
				voice.detune.value = cents;
				const level = this.#context.createGain();
				level.gain.value = drone.level / (i + 1);
				voice.connect(level).connect(this.#pad);
				voice.start(now);
				this.#held.push(voice);
			}
		}
	}

	/** Noise through a filter that opens and closes slowly: wind, or waves on a beach. */
	#startWind(wind: NonNullable<Mood['wind']>) {
		const context = this.#context;
		const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
		const data = buffer.getChannelData(0);
		for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
		const noise = context.createBufferSource();
		noise.buffer = buffer;
		noise.loop = true;

		const filter = context.createBiquadFilter();
		filter.type = 'lowpass';
		filter.frequency.value = wind.cutoff;
		const swell = context.createGain();
		swell.gain.value = wind.level / 2;
		// One slow wave moves both the loudness and the brightness
		const tide = context.createOscillator();
		tide.frequency.value = 1 / wind.seconds;
		const loudness = context.createGain();
		loudness.gain.value = wind.level / 2;
		const brightness = context.createGain();
		brightness.gain.value = wind.cutoff * 0.6;
		tide.connect(loudness).connect(swell.gain);
		tide.connect(brightness).connect(filter.frequency);

		noise.connect(filter).connect(swell).connect(this.#dry);
		noise.start();
		tide.start();
		this.#held.push(noise, tide);
	}

	#later(run: () => void, ms: number) {
		const timer = setTimeout(() => {
			this.#timers.delete(timer);
			if (this.#running) run();
		}, ms);
		this.#timers.add(timer);
	}
}

export class Ambient {
	#context: AudioContext | undefined;
	#master: GainNode | undefined;
	#session: Session | undefined;
	#mood: Mood = MOODS[0];

	get mood(): Mood {
		return this.#mood;
	}

	get playing(): boolean {
		return this.#session !== undefined;
	}

	/** Fades in, in a mood if given; call from a click, since browsers only allow sound after one. */
	start(mood?: Mood) {
		if (mood) this.#mood = mood;
		if (this.#session) return;
		audioSession('playback');
		if (!this.#context) {
			this.#context = new AudioContext();
			this.#master = this.#context.createGain();
			this.#master.gain.value = VOLUME;
			this.#master.connect(this.#context.destination);
		}
		void this.#context.resume();
		this.#session = new Session(this.#context, this.#master!, this.#mood);
	}

	/** Another mood: crossfades when playing, else is used on the next start. */
	switchTo(mood: Mood) {
		this.#mood = mood;
		if (!this.#session) return;
		this.#session.stop(FADE_IN);
		this.#session = new Session(this.#context!, this.#master!, mood);
	}

	/** Fades out over some seconds and then falls silent. */
	stop(seconds = 1.5) {
		if (!this.#session) return;
		this.#session.stop(seconds);
		this.#session = undefined;
		// Back to background sound once faded, so other apps' audio isn't held up
		setTimeout(() => {
			if (!this.#session) audioSession('auto');
		}, seconds * 1000);
	}
}
