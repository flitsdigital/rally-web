"use client";

import { useEffect, useState } from "react";
import { Mail } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Modal } from "@/components/ui/overlay";
import { Input } from "@/components/ui/controls";
import PillButton from "@/components/ui/PillButton";

// Gast (anoniem) → echt account met behoud van uid/data (updateUser). Staat
// "Confirm email" aan, dan blijft is_anonymous true tot bevestiging → we tonen dat
// en roepen onDone pas aan als het account echt actief is.
export default function AuthGate({
  open,
  onClose,
  onDone,
  title = "Maak een account",
  blurb = "Hiervoor heb je een account nodig. Je houdt je huidige crews en auto's.",
}: {
  open: boolean;
  onClose: () => void;
  onDone: () => void;
  title?: string;
  blurb?: string;
}) {
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  // State resetten ná het sluiten (buiten de exit-animatie om).
  useEffect(() => {
    if (open) return;
    const t = setTimeout(() => {
      setSent(false);
      setMsg(null);
      setBusy(false);
    }, 250);
    return () => clearTimeout(t);
  }, [open]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const { error } = await supabase.auth.updateUser({ email, password: pass });
    if (error) {
      setBusy(false);
      return setMsg(error.message);
    }
    const { data } = await supabase.auth.getUser();
    setBusy(false);
    if (data.user?.is_anonymous) setSent(true);
    else onDone();
  }

  return (
    <Modal open={open} onClose={onClose} labelledBy="authgate-title">
      {sent ? (
        <div className="text-center">
          <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-[18px] bg-card-hi">
            <Mail className="h-6 w-6 text-lime" strokeWidth={2} />
          </div>
          <h3 id="authgate-title" className="text-[20px] font-bold text-white">Bevestig je e-mail</h3>
          <p className="mx-auto mt-1 max-w-xs text-[13.5px] text-white/55">
            We stuurden een link naar <b className="text-white/80">{email}</b>. Klik erop om je account te activeren — daarna kun je verder.
          </p>
          <PillButton className="mt-5" onClick={onClose}>Oké</PillButton>
        </div>
      ) : (
        <>
          <h3 id="authgate-title" className="text-[20px] font-bold text-white">{title}</h3>
          <p className="mt-1 text-[13.5px] text-white/55">{blurb}</p>
          <form onSubmit={submit} className="mt-4 space-y-2.5">
            <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-mail" autoComplete="email" />
            <Input
              type="password"
              required
              minLength={6}
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              placeholder="Wachtwoord (min. 6 tekens)"
              autoComplete="new-password"
            />
            {msg && <p className="text-[13px] text-finish">{msg}</p>}
            <PillButton type="submit" disabled={busy}>{busy ? "Bezig…" : "Account maken"}</PillButton>
          </form>
        </>
      )}
    </Modal>
  );
}
