"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export interface Me {
  uid: string;
  isAnon: boolean;
  email: string | null;
  display_name: string | null;
  color: string | null;
  avatar_url: string | null;
  tts: boolean;
}

// Anon-sessie precies één keer opzetten. Zonder deze guard kunnen twee componenten
// die tegelijk mounten allebei signInAnonymously() doen → twee identiteiten (race).
let bootstrap: Promise<void> | null = null;
export function ensureSession() {
  return (bootstrap ??= (async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) await supabase.auth.signInAnonymously();
  })());
}

// Huidige gebruiker + metadata. Herbruikt door nav, crews en profiel.
export function useMe() {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    await ensureSession();
    const { data } = await supabase.auth.getUser();
    const u = data.user;
    const m = u?.user_metadata ?? {};
    setMe(
      u
        ? {
            uid: u.id,
            isAnon: !!u.is_anonymous,
            email: u.email ?? null,
            display_name: (m.display_name as string) ?? null,
            color: (m.color as string) ?? null,
            avatar_url: (m.avatar_url as string) ?? null,
            tts: !!m.tts,
          }
        : null
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
    // Alle useMe-instanties (o.a. de sidebar) mee laten lopen met profiel-updates,
    // in-/uitloggen en account-upgrades — zonder gedeelde context.
    const { data } = supabase.auth.onAuthStateChange(() => refresh());
    return () => data.subscription.unsubscribe();
  }, [refresh]);

  return { me, loading, refresh };
}
