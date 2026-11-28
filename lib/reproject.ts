/**
 * Re-anchoring a geographic shape to a new location without lying about its size.
 *
 * The naive approach — copy the shape's screen pixels and paste them elsewhere — is
 * wrong, because Web Mercator inflates everything by 1/cos(latitude). Manhattan sits at
 * ~40.78°N; pasted at Asheboro's ~35.71°N it would render about 7% too large, and
 * dropped on Stockholm it would be off by more than 50%.
 *
 * Instead we treat the outline as real ground geometry. Each vertex is stored as a
 * great-circle distance and initial bearing from the shape's anchor point (an azimuthal
 * equidistant framing). To move the shape, we re-plant those same ground offsets at the
 * destination. Distances from the anchor are preserved exactly at any latitude, so the
 * footprint covers the same amount of actual earth wherever you put it.
 *
 * MapLibre then renders the result in Mercator, which makes it *look* bigger near the
 * poles. That is correct and intended: it is what Mercator genuinely does to real area.
 *
 * We use a spherical earth model (the same one Turf uses) rather than the WGS84
 * ellipsoid. Both directions of the transform use it consistently, so the shape stays
 * self-consistent; the absolute error against ellipsoidal ground truth is well under the
 * precision this app reports.
 */

import type { MultiPolygon, Polygon, Position } from "geojson";

/** Mean earth radius in km — matches @turf/helpers' earthRadius (6371008.8 m). */
const EARTH_RADIUS_KM = 6371.0088;
const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

export type LngLat = [number, number];

/**
 * A shape pre-converted to polar (distance, bearing) offsets from its anchor.
 *
 * The conversion only depends on the source geometry, so it is done once at load time.
 * Dragging then costs one forward-geodesic per vertex per frame, which keeps a
 * ~2000-vertex borough outline comfortably inside a 16ms frame budget.
 */
export interface PolarShape {
  anchor: LngLat;
  /** polygons[p][r] = interleaved [distKm, bearingDeg, distKm, bearingDeg, ...] */
  polygons: Float64Array[][];
}

/** Great-circle distance (km) and initial bearing (deg) from `from` to `to`. */
export function inverseGeodesic(from: LngLat, to: LngLat): [number, number] {
  const phi1 = from[1] * DEG;
  const phi2 = to[1] * DEG;
  const dPhi = phi2 - phi1;
  const dLambda = (to[0] - from[0]) * DEG;

  const sinDPhi = Math.sin(dPhi / 2);
  const sinDLambda = Math.sin(dLambda / 2);
  const a =
    sinDPhi * sinDPhi +
    Math.cos(phi1) * Math.cos(phi2) * sinDLambda * sinDLambda;
  const dist = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * EARTH_RADIUS_KM;

  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  const brng = Math.atan2(y, x) * RAD;

  return [dist, brng];
}

/**
 * The point reached by travelling `distKm` from `origin` along initial bearing
 * `bearingDeg`. Writes into `out` to avoid allocating in the drag loop.
 */
export function forwardGeodesic(
  origin: LngLat,
  distKm: number,
  bearingDeg: number,
  out: Position,
): void {
  const delta = distKm / EARTH_RADIUS_KM;
  const theta = bearingDeg * DEG;
  const phi1 = origin[1] * DEG;
  const lambda1 = origin[0] * DEG;

  const sinPhi1 = Math.sin(phi1);
  const cosPhi1 = Math.cos(phi1);
  const sinDelta = Math.sin(delta);
  const cosDelta = Math.cos(delta);

  const sinPhi2 = sinPhi1 * cosDelta + cosPhi1 * sinDelta * Math.cos(theta);
  const phi2 = Math.asin(sinPhi2);
  const lambda2 =
    lambda1 +
    Math.atan2(
      Math.sin(theta) * sinDelta * cosPhi1,
      cosDelta - sinPhi1 * sinPhi2,
    );

  // Normalise longitude to [-180, 180] so shapes dragged across the antimeridian
  // produce coordinates MapLibre can still place.
  out[0] = ((lambda2 * RAD + 540) % 360) - 180;
  out[1] = phi2 * RAD;
}

/** Normalise a Polygon or MultiPolygon to MultiPolygon coordinates. */
function toMultiPolygonCoords(geometry: Polygon | MultiPolygon): Position[][][] {
  return geometry.type === "Polygon"
    ? [geometry.coordinates]
    : geometry.coordinates;
}

/**
 * Convert a shape into anchor-relative polar offsets. Call once per shape, not per frame.
 */
export function toPolarShape(
  geometry: Polygon | MultiPolygon,
  anchor: LngLat,
): PolarShape {
  const polygons = toMultiPolygonCoords(geometry).map((rings) =>
    rings.map((ring) => {
      const polar = new Float64Array(ring.length * 2);
      for (let i = 0; i < ring.length; i++) {
        const [dist, brng] = inverseGeodesic(anchor, [
          ring[i][0],
          ring[i][1],
        ]);
        polar[i * 2] = dist;
        polar[i * 2 + 1] = brng;
      }
      return polar;
    }),
  );

  return { anchor, polygons };
}

/**
 * Plant the shape's ground offsets at `dest`, optionally rotated clockwise by
 * `rotationDeg` about the anchor. Returns a fresh MultiPolygon ready for `setData`.
 */
export function reanchor(
  shape: PolarShape,
  dest: LngLat,
  rotationDeg = 0,
): MultiPolygon {
  const coordinates = shape.polygons.map((rings) =>
    rings.map((polar) => {
      const count = polar.length / 2;
      const ring: Position[] = new Array(count);
      for (let i = 0; i < count; i++) {
        const point: Position = [0, 0];
        forwardGeodesic(dest, polar[i * 2], polar[i * 2 + 1] + rotationDeg, point);
        ring[i] = point;
      }
      // Rings must close exactly; floating-point drift can otherwise leave a hairline
      // gap that some renderers and turf's area calculation object to.
      ring[count - 1] = [ring[0][0], ring[0][1]];
      return ring;
    }),
  );

  return { type: "MultiPolygon", coordinates };
}
