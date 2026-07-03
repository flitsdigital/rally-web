"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import Editor from "@/components/Editor";
import type { Annotation, Group, RouteRow } from "@/lib/types";

export default function EditorPage() {
  const { routeId } = useParams<{ routeId: string }>();
  const router = useRouter();
  const [route, setRoute] = useState<RouteRow | null>(null);
  const [group, setGroup] = useState<Group | null>(null);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [annAvailable, setAnnAvailable] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { router.replace(`/login?next=/r/${routeId}`); return; }

      const { data: r } = await supabase.from("routes").select("*").eq("id", routeId).maybeSingle();
      if (!r) {
        setErr("Route niet gevonden (of geen toegang).");
        setReady(true);
        return;
      }
      setRoute(r as RouteRow);

      const { data: g } = await supabase.from("groups").select("*").eq("id", r.group_id).maybeSingle();
      if (!g) {
        setErr("Groep niet gevonden.");
        setReady(true);
        return;
      }
      if (g.owner_id !== session.user.id) {
        setErr("Je bent geen eigenaar van deze groep — bewerken kan alleen als owner.");
        setReady(true);
        return;
      }
      setGroup(g as Group);

      const { data: anns, error: annErr } = await supabase
        .from("route_annotations")
        .select("*")
        .eq("route_id", routeId)
        .order("sort_order");
      if (annErr) {
        setAnnAvailable(false); // tabel bestaat nog niet → feature degradeert netjes
        setAnnotations([]);
      } else {
        setAnnotations((anns ?? []) as Annotation[]);
      }
      setReady(true);
    })();
  }, [routeId, router]);

  if (!ready) return <Center>Laden…</Center>;
  if (err)
    return (
      <Center>
        <div className="text-center">
          <p className="mb-3" style={{ color: "var(--text-2)" }}>{err}</p>
          <Link href="/" className="text-sm underline" style={{ color: "var(--lime)" }}>← Terug naar overzicht</Link>
        </div>
      </Center>
    );
  if (!route || !group) return null;

  return <Editor route={route} group={group} initialAnnotations={annotations} annAvailable={annAvailable} />;
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="flex h-screen w-screen items-center justify-center" style={{ color: "var(--text-2)" }}>{children}</div>;
}
