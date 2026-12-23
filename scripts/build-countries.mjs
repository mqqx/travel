// Builds the country shapes the map draws and the list the server checks codes against,
// from Natural Earth's 1:50m admin-0 countries (public domain).
//
//   npm run countries
//
// Each country is keyed by ADM0_A3: unlike the ISO codes it is set for every shape
// (France, Norway and Kosovo carry -99 in ISO_A2) and never shared by two of them.
// Both outputs are committed; rerun only to move to another Natural Earth release.
import { writeFileSync } from 'node:fs';

const RELEASE = 'v5.1.2';
const SOURCE = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${RELEASE}/geojson/ne_50m_admin_0_countries.geojson`;

const CONTINENT = {
	Africa: 'africa',
	Antarctica: 'antarctica',
	Asia: 'asia',
	Europe: 'europe',
	'North America': 'north-america',
	Oceania: 'oceania',
	'Seven seas (open ocean)': 'oceania',
	'South America': 'south-america'
};

// About 100 m at the equator: finer than the 1:50m source draws, and a third of the size
const round = (n) => Math.round(n * 1000) / 1000;
const roundCoords = (c) => (typeof c[0] === 'number' ? c.map(round) : c.map(roundCoords));

const response = await fetch(SOURCE);
if (!response.ok) throw new Error(`${SOURCE}: HTTP ${response.status}`);
const source = await response.json();

const countries = source.features
	.map(({ properties: p, geometry }) => {
		const continent = CONTINENT[p.CONTINENT];
		if (!continent) throw new Error(`${p.ADM0_A3}: unknown continent ${p.CONTINENT}`);
		return {
			id: p.ADM0_A3,
			// For the flag; the few disputed areas without a code of their own have none
			iso: /^[A-Z]{2}$/.test(p.ISO_A2_EH) ? p.ISO_A2_EH : null,
			name: { en: p.NAME_EN, de: p.NAME_DE },
			continent,
			geometry: { type: geometry.type, coordinates: roundCoords(geometry.coordinates) }
		};
	})
	.sort((a, b) => a.id.localeCompare(b.id));

const shapes = {
	type: 'FeatureCollection',
	features: countries.map(({ id, geometry }) => ({
		type: 'Feature',
		// The map promotes this to the feature id (`promoteId`), which feature state keys on
		properties: { id },
		geometry
	}))
};

writeFileSync('static/countries.geojson', JSON.stringify(shapes));
writeFileSync(
	'src/lib/countries.json',
	JSON.stringify(
		countries.map(({ id, iso, name, continent }) => ({ id, iso, name, continent })),
		null,
		'\t'
	) + '\n'
);
console.log(`${countries.length} countries from Natural Earth ${RELEASE}`);
