// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		interface Locals {
			/** Email of the signed-in person, from Cloudflare Access */
			user: string;
			/** Light/dark choice remembered in a cookie; 'system' follows the device */
			theme: 'system' | 'light' | 'dark';
		}
	}
}

export {};
