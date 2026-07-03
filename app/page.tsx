"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Share2, Trash2, Pencil, Map } from "lucide-react";
import AppShell from "@/components/AppShell";
import ShareDialog from "@/components/ShareDialog";
import { Button } from "@/components/ui/Button";
import { supabase } from "@/lib/supabase";
import { useMe } from "@/lib/me";
import { type Group, type RouteRow } from "@/lib/types";

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN!;

// Static-map thumbnail van een route (dark + lime), of null bij geen punten.
function routeThumb(waypoints: RouteRow["waypoints"], w = 320, h = 150): string | null {
  const pts = (waypoints ?? []).filter((p) => typeof p?.lng === "number" && typeof p?.lat === "number");
  if (pts.length === 0) return null;
  const r5 = (n: number) => Math.round(n * 1e5) / 1e5;
  const base = "https://api.mapbox.com/styles/v1/mapbox/dark-v11/static";
  if (pts.length === 1) {
    const lng = r5(pts[0].lng), lat = r5(pts[0].lat);
    return `${base}/pin-s+a3e635(${lng},${lat})/${lng},${lat},11/${w}x${h}@2x?access_token=${MAPBOX_TOKEN}`;
  }
  const step = Math.max(1, Math.ceil(pts.length / 80));
  const coords = pts.filter((_, i) => i % step === 0 || i === pts.length - 1).map((p) => [r5(p.lng), r5(p.lat)]);
  const geo = encodeURIComponent(
    JSON.stringify({ type: "Feature", properties: { stroke: "#a3e635", "stroke-width": 3 }, geometry: { type: "LineString", coordinates: coords } })
  );
  return `${base}/geojson(${geo})/auto/${w}x${h}@2x?padding=24&access_token=${MAPBOX_TOKEN}`;
}

export default function Dashboard() {
  const router = useRouter();
  const { me } = useMe();
  const [groups, setGroups] = useState<Group[]>([]);
  const [routes, setRoutes] = useState<Record<string, RouteRow[]>>({});
  const [loading, setLoading] = useState(true);
  const [shareGroup, setShareGroup] = useState<Group | null>(null);

  const load = useCallback(async (id: string) => {
    const { data: gs } = await supabase.from("groups").select("*").eq("owner_id", id).order("created_at");
    const groups = (gs ?? []) as Group[];
    setGroups(groups);
    if (groups.length) {
      const { data: rs } = await supabase.from("routes").select("*").in("group_id", groups.map((g) => g.id)).order("created_at");
      const byGroup: Record<string, RouteRow[]> = {};
      for (const r of (rs ?? []) as RouteRow[]) (byGroup[r.group_id] ??= []).push(r);
      setRoutes(byGroup);
    } else {
      setRoutes({});
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (me?.uid) load(me.uid);
  }, [me?.uid, load]);

  async function newRoute(groupId: string) {
    if (!me) return;
    const { data, error } = await supabase
      .from("routes")
      .insert({ group_id: groupId, name: "Nieuwe route", status: "draft", waypoints: [], created_by: me.uid })
      .select()
      .single();
    if (error || !data) return alert("Route aanmaken mislukt: " + error?.message);
    router.push(`/r/${data.id}`);
  }

  async function togglePublish(r: RouteRow) {
    const next = r.status === "active" ? "draft" : "active";
    await supabase.from("routes").update({ status: next }).eq("id", r.id);
    if (me?.uid) await load(me.uid);
  }

  async function deleteRoute(r: RouteRow) {
    if (!confirm(`Route "${r.name ?? "?"}" verwijderen?`)) return;
    await supabase.from("routes").delete().eq("id", r.id);
    if (me?.uid) await load(me.uid);
  }

  return (
    <AppShell wide>
      <div className="mb-7">
        <h1 className="text-[34px] font-extrabold leading-none tracking-tight text-white">Planner</h1>
        <p className="mt-2 text-[15px] text-white/55">Bouw complete routes. Publiceren zet ze rijklaar in de app.</p>
      </div>

      {loading ? (
        <div className="space-y-3">
          <div className="skeleton h-32" />
          <div className="skeleton h-32" />
        </div>
      ) : groups.length === 0 ? (
        <EmptyDashboard onGoToCrews={() => router.push("/crews")} />
      ) : (
        <div className="space-y-9">
          {groups.map((g) => (
            <section key={g.id}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="min-w-0 truncate text-[19px] font-bold tracking-tight text-white">{g.name}</h2>
                <button
                  onClick={() => setShareGroup(g)}
                  title="Deel de join-code"
                  className="focus-ring inline-flex shrink-0 items-center gap-2 rounded-full bg-card px-3 py-1.5 text-[13px] font-semibold text-white/60 transition-colors hover:text-white"
                >
                  <Share2 className="h-4 w-4" />
                  <span className="hidden sm:inline">Deel</span>
                  <span className="font-mono tracking-wide text-lime">{g.join_code}</span>
                </button>
              </div>

              <div className="grid gap-3.5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))" }}>
                {(routes[g.id] ?? []).map((r) => (
                  <RouteCard key={r.id} r={r} onOpen={() => router.push(`/r/${r.id}`)} onTogglePublish={() => togglePublish(r)} onDelete={() => deleteRoute(r)} />
                ))}
                <button
                  onClick={() => newRoute(g.id)}
                  className="focus-ring group grid min-h-[188px] place-items-center gap-2 rounded-[16px] text-[14px] font-semibold text-white/45 transition-colors hover:border-lime/40 hover:text-white"
                  style={{ border: "1.5px dashed var(--separator)" }}
                >
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-lime/15 text-lime transition-transform group-hover:scale-110">
                    <Plus className="h-6 w-6" strokeWidth={2.4} />
                  </span>
                  Nieuwe route
                </button>
              </div>
            </section>
          ))}
        </div>
      )}

      <ShareDialog open={!!shareGroup} group={shareGroup ?? { name: "", join_code: "" }} onClose={() => setShareGroup(null)} />
    </AppShell>
  );
}

function RouteCard({
  r,
  onOpen,
  onTogglePublish,
  onDelete,
}: {
  r: RouteRow;
  onOpen: () => void;
  onTogglePublish: () => void;
  onDelete: () => void;
}) {
  const thumb = routeThumb(r.waypoints);
  const active = r.status === "active";
  const pts = (r.waypoints ?? []).length;
  return (
    <div className="overflow-hidden rounded-[16px] bg-card-hi transition-colors" style={{ border: "0.5px solid var(--separator)" }}>
      <button onClick={onOpen} className="block w-full text-left">
        <div className="relative h-[124px] w-full bg-black">
          {thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumb} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="grid h-full w-full place-items-center opacity-25">
              <Map className="h-7 w-7" />
            </div>
          )}
          <span
            className="absolute right-2 top-2 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide"
            style={active ? { background: "var(--lime)", color: "#000" } : { background: "rgba(0,0,0,0.72)", color: "rgba(255,255,255,0.6)" }}
          >
            {active ? "Rijklaar" : "Concept"}
          </span>
        </div>
        <div className="px-3 py-2.5">
          <div className="truncate text-[14px] font-semibold text-white">{r.name ?? "Naamloze route"}</div>
          <div className="mt-0.5 text-[11.5px] text-white/40">{pts} {pts === 1 ? "punt" : "punten"}</div>
        </div>
      </button>
      <div className="flex items-center gap-0.5 border-t px-2 py-1.5" style={{ borderColor: "var(--separator)" }}>
        <button
          onClick={onTogglePublish}
          className="rounded-md px-2 py-1 text-[11.5px] font-bold transition-colors"
          style={active ? { color: "rgba(255,255,255,0.45)" } : { color: "var(--lime)" }}
          title={active ? "Terug naar concept (uit de app halen)" : "Publiceer naar de crew"}
        >
          {active ? "Depubliceer" : "Publiceer"}
        </button>
        <button onClick={onOpen} className="ml-auto grid h-7 w-7 place-items-center rounded-md text-white/45 transition-colors hover:bg-card hover:text-white" title="Bewerk">
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button onClick={onDelete} className="grid h-7 w-7 place-items-center rounded-md text-white/40 transition-colors hover:bg-finish/10 hover:text-finish" title="Verwijderen">
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

function EmptyDashboard({ onGoToCrews }: { onGoToCrews: () => void }) {
  return (
    <div className="rounded-card bg-card px-6 py-16 text-center">
      <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-[20px] bg-card-hi">
        <Map className="h-7 w-7 text-lime" strokeWidth={1.8} />
      </div>
      <h3 className="text-[19px] font-bold text-white">Bouw je eerste rally-route</h3>
      <p className="mx-auto mt-1.5 max-w-sm text-[14px] text-white/55">
        Routes horen bij een crew. Maak of join eerst een crew — dan bouw je hier de routes en publiceer je ze naar de app.
      </p>
      <div className="mt-6 flex justify-center">
        <Button onClick={onGoToCrews}>Naar Crews</Button>
      </div>
    </div>
  );
}
