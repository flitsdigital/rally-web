"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Input } from "@/components/ui/controls";
import PillButton from "@/components/ui/PillButton";

export default function LoginPage() {
  const router = useRouter();
  const [next] = useState(() =>
    typeof window === "undefined" ? "/" : new URLSearchParams(window.location.search).get("next") || "/"
  );
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session && !data.session.user.is_anonymous) router.replace(next);
    });
  }, [router, next]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const { data, error } =
      mode === "signup"
        ? await supabase.auth.signUp({ email, password: pass })
        : await supabase.auth.signInWithPassword({ email, password: pass });
    setBusy(false);
    if (error) return setMsg(error.message);
    if (mode === "signup" && !data.session) return setMsg("Bevestig je e-mail via de link die we stuurden, log daarna in.");
    router.replace(next);
  }

  async function google() {
    setMsg(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/login?next=${encodeURIComponent(next)}` },
    });
    if (error) setMsg(error.message);
  }

  async function guest() {
    setMsg(null);
    const { error } = await supabase.auth.signInAnonymously();
    if (error) return setMsg(error.message);
    router.replace(next);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-[400px] flex-col justify-center px-5">
      <h1 className="text-[34px] font-extrabold tracking-tight text-white">
        Rally<span className="text-lime">.</span>
      </h1>
      <p className="mt-1.5 text-[15px] text-white/55">
        {mode === "signin" ? "Log in om je routes en crews te beheren." : "Maak een account om te beginnen."}
      </p>

      <form onSubmit={submit} className="mt-6 space-y-2.5">
        <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-mail" autoComplete="email" />
        <Input
          type="password"
          required
          value={pass}
          onChange={(e) => setPass(e.target.value)}
          placeholder="Wachtwoord"
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
        />
        {msg && <p className="text-[13px] text-finish">{msg}</p>}
        <PillButton type="submit" disabled={busy}>
          {busy ? "Bezig…" : mode === "signin" ? "Inloggen" : "Account maken"}
        </PillButton>
      </form>

      <PillButton variant="tonal" className="mt-2.5" onClick={google}>
        Verder met Google
      </PillButton>
      <PillButton variant="plain" className="mt-1" onClick={guest}>
        Verder als gast
      </PillButton>

      <button
        type="button"
        onClick={() => {
          setMode(mode === "signin" ? "signup" : "signin");
          setMsg(null);
        }}
        className="mx-auto mt-6 text-[13px] text-white/40 transition-colors hover:text-white/70"
      >
        {mode === "signin" ? "Nog geen account? Maak er een" : "Al een account? Log in"}
      </button>
    </main>
  );
}
