"use client";

import { useEffect, useRef, useState } from "react";
import {
  GeoJSONSource,
  Map as MlMap,
  NavigationControl,
  setWorkerUrl,
  type MapMouseEvent,
  type MapTouchEvent,
} from "maplibre-gl";

/** Mouse and one-finger touch drive the same gesture code. */
type PointerEvent = MapMouseEvent | MapTouchEvent;
import type { MultiPolygon } from "geojson";
import "maplibre-gl/dist/maplibre-gl.css";
import { reanchor, type LngLat, type PolarShape } from "@/lib/reproject";

/**
 * A muted basemap is deliberate: the overlay is the subject, and a busy basemap makes
 * the footprint hard to read. CARTO's styles need no key, so `npm run dev` works with no
 * account and no credit card. Swapping providers is one env var.
 */
const DEFAULT_STYLE =
  "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json";

const SRC = "overlay";

/** Fold an angle into (-180, 180] so the slider and the URL stay readable. */
function normaliseDegrees(deg: number): number {
  return ((((deg + 180) % 360) + 360) % 360) - 180;
}

/**
 * A gesture in progress. `move` remembers where the shape sat relative to the cursor so
 * it doesn't snap; `rotate` remembers the angle and rotation it started from so the twist
 * is relative rather than absolute.
 */
type DragState =
  | { mode: "move"; offset: [number, number] }
  | { mode: "rotate"; fromAngle: number | null; fromRotation: number };

/**
 * Within this many pixels of the anchor the twist has no usable reference — the lever arm
 * is nil, so a one-pixel wobble swings the angle wildly. Inside it we hold the rotation
 * steady and wait for the cursor to travel somewhere meaningful.
 */
const ROTATE_DEAD_ZONE_PX = 24;

/**
 * MapLibre derives its worker URL from `import.meta.url`, which Turbopack rewrites to a
 * path under /_next/static/chunks/ where the worker file does not exist. Next then serves
 * the HTML app shell, the module worker dies on a MIME-type error, and MapLibre's own
 * catch only covers "module workers unsupported" — so it fails silently and permanently.
 *
 * The map still looks alive (background colour, zoom controls, attribution) but never
 * loads a tile, and never draws GeoJSON overlays either, since those are parsed in the
 * same worker. Pointing at a copy under /public sidesteps bundler URL rewriting.
 * `scripts/copy-maplibre-worker.mjs` keeps that copy in step with the installed version.
 *
 * Must run before the first Map is constructed, hence module scope.
 */
setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

interface Props {
  polar: PolarShape | null;
  dest: LngLat;
  rotation: number;
  onDestChange: (dest: LngLat) => void;
  onRotationChange: (rotation: number) => void;
  onGeometryChange: (geometry: MultiPolygon) => void;
  flyTo: { center: LngLat; zoom: number } | null;
}

export default function MapCanvas({
  polar,
  dest,
  rotation,
  onDestChange,
  onRotationChange,
  onGeometryChange,
  flyTo,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const ready = useRef(false);
  const [failed, setFailed] = useState<string | null>(null);

  // Drag state lives in refs, not React state: the pointer handlers fire far more often
  // than we want to re-render, and re-rendering mid-drag would stutter the map.
  const drag = useRef<DragState | null>(null);
  const latest = useRef({
    polar, dest, rotation, onDestChange, onRotationChange, onGeometryChange,
  });
  latest.current = {
    polar, dest, rotation, onDestChange, onRotationChange, onGeometryChange,
  };

  useEffect(() => {
    if (!container.current || map.current) return;

    let m: MlMap;
    try {
      m = new MlMap({
        container: container.current,
        style: process.env.NEXT_PUBLIC_BASEMAP_STYLE || DEFAULT_STYLE,
        center: dest,
        zoom: 10.5,
        attributionControl: { compact: true },
      });
    } catch (err) {
      // MapLibre needs WebGL2, which is missing on locked-down machines, some older
      // hardware, and headless browsers. Without this the thrown error escapes the
      // effect and takes the whole page down — including the panel, which works fine
      // without a map.
      // Constructing the map requires a live DOM node, so it can only happen in an
      // effect; recording that it failed is the whole point of catching it.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFailed(
        err instanceof Error && /webgl/i.test(err.message)
          ? "This browser can't display the map — WebGL2 is unavailable."
          : "The map failed to load.",
      );
      return;
    }
    map.current = m;
    if (process.env.NODE_ENV !== "production") {
      (window as unknown as { __map?: MlMap }).__map = m;
    }
    m.addControl(new NavigationControl({ showCompass: false }), "top-right");



    // `style.load` rather than `load`: `load` also waits for the first frame to paint,
    // which never happens where the render loop is throttled (background tabs, headless
    // browsers, reduced-motion power saving). The layers only need the style.
    m.on("style.load", () => {
      m.addSource(SRC, {
        type: "geojson",
        data: { type: "MultiPolygon", coordinates: [] },
      });
      m.addLayer({
        id: "overlay-fill",
        type: "fill",
        source: SRC,
        paint: { "fill-color": "#ffd100", "fill-opacity": 0.55 },
      });
      m.addLayer({
        id: "overlay-line",
        type: "line",
        source: SRC,
        paint: { "line-color": "#111111", "line-width": 2.5 },
      });
      ready.current = true;
      redraw();
    });

    // --- dragging and twisting the shape --------------------------------------------
    //
    // Plain drag moves the shape; holding Alt/Option turns the same drag into a twist
    // about the anchor. Alt is the one free modifier here — MapLibre already claims
    // ctrl-drag and right-drag for rotating the *map*, and shift-drag for box zoom.
    //
    // The modifier is re-checked on every move rather than only at mousedown, so you can
    // grab the shape, press Alt to line it up with a valley or a main street, release,
    // and carry on sliding it — all within one gesture.

    /**
     * Screen-space angle from the shape's anchor to the cursor, in degrees, or null when
     * the cursor is too close to the anchor for that angle to mean anything.
     */
    const angleAt = (e: PointerEvent): number | null => {
      const anchor = m.project(latest.current.dest);
      const dx = e.point.x - anchor.x;
      const dy = e.point.y - anchor.y;
      if (Math.hypot(dx, dy) < ROTATE_DEAD_ZONE_PX) return null;
      return (Math.atan2(dy, dx) * 180) / Math.PI;
    };

    /**
     * Capture the reference the gesture measures against. Called at mousedown and again
     * whenever the modifier flips mid-drag — without the re-capture the shape would jump
     * by however far the cursor had already travelled in the other mode.
     */
    const beginDrag = (e: PointerEvent) => {
      const { dest: d, rotation: r } = latest.current;
      if (e.originalEvent.altKey) {
        drag.current = { mode: "rotate", fromAngle: angleAt(e), fromRotation: r };
      } else {
        drag.current = {
          mode: "move",
          offset: [d[0] - e.lngLat.lng, d[1] - e.lngLat.lat],
        };
      }
      m.getCanvas().style.cursor =
        drag.current.mode === "rotate" ? "crosshair" : "grabbing";
    };

    const onDown = (e: PointerEvent) => {
      beginDrag(e);
      m.dragPan.disable();
      e.preventDefault();
    };

    const onMove = (e: PointerEvent) => {
      const state = drag.current;
      if (!state) return;

      // Modifier flipped mid-gesture — re-anchor and pick up from here.
      if ((state.mode === "rotate") !== e.originalEvent.altKey) {
        beginDrag(e);
        return;
      }

      if (state.mode === "move") {
        const [dx, dy] = state.offset;
        latest.current.onDestChange([e.lngLat.lng + dx, e.lngLat.lat + dy]);
      } else {
        const now = angleAt(e);
        if (now === null) return; // in the dead zone — hold the current rotation

        // Grabbed on top of the anchor, so the gesture had no reference to start from.
        // Take the first usable reading as the reference instead of lurching to it.
        if (state.fromAngle === null) {
          state.fromAngle = now;
          state.fromRotation = latest.current.rotation;
          return;
        }

        // Screen angle and compass bearing differ by a constant (the 90° axis offset
        // plus the map's own bearing), and that constant cancels in the delta — so this
        // stays correct even on a rotated map. Normalising the delta also makes the
        // ±180° seam a non-event: a 170°→-170° step reads as +20°, not -340°.
        const delta = normaliseDegrees(now - state.fromAngle);
        latest.current.onRotationChange(normaliseDegrees(state.fromRotation + delta));
      }
    };

    const onUp = () => {
      if (!drag.current) return;
      drag.current = null;
      m.dragPan.enable();
      m.getCanvas().style.cursor = "";
    };

    /** Alt held while merely hovering already previews which gesture you'd get. */
    const hoverCursor = (e: MapMouseEvent) => {
      if (drag.current) return;
      m.getCanvas().style.cursor = e.originalEvent.altKey ? "crosshair" : "grab";
    };

    m.on("mousedown", "overlay-fill", onDown);
    m.on("mousemove", onMove);
    m.on("mouseup", onUp);
    m.on("mouseout", onUp);
    m.on("mousemove", "overlay-fill", hoverCursor);
    m.on("mouseleave", "overlay-fill", () => {
      if (!drag.current) m.getCanvas().style.cursor = "";
    });

    // Touch: one finger on the shape moves it, one finger anywhere else pans the map.
    // A second finger hands the gesture back to the map, so pinch-zoom still works
    // mid-drag. Twisting on touch is the Twist slider's job; there is no Alt key.
    m.on("touchstart", "overlay-fill", (e: MapTouchEvent) => {
      if (e.originalEvent.touches.length === 1) onDown(e);
    });
    m.on("touchmove", (e: MapTouchEvent) => {
      if (!drag.current) return;
      if (e.originalEvent.touches.length !== 1) {
        onUp();
        return;
      }
      onMove(e);
    });
    m.on("touchend", onUp);
    m.on("touchcancel", onUp);

    return () => {
      ready.current = false;
      m.remove();
      map.current = null;
    };
    // Mount once. Prop changes are handled by the redraw effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function redraw() {
    const m = map.current;
    const { polar: p, dest: d, rotation: r, onGeometryChange: emit } = latest.current;
    if (!m || !ready.current) return;

    const geometry: MultiPolygon = p
      ? reanchor(p, d, r)
      : { type: "MultiPolygon", coordinates: [] };
    (m.getSource(SRC) as GeoJSONSource | undefined)?.setData(geometry);
    if (p) emit(geometry);
  }

  useEffect(redraw, [polar, dest, rotation]);

  useEffect(() => {
    if (flyTo && map.current) {
      map.current.easeTo({ center: flyTo.center, zoom: flyTo.zoom, duration: 900 });
    }
  }, [flyTo]);

  return (
    <>
      {/*
        Sized with h-full rather than `absolute inset-0`: maplibre-gl.css declares
        `.maplibregl-map { position: relative }`, and because it is imported after
        Tailwind it wins the cascade, leaving `inset-0` inert and the container
        zero-height. Explicit dimensions don't depend on the positioning scheme.
      */}
      <div ref={container} className="h-full w-full" />
      {failed && (
        <div className="absolute inset-0 flex items-center justify-center bg-neutral-100 p-6">
          <p className="max-w-sm text-center text-sm text-neutral-500">{failed}</p>
        </div>
      )}
    </>
  );
}
