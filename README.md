# travel

A travel map on a globe: mark the countries you have visited, lived in or still want to see, replay your
journey, and compare your map with a friend's.

![Globe with six visited countries, the night side lit by its cities](docs/screenshots/map.webp)

## What it does

- **A globe that zooms down to street level**, with the real night side of the Earth and its city lights,
  in three looks including satellite.
- **Play the journey:** the map flies from stop to stop by plane or car, with music made in the browser,
  in ten genres and without a single audio file.
- **Fill it in from photos or a Google Maps Timeline export.** The files are read in the browser and never
  uploaded; only the stays you pick are saved, rounded to about 10 km.
- **Share a journey** by a link that expires, with or without dates.
- **Compare maps** with other people, and keep one for someone without a login, such as a child.
- English and German, light and dark.

![The journey playing, flying from Thailand to Japan](docs/screenshots/journey.webp)

The screenshots show made-up data.

## Built with

SvelteKit (Svelte 5), TypeScript, [MapLibre GL JS](https://maplibre.org), and SQLite through Node's built-in
`node:sqlite`. One container, no other services. Signing in is left to Cloudflare Access; the app checks its
token on every request.

- [How it works](docs/how-it-works.md): the map, the journey, the import and hosting in detail
- [Decisions](docs/decisions.md): why it is built the way it is
- [Roadmap](docs/roadmap.md)

## Run it

```bash
npm install
echo 'DEV_USER=tom@example.com' > .env   # who you are without Cloudflare Access
npm run dev
```

```bash
npm run lint && npm run check && npm test
npm run e2e   # browser tests against the production build; needs internet for the map tiles
```

`ops/` releases to my own server and needs a private repo, so it won't run elsewhere.

## Credits

Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, tiles by
[OpenFreeMap](https://openfreemap.org) and © [OpenMapTiles](https://openmaptiles.org), satellite picture by
[EOxCloudless](https://cloudless.eox.at) (non-commercial use only), cities by
[GeoNames](https://www.geonames.org) (CC BY 4.0), country shapes by
[Natural Earth](https://www.naturalearthdata.com).

## License

[MIT](LICENSE) for the code. The map data keeps the licenses of its sources above.
