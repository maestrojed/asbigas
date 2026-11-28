import KDBush from "kdbush";
import type { MultiPolygon } from "geojson";

/**
 * Estimates how many people live under an arbitrary shape, anywhere in the US.
 *
 * Backed by ~241,000 Census block-group centres of population. Each point is a
 * population-weighted centroid, so a plain point-in-polygon test is the right estimator
 * rather than a rough one — the point sits where the people are, not in the geometric
 * middle of an empty county.
 *
 * The result is still an estimate and the UI always presents it as one. A Manhattan-sized
 * footprint over a small town covers a few dozen block groups, so edge effects are on the
 * order of a few percent.
 */
export interface PopulationIndex {
  /** Flat [lat, lng, population] triples. */
  data: Float32Array;
  index: KDBush;
  count: number;
}

let cache: Promise<PopulationIndex> | null = null;

/** Split out from the fetch so tests can build an index straight from a local file. */
export function buildIndex(data: Float32Array): PopulationIndex {
  const count = data.length / 3;
  // Indexed as (lng, lat) so range queries take a geographic bounding box directly.
  const index = new KDBush(count);
  for (let i = 0; i < count; i++) index.add(data[i * 3 + 1], data[i * 3]);
  index.finish();
  return { data, index, count };
}

export function loadPopulationIndex(): Promise<PopulationIndex> {
  cache ??= (async () => {
    const res = await fetch("/data/us-blockgroups.bin");
    if (!res.ok) throw new Error(`us-blockgroups.bin: ${res.status}`);
    return buildIndex(new Float32Array(await res.arrayBuffer()));
  })();
  return cache;
}

function bbox(geometry: MultiPolygon): [number, number, number, number] {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const rings of geometry.coordinates)
    for (const ring of rings)
      for (const [x, y] of ring) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
  return [minX, minY, maxX, maxY];
}

/** Ray-casting test against a single ring, operating directly on the coordinate array. */
function inRing(ring: number[][], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function inMultiPolygon(geometry: MultiPolygon, x: number, y: number): boolean {
  for (const rings of geometry.coordinates) {
    if (!inRing(rings[0], x, y)) continue;
    let inHole = false;
    for (let h = 1; h < rings.length; h++) {
      if (inRing(rings[h], x, y)) { inHole = true; break; }
    }
    if (!inHole) return true;
  }
  return false;
}

/**
 * Sum the population of every block group whose centre falls inside `geometry`.
 * Cheap enough to run on every drag frame: the bounding-box query narrows ~241,000
 * points to a few dozen before any polygon test happens.
 */
export function populationUnder(idx: PopulationIndex, geometry: MultiPolygon): number {
  const [minX, minY, maxX, maxY] = bbox(geometry);
  const candidates = idx.index.range(minX, minY, maxX, maxY);

  let total = 0;
  for (const i of candidates) {
    if (inMultiPolygon(geometry, idx.data[i * 3 + 1], idx.data[i * 3])) {
      total += idx.data[i * 3 + 2];
    }
  }
  return Math.round(total);
}
