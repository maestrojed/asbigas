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
        aria-label="Search for a US town"
        placeholder={places ? "Pick a town. Any town…" : "Rounding up every town…"}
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
        className="w-full border-2 border-ink bg-newsprint px-3 py-2 text-sm text-ink
                   placeholder:text-neutral-500 focus:bg-white focus:outline-none
                   focus:ring-4 focus:ring-taxi disabled:opacity-70"
      />

      {selected && !query && (
        <p className="mt-1.5 text-xs text-neutral-600">
          Picking on{" "}
          <span className="font-bold text-ink">
            {selected.name}, {selected.state}
          </span>
        </p>
      )}

      {open && results.length > 0 && (
        <ul
          // Inline on phones: the search sits in a bottom sheet, where a floating list
          // would open below the screen edge. The sheet grows to hold it instead.
          className="mt-1 max-h-56 w-full overflow-auto border-2 border-ink bg-white py-1
                     shadow-[4px_4px_0_var(--color-ink)] sm:absolute sm:z-20 sm:max-h-72"
        >
          {results.map((p, i) => (
            <li key={`${p.name}-${p.state}-${p.lat}`}>
              <button
                onMouseEnter={() => setCursor(i)}
                onClick={() => choose(p)}
                className={`flex w-full items-baseline justify-between gap-3 px-3 py-1.5
                            text-left text-sm ${
                              i === cursor ? "bg-taxi" : ""
                            }`}
              >
                <span className="truncate text-neutral-900">
                  {p.name}
                  <span className="text-neutral-600">, {p.state}</span>
                </span>
                <span className="shrink-0 text-xs tabular-nums text-neutral-600">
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
