/**
 * Builds public/data/us-blockgroups.bin — the population surface used to answer
 * "how many people live under this shape right now?"
 *
 * Source is the Census Bureau's 2020 centers of population by block group: ~242,000
 * points, each carrying a population count and a *population-weighted* centroid. The
 * weighting matters. A geometric centroid of a large rural block group can sit in an
 * empty field miles from the hamlet where everyone actually lives; the weighted centre
 * sits where the people are, which is precisely the question being asked. It also makes
 * a simple point-in-polygon test the statistically right estimator rather than a crude
 * approximation.
 *
 * Emitted as a flat Float32Array of [lat, lng, population] triples — ~2.8MB, parsed by
 * the browser in one step with no JSON overhead. Float32 resolves to about 2m at these
 * magnitudes, far finer than a block group centroid is meaningful to.
 *
 * Run: npm run build:population
 */
import fs from "node:fs";
import { cached } from "./lib-fetch.mjs";

const URL =
  "https://www2.census.gov/geo/docs/reference/cenpop2020/blkgrp/CenPop2020_Mean_BG.txt";

async function main() {
  console.log("Building block-group population surface\n");

  const src = await cached("cenpop2020-blkgrp.txt", URL);
  // The file is UTF-8 with a BOM; strip it so the header parses.
  const text = fs.readFileSync(src, "utf8").replace(/^﻿/, "");
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);

  const header = lines[0].split(",");
  const iPop = header.indexOf("POPULATION");
  const iLat = header.indexOf("LATITUDE");
  const iLng = header.indexOf("LONGITUDE");
  if (iPop < 0 || iLat < 0 || iLng < 0) {
    throw new Error(`unexpected header: ${lines[0]}`);
  }

  const rows = lines.slice(1);
  const data = new Float32Array(rows.length * 3);

  let n = 0;
  let total = 0;
  let empty = 0;
  for (const line of rows) {
    const cells = line.split(",");
    const pop = Number(cells[iPop]);
    const lat = Number(cells[iLat]);
    const lng = Number(cells[iLng]);
    if (!Number.isFinite(pop) || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    // Unpopulated block groups (parks, water, industrial) have no weighted centre worth
    // indexing and would only slow every query down.
    if (pop === 0) {
      empty++;
      continue;
    }

    data[n * 3] = lat;
    data[n * 3 + 1] = lng;
    data[n * 3 + 2] = pop;
    n++;
    total += pop;
  }

  const packed = data.subarray(0, n * 3);
  const dest = "public/data/us-blockgroups.bin";
  fs.mkdirSync("public/data", { recursive: true });
  fs.writeFileSync(dest, Buffer.from(packed.buffer, packed.byteOffset, packed.byteLength));

  const mb = (fs.statSync(dest).size / 1024 / 1024).toFixed(2);
  console.log(`  ${n.toLocaleString()} populated block groups (${empty.toLocaleString()} empty, dropped)`);
  console.log(`  ${total.toLocaleString()} people represented`);
  console.log(`  wrote ${dest} (${mb} MB)\n`);

  // 331,449,281 (2020 census) + 3,285,874 (Puerto Rico, which this file includes)
  // = 334,735,155. Guard against a truncated or malformed download.
  if (total < 330_000_000 || total > 340_000_000) {
    throw new Error(`national total ${total} is implausible — check the source file`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
