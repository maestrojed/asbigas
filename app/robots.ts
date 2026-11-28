import type { MetadataRoute } from "next";

// Static export: generated once at build time.
export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: "https://asbigas.com/sitemap.xml",
  };
}
