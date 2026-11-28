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
import { compare } from "@/lib/format";
import Burst from "./Burst";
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
  const [copied, setCopied] = useState(false);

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

  const comparison = shape && place ? compare(shape, place) : null;

  async function share() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be refused (insecure context, permissions). The address
      // bar already holds the same link, so there is nothing worth surfacing.
    }
  }

  return (
    <main className="flex h-dvh w-full flex-col overflow-hidden bg-newsprint">
      <header className="z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b-4 border-ink bg-taxi px-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <Burst size={46} shadow={false}>
            <span className="text-[26px] text-white">!</span>
          </Burst>
          <h1 className="font-display text-[30px] uppercase leading-none tracking-[0.01em] sm:text-[34px]">
            As Big As
          </h1>
        </div>
        <button
          onClick={share}
          className="border-[3px] border-ink bg-white px-3 py-1.5 text-sm font-extrabold
                     shadow-[4px_4px_0_var(--color-ink)] transition-transform
                     hover:-translate-y-px active:translate-x-[2px] active:translate-y-[2px]
                     active:shadow-[2px_2px_0_var(--color-ink)]"
        >
          {copied ? "Link copied. Go brag." : "Share this front page"}
        </button>
      </header>

      {/* The splash: the one line people screenshot. */}
      <p
        aria-live="polite"
        className="z-20 shrink-0 border-b-4 border-ink bg-extra px-3 py-1.5 font-display
                   text-xl uppercase leading-tight text-white sm:px-5 sm:text-[26px]"
      >
        {comparison?.splash ??
          `Drop ${shape?.name ?? "New York"} on any town. Go on, we'll wait.`}
      </p>

      <div className="relative flex-1">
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
          className="absolute left-3 top-3 z-10 flex max-h-[calc(100%-1.5rem)] w-[22rem]
                     max-w-[calc(100vw-1.5rem)] flex-col gap-3 overflow-y-auto border-[3px]
                     border-ink bg-white p-4 shadow-[6px_6px_0_var(--color-ink)]"
        >
          <p className="text-[13px] leading-snug text-neutral-700">
            Drag a borough onto any town and see what it really covers. True ground
            scale, no Mercator funny business.
          </p>

          {shapes && (
            <ShapePicker shapes={shapes} selectedId={shapeId} onSelect={setShapeId} />
          )}

          <PlaceSearch onSelect={selectPlace} selected={place} />

          <div>
            <div className="flex items-center gap-2">
              <label
                htmlFor="rotate"
                className="text-[11px] font-extrabold uppercase tracking-[0.12em]"
              >
                Twist
              </label>
              <input
                id="rotate"
                type="range"
                min={-180}
                max={180}
                value={Math.round(rotation)}
                onChange={(e) => setRotation(Number(e.target.value))}
                className="h-1 flex-1 accent-extra"
              />
              <button
                onClick={() => setRotation(0)}
                disabled={!Math.round(rotation)}
                title="Reset rotation"
                className="w-11 text-right text-xs font-semibold tabular-nums text-neutral-700
                           enabled:hover:text-extra disabled:cursor-default"
              >
                {Math.round(rotation)}°
              </button>
            </div>
            {/* A modifier key is invisible, so it has to be said out loud somewhere. */}
            <p className="mt-1 text-xs text-neutral-600">
              Drag the shape to move it. Hold{" "}
              <kbd className="border border-ink bg-newsprint px-1 font-sans">
                {ALT_KEY_LABEL}
              </kbd>{" "}
              while dragging to twist it.
            </p>
          </div>

          {shape && (
            <StatsPanel
              shape={shape}
              place={place}
              comparison={comparison}
              popUnder={popUnder}
            />
          )}

          <button
            onClick={sendHome}
            className="border-[3px] border-ink bg-taxi px-3 py-2 text-sm font-extrabold
                       hover:bg-[#ffdc3d]"
          >
            Okay, send {shape?.name ?? "it"} home
          </button>

          <p className="text-[11px] leading-relaxed text-neutral-600">
            Boundaries: NYC Dept. of City Planning. Population: U.S. Census Bureau
            (2024 estimates; footprint estimate from 2020 block-group centres).
          </p>
        </aside>
      </div>
    </main>
  );
}
