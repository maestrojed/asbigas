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
          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
            s.id === selectedId
              ? "border-orange-500 bg-orange-500 text-white"
              : "border-neutral-300 bg-white text-neutral-700 hover:border-neutral-400"
          }`}
        >
          {s.name}
        </button>
      ))}
    </div>
  );
}
