// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
import type { Locale } from '#lib/i18n.ts';

declare global {
	/** The released version (X.Y.Z), or "dev" outside a release build */
	const __APP_VERSION__: string;
	/** Short commit hash of the release, empty outside a release build */
	const __APP_REVISION__: string;

	namespace App {
		interface Locals {
			/** Email of the signed-in person, from Cloudflare Access; unset on the open /share pages */
			user: string;
			/** Light/dark choice remembered in a cookie; 'system' follows the device */
			theme: 'system' | 'light' | 'dark';
			/** UI language: picked with the switch, else from the browser (German or English) */
			locale: Locale;
		}
	}
}

export {};
