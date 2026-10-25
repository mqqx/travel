/** How the map underneath the countries looks; each person picks one, Colorful by default. */
export const MAP_STYLES = ['plain', 'colorful', 'satellite'] as const;
export type MapStyle = (typeof MAP_STYLES)[number];

export const isMapStyle = (value: unknown): value is MapStyle =>
	(MAP_STYLES as readonly unknown[]).includes(value);
