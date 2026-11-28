/**
 * Client-side place search over the full US gazetteer.
 *
 * This exists instead of a geocoding API. ~32,000 places is small enough to scan on
 * every keystroke (well under a millisecond), which means search is instant, private,
 * works offline, has no key to leak, no rate limit to hit, and no bill attached to
 * traffic. The same records carry the land area and population the comparison needs.
 */

export interface Place {
  name: string;
  state: string;
  kind: string;
  lat: number;
  lng: number;
  areaSqMi: number;
  /** Null for census-designated places, which get no annual population estimate. */
  population: number | null;
}

type PlaceRow = [string, string, string, number, number, number, number | null];

let cache: Promise<Place[]> | null = null;

export function loadPlaces(): Promise<Place[]> {
  cache ??= (async () => {
    const res = await fetch("/data/us-places.json");
    if (!res.ok) throw new Error(`us-places.json: ${res.status}`);
    const file: { places: PlaceRow[] } = await res.json();
    // Already sorted largest-population-first by the build script, so scans that stop
    // early naturally surface the place a person is most likely to have meant.
    return file.places.map(([name, state, kind, lat, lng, areaSqMi, population]) => ({
      name, state, kind, lat, lng, areaSqMi, population,
    }));
  })();
  return cache;
}

const normalise = (s: string) => s.toLowerCase().replace(/[.'’]/g, "").trim();

/**
 * Split a trailing state out of the query, so "Asheboro, NC" and "asheboro nc" both
 * narrow to North Carolina instead of returning every Asheboro-alike in the country.
 */
function parseQuery(raw: string): { name: string; state: string | null } {
  const q = normalise(raw);
  const comma = q.lastIndexOf(",");
  if (comma > 0) {
    const tail = q.slice(comma + 1).trim();
    if (tail.length === 2) return { name: q.slice(0, comma).trim(), state: tail.toUpperCase() };
  }
  const words = q.split(/\s+/);
  if (words.length > 1 && words[words.length - 1].length === 2) {
    return {
      name: words.slice(0, -1).join(" "),
      state: words[words.length - 1].toUpperCase(),
    };
  }
  return { name: q, state: null };
}

export function searchPlaces(places: Place[], raw: string, limit = 8): Place[] {
  const { name, state } = parseQuery(raw);
  if (name.length < 2) return [];

  // Three tiers, best first. Within a tier the input order already ranks by population,
  // so Springfield, MA beats Springfield, population 900, without extra sorting.
  const exact: Place[] = [];
  const prefix: Place[] = [];
  const substring: Place[] = [];

  for (const p of places) {
    if (state && p.state !== state) continue;
    const n = normalise(p.name);
    if (n === name) exact.push(p);
    else if (n.startsWith(name)) prefix.push(p);
    else if (n.includes(name)) substring.push(p);
    if (exact.length >= limit) break;
  }

  return [...exact, ...prefix, ...substring].slice(0, limit);
}
