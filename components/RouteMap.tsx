"use client";

import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import {
  AN_COLOR,
  AN_ICON,
  type Annotation,
  type AnnotationType,
  type Waypoint,
  WP_COLOR,
  WP_LABEL,
} from "@/lib/types";
import { fmtDistance, fmtDuration, type DirLine } from "@/lib/directions";

mapboxgl.accessToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN!;

export interface RouteMapProps {
  waypoints: Waypoint[];
  annotations: Annotation[];
  line: DirLine | null;
  selectedWp: string | null;
  hoverWp: string | null;
  selectedAn: string | null;
  hiddenAnTypes: AnnotationType[];
  addMode: "waypoint" | "annotation";
  fitKey: number;
  onAddWaypoint: (lng: number, lat: number) => void;
  onMoveWaypoint: (id: string, lng: number, lat: number) => void;
  onInsertWaypoint: (afterIndex: number, lng: number, lat: number) => void;
  onSelectWaypoint: (id: string) => void;
  onHoverWaypoint: (id: string | null) => void;
  onAddAnnotation: (lng: number, lat: number) => void;
  onMoveAnnotation: (id: string, lng: number, lat: number) => void;
  onSelectAnnotation: (id: string) => void;
}

export default function RouteMap(props: RouteMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const readyRef = useRef(false);
  const wpMarkers = useRef<Map<string, mapboxgl.Marker>>(new Map());
  const anMarkers = useRef<Map<string, mapboxgl.Marker>>(new Map());
  const wpPopup = useRef<mapboxgl.Popup | null>(null);
  const markerClickTs = useRef(0);
  const roRef = useRef<ResizeObserver | null>(null);

  // Laatste props altijd beschikbaar in de één-keer-gebonden map-handlers.
  const pr = useRef(props);
  pr.current = props;

  // ── init (één keer) ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: "mapbox://styles/mapbox/dark-v11",
      center: [5.2913, 52.1326], // NL
      zoom: 7,
      attributionControl: false,
    });
    mapRef.current = map;
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "bottom-right");
    map.addControl(new mapboxgl.AttributionControl({ compact: true }));

    // mapbox-gl.css forceert position:relative op de container; die krijgt zijn
    // hoogte pas ná mount. Resize meetrekken zodat het canvas de container vult.
    const ro = new ResizeObserver(() => map.resize());
    ro.observe(containerRef.current);
    roRef.current = ro;

    map.on("load", () => {
      map.addSource("route", {
        type: "geojson",
        data: emptyLine(),
        lineMetrics: true,
      });
      map.addLayer({
        id: "route-glow",
        type: "line",
        source: "route",
        paint: {
          "line-color": "#a3e635",
          "line-width": 11,
          "line-blur": 8,
          "line-opacity": 0.4,
        },
        layout: { "line-cap": "round", "line-join": "round" },
      });
      map.addLayer({
        id: "route-core",
        type: "line",
        source: "route",
        paint: { "line-color": "#d9f99d", "line-width": 4 },
        layout: { "line-cap": "round", "line-join": "round" },
      });
      // Onzichtbare brede lijn = grijp-vlak voor slepen-om-te-herrouten.
      map.addLayer({
        id: "route-hit",
        type: "line",
        source: "route",
        paint: { "line-color": "#000", "line-width": 22, "line-opacity": 0.01 },
        layout: { "line-cap": "round", "line-join": "round" },
      });

      readyRef.current = true;
      syncLine();
      syncWaypoints();
      syncAnnotations();
      syncWpPopup();
      fitToContent();

      map.on("mouseenter", "route-hit", () => (map.getCanvas().style.cursor = "grab"));
      map.on("mouseleave", "route-hit", () => (map.getCanvas().style.cursor = ""));
      map.on("mousedown", "route-hit", onLineDown);
    });

    map.on("click", (e) => {
      if (pr.current.addMode === "annotation") {
        pr.current.onAddAnnotation(e.lngLat.lng, e.lngLat.lat);
        return;
      }
      // Marker ving de klik al af (directe klik op de pin) → niets doen.
      if (Date.now() - markerClickTs.current < 250) return;
      // Klik net náást een bestaand punt: selecteer dat, voeg geen nieuw punt toe.
      const near = nearestWaypoint(map, e.point, pr.current.waypoints, 22);
      if (near) {
        pr.current.onSelectWaypoint(near);
        return;
      }
      // Klik op de route-lijn zelf is voor slepen (herrouten), niet toevoegen.
      // getLayer-guard: bij een klik vóór 'load' bestaat route-hit nog niet.
      const onRoute = map.getLayer("route-hit")
        ? map.queryRenderedFeatures(e.point, { layers: ["route-hit"] })
        : [];
      if (onRoute.length === 0) pr.current.onAddWaypoint(e.lngLat.lng, e.lngLat.lat);
    });

    return () => {
      roRef.current?.disconnect();
      roRef.current = null;
      wpPopup.current?.remove();
      wpPopup.current = null;
      map.remove();
      mapRef.current = null;
      readyRef.current = false;
      wpMarkers.current.clear();
      anMarkers.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── slepen-om-te-herrouten: nieuw punt invoegen tussen de juiste buren ────
  function onLineDown(e: mapboxgl.MapLayerMouseEvent) {
    const map = mapRef.current!;
    const line = pr.current.line;
    if (!line || line.coords.length === 0) return;
    e.preventDefault();

    // Dichtstbijzijnde lijn-coord → leg-index → invoegen ná waypoint[leg].
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < line.coords.length; i++) {
      const dx = line.coords[i][0] - e.lngLat.lng;
      const dy = line.coords[i][1] - e.lngLat.lat;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    const afterIndex = line.legOfCoord[best] ?? 0;

    map.dragPan.disable();
    map.getCanvas().style.cursor = "grabbing";
    const ghost = document.createElement("div");
    ghost.className = "wp-marker";
    ghost.innerHTML = '<div class="wp-pin"><span>+</span></div>';
    (ghost.firstElementChild as HTMLElement).style.background = "#d9f99d";
    const marker = new mapboxgl.Marker({ element: ghost, anchor: "bottom" })
      .setLngLat(e.lngLat)
      .addTo(map);

    const move = (ev: mapboxgl.MapMouseEvent) => marker.setLngLat(ev.lngLat);
    const up = (ev: mapboxgl.MapMouseEvent) => {
      map.off("mousemove", move);
      marker.remove();
      map.dragPan.enable();
      map.getCanvas().style.cursor = "";
      pr.current.onInsertWaypoint(afterIndex, ev.lngLat.lng, ev.lngLat.lat);
    };
    map.on("mousemove", move);
    map.once("mouseup", up);
  }

  // ── sync: route-lijn ──────────────────────────────────────────────────────
  function syncLine() {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    const src = map.getSource("route") as mapboxgl.GeoJSONSource | undefined;
    if (!src) return;
    const line = pr.current.line;
    src.setData(
      line && line.coords.length
        ? { type: "Feature", geometry: { type: "LineString", coordinates: line.coords }, properties: {} }
        : emptyLine()
    );
  }

  // ── sync: waypoint-markers ────────────────────────────────────────────────
  function syncWaypoints() {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    const { waypoints, selectedWp, hoverWp } = pr.current;
    const present = new Set(waypoints.map((w) => w._id));
    for (const [id, m] of wpMarkers.current) {
      if (!present.has(id)) {
        m.remove();
        wpMarkers.current.delete(id);
      }
    }
    waypoints.forEach((w, i) => {
      let m = wpMarkers.current.get(w._id);
      if (!m) {
        const el = document.createElement("div");
        el.className = "wp-marker";
        el.innerHTML = '<div class="wp-pin"><span></span></div>';
        m = new mapboxgl.Marker({ element: el, anchor: "bottom", draggable: true });
        let dragged = false;
        m.on("dragstart", () => (dragged = true));
        m.on("dragend", () => {
          const ll = m!.getLngLat();
          pr.current.onMoveWaypoint(w._id, ll.lng, ll.lat);
          setTimeout(() => (dragged = false), 0);
        });
        el.addEventListener("click", (ev) => {
          ev.stopPropagation();
          markerClickTs.current = Date.now();
          if (!dragged) pr.current.onSelectWaypoint(w._id);
        });
        el.addEventListener("mouseenter", () => pr.current.onHoverWaypoint(w._id));
        el.addEventListener("mouseleave", () => pr.current.onHoverWaypoint(null));
        m.setLngLat([w.lng, w.lat]).addTo(map);
        wpMarkers.current.set(w._id, m);
      } else {
        m.setLngLat([w.lng, w.lat]);
      }
      const el = m.getElement();
      const pin = el.firstElementChild as HTMLElement;
      pin.style.background = WP_COLOR[w.type];
      // NIET el.className = ...: dat wist Mapbox' `mapboxgl-marker` class (position:absolute)
      // → markers vallen in de flow en stapelen. Alleen onze state-classes togglen.
      el.classList.toggle("sel", selectedWp === w._id);
      el.classList.toggle("hov", hoverWp === w._id && selectedWp !== w._id);
      (pin.firstChild as HTMLElement).textContent = String(i + 1);
    });
  }

  // ── sync: annotatie-markers ───────────────────────────────────────────────
  function syncAnnotations() {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    const { selectedAn, hiddenAnTypes } = pr.current;
    // Verborgen types (via de legenda) tonen we niet op de kaart.
    const hidden = new Set(hiddenAnTypes);
    const annotations = pr.current.annotations.filter((a) => !hidden.has(a.type));
    const present = new Set(annotations.map((a) => a.id));
    for (const [id, m] of anMarkers.current) {
      if (!present.has(id)) {
        m.remove();
        anMarkers.current.delete(id);
      }
    }
    for (const a of annotations) {
      let m = anMarkers.current.get(a.id);
      if (!m) {
        const el = document.createElement("div");
        el.className = "an-marker";
        m = new mapboxgl.Marker({ element: el, anchor: "center", draggable: true });
        m.on("dragend", () => {
          const ll = m!.getLngLat();
          pr.current.onMoveAnnotation(a.id, ll.lng, ll.lat);
        });
        el.addEventListener("click", (ev) => {
          ev.stopPropagation();
          pr.current.onSelectAnnotation(a.id);
        });
        m.setLngLat([a.lng, a.lat]).addTo(map);
        anMarkers.current.set(a.id, m);
      } else {
        m.setLngLat([a.lng, a.lat]);
      }
      const el = m.getElement();
      el.textContent = AN_ICON[a.type];
      el.style.borderColor = AN_COLOR[a.type];
      // Zelfde reden als bij waypoints: className niet overschrijven (wist mapboxgl-marker).
      el.classList.toggle("sel", selectedAn === a.id);
    }
  }

  function fitToContent() {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    const wps = pr.current.waypoints;
    if (wps.length === 0) return;
    const b = new mapboxgl.LngLatBounds();
    for (const w of wps) b.extend([w.lng, w.lat]);
    for (const a of pr.current.annotations) b.extend([a.lng, a.lat]);
    map.fitBounds(b, { padding: 80, maxZoom: 15, duration: wps.length > 1 ? 600 : 0 });
  }

  // Popover bij het geselecteerde waypoint: puntnummer, type en afstand vanaf start.
  function syncWpPopup() {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    const { selectedWp, waypoints, line } = pr.current;
    const idx = waypoints.findIndex((w) => w._id === selectedWp);
    if (idx < 0) {
      wpPopup.current?.remove();
      wpPopup.current = null;
      return;
    }
    const w = waypoints[idx];
    let cumD = 0;
    let cumT = 0;
    if (line?.legs && idx > 0) {
      for (let i = 0; i < idx && i < line.legs.length; i++) {
        cumD += line.legs[i].distanceM;
        cumT += line.legs[i].durationS;
      }
    }
    const ctx = idx === 0 ? "Startpunt" : `na ${fmtDistance(cumD)} · ${fmtDuration(cumT)}`;
    const nm = w.name ? `<div class="wp-pop-n">${escapeHtml(w.name)}</div>` : "";
    const html = `<div class="wp-pop"><button class="wp-pop-x" title="Sluiten" aria-label="Sluiten">✕</button><div class="wp-pop-t">Punt ${idx + 1} · ${WP_LABEL[w.type]}</div>${nm}<div class="wp-pop-c">${ctx}</div></div>`;
    if (!wpPopup.current) {
      wpPopup.current = new mapboxgl.Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 30,
        className: "wp-popup",
        focusAfterOpen: false,
      });
    }
    wpPopup.current.setLngLat([w.lng, w.lat]).setHTML(html).addTo(map);
    const closeBtn = wpPopup.current.getElement()?.querySelector<HTMLElement>(".wp-pop-x");
    if (closeBtn) closeBtn.onclick = () => pr.current.onSelectWaypoint(w._id);
  }

  // React-state → map. Losse effects zodat elk stuk apart hersynct.
  useEffect(() => syncLine(), [props.line]);
  useEffect(() => syncWaypoints(), [props.waypoints, props.selectedWp, props.hoverWp]);
  useEffect(() => syncAnnotations(), [props.annotations, props.selectedAn, props.hiddenAnTypes]);
  useEffect(() => syncWpPopup(), [props.selectedWp, props.waypoints, props.line]);
  useEffect(() => fitToContent(), [props.fitKey]);
  // Cursor hint voor annotatie-modus.
  useEffect(() => {
    const map = mapRef.current;
    if (map && readyRef.current) {
      map.getCanvas().style.cursor = props.addMode === "annotation" ? "crosshair" : "";
    }
  }, [props.addMode]);

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" />
      <MapSearch mapRef={mapRef} />
    </div>
  );
}

function emptyLine(): GeoJSON.Feature {
  return { type: "Feature", geometry: { type: "LineString", coordinates: [] }, properties: {} };
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

// Dichtstbijzijnde waypoint binnen thresholdPx van een klik (pin-body zit ~13px
// boven de punt/anchor). Voorkomt dat een net-mis-klik een nieuw punt toevoegt.
function nearestWaypoint(map: mapboxgl.Map, point: mapboxgl.Point, waypoints: Waypoint[], thresholdPx: number): string | null {
  let best: string | null = null;
  let bestD = thresholdPx * thresholdPx;
  for (const w of waypoints) {
    const p = map.project([w.lng, w.lat]);
    const dx = p.x - point.x;
    const dy = p.y - 13 - point.y;
    const d = dx * dx + dy * dy;
    if (d <= bestD) {
      bestD = d;
      best = w._id;
    }
  }
  return best;
}

// ── zoekbalk: vind een plaats via Mapbox Geocoding en vlieg ernaartoe ─────────
type GeoFeature = {
  id: string;
  text: string;
  place_name: string;
  center: [number, number];
  bbox?: [number, number, number, number];
};

function MapSearch({ mapRef }: { mapRef: React.RefObject<mapboxgl.Map | null> }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<GeoFeature[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  // Debounced geocode. AbortController kapt oude requests af (laatste tik wint).
  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) {
      setResults([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      const c = mapRef.current?.getCenter();
      const prox = c ? `&proximity=${c.lng},${c.lat}` : ""; // bias naar wat in beeld is
      const url =
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json` +
        `?access_token=${mapboxgl.accessToken}&language=nl&limit=6${prox}`;
      try {
        const res = await fetch(url, { signal: ctrl.signal });
        if (!res.ok) return;
        const data = await res.json();
        setResults(data.features ?? []);
        setActive(0);
        setOpen(true);
      } catch {
        /* afgebroken fetch: negeren */
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, mapRef]);

  function pick(f: GeoFeature) {
    const map = mapRef.current;
    if (!map) return;
    if (f.bbox) map.fitBounds(f.bbox, { padding: 80, maxZoom: 14, duration: 900 });
    else map.flyTo({ center: f.center, zoom: 12, duration: 900 });
    setQ(f.text || f.place_name.split(",")[0]);
    setResults([]);
    setOpen(false);
  }

  return (
    <div
      className="absolute left-1/2 top-4 z-10 w-[min(420px,calc(100%-2rem))] -translate-x-1/2"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => results.length > 0 && setOpen(true)}
        onKeyDown={(e) => {
          if (!open || results.length === 0) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((i) => (i + 1) % results.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => (i - 1 + results.length) % results.length);
          } else if (e.key === "Enter") {
            e.preventDefault();
            pick(results[active]);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        placeholder="Zoek een plaats…"
        className="w-full rounded-full px-4 py-2.5 text-sm outline-none"
        style={{
          background: "var(--panel)",
          color: "var(--text)",
          border: "1px solid var(--border)",
          boxShadow: "0 4px 20px rgba(0,0,0,0.4)",
        }}
      />
      {open && results.length > 0 && (
        <ul
          className="thin-scroll mt-1.5 max-h-72 overflow-y-auto rounded-xl py-1 text-sm"
          style={{
            background: "var(--panel)",
            border: "1px solid var(--border)",
            boxShadow: "0 4px 20px rgba(0,0,0,0.4)",
          }}
        >
          {results.map((f, i) => (
            <li key={f.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()} // voorkom blur vóór click
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(f)}
                className="block w-full truncate px-4 py-2 text-left"
                style={{
                  background: i === active ? "var(--panel-2)" : "transparent",
                  color: i === active ? "var(--text)" : "var(--text-2)",
                }}
              >
                {f.place_name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
