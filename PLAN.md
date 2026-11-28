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

---

# Phase 6 — City comparison pages (SEO, AI answers, merch hook)

*Planned and shipped 2026-11-28: 341 city pages, the /nyc/vs/ hub, per-page share cards, sitemap and llms.txt.*

## Why

The live tool is a WebGL map with almost no text. Search engines and AI answer engines
(ChatGPT, Perplexity, Google AI Overviews) read text, so today they see a title and a
description. People search phrases like "how big is Manhattan compared to Chicago" and
"is Houston bigger than NYC". One static page per city answers that in plain text, links
into the live tool, and gives each comparison its own share card and a natural spot for
a "get this as a poster" button later.

## Decisions to confirm

| Question | Proposal |
|---|---|
| Which cities | Every US place with population ≥ 100,000: **342 pages** (New York itself excluded). Widen to ≥ 50,000 (817) once the first batch is indexed. |
| Which NYC shape | Manhattan leads the page (the headline and title), with a table covering all five boroughs and All of NYC. One page per city, not one per city × borough, to avoid near-duplicate pages. |
| URL | `/nyc/vs/chicago-il/`, using the slug the share links already use. Hub page at `/nyc/vs/`. |
| Title pattern | "Is Chicago bigger than Manhattan? Size, population and density compared" |

## Each page contains

1. **H1 and splash**: the question as H1, then the tabloid splash and stamp from `compare()`.
2. **The answer in one sentence**: the precise headline ("Chicago, IL is 10× the size of
   Manhattan, but…"), the first thing in the body, so it's what snippets and AI quote.
3. **Size diagram**: inline SVG drawn at build time. Manhattan's real outline beside a
   circle of the town's land area, at the same scale, labelled "same area as Chicago".
   No basemap, so no tile licensing and nothing to load.
4. **Table**: area, population, density for the town against each borough and All of NYC.
5. **Prose facts**: 2–3 short, generated paragraphs (stacking line, how many Manhattans
   fit, density gap). Generated from the numbers, varied with the same deterministic
   picker as the splash so 342 pages don't read as one template.
6. **FAQ**: three questions ("How many Manhattans fit in Chicago?", "Is Chicago more
   crowded than New York?", "How big is Chicago in square miles?"), also as FAQPage
   JSON-LD.
7. **"Try it live" button** deep-linking the tool: `/nyc/?shape=manhattan&at=lat,lng&place=slug`.
8. **Related cities**: 6 links (same state, then similar size) for internal linking.
9. Breadcrumb (As Big As › NYC › vs Chicago) with BreadcrumbList JSON-LD; canonical URL.

Same tabloid styling as the tool, but a normal scrolling article that works on phones
without the map.

## Build mechanics

- `app/nyc/vs/[slug]/page.tsx` with `generateStaticParams()` and `dynamicParams = false`;
  reads `public/data/*.json` with `fs` at build time. Fully static, still GitHub Pages.
- Shared logic stays in `lib/format.ts`; add `lib/facts.ts` for the prose and FAQ.
- **Share cards**: a build script (`scripts/build-og.mjs`, satori + resvg) writes
  `public/og/vs/<slug>.png` for each page before `next build`. Not Next's
  `opengraph-image` route: it emits extension-less files that GitHub Pages serves with
  the wrong content type. Generated in CI, gitignored.
- Hub `/nyc/vs/`: every city A–Z grouped by state. Linked from the tool's panel
  ("Compare by city") and the sitemap.
- `sitemap.ts` lists the hub and all city pages.
- `public/llms.txt`: what the site does, data sources, the share-link URL format, and
  the `/nyc/vs/<slug>/` pattern so an AI can link people straight to an answer.

## Verification

- Unit tests for `lib/facts.ts`: no unfilled `{…}`, correct "bigger/smaller" direction,
  and one known case (Asheboro is too small for this list, so use Chicago and Houston).
- Build check: 342 pages + hub generated, every page has exactly one H1, canonical,
  JSON-LD that parses, and an `og:image` file that exists.
- Spot-read 10 random pages for copy quality before shipping.
- After deploy: submit the sitemap in Google Search Console (owner's login), and check
  a few pages in Google's Rich Results Test.

---

# Phase 7 — Merch through Fourthwall (proposal, after Phase 6)

Researched 2026-11-28 in Fourthwall's developer docs.

## What Fourthwall's API supports

- **Creating design products**: the Platform API uploads artwork (request an upload URL,
  PUT the image, register it to get an `imageId`) and creates a product from a product
  template with that image placed in the template's print regions. Products are created
  hidden unless `publishOnCreate` is set.
- **Checkout from our site**: the Storefront API creates a cart, adds a variant, and
  redirects to Fourthwall's checkout. There's also a no-API shortcut:
  `https://<shop>/cart/checkout?products=<variantId>:1`.
- **Not supported (as far as the docs say)**: a buyer attaching their own artwork to an
  order. No per-order personalization or line-item image is documented. Every printable
  design has to exist as a product first.
- **Limits**: product creation is 5 requests/minute per shop. Platform API credentials
  have full shop access, so they must never ship in the browser.
- **Unknowns to check in the account**: whether poster/print templates are available
  (the docs name tees, mugs and hoodies), and whether the plan allows API product creation
  (the API has a `SAAS_OPERATION_NOT_ALLOWED_ERROR` with a `planUpgradeable` flag).

## Two ways to sell comparisons

**A. Pre-made products per city (recommended first).** A one-off local script holds the
API credentials in `.env.local` (never committed), renders one poster/tee artwork per
city page, and creates a product for each. 342 products at 5/minute is about 70 minutes,
run once. Each Phase 6 page links to its product. No backend, no secrets on the site,
works on GitHub Pages.

**B. Anything you drag, printed on demand (later, if A sells).** Needs a small backend,
for example a Cloudflare Worker, to hold the credentials. Flow: the browser sends the
comparison state, the worker renders artwork, creates a hidden product, and returns a
checkout link. Costs: a server to run and secure, the 5/minute limit caps purchases at
roughly 5 per minute, every purchase adds a hidden product to the shop, and render time
makes the buyer wait.

## Artwork rule

Merch artwork uses our own drawing (borough outline, the town's footprint shape, labels,
the starburst), never basemap tiles. The current CARTO basemap's terms don't cover
printing on goods sold.
