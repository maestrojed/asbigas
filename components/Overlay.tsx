"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { MultiPolygon } from "geojson";
import { loadShapes, type Shape } from "@/lib/shapes";
import { loadPlaces, type Place } from "@/lib/gazetteer";
import {
  loadPopulationIndex,
  populationUnder,
  type PopulationIndex,
} from "@/lib/population";
import type { LngLat } from "@/lib/reproject";
import PlaceSearch from "./PlaceSearch";
import ShapePicker from "./ShapePicker";
import StatsPanel from "./StatsPanel";

// MapLibre touches `window` at import time, so it must never run during SSR.
const MapCanvas = dynamic(() => import("./MapCanvas"), { ssr: false });

/**
 * Named for both platforms rather than sniffed. This component is server-rendered, so a
 * navigator check here would return "Alt" on the server and "⌥" on a Mac client and
 * desync hydration — a real bug traded for a cosmetic gain.
 */
const ALT_KEY_LABEL = "Alt / ⌥";

const slug = (p: Place) =>
  `${p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${p.state.toLowerCase()}`;

export default function Overlay() {
  const [shapes, setShapes] = useState<Shape[] | null>(null);
  const [shapeId, setShapeId] = useState("manhattan");
  const [dest, setDest] = useState<LngLat>([-73.977191, 40.780978]);
  const [rotation, setRotation] = useState(0);
  const [place, setPlace] = useState<Place | null>(null);
  const [popIndex, setPopIndex] = useState<PopulationIndex | null>(null);
  const [popUnder, setPopUnder] = useState<number | null>(null);
  const [flyTo, setFlyTo] = useState<{ center: LngLat; zoom: number } | null>(null);

  // A ref would be enough to guard the one-shot restore, but the URL-sync effect below
  // needs to re-run once restore completes, and a ref change doesn't schedule a render.
  const [restored, setRestored] = useState(false);
  const geometry = useRef<MultiPolygon | null>(null);

  const shape = useMemo(
    () => shapes?.find((s) => s.id === shapeId) ?? null,
    [shapes, shapeId],
  );

  // Shapes are small and gate the first paint, so they load first. The 2.8MB population
  // surface and 1.7MB gazetteer stream in behind it — the map is draggable before either
  // arrives, and the panels fill in when they land.
  useEffect(() => {
    loadShapes().then(setShapes).catch(console.error);
    loadPopulationIndex().then(setPopIndex).catch(console.error);
  }, []);

  // Restore shared links: ?shape=manhattan&at=35.7079,-79.8136&rot=12&place=asheboro-nc
  useEffect(() => {
    if (restored || !shapes) return;

    /* eslint-disable react-hooks/set-state-in-effect -- window.location is unavailable
       during SSR, so shared-link state can only be read after mount. Reading it in a lazy
       useState initialiser instead would desynchronise hydration. The `restored` guard
       keeps this to a single pass. */
    const params = new URLSearchParams(window.location.search);
    const s = params.get("shape");
    if (s && shapes.some((x) => x.id === s)) setShapeId(s);

    const at = params.get("at")?.split(",").map(Number);
    if (at?.length === 2 && at.every(Number.isFinite)) {
      const center: LngLat = [at[1], at[0]];
      setDest(center);
      setFlyTo({ center, zoom: 10.5 });
    }

    const rot = Number(params.get("rot"));
    if (Number.isFinite(rot) && rot !== 0) setRotation(rot);

    // Resolving the place is async, and the URL-sync effect below drops any param it
    // can't see — so a shared link would briefly rewrite itself without ?place, and lose
    // it outright if the gazetteer failed to load. Hold the sync back until it settles.
    const wanted = params.get("place");
    if (!wanted) {
      setRestored(true);
      return;
    }

    loadPlaces()
      .then((places) => {
        const match = places.find((p) => slug(p) === wanted);
        if (match) setPlace(match);
      })
      .catch(console.error)
      .finally(() => setRestored(true));
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [shapes, restored]);

  // Keep the URL in step so the address bar is always a shareable link. replaceState
  // rather than pushState: dragging must not fill up the back button.
  useEffect(() => {
    if (!restored) return;
    const params = new URLSearchParams();
    params.set("shape", shapeId);
    params.set("at", `${dest[1].toFixed(4)},${dest[0].toFixed(4)}`);
    if (rotation) params.set("rot", String(Math.round(rotation)));
    if (place) params.set("place", slug(place));
    window.history.replaceState(null, "", `?${params}`);
  }, [restored, shapeId, dest, rotation, place]);

  const handleGeometry = useCallback(
    (next: MultiPolygon) => {
      geometry.current = next;
      if (popIndex) setPopUnder(populationUnder(popIndex, next));
    },
    [popIndex],
  );

  // The 2.8MB population surface usually lands after the map has already drawn the
  // shape. Without this, the figure stays blank until the first drag.
  useEffect(() => {
    if (popIndex && geometry.current) {
      setPopUnder(populationUnder(popIndex, geometry.current));
    }
  }, [popIndex]);

  function selectPlace(p: Place) {
    setPlace(p);
    const center: LngLat = [p.lng, p.lat];
    setDest(center);
    setFlyTo({ center, zoom: 10.5 });
  }

  function sendHome() {
    if (!shape) return;
    setDest(shape.anchor);
    setRotation(0);
    setFlyTo({ center: shape.anchor, zoom: 10.5 });
  }

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-neutral-100">
      <MapCanvas
        polar={shape?.polar ?? null}
        dest={dest}
        rotation={rotation}
        onDestChange={setDest}
        onRotationChange={setRotation}
        onGeometryChange={handleGeometry}
        flyTo={flyTo}
      />

      <aside
        className="absolute left-3 top-3 z-10 flex max-h-[calc(100dvh-1.5rem)] w-[22rem]
                   max-w-[calc(100vw-1.5rem)] flex-col gap-3 overflow-y-auto rounded-xl
                   border border-neutral-200 bg-neutral-50/95 p-4 shadow-xl
                   backdrop-blur-sm"
      >
        <header>
          <h1 className="text-base font-semibold text-neutral-900">
            Manhattan, anywhere
          </h1>
          <p className="mt-0.5 text-xs leading-snug text-neutral-500">
            Drag a borough onto any town and see what it really covers — at true
            ground scale, not Mercator scale.
          </p>
        </header>

        {shapes && (
          <ShapePicker shapes={shapes} selectedId={shapeId} onSelect={setShapeId} />
        )}

        <PlaceSearch onSelect={selectPlace} selected={place} />

        <div>
          <div className="flex items-center gap-2">
            <label className="text-[11px] uppercase tracking-wide text-neutral-400">
              Rotate
            </label>
            <input
              type="range"
              min={-180}
              max={180}
              value={Math.round(rotation)}
              onChange={(e) => setRotation(Number(e.target.value))}
              className="h-1 flex-1 accent-orange-500"
            />
            <button
              onClick={() => setRotation(0)}
              disabled={!Math.round(rotation)}
              title="Reset rotation"
              className="w-11 text-right text-xs tabular-nums text-neutral-500
                         enabled:hover:text-orange-600 disabled:cursor-default"
            >
              {Math.round(rotation)}°
            </button>
          </div>
          {/* A modifier key is invisible, so it has to be said out loud somewhere. */}
          <p className="mt-1 text-[11px] text-neutral-400">
            Drag the shape to move it — hold{" "}
            <kbd className="rounded border border-neutral-300 bg-white px-1 font-sans">
              {ALT_KEY_LABEL}
            </kbd>{" "}
            while dragging to twist it.
          </p>
        </div>

        {shape && <StatsPanel shape={shape} place={place} popUnder={popUnder} />}

        <button
          onClick={sendHome}
          className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs
                     font-medium text-neutral-700 hover:border-neutral-400"
        >
          Put {shape?.name ?? "it"} back where it belongs
        </button>

        <p className="text-[11px] leading-relaxed text-neutral-400">
          Boundaries: NYC Dept. of City Planning. Population: U.S. Census Bureau
          (2024 estimates; footprint estimate from 2020 block-group centres).
        </p>
      </aside>
    </main>
  );
}
