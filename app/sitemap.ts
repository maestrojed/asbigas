import type { MetadataRoute } from "next";

// Static export: generated once at build time.
export const dynamic = "force-static";

/**
 * Only the real pages. The root forwards to /nyc/ and the shared-link variants are
 * canonicalised to it, so listing either would only advertise duplicates.
 * Add each new city here as it launches.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: "https://asbigas.com/nyc/",
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 1,
    },
  ];
}
