/**
 * One-off: renders public/icon.svg (the starburst) to the PNG and ICO favicons browsers
 * and search engines still ask for. Re-run only when the icon changes; outputs are
 * committed. Uses next/og's renderer, so no extra image tooling is needed.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createElement as h } from "react";
import { ImageResponse } from "next/og.js";

const PUB = join(import.meta.dirname, "..", "public");
const svg = readFileSync(join(PUB, "icon.svg"));
const src = `data:image/svg+xml;base64,${svg.toString("base64")}`;

async function png(size) {
  const res = new ImageResponse(
    h("div", { style: { display: "flex", width: "100%", height: "100%" } },
      h("img", { src, width: size, height: size })),
    { width: size, height: size },
  );
  return Buffer.from(await res.arrayBuffer());
}

for (const size of [192, 512]) writeFileSync(join(PUB, `icon-${size}.png`), await png(size));

// favicon.ico: an ICO directory wrapping PNG images (supported by every current browser).
const sizes = [16, 32, 48];
const images = await Promise.all(sizes.map(png));
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(sizes.length, 4);
let offset = 6 + 16 * sizes.length;
const entries = sizes.map((size, i) => {
  const e = Buffer.alloc(16);
  e.writeUInt8(size, 0);
  e.writeUInt8(size, 1);
  e.writeUInt16LE(1, 4); // colour planes
  e.writeUInt16LE(32, 6); // bits per pixel
  e.writeUInt32LE(images[i].length, 8);
  e.writeUInt32LE(offset, 12);
  offset += images[i].length;
  return e;
});
writeFileSync(join(PUB, "favicon.ico"), Buffer.concat([header, ...entries, ...images]));
console.log("favicons written");
