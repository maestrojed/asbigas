/**
 * Builds public/data/boroughs.geojson — the draggable shapes.
 *
 * Source geometry is NYC Dept. of City Planning's borough boundaries, shoreline-clipped
 * so Manhattan looks like Manhattan rather than a rectangle of harbour. Raw, that is
 * ~3.2MB and 36k vertices for Queens alone, which is far too heavy to re-project on
 * every drag frame. We drop negligible slivers, simplify with topology preservation, and
 * verify that the result still covers the right amount of ground.
 *
 * Populations come from the Census county estimates CSV rather than being hardcoded, so
 * the numbers are sourced and refresh with the dataset.
 *
 * Run: npm run build:shapes
 */
import fs from "node:fs";
import path from "node:path";
import mapshaper from "mapshaper";
import area from "@turf/area";
import { cached, readCensusCsv } from "./lib-fetch.mjs";

const M2_PER_SQMI = 2589988.110336;

/** Retain this share of removable vertices. Lower = smaller file, coarser outline. */
const SIMPLIFY_PCT = process.env.SIMPLIFY_PCT ?? "12";

/** ~0.1m on the ground. Full float precision triples the file size and buys nothing. */
const COORD_PRECISION = "0.000001";

/**
 * Drop polygons below this size. The source includes pier stubs and navigation-marker
 * rocks that add vertices and render as specks. Tuned to keep every landmass a person
 * would name: Liberty Island is ~0.046 sq mi and survives; U Thant Island (~0.0004) does not.
 */
const MIN_POLY_SQMI = 0.01;

const BOROUGHS = [
  { id: "manhattan",     name: "Manhattan",     boroname: "Manhattan",     countyFips: "061" },
  { id: "brooklyn",      name: "Brooklyn",      boroname: "Brooklyn",      countyFips: "047" },
  { id: "queens",        name: "Queens",        boroname: "Queens",        countyFips: "081" },
  { id: "bronx",         name: "The Bronx",     boroname: "Bronx",         countyFips: "005" },
  { id: "staten-island", name: "Staten Island", boroname: "Staten Island", countyFips: "085" },
];

const BOROUGHS_URL =
  "https://data.cityofnewyork.us/api/geospatial/gthc-hcne?method=export&format=GeoJSON";
const COUNTY_POP_URL =
  "https://www2.census.gov/programs-surveys/popest/datasets/2020-2024/counties/totals/co-est2024-alldata.csv";

const sqMi = (geom) => area({ type: "Feature", geometry: geom, properties: {} }) / M2_PER_SQMI;
const polys = (geom) => (geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates);
const asMulti = (coords) => ({ type: "MultiPolygon", coordinates: coords });

function countVertices(geom) {
  return polys(geom).reduce(
    (n, rings) => n + rings.reduce((m, r) => m + r.length, 0),
    0,
  );
}

function bboxCenter(geom) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const rings of polys(geom))
    for (const ring of rings)
      for (const [x, y] of ring) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
  return [(minX + maxX) / 2, (minY + maxY) / 2];
}

/** Remove polygons too small to be worth drawing. */
function dropSlivers(geom) {
  const kept = polys(geom).filter(
    (rings) => sqMi({ type: "Polygon", coordinates: rings }) >= MIN_POLY_SQMI,
  );
  return asMulti(kept);
}

async function main() {
  console.log("Building borough shapes\n");

  const rawPath = await cached("boroughs-raw.geojson", BOROUGHS_URL);
  const popPath = await cached("co-est2024.csv", COUNTY_POP_URL);

  const raw = JSON.parse(fs.readFileSync(rawPath, "utf8"));
  const byName = new Map(raw.features.map((f) => [f.properties.boroname, f]));

  // Population, keyed by county FIPS. SUMLEV 050 is the county level.
  const pop = new Map(
    readCensusCsv(popPath)
      .filter((r) => r.SUMLEV === "050" && r.STATE === "36")
      .map((r) => [r.COUNTY, Number(r.POPESTIMATE2024)]),
  );

  // Authoritative areas come from the full-resolution geometry, before we touch it.
  const trueArea = new Map(
    BOROUGHS.map((b) => [b.id, sqMi(byName.get(b.boroname).geometry)]),
  );

  // Filter slivers, then hand the whole collection to mapshaper in one pass so shared
  // borders (notably Brooklyn/Queens) simplify identically and don't open up hairline
  // gaps in the combined "all five" outline.
  const filtered = {
    type: "FeatureCollection",
    features: BOROUGHS.map((b) => ({
      type: "Feature",
      properties: { id: b.id },
      geometry: dropSlivers(byName.get(b.boroname).geometry),
    })),
  };

  const tmpIn = path.join(".cache", "boroughs-filtered.geojson");
  fs.writeFileSync(tmpIn, JSON.stringify(filtered));

  // `keep-shapes` stops small islands collapsing to nothing.
  const pass1 = await mapshaper.applyCommands(
    `-i boroughs.geojson -simplify visvalingam ${SIMPLIFY_PCT}% keep-shapes -o boroughs.geojson`,
    { "boroughs.geojson": fs.readFileSync(tmpIn) },
  );

  // `-clean` repairs the self-intersections that simplification opens up along the
  // shoreline. It must run as a second pass over the simplified output: in the same
  // pass it rebuilds topology from the original arcs and silently discards all the
  // simplification, which costs nothing visually but ships a 6MB file instead of 200KB.
  const pass2 = await mapshaper.applyCommands(
    `-i boroughs.geojson -clean -o boroughs.geojson precision=${COORD_PRECISION}`,
    { "boroughs.geojson": pass1["boroughs.geojson"] },
  );
  const simplified = JSON.parse(new TextDecoder().decode(pass2["boroughs.geojson"]));
  const simpleById = new Map(
    simplified.features.map((f) => [f.properties.id, f.geometry]),
  );

  const features = [];
  const allCoords = [];
  let totalPop = 0;
  let totalArea = 0;

  console.log(`\n  simplify ${SIMPLIFY_PCT}%\n`);
  console.log("  borough          area    err     verts   population");
  console.log("  " + "-".repeat(52));

  for (const b of BOROUGHS) {
    const geometry = asMulti(polys(simpleById.get(b.id)));
    const areaSqMi = trueArea.get(b.id);
    const population = pop.get(b.countyFips);
    const err = ((sqMi(geometry) - areaSqMi) / areaSqMi) * 100;

    if (!Number.isFinite(population)) throw new Error(`no population for ${b.id}`);
    if (Math.abs(err) > 0.5) {
      throw new Error(
        `${b.id}: simplified area is ${err.toFixed(2)}% off — SIMPLIFY_PCT too aggressive`,
      );
    }

    console.log(
      `  ${b.name.padEnd(15)} ${areaSqMi.toFixed(2).padStart(6)} ` +
        `${err.toFixed(2).padStart(6)}% ${String(countVertices(geometry)).padStart(6)}` +
        `   ${population.toLocaleString().padStart(10)}`,
    );

    features.push({
      type: "Feature",
      properties: {
        id: b.id,
        name: b.name,
        areaSqMi: Number(areaSqMi.toFixed(2)),
        population,
        anchor: bboxCenter(geometry).map((n) => Number(n.toFixed(6))),
      },
      geometry,
    });

    allCoords.push(...geometry.coordinates);
    totalPop += population;
    totalArea += areaSqMi;
  }

  // The five boroughs as one draggable shape. They don't overlap, so concatenating their
  // polygons is equivalent to a union and avoids a costly, failure-prone dissolve. Only
  // the metadata is emitted — the client rebuilds the geometry by concatenating the five
  // features it already has, rather than us shipping every coordinate twice.
  const allGeom = asMulti(allCoords);
  const combined = {
    id: "nyc",
    name: "All of NYC",
    areaSqMi: Number(totalArea.toFixed(2)),
    population: totalPop,
    anchor: bboxCenter(allGeom).map((n) => Number(n.toFixed(6))),
  };

  console.log("  " + "-".repeat(52));
  console.log(
    `  ${"All Five".padEnd(15)} ${totalArea.toFixed(2).padStart(6)} ` +
      `${"".padStart(7)} ${String(countVertices(allGeom)).padStart(6)}` +
      `   ${totalPop.toLocaleString().padStart(10)}`,
  );

  const dest = "public/data/boroughs.geojson";
  fs.mkdirSync("public/data", { recursive: true });
  fs.writeFileSync(
    dest,
    JSON.stringify({
      type: "FeatureCollection",
      generated: new Date().toISOString().slice(0, 10),
      sources: {
        geometry: "NYC Dept. of City Planning borough boundaries (shoreline-clipped)",
        population: "U.S. Census Bureau county population estimates, 2024 vintage",
      },
      combined,
      features,
    }),
  );
  const kb = (fs.statSync(dest).size / 1024).toFixed(0);
  console.log(`\n  wrote ${dest} (${kb} KB)\n`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
