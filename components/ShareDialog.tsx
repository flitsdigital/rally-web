"use client";

import { useEffect, useState } from "react";
import { Copy, Check, Share2 } from "lucide-react";
import { Modal } from "@/components/ui/overlay";
import PillButton from "@/components/ui/PillButton";

// Join-code delen: QR + kopiëren + Web Share.
export default function ShareDialog({
  open,
  onClose,
  group,
}: {
  open: boolean;
  onClose: () => void;
  group: { name: string; join_code: string };
}) {
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    import("qrcode")
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(group.join_code, { margin: 1, width: 240, color: { dark: "#000000", light: "#ffffff" } })
      )
      .then((url) => alive && setQr(url))
      .catch(() => alive && setQr(null));
    return () => {
      alive = false;
    };
  }, [open, group.join_code]);

  function copy() {
    navigator.clipboard?.writeText(group.join_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  async function share() {
    const text = `Join mijn crew "${group.name}" in Rally met code ${group.join_code}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: group.name, text });
      } catch {
        /* geannuleerd */
      }
    } else {
      copy();
    }
  }

  return (
    <Modal open={open} onClose={onClose} labelledBy="share-title">
      <div className="text-center">
        <div className="text-[13px] font-semibold uppercase tracking-[0.6px] text-white/30">Deel met de crew</div>
        <h3 id="share-title" className="mt-1 text-[20px] font-bold text-white">{group.name}</h3>
        <p className="mx-auto mt-1 max-w-xs text-[13px] text-white/55">
          Laat ze deze code in de app invoeren, of scan de QR met de telefoon.
        </p>

        {qr && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt="QR join-code" className="mx-auto mt-4 rounded-[14px]" width={184} height={184} />
        )}

        <div className="mt-4 flex items-center justify-center gap-2">
          <span className="rounded-field bg-card-hi px-4 py-2.5 font-mono text-[22px] font-bold tracking-widest text-lime">
            {group.join_code}
          </span>
          <button
            onClick={copy}
            aria-label="Kopieer code"
            className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-field bg-card-hi text-white transition-transform active:scale-95"
          >
            {copied ? <Check className="h-5 w-5 text-lime" /> : <Copy className="h-5 w-5" />}
          </button>
        </div>

        <PillButton variant="tonal" className="mt-4" onClick={share}>
          <Share2 className="h-[18px] w-[18px]" /> Delen…
        </PillButton>
      </div>
    </Modal>
  );
}
