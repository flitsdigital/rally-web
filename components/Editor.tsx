"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useHistory } from "@/lib/useHistory";
import { fetchDirections, fmtDistance, fmtDuration, type DirLine } from "@/lib/directions";
import { buildGpx, buildKml, download, parseRouteFile } from "@/lib/gpx";
import {
  AN_COLOR,
  AN_ICON,
  AN_LABEL,
  type Annotation,
  type AnnotationType,
  type Group,
  type RouteRow,
  type StoredWaypoint,
  tmpId,
  type Waypoint,
  type WaypointType,
  WP_COLOR,
  WP_LABEL,
} from "@/lib/types";

const mapsLink = (lat: number, lng: number) => `https://www.google.com/maps?q=${lat},${lng}`;
const copyCoords = (lat: number, lng: number) =>
  navigator.clipboard?.writeText(`${lat.toFixed(6)}, ${lng.toFixed(6)}`);

// Map alleen client-side (mapbox-gl raakt window aan).
const RouteMap = dynamic(() => import("./RouteMap"), { ssr: false });

interface Doc {
  name: string;
  waypoints: Waypoint[];
  annotations: Annotation[];
}

const AN_TYPES: AnnotationType[] = ["uitzicht", "tankstop", "waarschuwing", "checkpoint", "overig"];
const WP_TYPES: WaypointType[] = ["start", "checkpoint", "finish"];

const strip = (w: Waypoint): StoredWaypoint => ({
  lng: w.lng,
  lat: w.lat,
  type: w.type,
  name: w.name,
  note: w.note,
});
const annChanged = (a: Annotation, b: Annotation) =>
  a.lat !== b.lat ||
  a.lng !== b.lng ||
  a.type !== b.type ||
  a.title !== b.title ||
  (a.note ?? "") !== (b.note ?? "") ||
  a.sort_order !== b.sort_order;

export default function Editor({
  route,
  group,
  initialAnnotations,
  annAvailable,
}: {
  route: RouteRow;
  group: Group;
  initialAnnotations: Annotation[];
  annAvailable: boolean;
}) {
  const { state: doc, set, undo, redo, reset, canUndo, canRedo } = useHistory<Doc>({
    name: route.name ?? "",
    waypoints: (route.waypoints ?? []).map((w) => ({ ...w, _id: tmpId() })),
    annotations: initialAnnotations,
  });

  const [selectedWp, setSelectedWp] = useState<string | null>(null);
  const [hoverWp, setHoverWp] = useState<string | null>(null);
  const [selectedAn, setSelectedAn] = useState<string | null>(null);
  const [addMode, setAddMode] = useState<"waypoint" | "annotation">("waypoint");
  const [line, setLine] = useState<DirLine | null>(null);
  const [status, setStatusState] = useState<RouteRow["status"]>(route.status);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [hiddenAnTypes, setHiddenAnTypes] = useState<AnnotationType[]>([]);
  const [publishedAt, setPublishedAt] = useState<number | null>(null);
  const [fitKey, setFitKey] = useState(1);
  const fileRef = useRef<HTMLInputElement>(null);

  const toggleAnType = (t: AnnotationType) =>
    setHiddenAnTypes((h) => (h.includes(t) ? h.filter((x) => x !== t) : [...h, t]));

  // ── afgeleide route-lijn (debounced Directions) ──────────────────────────
  const wpSig = doc.waypoints.map((w) => `${w.lng.toFixed(6)},${w.lat.toFixed(6)}`).join(";");
  useEffect(() => {
    if (doc.waypoints.length < 2) {
      setLine(null);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      const dl = await fetchDirections(
        doc.waypoints.map((w) => ({ lng: w.lng, lat: w.lat })),
        ctrl.signal
      ).catch(() => null);
      if (dl) setLine(dl);
    }, 400);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wpSig]);

  // ── autosave ─────────────────────────────────────────────────────────────
  const savedRouteSig = useRef(JSON.stringify({ n: route.name ?? "", w: route.waypoints ?? [] }));
  const savedAnn = useRef<Map<string, Annotation>>(
    new Map(initialAnnotations.map((a) => [a.id, { ...a }]))
  );
  const savingRef = useRef(false);
  const pendingRef = useRef(false);
  const docRef = useRef(doc);
  docRef.current = doc;

  const doSave = useCallback(async () => {
    const d = docRef.current;
    setSaveState("saving");

    const sig = JSON.stringify({ n: d.name, w: d.waypoints.map(strip) });
    if (sig !== savedRouteSig.current) {
      const { error } = await supabase
        .from("routes")
        .update({ name: d.name || null, waypoints: d.waypoints.map(strip) })
        .eq("id", route.id);
      if (!error) savedRouteSig.current = sig;
    }

    if (annAvailable) await syncAnnotations();
    setSaveState("saved");
    setSavedAt(Date.now());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [annAvailable, route.id]);

  async function syncAnnotations() {
    const cur = docRef.current.annotations;
    const saved = savedAnn.current;

    const toInsert = cur.filter((a) => a.id.startsWith("tmp:"));
    if (toInsert.length) {
      const { data } = await supabase
        .from("route_annotations")
        .insert(
          toInsert.map((a) => ({
            route_id: route.id,
            lat: a.lat,
            lng: a.lng,
            type: a.type,
            title: a.title,
            note: a.note,
            sort_order: a.sort_order,
          }))
        )
        .select();
      if (data) {
        // tmp-ids vervangen door de echte db-ids (zelfde volgorde), zonder historie.
        set((prev) => {
          const anns = [...prev.annotations];
          let di = 0;
          for (let i = 0; i < anns.length && di < data.length; i++) {
            if (anns[i].id.startsWith("tmp:")) {
              anns[i] = { ...anns[i], id: (data[di] as { id: string }).id };
              di++;
            }
          }
          return { ...prev, annotations: anns };
        }, false);
        for (const r of data as Annotation[]) saved.set(r.id, { ...r });
      }
    }

    for (const a of cur) {
      if (a.id.startsWith("tmp:")) continue;
      const s = saved.get(a.id);
      if (!s || annChanged(s, a)) {
        await supabase
          .from("route_annotations")
          .update({
            lat: a.lat,
            lng: a.lng,
            type: a.type,
            title: a.title,
            note: a.note,
            sort_order: a.sort_order,
          })
          .eq("id", a.id);
        saved.set(a.id, { ...a });
      }
    }

    const curIds = new Set(cur.map((a) => a.id));
    for (const id of [...saved.keys()]) {
      if (!curIds.has(id)) {
        await supabase.from("route_annotations").delete().eq("id", id);
        saved.delete(id);
      }
    }
  }

  // debounce + in-flight guard
  useEffect(() => {
    const t = setTimeout(schedule, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc]);

  async function schedule() {
    if (savingRef.current) {
      pendingRef.current = true;
      return;
    }
    savingRef.current = true;
    try {
      await doSave();
    } finally {
      savingRef.current = false;
      if (pendingRef.current) {
        pendingRef.current = false;
        schedule();
      }
    }
  }

  // ── waypoint-acties ──────────────────────────────────────────────────────
  const addWaypoint = (lng: number, lat: number) =>
    set((d) => ({
      ...d,
      waypoints: [
        ...d.waypoints,
        { _id: tmpId(), lng, lat, type: d.waypoints.length === 0 ? "start" : "checkpoint", name: "", note: "" },
      ],
    }));

  const insertWaypoint = (afterIndex: number, lng: number, lat: number) =>
    set((d) => {
      const wps = [...d.waypoints];
      wps.splice(afterIndex + 1, 0, { _id: tmpId(), lng, lat, type: "checkpoint", name: "", note: "" });
      return { ...d, waypoints: wps };
    });

  const moveWaypoint = (id: string, lng: number, lat: number) =>
    set((d) => ({
      ...d,
      waypoints: d.waypoints.map((w) => (w._id === id ? { ...w, lng, lat } : w)),
    }));

  const patchWaypoint = (id: string, patch: Partial<Waypoint>) =>
    set((d) => ({
      ...d,
      waypoints: d.waypoints.map((w) => (w._id === id ? { ...w, ...patch } : w)),
    }));

  const deleteWaypoint = (id: string) => {
    setSelectedWp((s) => (s === id ? null : s));
    set((d) => ({ ...d, waypoints: d.waypoints.filter((w) => w._id !== id) }));
  };

  const reorderWaypoint = (from: number, to: number) =>
    set((d) => {
      if (from === to || to < 0 || to >= d.waypoints.length) return d;
      const wps = [...d.waypoints];
      const [m] = wps.splice(from, 1);
      wps.splice(to, 0, m);
      return { ...d, waypoints: wps };
    });

  // ── annotatie-acties ─────────────────────────────────────────────────────
  const addAnnotation = (lng: number, lat: number) => {
    const id = tmpId("an");
    set((d) => ({
      ...d,
      annotations: [
        ...d.annotations,
        { id, route_id: route.id, lat, lng, type: "overig", title: "", note: null, sort_order: d.annotations.length },
      ],
    }));
    setSelectedAn(id);
    setAddMode("waypoint");
  };
  const moveAnnotation = (id: string, lng: number, lat: number) =>
    set((d) => ({ ...d, annotations: d.annotations.map((a) => (a.id === id ? { ...a, lng, lat } : a)) }));
  const patchAnnotation = (id: string, patch: Partial<Annotation>) =>
    set((d) => ({ ...d, annotations: d.annotations.map((a) => (a.id === id ? { ...a, ...patch } : a)) }));
  const deleteAnnotation = (id: string) => {
    setSelectedAn((s) => (s === id ? null : s));
    set((d) => ({ ...d, annotations: d.annotations.filter((a) => a.id !== id) }));
  };

  // ── publiceren / import / export ─────────────────────────────────────────
  async function togglePublish() {
    const next = status === "active" ? "draft" : "active";
    setStatusState(next);
    setPublishedAt(next === "active" ? Date.now() : null);
    await supabase.from("routes").update({ status: next }).eq("id", route.id);
  }

  async function onImport(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      const wps = await parseRouteFile(f);
      if (wps.length === 0) return alert("Geen punten gevonden in dit bestand.");
      reset({
        name: doc.name || f.name.replace(/\.(gpx|kml)$/i, ""),
        waypoints: wps.map((w) => ({ ...w, _id: tmpId() })),
        annotations: doc.annotations,
      });
      setFitKey((k) => k + 1);
    } catch {
      alert("Kon dit bestand niet lezen (GPX/KML verwacht).");
    }
  }

  const exportGpx = () =>
    download(`${(doc.name || "route").replace(/[^a-z0-9_-]/gi, "_")}.gpx`, buildGpx(doc.name || "route", doc.waypoints.map(strip)), "application/gpx+xml");
  const exportKml = () =>
    download(`${(doc.name || "route").replace(/[^a-z0-9_-]/gi, "_")}.kml`, buildKml(doc.name || "route", doc.waypoints.map(strip)), "application/vnd.google-earth.kml+xml");

  // ── sneltoetsen ──────────────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const el = e.target as HTMLElement;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName);
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
      } else if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        schedule();
      } else if ((e.key === "Delete" || e.key === "Backspace") && !typing) {
        if (selectedWp) {
          e.preventDefault();
          deleteWaypoint(selectedWp);
        } else if (selectedAn) {
          e.preventDefault();
          deleteAnnotation(selectedAn);
        }
      } else if (e.key === "Escape") {
        setSelectedWp(null);
        setSelectedAn(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [undo, redo, selectedWp, selectedAn]);

  const dist = line ? fmtDistance(line.distanceM) : "—";
  const dur = line ? fmtDuration(line.durationS) : "—";

  return (
    <div className="flex h-screen w-screen overflow-hidden">
      {/* ── Zijpaneel ── */}
      <aside
        className="thin-scroll flex w-[380px] shrink-0 flex-col overflow-y-auto border-r"
        style={{ background: "var(--panel)", borderColor: "var(--border)" }}
        onDragOver={(e) => {
          // Auto-scroll bij slepen naar de boven-/onderrand (lange routes herordenen).
          const el = e.currentTarget;
          const r = el.getBoundingClientRect();
          const edge = 56;
          if (e.clientY < r.top + edge) el.scrollTop -= 14;
          else if (e.clientY > r.bottom - edge) el.scrollTop += 14;
        }}
      >
        <div className="sticky top-0 z-10 border-b p-4" style={{ background: "var(--panel)", borderColor: "var(--border)" }}>
          <div className="mb-2 flex items-center justify-between text-xs" style={{ color: "var(--text-3)" }}>
            <Link href="/" className="hover:underline" style={{ color: "var(--text-2)" }}>
              ← {group.name}
            </Link>
            <SaveDot state={saveState} savedAt={savedAt} />
          </div>
          <input
            value={doc.name}
            onChange={(e) => set((d) => ({ ...d, name: e.target.value }))}
            placeholder="Routenaam"
            className="w-full rounded-md bg-transparent text-lg font-bold outline-none"
            style={{ color: "var(--text)" }}
          />
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <ToolBtn onClick={undo} disabled={!canUndo} title="Ongedaan maken (⌘Z)">↶</ToolBtn>
            <ToolBtn onClick={redo} disabled={!canRedo} title="Opnieuw (⌘⇧Z)">↷</ToolBtn>
            <ToolBtn onClick={() => fileRef.current?.click()} title="GPX/KML importeren">Import</ToolBtn>
            <ToolBtn onClick={exportGpx} title="Exporteer GPX">GPX</ToolBtn>
            <ToolBtn onClick={exportKml} title="Exporteer KML">KML</ToolBtn>
            <button
              onClick={togglePublish}
              className="ml-auto rounded-md px-3 py-1.5 text-xs font-bold"
              style={
                status === "active"
                  ? { background: "var(--lime)", color: "#000" }
                  : { background: "var(--panel-2)", color: "var(--text-2)", border: "1px solid var(--border)" }
              }
              title={status === "active" ? "Rijklaar voor de groep — klik om op privé te zetten" : "Publiceren naar de groep"}
            >
              {status === "active" ? "● RIJKLAAR" : "Publiceer"}
            </button>
          </div>
          <input ref={fileRef} type="file" accept=".gpx,.kml,application/gpx+xml,application/vnd.google-earth.kml+xml" hidden onChange={onImport} />
          <div className="mt-3 grid grid-cols-3 gap-1.5">
            <Stat label="Punten" value={String(doc.waypoints.length)} />
            <Stat label="Afstand" value={dist} />
            <Stat label="Tijd" value={dur} />
          </div>
          {status === "active" && publishedAt && (
            <div className="mt-2 text-[11px] font-semibold" style={{ color: "var(--lime)" }}>
              ● Rijklaar · gepubliceerd {relTime(publishedAt)}
            </div>
          )}
        </div>

        {/* klik-modus */}
        <div className="flex gap-1 p-3 pb-1">
          <Seg active={addMode === "waypoint"} onClick={() => setAddMode("waypoint")}>Klik = waypoint</Seg>
          <Seg active={addMode === "annotation"} onClick={() => setAddMode("annotation")}>Klik = annotatie</Seg>
        </div>
        <p className="px-3 pb-2 text-[11px]" style={{ color: "var(--text-3)" }}>
          {addMode === "waypoint"
            ? "Klik op de kaart om punten te prikken. Sleep een punt of de lijn om te herrouten."
            : "Klik op de kaart om een annotatie-pin te plaatsen."}
        </p>

        {/* waypoint-lijst */}
        <Section title={`Route · ${doc.waypoints.length}`}>
          {doc.waypoints.length === 0 && (
            <Empty>Klik op de kaart om je eerste punt te prikken.</Empty>
          )}
          {doc.waypoints.map((w, i) => (
            <WaypointRow
              key={w._id}
              w={w}
              index={i}
              selected={selectedWp === w._id}
              onSelect={() => setSelectedWp((s) => (s === w._id ? null : w._id))}
              onHover={(h) => setHoverWp(h ? w._id : null)}
              onType={(t) => patchWaypoint(w._id, { type: t })}
              onName={(name) => patchWaypoint(w._id, { name })}
              onNote={(note) => patchWaypoint(w._id, { note })}
              onDelete={() => deleteWaypoint(w._id)}
              onReorder={(from) => reorderWaypoint(from, i)}
            />
          ))}
        </Section>

        {/* annotaties */}
        <Section title={`Annotaties · ${doc.annotations.length}`}>
          {!annAvailable && (
            <div className="mb-2 rounded-md p-2.5 text-[11px] leading-relaxed" style={{ background: "rgba(245,158,11,0.12)", color: "#fbbf24" }}>
              Tabel <code>route_annotations</code> bestaat nog niet. Draai{" "}
              <code>supabase/migrations/0006_route_annotations.sql</code> in de SQL-editor; daarna
              worden pins bewaard. (Plaatsen kan nu al, opslaan volgt na de migratie.)
            </div>
          )}
          {doc.annotations.length === 0 && (
            <Empty>Zet de klik-modus op “annotatie” en klik op de kaart.</Empty>
          )}
          {doc.annotations.length > 0 && (
            <AnLegend annotations={doc.annotations} hidden={hiddenAnTypes} onToggle={toggleAnType} />
          )}
          {doc.annotations.map((a) => (
            <AnnotationRow
              key={a.id}
              a={a}
              selected={selectedAn === a.id}
              onSelect={() => setSelectedAn((s) => (s === a.id ? null : a.id))}
              onType={(t) => patchAnnotation(a.id, { type: t })}
              onTitle={(title) => patchAnnotation(a.id, { title })}
              onNote={(note) => patchAnnotation(a.id, { note })}
              onDelete={() => deleteAnnotation(a.id)}
            />
          ))}
        </Section>
        <div className="h-8" />
      </aside>

      {/* ── Kaart ── */}
      <div className="relative flex-1">
        <RouteMap
          waypoints={doc.waypoints}
          annotations={doc.annotations}
          line={line}
          selectedWp={selectedWp}
          hoverWp={hoverWp}
          selectedAn={selectedAn}
          hiddenAnTypes={hiddenAnTypes}
          addMode={addMode}
          fitKey={fitKey}
          onAddWaypoint={addWaypoint}
          onMoveWaypoint={moveWaypoint}
          onInsertWaypoint={insertWaypoint}
          onSelectWaypoint={(id) => setSelectedWp((s) => (s === id ? null : id))}
          onHoverWaypoint={setHoverWp}
          onAddAnnotation={addAnnotation}
          onMoveAnnotation={moveAnnotation}
          onSelectAnnotation={(id) => setSelectedAn((s) => (s === id ? null : id))}
        />
      </div>
    </div>
  );
}

// ── kleine UI-bouwstenen ─────────────────────────────────────────────────────
function relTime(ts: number): string {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 5) return "net";
  if (s < 60) return `${s}s geleden`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min geleden`;
  return `${Math.round(m / 60)} u geleden`;
}

function SaveDot({ state, savedAt }: { state: "idle" | "saving" | "saved"; savedAt: number | null }) {
  const map = {
    idle: { c: "var(--text-3)", t: "nog niet opgeslagen" },
    saving: { c: "#fbbf24", t: "Bewaren…" },
    saved: { c: "var(--lime)", t: savedAt ? `Opgeslagen · ${relTime(savedAt)}` : "Opgeslagen" },
  }[state];
  return (
    <span className="flex items-center gap-1.5">
      <span
        className="inline-block h-1.5 w-1.5 rounded-full"
        style={{ background: map.c, boxShadow: state === "saving" ? "0 0 0 3px rgba(251,191,36,0.2)" : "none" }}
      />
      {map.t}
      {state === "saved" && <span style={{ color: "var(--lime)" }}>✓</span>}
    </span>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg px-2 py-1.5" style={{ background: "var(--panel-2)", border: "1px solid var(--border)" }}>
      <div className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: "var(--text-3)" }}>{label}</div>
      <div className="mt-0.5 text-sm font-bold tabular-nums" style={{ color: "var(--text)" }}>{value}</div>
    </div>
  );
}

function ToolBtn({ children, onClick, disabled, title }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; title?: string }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="rounded-md px-2 py-1.5 text-xs font-semibold disabled:opacity-30"
      style={{ background: "var(--panel-2)", color: "var(--text-2)", border: "1px solid var(--border)" }}
    >
      {children}
    </button>
  );
}

function Seg({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className="flex-1 rounded-md px-2 py-1.5 text-xs font-semibold"
      style={active ? { background: "var(--lime)", color: "#000" } : { background: "var(--panel-2)", color: "var(--text-2)", border: "1px solid var(--border)" }}
    >
      {children}
    </button>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="px-3 py-2">
      <div className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-wide" style={{ color: "var(--text-3)" }}>
        {title}
      </div>
      {children}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-md px-3 py-4 text-center text-xs" style={{ color: "var(--text-3)", background: "var(--panel-2)" }}>
      {children}
    </div>
  );
}

function AnLegend({
  annotations,
  hidden,
  onToggle,
}: {
  annotations: Annotation[];
  hidden: AnnotationType[];
  onToggle: (t: AnnotationType) => void;
}) {
  const counts = new Map<AnnotationType, number>();
  for (const a of annotations) counts.set(a.type, (counts.get(a.type) ?? 0) + 1);
  const types = AN_TYPES.filter((t) => counts.has(t));
  if (types.length <= 1) return null; // legenda pas nuttig bij meerdere types
  return (
    <div className="mb-2 rounded-lg p-2" style={{ background: "var(--panel-2)", border: "1px solid var(--border)" }}>
      <div className="mb-1 px-0.5 text-[10px] font-bold uppercase tracking-wide" style={{ color: "var(--text-3)" }}>Legenda</div>
      <div className="flex flex-col gap-0.5">
        {types.map((t) => {
          const off = hidden.includes(t);
          return (
            <button
              key={t}
              onClick={() => onToggle(t)}
              className="flex items-center gap-2 rounded px-1.5 py-1 text-xs"
              style={{ color: "var(--text-2)", opacity: off ? 0.5 : 1 }}
              title={off ? "Toon op de kaart" : "Verberg op de kaart"}
            >
              <span className="flex h-4 w-4 items-center justify-center rounded-full text-[10px]" style={{ border: `1.5px solid ${AN_COLOR[t]}` }}>
                {AN_ICON[t]}
              </span>
              <span className="flex-1 text-left">{AN_LABEL[t]}</span>
              <span className="tabular-nums" style={{ color: "var(--text-3)" }}>{counts.get(t)}</span>
              <span>{off ? "🚫" : "👁"}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function WaypointRow({
  w,
  index,
  selected,
  onSelect,
  onHover,
  onType,
  onName,
  onNote,
  onDelete,
  onReorder,
}: {
  w: Waypoint;
  index: number;
  selected: boolean;
  onSelect: () => void;
  onHover: (h: boolean) => void;
  onType: (t: WaypointType) => void;
  onName: (n: string) => void;
  onNote: (n: string) => void;
  onDelete: () => void;
  onReorder: (from: number) => void;
}) {
  const [dragging, setDragging] = useState(false);
  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const from = Number(e.dataTransfer.getData("text/plain"));
        if (!Number.isNaN(from)) onReorder(from);
      }}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      className={"wp-row mb-1.5 rounded-lg p-2" + (dragging ? " dragging" : "")}
      style={{ background: "var(--panel-2)", border: selected ? "1px solid var(--lime)" : "1px solid var(--border)" }}
    >
      <div className="flex items-center gap-2">
        <span
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData("text/plain", String(index));
            setDragging(true);
          }}
          onDragEnd={() => setDragging(false)}
          className="drag-handle select-none"
          title="Sleep om te herordenen"
        >
          ⠿
        </span>
        <button
          onClick={onSelect}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold text-black"
          style={{ background: WP_COLOR[w.type] }}
          title="Selecteer op de kaart"
        >
          {index + 1}
        </button>
        <input
          value={w.name}
          onChange={(e) => onName(e.target.value)}
          placeholder={WP_LABEL[w.type]}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none"
          style={{ color: "var(--text)" }}
        />
        <select
          value={w.type}
          onChange={(e) => onType(e.target.value as WaypointType)}
          className="rounded bg-transparent text-xs outline-none"
          style={{ color: "var(--text-2)", border: "1px solid var(--border)" }}
        >
          {WP_TYPES.map((t) => (
            <option key={t} value={t} style={{ background: "var(--panel)" }}>
              {WP_LABEL[t]}
            </option>
          ))}
        </select>
        <button onClick={onDelete} title="Verwijderen" className="px-1 text-sm" style={{ color: "var(--danger)" }}>
          ✕
        </button>
      </div>
      {selected && (
        <>
          <input
            value={w.note}
            onChange={(e) => onNote(e.target.value)}
            placeholder="Notitie…"
            className="mt-1.5 w-full rounded bg-transparent px-1 py-1 text-xs outline-none"
            style={{ color: "var(--text-2)", border: "1px solid var(--border)" }}
          />
          <CoordBar lat={w.lat} lng={w.lng} />
        </>
      )}
    </div>
  );
}

function CoordBar({ lat, lng }: { lat: number; lng: number }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-1.5 flex items-center gap-2 text-[11px]" style={{ color: "var(--text-3)" }}>
      <span className="font-mono tabular-nums">{lat.toFixed(4)}, {lng.toFixed(4)}</span>
      <button
        onClick={() => {
          copyCoords(lat, lng);
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }}
        className="hover:underline"
        style={{ color: copied ? "var(--lime)" : "var(--text-2)" }}
      >
        {copied ? "gekopieerd ✓" : "kopieer"}
      </button>
      <a href={mapsLink(lat, lng)} target="_blank" rel="noopener noreferrer" className="ml-auto hover:underline" style={{ color: "var(--text-2)" }}>
        📍 Maps
      </a>
    </div>
  );
}

function AnnotationRow({
  a,
  selected,
  onSelect,
  onType,
  onTitle,
  onNote,
  onDelete,
}: {
  a: Annotation;
  selected: boolean;
  onSelect: () => void;
  onType: (t: AnnotationType) => void;
  onTitle: (t: string) => void;
  onNote: (n: string) => void;
  onDelete: () => void;
}) {
  return (
    <div
      className="mb-1.5 rounded-lg p-2"
      style={{ background: "var(--panel-2)", border: selected ? "1px solid var(--lime)" : "1px solid var(--border)" }}
    >
      <div className="flex items-center gap-2">
        <button
          onClick={onSelect}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-sm"
          style={{ border: `2px solid ${AN_COLOR[a.type]}`, background: "var(--panel)" }}
          title="Selecteer op de kaart"
        >
          {AN_ICON[a.type]}
        </button>
        <input
          value={a.title}
          onChange={(e) => onTitle(e.target.value)}
          placeholder={AN_LABEL[a.type]}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none"
          style={{ color: "var(--text)" }}
        />
        <button onClick={onDelete} title="Verwijderen" className="px-1 text-sm" style={{ color: "var(--danger)" }}>
          ✕
        </button>
      </div>
      {selected && (
        <>
          <div className="mt-2 flex flex-wrap gap-1">
            {AN_TYPES.map((t) => {
              const on = a.type === t;
              return (
                <button
                  key={t}
                  onClick={() => onType(t)}
                  className="flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold transition-colors"
                  style={
                    on
                      ? { background: AN_COLOR[t], color: "#000", border: `1px solid ${AN_COLOR[t]}` }
                      : { background: "var(--panel)", color: "var(--text-2)", border: "1px solid var(--border)" }
                  }
                  title={AN_LABEL[t]}
                >
                  <span>{AN_ICON[t]}</span>
                  {AN_LABEL[t]}
                </button>
              );
            })}
          </div>
          <input
            value={a.note ?? ""}
            onChange={(e) => onNote(e.target.value)}
            placeholder="Notitie…"
            className="mt-1.5 w-full rounded bg-transparent px-1 py-1 text-xs outline-none"
            style={{ color: "var(--text-2)", border: "1px solid var(--border)" }}
          />
          <CoordBar lat={a.lat} lng={a.lng} />
        </>
      )}
    </div>
  );
}
