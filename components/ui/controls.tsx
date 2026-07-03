"use client";

import type { InputHTMLAttributes, ReactNode } from "react";

// Donker invoerveld, radius 14, lime focus-ring. card-hi zodat het contrasteert
// zowel op de zwarte canvas als binnen een grouped card.
export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`focus-ring w-full rounded-field bg-card-hi px-4 py-[14px] text-[17px] text-white placeholder:text-white/30 outline-none ${className}`}
      {...props}
    />
  );
}

// Segmented control (iOS): pill-track met actief lime-segment.
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className = "",
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={`inline-flex rounded-[12px] bg-card p-1 ${className}`}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={`rounded-[9px] px-4 py-2 text-[15px] font-medium transition-colors ${active ? "bg-lime text-black" : "text-white/55 hover:text-white"}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// Getinte status-pill ("RIJKLAAR", "X rijden nu").
export function StatusPill({
  children,
  tone = "lime",
  dot = false,
}: {
  children: ReactNode;
  tone?: "lime" | "danger";
  dot?: boolean;
}) {
  const color = tone === "danger" ? "var(--finish)" : "var(--lime)";
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-bold uppercase tracking-wide"
      style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
    >
      {dot && <span className="h-2 w-2 rounded-full" style={{ background: color }} />}
      {children}
    </span>
  );
}
