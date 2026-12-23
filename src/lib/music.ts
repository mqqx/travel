import { barSeconds, GENRES, hits, stepSeconds, type Genre, type Part } from './genres';
import { play } from './instruments';

/**
 * Music for the journey, made in the browser with Web Audio from a genre's recipe
 * (`src/lib/genres.ts`). Nothing is downloaded, so there is no file and no licence. A new
 * genre crossfades over the old one.
 */

const VOLUME = 0.9;
const FADE_IN = 1.2;
const CROSSFADE = 2;
/** A tab in the background runs its timers only once a second, so bars are written ahead */
const AHEAD = 1.4;
const TICK_MS = 250;

/**
 * iOS treats Web Audio as background sound and mutes it in silent mode, however loud the
 * phone is set; saying it is playback, as a music player would, lets it through (Safari 16.4+).
 */
function audioSession(type: 'playback' | 'auto') {
	const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
	if (session) session.type = type;
}

/** A reverb from a burst of noise that dies away. */
function reverbOf(context: BaseAudioContext, seconds: number): ConvolverNode {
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

/** One genre playing: its parts, echo and reverb, faded in and out as a whole. */
export class Band {
	#context: BaseAudioContext;
	#genre: Genre;
	#bus: GainNode;
	/** Each part's own way out: its place left or right, and its share of the echo */
	#parts: { part: Part; out: AudioNode }[];
	#record: AudioBufferSourceNode | undefined;
	#bar = 0;
	/** When the next bar not yet written starts */
	#next: number;

	constructor(context: BaseAudioContext, out: AudioNode, genre: Genre) {
		this.#context = context;
		this.#genre = genre;
		const now = context.currentTime;
		this.#next = now + 0.1;

		this.#bus = context.createGain();
		this.#bus.gain.setValueAtTime(0, now);
		this.#bus.gain.linearRampToValueAtTime(genre.gain, now + FADE_IN);
		this.#bus.connect(out);

		// Everything goes both ways: straight out and through the reverb
		const mix = context.createGain();
		mix.connect(this.#bus);
		const wet = context.createGain();
		wet.gain.value = genre.reverb.wet;
		mix.connect(reverbOf(context, genre.reverb.seconds)).connect(wet).connect(this.#bus);

		const echo = context.createDelay(2);
		if (genre.echo) {
			echo.delayTime.value = genre.echo.steps * stepSeconds(genre);
			const again = context.createGain();
			again.gain.value = genre.echo.feedback;
			// Each round comes back duller, like a tape
			const dull = context.createBiquadFilter();
			dull.frequency.value = 2200;
			echo.connect(dull).connect(again).connect(echo);
			dull.connect(mix);
		}

		this.#parts = genre.parts.map((part) => {
			const place = context.createStereoPanner();
			place.pan.value = part.pan ?? 0;
			place.connect(mix);
			if (part.echo) {
				const send = context.createGain();
				send.gain.value = part.echo;
				place.connect(send).connect(echo);
			}
			return { part, out: place };
		});
		if (genre.crackle) this.#startCrackle(genre.crackle, mix);
	}

	/** Writes every bar that starts before a moment. */
	playUntil(time: number) {
		const length = barSeconds(this.#genre);
		// Asleep for a while, like a phone in a pocket: go on from now instead of catching up
		if (this.#next < this.#context.currentTime) this.#next = this.#context.currentTime + 0.05;
		for (; this.#next < time; this.#next += length, this.#bar++) {
			for (const { part, out } of this.#parts) {
				for (const { at, seconds, notes, strength } of hits(this.#genre, part, this.#bar)) {
					for (const note of notes) {
						play(part.sound, {
							context: this.#context,
							out,
							note,
							at: this.#next + at,
							seconds,
							level: part.level * strength
						});
						// A drum sounds the same whatever the chord
						if (!part.plays && DRUMS.has(part.sound)) break;
					}
				}
			}
		}
	}

	/** Fades out and falls silent. */
	stop(seconds: number) {
		const now = this.#context.currentTime;
		const gain = this.#bus.gain;
		gain.cancelScheduledValues(now);
		gain.setValueAtTime(gain.value, now);
		gain.linearRampToValueAtTime(0, now + seconds);
		this.#record?.stop(now + seconds + 0.1);
		setTimeout(() => this.#bus.disconnect(), (seconds + 0.5) * 1000);
	}

	#startCrackle(level: number, out: AudioNode) {
		const context = this.#context;
		const buffer = context.createBuffer(1, context.sampleRate * 7, context.sampleRate);
		const data = buffer.getChannelData(0);
		for (let i = 0; i < data.length; i++) {
			const pop = Math.random() < 6 / context.sampleRate ? Math.random() * 2 - 1 : 0;
			data[i] = (Math.random() * 2 - 1) * 0.04 + pop;
		}
		this.#record = context.createBufferSource();
		this.#record.buffer = buffer;
		this.#record.loop = true;
		const gain = context.createGain();
		gain.gain.value = level;
		this.#record.connect(gain).connect(out);
		this.#record.start();
	}
}

const DRUMS = new Set<Part['sound']>([
	'kick',
	'snare',
	'gatedSnare',
	'clap',
	'rim',
	'hat',
	'openHat',
	'shaker',
	'ride',
	'chipDrum'
]);

export class Music {
	#context: AudioContext | undefined;
	#master: AudioNode | undefined;
	#band: Band | undefined;
	#timer: ReturnType<typeof setInterval> | undefined;
	#genre: Genre = GENRES[0];

	get genre(): Genre {
		return this.#genre;
	}

	/** Fades in, in a genre if given; call from a click, since browsers only allow sound after one. */
	start(genre?: Genre) {
		if (genre) this.#genre = genre;
		if (this.#band) return;
		audioSession('playback');
		if (!this.#context) {
			this.#context = new AudioContext();
			const volume = this.#context.createGain();
			volume.gain.value = VOLUME;
			// Catches the moments every instrument plays at once
			volume.connect(this.#context.createDynamicsCompressor()).connect(this.#context.destination);
			this.#master = volume;
		}
		void this.#context.resume();
		this.#strikeUp();
	}

	/** Another genre: crossfades when playing, else is used on the next start. */
	switchTo(genre: Genre) {
		this.#genre = genre;
		if (!this.#band) return;
		this.#band.stop(CROSSFADE);
		this.#strikeUp();
	}

	/** Fades out over some seconds and then falls silent. */
	stop(seconds = 1.5) {
		if (!this.#band) return;
		clearInterval(this.#timer);
		this.#band.stop(seconds);
		this.#band = undefined;
		// Back to background sound once faded, so other apps' audio isn't held up
		setTimeout(() => {
			if (!this.#band) audioSession('auto');
		}, seconds * 1000);
	}

	#strikeUp() {
		clearInterval(this.#timer);
		const context = this.#context!;
		const band = new Band(context, this.#master!, this.#genre);
		const write = () => band.playUntil(context.currentTime + AHEAD);
		write();
		this.#band = band;
		this.#timer = setInterval(write, TICK_MS);
	}
}
