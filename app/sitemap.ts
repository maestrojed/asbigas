import type { MetadataRoute } from "next";
import { loadCities } from "@/lib/cities.server";

// Static export: generated once at build time.
export const dynamic = "force-static";

const SITE = "https://asbigas.com";

/**
 * Only the real pages. The root forwards to /nyc/ and shared-link variants are
 * canonicalised to it, so listing either would only advertise duplicates.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: `${SITE}/nyc/`, lastModified: now, changeFrequency: "monthly", priority: 1 },
    { url: `${SITE}/nyc/vs/`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE}/contact/`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    ...loadCities().map((c) => ({
      url: `${SITE}/nyc/vs/${c.slug}/`,
      lastModified: now,
      changeFrequency: "yearly" as const,
      priority: 0.6,
    })),
  ];
}
