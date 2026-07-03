"use client";

import type { ButtonHTMLAttributes } from "react";

// Inline desktop-actie: header-knoppen, toolbars, card-acties. (Voor de grote
// full-width iOS-pill in modals: zie PillButton.) Één plek voor hiërarchie +
// maatvoering, zodat pagina's geen losse button-classNames meer rollen.
type Variant = "filled" | "tonal" | "ghost" | "danger";
type Size = "sm" | "md";

const base =
  "focus-ring inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full font-semibold whitespace-nowrap transition-[transform,background-color,color,filter] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40";

const sizes: Record<Size, string> = {
  sm: "h-9 px-3.5 text-[14px]",
  md: "h-10 px-[18px] text-[15px]",
};

const variants: Record<Variant, string> = {
  filled: "bg-lime text-black hover:brightness-110",
  tonal: "bg-card-hi text-white hover:brightness-125",
  ghost: "bg-transparent text-white/60 hover:bg-white/[0.06] hover:text-white",
  danger: "bg-transparent text-white/45 hover:bg-finish/10 hover:text-finish",
};

export function Button({
  variant = "filled",
  size = "md",
  className = "",
  ...props
}: { variant?: Variant; size?: Size } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} {...props} />;
}
