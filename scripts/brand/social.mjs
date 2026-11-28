/**
 * Instagram images into brand/social/instagram/:
 *   profile.png            1080×1080, the logo sized to survive Instagram's circle crop
 *   highlight-*.png        1080×1920 Highlight covers (Instagram shows the centre circle)
 * Run: node scripts/brand/social.mjs (fetches Anton from Google Fonts).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createElement as h } from "react";
import { ImageResponse } from "next/og.js";
import { parseFont } from "./font-outline.mjs";
import { COLORS, logo, stamp } from "./logos.mjs";

const OUT = join(import.meta.dirname, "..", "..", "brand", "social", "instagram");
mkdirSync(OUT, { recursive: true });

const css = await (await fetch("https://fonts.googleapis.com/css2?family=Anton")).text();
const ttf = css.match(/src: url\((.+?)\) format\('truetype'\)/)?.[1];
if (!ttf) throw new Error("could not fetch Anton");
const font = parseFont(new Uint8Array(await (await fetch(ttf)).arrayBuffer()));

const svgUri = (s) => `data:image/svg+xml;base64,${Buffer.from(s).toString("base64")}`;
const wrap = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 430 430" width="430" height="430">${inner}</svg>`;

async function png(file, width, height, logoSvg, size) {
  const res = new ImageResponse(
    h(
      "div",
      { style: { display: "flex", width: "100%", height: "100%", alignItems: "center", justifyContent: "center", background: COLORS.taxi } },
      h("img", { src: svgUri(logoSvg), width: size, height: size }),
    ),
    { width, height },
  );
  writeFileSync(join(OUT, file), Buffer.from(await res.arrayBuffer()));
}

// The burst's points reach its box edge; at ~80% of the canvas they clear the circle crop.
await png("profile.png", 1080, 1080, logo(font, "primary", "color"), 860);

const covers = {
  "highlight-how": ["HOW?"],
  "highlight-cities": ["CITIES"],
  "highlight-wow": ["WOW!"],
  "highlight-twins": ["TWINS!"],
  "highlight-new": ["NEW!"],
};
for (const [name, lines] of Object.entries(covers)) {
  await png(`${name}.png`, 1080, 1920, wrap(stamp(font, lines)), 1000);
}
console.log(`instagram: profile + ${Object.keys(covers).length} highlight covers in brand/social/instagram/`);
