"use client";

import type { Place } from "@/lib/gazetteer";
import type { ShapeStats } from "@/lib/shapes";
import {
  compare,
  formatArea,
  formatCount,
  formatDensity,
  stackingLine,
} from "@/lib/format";

interface Props {
  shape: ShapeStats;
  place: Place | null;
  popUnder: number | null;
}

function Row({
  label,
  left,
  right,
}: {
  label: string;
  left: string;
  right: string;
}) {
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-baseline gap-2 py-1">
      <span className="text-right text-sm tabular-nums text-neutral-900">{left}</span>
      <span className="text-[11px] uppercase tracking-wide text-neutral-400">{label}</span>
      <span className="text-sm tabular-nums text-neutral-900">{right}</span>
    </div>
  );
}

export default function StatsPanel({ shape, place, popUnder }: Props) {
  const comparison = place ? compare(shape, place) : null;
  const stacking = place ? stackingLine(shape, place) : null;

  return (
    <div className="space-y-3">
      {comparison ? (
        <div>
          <p className="text-[15px] font-semibold leading-snug text-neutral-900">
            {comparison.headline}
          </p>
          {stacking && (
            <p className="mt-1 text-[13px] leading-snug text-orange-700">{stacking}</p>
          )}
        </div>
      ) : (
        <p className="text-[13px] leading-snug text-neutral-500">
          Search a town, or just drag the shape anywhere on the map.
        </p>
      )}

      {place && (
        <div className="rounded-lg border border-neutral-200 bg-white/70 px-3 py-2">
          <div className="grid grid-cols-[1fr_auto_1fr] gap-2 pb-1">
            <span className="truncate text-right text-xs font-semibold text-orange-600">
              {shape.name}
            </span>
            <span />
            <span className="truncate text-xs font-semibold text-neutral-600">
              {place.name}, {place.state}
            </span>
          </div>
          <Row
            label="area"
            left={formatArea(shape.areaSqMi)}
            right={formatArea(place.areaSqMi)}
          />
          <Row
            label="people"
            left={formatCount(shape.population)}
            right={place.population === null ? "—" : formatCount(place.population)}
          />
          <Row
            label="density"
            left={formatDensity(shape.population, shape.areaSqMi)}
            right={
              place.population === null
                ? "—"
                : formatDensity(place.population, place.areaSqMi)
            }
          />
        </div>
      )}

      {/*
        Kept visually distinct from the table above, because it is a different kind of
        number: the table is exact (real municipal boundaries), this is an estimate
        sampled from block-group centres. The ≈ is not decoration.
      */}
      <div className="rounded-lg bg-neutral-900 px-3 py-2 text-white">
        <p className="text-[11px] uppercase tracking-wide text-neutral-400">
          Under the footprint right now
        </p>
        <p className="text-lg font-semibold tabular-nums">
          {popUnder === null ? (
            <span className="text-neutral-500">…</span>
          ) : (
            <>≈ {formatCount(popUnder)} people</>
          )}
        </p>
      </div>
    </div>
  );
}
