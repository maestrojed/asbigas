import type { MetadataRoute } from "next";

// Static export: generated once at build time.
export const dynamic = "force-static";

/** Lets Android and desktop Chrome install the site with the starburst icon. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "As Big As",
    short_name: "As Big As",
    description: "Drop New York City on any town and see how big it really is.",
    start_url: "/nyc/",
    display: "standalone",
    background_color: "#f4f1ea",
    theme_color: "#ffd100",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
