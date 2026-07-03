"use client";

import type { ButtonHTMLAttributes } from "react";

type Variant = "filled" | "tonal" | "plain";

// 52px hoge pill (radius 26), press-feedback. Uit de app: filled/tonal/plain.
const base =
  "h-[52px] w-full rounded-pill text-[17px] font-semibold inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98] disabled:active:scale-100";

const styles: Record<Variant, string> = {
  filled: "bg-lime text-black disabled:bg-card-hi disabled:text-white/30",
  tonal: "bg-card-hi text-white disabled:text-white/30",
  plain: "bg-transparent text-lime disabled:text-white/30",
};

export default function PillButton({
  variant = "filled",
  className = "",
  ...props
}: { variant?: Variant } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={`${base} ${styles[variant]} ${className}`} {...props} />;
}
