"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";

// ── Gedeelde mechanica ──────────────────────────────────────────────────
// Mount vasthouden tijdens de exit-animatie.
function useMountTransition(open: boolean, exitMs: number) {
  const [render, setRender] = useState(open);
  useEffect(() => {
    if (open) {
      setRender(true);
      return;
    }
    const t = setTimeout(() => setRender(false), exitMs);
    return () => clearTimeout(t);
  }, [open, exitMs]);
  return render;
}

// data-open pas ná mount zetten → de enter-transitie speelt af.
function useEntered(render: boolean, open: boolean) {
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    if (render && open) {
      const r = requestAnimationFrame(() => requestAnimationFrame(() => setEntered(true)));
      return () => cancelAnimationFrame(r);
    }
    setEntered(false);
  }, [render, open]);
  return entered;
}

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
}

function useLockScroll(open: boolean) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);
}

// Focus in de overlay houden; eerste veld focussen bij openen.
function useFocusTrap<T extends HTMLElement>(open: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!open || !ref.current) return;
    const el = ref.current;
    const list = () =>
      Array.from(
        el.querySelectorAll<HTMLElement>('a[href],button,input,textarea,select,[tabindex]:not([tabindex="-1"])')
      ).filter((f) => !f.hasAttribute("disabled"));
    list()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const f = list();
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    el.addEventListener("keydown", onKey);
    return () => el.removeEventListener("keydown", onKey);
  }, [open]);
  return ref;
}

// ── Centered modal — beslissen/bevestigen ───────────────────────────────
export function Modal({
  open,
  onClose,
  children,
  labelledBy,
  className = "",
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  labelledBy?: string;
  className?: string;
}) {
  const render = useMountTransition(open, 220);
  const entered = useEntered(render, open);
  const ref = useFocusTrap<HTMLDivElement>(open);
  useEscape(open, onClose);
  useLockScroll(open);
  if (!render) return null;
  return createPortal(
    <div className="scrim grid place-items-center p-4" data-open={entered || undefined} onClick={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        onClick={(e) => e.stopPropagation()}
        className={`modal w-full max-w-[440px] rounded-card bg-card p-5 ${className}`}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}

// ── Right drawer — context erbij houden ─────────────────────────────────
export function Drawer({
  open,
  onClose,
  children,
  labelledBy,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  labelledBy?: string;
}) {
  const render = useMountTransition(open, 320);
  const entered = useEntered(render, open);
  const ref = useFocusTrap<HTMLDivElement>(open);
  useEscape(open, onClose);
  useLockScroll(open);
  if (!render) return null;
  return createPortal(
    <>
      <div className="scrim" data-open={entered || undefined} onClick={onClose} />
      <aside
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        data-open={entered || undefined}
        data-closing={!open || undefined}
        className="drawer thin-scroll p-5"
      >
        {children}
      </aside>
    </>,
    document.body
  );
}

// ── Popover-menu — kiezen bij de trigger. Parent = relative. ────────────
export function Menu({
  open,
  onClose,
  children,
  align = "right",
  className = "",
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  align?: "left" | "right";
  className?: string;
}) {
  const render = useMountTransition(open, 150);
  const entered = useEntered(render, open);
  const ref = useRef<HTMLDivElement>(null);

  useEscape(open, onClose);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [open, onClose]);

  if (!render) return null;
  return (
    <div
      ref={ref}
      role="menu"
      data-open={entered || undefined}
      style={{ "--pop-origin": align === "right" ? "top right" : "top left" } as CSSProperties}
      className={`popover absolute z-50 mt-2 min-w-[210px] rounded-[14px] bg-card-hi p-1.5 shadow-[0_16px_50px_rgba(0,0,0,0.6)] ${align === "right" ? "right-0" : "left-0"} ${className}`}
    >
      {children}
    </div>
  );
}

export function MenuItem({
  children,
  onClick,
  danger,
}: {
  children: ReactNode;
  onClick?: () => void;
  danger?: boolean;
}) {
  return (
    <button
      role="menuitem"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-[15px] font-medium transition-colors hover:bg-white/[0.06] ${danger ? "text-finish" : "text-white"}`}
    >
      {children}
    </button>
  );
}

// ── Bevestig-modal — vervangt window.confirm (gecentreerd, blokkerend). ──
export function ConfirmDialog({
  open,
  onClose,
  title,
  body,
  confirmLabel = "Bevestigen",
  danger,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  body?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open={open} onClose={onClose} labelledBy="confirm-title">
      <h3 id="confirm-title" className="text-[19px] font-bold text-white">
        {title}
      </h3>
      {body && <p className="mt-1.5 text-[14px] leading-snug text-white/55">{body}</p>}
      <div className="mt-5 flex gap-2.5">
        <button onClick={onClose} className="h-[46px] flex-1 rounded-pill bg-card-hi text-[16px] font-semibold text-white transition-transform active:scale-[0.98]">
          Annuleren
        </button>
        <button
          onClick={go}
          disabled={busy}
          className="h-[46px] flex-1 rounded-pill text-[16px] font-semibold transition-transform active:scale-[0.98] disabled:opacity-60"
          style={danger ? { background: "var(--finish)", color: "#fff" } : { background: "var(--lime)", color: "#000" }}
        >
          {busy ? "Bezig…" : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
