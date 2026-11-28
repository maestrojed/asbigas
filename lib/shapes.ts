import type { Feature, MultiPolygon } from "geojson";
import { toPolarShape, type LngLat, type PolarShape } from "./reproject";

export interface ShapeStats {
  id: string;
  name: string;
  areaSqMi: number;
  population: number;
  anchor: LngLat;
}

export interface Shape extends ShapeStats {
  geometry: MultiPolygon;
  polar: PolarShape;
}

interface BoroughsFile {
  features: Feature<MultiPolygon, ShapeStats>[];
  combined: ShapeStats;
}

let cache: Promise<Shape[]> | null = null;

/**
 * Loads the borough outlines and pre-converts each to anchor-relative polar offsets.
 * That conversion is the expensive half of re-projection, and it only depends on the
 * source geometry — doing it once here keeps dragging to a single cheap pass per frame.
 */
export function loadShapes(): Promise<Shape[]> {
  cache ??= (async () => {
    const res = await fetch("/data/boroughs.geojson");
    if (!res.ok) throw new Error(`boroughs.geojson: ${res.status}`);
    const file: BoroughsFile = await res.json();

    const shapes: Shape[] = file.features.map((f) => ({
      ...f.properties,
      geometry: f.geometry,
      polar: toPolarShape(f.geometry, f.properties.anchor),
    }));

    // "All five" is assembled here rather than shipped, so the 200KB of coordinates
    // isn't duplicated in the payload. The boroughs don't overlap, so concatenating
    // their polygons is exactly their union.
    const combinedGeometry: MultiPolygon = {
      type: "MultiPolygon",
      coordinates: shapes.flatMap((s) => s.geometry.coordinates),
    };
    shapes.push({
      ...file.combined,
      geometry: combinedGeometry,
      polar: toPolarShape(combinedGeometry, file.combined.anchor),
    });

    return shapes;
  })();
  return cache;
}
