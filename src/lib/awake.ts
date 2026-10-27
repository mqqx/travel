/**
 * Keeps a phone's screen on while something is worth watching, through the Screen Wake Lock
 * API (Chrome, Safari 16.4+). The browser lets go of the lock when the page is hidden, so it is
 * asked for again when the page comes back. Where there is no such API, nothing happens.
 */
export class KeepAwake {
	#lock: WakeLockSentinel | undefined;
	#wanted = false;
	#onVisible = () => {
		if (document.visibilityState === 'visible' && this.#wanted) void this.#request();
	};

	on() {
		if (this.#wanted) return;
		this.#wanted = true;
		document.addEventListener('visibilitychange', this.#onVisible);
		void this.#request();
	}

	off() {
		if (!this.#wanted) return;
		this.#wanted = false;
		document.removeEventListener('visibilitychange', this.#onVisible);
		void this.#lock?.release();
		this.#lock = undefined;
	}

	async #request() {
		if (!('wakeLock' in navigator) || (this.#lock && !this.#lock.released)) return;
		try {
			const lock = await navigator.wakeLock.request('screen');
			// Turned off while the request was under way
			if (!this.#wanted) void lock.release();
			else this.#lock = lock;
		} catch {
			// Refused, e.g. on low battery: the screen simply sleeps as usual
		}
	}
}
