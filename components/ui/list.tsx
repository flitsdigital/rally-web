import { Children, Fragment, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";

// Uppercase section-label (13/600, tracking 0.6, tertiary).
export function SectionHeader({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <h3 className={`px-1.5 pb-2 text-[13px] font-semibold uppercase tracking-[0.6px] text-white/30 ${className}`}>
      {children}
    </h3>
  );
}

// Grouped card (#1C1C1E, radius 18) met automatische haarlijn-scheidingen
// tussen de kinderen. `inset` = linkermarge van de scheiding.
export function InsetSection({
  children,
  inset = 14,
  className = "",
}: {
  children: ReactNode;
  inset?: number;
  className?: string;
}) {
  const items = Children.toArray(children).filter(Boolean);
  return (
    <section className={`overflow-hidden rounded-card bg-card ${className}`}>
      {items.map((c, i) => (
        <Fragment key={i}>
          {i > 0 && <div className="h-px bg-white/[0.08]" style={{ marginLeft: inset }} />}
          {c}
        </Fragment>
      ))}
    </section>
  );
}

// Ronde 38px icon-badge in accent@18% (voor category-rijen).
export function IconBadge({ icon, color = "var(--lime)", size = 38 }: { icon: ReactNode; color?: string; size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full"
      style={{ width: size, height: size, background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
    >
      {icon}
    </span>
  );
}

// Rij: raw leading (avatar / IconBadge / genummerde badge), titel 17/600,
// subtitel 13.5 secondary, optionele trailing + chevron. Klikbaar → button.
export function Row({
  title,
  subtitle,
  leading,
  trailing,
  chevron,
  onClick,
  danger,
  className = "",
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
  chevron?: boolean;
  onClick?: () => void;
  danger?: boolean;
  className?: string;
}) {
  const inner = (
    <>
      {leading}
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-[17px] font-semibold ${danger ? "text-finish" : "text-white"}`}>{title}</span>
        {subtitle != null && subtitle !== "" && (
          <span className="mt-0.5 block truncate text-[13.5px] text-white/55">{subtitle}</span>
        )}
      </span>
      {trailing}
      {chevron && <ChevronRight className="h-[18px] w-[18px] shrink-0 text-white/30" strokeWidth={2.5} />}
    </>
  );
  const cls = "flex items-center gap-3 px-[14px] py-[11px] text-left";
  if (onClick) {
    return (
      <button onClick={onClick} className={`${cls} w-full transition-colors hover:bg-white/[0.03] active:bg-white/[0.05] ${className}`}>
        {inner}
      </button>
    );
  }
  return <div className={`${cls} ${className}`}>{inner}</div>;
}
