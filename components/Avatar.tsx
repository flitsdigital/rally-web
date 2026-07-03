import { deriveColor } from "@/lib/types";

// Groep-/lid-identiteit: foto óf een cirkel in de eigen kleur met de initiaal.
// Zonder eigen kleur → deterministische tint uit de naam (herkenbaar, niet lime).
export default function Avatar({
  url,
  color,
  name,
  size = 44,
  className = "",
}: {
  url?: string | null;
  color?: string | null;
  name?: string | null;
  size?: number;
  className?: string;
}) {
  const initial = (name?.trim()?.[0] ?? "?").toUpperCase();
  return (
    <div
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full font-bold text-black ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        background: url ? "var(--card-hi)" : color || deriveColor(name || "?"),
      }}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : (
        initial
      )}
    </div>
  );
}
