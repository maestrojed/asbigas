# NYCOverlay — drag Manhattan onto your hometown

## Context

I live in Manhattan and grew up in Asheboro, NC. I've always wanted to see the two at
true scale against each other. Generic "compare city sizes" tools exist, but every one of
them either makes you draw the polygon yourself or only compares *area* — none combine
curated real NYC boundaries with live demographics that recompute as you drag.

The gap is the whole product, and the Asheboro numbers show why:

| | Land area | Population | Density |
|---|---|---|---|
| Manhattan | 22.7 sq mi | ~1.65M | ~72,900 /sq mi |
| Asheboro, NC | 18.9 sq mi | ~27,900 | ~1,480 /sq mi |

**Nearly the same footprint. ~59× the people.** Manhattan doesn't dwarf Asheboro in
size — it *is* Asheboro, stacked 59 deep. That sentence, auto-generated for any US town,
is the product.

### Prior art (researched, none occupy this space)

- [MAPfrappe](https://mapfrappe.com/) — the 2006 original, handled Mercator correctly. **Now offline.**
- [MapMirror](https://mapmirror.dunrae.com/) — open-source replacement. Draw-your-own polygons, no presets, no demographics.
- [The True Size Of](https://thetruesize.com/) — countries only.
- [CitySize](https://x8bitrain.github.io/citysize/), [comparecitysizes.com](https://comparecitysizes.com/) — municipal boundaries, area only, no population readout.
- [FreeMapTools](https://www.freemaptools.com/find-population.htm) — population in a drawn shape, but no overlay/comparison framing.

### Decisions already made

- **v1 = overlay + live population.** Full ACS demographics (income, age, race) deferred.
- **US only.** Outside the US: area comparison only, no stats.
- **Shapes: Manhattan + the other four boroughs.** Neighborhoods (NTAs) deferred.
- **Next.js (App Router) on Vercel**, all computation client-side.
- **MapLibre GL JS**, basemap behind one env var. Local dev uses CARTO's keyless styles,
  so `npm run dev` needs no account and no credit card. Hosting decision deferred.
- **Zero API cost by design** — see "Cost posture" below.

---

## Architecture

Everything is static assets + client-side math. No database, no runtime API calls, no keys.

```
app/
  page.tsx                  single page
  layout.tsx
  api/og/route.tsx          (Phase 5) dynamic share images
components/
  MapCanvas.tsx             MapLibre instance, overlay layer, drag handling
  ShapePicker.tsx           Manhattan / Brooklyn / Queens / Bronx / Staten Is. / All Five
  PlaceSearch.tsx           client-side gazetteer search
  StatsPanel.tsx            the comparison readout
lib/
  reproject.ts              THE math — see below
  shapes.ts                 loads boroughs.geojson + baked stats
  gazetteer.ts              US places search index
  population.ts             tract lookup + areal weighting
  format.ts                 the headline sentence generator
public/data/
  boroughs.geojson          6 shapes, land-only, simplified
  us-places.json            ~31k US places
  us-tracts.bin             ~85k tract centroids + pop + land area
scripts/
  build-shapes.ts
  build-gazetteer.ts
  build-tracts.ts
```

---

## Phase 1 — The math (`lib/reproject.ts`)

**Do this first.** It is the only genuinely hard part, it's testable without a UI, and
getting it wrong makes the entire app a lie.

Web Mercator inflates everything by `1/cos(latitude)`. Manhattan at 40.78°N naively
pasted at Asheboro's 35.7°N renders **~7% too large**; dropped on Stockholm it's off by
over 50%. Correcting this was MAPfrappe's entire reputation.

**Approach — azimuthal-equidistant re-anchoring.** Don't scale pixels. Convert each
vertex to a true ground distance + bearing from the shape's anchor, then re-plant those
same ground offsets at the destination:

```ts
// Precompute ONCE per shape (these never change):
//   for each vertex v:  d = turf.distance(anchor, v)   // km, geodesic
//                       b = turf.bearing(anchor, v)    // degrees
// On every drag frame, for destination D and rotation θ:
//   v' = turf.destination(D, d, b + θ)
```

Ground distances from the anchor are preserved exactly at any destination latitude.
MapLibre then renders the result in Mercator, which correctly makes it *look* larger
near the poles — because that is what Mercator genuinely does to real ground area.

Precomputing the `(d, b)` arrays at load time keeps drag at 60fps: ~500 `turf.destination`
calls per frame is well under a millisecond.

Rotation is free — add θ to the bearing. Include it; Manhattan is a long diagonal and
people will want to align it to a valley or a main street.

**Tests (`lib/reproject.test.ts`) — write these now:**
1. **Identity:** re-anchor Manhattan onto its own centroid → output must equal input within ~1m.
2. **Area invariance:** `turf.area` of the re-anchored shape at the equator, at Asheboro,
   and at 65°N must all stay within 0.5% of 22.7 sq mi.
3. **Rotation:** area invariant under any θ; θ=360 returns the original.

---

## Phase 2 — Data build scripts

All three write to `public/data/` and are run once, checked in. No runtime fetching.

**`build-shapes.ts`** — [NYC Open Data Borough Boundaries](https://data.cityofnewyork.us/City-Government/Borough-Boundaries/gthc-hcne).
Use the **water-areas-excluded** version so Manhattan looks like Manhattan. Simplify via
mapshaper to roughly 0.5% while keeping the outline recognizable. Bake each borough's
land area and population into properties — **fetch these from the Census API in the
script rather than hardcoding**, so the numbers are sourced and reproducible.

**`build-gazetteer.ts`** — Census Bureau Gazetteer "Places" file. ~31,000 US cities,
towns and CDPs with GEOID, name, state, `ALAND`, and an internal lat/lng point. Join
population by GEOID from the Census API. Emit a compact `us-places.json` (~2MB).

This single asset **replaces a geocoding API entirely**: search is instant, client-side,
never rate-limits, costs nothing — and it hands us the destination's exact population and
area, which we need for the comparison anyway. One file solves search *and* half the stats.

**`build-tracts.ts`** — Census Gazetteer tract file (~85k tracts, has `ALAND` and an
internal point) joined to ACS 5-year population by GEOID. Emit a packed binary of
`[lat, lng, pop, aland]` (~1.5MB). Index client-side with kdbush.

---

## Phase 3 — Population under the footprint (`lib/population.ts`)

Naive centroid-in-polygon over tracts is crude — a 22.7 sq mi footprint over a small town
covers only ~5–15 tracts, so binary in/out can be off by ±20%.

**Cheap fix that's much better:** we have each tract's land area, so model it as an
equal-area disc centered on its internal point and weight by the analytic
disc∩polygon overlap fraction. ~20 lines, no extra data, far more stable as the shape
slides across tract edges.

**Be honest in the UI** — show two distinct numbers, because they have different confidence:

1. `Asheboro, NC — 27,928 people, 18.9 sq mi` — **exact**, straight from the gazetteer's
   real municipal boundary. Shown when a place is searched.
2. `≈31,000 people under the footprint` — **estimated**, live while dragging. Always
   prefixed `≈`.

*Upgrade path (not v1):* real block-group polygons in a PMTiles archive, queried with
`querySourceFeatures`, for true areal-weighted intersection.

---

## Phase 4 — Map, drag, and the headline

**`MapCanvas.tsx`** — MapLibre GL JS. Basemap style from
`NEXT_PUBLIC_BASEMAP_STYLE`, defaulting to CARTO Positron
(`https://basemaps.cartocdn.com/gl/positron-gl-style/style.json`) — **keyless, works
immediately on `npm run dev`**. A muted basemap matters here: the overlay is the subject.

Overlay = one GeoJSON source with a fill layer (semi-transparent) and a line layer. On
drag, recompute via `reproject.ts` and call `source.setData()`. Track the grab offset on
`mousedown` so the shape doesn't snap its centroid to the cursor.

**`StatsPanel.tsx`** — the auto-generated headline is the product. Template:

> **Manhattan is 1.2× the size of Asheboro, but holds 59× the people.**

with area / population / density for both sides underneath. Generate the multiplier
phrasing in `lib/format.ts` and handle the inversions gracefully (when the target is
*larger*, when density is *higher*, when the target is outside the US).

---

## Phase 5 — Shareable links + polish

- Encode state in the URL: `?shape=manhattan&at=35.7079,-79.8136&rot=12&place=asheboro-nc`.
  Deep links are what make this travel.
- `app/api/og/route.tsx` — Next.js dynamic OG image rendering the headline sentence, so
  a pasted link previews as "Manhattan is 1.2× the size of Asheboro, but holds 59× the people."
  This is the main reason Next.js earns its place over a plain Vite SPA.
- "Drop it on my hometown" — geolocation shortcut.

---

## Cost posture

Designed to run at **$0/month indefinitely**:

- **Geocoding: none.** The gazetteer replaces it.
- **Tiles:** CARTO keyless in dev. For production, either keep CARTO, or self-host a
  Protomaps PMTiles US extract on Cloudflare R2 (zero egress fees) for $0 at any scale.
  Swapping is a one-line style-URL change — deliberately not a lock-in decision.
- **Hosting:** Vercel Hobby, $0.
- **Explicitly avoided:** Mapbox GL JS, which requires a card on file and bills ~$250/mo
  at 100k map loads. MapLibre is a fork of it with a near-identical API, so this costs us
  nothing in developer experience.

---

## Verification

**Unit:** `npm test` — the three `reproject` tests above are the correctness backbone.

**End-to-end,** `npm run dev` → `localhost:3000`:

1. **The regression test that matters:** drop Manhattan back onto Manhattan. The overlay
   must sit exactly on the real coastline. Any visible drift means the math is wrong.
2. Drag to Asheboro → headline reads ~1.2× area, ~59× population.
3. Drag far north (Anchorage) → the shape *renders* visibly larger, but the reported area
   stays 22.7 sq mi. This is correct Mercator behavior, and is the thing naive
   implementations get wrong.
4. Population sanity: on Manhattan → ≈1.6M; on Asheboro → ≈30k; mid-Atlantic → 0.
5. Switch shapes — Staten Island (58.4 sq mi) should read ~3× Asheboro's area but only
   ~18× its population, a very different story from Manhattan's. Confirms stats are live.
6. Search "Asheboro" → resolves with no network request to any third party (check the
   Network tab; this verifies the no-geocoding-API design).

---

## Explicitly deferred

- NYC neighborhoods (NTAs) as draggable shapes — ~260 more, needs a picker UI
- Other cities (Chicago, LA, SF)
- Full ACS demographics: income, age, race
- Global coverage via GHS-POP / Kontur
- Side-by-side "both maps at once" MAPfrappe-style view
