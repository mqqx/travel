# Decision log

What was decided, when, and **why**: the reasoning that is expensive to reconstruct and easy to
re-litigate.

Two rules keep it usable:

- **Append-only, stable numbers.** A decision keeps its `D<n>` forever, so `decisions.md#d7` stays a
  valid link (each heading carries its own `<a id="d7">`). A decision that turns out wrong gets a
  _Superseded by …_ line and stays; it is not edited away, because the reasoning that led there is
  the part worth keeping. A new decision adds its row to the [index](#index), and a superseding one
  fills in the old row's last column.
- **Answers only, no open items.** Anything still unknown belongs in an issue or a conversation, not
  here.

The code is generic and so is this file: no real names, emails or places of real people.

---

## Index

|             | Decision                                                              | Superseded |
| ----------- | --------------------------------------------------------------------- | ---------- |
| [D1](#d1)   | MapLibre with OpenFreeMap tiles, no map provider with keys or billing |            |
| [D2](#d2)   | Countries are Natural Earth shapes keyed by `ADM0_A3`, not ISO codes  |            |
| [D3](#d3)   | A map belongs to the email Cloudflare Access signed in                |            |
| [D4](#d4)   | Others see a chosen name, never an email                              |            |
| [D5](#d5)   | Everyone signed in sees every named map, for now                      |            |
| [D6](#d6)   | The import reads files in the browser; no Google sign-in              |            |
| [D7](#d7)   | The import spots home and leaves its stays unticked                   |            |
| [D8](#d8)   | Places are kept to about 10 km                                        |            |
| [D9](#d9)   | The journey's music is made in the browser, not played from files     |            |
| [D10](#d10) | A journey is shared by an expiring token link; no view-once link      |            |
| [D11](#d11) | On an iPhone the journey stays inside the browser's bars              |            |
| [D12](#d12) | A strict CSP and a locked-down container on top of Access             |            |
| [D13](#d13) | The music is genres played by a sequencer, not moods                  |            |
| [D14](#d14) | The journey lands in cities; an unknown place is the main city        |            |

---

## 2026-10-25 · The map and people

### <a id="d1"></a>D1 — MapLibre with OpenFreeMap tiles, no map provider with keys or billing

MapLibre GL JS draws both the globe and the street map, and OpenFreeMap serves the vector tiles
without a key or a billing account. Rejected: a Google Maps overlay, which needs both and would tie
a private hobby app to a paid account. The satellite look uses EOxCloudless for the same reason:
free for non-commercial use with its credit.

### <a id="d2"></a>D2 — Countries are Natural Earth shapes keyed by `ADM0_A3`, not ISO codes

Natural Earth's 1:50m admin-0 shapes are public domain and detailed enough for a globe. Their ISO
codes are missing for France, Norway and Kosovo, so every country is keyed by `ADM0_A3` instead,
in the database as well as on the map.

### <a id="d3"></a>D3 — A map belongs to the email Cloudflare Access signed in

The app has no accounts of its own: Access's verified email is the key, and adding someone to the
Access policy gives them their own map on their first visit. A separate `map` table, rather than
visits keyed by email, leaves room for maps that aren't one login's, which
[people who don't sign in](how-it-works.md#people-who-dont-sign-in) later used.

### <a id="d4"></a>D4 — Others see a chosen name, never an email

Friends should see each other's travels, but nobody's email should reach anyone else. Everyone
picks a unique name on the first visit, and their map stays hidden until then; pages and endpoints
about someone else's map work by map id and carry only the name.

### <a id="d5"></a>D5 — Everyone signed in sees every named map, for now

Everyone in the Access policy is a friend or family, so per-person sharing would add settings
nobody needs yet. Who may see whose map is one rule, `canView` in `src/lib/server/people.ts`, so
sharing with chosen people only would change that function alone.

---

## 2026-10-26 · Stays and the import

### <a id="d6"></a>D6 — The import reads files in the browser; no Google sign-in

Google offers no way to fetch the data: since 2024 the Timeline lives on the phone without an API,
and the Photos API neither lists a library nor keeps the GPS position. So the import reads the
photos or Timeline export the person picks, in the browser. The files are never uploaded; only the
stays ticked on the review list are sent, which also keeps raw location history off the server.

### <a id="d7"></a>D7 — The import spots home and leaves its stays unticked

Years of photos at home would otherwise become one endless stay, or hundreds of short ones. The
country with the most days, at least two months and a third of all days, counts as home; its stays
are listed but start unticked, while its place is still kept for the journey ([D8](#d8)).

---

## 2026-10-27 · The journey

### <a id="d8"></a>D8 — Places are kept to about 10 km

A journey that lands in a country's middle draws one thick line for a home with many trips and
can't tell Munich from Hamburg, so the import keeps roughly where each stay was and where in each
country most points were. Roughly is a tenth of a degree, about 10 km, rounded again on the server:
enough for the right town, never a house, which matters once others see the map or a shared
journey ([D10](#d10)).

### <a id="d9"></a>D9 — The journey's music is made in the browser, not played from files

The music is synthesised with Web Audio from recipes (`src/lib/moods.ts`), so there is no file to
load and no licence to keep. Each mood is evened out to about −24 dB RMS by its `gain`, which has
to be measured again when a mood changes.

### <a id="d10"></a>D10 — A journey is shared by an expiring token link; no view-once link

Friends without a login should be able to watch a journey, and the owner should decide how much it
gives away and for how long: one link with dates and one without per map, each for 1, 7 or 30 days
or until stopped. The random token is the only secret, and stopping deletes it, so the link dies at
once. Without dates the server leaves every day out of what it sends, not just out of the page.
Rejected: a link that works once, because messengers open a link to build its preview and would
use the one view up.

### <a id="d11"></a>D11 — On an iPhone the journey stays inside the browser's bars

On a phone the top bar and the panel make way while the player is open, and on Android the journey
goes full screen. An iPhone allows full screen only for videos. Tried and reverted (`7347c7e`,
`826e05e`): making the page one bar's height taller and scrolling it, so the browser folds its
bars away. In Chrome on an iPhone that scrolled the player off the top while the bottom toolbar
stayed, hiding the one thing that should stay visible.

---

## 2026-10-28 · Hardening

### <a id="d12"></a>D12 — A strict CSP and a locked-down container on top of Access

Cloudflare Access does the sign-in, and the app checks its token on every request, so login,
throttling and sessions are not the app's to build. What Access can't stop is markup or a
dependency running script in the page, or code that gets into the container. So:

- **Content-Security-Policy** (`vite.config.ts`): scripts only from the app's own origin plus
  SvelteKit's start-up script by nonce, the map's worker from the origin too; network requests
  to the origin and the two tile hosts, OpenFreeMap and EOX ([D1](#d1)); no plugins, no framing,
  `base-uri` and forms to the origin. Styles keep `'unsafe-inline'`: MapLibre sets style attributes.
- **`nosniff` and `Referrer-Policy: same-origin`** from the hook. On a shared journey the path is
  the link's secret ([D10](#d10)), and the page asks the tile hosts for every tile.
- **The container** runs `read_only`, with every capability dropped and `no-new-privileges`: it
  writes only `/data`.

The Playwright suite (`npm run e2e`, run by every release) drives the production build through
all three looks, the journey with its music, the import, the people pages and a shared link, and
fails on any violation logged. A new outside host
needs its place in `connect-src`, or the map stays blank.

---

## 2026-12-23 · Cities, genres and space

### <a id="d13"></a>D13 — The music is genres played by a sequencer, not moods

The eight moods were all held chords with bells drifting over them, so they sounded alike. What
tells music apart is rhythm, instruments and tempo, so each genre now has its own drums, bass line
and tune, written as one character per step. Still made in the browser, for the reasons in
[D9](#d9); the loudness target is now about −20 dB RMS.

### <a id="d14"></a>D14 — The journey lands in cities; an unknown place is the main city

A journey reads better as "Hanoi" than as a point in Vietnam. Places are only known to about 10 km
([D8](#d8)), so a stop is named after the nearest city, with bigger ones winning over the village
next to them, and suburbs left out of the data. A stay entered by hand has no place at all: it lands
in the country's main city, which is the capital unless another city is at least twice as big. That
is a guess and shows as one city among others. Rejected: Natural Earth's cities, which need no
credit but are so few (58 in Germany) that a small town gets the name of one 60 km away.
