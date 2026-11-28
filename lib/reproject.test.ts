import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import area from "@turf/area";
import turfDistance from "@turf/distance";
import turfBearing from "@turf/bearing";
import turfDestination from "@turf/destination";
import type { Feature, MultiPolygon, Polygon } from "geojson";
import {
  forwardGeodesic,
  inverseGeodesic,
  reanchor,
  toPolarShape,
  type LngLat,
} from "./reproject";

const M2_PER_SQMI = 2589988.110336;

const boroughs = JSON.parse(
  fs.readFileSync(
    path.join(process.cwd(), "public/data/boroughs.geojson"),
    "utf8",
  ),
) as { features: Feature<Polygon | MultiPolygon, { id: string; anchor: LngLat }>[] };

const manhattan = boroughs.features.find((f) => f.properties.id === "manhattan")!;
const ANCHOR = manhattan.properties.anchor;

const sqMi = (geom: MultiPolygon) =>
  area({ type: "Feature", geometry: geom, properties: {} }) / M2_PER_SQMI;

function everyVertex(geom: MultiPolygon): LngLat[] {
  return geom.coordinates.flatMap((rings) =>
    rings.flatMap((ring) => ring.map((p) => [p[0], p[1]] as LngLat)),
  );
}

describe("geodesic primitives", () => {
  // Our hand-rolled spherical geodesics run in the drag loop, where allocating a Turf
  // feature per vertex per frame would be wasteful. They must nonetheless agree with
  // Turf, which is the reference the rest of the app's area maths is built on.
  it("agrees with Turf on distance and bearing", () => {
    const from: LngLat = [-73.9712, 40.7831];
    for (const to of [
      [-79.8136, 35.7079], // Asheboro, NC
      [-73.5, 41.2], // nearby
      [18.0686, 59.3293], // Stockholm
      [0, 0], // Gulf of Guinea
    ] as LngLat[]) {
      const [dist, brng] = inverseGeodesic(from, to);
      expect(dist).toBeCloseTo(turfDistance(from, to), 6);
      expect(brng).toBeCloseTo(turfBearing(from, to), 9);
    }
  });

  it("agrees with Turf on the forward solution", () => {
    const origin: LngLat = [-79.8136, 35.7079];
    for (const [dist, brng] of [
      [10, 0],
      [10, 90],
      [42.7, -133.5],
      [500, 200],
    ]) {
      const out: number[] = [0, 0];
      forwardGeodesic(origin, dist, brng, out);
      const ref = turfDestination(origin, dist, brng).geometry.coordinates;
      expect(out[0]).toBeCloseTo(ref[0], 9);
      expect(out[1]).toBeCloseTo(ref[1], 9);
    }
  });

  it("round-trips: forward then inverse recovers the input", () => {
    const origin: LngLat = [-73.9712, 40.7831];
    const out: number[] = [0, 0];
    forwardGeodesic(origin, 12.5, 47.25, out);
    const [dist, brng] = inverseGeodesic(origin, [out[0], out[1]]);
    expect(dist).toBeCloseTo(12.5, 9);
    expect(brng).toBeCloseTo(47.25, 9);
  });
});

describe("reanchor", () => {
  const polar = toPolarShape(manhattan.geometry, ANCHOR);

  it("is the identity when re-anchored onto its own anchor", () => {
    // The test that matters most: drop Manhattan back on Manhattan and it must land
    // exactly on itself. Any drift here is drift everywhere.
    const result = reanchor(polar, ANCHOR);
    const before = everyVertex(
      manhattan.geometry.type === "Polygon"
        ? { type: "MultiPolygon", coordinates: [manhattan.geometry.coordinates] }
        : manhattan.geometry,
    );
    const after = everyVertex(result);

    expect(after).toHaveLength(before.length);
    for (let i = 0; i < before.length; i++) {
      // 1e-7 degrees is roughly a centimetre — far below the precision we store.
      expect(after[i][0]).toBeCloseTo(before[i][0], 7);
      expect(after[i][1]).toBeCloseTo(before[i][1], 7);
    }
  });

  it("covers the same ground area at any latitude", () => {
    // The whole point of the app. Mercator will render these at wildly different
    // on-screen sizes; the real footprint must not change.
    const baseline = sqMi(reanchor(polar, ANCHOR));
    expect(baseline).toBeGreaterThan(22);
    expect(baseline).toBeLessThan(23);

    const destinations: [string, LngLat][] = [
      ["equator", [0, 0]],
      ["Asheboro, NC", [-79.8136, 35.7079]],
      ["Stockholm", [18.0686, 59.3293]],
      ["Utqiagvik, AK", [-156.7886, 71.2906]],
      ["southern hemisphere", [-58.3816, -34.6037]],
    ];

    for (const [label, dest] of destinations) {
      const moved = sqMi(reanchor(polar, dest));
      const errPct = Math.abs((moved - baseline) / baseline) * 100;
      expect(errPct, `${label} drifted ${errPct.toFixed(4)}%`).toBeLessThan(0.05);
    }
  });

  it("preserves area under rotation and wraps cleanly at 360°", () => {
    const baseline = sqMi(reanchor(polar, ANCHOR));
    for (const rot of [15, 90, 180, 271.5]) {
      const rotated = sqMi(reanchor(polar, ANCHOR, rot));
      expect(Math.abs((rotated - baseline) / baseline) * 100).toBeLessThan(0.05);
    }

    const full = everyVertex(reanchor(polar, ANCHOR, 360));
    const none = everyVertex(reanchor(polar, ANCHOR, 0));
    for (let i = 0; i < none.length; i++) {
      expect(full[i][0]).toBeCloseTo(none[i][0], 9);
      expect(full[i][1]).toBeCloseTo(none[i][1], 9);
    }
  });

  it("keeps every ring closed", () => {
    for (const rings of reanchor(polar, [-79.8136, 35.7079], 33).coordinates) {
      for (const ring of rings) {
        expect(ring[0]).toEqual(ring[ring.length - 1]);
      }
    }
  });

  it("normalises longitude when dragged across the antimeridian", () => {
    for (const vertex of everyVertex(reanchor(polar, [179.9, 0]))) {
      expect(vertex[0]).toBeGreaterThanOrEqual(-180);
      expect(vertex[0]).toBeLessThanOrEqual(180);
    }
  });
});
