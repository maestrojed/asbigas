"use client";

import type { Shape } from "@/lib/shapes";

interface Props {
  shapes: Shape[];
  selectedId: string;
  onSelect: (id: string) => void;
}

export default function ShapePicker({ shapes, selectedId, onSelect }: Props) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {shapes.map((s) => (
        <button
          key={s.id}
          onClick={() => onSelect(s.id)}
          aria-pressed={s.id === selectedId}
          className={`border-2 border-ink px-3 py-1 text-xs font-bold transition-colors ${
            s.id === selectedId ? "bg-ink text-taxi" : "bg-white text-ink hover:bg-taxi"
          }`}
        >
          {s.name}
        </button>
      ))}
    </div>
  );
}
