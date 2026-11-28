import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import { loadCities, loadNycShapes, MIN_POPULATION } from "@/lib/cities.server";
import { formatCount, formatRatio } from "@/lib/format";
import { displayName, STATE_NAMES } from "@/lib/places";
import { OG_IMAGE } from "@/lib/seo";

const TITLE = "How big is your city compared to New York? Every US city vs Manhattan";
const DESCRIPTION =
  "Every US city over 100,000 people compared with Manhattan and New York City: land area, population and density, at true scale.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/nyc/vs/" },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/nyc/vs/",
    siteName: "As Big As",
    type: "website",
    locale: "en_US",
    images: [OG_IMAGE],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [OG_IMAGE.url] },
};

/** The hub: every comparison page, grouped by state, so each is one click from here. */
export default function Hub() {
  const cities = loadCities();
  const { manhattan } = loadNycShapes();
  const states = [...new Set(cities.map((c) => c.state))].sort((a, b) =>
    (STATE_NAMES[a] ?? a).localeCompare(STATE_NAMES[b] ?? b),
  );

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl px-4 pb-16 pt-6 sm:px-6">
        <h1 className="font-display text-4xl uppercase leading-[0.95] sm:text-6xl">
          Every US city vs Manhattan
        </h1>
        <p className="mt-4 max-w-2xl leading-relaxed">
          Pick a city to see how it measures up to Manhattan and all of New York City: land
          area, population and how crowded it is, drawn to scale. Every US city with at
          least {formatCount(MIN_POPULATION)} people is here, {cities.length} in all. The
          number beside each is how many Manhattans would fit inside it.
        </p>

        <nav aria-label="States" className="mt-6 flex flex-wrap gap-1.5">
          {states.map((s) => (
            <a
              key={s}
              href={`#${s.toLowerCase()}`}
              className="border-2 border-ink bg-white px-2 py-1 text-xs font-bold hover:bg-taxi"
            >
              {s}
            </a>
          ))}
        </nav>

        {states.map((s) => (
          <section key={s} id={s.toLowerCase()} className="mt-10 scroll-mt-4">
            <h2 className="border-b-4 border-ink pb-1 font-display text-3xl uppercase">
              {STATE_NAMES[s] ?? s}
            </h2>
            <ul className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 md:grid-cols-3">
              {cities
                .filter((c) => c.state === s)
                .sort((a, b) => displayName(a).localeCompare(displayName(b)))
                .map((c) => (
                  <li key={c.slug} className="flex items-baseline justify-between gap-2 border-b border-neutral-200 py-1.5">
                    <Link href={`/nyc/vs/${c.slug}/`} className="font-semibold underline-offset-2 hover:underline">
                      {displayName(c)}
                    </Link>
                    <span className="shrink-0 text-xs tabular-nums text-neutral-600">
                      {formatRatio(c.areaSqMi / manhattan.areaSqMi)} Manhattans
                    </span>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </main>
    </>
  );
}
