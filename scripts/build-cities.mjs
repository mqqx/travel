// Builds the cities the journey lands in and names, from GeoNames' places with more than
// 15,000 people (CC BY 4.0, credited on the map and in the README), with the English and German
// names Natural Earth has for the better-known ones (public domain).
//
//   npm run cities
//
// The output is committed; rerun only for fresher data. Run `npm run countries` first when the
// countries change: a city belongs to one of those.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const GEONAMES = 'https://download.geonames.org/export/dump/cities15000.zip';
const NATURAL_EARTH =
	'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_populated_places.geojson';
/** A town within a much bigger city's reach is its suburb, and the city names it better */
const SUBURB_RATIO = 8;
const reachKm = (people) => Math.max(10, 3.5 * Math.sqrt(people / 100_000));
/** Where a stay of unknown place lands: the capital, unless another city is this much bigger */
const OUTGROWN = 2;

const download = async (url) => {
	const response = await fetch(url);
	if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
	return response;
};

const [zip, known] = await Promise.all([
	download(GEONAMES).then((r) => r.arrayBuffer()),
	download(NATURAL_EARTH).then((r) => r.json())
]);
const archive = join(mkdtempSync(join(tmpdir(), 'cities-')), 'cities.zip');
writeFileSync(archive, Buffer.from(zip));
const table = execFileSync('unzip', ['-p', archive, 'cities15000.txt'], {
	encoding: 'utf8',
	maxBuffer: 1 << 28
});

const countries = JSON.parse(readFileSync('src/lib/countries.json', 'utf8'));
const byIso = new Map(countries.filter((c) => c.iso).map((c) => [c.iso, c.id]));
const ids = new Set(countries.map((c) => c.id));
const named = new Map(known.features.map((f) => [f.properties.GEONAMESID, f.properties]));

const all = table
	.trim()
	.split('\n')
	.map((line) => {
		const f = line.split('\t');
		const match = named.get(Number(f[0]));
		// Natural Earth draws a few countries GeoNames counts to another, like Somaliland
		const country = ids.has(match?.ADM0_A3) ? match.ADM0_A3 : byIso.get(f[8]);
		return {
			country,
			feature: f[7],
			en: match?.NAME_EN || f[1],
			de: match?.NAME_DE || f[1],
			lat: Number(f[4]),
			lon: Number(f[5]),
			people: Number(f[14])
		};
	})
	// PPLX is a part of a city, PPLH and PPLW are places that no longer exist
	.filter((c) => c.country && !['PPLX', 'PPLH', 'PPLW'].includes(c.feature))
	.sort((a, b) => b.people - a.people);

const km = (a, b) =>
	111.2 * Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180));

const kept = new Map();
for (const city of all) {
	const cities = kept.get(city.country) ?? [];
	kept.set(city.country, cities);
	const suburb = cities.some(
		(big) => big.people >= city.people * SUBURB_RATIO && km(big, city) < reachKm(big.people)
	);
	if (!suburb) cities.push(city);
}

for (const cities of kept.values()) {
	const capital = cities.findIndex((c) => c.feature === 'PPLC');
	if (capital > 0 && cities[0].people < cities[capital].people * OUTGROWN)
		cities.unshift(...cities.splice(capital, 1));
}

const round = (n) => Math.round(n * 100) / 100;
// Per country, the main city first, then by size: [English, German if it differs or 0, latitude, longitude, people]
const lines = [...kept]
	.sort(([a], [b]) => a.localeCompare(b))
	.map(([country, cities]) => {
		const rows = cities.map((c) => [
			c.en,
			c.de === c.en ? 0 : c.de,
			round(c.lat),
			round(c.lon),
			c.people
		]);
		return `${JSON.stringify(country)}:${JSON.stringify(rows)}`;
	});
writeFileSync('src/lib/cities.json', `{\n${lines.join(',\n')}\n}\n`);
console.log(`${[...kept.values()].flat().length} cities in ${kept.size} countries`);
