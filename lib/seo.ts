/**
 * The share card and iOS icon are committed PNGs in public/ rather than generated
 * routes: generated ones are served without a file extension, which GitHub Pages hands
 * out with the wrong content type, and social crawlers then skip the image.
 */
export const OG_IMAGE = {
  url: "/og.png",
  width: 1200,
  height: 630,
  alt: "As Big As: drop New York City on any town",
};
