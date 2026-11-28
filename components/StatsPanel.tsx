"use client";

import type { Place } from "@/lib/gazetteer";
import type { ShapeStats } from "@/lib/shapes";
import {
  formatArea,
  formatCount,
  formatDensity,
  stackingLine,
  type Comparison,
} from "@/lib/format";
import Burst from "./Burst";

interface Props {
  shape: ShapeStats;
  place: Place | null;
  comparison: Comparison | null;
  popUnder: number | null;
  /** Phones only: whether the bottom sheet is pulled up. Ignored from `sm` up. */
  expanded: boolean;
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
      <span className="text-right text-sm font-semibold tabular-nums">{left}</span>
      <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-neutral-600">
        {label}
      </span>
      <span className="text-sm font-semibold tabular-nums">{right}</span>
    </div>
  );
}

export default function StatsPanel({
  shape,
  place,
  comparison,
  popUnder,
  expanded,
}: Props) {
  const stacking = place ? stackingLine(shape, place) : null;
  const more = expanded ? "" : "hidden sm:block";

  return (
    <div className="space-y-3">
      {comparison ? (
        <div className="flex items-start gap-3">
          <Burst size={92} className="mt-1">
            <span className="text-[26px] text-white">{comparison.stamp.top}</span>
            <span className="text-[13px] text-white">{comparison.stamp.bottom}</span>
          </Burst>
          <div>
            <p className="text-[15px] font-bold leading-snug">{comparison.headline}</p>
            {stacking && (
              <p className="mt-1 text-[13px] font-semibold leading-snug text-extra">
                {stacking}
              </p>
            )}
          </div>
        </div>
      ) : (
        <p className="text-[13px] leading-snug text-neutral-700">
          Search a town, or just drag the shape anywhere on the map. It&apos;s your
          planet now.
        </p>
      )}

      {place && (
        <div className={`${more} border-2 border-ink bg-newsprint px-3 py-2`}>
          <div className="grid grid-cols-[1fr_auto_1fr] gap-2 pb-1">
            <span className="truncate text-right font-display text-base uppercase">
              {shape.name}
            </span>
            <span className="font-display text-base text-extra">vs</span>
            <span className="truncate font-display text-base uppercase">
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
      <div className={`${more} bg-ink px-3 py-2 text-white`}>
        <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-taxi">
          Currently sitting on
        </p>
        <p className="font-display text-2xl tabular-nums">
          {popUnder === null ? (
            <span className="text-neutral-400">…</span>
          ) : (
            <>≈ {formatCount(popUnder)} people</>
          )}
        </p>
      </div>
    </div>
  );
}
