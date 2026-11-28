import type { Metadata } from "next";
import Overlay from "@/components/Overlay";
import { OG_IMAGE } from "@/lib/seo";

const TITLE = "How big is NYC? Drop New York on any US town";
const DESCRIPTION =
  "Drag Manhattan, Brooklyn, Queens, the Bronx, Staten Island or all of New York City onto any US town. Compare area, population and density at true ground scale, then share the front page.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  // Shared links carry ?shape=…&at=… state. They all render this one page, so they
  // point search engines back at the clean URL rather than competing as duplicates.
  alternates: { canonical: "/nyc/" },
  // A page's openGraph/twitter objects replace the layout's rather than merging with
  // them, so the image, site name and card type have to be restated here.
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/nyc/",
    siteName: "As Big As",
    type: "website",
    locale: "en_US",
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE.url],
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "As Big As: NYC",
  url: "https://asbigas.com/nyc/",
  description: DESCRIPTION,
  applicationCategory: "ReferenceApplication",
  operatingSystem: "Any",
  browserRequirements: "Requires JavaScript and WebGL",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
};

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        // Static, first-party data. Escaping "<" keeps it inert inside the script tag.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <Overlay />
    </>
  );
}
