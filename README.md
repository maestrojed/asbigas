# NYCOverlay

Drag Manhattan — or any of the five boroughs — onto any town in the United States and see
what it actually covers, at true ground scale, with live population underneath.

> Manhattan is 1.2× the size of Asheboro, NC, but holds 59× the people.
> Same patch of ground — Asheboro stacked 59 deep.

## Why the maths matters

Web Mercator inflates everything by `1/cos(latitude)`. Copying Manhattan's pixels to
Asheboro's latitude would draw it ~7% too large; drop it on Stockholm and it's off by more
than 50%. `lib/reproject.ts` instead stores every vertex as a great-circle distance and
bearing from the shape's anchor, then re-plants those ground offsets at the destination.
The footprint covers the same real earth wherever it lands — and still *renders* larger
near the poles, because that is what Mercator genuinely does to real area.

`lib/reproject.test.ts` pins this down: dropping Manhattan back on Manhattan must
reproduce it to within a centimetre, and its area must hold to within 0.05% from the
equator to Utqiaġvik.

## Running it

```bash
npm install
npm run build:data   # one-off: downloads and processes the public datasets
npm run dev          # http://localhost:3000
npm test
```

No API keys and no accounts. The basemap defaults to CARTO's keyless vector styles;
override with `NEXT_PUBLIC_BASEMAP_STYLE` to point at any MapLibre style URL.

### The MapLibre worker

`predev` and `prebuild` copy MapLibre's worker bundle into `public/maplibre/`, and
`MapCanvas.tsx` points `setWorkerUrl()` at it. This is not optional.

MapLibre derives its worker URL from `import.meta.url`. Turbopack rewrites that to a path
under `/_next/static/chunks/`, where the worker file does not exist, so Next serves the
HTML app shell instead. The module worker dies on a MIME-type error, and MapLibre's own
`catch` only covers "module workers unsupported" — so it fails silently and permanently.

The symptom is a map that looks alive — background colour, zoom controls, attribution —
but never loads a single tile and never draws the overlay either, since GeoJSON sources
are parsed in that same worker. No console error from MapLibre, no failed request to
notice. Worth recognising on sight.

## Data

Everything is preprocessed into static files and computed in the browser. There is no
backend, no database, and no runtime API call.

| File | Built from | Size |
|---|---|---|
| `boroughs.geojson` | NYC DCP borough boundaries (shoreline-clipped) + Census county estimates | 213 KB |
| `us-places.json` | Census 2024 Gazetteer + sub-county population estimates | 1.7 MB |
| `us-blockgroups.bin` | Census 2020 centers of population by block group | 2.8 MB |

`us-places.json` deliberately replaces a geocoding API: search runs entirely client-side,
so it is instant, private, rate-limit-free and costs nothing at any traffic level — and the
same records supply the land area and population the comparison needs.

`us-blockgroups.bin` holds ~241,000 *population-weighted* centroids. The weighting is why a
plain point-in-polygon test is the right estimator rather than a crude one: the point sits
where the people are, not in the geometric middle of an empty county. Summed over
Manhattan's own outline it returns 1,694,159 against a 2020 census count of 1,694,251.

Footprint population is always an estimate and is always shown with a `≈`. Figures for a
searched town are exact — they come from its real municipal boundary.

## Layout

```
lib/reproject.ts     the geodesic re-anchoring — the correctness backbone
lib/population.ts    kdbush index + point-in-polygon over block-group centres
lib/gazetteer.ts     client-side place search
lib/format.ts        the headline sentence
components/          MapCanvas (MapLibre + drag), search, picker, stats
scripts/build-*.mjs  the data pipeline; caches downloads in .cache/
```
