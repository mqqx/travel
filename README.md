# travel

A private travel map: tap the countries you have been to (visited, lived, or a wish) on a
globe that zooms down to a street map. Every signed-in person gets their own map, can open
the others' maps read-only and compare them with their own. Live at `travel.hmmr.dev`.

English and German: German when the browser's first language is German, English otherwise;
the switch in the top bar overrides it and is remembered in a cookie (`pickLocale`,
`src/lib/i18n.ts`). Country names come in both languages, a search finds either, and the map's
place names follow the language. SvelteKit 3 (Svelte 5) on Node 24, SQLite through the built-in
`node:sqlite`, one container; the same setup as [rent](https://github.com/mqqx/rent).

Why something is built the way it is, is in [docs/decisions.md](docs/decisions.md);
what is open is in [docs/roadmap.md](docs/roadmap.md).

## The map

- **MapLibre GL JS** draws the map: a globe when zoomed out, a flat street map close in, and the
  button under the zoom switches between globe and flat map. The vector tiles come from
  [OpenFreeMap](https://openfreemap.org) (`positron` light, `dark` dark), with OpenStreetMap's
  place names in the page's language where they exist; no key and no billing ([D1](docs/decisions.md#d1)).
- **Three looks**, picked with the name and switched with the layers button on the map
  (saved per person, `PUT /api/style`): _Plain_ (`positron`, or `dark` in dark mode), _Colorful_
  (`liberty`), and _Satellite_: the [EOxCloudless](https://cloudless.eox.at) 2024 photo of the
  Earth, free for non-commercial use with its credit, under the borders and place names of
  `liberty`. The previews are `static/styles/*.jpg`, screenshots of the app with dummy data.
  The credits start folded behind the ⓘ.
- **Space** around the globe (`src/lib/space.ts`): stars that turn with it, the atmosphere's halo and
  the shading of a ball are plain elements around MapLibre's canvas, sized to the globe on every
  move (`silhouette`). The night side is where it is night right now, with its cities lit; marked
  countries keep their full colour there. All of it fades out on the way to the street map.
- **Countries** are Natural Earth's 1:50m admin-0 shapes (public domain, 242 of them), keyed by
  `ADM0_A3` ([D2](docs/decisions.md#d2)).
  `npm run countries` builds `static/countries.geojson` (the shapes the map colours) and
  `src/lib/countries.json` (English and German names and continents; the server checks codes against it).
  Both are committed; rerun it only to move to another Natural Earth release.
- A country's status is saved with `PUT /api/visits/<code>` and `{ "status": "visited" | "lived" | "wish" | null }`.
  The page shows the change at once and takes it back if saving fails.

- **Cities** (`src/lib/cities.json`, `npm run cities`) are GeoNames' places with more than 15,000
  people (CC BY 4.0, credited on the map), without the suburbs of much bigger ones; German names
  come from Natural Earth. They name the journey's stops and light the night side ([D14](docs/decisions.md#d14)).

The MapLibre worker URL is set explicitly (`setWorkerUrl`): MapLibre looks for its worker next to
its own module, and Vite moves that module both in `vite dev` and in the build.

## People and comparison

Others only ever see a name: on the first visit everyone picks one (`/name`, unique ignoring
case, changeable from the top bar), and the map stays hidden from others until then. The
pages and endpoints that show someone else's map work by map id and carry the name only;
emails stay in the database as the sign-in key ([D4](docs/decisions.md#d4)).

For now everyone who can sign in sees every named person's map. Who may see whose map is one
rule, `canView` in `src/lib/server/people.ts`; sharing with chosen friends only would change it
alone ([D5](docs/decisions.md#d5)). `/maps/<id>` shows such a map read-only, and its comparison
(`compare` in `src/lib/countries.ts`) treats visited and lived as "been": both been, only you,
only them, a shared wish, and your wishes they have been to.

## People who don't sign in

A person can keep the map of someone who never signs in themselves, like a child: the menu
behind the name in the top bar adds one (`/people/new`) and switches between your map and
theirs. Their `person` row is keyed `managed:<uuid>` instead of an email, and `manager` lists
the logins that may edit it; each of them can rename the person and pick who else may edit
(`/people/<map id>`, chosen by name, never by email). For everyone else it is an ordinary named
map; its managers open it for editing, and `?compare` shows them the comparison instead.
`editableMap` in `src/lib/server/people.ts` is the rule for who may change a map, and
`PUT /api/visits/<country>` takes the map id it changes. Once such a person signs in, moving
the map to their login means dropping its `manager` rows and setting their email as the key in
`person` and as the `map` owner.

## Dates and the import

A country can have stays: the days someone was there (`stay`, both days included), added on
the country card or by the import. Adding one marks the country visited unless it is already
visited or lived; one still ahead marks nothing. Deleting a stay keeps the mark.

A country marked lived can say when: from a day, until a day or still (`visit.lived_from` and
`lived_until`, `PUT /api/visits/<code>/lived`). They go when the country stops being lived. The
panel lists lived countries in that order, with their dates.

## The journey

_Play the journey_ flies through the stays and homes in order (`stops` in `src/lib/journey.ts`):
a stay inside a home's dates is a trip from there, so the journey goes back home after it,
unless the next trip starts the day after. Nothing still ahead is played. Each hop is a car
when the two countries share a border and lie at most 1,500 km apart, or within a country up to
500 km, a plane otherwise,
along the great circle bowed out to its right (`legs`): there and back take different lines,
and a hop taken again bows out further. Neighbours are the countries whose shapes share
corners (`neighbours` in `src/lib/geo.ts`), worked out in the browser on the first play. A
hop lands in a city, named with its country's flag (`inCities`): the one the stay was in if an import
knew the place, else the one in the country the person was most, else the country's main city
([D14](docs/decisions.md#d14)). Two stays in a row in one country are two stops when both places
are known and apart. While it plays, only the
countries reached so far are coloured. The play bar under the caption skips anywhere, with
a notch per stop (up to 80) and the arrow keys going from stop to stop. Dragging the map pauses it; with reduced motion the
vehicle jumps from stop to stop. Music plays along (`src/lib/music.ts`): made in the browser
with Web Audio, with no file to load or license ([D9](docs/decisions.md#d9)). It comes in ten
genres (`src/lib/genres.ts`, [D13](docs/decisions.md#d13)), each a recipe of chords, a tempo and
parts written step by step for the instruments in `src/lib/instruments.ts`; every play picks one at
random, and the name under the bar switches to another with a crossfade. Each genre's `gain` evens
them out at about −20 dB RMS once every part has come in: measure again after changing one. It starts on the click that plays the journey, since browsers allow sound only
then, pauses with it, and the speaker button turns it off for good on that device. On a phone, the top bar and the panel make way while the player is open, and the journey goes full
screen where the browser lets a page do that (Android; an iPhone only allows it for videos,
[D11](docs/decisions.md#d11)). While it plays, the screen stays on (`KeepAwake`, Screen Wake
Lock API); paused, finished or closed, it may sleep again.

**Sharing the journey.** Under the play button, _Share the journey_ makes a link anyone can
open without signing in (`/share/<token>`, `src/lib/server/shares.ts`): one with the dates
and one without per map, each working for 1, 7 or 30 days or until stopped
(`share.expires_at`, UTC). The token (24 random bytes) is the only secret; _Stop sharing_
deletes it, and sharing again makes a new link. The page shows only the journey: its stops
(with places, to about 10 km) and the countries on it, lived or visited, never wishes, other
marks or trips still ahead; shared without dates, the server leaves every day out of what it
sends. It is answered `no-store` and `noindex`. There is no view-once link ([D10](docs/decisions.md#d10)).

`/import` (`?map=<id>` for a managed map) fills a map from photos or a Google Maps Timeline
export, all **in the browser**: the files are never uploaded, only the stays picked on the
review list go to `POST /api/stays`. There is no Google sign-in ([D6](docs/decisions.md#d6)). The
pieces, in `src/lib/import/`:

- `photos.ts` reads the GPS position and time taken from each photo's EXIF (only the start of
  each file), `timeline.ts` the Timeline formats Google has used (Android's and iOS's on-device
  export, Takeout's `Records.json` and Semantic Location History); both yield `GeoPoint`s
- `locate.ts` finds a point's country in the same shapes the map draws, taking the nearest
  country within ~20 km of a coast, since a beach often lies just outside a 1:50m shape
- `propose.ts` turns each country's days into stays, bridging gaps (3 empty days for photos,
  1 for a timeline), flags stays already on the map and spots home (most days, at least two
  months and a third of all), whose stays start unticked ([D7](docs/decisions.md#d7))
- each stay keeps roughly where it was (`stay.lat`/`lon`), and each country where most points
  were (`visit.lat`/`lon`, sent for the ticked countries and home): the square of a tenth of a
  degree (about 10 km) most points fell in, rounded again on the server, so a map shows the
  town, never the house ([D8](docs/decisions.md#d8)). Stays imported before this have none;
  importing again fills in the countries' places

## Data

`data/travel.db`. A `map` belongs to the email Cloudflare Access signed in (one per person for
now, created on the first visit, [D3](docs/decisions.md#d3)); `visit` holds a status per map and
country; `person` holds the name others see; `manager` who keeps a person without a login;
`stay` the dates. Migrations are the `MIGRATIONS` list in `src/lib/server/db.ts`, tracked by
`PRAGMA user_version`.

## Access

[Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/applications/configure-apps/self-hosted-apps/)
in front of `travel.hmmr.dev`, one-time PIN by email, a policy listing the addresses allowed
in. Adding someone to the policy gives them their own map, and lets them see everyone else's
once they picked a name. The app verifies Access's JWT on
every request (`CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`) and refuses everything when they
aren't set. `/healthz` and the shared journey (route `/share/[token]`, checked in
`hooks.server.ts`) are the only open paths; the static files (the app's code, the country
shapes) hold nothing personal. The signed-in pages live in the `(app)` route group, whose
layout reads who signed in; the shared journey sits outside it and never does.

Every page carries a strict Content-Security-Policy (`csp` in `vite.config.ts`, [D12](docs/decisions.md#d12)):
scripts only from the app, network requests only to it and the two tile hosts. A new outside
host, like another map look, has to be added to `connect-src` there, or the map stays blank.

For a shared link to open without signing in, a second Access application with a **Bypass**
policy (include: Everyone) covers `travel.hmmr.dev/share`, `travel.hmmr.dev/_app` and
`travel.hmmr.dev/countries.geojson`; a more specific path wins over the main application. A
bypass on any other path opens nothing more: the app still asks for the JWT there.

## Development

```bash
npm install
cp .env.example .env    # set DEV_USER; leave the CF_ACCESS_* lines out locally
npm run dev
npm test                # unit tests (vitest)
npm run e2e             # browser tests against the production build (Playwright, needs internet)
npm run check           # types
npm run lint
```

`npm run e2e` builds the app and runs it as on the host: behind a stand-in for Cloudflare
Access (a throwaway signing key, `e2e/serve.ts`) and a proxy setting `x-forwarded-proto`. Any
test whose page logs a CSP violation fails, so a new outside host or an inline script shows up
before a release does; `ops/release.sh` runs them.

Test data is synthetic. Never commit real names or emails; `data/` and `*.db` are ignored.

## Deployment

Host conventions (Traefik, Cloudflare Origin CA, memory limits) are in
[`../infra`](../infra/README.md).

### Release and deploy

From this machine, no CI involved:

```bash
ops/release.sh 0.1.0             # checks, image, tag, deploy to /opt/travel
ops/release.sh 0.0.9 --redeploy  # roll back: deploy an existing release again, no build
ops/release.sh 0.1.0 --dry-run   # checks and image build only, nothing pushed
```

It runs lint, type check and tests, builds and pushes the amd64 image to
`ghcr.io/mqqx/travel`, tags `v0.1.0` (no commit pins the version), copies `compose.yml` with the version written in
and `travel.env` to `/opt/travel` on the VPS, pulls and restarts the container and waits
until it is healthy. `travel.env` is the real configuration: copy `.env.example`, fill
it in and keep it local (gitignored).

### First setup

1. Cloudflare DNS: proxied record `travel.hmmr.dev`, same target as `rent.hmmr.dev`. The
   `*.hmmr.dev` origin certificate already covers it.
2. Cloudflare Zero Trust → Access → Applications → _Add_ → Self-hosted: domain
   `travel.hmmr.dev`, login method one-time PIN, a policy _Allow_ with the emails that may
   sign in. Its _Overview_ shows the AUD tag, which goes into `travel.env` together with
   the team domain (the same as in rent's `rent.env`).
3. `ops/release.sh 0.1.0` creates `/opt/travel` and the data directory (owned by uid 1000,
   the container's `node` user) on its first run.

### Backups

The database is `data/travel.db` (WAL mode). Hetzner's automatic backups cover the volume,
and every night at 03:45 infra's `app-offsite.sh` snapshots it, uploads it encrypted to the
Storage Box and checks the copy (90 days kept); restore steps are in
[`../infra/README.md#backups`](../infra/README.md#backups).
