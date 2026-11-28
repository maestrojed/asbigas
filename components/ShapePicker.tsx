"use client";

import type { Shape } from "@/lib/shapes";

interface Props {
  shapes: Shape[];
  selectedId: string;
  onSelect: (id: string) => void;
}

export default function ShapePicker({ shapes, selectedId, onSelect }: Props) {
  return (
    // One scrolling row on phones, so the borough choice costs a single line of the sheet.
    <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
      {shapes.map((s) => (
        <button
          key={s.id}
          onClick={() => onSelect(s.id)}
          aria-pressed={s.id === selectedId}
          className={`shrink-0 whitespace-nowrap border-2 border-ink px-3 py-1 text-xs font-bold transition-colors ${
            s.id === selectedId ? "bg-ink text-taxi" : "bg-white text-ink hover:bg-taxi"
          }`}
        >
          {s.name}
        </button>
      ))}
    </div>
  );
}
