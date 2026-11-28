import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Feature, MultiPolygon } from "geojson";
import type { Place } from "./gazetteer";
import type { ShapeStats } from "./shapes";
import { displayName, pageSlug } from "./places";

/**
 * Build-time data for the comparison pages. Reads the same files the tool fetches, from
 * disk, so the static pages and the live tool can never disagree on a number.
 * Server-only: uses `fs`, never imported from a client component.
 */

/** Cities that get a comparison page. Widen to 50k once the first batch is indexed. */
export const MIN_POPULATION = 100_000;

export interface City extends Place {
  slug: string;
  population: number;
  /**
   * How the page names the city: "Chicago", but "Springfield, MA" where another city in
   * the set shares the name, so a heading never leaves you guessing which one.
   */
  label: string;
}

export interface NycShapes {
  manhattan: ShapeStats & { geometry: MultiPolygon };
  boroughs: ShapeStats[];
  all: ShapeStats;
}

const DATA = join(process.cwd(), "public", "data");

let cities: City[] | null = null;
let shapes: NycShapes | null = null;

export function loadCities(): City[] {
  if (cities) return cities;
  const file = JSON.parse(readFileSync(join(DATA, "us-places.json"), "utf8"));
  const cols: string[] = file.columns;
  cities = (file.places as unknown[][])
    .map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i]])) as unknown as Place)
    .filter(
      (p): p is Place & { population: number } =>
        p.population !== null &&
        p.population >= MIN_POPULATION &&
        !(p.name === "New York" && p.state === "NY"),
    )
    .map((p) => ({ ...p, slug: pageSlug(p), label: displayName(p) }));
  const counts = new Map<string, number>();
  for (const c of cities) counts.set(c.label, (counts.get(c.label) ?? 0) + 1);
  for (const c of cities) if (counts.get(c.label)! > 1) c.label = `${c.label}, ${c.state}`;
  return cities;
}

export function loadNycShapes(): NycShapes {
  if (shapes) return shapes;
  const file = JSON.parse(readFileSync(join(DATA, "boroughs.geojson"), "utf8"));
  const features = file.features as Feature<MultiPolygon, ShapeStats>[];
  const m = features.find((f) => f.properties.id === "manhattan")!;
  shapes = {
    manhattan: { ...m.properties, geometry: m.geometry },
    boroughs: features.map((f) => f.properties),
    all: file.combined as ShapeStats,
  };
  return shapes;
}

/**
 * Six cities to link to: up to three nearest-in-size in the same state, the rest
 * nearest-in-size nationally. Keeps every page linked into the set for crawlers, and
 * the links are ones a reader comparing Fresno might actually click.
 */
export function relatedCities(city: City, all: City[]): City[] {
  const bySize = (a: City, b: City) =>
    Math.abs(Math.log(a.population / city.population)) -
    Math.abs(Math.log(b.population / city.population));
  const others = all.filter((c) => c.slug !== city.slug);
  const sameState = others.filter((c) => c.state === city.state).sort(bySize).slice(0, 3);
  const picked = new Set(sameState.map((c) => c.slug));
  const national = others.filter((c) => !picked.has(c.slug)).sort(bySize);
  return [...sameState, ...national].slice(0, 6);
}
