/**
 * The instruments of the journey's music, each made from oscillators and noise as it plays, so
 * there is no sample to load or license. An instrument plays one note at a time into `out`,
 * from `at` for `seconds`, at a peak of about `level`.
 */

interface Note {
	context: BaseAudioContext;
	out: AudioNode;
	/** MIDI number; drums don't look at it */
	note: number;
	at: number;
	seconds: number;
	level: number;
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** A gain that rises to the level and dies away, whether or not the note is held. */
function struck({ context, out, at, level }: Note, decay: number, attack = 0.003): GainNode {
	const gain = context.createGain();
	gain.gain.setValueAtTime(0, at);
	gain.gain.linearRampToValueAtTime(level, at + attack);
	gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
	gain.connect(out);
	return gain;
}

/** A gain that stays up as long as the note is held. */
function held({ context, out, at, seconds, level }: Note, attack: number, release: number) {
	const gain = context.createGain();
	const up = Math.min(attack, seconds);
	gain.gain.setValueAtTime(0, at);
	gain.gain.linearRampToValueAtTime(level, at + up);
	gain.gain.setValueAtTime(level, at + seconds);
	gain.gain.linearRampToValueAtTime(0, at + seconds + release);
	gain.connect(out);
	return { gain, until: at + seconds + release };
}

function wave(
	context: BaseAudioContext,
	type: OscillatorType,
	frequency: number,
	from: number,
	until: number,
	to: AudioNode,
	detune = 0
): OscillatorNode {
	const oscillator = context.createOscillator();
	oscillator.type = type;
	oscillator.frequency.value = frequency;
	oscillator.detune.value = detune;
	oscillator.connect(to);
	oscillator.start(from);
	oscillator.stop(until + 0.05);
	return oscillator;
}

function filter(
	context: BaseAudioContext,
	type: BiquadFilterType,
	frequency: number,
	to: AudioNode,
	q = 0.7
): BiquadFilterNode {
	const node = context.createBiquadFilter();
	node.type = type;
	node.frequency.value = frequency;
	node.Q.value = q;
	node.connect(to);
	return node;
}

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();

function noiseOf(context: BaseAudioContext): AudioBuffer {
	let buffer = noises.get(context);
	if (!buffer) {
		buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
		const data = buffer.getChannelData(0);
		for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
		noises.set(context, buffer);
	}
	return buffer;
}

function hiss(context: BaseAudioContext, from: number, seconds: number, to: AudioNode) {
	const source = context.createBufferSource();
	source.buffer = noiseOf(context);
	source.connect(to);
	source.start(from, Math.random(), seconds);
}

const strings = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();

/**
 * A plucked string (Karplus-Strong): a burst of noise going round a loop as long as the note's
 * wave, losing its edge on every round. Worked out once per note.
 */
function pluckedString(context: BaseAudioContext, note: number, ring: number, soft: number) {
	const cache = strings.get(context) ?? new Map<string, AudioBuffer>();
	strings.set(context, cache);
	const key = `${note}/${ring}/${soft}`;
	let buffer = cache.get(key);
	if (!buffer) {
		const rate = context.sampleRate;
		const period = rate / hz(note);
		// The averaging below adds half a sample to the loop; the rest is made up in the playback rate
		const size = Math.round(period - 0.5);
		const loop = new Float32Array(size);
		let previous = 0;
		for (let i = 0; i < size; i++)
			loop[i] = previous += (1 - soft) * (Math.random() * 2 - 1 - previous);
		buffer = context.createBuffer(1, Math.round(rate * ring), rate);
		const data = buffer.getChannelData(0);
		const keep = 0.001 ** (1 / (ring * hz(note)));
		let peak = 0;
		for (let i = 0; i < data.length; i++) {
			const at = i % size;
			data[i] = loop[at];
			peak = Math.max(peak, Math.abs(data[i]));
			loop[at] = keep * 0.5 * (loop[at] + loop[(at + 1) % size]);
		}
		for (let i = 0; i < data.length; i++) data[i] /= peak;
		cache.set(key, buffer);
	}
	return buffer;
}

function playString(n: Note, ring: number, soft: number, body: number) {
	const { context, note, at, seconds } = n;
	const length = Math.min(ring, Math.max(seconds, 0.25) + 0.3);
	const { gain } = held({ ...n, seconds: length - 0.15 }, 0.002, 0.15);
	const source = context.createBufferSource();
	source.buffer = pluckedString(context, note, ring, soft);
	source.playbackRate.value =
		(hz(note) * (Math.round(context.sampleRate / hz(note) - 0.5) + 0.5)) / context.sampleRate;
	source.connect(filter(context, 'lowpass', body, gain));
	source.start(at, 0, length);
}

/** A struck bar or bell: overtones that die away faster the higher they are. */
function overtones(n: Note, partials: [ratio: number, share: number, decay: number][]) {
	for (const [ratio, share, decay] of partials) {
		const gain = struck({ ...n, level: n.level * share }, decay);
		wave(n.context, 'sine', hz(n.note) * ratio, n.at, n.at + decay, gain);
	}
}

/** One wave shaking another's pitch, the way an electric piano's tine does. */
function electric(n: Note, ratio: number, depth: number, decay: number) {
	const { context, note, at } = n;
	const gain = struck(n, decay);
	const carrier = wave(context, 'sine', hz(note), at, at + decay, gain);
	const shake = context.createGain();
	shake.gain.setValueAtTime(hz(note) * depth, at);
	shake.gain.exponentialRampToValueAtTime(hz(note) * 0.02, at + decay * 0.4);
	shake.connect(carrier.frequency);
	wave(context, 'sine', hz(note) * ratio, at, at + decay, shake);
}

/** Detuned saws behind a filter: the start of every synthesiser, and of bowed strings. */
function saws(
	n: Note,
	detunes: number[],
	cutoff: number,
	attack: number,
	release: number,
	q = 0.7
) {
	const { gain, until } = held(
		{ ...n, level: n.level / Math.sqrt(detunes.length) },
		attack,
		release
	);
	const tone = filter(n.context, 'lowpass', cutoff, gain, q);
	for (const cents of detunes) wave(n.context, 'sawtooth', hz(n.note), n.at, until, tone, cents);
	return tone;
}

/** Breath or a bow: a pitch that starts trembling once the note is held. */
function vibrato(n: Note, oscillator: OscillatorNode, until: number, cents: number) {
	const depth = n.context.createGain();
	depth.gain.setValueAtTime(0, n.at);
	depth.gain.linearRampToValueAtTime(cents, n.at + 0.5);
	depth.connect(oscillator.detune);
	wave(n.context, 'sine', 5.2, n.at, until, depth);
}

function drum(n: Note, from: number, to: number, fall: number, decay: number) {
	const gain = struck(n, decay, 0.002);
	const skin = wave(n.context, 'sine', from, n.at, n.at + decay, gain);
	skin.frequency.setValueAtTime(from, n.at);
	skin.frequency.exponentialRampToValueAtTime(to, n.at + fall);
}

function noiseHit(n: Note, type: BiquadFilterType, frequency: number, decay: number, q = 0.7) {
	hiss(
		n.context,
		n.at,
		decay + 0.05,
		filter(n.context, type, frequency, struck(n, decay, 0.001), q)
	);
}

const INSTRUMENTS = {
	pad(n) {
		const slow = { ...n, level: n.level * 0.8 };
		const { gain, until } = held(slow, 3, 3.5);
		const tone = filter(n.context, 'lowpass', 900, gain);
		wave(n.context, 'sine', hz(n.note), n.at, until, tone, -6);
		wave(n.context, 'triangle', hz(n.note), n.at, until, tone, 6);
	},
	strings: (n) => void saws(n, [-11, 0, 9], 1500, 0.6, 0.9),
	spiccato(n) {
		const short = { ...n, seconds: 0.07 };
		saws(short, [-8, 7], 2600, 0.015, 0.16);
	},
	horn(n) {
		const { gain, until } = held(n, 0.09, 0.25);
		const tone = filter(n.context, 'lowpass', 500, gain);
		tone.frequency.setValueAtTime(400, n.at);
		tone.frequency.linearRampToValueAtTime(1300, n.at + 0.18);
		for (const cents of [-5, 5])
			vibrato(n, wave(n.context, 'sawtooth', hz(n.note), n.at, until, tone, cents), until, 8);
	},
	keys: (n) => electric(n, 1, 1.1, Math.max(1.2, n.seconds + 0.8)),
	piano: (n) =>
		overtones(n, [
			[1, 0.8, 1.4],
			[2.001, 0.35, 0.9],
			[3.003, 0.16, 0.6],
			[4.01, 0.1, 0.35],
			[6.03, 0.05, 0.15]
		]),
	bell: (n) =>
		overtones(n, [
			[1, 1, 3],
			[2.76, 0.25, 1.4],
			[5.4, 0.08, 0.6]
		]),
	marimba: (n) =>
		overtones(n, [
			[1, 1, 0.45],
			[3.93, 0.25, 0.12],
			[9.2, 0.06, 0.04]
		]),
	organ(n) {
		const { gain, until } = held({ ...n, seconds: n.seconds * 0.7 }, 0.005, 0.04);
		for (const [ratio, share] of [
			[1, 0.7],
			[2, 0.5],
			[3, 0.25]
		]) {
			const stop = n.context.createGain();
			stop.gain.value = share;
			stop.connect(gain);
			wave(n.context, 'sine', hz(n.note) * ratio, n.at, until, stop);
		}
	},
	flute(n) {
		const { gain, until } = held(n, 0.07, 0.12);
		vibrato(n, wave(n.context, 'triangle', hz(n.note), n.at, until, gain), until, 14);
		const breath = held({ ...n, level: n.level * 0.25 }, 0.03, 0.08);
		hiss(
			n.context,
			n.at,
			Math.min(n.seconds, 1.9),
			filter(n.context, 'bandpass', hz(n.note) * 2, breath.gain, 3)
		);
	},
	melodica(n) {
		const { gain, until } = held(n, 0.04, 0.08);
		const tone = filter(n.context, 'lowpass', 2200, gain);
		for (const cents of [-6, 6])
			vibrato(n, wave(n.context, 'square', hz(n.note), n.at, until, tone, cents), until, 10);
	},
	lead(n) {
		const tone = saws(n, [-9, 9], 3200, 0.02, 0.25, 2);
		tone.frequency.setValueAtTime(3200, n.at);
		tone.frequency.exponentialRampToValueAtTime(1500, n.at + 0.6);
	},
	pluck(n) {
		const tone = filter(n.context, 'lowpass', 3500, struck(n, 0.3), 3);
		tone.frequency.setValueAtTime(3500, n.at);
		tone.frequency.exponentialRampToValueAtTime(500, n.at + 0.2);
		wave(n.context, 'sawtooth', hz(n.note), n.at, n.at + 0.3, tone);
	},
	square(n) {
		const { gain, until } = held({ ...n, seconds: n.seconds * 0.85 }, 0.002, 0.01);
		wave(n.context, 'square', hz(n.note), n.at, until, gain);
	},
	guitar: (n) => playString(n, 2.2, 0.6, 3000),
	uprightBass: (n) => playString(n, 1.6, 0.85, 900),
	bass(n) {
		const { gain, until } = held(n, 0.01, 0.08);
		const tone = filter(n.context, 'lowpass', 500, gain);
		wave(n.context, 'triangle', hz(n.note), n.at, until, tone);
	},
	sub(n) {
		const { gain, until } = held(n, 0.02, 0.08);
		wave(n.context, 'sine', hz(n.note), n.at, until, gain);
		// A little of the octave, or a phone's speaker plays nothing at all
		const octave = n.context.createGain();
		octave.gain.value = 0.25;
		octave.connect(gain);
		wave(n.context, 'triangle', hz(n.note) * 2, n.at, until, octave);
	},
	sawBass(n) {
		const tone = saws({ ...n, seconds: n.seconds * 0.8 }, [-7, 7], 1400, 0.004, 0.05, 3);
		tone.frequency.setValueAtTime(1400, n.at);
		tone.frequency.exponentialRampToValueAtTime(260, n.at + 0.18);
	},
	reese: (n) => void saws(n, [-22, 0, 22], 420, 0.03, 0.15, 1.5),
	triangleBass(n) {
		const { gain, until } = held({ ...n, seconds: n.seconds * 0.9 }, 0.002, 0.01);
		wave(n.context, 'triangle', hz(n.note), n.at, until, gain);
	},
	kick(n) {
		drum(n, 150, 48, 0.09, 0.32);
		noiseHit({ ...n, level: n.level * 0.12 }, 'lowpass', 3000, 0.015);
	},
	snare(n) {
		noiseHit(n, 'highpass', 1400, 0.16);
		drum({ ...n, level: n.level * 0.6 }, 230, 170, 0.05, 0.1);
	},
	gatedSnare(n) {
		const { gain } = held({ ...n, seconds: 0.2 }, 0.001, 0.03);
		hiss(n.context, n.at, 0.25, filter(n.context, 'bandpass', 1900, gain, 0.4));
		drum({ ...n, level: n.level * 0.8 }, 240, 160, 0.08, 0.2);
	},
	clap(n) {
		for (const late of [0, 0.011, 0.023])
			noiseHit({ ...n, at: n.at + late }, 'bandpass', 1500, late === 0.023 ? 0.16 : 0.012, 1.2);
	},
	rim(n) {
		overtones({ ...n, note: 88 }, [
			[1, 0.8, 0.04],
			[1.52, 0.5, 0.03]
		]);
	},
	hat: (n) => noiseHit(n, 'highpass', 7500, 0.045),
	openHat: (n) => noiseHit(n, 'highpass', 7000, 0.2),
	shaker(n) {
		const gain = struck(n, 0.05, 0.025);
		hiss(n.context, n.at, 0.1, filter(n.context, 'bandpass', 6500, gain, 1));
	},
	ride(n) {
		noiseHit({ ...n, level: n.level * 0.6 }, 'highpass', 8000, 0.5);
		overtones({ ...n, note: 105, level: n.level * 0.25 }, [
			[1, 0.6, 0.5],
			[1.48, 0.5, 0.4]
		]);
	},
	chipDrum: (n) => noiseHit(n, 'highpass', 2500, 0.07),
	timpani(n) {
		drum(n, hz(n.note) * 1.15, hz(n.note), 0.06, 1.1);
		noiseHit({ ...n, level: n.level * 0.2 }, 'lowpass', 500, 0.08);
	}
} satisfies Record<string, (n: Note) => void>;

export type Sound = keyof typeof INSTRUMENTS;

export const play = (sound: Sound, note: Note): void => INSTRUMENTS[sound](note);
