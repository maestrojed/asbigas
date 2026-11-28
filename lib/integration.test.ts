/**
 * End-to-end checks against the real shipped data files. These are the verification
 * steps from the plan, run as tests rather than as a browser checklist — they catch a
 * bad data rebuild, which is the failure mode most likely to go unnoticed.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type { Feature, MultiPolygon } from "geojson";
import { reanchor, toPolarShape, type LngLat } from "./reproject";
import { buildIndex, populationUnder } from "./population";
import { searchPlaces, type Place } from "./gazetteer";
import { compare, stackingLine } from "./format";
import type { ShapeStats } from "./shapes";

const read = (f: string) => path.join(process.cwd(), "public/data", f);

const boroughs = JSON.parse(fs.readFileSync(read("boroughs.geojson"), "utf8")) as {
  features: Feature<MultiPolygon, ShapeStats>[];
  combined: ShapeStats;
};

const placesFile = JSON.parse(fs.readFileSync(read("us-places.json"), "utf8")) as {
  places: [string, string, string, number, number, number, number | null][];
};
const places: Place[] = placesFile.places.map(
  ([name, state, kind, lat, lng, areaSqMi, population]) => ({
    name, state, kind, lat, lng, areaSqMi, population,
  }),
);

const bin = fs.readFileSync(read("us-blockgroups.bin"));
const popIndex = buildIndex(
  new Float32Array(bin.buffer, bin.byteOffset, bin.byteLength / 4),
);

const borough = (id: string) => boroughs.features.find((f) => f.properties.id === id)!;
const findPlace = (name: string, state: string) =>
  places.find((p) => p.name === name && p.state === state)!;

const ASHEBORO: LngLat = [-79.81325, 35.71377];

describe("shipped data", () => {
  it("has all five boroughs with plausible figures", () => {
    expect(boroughs.features).toHaveLength(5);
    for (const f of boroughs.features) {
      expect(f.properties.areaSqMi).toBeGreaterThan(20);
      expect(f.properties.population).toBeGreaterThan(400_000);
      expect(f.geometry.type).toBe("MultiPolygon");
    }
    expect(boroughs.combined.population).toBeGreaterThan(8_000_000);
  });

  it("indexes the national population", () => {
    let total = 0;
    for (let i = 0; i < popIndex.count; i++) total += popIndex.data[i * 3 + 2];
    // 2020 census (331.4M) plus Puerto Rico, which the source file includes.
    expect(total).toBeGreaterThan(330_000_000);
    expect(total).toBeLessThan(340_000_000);
  });
});

describe("population under the footprint", () => {
  const manhattan = borough("manhattan");
  const polar = toPolarShape(manhattan.geometry, manhattan.properties.anchor);

  it("recovers Manhattan's own population when placed on Manhattan", () => {
    // The strongest signal that the whole pipeline is wired up correctly: geometry,
    // re-projection, spatial index and point-in-polygon all have to agree.
    const here = populationUnder(popIndex, reanchor(polar, manhattan.properties.anchor));
    expect(here).toBeGreaterThan(1_500_000);
    expect(here).toBeLessThan(1_800_000);
  });

  it("reports a small-town figure over Asheboro", () => {
    const there = populationUnder(popIndex, reanchor(polar, ASHEBORO));
    expect(there).toBeGreaterThan(10_000);
    expect(there).toBeLessThan(80_000);
  });

  it("reports nobody in the mid-Atlantic", () => {
    expect(populationUnder(popIndex, reanchor(polar, [-40, 35]))).toBe(0);
  });

  it("finds more people under a bigger borough at the same spot", () => {
    const queens = borough("queens");
    const queensPolar = toPolarShape(queens.geometry, queens.properties.anchor);
    const small = populationUnder(popIndex, reanchor(polar, ASHEBORO));
    const large = populationUnder(popIndex, reanchor(queensPolar, ASHEBORO));
    expect(large).toBeGreaterThan(small);
  });
});

describe("place search", () => {
  it("finds Asheboro and matches the known figures", () => {
    const [top] = searchPlaces(places, "Asheboro, NC");
    expect(top.name).toBe("Asheboro");
    expect(top.state).toBe("NC");
    expect(top.population).toBe(27928);
  });

  it("ranks the biggest match first for an ambiguous name", () => {
    const [top] = searchPlaces(places, "Springfield");
    expect(top.population).toBeGreaterThan(100_000);
  });

  it("accepts a trailing state with or without a comma", () => {
    expect(searchPlaces(places, "asheboro nc")[0].state).toBe("NC");
    expect(searchPlaces(places, "Portland, ME")[0].state).toBe("ME");
  });
});

describe("the headline", () => {
  it("states areas precisely enough to agree with the ratio it quotes", () => {
    const { areaNote } = compare(borough("manhattan").properties, findPlace("Asheboro", "NC"));
    expect(areaNote).toBe("22.8 sq mi vs 19.5 sq mi");
  });

  it("tells the Manhattan/Asheboro story", () => {
    const { headline } = compare(borough("manhattan").properties, findPlace("Asheboro", "NC"));
    expect(headline).toMatch(/^Manhattan is 1\.2× the size of Asheboro, NC, but holds 59× the people\.$/);
  });

  it("flips the subject when the town is the larger one", () => {
    const { headline } = compare(borough("manhattan").properties, findPlace("Houston", "TX"));
    expect(headline).toBe(
      "Houston, TX is 28× the size of Manhattan, but holds only 1.4× the people.",
    );
  });

  it("says \"and\" when area and population scale together", () => {
    // Staten Island and Chicago have densities within a factor of two, so the bigger
    // place simply holds proportionally more people. Nothing surprising to flag.
    const { headline } = compare(borough("staten-island").properties, findPlace("Chicago", "IL"));
    expect(headline).toContain(", and ");
  });

  it("says \"but\" when more ground buys no more people", () => {
    // Chicago covers 3.3x Brooklyn's ground and holds the same number of people. That
    // gap is exactly what the app exists to surface.
    const { headline } = compare(borough("brooklyn").properties, findPlace("Chicago", "IL"));
    expect(headline).toBe(
      "Chicago, IL is 3.3× the size of Brooklyn, but holds about the same number of people.",
    );
  });

  it("gives a small, crowded match a splash about NYC and a 'fits inside' stamp", () => {
    const c = compare(borough("manhattan").properties, findPlace("Asheboro", "NC"));
    expect(c.splash).toMatch(/Manhattan/);
    expect(c.splash).toMatch(/Asheboro/);
    expect(c.stamp).toEqual({ top: "Fits", bottom: "inside!" });
  });

  it("gives a sprawling town the bigger stamp and a splash about the town", () => {
    const c = compare(borough("manhattan").properties, findPlace("Houston", "TX"));
    expect(c.stamp).toEqual({ top: "28×", bottom: "Bigger!" });
    expect(c.splash).toMatch(/Houston/);
  });

  it("picks the same splash every time for the same pair, so shared links agree", () => {
    const a = compare(borough("brooklyn").properties, findPlace("Chicago", "IL"));
    const b = compare(borough("brooklyn").properties, findPlace("Chicago", "IL"));
    expect(a.splash).toBe(b.splash);
    expect(a.splash).not.toMatch(/[{}]/);
  });

  it("only offers the stacking line when the footprints really do match", () => {
    expect(stackingLine(borough("manhattan").properties, findPlace("Asheboro", "NC")))
      .toMatch(/stacked 59 deep/);
    expect(stackingLine(borough("manhattan").properties, findPlace("Houston", "TX")))
      .toBeNull();
  });
});
