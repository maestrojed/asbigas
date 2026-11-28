/**
 * Builds the brand kit into brand/:
 *   brand/logo/svg/*.svg      outlined vector logos (no font needed)
 *   brand/logo/png/*.png      transparent PNGs, 2048px wide
 *   brand/source/guidelines.html   the guide's source, printed to PDF by Chrome
 *
 * Run: node scripts/brand/build.mjs, then print the HTML (see brand/README.md).
 * Fetches Anton and Inter from Google Fonts (both SIL Open Font License).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createElement as h } from "react";
import { ImageResponse } from "next/og.js";
import { parseFont } from "./font-outline.mjs";
import { appIcon, logo } from "./logos.mjs";
import { guideHtml } from "./guide.mjs";

const ROOT = join(import.meta.dirname, "..", "..");
const OUT = join(ROOT, "brand");
for (const d of ["logo/svg", "logo/png", "source"]) mkdirSync(join(OUT, d), { recursive: true });

/** TTF files for a Google font family, keyed by weight. */
async function googleTtf(query) {
  const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${query}`)).text();
  const out = {};
  for (const block of css.split("@font-face").slice(1)) {
    const weight = block.match(/font-weight:\s*(\d+)/)?.[1];
    const url = block.match(/src: url\((.+?)\) format\('truetype'\)/)?.[1];
    // Node's fetch gets one plain TTF per weight; keep the first if more appear.
    if (weight && url && !out[weight]) {
      out[weight] = Buffer.from(await (await fetch(url)).arrayBuffer());
    }
  }
  return out;
}

const anton = (await googleTtf("Anton"))["400"];
const inter = await googleTtf("Inter:wght@400;600;800");
if (!anton || !inter["400"]) throw new Error("could not fetch fonts");
const font = parseFont(new Uint8Array(anton));

async function toPng(svgText, width) {
  const [, w, hgt] = svgText.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).map(Number);
  const height = Math.round((width * hgt) / w);
  const src = `data:image/svg+xml;base64,${Buffer.from(svgText).toString("base64")}`;
  const res = new ImageResponse(
    h("div", { style: { display: "flex", width: "100%", height: "100%" } }, h("img", { src, width, height })),
    { width, height },
  );
  return Buffer.from(await res.arrayBuffer());
}

const files = {};
for (const kind of ["primary", "mark", "horizontal"]) {
  for (const cw of ["color", "color-dark", "black", "white"]) {
    files[`asbigas-${kind}-${cw}`] = logo(font, kind, cw);
  }
}
files["asbigas-app-icon"] = appIcon();

for (const [name, svgText] of Object.entries(files)) {
  writeFileSync(join(OUT, "logo/svg", `${name}.svg`), svgText);
  writeFileSync(join(OUT, "logo/png", `${name}.png`), await toPng(svgText, 2048));
}

const b64 = (buf) => buf.toString("base64");
writeFileSync(
  join(OUT, "source", "guidelines.html"),
  guideHtml({
    logos: files,
    fonts: { anton: b64(anton), inter400: b64(inter["400"]), inter600: b64(inter["600"] ?? inter["400"]), inter800: b64(inter["800"] ?? inter["400"]) },
    shareCard: b64(readFileSync(join(ROOT, "public", "og.png"))),
  }),
);
console.log(`brand: ${Object.keys(files).length} logos (SVG + PNG) and the guide source written to brand/`);
