"use client";

import { PALETTE, asColor } from "@/lib/types";

// Rond kleur-palet met check op de gekozen kleur.
export default function ColorPicker({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (c: string) => void;
}) {
  const sel = asColor(value).toLowerCase();
  return (
    <div className="flex flex-wrap gap-2.5">
      {PALETTE.map((c) => {
        const active = c.toLowerCase() === sel;
        return (
          <button
            key={c}
            type="button"
            onClick={() => onChange(c)}
            aria-label={`Kleur ${c}`}
            aria-pressed={active}
            className="flex h-9 w-9 items-center justify-center rounded-full transition-transform active:scale-90"
            style={{
              background: c,
              boxShadow: active ? "0 0 0 2px var(--bg), 0 0 0 4px var(--text)" : "none",
            }}
          >
            {active && (
              <span className="text-sm font-black" style={{ color: "rgba(0,0,0,0.8)" }}>
                ✓
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
