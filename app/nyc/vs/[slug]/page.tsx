import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Burst from "@/components/Burst";
import SiteHeader from "@/components/SiteHeader";
import SizeDiagram from "@/components/SizeDiagram";
import { loadCities, loadNycShapes, relatedCities } from "@/lib/cities.server";
import { faqs, paragraphs } from "@/lib/facts";
import { compare, formatArea, formatCount, formatDensity } from "@/lib/format";
import { displayName, placeSlug, STATE_NAMES } from "@/lib/places";

export const dynamicParams = false;

export function generateStaticParams() {
  return loadCities().map((c) => ({ slug: c.slug }));
}

function load(slug: string) {
  const city = loadCities().find((c) => c.slug === slug);
  if (!city) notFound();
  // compare() appends ", ST" itself, so it gets the bare name; everything else uses the
  // label, which carries the state only where the name is shared.
  return { city, name: city.label, bare: displayName(city), shapes: loadNycShapes() };
}

export async function generateMetadata({
  params,
}: PageProps<"/nyc/vs/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const { city, name, bare, shapes } = load(slug);
  const { headline } = compare(shapes.manhattan, { ...city, name: bare });
  const title = `Is ${name} bigger than Manhattan? Size, population and density compared`;
  const description = `${headline} See ${name}, ${city.state} and New York City compared at true scale.`;
  const url = `/nyc/vs/${slug}/`;
  const image = { url: `/og/vs/${slug}.png`, width: 1200, height: 630, alt: title };
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: "As Big As",
      type: "article",
      locale: "en_US",
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

export default async function CityPage({ params }: PageProps<"/nyc/vs/[slug]">) {
  const { slug } = await params;
  const { city, name, bare, shapes } = load(slug);
  const place = { ...city, name: bare };
  const c = compare(shapes.manhattan, place);
  const facts = { name, state: city.state, areaSqMi: city.areaSqMi, population: city.population };
  const faq = faqs(facts, shapes.manhattan, shapes.all);
  const related = relatedCities(city, loadCities());
  const live = `/nyc/?shape=manhattan&at=${city.lat.toFixed(4)},${city.lng.toFixed(4)}&place=${placeSlug(city)}`;
  const stateName = STATE_NAMES[city.state] ?? city.state;

  const rows = [
    ...shapes.boroughs.map((s) => ({ ...s, highlight: false })),
    { ...shapes.all, name: "All of NYC", highlight: false },
    { id: "city", name: `${bare}, ${city.state}`, areaSqMi: city.areaSqMi, population: city.population, highlight: true },
  ];

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faq.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "As Big As", item: "https://asbigas.com/nyc/" },
        { "@type": "ListItem", position: 2, name: "NYC vs every city", item: "https://asbigas.com/nyc/vs/" },
        { "@type": "ListItem", position: 3, name: `${name} vs Manhattan`, item: `https://asbigas.com/nyc/vs/${slug}/` },
      ],
    },
  ];

  return (
    <>
      <SiteHeader />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-6 sm:px-6">
        <nav aria-label="Breadcrumb" className="text-xs font-semibold text-neutral-600">
          <Link href="/nyc/" className="underline">As Big As</Link>
          {" › "}
          <Link href="/nyc/vs/" className="underline">NYC vs every city</Link>
          {" › "}
          <span>{name}</span>
        </nav>

        <h1 className="mt-3 font-display text-4xl uppercase leading-[0.95] sm:text-6xl">
          Is {name} bigger than Manhattan?
        </h1>

        <div className="mt-5 flex items-center gap-4 border-[3px] border-ink bg-extra p-4 text-white shadow-[6px_6px_0_var(--color-ink)]">
          <Burst size={96} fill="var(--color-taxi)">
            <span className="text-[26px] text-ink">{c.stamp.top}</span>
            <span className="text-[13px] text-ink">{c.stamp.bottom}</span>
          </Burst>
          <p className="font-display text-2xl uppercase leading-tight sm:text-3xl">{c.splash}</p>
        </div>

        <p className="mt-6 text-lg font-bold leading-snug">{c.headline}</p>

        <Link
          href={live}
          className="mt-5 inline-block border-[3px] border-ink bg-taxi px-5 py-3 text-base font-extrabold shadow-[4px_4px_0_var(--color-ink)]"
        >
          Drop Manhattan on {name} →
        </Link>

        <section className="mt-10">
          <h2 className="font-display text-2xl uppercase">{name} and Manhattan, to scale</h2>
          <div className="mt-3 border-[3px] border-ink bg-white p-4">
            <SizeDiagram manhattan={shapes.manhattan} cityName={name} cityAreaSqMi={city.areaSqMi} />
          </div>
        </section>

        <section className="mt-10">
          <h2 className="font-display text-2xl uppercase">The short version</h2>
          {paragraphs(facts, shapes.manhattan, shapes.all).map((p) => (
            <p key={p} className="mt-3 leading-relaxed">{p}</p>
          ))}
        </section>

        <section className="mt-10">
          <h2 className="font-display text-2xl uppercase">{name} vs every borough</h2>
          <div className="mt-3 overflow-x-auto border-[3px] border-ink bg-white">
            <table className="w-full min-w-[30rem] text-left text-sm">
              <thead className="bg-ink text-taxi">
                <tr>
                  <th scope="col" className="px-3 py-2 font-extrabold">Place</th>
                  <th scope="col" className="px-3 py-2 text-right font-extrabold">Land area</th>
                  <th scope="col" className="px-3 py-2 text-right font-extrabold">People</th>
                  <th scope="col" className="px-3 py-2 text-right font-extrabold">Per sq mi</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {rows.map((r) => (
                  <tr key={r.id} className={r.highlight ? "bg-taxi font-bold" : "border-t border-neutral-200"}>
                    <th scope="row" className="px-3 py-2 font-semibold">{r.name}</th>
                    <td className="px-3 py-2 text-right">{formatArea(r.areaSqMi)}</td>
                    <td className="px-3 py-2 text-right">{formatCount(r.population)}</td>
                    <td className="px-3 py-2 text-right">{formatDensity(r.population, r.areaSqMi)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-10">
          <h2 className="font-display text-2xl uppercase">Questions people ask</h2>
          <dl className="mt-3 space-y-4">
            {faq.map((f) => (
              <div key={f.q}>
                <dt className="font-bold">{f.q}</dt>
                <dd className="mt-1 leading-relaxed text-neutral-800">{f.a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-10">
          <h2 className="font-display text-2xl uppercase">Compare another city</h2>
          <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {related.map((r) => (
              <li key={r.slug}>
                <Link
                  href={`/nyc/vs/${r.slug}/`}
                  className="block border-2 border-ink bg-white px-3 py-2 text-sm font-bold hover:bg-taxi"
                >
                  {r.label.includes(",") ? r.label : `${r.label}, ${r.state}`}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm">
            <Link href="/nyc/vs/" className="font-bold underline">
              See every city compared with New York
            </Link>
            {", or "}
            <Link href={`/nyc/vs/#${city.state.toLowerCase()}`} className="font-bold underline">
              more cities in {stateName}
            </Link>
            .
          </p>
        </section>

        <p className="mt-12 text-xs leading-relaxed text-neutral-600">
          Land area and 2024 population estimates: U.S. Census Bureau. NYC borough boundaries:
          NYC Department of City Planning. Areas are land only, so rivers and bays don&apos;t count. Something look wrong?{" "}
          <Link href="/contact/" className="underline">
            Tell us
          </Link>
          .
        </p>
      </main>
    </>
  );
}
