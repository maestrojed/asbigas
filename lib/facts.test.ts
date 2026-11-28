import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadCities, loadNycShapes, relatedCities } from "./cities.server";
import { faqs, paragraphs } from "./facts";
import { displayName, pageSlug } from "./places";

const shapes = loadNycShapes();
const cities = loadCities();
const city = (slug: string) => {
  const c = cities.find((x) => x.slug === slug);
  if (!c) throw new Error(`no city ${slug}`);
  return { name: displayName(c), state: c.state, areaSqMi: c.areaSqMi, population: c.population };
};

describe("comparison page set", () => {
  it("covers every US city over 100k except New York itself, with unique slugs", () => {
    expect(cities.length).toBe(341);
    expect(cities.some((c) => c.slug === "new-york-ny")).toBe(false);
    expect(new Set(cities.map((c) => c.slug)).size).toBe(cities.length);
  });

  it("uses the names people search for, not the Census legal names", () => {
    expect(cities.some((c) => c.slug === "nashville-tn")).toBe(true);
    expect(displayName({ name: "Indianapolis city (balance)", state: "IN" })).toBe("Indianapolis");
    expect(pageSlug({ name: "San Buenaventura (Ventura)", state: "CA" })).toBe("ventura-ca");
  });

  it("adds the state only when another city shares the name", () => {
    expect(cities.find((c) => c.slug === "springfield-ma")!.label).toBe("Springfield, MA");
    expect(cities.find((c) => c.slug === "chicago-il")!.label).toBe("Chicago");
  });

  it("links six other cities, same state first", () => {
    const fresno = cities.find((c) => c.slug === "fresno-ca")!;
    const related = relatedCities(fresno, cities);
    expect(related).toHaveLength(6);
    expect(related.slice(0, 3).every((c) => c.state === "CA")).toBe(true);
    expect(related.some((c) => c.slug === "fresno-ca")).toBe(false);
  });
});

describe("facts and FAQ", () => {
  it("states the numbers plainly for a big city", () => {
    const text = paragraphs(city("chicago-il"), shapes.manhattan, shapes.all).join(" ");
    expect(text).toContain("You could fit about 10 Manhattans inside it");
    expect(text).toContain("New York City is 1.3× the size of Chicago");
  });

  it("says a small city fits inside Manhattan", () => {
    const small = cities.find((c) => c.areaSqMi < shapes.manhattan.areaSqMi * 0.9)!;
    const [first] = faqs(city(small.slug), shapes.manhattan, shapes.all);
    expect(first.a).toMatch(/^Less than one/);
  });

  it("never leaves a template hole or a NaN on any page", () => {
    for (const c of cities) {
      const s = city(c.slug);
      const text = [
        ...paragraphs(s, shapes.manhattan, shapes.all),
        ...faqs(s, shapes.manhattan, shapes.all).flatMap((f) => [f.q, f.a]),
      ].join(" ");
      expect(text).not.toMatch(/[{}]|NaN|undefined|Infinity/);
    }
  });

  it("agrees with the data file the live tool uses", () => {
    const raw = JSON.parse(readFileSync(join(process.cwd(), "public/data/boroughs.geojson"), "utf8"));
    expect(shapes.all.population).toBe(raw.combined.population);
  });
});
