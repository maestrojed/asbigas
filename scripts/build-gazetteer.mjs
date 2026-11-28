/**
 * Builds public/data/us-places.json — every US city, town, village and CDP with its
 * centre point, land area and population.
 *
 * This file deliberately replaces a geocoding API. Search runs entirely in the browser,
 * so it is instant, works offline, never rate-limits and costs nothing at any traffic
 * level. It also carries land area and population, which is exactly the data the
 * comparison needs — so one asset answers both "where is Asheboro" and "how big is it".
 *
 * Geometry comes from the Census Gazetteer; population from the sub-county population
 * estimates. Both are plain keyless downloads.
 *
 * Run: npm run build:gazetteer
 */
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { cached, readCensusCsv } from "./lib-fetch.mjs";

const GAZ_URL =
  "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_place_national.zip";
const SUBEST_URL =
  "https://www2.census.gov/programs-surveys/popest/datasets/2020-2024/cities/totals/sub-est2024.csv";

/**
 * The Gazetteer appends the legal type to every name ("Asheboro city"). Strip it for
 * display but keep it as `kind`, so the UI can disambiguate the many places that share
 * a name with a neighbouring township.
 */
const SUFFIXES = [
  "city and borough", "consolidated government", "metro government",
  "metropolitan government", "unified government", "urban county",
  "municipality", "corporation", "plantation", "borough", "village",
  "township", "town", "city", "CDP", "comunidad", "zona urbana",
];

function splitName(raw) {
  const name = raw.trim();
  for (const suffix of SUFFIXES) {
    if (name.toLowerCase().endsWith(" " + suffix)) {
      return {
        name: name.slice(0, -(suffix.length + 1)).trim(),
        kind: suffix === "CDP" ? "CDP" : suffix,
      };
    }
  }
  return { name, kind: "" };
}

/** The Gazetteer ships as a tab-delimited text file inside a zip. */
function readGazetteer(zipPath) {
  const raw = execFileSync("unzip", ["-p", zipPath], {
    maxBuffer: 256 * 1024 * 1024,
  });
  const text = new TextDecoder("latin1").decode(raw);
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const header = lines[0].split("\t").map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cells = line.split("\t");
    const row = {};
    header.forEach((h, i) => (row[h] = (cells[i] ?? "").trim()));
    return row;
  });
}

async function main() {
  console.log("Building US place gazetteer\n");

  const gazPath = await cached("gaz-places-2024.zip", GAZ_URL);
  const popPath = await cached("sub-est2024.csv", SUBEST_URL);

  // SUMLEV 162 is an incorporated place. CDPs are not estimated annually and simply
  // won't appear here; they stay searchable with an area-only comparison.
  const pop = new Map(
    readCensusCsv(popPath)
      .filter((r) => r.SUMLEV === "162")
      .map((r) => [r.STATE + r.PLACE, Number(r.POPESTIMATE2024)]),
  );

  const places = [];
  let withPop = 0;
  for (const row of readGazetteer(gazPath)) {
    const lat = Number(row.INTPTLAT);
    const lng = Number(row.INTPTLONG);
    const areaSqMi = Number(row.ALAND_SQMI);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const { name, kind } = splitName(row.NAME);
    const population = pop.get(row.GEOID) ?? null;
    if (population !== null) withPop++;

    places.push([
      name,
      row.USPS,
      kind,
      Number(lat.toFixed(5)),
      Number(lng.toFixed(5)),
      Number(areaSqMi.toFixed(3)),
      population,
    ]);
  }

  // Biggest first: search results are far more useful when Springfield, MA outranks
  // Springfield, population 900, and it lets the UI cheaply take the first N matches.
  places.sort((a, b) => (b[6] ?? 0) - (a[6] ?? 0));

  const dest = "public/data/us-places.json";
  fs.mkdirSync("public/data", { recursive: true });
  fs.writeFileSync(
    dest,
    JSON.stringify({
      generated: new Date().toISOString().slice(0, 10),
      sources: {
        geometry: "U.S. Census Bureau 2024 Gazetteer, places",
        population: "U.S. Census Bureau sub-county population estimates, 2024 vintage",
      },
      columns: ["name", "state", "kind", "lat", "lng", "areaSqMi", "population"],
      places,
    }),
  );

  const mb = (fs.statSync(dest).size / 1024 / 1024).toFixed(2);
  console.log(`  ${places.length.toLocaleString()} places`);
  console.log(`  ${withPop.toLocaleString()} with a population estimate`);
  console.log(`  wrote ${dest} (${mb} MB)\n`);

  const show = (n, st) => {
    const p = places.find((x) => x[0] === n && x[1] === st);
    console.log(
      `  ${(p[0] + ", " + p[1]).padEnd(20)} ${String(p[6]).padStart(10)} people  ` +
        `${String(p[5]).padStart(7)} sq mi  @ ${p[3]}, ${p[4]}`,
    );
  };
  show("Asheboro", "NC");
  show("New York", "NY");
  show("Chicago", "IL");
  console.log();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
