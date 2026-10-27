import type { LayoutServerLoad } from './$types';

/** What every page needs, the public shared journey included: nothing about who signed in. */
export const load: LayoutServerLoad = ({ locals }) => ({
	theme: locals.theme,
	locale: locals.locale
});
