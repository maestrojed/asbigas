import type { MultiPolygon } from "geojson";

/**
 * Manhattan's real outline beside a circle with the city's land area, drawn to the same
 * scale. We have no city boundaries (the gazetteer carries a centre point and an area),
 * so the circle is honest about that: it is labelled as an area, not a map.
 *
 * Rendered at build time as plain SVG: no map tiles, no script, readable by anything.
 */

const MI_PER_DEG_LAT = 69.05;

interface Props {
  manhattan: { geometry: MultiPolygon; anchor: [number, number]; areaSqMi: number };
  cityName: string;
  cityAreaSqMi: number;
}

export default function SizeDiagram({ manhattan, cityName, cityAreaSqMi }: Props) {
  const [lng0, lat0] = manhattan.anchor;
  const kx = MI_PER_DEG_LAT * Math.cos((lat0 * Math.PI) / 180);

  // Project to miles around the anchor; y grows downward as SVG expects.
  const rings = manhattan.geometry.coordinates.flatMap((poly) =>
    poly.map((ring) => ring.map(([lng, lat]) => [(lng - lng0) * kx, -(lat - lat0) * MI_PER_DEG_LAT])),
  );
  const xs = rings.flat().map((p) => p[0]);
  const ys = rings.flat().map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const manW = maxX - minX;
  const manH = maxY - minY;

  const r = Math.sqrt(cityAreaSqMi / Math.PI);
  const gap = Math.max(1.5, 0.25 * Math.max(manH, 2 * r));
  const h = Math.max(manH, 2 * r);
  const w = manW + gap + 2 * r;
  const pad = h * 0.06;
  const labelH = h * 0.14;

  // Manhattan sits on the left, both shapes share a baseline at the bottom.
  const ox = -minX;
  const oy = h - maxY;
  const path = rings
    .map((ring) => "M" + ring.map(([x, y]) => `${(x + ox).toFixed(3)},${(y + oy).toFixed(3)}`).join("L") + "Z")
    .join("");
  const cx = manW + gap + r;
  const cy = h - r;
  const font = h * 0.07;

  return (
    <figure className="m-0">
      <svg
        viewBox={`${-pad} ${-pad} ${w + 2 * pad} ${h + labelH + 2 * pad}`}
        role="img"
        aria-label={`Manhattan's outline next to a circle the size of ${cityName}, drawn to the same scale`}
        className="h-auto max-h-[26rem] w-full"
      >
        <path d={path} fill="#ffd100" stroke="#111111" strokeWidth={h * 0.006} fillRule="evenodd" />
        <circle cx={cx} cy={cy} r={r} fill="#e4002b" fillOpacity={0.85} stroke="#111111" strokeWidth={h * 0.006} />
        <text x={manW / 2} y={h + labelH * 0.7} textAnchor="middle" fontSize={font} fontFamily="var(--font-anton), Impact, sans-serif">
          MANHATTAN
        </text>
        <text x={cx} y={h + labelH * 0.7} textAnchor="middle" fontSize={font} fontFamily="var(--font-anton), Impact, sans-serif">
          {cityName.toUpperCase()}
        </text>
      </svg>
      <figcaption className="mt-2 text-xs text-neutral-600">
        Drawn to scale. Manhattan is its real outline ({manhattan.areaSqMi.toFixed(1)} sq mi);{" "}
        {cityName} is shown as a circle with the same land area ({cityAreaSqMi.toFixed(1)} sq mi),
        not its real shape.
      </figcaption>
    </figure>
  );
}
