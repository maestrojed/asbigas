"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { loadPlaces, searchPlaces, type Place } from "@/lib/gazetteer";

interface Props {
  onSelect: (place: Place) => void;
  selected: Place | null;
}

export default function PlaceSearch({ onSelect, selected }: Props) {
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadPlaces().then(setPlaces).catch(console.error);
  }, []);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  // 32k records is small enough to scan synchronously on every keystroke, so there is
  // no debounce and no request in flight — results are simply always current.
  const results = useMemo(
    () => (places ? searchPlaces(places, query) : []),
    [places, query],
  );

  function choose(place: Place) {
    onSelect(place);
    setQuery("");
    setOpen(false);
  }

  return (
    <div ref={box} className="relative">
      <input
        value={query}
        disabled={!places}
        placeholder={places ? "Search any US town…" : "Loading places…"}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setCursor(0);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (!results.length) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setCursor((c) => Math.min(c + 1, results.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setCursor((c) => Math.max(c - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            choose(results[cursor]);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm
                   text-neutral-900 placeholder:text-neutral-400 focus:border-orange-500
                   focus:outline-none focus:ring-2 focus:ring-orange-500/20
                   disabled:bg-neutral-100"
      />

      {selected && !query && (
        <p className="mt-1.5 text-xs text-neutral-500">
          Comparing against{" "}
          <span className="font-medium text-neutral-700">
            {selected.name}, {selected.state}
          </span>
        </p>
      )}

      {open && results.length > 0 && (
        <ul
          className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-lg border
                     border-neutral-200 bg-white py-1 shadow-lg"
        >
          {results.map((p, i) => (
            <li key={`${p.name}-${p.state}-${p.lat}`}>
              <button
                onMouseEnter={() => setCursor(i)}
                onClick={() => choose(p)}
                className={`flex w-full items-baseline justify-between gap-3 px-3 py-1.5
                            text-left text-sm ${
                              i === cursor ? "bg-orange-50" : ""
                            }`}
              >
                <span className="truncate text-neutral-900">
                  {p.name}
                  <span className="text-neutral-400">, {p.state}</span>
                </span>
                <span className="shrink-0 text-xs tabular-nums text-neutral-500">
                  {p.population === null
                    ? p.kind || "—"
                    : p.population.toLocaleString()}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
