/**
 * Writes one share card per comparison page to public/og/vs/<slug>.png.
 *
 * Next's own opengraph-image routes would emit extension-less files, which GitHub Pages
 * serves with the wrong content type, so social crawlers skip them. Rendering here with
 * the same engine (next/og) and writing real .png files avoids that.
 *
 * Runs before `next build` (see package.json "prebuild"). Output is gitignored.
 * Imports lib/*.ts directly: Node strips the types itself (Node 22.18+).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createElement as h } from "react";
import { ImageResponse } from "next/og.js";
import { compare } from "../lib/format.ts";
import { displayName, pageSlug } from "../lib/places.ts";

const ROOT = join(import.meta.dirname, "..");
const OUT = join(ROOT, "public", "og", "vs");
const MIN_POPULATION = 100_000; // keep in step with lib/cities.server.ts

const TAXI = "#ffd100";
const INK = "#111111";
const EXTRA = "#e4002b";
const BURST =
  "200 4 225.7 38 260.6 13.6 274.5 53.9 315.2 41.4 316 84 358.6 84.8 346.1 125.5 386.4 139.4 362 174.3 396 200 362 225.7 386.4 260.6 346.1 274.5 358.6 315.2 316 316 315.2 358.6 274.5 346.1 260.6 386.4 225.7 362 200 396 174.3 362 139.4 386.4 125.5 346.1 84.8 358.6 84 316 41.4 315.2 53.9 274.5 13.6 260.6 38 225.7 4 200 38 174.3 13.6 139.4 53.9 125.5 41.4 84.8 84 84 84.8 41.4 125.5 53.9 139.4 13.6 174.3 38";

/** Anton as TTF (next/og can't read woff2). Falls back to the default font offline. */
async function loadAnton() {
  try {
    const css = await (await fetch("https://fonts.googleapis.com/css2?family=Anton")).text();
    const url = css.match(/src: url\((.+?)\) format\('(?:truetype|opentype)'\)/)?.[1];
    return url ? await (await fetch(url)).arrayBuffer() : null;
  } catch {
    return null;
  }
}

function card({ name, stamp, splash }) {
  const div = (style, ...children) => h("div", { style: { display: "flex", ...style } }, ...children);
  const burst = div(
    { position: "relative", width: 330, height: 330, flexShrink: 0 },
    h(
      "svg",
      { width: 330, height: 330, viewBox: "0 0 408 408", style: { position: "absolute", transform: "rotate(-8deg)" } },
      h("polygon", { points: BURST, fill: INK, transform: "translate(8 8)" }),
      h("polygon", { points: BURST, fill: EXTRA, stroke: INK, strokeWidth: 6 }),
    ),
    div(
      {
        position: "absolute", top: 0, left: 0, width: 330, height: 330,
        flexDirection: "column", alignItems: "center", justifyContent: "center",
        color: "white", lineHeight: 0.95, transform: "rotate(-8deg)",
      },
      h("span", { style: { fontSize: 86 } }, stamp.top.toUpperCase()),
      h("span", { style: { fontSize: 42 } }, stamp.bottom.toUpperCase()),
    ),
  );
  const question = `Is ${name} bigger than Manhattan?`.toUpperCase();
  return div(
    { width: "100%", height: "100%", flexDirection: "column", background: TAXI, color: INK, fontFamily: "Anton" },
    div(
      { flex: 1, alignItems: "center", padding: "0 60px", gap: 48 },
      burst,
      div(
        { flexDirection: "column", gap: 20, flex: 1 },
        h("span", { style: { fontSize: question.length > 40 ? 64 : 80, lineHeight: 1 } }, question),
        h(
          "span",
          { style: { fontSize: 34, lineHeight: 1.15, background: EXTRA, color: "white", padding: "10px 16px" } },
          splash.toUpperCase(),
        ),
      ),
    ),
    div(
      { height: 86, alignItems: "center", justifyContent: "space-between", padding: "0 60px", background: INK, color: TAXI, fontSize: 44 },
      h("span", null, "ASBIGAS.COM"),
      h("span", { style: { color: "white", fontSize: 32 } }, "DROP NEW YORK ON ANY TOWN"),
    ),
  );
}

const places = JSON.parse(readFileSync(join(ROOT, "public/data/us-places.json"), "utf8"));
const boroughs = JSON.parse(readFileSync(join(ROOT, "public/data/boroughs.geojson"), "utf8"));
const manhattan = boroughs.features.find((f) => f.properties.id === "manhattan").properties;
const cities = places.places
  .map((r) => Object.fromEntries(places.columns.map((c, i) => [c, r[i]])))
  .filter((p) => p.population >= MIN_POPULATION && !(p.name === "New York" && p.state === "NY"));

const anton = await loadAnton();
if (!anton) console.warn("build-og: Anton unavailable, cards use the default font");
mkdirSync(OUT, { recursive: true });

const started = Date.now();
// Same rule as lib/cities.server.ts: add the state only where the name is shared.
const counts = new Map();
for (const p of cities) counts.set(displayName(p), (counts.get(displayName(p)) ?? 0) + 1);

for (const p of cities) {
  const bare = displayName(p);
  const name = counts.get(bare) > 1 ? `${bare}, ${p.state}` : bare;
  const c = compare(manhattan, { ...p, name: bare });
  const res = new ImageResponse(card({ name, stamp: c.stamp, splash: c.splash }), {
    width: 1200,
    height: 630,
    fonts: anton ? [{ name: "Anton", data: anton, style: "normal", weight: 400 }] : [],
  });
  writeFileSync(join(OUT, `${pageSlug(p)}.png`), Buffer.from(await res.arrayBuffer()));
}
console.log(`build-og: ${cities.length} cards in ${((Date.now() - started) / 1000).toFixed(1)}s`);
